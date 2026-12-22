const { Router } = require('express');
const { rateLimit } = require('express-rate-limit');
const { authenticate, allow } = require('../middleware/auth');
const v = require('../validators');
const auth = require('../controllers/authController');
const books = require('../controllers/bookController');
const users = require('../controllers/userController');
const reports = require('../controllers/reportController');
const { borrowings, reservations, fines, payments } = require('../controllers/transactionController');
const { crud } = require('../controllers/crudFactory');
const { getSettings, updateSettings } = require('../services/settings');
const { Book, Category, Author, Publisher } = require('../models');

const router = Router();
const admin = allow('admin');
const staff = allow('admin', 'librarian');

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, limit: 50, standardHeaders: true, legacyHeaders: false,
  skip: () => process.env.NODE_ENV === 'test',
});

const catalog = {
  categories: crud(Category, ['name', 'description', 'status'], { usedBy: (id) => Book.exists({ category: id }) }),
  authors: crud(Author, ['name', 'country', 'biography', 'dateOfBirth'], { usedBy: (id) => Book.exists({ authors: id }) }),
  publishers: crud(Publisher, ['name', 'email', 'contactNumber', 'address', 'website'], { usedBy: (id) => Book.exists({ publisher: id }) }),
};

/* ---------- public: sign in and browse the catalogue ---------- */
router.get('/health', (_req, res) => res.json({ status: 'ok' }));
router.post('/auth/register', authLimiter, v.register, auth.register);
router.post('/auth/login', authLimiter, v.login, auth.login);
router.post('/auth/forgot-password', authLimiter, v.forgot, auth.forgotPassword);
router.post('/auth/reset-password', authLimiter, v.reset, auth.resetPassword);
router.post('/auth/logout', auth.logout);
router.get('/books', books.list);
router.get('/books/:id', v.idParam, books.get);
for (const [name, c] of Object.entries(catalog)) {
  router.get(`/${name}`, c.list);
  router.get(`/${name}/:id`, v.idParam, c.get);
}

/* ---------- everything below needs a signed-in user ---------- */
router.use(authenticate);
router.get('/auth/me', auth.me);
router.put('/auth/profile', auth.updateProfile);
router.put('/auth/password', v.changePassword, auth.changePassword);
router.get('/me/summary', reports.mine);

router.post('/books', staff, books.create);
router.put('/books/:id', staff, v.idParam, books.update);
router.delete('/books/:id', staff, v.idParam, books.remove);
for (const [name, c] of Object.entries(catalog)) {
  router.post(`/${name}`, staff, c.create);
  router.put(`/${name}/:id`, staff, v.idParam, c.update);
  router.delete(`/${name}/:id`, staff, v.idParam, c.remove);
}

/** Mounts user management, optionally locked to one role. */
function people(path, guard, role) {
  const lock = (req, _res, next) => {
    if (role) { req.body.role = role; Object.defineProperty(req, 'query', { value: { ...req.query, role }, configurable: true }); }
    next();
  };
  const sameRole = role ? async (req, res, next) => {
    const found = await require('../models').User.exists({ _id: req.params.id, role });
    return found ? next() : res.status(404).json({ message: 'Record not found' });
  } : (_req, _res, next) => next();
  router.get(path, guard, lock, users.list);
  router.get(`${path}/:id`, guard, v.idParam, sameRole, users.get);
  router.get(`${path}/:id/history`, guard, v.idParam, sameRole, users.history);
  router.post(path, guard, lock, v.member, users.create);
  router.put(`${path}/:id`, guard, v.idParam, sameRole, users.update);
  router.delete(`${path}/:id`, guard, v.idParam, sameRole, users.remove);
}
people('/members', staff, 'member');
people('/librarians', admin, 'librarian');
people('/users', staff);

router.get('/borrowings', borrowings.list);
router.get('/borrowings/overdue', (req, res) => {
  Object.defineProperty(req, 'query', { value: { ...req.query, status: 'overdue' }, configurable: true });
  return borrowings.list(req, res);
});
router.get('/borrowings/:id', v.idParam, borrowings.get);
router.post(['/borrowings', '/borrowings/issue'], staff, v.loan, borrowings.create);
router.post('/borrowings/:id/return', staff, v.idParam, borrowings.returnBook);
router.put('/borrowings/:id', staff, v.idParam, borrowings.update);
router.delete('/borrowings/:id', admin, v.idParam, borrowings.remove);

router.get('/reservations', reservations.list);
router.get('/reservations/:id', v.idParam, reservations.get);
router.post('/reservations', v.reservation, reservations.create);
router.put('/reservations/:id', v.idParam, reservations.update);
router.patch('/reservations/:id/status', v.idParam, v.reservationStatus, reservations.update);
router.delete('/reservations/:id', v.idParam, reservations.remove);

router.get('/fines', fines.list);
router.get('/fines/:id', v.idParam, fines.get);
router.post('/fines', staff, v.fine, fines.create);
router.put('/fines/:id', staff, v.idParam, fines.update);
router.delete('/fines/:id', admin, v.idParam, fines.remove);
router.get('/payments', payments.list);
router.post('/payments', staff, v.payment, payments.create);

router.get('/settings', async (_req, res) => res.json(await getSettings()));
router.put('/settings', admin, v.settings, async (req, res) => res.json(await updateSettings(req.body)));

router.get(['/dashboard', '/reports/dashboard'], staff, reports.dashboard);
router.get('/reports/:name', staff, reports.report);
router.get('/queries/:name', staff, reports.query);

module.exports = router;
