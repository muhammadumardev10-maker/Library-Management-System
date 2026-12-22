const { User, Book, Borrowing, Reservation, Fine, Payment } = require('../models');
const config = require('../config/env');
const { runAtomic } = require('./transaction');
const { fail } = require('./errors');
const { getSettings } = require('./settings');
const { refreshHolds } = require('./holds');

const DAY = 86400000;

/** Every started day after the due date counts as one late day. */
function calculateFine(dueDate, returnDate, rate = config.finePerDay) {
  const late = new Date(returnDate) - new Date(dueDate);
  const daysLate = late > 0 ? Math.ceil(late / DAY) : 0;
  return { daysLate, amount: daysLate * rate };
}

async function issueBook({ userId, bookId, issuedBy, dueDate }) {
  const settings = await getSettings();
  await refreshHolds(bookId);
  const issueDate = new Date();
  const due = dueDate ? new Date(dueDate) : new Date(issueDate.getTime() + settings.loanDays * DAY);
  if (Number.isNaN(due.getTime()) || due <= issueDate) fail(400, 'Due date must be a valid future date');

  return runAtomic(async (session, onRollback) => {
    const member = await User.findById(userId).session(session);
    if (!member || member.role !== 'member') fail(404, 'Member not found');
    if (!member.isActive) fail(409, 'Member account is inactive');
    const book = await Book.findById(bookId).session(session);
    if (!book) fail(404, 'Book not found');
    if (await Borrowing.exists({ user: userId, book: bookId, status: 'issued' }).session(session)) {
      fail(409, 'Member already has this book on loan');
    }

    // Copies are held for members who reserved earlier.
    const own = await Reservation.findOne({ user: userId, book: bookId, status: 'pending' }).session(session);
    const ahead = await Reservation.countDocuments({
      book: bookId, status: 'pending', user: { $ne: userId },
      ...(own ? { reservedAt: { $lt: own.reservedAt } } : {}),
    }).session(session);
    if (book.availableCopies <= 0) fail(409, 'Book is not available');
    if (book.availableCopies <= ahead) fail(409, 'Available copies are reserved for other members');

    // Conditional updates make the limit and stock checks safe under concurrency.
    const holder = await User.updateOne(
      { _id: userId, activeLoans: { $lt: settings.borrowLimit } }, { $inc: { activeLoans: 1 } }, { session },
    );
    if (!holder.modifiedCount) fail(409, `Borrowing limit of ${settings.borrowLimit} books reached`);
    onRollback(() => User.updateOne({ _id: userId }, { $inc: { activeLoans: -1 } }));

    const stock = await Book.updateOne(
      { _id: bookId, availableCopies: { $gt: 0 } }, { $inc: { availableCopies: -1 } }, { session },
    );
    if (!stock.modifiedCount) fail(409, 'Book is not available');
    onRollback(() => Book.updateOne({ _id: bookId }, { $inc: { availableCopies: 1 } }));

    const [borrowing] = await Borrowing.create(
      [{ user: userId, book: bookId, issuedBy, issueDate, dueDate: due }], { session },
    );
    onRollback(() => Borrowing.deleteOne({ _id: borrowing._id }));
    if (own) {
      await Reservation.updateOne({ _id: own._id }, { status: 'fulfilled' }, { session });
      onRollback(() => Reservation.updateOne({ _id: own._id }, { status: 'pending' }));
    }
    return borrowing;
  });
}

async function returnBook(borrowingId) {
  const { finePerDay } = await getSettings();
  const result = await runAtomic(async (session, onRollback) => {
    const returnDate = new Date();
    // The status filter guarantees a loan can be returned only once.
    const borrowing = await Borrowing.findOneAndUpdate(
      { _id: borrowingId, status: 'issued' }, { status: 'returned', returnDate },
      { returnDocument: 'after', session },
    );
    if (!borrowing) {
      if (await Borrowing.exists({ _id: borrowingId }).session(session)) fail(409, 'Book has already been returned');
      fail(404, 'Borrowing record not found');
    }
    onRollback(() => Borrowing.updateOne({ _id: borrowingId }, { status: 'issued', returnDate: null }));
    await Book.updateOne({ _id: borrowing.book }, { $inc: { availableCopies: 1 } }, { session });
    onRollback(() => Book.updateOne({ _id: borrowing.book }, { $inc: { availableCopies: -1 } }));
    await User.updateOne({ _id: borrowing.user }, { $inc: { activeLoans: -1 } }, { session });
    onRollback(() => User.updateOne({ _id: borrowing.user }, { $inc: { activeLoans: 1 } }));

    const { daysLate, amount } = calculateFine(borrowing.dueDate, returnDate, finePerDay);
    let fine = null;
    if (amount > 0) {
      [fine] = await Fine.create(
        [{ user: borrowing.user, borrowing: borrowing._id, book: borrowing.book, reason: 'overdue', daysLate, amount }], { session },
      );
    }
    return { borrowing, fine };
  });
  await refreshHolds(result.borrowing.book);
  return result;
}

async function renewLoan(borrowingId) {
  const loan = await Borrowing.findById(borrowingId);
  if (!loan) fail(404, 'Borrowing record not found');
  if (loan.status !== 'issued') fail(409, 'Only active loans can be renewed');
  if (loan.dueDate < new Date()) fail(409, 'Overdue books cannot be renewed');
  const { maxRenewals, loanDays } = await getSettings();
  if (loan.renewals >= maxRenewals) fail(409, 'Renewal limit reached');
  if (await Reservation.exists({ book: loan.book, status: 'pending' })) fail(409, 'Another member has reserved this book');
  loan.dueDate = new Date(loan.dueDate.getTime() + loanDays * DAY);
  loan.renewals += 1;
  return loan.save();
}

async function payFine({ fineId, amount, method, reference, receivedBy }) {
  const value = Number(amount);
  if (!(value >= 1)) fail(400, 'Payment amount must be at least 1');
  return runAtomic(async (session, onRollback) => {
    const fine = await Fine.findById(fineId).session(session);
    if (!fine) fail(404, 'Fine not found');
    if (fine.status !== 'unpaid') fail(409, `Fine is already ${fine.status}`);
    const due = fine.amount - fine.paidAmount;
    if (value > due) fail(400, `Payment exceeds the outstanding amount of ${due}`);
    const before = { paidAmount: fine.paidAmount, status: fine.status };
    const updated = await Fine.findOneAndUpdate(
      { _id: fineId, paidAmount: fine.paidAmount },
      { paidAmount: fine.paidAmount + value, status: value === due ? 'paid' : 'unpaid' },
      { returnDocument: 'after', session },
    );
    if (!updated) fail(409, 'Fine changed while paying, please retry');
    onRollback(() => Fine.updateOne({ _id: fineId }, before));
    const [payment] = await Payment.create(
      [{ fine: fineId, user: fine.user, amount: value, method, reference, receivedBy }], { session },
    );
    return { fine: updated, payment };
  });
}

module.exports = { calculateFine, issueBook, returnBook, renewLoan, payFine };
