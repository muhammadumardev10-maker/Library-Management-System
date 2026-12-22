const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true });

const config = {
  port: Number(process.env.PORT) || 5000,
  mongoUri: process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/library_management_db',
  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '8h',
  finePerDay: Number(process.env.FINE_PER_DAY ?? 20),
  borrowLimit: Number(process.env.BORROW_LIMIT ?? 3),
  loanDays: Number(process.env.LOAN_DAYS ?? 14),
  maxRenewals: Number(process.env.MAX_RENEWALS ?? 2),
  holdDays: Number(process.env.HOLD_DAYS ?? 3),
  production: process.env.NODE_ENV === 'production',
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
};

module.exports = config;
