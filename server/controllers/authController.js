const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { User } = require('../models');
const config = require('../config/env');
const mailer = require('../services/mailer');
const { fail } = require('../services/errors');
const { isStrongPassword } = require('../utils/rules');

const COOKIE = 'lms_token';
const cookieOptions = () => ({ httpOnly: true, sameSite: 'strict', secure: config.production, path: '/' });
const sha256 = (v) => crypto.createHash('sha256').update(v).digest('hex');

async function hashPassword(password) {
  if (!isStrongPassword(password)) fail(400, 'Password needs 8+ characters with upper case, lower case and a number');
  return bcrypt.hash(password, 10);
}

/** Puts the JWT in an HTTP-only cookie. It is also returned for API tools such as Postman. */
function startSession(res, user, status = 200, version = user.tokenVersion || 0) {
  const token = jwt.sign({ sub: user.id, ver: version }, config.jwtSecret, { expiresIn: config.jwtExpiresIn });
  const { exp } = jwt.decode(token);
  res.cookie(COOKIE, token, { ...cookieOptions(), expires: new Date(exp * 1000) });
  res.status(status).json({ token, user });
}

/** Public sign-up. The role is always "member", whatever the client sends. */
async function register(req, res) {
  const { name, email, password, phone } = req.body;
  const user = await User.create({
    name, email, phone, role: 'member', termsAcceptedAt: new Date(), passwordHash: await hashPassword(password),
  });
  startSession(res, user, 201);
}

async function login(req, res) {
  const { email, password } = req.body;
  const user = await User.findOne({ email: email.toLowerCase().trim() }).select('+passwordHash +tokenVersion');
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) fail(401, 'Invalid email or password');
  if (!user.isActive) fail(403, 'Account is deactivated');
  startSession(res, user);
}

function logout(_req, res) {
  res.clearCookie(COOKIE, cookieOptions()).status(204).end();
}

const me = (req, res) => res.json(req.user);

async function updateProfile(req, res) {
  const { name, phone, address } = req.body;
  req.user.set({ ...(name !== undefined && { name }), ...(phone !== undefined && { phone }), ...(address !== undefined && { address }) });
  res.json(await req.user.save());
}

async function changePassword(req, res) {
  const user = await User.findById(req.user._id).select('+passwordHash +tokenVersion');
  if (!(await bcrypt.compare(req.body.currentPassword, user.passwordHash))) fail(400, 'Current password is incorrect');
  user.passwordHash = await hashPassword(req.body.newPassword);
  user.tokenVersion += 1;
  await user.save();
  startSession(res, user);
}

/** Always answers the same way, so it does not reveal which emails exist. */
async function forgotPassword(req, res) {
  const user = await User.findOne({ email: req.body.email.toLowerCase().trim(), isActive: true });
  if (user) {
    const token = crypto.randomBytes(32).toString('hex');
    await User.updateOne({ _id: user._id }, { resetTokenHash: sha256(token), resetTokenExpires: new Date(Date.now() + 30 * 60000) });
    await mailer.sendPasswordReset(user.email, token);
  }
  res.json({ message: 'If that account exists, a reset link has been issued.' });
}

async function resetPassword(req, res) {
  const passwordHash = await hashPassword(req.body.password);
  const user = await User.findOneAndUpdate(
    { resetTokenHash: sha256(req.body.token), resetTokenExpires: { $gt: new Date() } },
    { passwordHash, $unset: { resetTokenHash: 1, resetTokenExpires: 1 }, $inc: { tokenVersion: 1 } },
  );
  if (!user) fail(400, 'Reset link is invalid or has expired');
  res.json({ message: 'Password updated. You can now log in.' });
}

module.exports = {
  COOKIE, register, login, logout, me, updateProfile, changePassword, forgotPassword, resetPassword, hashPassword,
};
