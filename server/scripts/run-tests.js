// Runs the test cases against a separate database: <name>_test (dropped first).
process.env.NODE_ENV = 'test';
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const request = require('supertest');
const config = require('../config/env');

config.jwtSecret ||= 'test-only-secret-not-used-in-production-000';
Object.assign(config, { finePerDay: 20, borrowLimit: 3, loanDays: 14 });

const app = require('../app');
const M = require('../models');
const { connectDB } = require('../config/db');
const { supportsTransactions } = require('../services/transaction');
const { seed } = require('./seed');
const buildCases = require('../tests/cases');

const PASSWORD = 'TestOnly#12345';
Object.assign(config, { holdDays: 3 });

(async () => {
  const uri = new URL(process.env.TEST_MONGO_URI || config.mongoUri);
  if (!process.env.TEST_MONGO_URI) uri.pathname = '/library_test_db';
  if (!uri.pathname.endsWith('_test_db')) throw new Error('Refusing to run: test database name must end with _test_db');
  await connectDB(uri.toString());
  await seed(PASSWORD);

  const ctx = { tokens: {} };
  const extra = [];
  for (const n of ['a', 'b', 'c']) {
    const res = await request(app).post('/api/auth/register').send({ name: `Member ${n}`, email: `member.${n}@test.example`, phone: '0300', password: PASSWORD, confirmPassword: PASSWORD, acceptTerms: true });
    extra.push(res.body);
  }
  [ctx.memberA, ctx.memberB, ctx.memberC] = extra.map((e) => e.user._id);
  ctx.tokens.member = extra[0].token;
  for (const [role, email] of [['admin', 'admin@library.example'], ['librarian', 'sana@library.example']]) {
    ctx.tokens[role] = (await request(app).post('/api/auth/login').send({ email, password: PASSWORD })).body.token;
  }
  ctx.category = (await M.Category.findOne()).id;
  ctx.author = (await M.Author.findOne()).id;
  ctx.publisher = (await M.Publisher.findOne()).id;

  const tx = await supportsTransactions();
  const results = [];
  for (const { run, ...info } of buildCases(ctx)) {
    let actual; let status = 'Pass';
    try { actual = await run(); } catch (e) { status = 'Fail'; actual = e.message.slice(0, 300); }
    results.push({ ...info, actual, status });
    console.log(`${status === 'Pass' ? '✔' : '✘'} ${info.id} ${info.description}: ${actual}`);
  }
  const passed = results.filter((r) => r.status === 'Pass').length;
  const summary = { date: new Date().toISOString(), mongodb: (await mongoose.connection.db.admin().serverInfo()).version, transactions: tx, passed, total: results.length };
  console.log(`\n${passed}/${results.length} passed (MongoDB ${summary.mongodb}, transactions ${tx ? 'on' : 'off: fallback'})`);

  const suffix = tx ? '' : '-standalone';
  const out = path.join(__dirname, '..', '..', 'docs');
  fs.mkdirSync(out, { recursive: true });
  const cell = (s) => String(s).replace(/\|/g, '/').replace(/\n/g, ' ');
  fs.writeFileSync(path.join(out, `test-results${suffix}.json`), JSON.stringify({ summary, results }, null, 2));
  fs.writeFileSync(path.join(out, `test-results${suffix}.md`), [
    `# Test results\n\n${passed}/${results.length} passed. MongoDB ${summary.mongodb}, transactions ${tx ? 'enabled' : 'disabled (fallback)'}. Run ${summary.date}.\n`,
    '| ID | Description | Input | Expected | Actual | Status |', '|---|---|---|---|---|---|',
    ...results.map((r) => `| ${[r.id, r.description, r.input, r.expected, r.actual, r.status].map(cell).join(' | ')} |`),
  ].join('\n') + '\n');
  await mongoose.disconnect();
  process.exit(passed === results.length ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
