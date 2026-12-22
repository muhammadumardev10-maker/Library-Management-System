const { body, param, validationResult } = require('express-validator');
const { isStrongPassword } = require('../utils/rules');

function check(req, res, next) {
  const result = validationResult(req);
  if (result.isEmpty()) return next();
  const errors = result.array().map((e) => e.msg);
  return res.status(400).json({ message: [...new Set(errors)].join('; '), errors });
}

const rules = (...chains) => [...chains, check];
const text = (f, label = f) => body(f).isString().withMessage(`${label} is required`).bail().trim().notEmpty().withMessage(`${label} is required`);
const email = (f = 'email') => body(f).isString().bail().trim().isEmail().withMessage('Enter a valid email address');
const id = (f) => body(f).isMongoId().withMessage(`${f} must be a valid id`);
const strong = (f) => body(f).custom(isStrongPassword).withMessage('Password needs 8+ characters with upper case, lower case and a number');
const amount = (f = 'amount') => body(f).isFloat({ min: 0 }).withMessage(`${f} must be a number of 0 or more`);

module.exports = {
  idParam: rules(param('id').isMongoId().withMessage('Invalid id')),
  register: rules(
    text('name', 'Full name'), email(), text('phone', 'Phone'), strong('password'),
    body('confirmPassword').custom((v, { req }) => v === req.body.password).withMessage('Passwords do not match'),
    body('acceptTerms').custom((v) => v === true).withMessage('You must accept the terms and conditions'),
  ),
  login: rules(email(), body('password').isString().notEmpty().withMessage('Password is required')),
  forgot: rules(email()),
  reset: rules(text('token'), strong('password')),
  changePassword: rules(body('currentPassword').isString().notEmpty().withMessage('Current password is required'), strong('newPassword')),
  member: rules(text('name', 'Full name'), email(), strong('password')),
  loan: rules(id('userId'), id('bookId'), body('dueDate').optional().isISO8601().withMessage('Invalid due date')),
  reservation: rules(id('bookId'), body('userId').optional().isMongoId().withMessage('Invalid member')),
  reservationStatus: rules(body('status').isIn(['cancelled', 'expired']).withMessage('Status must be cancelled or expired')),
  fine: rules(id('userId'), amount(), body('reason').optional().isIn(['damage', 'lost', 'other']).withMessage('Invalid reason')),
  payment: rules(id('fineId'), body('amount').isFloat({ min: 1 }).withMessage('Amount must be at least 1'),
    body('method').optional().isIn(['cash', 'bank_transfer', 'other']).withMessage('Invalid payment method')),
  settings: rules(...['finePerDay', 'borrowLimit', 'loanDays', 'maxRenewals', 'holdDays']
    .map((f) => body(f).optional().isInt({ min: 0 }).withMessage(`${f} must be a whole number`).toInt())),
};
