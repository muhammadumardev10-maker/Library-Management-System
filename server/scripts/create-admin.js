// Creates the first administrator from ADMIN_EMAIL / ADMIN_PASSWORD in server/.env.
const mongoose = require('mongoose');
const { connectDB } = require('../config/db');
const { setupDatabase } = require('../services/dbSetup');
const { hashPassword } = require('../controllers/authController');
const { User } = require('../models');

(async () => {
  const { ADMIN_NAME = 'Library Admin', ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
  if (!ADMIN_EMAIL || !ADMIN_PASSWORD) throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD in server/.env');
  await connectDB();
  await setupDatabase();
  if (await User.exists({ email: ADMIN_EMAIL.toLowerCase() })) throw new Error('That email is already registered');
  await User.create({ name: ADMIN_NAME, email: ADMIN_EMAIL, role: 'admin', passwordHash: await hashPassword(ADMIN_PASSWORD) });
  console.log(`Administrator ${ADMIN_EMAIL} created.`);
  await mongoose.disconnect();
})().catch((e) => { console.error(e.message); process.exit(1); });
