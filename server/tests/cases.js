// Test cases. Each run() returns the observed result as text and throws if it is wrong.
const assert = require('node:assert/strict');
const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../app');
const M = require('../models');
const reports = require('../aggregations');
const loans = require('../services/loanService');
const { sampleIsbn } = require('../scripts/seed');
const mailer = require('../services/mailer');

const DAY = 86400000;

module.exports = function buildCases(ctx) {
  const api = () => request(app);
  const as = (role) => ({ Authorization: `Bearer ${ctx.tokens[role]}` });
  const bookBody = (over = {}) => ({
    title: 'Test Driven Databases', isbn: sampleIsbn(900001), category: ctx.category, authors: [ctx.author],
    publisher: ctx.publisher, publishedYear: 2024, totalCopies: 1, ...over,
  });
  const post = (url, body, role = 'admin') => api().post(`/api${url}`).set(as(role)).send(body);
  const shown = (res) => `HTTP ${res.status}: ${res.body.message || 'OK'}`;
  const expect = (res, status) => { assert.equal(res.status, status, JSON.stringify(res.body)); return res; };

  const cases = [];
  const test = (id, description, input, expected, run) => cases.push({ id, description, input, expected, run });

  test('TC-01', 'Successful book insertion', 'POST /books with valid data (1 copy)', '201, availableCopies = 1', async () => {
    const res = expect(await post('/books', bookBody()), 201);
    assert.equal(res.body.availableCopies, 1);
    ctx.book = res.body._id;
    return `HTTP 201, availableCopies = ${res.body.availableCopies}`;
  });
  test('TC-02', 'Duplicate ISBN rejection', 'POST /books with the ISBN of TC-01', '409 duplicate value', async () =>
    shown(expect(await post('/books', bookBody({ title: 'Copy' })), 409)));
  test('TC-03', 'Invalid email rejection', 'POST /auth/register, email "not-an-email"', '400 validation error', async () =>
    shown(expect(await api().post('/api/auth/register').send({ name: 'Bad Mail', email: 'not-an-email', phone: '1', password: 'Password123', confirmPassword: 'Password123', acceptTerms: true }), 400)));
  test('TC-04', 'Missing required fields', 'POST /books with an empty body', '400 listing required fields', async () => {
    const res = expect(await post('/books', {}), 400);
    return `HTTP 400, ${res.body.errors.length} validation errors (title, isbn, ...)`;
  });
  test('TC-05', 'Negative book quantity rejection', 'POST /books, totalCopies = -3', '400 validation error', async () =>
    shown(expect(await post('/books', bookBody({ isbn: sampleIsbn(900002), totalCopies: -3 })), 400)));
  test('TC-06', 'Successful borrowing', 'Librarian issues the TC-01 book to member A', '201, stock 1 -> 0', async () => {
    const res = expect(await post('/borrowings', { userId: ctx.memberA, bookId: ctx.book }, 'librarian'), 201);
    const book = await M.Book.findById(ctx.book);
    assert.equal(book.availableCopies, 0);
    ctx.loan = res.body._id;
    return `HTTP 201, stock 1 -> ${book.availableCopies}`;
  });
  test('TC-07', 'Borrow an unavailable book', 'Issue the same book to member B', '409, no record created', async () => {
    const res = expect(await post('/borrowings', { userId: ctx.memberB, bookId: ctx.book }, 'librarian'), 409);
    assert.equal(await M.Borrowing.countDocuments({ book: ctx.book }), 1);
    return shown(res);
  });
  test('TC-08', 'Successful book return', 'POST /borrowings/:id/return', '200, status returned, stock 0 -> 1', async () => {
    const res = expect(await post(`/borrowings/${ctx.loan}/return`, {}, 'librarian'), 200);
    const book = await M.Book.findById(ctx.book);
    assert.equal(res.body.borrowing.status, 'returned');
    assert.equal(book.availableCopies, 1);
    return `HTTP 200, status ${res.body.borrowing.status}, stock ${book.availableCopies}`;
  });
  test('TC-09', 'Overdue borrowing detection', 'Issue a book, move issue/due date into the past, GET ?status=overdue', 'Loan listed with isOverdue = true', async () => {
    const res = expect(await post('/borrowings', { userId: ctx.memberB, bookId: ctx.book }, 'librarian'), 201);
    ctx.lateLoan = res.body._id;
    const now = Date.now();
    await M.Borrowing.collection.updateOne({ _id: new mongoose.Types.ObjectId(ctx.lateLoan) },
      { $set: { issueDate: new Date(now - 19 * DAY), dueDate: new Date(now - 5 * DAY + 60000) } });
    const list = expect(await api().get('/api/borrowings?status=overdue').set(as('librarian')), 200);
    const row = list.body.find((l) => l._id === ctx.lateLoan);
    assert.ok(row?.isOverdue);
    return `Listed, isOverdue = ${row.isOverdue}, estimated fine = ${row.estimatedFine}`;
  });
  test('TC-10', 'Fine calculation on late return', 'Return the loan about 5 days late at PKR 20/day', 'Fine = 5 x 20 = 100', async () => {
    const res = expect(await post(`/borrowings/${ctx.lateLoan}/return`, {}, 'librarian'), 200);
    assert.equal(res.body.fine.daysLate, 5);
    assert.equal(res.body.fine.amount, 100);
    return `daysLate = ${res.body.fine.daysLate}, amount = ${res.body.fine.amount}`;
  });
  test('TC-11', 'Unauthorized API access', 'GET /members with no token and with a forged token', '401 for both', async () => {
    const a = expect(await api().get('/api/members'), 401);
    const b = expect(await api().get('/api/members').set({ Authorization: 'Bearer forged.token.value' }), 401);
    return `HTTP ${a.status} and HTTP ${b.status}`;
  });
  test('TC-12', 'Role-based access restrictions', 'Member: add book, open dashboard. Librarian: create admin, change settings', '403 for all four', async () => {
    const results = [
      await post('/books', bookBody(), 'member'),
      await api().get('/api/dashboard').set(as('member')),
      await api().put('/api/settings').set(as('librarian')).send({ finePerDay: 0 }),
      await post('/users', { name: 'Evil Admin', email: 'evil@test.example', password: 'Password123', role: 'admin' }, 'librarian'),
    ];
    results.forEach((r) => assert.equal(r.status, 403));
    return results.map((r) => r.status).join(', ');
  });
  test('TC-13', 'Aggregation report correctness', 'Compare 4 pipelines with independent counts', 'All totals match', async () => {
    const run = (name) => { const [c, p] = reports[name]({ limit: 100 }); return mongoose.connection.db.collection(c).aggregate(p).toArray(); };
    const sum = (rows, k) => rows.reduce((a, r) => a + r[k], 0);
    const borrowingCount = await M.Borrowing.countDocuments();
    assert.equal(sum(await run('monthlyBorrowing'), 'issued'), borrowingCount);
    assert.equal(sum(await run('mostBorrowedBooks'), 'timesBorrowed'), borrowingCount);
    assert.equal(sum(await run('categoryDistribution'), 'titles'), await M.Book.countDocuments());
    const billed = (await M.Fine.find()).reduce((a, f) => a + f.amount, 0);
    assert.equal(sum(await run('fineCollection'), 'billed'), billed);
    const [overdue] = await run('overdueBooks');
    assert.equal(overdue.total[0]?.count || 0, await M.Borrowing.countDocuments({ status: 'issued', dueDate: { $lt: new Date() } }));
    return `Borrowings ${borrowingCount}, books ${await M.Book.countDocuments()}, fines billed ${billed}: all match`;
  });
  test('TC-14', 'Query performance before and after indexing', 'explain() on an ISBN lookup among 5,000 documents', 'COLLSCAN/5000 examined -> IXSCAN/1 examined', async () => {
    const c = mongoose.connection.db.collection('perf_probe');
    await c.insertMany(Array.from({ length: 5000 }, (_, i) => ({ isbn: sampleIsbn(i) })));
    const explain = async () => (await c.find({ isbn: sampleIsbn(2500) }).explain('executionStats'));
    const before = await explain();
    await c.createIndex({ isbn: 1 }, { unique: true });
    const after = await explain();
    await c.drop();
    assert.equal(before.executionStats.totalDocsExamined, 5000);
    assert.equal(after.executionStats.totalDocsExamined, 1);
    assert.match(JSON.stringify(after.queryPlanner.winningPlan), /IXSCAN|EXPRESS/);
    return `Before: ${before.executionStats.totalDocsExamined} examined; after: ${after.executionStats.totalDocsExamined} examined (index used)`;
  });
  test('TC-15', 'Borrowing limit enforced', 'Issue 4 different books to one member (limit 3)', 'First 3 succeed, 4th gets 409', async () => {
    const books = await M.Book.find({ availableCopies: { $gt: 1 } }).limit(4);
    const codes = [];
    for (const b of books) codes.push((await post('/borrowings', { userId: ctx.memberC, bookId: b.id }, 'librarian')).status);
    assert.deepEqual(codes, [201, 201, 201, 409]);
    return `Statuses ${codes.join(', ')}`;
  });
  test('TC-16', 'Concurrent requests for the last copy', '2 simultaneous issue requests for a 1-copy book', 'Exactly one 201, one 409, stock 0', async () => {
    const res = await Promise.all([ctx.memberA, ctx.memberB].map((userId) => post('/borrowings', { userId, bookId: ctx.book }, 'librarian')));
    const codes = res.map((r) => r.status).sort();
    assert.deepEqual(codes, [201, 409]);
    const book = await M.Book.findById(ctx.book);
    assert.equal(book.availableCopies, 0);
    return `Statuses ${codes.join(', ')}; stock ${book.availableCopies}`;
  });
  test('TC-17', 'Database validator rejects bad data written directly', 'insertOne into books (negative stock) and borrowings (return before issue)', 'Both rejected (code 121)', async () => {
    const db = mongoose.connection.db;
    const id = () => new mongoose.Types.ObjectId();
    const bad = [
      db.collection('books').insertOne({ title: 'x', isbn: sampleIsbn(900003), category: id(), authors: [id()], publisher: id(), publishedYear: 2020, totalCopies: 1, availableCopies: -1 }),
      db.collection('borrowings').insertOne({ user: id(), book: id(), issuedBy: id(), issueDate: new Date(), dueDate: new Date(Date.now() + DAY), returnDate: new Date(Date.now() - DAY), status: 'returned' }),
    ];
    // allSettled attaches handlers at once, so neither rejection goes unhandled.
    const codes = (await Promise.allSettled(bad)).map((r) => (r.status === 'rejected' ? r.reason.code : 'accepted'));
    assert.deepEqual(codes, [121, 121]);
    return `Error codes ${codes.join(', ')}`;
  });
  test('TC-18', 'Referential integrity on delete', 'DELETE a category and a book that are referenced', '409 for both', async () => {
    const a = expect(await api().delete(`/api/categories/${ctx.category}`).set(as('admin')), 409);
    const b = expect(await api().delete(`/api/books/${ctx.book}`).set(as('admin')), 409);
    return `${shown(a)} | ${shown(b)}`;
  });
  test('TC-19', 'Public registration cannot choose a role', 'POST /auth/register with role "admin"', 'Account created as member', async () => {
    const res = expect(await api().post('/api/auth/register').send({ name: 'Sneaky', email: 'sneaky@test.example', phone: '1', password: 'Password123', confirmPassword: 'Password123', acceptTerms: true, role: 'admin' }), 201);
    assert.equal(res.body.user.role, 'member');
    assert.equal(res.body.user.passwordHash, undefined);
    return `role = ${res.body.user.role}, password hash not returned`;
  });
  test('TC-20', 'Member data isolation', 'Member A lists loans with ?user=<member B>', 'Only member A records', async () => {
    const res = expect(await api().get(`/api/borrowings?user=${ctx.memberB}`).set(as('member')), 200);
    assert.ok(res.body.every((l) => l.user._id === ctx.memberA));
    return `${res.body.length} rows, all owned by member A`;
  });
  test('TC-21', 'Reservation queue is respected', 'Member B reserves a returned copy first; issue it to member A', '409 reserved; member B can borrow', async () => {
    const loan = await M.Borrowing.findOne({ book: ctx.book, status: 'issued' });
    await loans.returnBook(loan._id);
    expect(await post('/reservations', { userId: ctx.memberB, bookId: ctx.book }, 'librarian'), 201);
    const blocked = expect(await post('/borrowings', { userId: ctx.memberA, bookId: ctx.book }, 'librarian'), 409);
    expect(await post('/borrowings', { userId: ctx.memberB, bookId: ctx.book }, 'librarian'), 201);
    return `${shown(blocked)}; reserver got 201`;
  });
  test('TC-22', 'Fine payment and overpayment', 'Pay 500 then 100 against the 100 fine', '400, then fine marked paid', async () => {
    const fine = await M.Fine.findOne({ borrowing: ctx.lateLoan });
    const over = expect(await post('/payments', { fineId: fine.id, amount: 500 }, 'librarian'), 400);
    const ok = expect(await post('/payments', { fineId: fine.id, amount: 100 }, 'librarian'), 201);
    assert.equal(ok.body.fine.status, 'paid');
    return `HTTP ${over.status}, then status ${ok.body.fine.status}`;
  });
  test('TC-23', 'CRUD on every resource', 'Create, read, update, delete categories, authors, publishers, users, fines, reservations', 'All return 201/200/204', async () => {
    const book = await M.Book.findOne({ availableCopies: { $gt: 0 } });
    const spec = [
      ['categories', { name: 'Temp' }, { name: 'Temp 2' }],
      ['authors', { name: 'Temp Author' }, { country: 'PK' }],
      ['publishers', { name: 'Temp Press' }, { city: 'Lahore' }],
      ['users', { name: 'Temp User', email: 'temp@test.example', password: 'Password123' }, { phone: '1' }],
      ['fines', { userId: ctx.memberA, amount: 50 }, { amount: 60 }],
      ['reservations', { userId: ctx.memberA, bookId: book.id }, { status: 'cancelled' }],
    ];
    for (const [path, create, change] of spec) {
      const made = expect(await post(`/${path}`, create), 201);
      const url = `/api/${path}/${made.body._id}`;
      expect(await api().get(url).set(as('admin')), 200);
      expect(await api().put(url).set(as('admin')).send(change), 200);
      expect(await api().delete(url).set(as('admin')), 204);
    }
    const nb = expect(await post('/books', bookBody({ isbn: sampleIsbn(900004) })), 201);
    expect(await api().put(`/api/books/${nb.body._id}`).set(as('librarian')).send({ totalCopies: 5 }), 200);
    expect(await api().delete(`/api/books/${nb.body._id}`).set(as('admin')), 204);
    const old = await M.Borrowing.create({ user: ctx.memberA, book: book._id, issuedBy: ctx.memberA, issueDate: new Date(Date.now() - DAY), dueDate: new Date(), returnDate: new Date(), status: 'returned' });
    expect(await api().delete(`/api/borrowings/${old.id}`).set(as('admin')), 204);
    return `${spec.length} resources plus books completed; borrowing delete 204`;
  });
  test('TC-24', 'All reports and advanced queries respond', 'GET every /reports/:name and /queries/:name', 'All 200', async () => {
    const queries = require('../aggregations/queries');
    for (const name of Object.keys(reports)) expect(await api().get(`/api/reports/${name}`).set(as('admin')), 200);
    for (const name of Object.keys(queries)) expect(await api().get(`/api/queries/${name}`).set(as('admin')), 200);
    expect(await api().get('/api/dashboard').set(as('librarian')), 200);
    return `${Object.keys(reports).length} reports and ${Object.keys(queries).length} queries returned 200`;
  });
  const signUp = (email, over = {}) => api().post('/api/auth/register')
    .send({ name: 'Flow User', email, phone: '0300', password: 'Password123', confirmPassword: 'Password123', acceptTerms: true, ...over });

  test('TC-25', 'Successful registration and duplicate email', 'Register the same email twice', '201, then 409', async () => {
    expect(await signUp('flow@test.example'), 201);
    return `201, then ${shown(expect(await signUp('flow@test.example'), 409))}`;
  });
  test('TC-26', 'Login, HTTP-only cookie, wrong password, logout', 'Log in, call /auth/me with the cookie, log out', 'Cookie works; wrong password 401', async () => {
    const agent = request.agent(app);
    const ok = expect(await agent.post('/api/auth/login').send({ email: 'flow@test.example', password: 'Password123' }), 200);
    assert.match(ok.headers['set-cookie'][0], /HttpOnly/);
    expect(await agent.get('/api/auth/me'), 200);
    expect(await agent.post('/api/auth/logout'), 204);
    expect(await agent.get('/api/auth/me'), 401);
    expect(await api().post('/api/auth/login').send({ email: 'flow@test.example', password: 'Wrong12345' }), 401);
    return 'Cookie is HttpOnly; after logout 401; wrong password 401';
  });
  test('TC-27', 'Forgot, reset and change password', 'Request a link, reset once, reuse it, then change password', 'Reset works once; old sessions end', async () => {
    let token;
    const original = mailer.sendPasswordReset;
    mailer.sendPasswordReset = async (_email, t) => { token = t; };
    const old = expect(await api().post('/api/auth/login').send({ email: 'flow@test.example', password: 'Password123' }), 200).body.token;
    expect(await api().post('/api/auth/forgot-password').send({ email: 'flow@test.example' }), 200);
    mailer.sendPasswordReset = original;
    expect(await api().post('/api/auth/reset-password').send({ token, password: 'NewPassword123' }), 200);
    expect(await api().post('/api/auth/reset-password').send({ token, password: 'Another12345' }), 400);
    expect(await api().get('/api/auth/me').set({ Authorization: `Bearer ${old}` }), 401);
    const fresh = expect(await api().post('/api/auth/login').send({ email: 'flow@test.example', password: 'NewPassword123' }), 200).body.token;
    expect(await api().put('/api/auth/password').set({ Authorization: `Bearer ${fresh}` }).send({ currentPassword: 'NewPassword123', newPassword: 'Changed12345' }), 200);
    return 'Reset 200, reuse 400, old token 401, password change 200';
  });
  test('TC-28', 'Member management and weak password', 'Librarian adds, searches, deactivates a member', '201 and listed; weak password 400', async () => {
    const body = { name: 'Added Member', email: 'added@test.example', password: 'Password123', registrationNumber: 'T-1', membershipType: 'faculty' };
    const made = expect(await post('/members', body, 'librarian'), 201);
    assert.equal(made.body.role, 'member');
    expect(await post('/members', { ...body, email: 'weak@test.example', password: 'abc' }, 'librarian'), 400);
    const list = expect(await api().get('/api/members?q=T-1').set(as('librarian')), 200);
    assert.equal(list.body.length, 1);
    expect(await api().put(`/api/members/${made.body._id}`).set(as('librarian')).send({ isActive: false }), 200);
    expect(await api().post('/api/auth/login').send({ email: body.email, password: body.password }), 403);
    expect(await api().get(`/api/members/${made.body._id}/history`).set(as('librarian')), 200);
    return 'Created, found by registration number, deactivated (login 403)';
  });
  test('TC-29', 'Duplicate reservation and availability notice', 'Reserve the same book twice', '201 with notifiedAt, then 409', async () => {
    const book = await M.Book.findOne({ availableCopies: { $gt: 1 } });
    const first = expect(await post('/reservations', { bookId: book.id }, 'member'), 201);
    assert.ok(first.body.notifiedAt);
    return `201, member notified; second: ${shown(expect(await post('/reservations', { bookId: book.id }, 'member'), 409))}`;
  });
  test('TC-30', 'Settings change the fine rate', 'Admin sets finePerDay = 50, late return', 'Fine uses 50 per day', async () => {
    expect(await api().put('/api/settings').set(as('admin')).send({ finePerDay: 50 }), 200);
    const loan = await M.Borrowing.findOne({ status: 'issued', dueDate: { $lt: new Date() } });
    const res = expect(await post(`/borrowings/${loan.id}/return`, {}, 'librarian'), 200);
    assert.equal(res.body.fine.amount, res.body.fine.daysLate * 50);
    expect(await api().put('/api/settings').set(as('admin')).send({ finePerDay: 20 }), 200);
    return `${res.body.fine.daysLate} days x 50 = ${res.body.fine.amount}`;
  });
  return cases;
};
