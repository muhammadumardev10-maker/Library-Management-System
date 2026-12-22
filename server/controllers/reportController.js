const mongoose = require('mongoose');
const reports = require('../aggregations');
const queries = require('../aggregations/queries');
const { getSettings } = require('../services/settings');
const { refreshHolds } = require('../services/holds');
const { User, Book, Borrowing, Fine, Reservation, Payment } = require('../models');
const { fail } = require('../services/errors');

const run = (name, params) => {
  const [collection, pipeline] = reports[name](params);
  return mongoose.connection.db.collection(collection).aggregate(pipeline).toArray();
};

async function dashboard(_req, res) {
  const [books, copies, members, borrowed, overdue, fines, recent] = await Promise.all([
    Book.countDocuments(),
    Book.aggregate([{ $group: { _id: null, total: { $sum: '$totalCopies' }, available: { $sum: '$availableCopies' } } }]),
    User.countDocuments({ role: 'member' }),
    Borrowing.countDocuments({ status: 'issued' }),
    Borrowing.countDocuments({ status: 'issued', dueDate: { $lt: new Date() } }),
    run('fineCollection'),
    Borrowing.find().sort({ updatedAt: -1 }).limit(6).populate('user', 'name').populate('book', 'title'),
  ]);
  const sum = (key) => fines.reduce((a, f) => a + f[key], 0);
  const [librarians, reservations] = await Promise.all([
    User.countDocuments({ role: 'librarian' }), Reservation.countDocuments({ status: 'pending' }),
  ]);
  res.json({
    totalLibrarians: librarians,
    totalReservations: reservations,
    totalBooks: books,
    totalCopies: copies[0]?.total || 0,
    availableCopies: copies[0]?.available || 0,
    totalMembers: members,
    borrowed,
    overdue,
    finesBilled: sum('billed'),
    finesCollected: sum('collected'),
    finesOutstanding: sum('outstanding'),
    recent,
  });
}

async function report(req, res) {
  const aliases = { 'most-borrowed': 'mostBorrowedBooks', 'monthly-borrowings': 'monthlyBorrowing', 'category-distribution': 'categoryDistribution', 'top-members': 'topActiveMembers', 'fine-collection': 'fineCollection', overdue: 'overdueBooks' };
  const name = Object.hasOwn(aliases, req.params.name) ? aliases[req.params.name] : req.params.name;
  if (!Object.hasOwn(reports, name)) fail(404, 'Unknown report');
  const rows = await run(name, { finePerDay: (await getSettings()).finePerDay });
  if (name === 'overdueBooks') return res.json({ rows: rows[0].rows, count: rows[0].total[0]?.count || 0 });
  return res.json({ rows });
}

async function query(req, res) {
  const { name } = req.params;
  if (!Object.hasOwn(queries, name)) fail(404, 'Unknown query');
  const params = Object.fromEntries(['q', 'category', 'from', 'to']
    .filter((k) => typeof req.query[k] === 'string' && req.query[k]).map((k) => [k, req.query[k]]));
  const [collection, method, spec, options] = queries[name](params);
  const c = mongoose.connection.db.collection(collection);
  const rows = await (method === 'aggregate' ? c.aggregate(spec) : c.find(spec, options)).toArray();
  res.json({ rows });
}

/** Summary for the signed-in member. */
async function mine(req, res) {
  await refreshHolds();
  const user = req.user._id;
  const [loans, holds, fines, paid] = await Promise.all([
    Borrowing.find({ user, status: 'issued' }).populate('book', 'title').sort({ dueDate: 1 }),
    Reservation.find({ user, status: 'pending' }).populate('book', 'title'),
    Fine.find({ user, status: 'unpaid' }),
    Payment.aggregate([{ $match: { user } }, { $group: { _id: null, total: { $sum: '$amount' } } }]),
  ]);
  res.json({
    loans, reservations: holds,
    overdue: loans.filter((l) => l.dueDate < new Date()).length,
    outstanding: fines.reduce((a, f) => a + f.amount - f.paidAmount, 0),
    paid: paid[0]?.total || 0,
  });
}

module.exports = { dashboard, report, query, mine };
