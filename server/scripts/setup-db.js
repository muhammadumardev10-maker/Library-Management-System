const mongoose = require('mongoose');
const { connectDB } = require('../config/db');
const { setupDatabase } = require('../services/dbSetup');

(async () => {
  await connectDB();
  await setupDatabase();
  console.log('Collections, validators and indexes are ready in', mongoose.connection.name);
  await mongoose.disconnect();
})().catch((e) => { console.error(e.message); process.exit(1); });
