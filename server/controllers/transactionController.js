const { User, Book, Borrowing, Reservation, Fine, Payment } = require('../models');
const loans = require('../services/loanService');
const { fail } = require('../services/errors');
const { refreshHolds } = require('../services/holds');
const { getSettings } = require('../services/settings');

const WHO = { path: 'user', select: 'name email' };
const WHAT = { path: 'book', select: 'title isbn' };

/** Members see only their own records. */
const scope = (req) => {
  if (req.user.role === 'member') return { user: req.user._id };
  return req.query.user ? { user: req.query.user } : {};
};

const assertOwner = (req, doc) => {
  if (req.user.role === 'member' && String(doc.user._id || doc.user) !== req.user.id) fail(403, 'This record belongs to another member');
};

const withOverdue = (loan, rate) => {
  const o = loan.toObject();
  o.isOverdue = o.status === 'issued' && o.dueDate < new Date();
  o.estimatedFine = o.isOverdue ? loans.calculateFine(o.dueDate, new Date(), rate).amount : 0;
  o.displayStatus = o.isOverdue ? 'overdue' : o.status === 'issued' ? 'active' : 'returned';
  return o;
};

const borrowings = {
  list: async (req, res) => {
    const filter = scope(req);
    const { finePerDay } = await getSettings();
    if (req.query.status === 'overdue') Object.assign(filter, { status: 'issued', dueDate: { $lt: new Date() } });
    else if (['issued', 'returned'].includes(req.query.status)) filter.status = req.query.status;
    const rows = await Borrowing.find(filter).populate([WHO, WHAT]).sort({ issueDate: -1 }).limit(500);
    res.json(rows.map((l) => withOverdue(l, finePerDay)));
  },
  get: async (req, res) => {
    const loan = (await Borrowing.findById(req.params.id).populate([WHO, WHAT])) || fail(404, 'Borrowing record not found');
    assertOwner(req, loan);
    res.json(withOverdue(loan, (await getSettings()).finePerDay));
  },
  create: async (req, res) => {
    const { userId, bookId, dueDate } = req.body;
    res.status(201).json(await loans.issueBook({ userId, bookId, dueDate, issuedBy: req.user._id }));
  },
  returnBook: async (req, res) => res.json(await loans.returnBook(req.params.id)),
  update: async (req, res) => res.json(await loans.renewLoan(req.params.id)),
  remove: async (req, res) => {
    const loan = (await Borrowing.findById(req.params.id)) || fail(404, 'Borrowing record not found');
    if (loan.status === 'issued') fail(409, 'Return the book before deleting the record');
    if (await Fine.exists({ borrowing: loan._id })) fail(409, 'Cannot delete: a fine refers to this record');
    await loan.deleteOne();
    res.status(204).end();
  },
};

const findReservation = async (req) => {
  const r = (await Reservation.findById(req.params.id)) || fail(404, 'Reservation not found');
  assertOwner(req, r);
  return r;
};

const reservations = {
  list: async (req, res) => {
    const filter = scope(req);
    await refreshHolds();
    if (['pending', 'fulfilled', 'cancelled', 'expired'].includes(req.query.status)) filter.status = req.query.status;
    res.json(await Reservation.find(filter).populate([WHO, WHAT]).sort({ reservedAt: -1 }).limit(500));
  },
  get: async (req, res) => res.json(await findReservation(req)),
  create: async (req, res) => {
    const userId = req.user.role === 'member' ? req.user._id : req.body.userId;
    const { bookId, note } = req.body;
    if (!(await User.exists({ _id: userId, role: 'member', isActive: true }))) fail(404, 'Member not found');
    if (!(await Book.exists({ _id: bookId }))) fail(404, 'Book not found');
    if (await Borrowing.exists({ user: userId, book: bookId, status: 'issued' })) fail(409, 'Member already has this book on loan');
    if (await Reservation.exists({ user: userId, book: bookId, status: 'pending' })) fail(409, 'This book is already reserved by the member');
    const made = await Reservation.create({ user: userId, book: bookId, note });
    await refreshHolds(made.book);
    res.status(201).json(await Reservation.findById(made._id));
  },
  update: async (req, res) => {
    const r = await findReservation(req);
    const { status, note } = req.body;
    if (status && status !== r.status) {
      if (r.status !== 'pending') fail(409, `Reservation is already ${r.status}`);
      const allowed = req.user.role === 'member' ? ['cancelled'] : ['cancelled', 'expired'];
      if (!allowed.includes(status)) fail(400, 'Status can only be cancelled or expired; issuing the book fulfils it');
      r.status = status;
    }
    if (note !== undefined) r.note = note;
    await r.save();
    await refreshHolds(r.book);
    res.json(r);
  },
  remove: async (req, res) => {
    const r = await findReservation(req);
    await r.deleteOne();
    res.status(204).end();
  },
};

const fines = {
  list: async (req, res) => {
    const filter = scope(req);
    if (['unpaid', 'paid', 'waived'].includes(req.query.status)) filter.status = req.query.status;
    res.json(await Fine.find(filter).populate(WHO).populate({ path: 'borrowing', populate: WHAT }).sort({ createdAt: -1 }).limit(500));
  },
  get: async (req, res) => {
    const fine = (await Fine.findById(req.params.id).populate(WHO)) || fail(404, 'Fine not found');
    assertOwner(req, fine);
    res.json(fine);
  },
  create: async (req, res) => {
    const { userId, reason = 'other', amount } = req.body;
    if (!(await User.exists({ _id: userId, role: 'member' }))) fail(404, 'Member not found');
    res.status(201).json(await Fine.create({ user: userId, reason, amount }));
  },
  update: async (req, res) => {
    const fine = (await Fine.findById(req.params.id)) || fail(404, 'Fine not found');
    if (fine.status !== 'unpaid') fail(409, `A ${fine.status} fine cannot be changed`);
    const { amount, status } = req.body;
    if (amount !== undefined) {
      if (Number(amount) < fine.paidAmount) fail(400, 'Amount cannot be less than what is already paid');
      fine.amount = amount;
    }
    if (status !== undefined) {
      if (status !== 'waived') fail(400, 'Status can only be set to waived; record a payment to mark it paid');
      fine.status = status;
    }
    res.json(await fine.save());
  },
  remove: async (req, res) => {
    const fine = (await Fine.findById(req.params.id)) || fail(404, 'Fine not found');
    if (await Payment.exists({ fine: fine._id })) fail(409, 'Cannot delete: payments are recorded against this fine');
    await fine.deleteOne();
    res.status(204).end();
  },
};

const payments = {
  list: async (req, res) => res.json(await Payment.find(scope(req)).populate(WHO).sort({ paidAt: -1 }).limit(500)),
  create: async (req, res) => {
    const { fineId, amount, method, reference } = req.body;
    res.status(201).json(await loans.payFine({ fineId, amount, method, reference, receivedBy: req.user._id }));
  },
};

module.exports = { borrowings, reservations, fines, payments };
