const config = require('./config/env');
const { connectDB } = require('./config/db');
const { supportsTransactions } = require('./services/transaction');
const app = require('./app');

(async () => {
  if (!config.jwtSecret || config.jwtSecret.length < 32) {
    throw new Error('Set JWT_SECRET (at least 32 characters) in server/.env');
  }
  await connectDB();
  const tx = await supportsTransactions();
  console.log(tx ? 'MongoDB transactions: enabled' : 'Standalone MongoDB: using compensating-action fallback');
  app.listen(config.port, () => console.log(`API listening on http://localhost:${config.port}/api`));
})().catch((e) => { console.error(e.message); process.exit(1); });
