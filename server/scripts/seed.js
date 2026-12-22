const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const config = require('../config/env');
const { connectDB } = require('../config/db');
const { setupDatabase } = require('../services/dbSetup');
const { calculateFine } = require('../services/loanService');
const M = require('../models');
const data = require('../../database/sample-data/data');

const DAY = 86400000;

/** Builds a valid ISBN-13 from a running number. */
function sampleIsbn(n) {
  const base = `978969${String(n).padStart(6, '0')}`;
  const sum = [...base].reduce((a, d, i) => a + Number(d) * (i % 2 ? 3 : 1), 0);
  return base + ((10 - (sum % 10)) % 10);
}

async function seed(password) {
  await setupDatabase({ drop: true });
  const daysAgo = (n) => new Date(Date.now() - n * DAY);
  const passwordHash = await bcrypt.hash(password, 10);

  const categories = await M.Category.create(data.categories.map((name) => ({ name, description: `${name} books` })));
  const authors = await M.Author.create(data.authors.map(([name, country]) => ({ name, country })));
  const publishers = await M.Publisher.create(data.publishers.map(([name, city], i) => ({ name, address: city, email: `contact${i + 1}@publisher.example` })));
  const books = await M.Book.create(data.books.map(([title, c, a, p, year, copies], i) => ({
    title, isbn: sampleIsbn(i + 1), category: categories[c]._id, authors: [authors[a]._id], publisher: publishers[p]._id,
    publishedYear: year, totalCopies: copies, availableCopies: copies, shelfNumber: `${'ABCDEFGH'[c]}-${(i % 5) + 1}`, edition: '1st',
  })));
  const staff = await M.User.create(data.staff.map(([name, email, role]) => ({ name, email, role, passwordHash })));
  const members = await M.User.create(data.members.map(([name, email], i) => ({
    name, email, passwordHash, phone: `0300-00000${String(i).padStart(2, '0')}`, address: { city: 'Faisalabad' }, registrationNumber: `LIB-${String(i + 1).padStart(4, '0')}`,
  })));

  for (const [m, b, issued, returned] of data.borrowings) {
    const issueDate = daysAgo(issued);
    const dueDate = new Date(issueDate.getTime() + config.loanDays * DAY);
    const returnDate = returned === null ? null : daysAgo(returned);
    const loan = await M.Borrowing.create({
      user: members[m]._id, book: books[b]._id, issuedBy: staff[1]._id, issueDate, dueDate, returnDate,
      status: returnDate ? 'returned' : 'issued',
    });
    if (!returnDate) {
      await M.Book.updateOne({ _id: books[b]._id }, { $inc: { availableCopies: -1 } });
      await M.User.updateOne({ _id: members[m]._id }, { $inc: { activeLoans: 1 } });
      continue;
    }
    const { daysLate, amount } = calculateFine(dueDate, returnDate);
    if (amount > 0) await M.Fine.create({ user: members[m]._id, borrowing: loan._id, daysLate, amount, book: books[b]._id });
  }

  await M.Reservation.create(data.reservations.map(([m, b, status, ago]) => ({ user: members[m]._id, book: books[b]._id, status, reservedAt: daysAgo(ago) })));
  for (const [m, amount, reason] of data.extraFines) await M.Fine.create({ user: members[m]._id, amount, reason });

  // Pay the first two fines so that collection reports have data.
  const fines = await M.Fine.find().sort({ createdAt: 1, _id: 1 }).limit(2);
  for (const [i, fine] of fines.entries()) {
    const amount = i === 0 ? fine.amount : Math.floor(fine.amount / 2);
    fine.set({ paidAmount: amount, status: amount === fine.amount ? 'paid' : 'unpaid' });
    await fine.save();
    await M.Payment.create({ fine: fine._id, user: fine.user, amount, receivedBy: staff[1]._id, method: 'cash' });
  }
}

async function counts() {
  return Object.fromEntries(await Promise.all(Object.values(M).map(async (m) => [m.collection.name, await m.countDocuments()])));
}

if (require.main === module) {
  (async () => {
    const password = process.env.SEED_PASSWORD;
    if (!password || password.length < 8) throw new Error('Set SEED_PASSWORD (8+ characters) in server/.env');
    await connectDB();
    console.log(`Seeding ${mongoose.connection.name} (existing data in it is deleted)...`);
    await seed(password);
    console.table(await counts());
    await mongoose.disconnect();
  })().catch((e) => { console.error(e.message); process.exit(1); });
}

module.exports = { seed, counts, sampleIsbn };
