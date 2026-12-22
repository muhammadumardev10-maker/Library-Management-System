const { User, Borrowing, Fine, Reservation } = require('../models');
const { fail } = require('../services/errors');
const { escapeRegex } = require('../utils/rules');
const { hashPassword } = require('./authController');
const { pick } = require('./crudFactory');

const FIELDS = ['name', 'email', 'phone', 'address', 'isActive', 'registrationNumber', 'membershipType'];

/** Librarians may only see and change members. */
function assertCanManage(actor, role) {
  if (actor.role !== 'admin' && role !== 'member') fail(403, 'Only an administrator can manage staff accounts');
}

async function find(req) {
  const user = (await User.findById(req.params.id)) || fail(404, 'User not found');
  assertCanManage(req.user, user.role);
  return user;
}

async function list(req, res) {
  const { q, role } = req.query;
  const filter = {};
  if (req.user.role !== 'admin') filter.role = 'member';
  else if (typeof role === 'string' && role) filter.role = role;
  if (typeof q === 'string' && q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ name: rx }, { email: rx }, { registrationNumber: rx }, { phone: rx }];
  }
  res.json(await User.find(filter).sort({ name: 1 }).limit(500));
}

const get = async (req, res) => res.json(await find(req));

async function create(req, res) {
  const role = req.body.role || 'member';
  assertCanManage(req.user, role);
  const data = pick(req.body, FIELDS);
  res.status(201).json(await User.create({ ...data, role, passwordHash: await hashPassword(req.body.password) }));
}

async function update(req, res) {
  const user = await find(req);
  const data = pick(req.body, FIELDS);
  if (user.id === req.user.id && data.isActive === false) fail(409, 'You cannot deactivate your own account');
  user.set(data);
  if (req.body.password || data.isActive === false) await User.updateOne({ _id: user._id }, { $inc: { tokenVersion: 1 } });
  if (req.body.password) user.passwordHash = await hashPassword(req.body.password);
  res.json(await user.save());
}

/** Borrowing history and fines of one member. */
async function history(req, res) {
  const user = await find(req);
  const [borrowings, fines] = await Promise.all([
    Borrowing.find({ user: user._id }).populate('book', 'title isbn').sort({ issueDate: -1 }),
    Fine.find({ user: user._id }).sort({ createdAt: -1 }),
  ]);
  const unpaid = fines.filter((f) => f.status === 'unpaid').reduce((a, f) => a + f.amount - f.paidAmount, 0);
  res.json({ user, borrowings, fines, unpaid });
}

async function remove(req, res) {
  const user = await find(req);
  if (user.id === req.user.id) fail(409, 'You cannot delete your own account');
  const [loans, fines, issued] = await Promise.all([
    Borrowing.exists({ user: user._id }), Fine.exists({ user: user._id }), Borrowing.exists({ issuedBy: user._id }),
  ]);
  if (loans || fines || issued) fail(409, 'Cannot delete: user has library history (deactivate instead)');
  await Reservation.deleteMany({ user: user._id });
  await user.deleteOne();
  res.status(204).end();
}

module.exports = { list, get, create, update, remove, history };
