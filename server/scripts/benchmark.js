// Measures the same queries without and with indexes using explain("executionStats").
// Uses its own database (library_benchmark_db) with generated data.
const fs = require('fs');
const os = require('os');
const path = require('path');
const mongoose = require('mongoose');
const config = require('../config/env');
const { connectDB } = require('../config/db');
const indexes = require('../../database/indexes/indexes');
const { sampleIsbn } = require('./seed');

const SIZES = { books: 100000, users: 20000, borrowings: 200000, reservations: 50000 };
const REPEATS = 15;
const DAY = 86400000;

// Small seeded generator so that every run produces the same data distribution.
let state = 42;
const random = () => (state = (state * 48271) % 2147483647) / 2147483647;
const int = (n) => Math.floor(random() * n);
const { ObjectId } = mongoose.Types;

async function fill(db, name, count, make) {
  for (let start = 0; start < count; start += 5000) {
    await db.collection(name).insertMany(Array.from({ length: Math.min(5000, count - start) }, (_, i) => make(start + i)));
  }
}

function stages(plan) {
  if (!plan) return [];
  const self = plan.stage ? [plan.indexName ? `${plan.stage}(${plan.indexName})` : plan.stage] : [];
  return [...self, ...stages(plan.queryPlan), ...stages(plan.inputStage), ...(plan.inputStages || []).flatMap(stages)];
}

async function measure(db, q) {
  const cursor = () => db.collection(q.collection).find(q.filter);
  await cursor().toArray(); // warm the cache
  const times = [];
  let stats;
  for (let i = 0; i < REPEATS; i += 1) {
    stats = await cursor().explain('executionStats');
    const t = process.hrtime.bigint();
    await cursor().toArray();
    times.push(Number(process.hrtime.bigint() - t) / 1e6);
  }
  times.sort((a, b) => a - b);
  const s = stats.executionStats;
  return {
    plan: stages(stats.queryPlanner.winningPlan).join(' <- '),
    keysExamined: s.totalKeysExamined, docsExamined: s.totalDocsExamined, returned: s.nReturned,
    serverMs: s.executionTimeMillis, clientMedianMs: Number(times[Math.floor(REPEATS / 2)].toFixed(3)),
  };
}

(async () => {
  const uri = new URL(config.mongoUri);
  uri.pathname = '/library_benchmark_db';
  await connectDB(uri.toString());
  const { db } = mongoose.connection;
  await db.dropDatabase();

  console.log('Generating data...');
  const ids = (n) => Array.from({ length: n }, () => new ObjectId());
  const users = ids(SIZES.users); const books = ids(SIZES.books);
  const categories = ids(50); const authors = ids(5000);
  const words = ['Database', 'Network', 'Software', 'Algorithm', 'System', 'Design', 'Learning', 'Security', 'Cloud', 'Compiler'];
  const now = Date.now();

  await fill(db, 'users', SIZES.users, (i) => ({ _id: users[i], name: `User ${i}`, email: `user${i}@bench.example`, role: 'member' }));
  await fill(db, 'books', SIZES.books, (i) => ({
    _id: books[i], title: `${words[int(10)]} ${words[int(10)]} Volume ${i}`, isbn: sampleIsbn(i),
    category: categories[int(50)], authors: [authors[int(5000)]], publishedYear: 1950 + int(76), totalCopies: 3, availableCopies: int(4),
  }));
  await fill(db, 'borrowings', SIZES.borrowings, (i) => {
    const issueDate = new Date(now - int(720) * DAY);
    return {
      // (i, i % users) keeps every active (user, book) pair unique.
      user: users[i % SIZES.users], book: i < SIZES.books ? books[i] : books[int(SIZES.books)],
      issueDate, dueDate: new Date(issueDate.getTime() + 14 * DAY), status: i < 8000 ? 'issued' : 'returned',
    };
  });
  await fill(db, 'reservations', SIZES.reservations, (i) => {
    const r = random();
    return {
      user: users[i % SIZES.users], book: books[i], reservedAt: new Date(now - int(365) * DAY),
      status: r < 0.05 ? 'pending' : r < 0.75 ? 'fulfilled' : 'cancelled',
    };
  });

  const queries = [
    ['Q1', 'ISBN lookup', 'books', { isbn: sampleIsbn(54321) }],
    ['Q2', 'Member by email', 'users', { email: 'user12345@bench.example' }],
    ['Q3', 'Title prefix (case-sensitive)', 'books', { title: /^Database Cloud Volume 1/ }],
    ['Q4', 'Title substring (case-insensitive)', 'books', { title: /compiler/i }],
    ['Q5', 'Books in a category', 'books', { category: categories[7] }],
    ['Q6', 'Books by an author', 'books', { authors: authors[123] }],
    ['Q7', 'Borrowings of a member', 'borrowings', { user: users[500] }],
    ['Q8', 'Borrowings of a book', 'borrowings', { book: books[500] }],
    ['Q9', 'Overdue loans', 'borrowings', { status: 'issued', dueDate: { $lt: new Date(now - 30 * DAY) } }],
    ['Q10', 'Due in the next 3 days', 'borrowings', { dueDate: { $gte: new Date(now), $lte: new Date(now + 3 * DAY) } }],
    ['Q11', 'Pending reservations', 'reservations', { status: 'pending' }],
  ].map(([id, name, collection, filter]) => ({ id, name, collection, filter }));

  const results = [];
  console.log('Measuring without indexes...');
  for (const q of queries) results.push({ id: q.id, name: q.name, collection: q.collection, before: await measure(db, q) });
  console.log('Creating indexes...');
  const used = new Set(queries.map((q) => q.collection));
  for (const [collection, keys, options] of indexes) if (used.has(collection)) await db.collection(collection).createIndex(keys, options);
  console.log('Measuring with indexes...');
  for (const [i, q] of queries.entries()) results[i].after = await measure(db, q);

  const meta = {
    date: new Date().toISOString(), mongodb: (await db.admin().serverInfo()).version,
    cpu: `${os.cpus().length} x ${os.cpus()[0].model}`, memoryGB: Math.round(os.totalmem() / 2 ** 30),
    platform: `${os.type()} ${os.release()}`, repeats: REPEATS, sizes: SIZES,
  };
  const out = path.join(__dirname, '..', '..', 'docs');
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'performance-results.json'), JSON.stringify({ meta, results }, null, 2));
  const row = (r, phase) => { const m = r[phase]; return `| ${r.id} ${r.name} | ${phase} | ${m.plan} | ${m.keysExamined} | ${m.docsExamined} | ${m.returned} | ${m.serverMs} | ${m.clientMedianMs} |`; };
  fs.writeFileSync(path.join(out, 'performance-results.md'), [
    `# Query performance: before and after indexing\n\nMongoDB ${meta.mongodb}; ${meta.cpu}; ${meta.memoryGB} GB RAM. ${Object.entries(SIZES).map(([k, v]) => `${k}: ${v}`).join(', ')}. Client time is the median of ${REPEATS} runs.\n`,
    '| Query | Index | Winning plan | Keys examined | Docs examined | Returned | Server ms | Client median ms |', '|---|---|---|---|---|---|---|---|',
    ...results.flatMap((r) => [row(r, 'before'), row(r, 'after')]),
  ].join('\n') + '\n');
  console.table(results.map((r) => ({ q: r.id, beforeMs: r.before.clientMedianMs, afterMs: r.after.clientMedianMs, beforeDocs: r.before.docsExamined, afterDocs: r.after.docsExamined, ret: r.after.returned, plan: r.after.plan })));
  await mongoose.disconnect();
})().catch((e) => { console.error(e); process.exit(1); });
