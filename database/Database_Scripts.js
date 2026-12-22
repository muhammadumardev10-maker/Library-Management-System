// Library Management System: self-contained database script.
// Usage: mongosh Database_Scripts.js
// WARNING: drops and rebuilds the database library_scripts_db (not the application database).
// Sample users have placeholder password hashes; use "npm run seed" for accounts you can log in with.
db = db.getSiblingDB('library_scripts_db');
db.dropDatabase();
const validators = (() => {
// MongoDB $jsonSchema validators. Applied by server/scripts/setup-db.js, so bad
// data is rejected even when it is written from mongosh or Compass.
const str = (extra = {}) => ({ bsonType: 'string', ...extra });
const oid = { bsonType: 'objectId' };
const date = { bsonType: 'date' };
const num = (min) => ({ bsonType: ['int', 'long', 'double'], minimum: min });
const EMAIL = '^[^\\s@]+@[^\\s@]+\\.[^\\s@]{2,}$';

const schema = (required, properties, expr) => {
  const json = { $jsonSchema: { bsonType: 'object', required, properties } };
  return expr ? { $and: [json, { $expr: expr }] } : json;
};

const EXPORTED = {
  users: schema(['name', 'email', 'passwordHash', 'role'], {
    name: str({ minLength: 2 }),
    email: str({ pattern: EMAIL }),
    passwordHash: str(),
    role: { enum: ['admin', 'librarian', 'member'] },
    activeLoans: num(0),
  }),
  categories: schema(['name'], { name: str({ minLength: 1 }) }),
  authors: schema(['name'], { name: str({ minLength: 1 }) }),
  publishers: schema(['name'], { name: str({ minLength: 1 }), email: str({ pattern: EMAIL }) }),
  books: schema(
    ['title', 'isbn', 'category', 'authors', 'publisher', 'publishedYear', 'totalCopies', 'availableCopies'],
    {
      title: str({ minLength: 1 }),
      isbn: str({ pattern: '^97[89][0-9]{10}$' }),
      category: oid,
      authors: { bsonType: 'array', minItems: 1, items: oid },
      publisher: oid,
      publishedYear: num(1450),
      totalCopies: num(0),
      availableCopies: num(0),
    },
    { $lte: ['$availableCopies', '$totalCopies'] },
  ),
  borrowings: schema(
    ['user', 'book', 'issuedBy', 'issueDate', 'dueDate', 'status'],
    {
      user: oid, book: oid, issuedBy: oid, issueDate: date, dueDate: date,
      returnDate: { bsonType: ['date', 'null'] },
      status: { enum: ['issued', 'returned'] },
    },
    { $and: [
      { $gte: ['$dueDate', '$issueDate'] },
      { $or: [{ $eq: [{ $ifNull: ['$returnDate', null] }, null] }, { $gte: ['$returnDate', '$issueDate'] }] },
    ] },
  ),
  reservations: schema(['user', 'book', 'status', 'reservedAt'], {
    user: oid, book: oid, status: { enum: ['pending', 'fulfilled', 'cancelled', 'expired'] }, reservedAt: date,
  }),
  fines: schema(['user', 'amount', 'status', 'reason'], {
    user: oid, borrowing: oid, amount: num(0), paidAmount: num(0),
    status: { enum: ['unpaid', 'paid', 'waived'] },
    reason: { enum: ['overdue', 'damage', 'lost', 'other'] },
  }, { $lte: [{ $ifNull: ['$paidAmount', 0] }, '$amount'] }),
  settings: schema(['key', 'finePerDay', 'borrowLimit', 'loanDays'], { finePerDay: num(0), borrowLimit: num(1), loanDays: num(1) }),
  payments: schema(['fine', 'user', 'amount', 'receivedBy', 'paidAt'], {
    fine: oid, user: oid, amount: num(1), receivedBy: oid, paidAt: date,
  }),
};

return EXPORTED;
})();

const indexes = (() => {
// Single source of truth for indexes: [collection, keys, options]
const EXPORTED = [
  ['users', { email: 1 }, { unique: true, name: 'uniq_email' }],
  ['users', { role: 1, name: 1 }, { name: 'role_name' }],
  ['users', { registrationNumber: 1 }, { unique: true, name: 'uniq_registration', partialFilterExpression: { registrationNumber: { $type: 'string' } } }],
  ['settings', { key: 1 }, { unique: true, name: 'uniq_setting' }],
  ['books', { isbn: 1 }, { unique: true, name: 'uniq_isbn' }],
  ['books', { title: 1 }, { name: 'book_title' }],
  ['books', { category: 1 }, { name: 'book_category' }],
  ['books', { authors: 1 }, { name: 'book_author' }],
  ['books', { publisher: 1 }, { name: 'book_publisher' }],
  ['books', { publishedYear: 1 }, { name: 'book_year' }],
  ['categories', { name: 1 }, { unique: true, name: 'uniq_category' }],
  ['authors', { name: 1 }, { unique: true, name: 'uniq_author' }],
  ['publishers', { name: 1 }, { unique: true, name: 'uniq_publisher' }],
  ['borrowings', { user: 1, issueDate: -1 }, { name: 'borrowing_member' }],
  ['borrowings', { book: 1 }, { name: 'borrowing_book' }],
  ['borrowings', { dueDate: 1 }, { name: 'due_date' }],
  ['borrowings', { status: 1, dueDate: 1 }, { name: 'status_due' }],
  ['borrowings', { user: 1, book: 1 }, { unique: true, name: 'one_active_loan', partialFilterExpression: { status: 'issued' } }],
  ['reservations', { status: 1, reservedAt: 1 }, { name: 'reservation_status' }],
  ['reservations', { user: 1, book: 1 }, { unique: true, name: 'one_pending_reservation', partialFilterExpression: { status: 'pending' } }],
  ['fines', { user: 1, status: 1 }, { name: 'fine_member_status' }],
  ['fines', { borrowing: 1 }, { name: 'fine_borrowing' }],
  ['payments', { fine: 1 }, { name: 'payment_fine' }],
];

return EXPORTED;
})();

const reports = (() => {
// Aggregation pipelines as plain functions, shared by the API and mongosh.
const DAY = 86400000;

const lookupOne = (from, localField, as) => [
  { $lookup: { from, localField, foreignField: '_id', as } },
  { $unwind: `$${as}` },
];

const mostBorrowedBooks = ({ limit = 10 } = {}) => ['borrowings', [
  { $group: { _id: '$book', timesBorrowed: { $sum: 1 } } },
  { $sort: { timesBorrowed: -1, _id: 1 } },
  { $limit: limit },
  ...lookupOne('books', '_id', 'book'),
  { $project: { _id: 0, title: '$book.title', isbn: '$book.isbn', timesBorrowed: 1 } },
]];

const monthlyBorrowing = () => ['borrowings', [
  { $group: {
    _id: { $dateToString: { format: '%Y-%m', date: '$issueDate', timezone: 'Asia/Karachi' } },
    issued: { $sum: 1 },
    returned: { $sum: { $cond: [{ $eq: ['$status', 'returned'] }, 1, 0] } },
  } },
  { $sort: { _id: 1 } },
  { $project: { _id: 0, month: '$_id', issued: 1, returned: 1 } },
]];

const categoryDistribution = () => ['books', [
  { $group: {
    _id: '$category', titles: { $sum: 1 },
    totalCopies: { $sum: '$totalCopies' }, availableCopies: { $sum: '$availableCopies' },
  } },
  ...lookupOne('categories', '_id', 'category'),
  { $project: { _id: 0, category: '$category.name', titles: 1, totalCopies: 1, availableCopies: 1 } },
  { $sort: { titles: -1, category: 1 } },
]];

const topActiveMembers = ({ limit = 5 } = {}) => ['borrowings', [
  { $group: {
    _id: '$user', borrowings: { $sum: 1 },
    currentlyHolding: { $sum: { $cond: [{ $eq: ['$status', 'issued'] }, 1, 0] } },
  } },
  ...lookupOne('users', '_id', 'member'),
  { $match: { 'member.role': 'member' } },
  { $sort: { borrowings: -1, 'member.name': 1 } },
  { $limit: limit },
  { $project: { _id: 0, name: '$member.name', email: '$member.email', borrowings: 1, currentlyHolding: 1 } },
]];

const fineCollection = () => ['fines', [
  { $group: {
    _id: '$status', count: { $sum: 1 },
    billed: { $sum: '$amount' }, collected: { $sum: '$paidAmount' },
  } },
  { $project: {
    _id: 0, status: '$_id', count: 1, billed: 1, collected: 1,
    outstanding: { $cond: [{ $eq: ['$_id', 'unpaid'] }, { $subtract: ['$billed', '$collected'] }, 0] },
  } },
  { $sort: { status: 1 } },
]];

const overdueBooks = ({ now = new Date(), finePerDay = 20 } = {}) => ['borrowings', [
  { $match: { status: 'issued', dueDate: { $lt: now } } },
  ...lookupOne('users', 'user', 'member'),
  ...lookupOne('books', 'book', 'bookDoc'),
  { $project: {
    member: '$member.name', email: '$member.email', title: '$bookDoc.title', dueDate: 1,
    daysOverdue: { $ceil: { $divide: [{ $subtract: [now, '$dueDate'] }, DAY] } },
  } },
  { $project: {
    member: 1, email: 1, title: 1, dueDate: 1, daysOverdue: 1,
    estimatedFine: { $multiply: ['$daysOverdue', finePerDay] },
  } },
  { $facet: {
    rows: [{ $sort: { daysOverdue: -1 } }],
    total: [{ $count: 'count' }],
  } },
]];

const fineByMonth = () => ['payments', [
  { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$paidAt', timezone: 'Asia/Karachi' } }, collected: { $sum: '$amount' }, payments: { $sum: 1 } } },
  { $sort: { _id: 1 } },
  { $project: { _id: 0, month: '$_id', collected: 1, payments: 1 } },
]];

const EXPORTED = {
  fineByMonth, mostBorrowedBooks, monthlyBorrowing, categoryDistribution,
  topActiveMembers, fineCollection, overdueBooks,
};

return EXPORTED;
})();

const queries = (() => {
// The advanced queries, shared by the API and mongosh.
// Each entry returns [collection, 'find'|'aggregate', filterOrPipeline, options].
const escape = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const EXPORTED = {
  searchByTitle: ({ q = 'data' } = {}) =>
    ['books', 'find', { title: { $regex: escape(q), $options: 'i' } }, { sort: { title: 1 }, limit: 50, projection: { _id: 0, title: 1, isbn: 1, publishedYear: 1, availableCopies: 1 } }],

  searchByAuthor: ({ q = 'martin' } = {}) => ['authors', 'aggregate', [
    { $match: { name: { $regex: escape(q), $options: 'i' } } },
    { $lookup: { from: 'books', localField: '_id', foreignField: 'authors', as: 'books' } },
    { $unwind: '$books' },
    { $project: { _id: 0, author: '$name', title: '$books.title', year: '$books.publishedYear' } },
    { $sort: { author: 1, title: 1 } },
  ]],

  booksByCategory: ({ category = 'Databases' } = {}) => ['categories', 'aggregate', [
    { $match: { name: { $in: [category] } } },
    { $lookup: { from: 'books', localField: '_id', foreignField: 'category', as: 'books' } },
    { $unwind: '$books' },
    { $project: { _id: 0, category: '$name', title: '$books.title', available: '$books.availableCopies' } },
    { $sort: { title: 1 } },
  ]],

  availableBooks: () =>
    ['books', 'find', { availableCopies: { $gte: 1 } }, { sort: { title: 1 }, projection: { title: 1, availableCopies: 1, totalCopies: 1 } }],

  overdueRecords: ({ now = new Date() } = {}) => ['borrowings', 'aggregate', [
    { $match: { $and: [{ status: 'issued' }, { dueDate: { $lt: now } }] } },
    { $lookup: { from: 'users', localField: 'user', foreignField: '_id', as: 'member' } },
    { $unwind: '$member' },
    { $lookup: { from: 'books', localField: 'book', foreignField: '_id', as: 'bookDoc' } },
    { $unwind: '$bookDoc' },
    { $project: { _id: 0, member: '$member.name', title: '$bookDoc.title', issueDate: 1, dueDate: 1 } },
    { $sort: { dueDate: 1 } },
  ]],

  membersWithOutstandingFines: () => ['fines', 'aggregate', [
    { $match: { status: 'unpaid' } },
    { $group: { _id: '$user', outstanding: { $sum: { $subtract: ['$amount', '$paidAmount'] } }, fines: { $sum: 1 } } },
    { $match: { outstanding: { $gte: 1 } } },
    { $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'member' } },
    { $unwind: '$member' },
    { $project: { _id: 0, name: '$member.name', email: '$member.email', fines: 1, outstanding: 1 } },
    { $sort: { outstanding: -1 } },
  ]],

  mostBorrowedBooks: () => ['borrowings', 'aggregate', [
    { $group: { _id: '$book', times: { $sum: 1 } } },
    { $sort: { times: -1, _id: 1 } },
    { $limit: 5 },
    { $lookup: { from: 'books', localField: '_id', foreignField: '_id', as: 'book' } },
    { $unwind: '$book' },
    { $project: { _id: 0, title: '$book.title', times: 1 } },
  ]],

  mostActiveMembers: () => ['borrowings', 'aggregate', [
    { $group: { _id: '$user', total: { $sum: 1 } } },
    { $sort: { total: -1, _id: 1 } },
    { $limit: 5 },
    { $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'member' } },
    { $unwind: '$member' },
    { $project: { _id: 0, name: '$member.name', total: 1 } },
  ]],

  booksByYearRange: ({ from = 2000, to = 2015 } = {}) =>
    ['books', 'find', { publishedYear: { $gte: Number(from), $lte: Number(to) } }, { sort: { publishedYear: 1 }, projection: { title: 1, publishedYear: 1 } }],

  membersNeverBorrowed: () => ['users', 'aggregate', [
    { $match: { role: 'member' } },
    { $lookup: { from: 'borrowings', localField: '_id', foreignField: 'user', as: 'history' } },
    { $match: { history: { $size: 0 } } },
    { $project: { _id: 0, name: 1, email: 1 } },
    { $sort: { name: 1 } },
  ]],

  membersWithMultipleActiveLoans: () => ['borrowings', 'aggregate', [
    { $match: { status: 'issued' } },
    { $group: { _id: '$user', activeLoans: { $sum: 1 } } },
    { $match: { activeLoans: { $gte: 2 } } },
    { $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'member' } },
    { $unwind: '$member' },
    { $project: { _id: 0, name: '$member.name', activeLoans: 1 } },
    { $sort: { activeLoans: -1, name: 1 } },
  ]],

  busiestCategories: () => ['borrowings', 'aggregate', [
    { $lookup: { from: 'books', localField: 'book', foreignField: '_id', as: 'book' } },
    { $unwind: '$book' },
    { $group: { _id: '$book.category', borrowings: { $sum: 1 } } },
    { $lookup: { from: 'categories', localField: '_id', foreignField: '_id', as: 'category' } },
    { $unwind: '$category' },
    { $project: { _id: 0, category: '$category.name', borrowings: 1 } },
    { $sort: { borrowings: -1, category: 1 } },
    { $skip: 0 },
    { $limit: 5 },
  ]],

  recentOrScarceBooks: () => ['books', 'find',
    { $or: [{ publishedYear: { $gte: 2018 } }, { availableCopies: { $in: [0, 1] } }] },
    { sort: { publishedYear: -1 }, projection: { title: 1, publishedYear: 1, availableCopies: 1 }, limit: 10 }],
};

return EXPORTED;
})();

// 1. Collections and validators
for (const [name, validator] of Object.entries(validators)) db.createCollection(name, { validator });
// 2. Indexes
for (const [c, keys, options] of indexes) db.getCollection(c).createIndex(keys, options);
// 3. Sample data
const data = EJSON.deserialize({"users":[{"_id":{"$oid":"6b2a325daba9cb816affcd9b"},"name":"Bilal Librarian","email":"bilal@library.example","passwordHash":"SET_BY_SEED_SCRIPT","role":"librarian","membershipType":"student","isActive":true,"tokenVersion":0,"activeLoans":0,"createdAt":{"$date":"2026-12-22T08:18:37.104Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.104Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcd9a"},"name":"Sana Librarian","email":"sana@library.example","passwordHash":"SET_BY_SEED_SCRIPT","role":"librarian","membershipType":"student","isActive":true,"tokenVersion":0,"activeLoans":0,"createdAt":{"$date":"2026-12-22T08:18:37.104Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.104Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcd99"},"name":"System Admin","email":"admin@library.example","passwordHash":"SET_BY_SEED_SCRIPT","role":"admin","membershipType":"student","isActive":true,"tokenVersion":0,"activeLoans":0,"createdAt":{"$date":"2026-12-22T08:18:37.104Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.104Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcda7"},"name":"Danish Akram","email":"danish.akram@student.example","passwordHash":"SET_BY_SEED_SCRIPT","role":"member","phone":"0300-0000011","address":{"city":"Faisalabad"},"registrationNumber":"LIB-0012","membershipType":"student","isActive":true,"tokenVersion":0,"activeLoans":0,"createdAt":{"$date":"2026-12-22T08:18:37.111Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.111Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcdab"},"name":"Adeel Hussain","email":"adeel.hussain@student.example","passwordHash":"SET_BY_SEED_SCRIPT","role":"member","phone":"0300-0000015","address":{"city":"Faisalabad"},"registrationNumber":"LIB-0016","membershipType":"student","isActive":true,"tokenVersion":0,"activeLoans":0,"createdAt":{"$date":"2026-12-22T08:18:37.111Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.111Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcdaa"},"name":"Hira Nadeem","email":"hira.nadeem@student.example","passwordHash":"SET_BY_SEED_SCRIPT","role":"member","phone":"0300-0000014","address":{"city":"Faisalabad"},"registrationNumber":"LIB-0015","membershipType":"student","isActive":true,"tokenVersion":0,"activeLoans":0,"createdAt":{"$date":"2026-12-22T08:18:37.111Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.111Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcda9"},"name":"Kamran Shah","email":"kamran.shah@student.example","passwordHash":"SET_BY_SEED_SCRIPT","role":"member","phone":"0300-0000013","address":{"city":"Faisalabad"},"registrationNumber":"LIB-0014","membershipType":"student","isActive":true,"tokenVersion":0,"activeLoans":0,"createdAt":{"$date":"2026-12-22T08:18:37.111Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.111Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcd9c"},"name":"Ayesha Khan","email":"ayesha.khan@student.example","passwordHash":"SET_BY_SEED_SCRIPT","role":"member","phone":"0300-0000000","address":{"city":"Faisalabad"},"registrationNumber":"LIB-0001","membershipType":"student","isActive":true,"tokenVersion":0,"activeLoans":1,"createdAt":{"$date":"2026-12-22T08:18:37.111Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.136Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcda4"},"name":"Iqra Saleem","email":"iqra.saleem@student.example","passwordHash":"SET_BY_SEED_SCRIPT","role":"member","phone":"0300-0000008","address":{"city":"Faisalabad"},"registrationNumber":"LIB-0009","membershipType":"student","isActive":true,"tokenVersion":0,"activeLoans":0,"createdAt":{"$date":"2026-12-22T08:18:37.111Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.111Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcda8"},"name":"Rabia Aslam","email":"rabia.aslam@student.example","passwordHash":"SET_BY_SEED_SCRIPT","role":"member","phone":"0300-0000012","address":{"city":"Faisalabad"},"registrationNumber":"LIB-0013","membershipType":"student","isActive":true,"tokenVersion":0,"activeLoans":0,"createdAt":{"$date":"2026-12-22T08:18:37.111Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.111Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcda6"},"name":"Noor Fatima","email":"noor.fatima@student.example","passwordHash":"SET_BY_SEED_SCRIPT","role":"member","phone":"0300-0000010","address":{"city":"Faisalabad"},"registrationNumber":"LIB-0011","membershipType":"student","isActive":true,"tokenVersion":0,"activeLoans":0,"createdAt":{"$date":"2026-12-22T08:18:37.111Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.111Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcdac"},"name":"Mehwish Riaz","email":"mehwish.riaz@student.example","passwordHash":"SET_BY_SEED_SCRIPT","role":"member","phone":"0300-0000016","address":{"city":"Faisalabad"},"registrationNumber":"LIB-0017","membershipType":"student","isActive":true,"tokenVersion":0,"activeLoans":0,"createdAt":{"$date":"2026-12-22T08:18:37.111Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.111Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcda2"},"name":"Maryam Iqbal","email":"maryam.iqbal@student.example","passwordHash":"SET_BY_SEED_SCRIPT","role":"member","phone":"0300-0000006","address":{"city":"Faisalabad"},"registrationNumber":"LIB-0007","membershipType":"student","isActive":true,"tokenVersion":0,"activeLoans":0,"createdAt":{"$date":"2026-12-22T08:18:37.111Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.111Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcda1"},"name":"Usman Ahmed","email":"usman.ahmed@student.example","passwordHash":"SET_BY_SEED_SCRIPT","role":"member","phone":"0300-0000005","address":{"city":"Faisalabad"},"registrationNumber":"LIB-0006","membershipType":"student","isActive":true,"tokenVersion":0,"activeLoans":0,"createdAt":{"$date":"2026-12-22T08:18:37.111Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.111Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcda0"},"name":"Zainab Ali","email":"zainab.ali@student.example","passwordHash":"SET_BY_SEED_SCRIPT","role":"member","phone":"0300-0000004","address":{"city":"Faisalabad"},"registrationNumber":"LIB-0005","membershipType":"student","isActive":true,"tokenVersion":0,"activeLoans":1,"createdAt":{"$date":"2026-12-22T08:18:37.111Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.175Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcda5"},"name":"Saad Mehmood","email":"saad.mehmood@student.example","passwordHash":"SET_BY_SEED_SCRIPT","role":"member","phone":"0300-0000009","address":{"city":"Faisalabad"},"registrationNumber":"LIB-0010","membershipType":"student","isActive":true,"tokenVersion":0,"activeLoans":0,"createdAt":{"$date":"2026-12-22T08:18:37.111Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.111Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcda3"},"name":"Hassan Javed","email":"hassan.javed@student.example","passwordHash":"SET_BY_SEED_SCRIPT","role":"member","phone":"0300-0000007","address":{"city":"Faisalabad"},"registrationNumber":"LIB-0008","membershipType":"student","isActive":true,"tokenVersion":0,"activeLoans":1,"createdAt":{"$date":"2026-12-22T08:18:37.111Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.187Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcd9f"},"name":"Hamza Tariq","email":"hamza.tariq@student.example","passwordHash":"SET_BY_SEED_SCRIPT","role":"member","phone":"0300-0000003","address":{"city":"Faisalabad"},"registrationNumber":"LIB-0004","membershipType":"student","isActive":true,"tokenVersion":0,"activeLoans":1,"createdAt":{"$date":"2026-12-22T08:18:37.111Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.164Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcd9e"},"name":"Fatima Noor","email":"fatima.noor@student.example","passwordHash":"SET_BY_SEED_SCRIPT","role":"member","phone":"0300-0000002","address":{"city":"Faisalabad"},"registrationNumber":"LIB-0003","membershipType":"student","isActive":true,"tokenVersion":0,"activeLoans":1,"createdAt":{"$date":"2026-12-22T08:18:37.111Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.154Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcd9d"},"name":"Ali Raza","email":"ali.raza@student.example","passwordHash":"SET_BY_SEED_SCRIPT","role":"member","phone":"0300-0000001","address":{"city":"Faisalabad"},"registrationNumber":"LIB-0002","membershipType":"student","isActive":true,"tokenVersion":0,"activeLoans":1,"createdAt":{"$date":"2026-12-22T08:18:37.111Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.144Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcdae"},"name":"Amna Sheikh","email":"amna.sheikh@student.example","passwordHash":"SET_BY_SEED_SCRIPT","role":"member","phone":"0300-0000018","address":{"city":"Faisalabad"},"registrationNumber":"LIB-0019","membershipType":"student","isActive":true,"tokenVersion":0,"activeLoans":0,"createdAt":{"$date":"2026-12-22T08:18:37.111Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.111Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcdad"},"name":"Talha Younas","email":"talha.younas@student.example","passwordHash":"SET_BY_SEED_SCRIPT","role":"member","phone":"0300-0000017","address":{"city":"Faisalabad"},"registrationNumber":"LIB-0018","membershipType":"student","isActive":true,"tokenVersion":0,"activeLoans":0,"createdAt":{"$date":"2026-12-22T08:18:37.111Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.111Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcdaf"},"name":"Farhan Malik","email":"farhan.malik@student.example","passwordHash":"SET_BY_SEED_SCRIPT","role":"member","phone":"0300-0000019","address":{"city":"Faisalabad"},"registrationNumber":"LIB-0020","membershipType":"student","isActive":true,"tokenVersion":0,"activeLoans":0,"createdAt":{"$date":"2026-12-22T08:18:37.111Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.111Z"}}],"categories":[{"_id":{"$oid":"6b2a325daba9cb816affcd61"},"name":"Databases","description":"Databases books","status":"active","createdAt":{"$date":"2026-12-22T08:18:37.042Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.042Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcd62"},"name":"Software Engineering","description":"Software Engineering books","status":"active","createdAt":{"$date":"2026-12-22T08:18:37.043Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.043Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcd66"},"name":"Literature","description":"Literature books","status":"active","createdAt":{"$date":"2026-12-22T08:18:37.043Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.043Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcd63"},"name":"Programming","description":"Programming books","status":"active","createdAt":{"$date":"2026-12-22T08:18:37.043Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.043Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcd65"},"name":"Artificial Intelligence","description":"Artificial Intelligence books","status":"active","createdAt":{"$date":"2026-12-22T08:18:37.043Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.043Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcd64"},"name":"Computer Networks","description":"Computer Networks books","status":"active","createdAt":{"$date":"2026-12-22T08:18:37.043Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.043Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcd67"},"name":"Mathematics","description":"Mathematics books","status":"active","createdAt":{"$date":"2026-12-22T08:18:37.043Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.043Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcd68"},"name":"Business","description":"Business books","status":"active","createdAt":{"$date":"2026-12-22T08:18:37.043Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.043Z"}}],"authors":[{"_id":{"$oid":"6b2a325daba9cb816affcd6c"},"name":"Robert C. Martin","country":"USA","createdAt":{"$date":"2026-12-22T08:18:37.057Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.057Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcd6b"},"name":"Kristina Chodorow","country":"USA","createdAt":{"$date":"2026-12-22T08:18:37.057Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.057Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcd69"},"name":"Abraham Silberschatz","country":"USA","createdAt":{"$date":"2026-12-22T08:18:37.057Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.057Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcd6d"},"name":"Ian Sommerville","country":"UK","createdAt":{"$date":"2026-12-22T08:18:37.057Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.057Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcd6f"},"name":"Stuart Russell","country":"UK","createdAt":{"$date":"2026-12-22T08:18:37.057Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.057Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcd6a"},"name":"Ramez Elmasri","country":"USA","createdAt":{"$date":"2026-12-22T08:18:37.057Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.057Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcd6e"},"name":"Andrew S. Tanenbaum","country":"Netherlands","createdAt":{"$date":"2026-12-22T08:18:37.057Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.057Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcd70"},"name":"Martin Fowler","country":"UK","createdAt":{"$date":"2026-12-22T08:18:37.057Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.057Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcd71"},"name":"Bjarne Stroustrup","country":"Denmark","createdAt":{"$date":"2026-12-22T08:18:37.057Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.057Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcd72"},"name":"Jane Austen","country":"UK","createdAt":{"$date":"2026-12-22T08:18:37.057Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.057Z"}}],"publishers":[{"_id":{"$oid":"6b2a325daba9cb816affcd75"},"name":"McGraw-Hill","address":"New York","email":"contact3@publisher.example","createdAt":{"$date":"2026-12-22T08:18:37.066Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.066Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcd7a"},"name":"Cambridge University Press","address":"Cambridge","email":"contact8@publisher.example","createdAt":{"$date":"2026-12-22T08:18:37.066Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.066Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcd79"},"name":"Penguin Books","address":"London","email":"contact7@publisher.example","createdAt":{"$date":"2026-12-22T08:18:37.066Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.066Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcd74"},"name":"O'Reilly Media","address":"Sebastopol","email":"contact2@publisher.example","createdAt":{"$date":"2026-12-22T08:18:37.066Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.066Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcd78"},"name":"MIT Press","address":"Cambridge","email":"contact6@publisher.example","createdAt":{"$date":"2026-12-22T08:18:37.066Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.066Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcd76"},"name":"Addison-Wesley","address":"Boston","email":"contact4@publisher.example","createdAt":{"$date":"2026-12-22T08:18:37.066Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.066Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcd73"},"name":"Pearson","address":"London","email":"contact1@publisher.example","createdAt":{"$date":"2026-12-22T08:18:37.066Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.066Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcd77"},"name":"Wiley","address":"Hoboken","email":"contact5@publisher.example","createdAt":{"$date":"2026-12-22T08:18:37.066Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.066Z"}}],"books":[{"_id":{"$oid":"6b2a325daba9cb816affcd7e"},"title":"Scaling MongoDB","isbn":"9789690000040","category":{"$oid":"6b2a325daba9cb816affcd61"},"authors":[{"$oid":"6b2a325daba9cb816affcd6b"}],"publisher":{"$oid":"6b2a325daba9cb816affcd74"},"publishedYear":2011,"totalCopies":1,"availableCopies":0,"language":"English","edition":"1st","shelfNumber":"A-4","createdAt":{"$date":"2026-12-22T08:18:37.075Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.172Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcd7b"},"title":"Database System Concepts","isbn":"9789690000019","category":{"$oid":"6b2a325daba9cb816affcd61"},"authors":[{"$oid":"6b2a325daba9cb816affcd69"}],"publisher":{"$oid":"6b2a325daba9cb816affcd75"},"publishedYear":2019,"totalCopies":5,"availableCopies":5,"language":"English","edition":"1st","shelfNumber":"A-1","createdAt":{"$date":"2026-12-22T08:18:37.075Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.075Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcd7d"},"title":"MongoDB: The Definitive Guide","isbn":"9789690000033","category":{"$oid":"6b2a325daba9cb816affcd61"},"authors":[{"$oid":"6b2a325daba9cb816affcd6b"}],"publisher":{"$oid":"6b2a325daba9cb816affcd74"},"publishedYear":2019,"totalCopies":3,"availableCopies":2,"language":"English","edition":"1st","shelfNumber":"A-3","createdAt":{"$date":"2026-12-22T08:18:37.075Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.131Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcd84"},"title":"The C++ Programming Language","isbn":"9789690000101","category":{"$oid":"6b2a325daba9cb816affcd63"},"authors":[{"$oid":"6b2a325daba9cb816affcd71"}],"publisher":{"$oid":"6b2a325daba9cb816affcd76"},"publishedYear":2013,"totalCopies":3,"availableCopies":3,"language":"English","edition":"1st","shelfNumber":"C-5","createdAt":{"$date":"2026-12-22T08:18:37.075Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.075Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcd80"},"title":"Clean Architecture","isbn":"9789690000064","category":{"$oid":"6b2a325daba9cb816affcd62"},"authors":[{"$oid":"6b2a325daba9cb816affcd6c"}],"publisher":{"$oid":"6b2a325daba9cb816affcd73"},"publishedYear":2017,"totalCopies":2,"availableCopies":2,"language":"English","edition":"1st","shelfNumber":"B-1","createdAt":{"$date":"2026-12-22T08:18:37.075Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.075Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcd82"},"title":"Refactoring","isbn":"9789690000088","category":{"$oid":"6b2a325daba9cb816affcd62"},"authors":[{"$oid":"6b2a325daba9cb816affcd70"}],"publisher":{"$oid":"6b2a325daba9cb816affcd76"},"publishedYear":2018,"totalCopies":2,"availableCopies":2,"language":"English","edition":"1st","shelfNumber":"B-3","createdAt":{"$date":"2026-12-22T08:18:37.075Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.075Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcd7f"},"title":"Clean Code","isbn":"9789690000057","category":{"$oid":"6b2a325daba9cb816affcd62"},"authors":[{"$oid":"6b2a325daba9cb816affcd6c"}],"publisher":{"$oid":"6b2a325daba9cb816affcd73"},"publishedYear":2008,"totalCopies":4,"availableCopies":4,"language":"English","edition":"1st","shelfNumber":"B-5","createdAt":{"$date":"2026-12-22T08:18:37.075Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.075Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcd7c"},"title":"Fundamentals of Database Systems","isbn":"9789690000026","category":{"$oid":"6b2a325daba9cb816affcd61"},"authors":[{"$oid":"6b2a325daba9cb816affcd6a"}],"publisher":{"$oid":"6b2a325daba9cb816affcd73"},"publishedYear":2015,"totalCopies":4,"availableCopies":4,"language":"English","edition":"1st","shelfNumber":"A-2","createdAt":{"$date":"2026-12-22T08:18:37.075Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.075Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcd83"},"title":"UML Distilled","isbn":"9789690000095","category":{"$oid":"6b2a325daba9cb816affcd62"},"authors":[{"$oid":"6b2a325daba9cb816affcd70"}],"publisher":{"$oid":"6b2a325daba9cb816affcd76"},"publishedYear":2003,"totalCopies":2,"availableCopies":2,"language":"English","edition":"1st","shelfNumber":"B-4","createdAt":{"$date":"2026-12-22T08:18:37.075Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.075Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcd81"},"title":"Software Engineering","isbn":"9789690000071","category":{"$oid":"6b2a325daba9cb816affcd62"},"authors":[{"$oid":"6b2a325daba9cb816affcd6d"}],"publisher":{"$oid":"6b2a325daba9cb816affcd73"},"publishedYear":2015,"totalCopies":5,"availableCopies":4,"language":"English","edition":"1st","shelfNumber":"B-2","createdAt":{"$date":"2026-12-22T08:18:37.075Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.142Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcd89"},"title":"Distributed Systems","isbn":"9789690000156","category":{"$oid":"6b2a325daba9cb816affcd64"},"authors":[{"$oid":"6b2a325daba9cb816affcd6e"}],"publisher":{"$oid":"6b2a325daba9cb816affcd73"},"publishedYear":2007,"totalCopies":2,"availableCopies":2,"language":"English","edition":"1st","shelfNumber":"D-5","createdAt":{"$date":"2026-12-22T08:18:37.075Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.075Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcd85"},"title":"Programming: Principles and Practice Using C++","isbn":"9789690000118","category":{"$oid":"6b2a325daba9cb816affcd63"},"authors":[{"$oid":"6b2a325daba9cb816affcd71"}],"publisher":{"$oid":"6b2a325daba9cb816affcd76"},"publishedYear":2014,"totalCopies":2,"availableCopies":2,"language":"English","edition":"1st","shelfNumber":"C-1","createdAt":{"$date":"2026-12-22T08:18:37.075Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.075Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcd8e"},"title":"Operating System Concepts","isbn":"9789690000200","category":{"$oid":"6b2a325daba9cb816affcd63"},"authors":[{"$oid":"6b2a325daba9cb816affcd69"}],"publisher":{"$oid":"6b2a325daba9cb816affcd75"},"publishedYear":2018,"totalCopies":3,"availableCopies":3,"language":"English","edition":"1st","shelfNumber":"C-5","createdAt":{"$date":"2026-12-22T08:18:37.075Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.075Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcd8b"},"title":"Human Compatible","isbn":"9789690000170","category":{"$oid":"6b2a325daba9cb816affcd65"},"authors":[{"$oid":"6b2a325daba9cb816affcd6f"}],"publisher":{"$oid":"6b2a325daba9cb816affcd73"},"publishedYear":2019,"totalCopies":2,"availableCopies":2,"language":"English","edition":"1st","shelfNumber":"E-2","createdAt":{"$date":"2026-12-22T08:18:37.075Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.075Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcd8f"},"title":"Patterns of Enterprise Application Architecture","isbn":"9789690000217","category":{"$oid":"6b2a325daba9cb816affcd62"},"authors":[{"$oid":"6b2a325daba9cb816affcd70"}],"publisher":{"$oid":"6b2a325daba9cb816affcd76"},"publishedYear":2002,"totalCopies":2,"availableCopies":2,"language":"English","edition":"1st","shelfNumber":"B-1","createdAt":{"$date":"2026-12-22T08:18:37.075Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.075Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcd90"},"title":"Persuasion","isbn":"9789690000224","category":{"$oid":"6b2a325daba9cb816affcd66"},"authors":[{"$oid":"6b2a325daba9cb816affcd72"}],"publisher":{"$oid":"6b2a325daba9cb816affcd73"},"publishedYear":1817,"totalCopies":1,"availableCopies":1,"language":"English","edition":"1st","shelfNumber":"F-2","createdAt":{"$date":"2026-12-22T08:18:37.075Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.075Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcd91"},"title":"Discrete Mathematics Workbook","isbn":"9789690000231","category":{"$oid":"6b2a325daba9cb816affcd67"},"authors":[{"$oid":"6b2a325daba9cb816affcd6a"}],"publisher":{"$oid":"6b2a325daba9cb816affcd77"},"publishedYear":2016,"totalCopies":3,"availableCopies":3,"language":"English","edition":"1st","shelfNumber":"G-3","createdAt":{"$date":"2026-12-22T08:18:37.075Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.075Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcd92"},"title":"Linear Algebra Notes","isbn":"9789690000248","category":{"$oid":"6b2a325daba9cb816affcd67"},"authors":[{"$oid":"6b2a325daba9cb816affcd6f"}],"publisher":{"$oid":"6b2a325daba9cb816affcd78"},"publishedYear":2012,"totalCopies":2,"availableCopies":2,"language":"English","edition":"1st","shelfNumber":"G-4","createdAt":{"$date":"2026-12-22T08:18:37.075Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.075Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcd93"},"title":"Algorithms in Practice","isbn":"9789690000255","category":{"$oid":"6b2a325daba9cb816affcd63"},"authors":[{"$oid":"6b2a325daba9cb816affcd71"}],"publisher":{"$oid":"6b2a325daba9cb816affcd78"},"publishedYear":2021,"totalCopies":4,"availableCopies":4,"language":"English","edition":"1st","shelfNumber":"C-5","createdAt":{"$date":"2026-12-22T08:18:37.075Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.075Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcd94"},"title":"Network Security Basics","isbn":"9789690000262","category":{"$oid":"6b2a325daba9cb816affcd64"},"authors":[{"$oid":"6b2a325daba9cb816affcd6e"}],"publisher":{"$oid":"6b2a325daba9cb816affcd77"},"publishedYear":2020,"totalCopies":2,"availableCopies":2,"language":"English","edition":"1st","shelfNumber":"D-1","createdAt":{"$date":"2026-12-22T08:18:37.075Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.075Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcd86"},"title":"Agile Software Development","isbn":"9789690000125","category":{"$oid":"6b2a325daba9cb816affcd62"},"authors":[{"$oid":"6b2a325daba9cb816affcd6c"}],"publisher":{"$oid":"6b2a325daba9cb816affcd73"},"publishedYear":2002,"totalCopies":1,"availableCopies":1,"language":"English","edition":"1st","shelfNumber":"B-2","createdAt":{"$date":"2026-12-22T08:18:37.075Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.075Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcd95"},"title":"Data Warehousing Primer","isbn":"9789690000279","category":{"$oid":"6b2a325daba9cb816affcd61"},"authors":[{"$oid":"6b2a325daba9cb816affcd6a"}],"publisher":{"$oid":"6b2a325daba9cb816affcd77"},"publishedYear":2017,"totalCopies":2,"availableCopies":2,"language":"English","edition":"1st","shelfNumber":"A-2","createdAt":{"$date":"2026-12-22T08:18:37.075Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.075Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcd87"},"title":"Computer Networks","isbn":"9789690000132","category":{"$oid":"6b2a325daba9cb816affcd64"},"authors":[{"$oid":"6b2a325daba9cb816affcd6e"}],"publisher":{"$oid":"6b2a325daba9cb816affcd73"},"publishedYear":2011,"totalCopies":4,"availableCopies":3,"language":"English","edition":"1st","shelfNumber":"D-3","createdAt":{"$date":"2026-12-22T08:18:37.075Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.162Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcd96"},"title":"Software Project Management","isbn":"9789690000286","category":{"$oid":"6b2a325daba9cb816affcd68"},"authors":[{"$oid":"6b2a325daba9cb816affcd6d"}],"publisher":{"$oid":"6b2a325daba9cb816affcd7a"},"publishedYear":2016,"totalCopies":3,"availableCopies":3,"language":"English","edition":"1st","shelfNumber":"H-3","createdAt":{"$date":"2026-12-22T08:18:37.075Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.075Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcd8c"},"title":"Pride and Prejudice","isbn":"9789690000187","category":{"$oid":"6b2a325daba9cb816affcd66"},"authors":[{"$oid":"6b2a325daba9cb816affcd72"}],"publisher":{"$oid":"6b2a325daba9cb816affcd73"},"publishedYear":1813,"totalCopies":3,"availableCopies":3,"language":"English","edition":"1st","shelfNumber":"F-3","createdAt":{"$date":"2026-12-22T08:18:37.075Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.075Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcd8a"},"title":"Artificial Intelligence: A Modern Approach","isbn":"9789690000163","category":{"$oid":"6b2a325daba9cb816affcd65"},"authors":[{"$oid":"6b2a325daba9cb816affcd6f"}],"publisher":{"$oid":"6b2a325daba9cb816affcd73"},"publishedYear":2020,"totalCopies":4,"availableCopies":2,"language":"English","edition":"1st","shelfNumber":"E-1","createdAt":{"$date":"2026-12-22T08:18:37.075Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.185Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcd98"},"title":"Sense and Sensibility","isbn":"9789690000309","category":{"$oid":"6b2a325daba9cb816affcd66"},"authors":[{"$oid":"6b2a325daba9cb816affcd72"}],"publisher":{"$oid":"6b2a325daba9cb816affcd79"},"publishedYear":1811,"totalCopies":2,"availableCopies":2,"language":"English","edition":"1st","shelfNumber":"F-5","createdAt":{"$date":"2026-12-22T08:18:37.075Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.075Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcd97"},"title":"Digital Business Strategy","isbn":"9789690000293","category":{"$oid":"6b2a325daba9cb816affcd68"},"authors":[{"$oid":"6b2a325daba9cb816affcd70"}],"publisher":{"$oid":"6b2a325daba9cb816affcd7a"},"publishedYear":2022,"totalCopies":2,"availableCopies":2,"language":"English","edition":"1st","shelfNumber":"H-4","createdAt":{"$date":"2026-12-22T08:18:37.075Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.075Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcd8d"},"title":"Emma","isbn":"9789690000194","category":{"$oid":"6b2a325daba9cb816affcd66"},"authors":[{"$oid":"6b2a325daba9cb816affcd72"}],"publisher":{"$oid":"6b2a325daba9cb816affcd73"},"publishedYear":1815,"totalCopies":2,"availableCopies":2,"language":"English","edition":"1st","shelfNumber":"F-4","createdAt":{"$date":"2026-12-22T08:18:37.075Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.075Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcd88"},"title":"Modern Operating Systems","isbn":"9789690000149","category":{"$oid":"6b2a325daba9cb816affcd63"},"authors":[{"$oid":"6b2a325daba9cb816affcd6e"}],"publisher":{"$oid":"6b2a325daba9cb816affcd73"},"publishedYear":2014,"totalCopies":3,"availableCopies":3,"language":"English","edition":"1st","shelfNumber":"C-4","createdAt":{"$date":"2026-12-22T08:18:37.075Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.075Z"}}],"borrowings":[{"_id":{"$oid":"6b2a325daba9cb816affcdb0"},"user":{"$oid":"6b2a325daba9cb816affcd9c"},"book":{"$oid":"6b2a325daba9cb816affcd7b"},"issuedBy":{"$oid":"6b2a325daba9cb816affcd9a"},"issueDate":{"$date":"2026-09-23T08:18:37.123Z"},"dueDate":{"$date":"2026-10-07T08:18:37.123Z"},"returnDate":{"$date":"2026-10-03T08:18:37.123Z"},"status":"returned","renewals":0,"createdAt":{"$date":"2026-12-22T08:18:37.123Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.123Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcdb1"},"user":{"$oid":"6b2a325daba9cb816affcd9c"},"book":{"$oid":"6b2a325daba9cb816affcd7f"},"issuedBy":{"$oid":"6b2a325daba9cb816affcd9a"},"issueDate":{"$date":"2026-10-08T08:18:37.125Z"},"dueDate":{"$date":"2026-10-22T08:18:37.125Z"},"returnDate":{"$date":"2026-10-28T08:18:37.125Z"},"status":"returned","renewals":0,"createdAt":{"$date":"2026-12-22T08:18:37.125Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.125Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcdb3"},"user":{"$oid":"6b2a325daba9cb816affcd9c"},"book":{"$oid":"6b2a325daba9cb816affcd7d"},"issuedBy":{"$oid":"6b2a325daba9cb816affcd9a"},"issueDate":{"$date":"2026-12-12T08:18:37.128Z"},"dueDate":{"$date":"2026-12-26T08:18:37.128Z"},"returnDate":null,"status":"issued","renewals":0,"createdAt":{"$date":"2026-12-22T08:18:37.129Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.129Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcdb4"},"user":{"$oid":"6b2a325daba9cb816affcd9d"},"book":{"$oid":"6b2a325daba9cb816affcd7b"},"issuedBy":{"$oid":"6b2a325daba9cb816affcd9a"},"issueDate":{"$date":"2026-10-23T08:18:37.138Z"},"dueDate":{"$date":"2026-11-06T08:18:37.138Z"},"returnDate":{"$date":"2026-11-02T08:18:37.138Z"},"status":"returned","renewals":0,"createdAt":{"$date":"2026-12-22T08:18:37.138Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.138Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcdb5"},"user":{"$oid":"6b2a325daba9cb816affcd9d"},"book":{"$oid":"6b2a325daba9cb816affcd81"},"issuedBy":{"$oid":"6b2a325daba9cb816affcd9a"},"issueDate":{"$date":"2026-11-12T08:18:37.140Z"},"dueDate":{"$date":"2026-11-26T08:18:37.140Z"},"returnDate":null,"status":"issued","renewals":0,"createdAt":{"$date":"2026-12-22T08:18:37.140Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.140Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcdb6"},"user":{"$oid":"6b2a325daba9cb816affcd9e"},"book":{"$oid":"6b2a325daba9cb816affcd7f"},"issuedBy":{"$oid":"6b2a325daba9cb816affcd9a"},"issueDate":{"$date":"2026-11-02T08:18:37.147Z"},"dueDate":{"$date":"2026-11-16T08:18:37.147Z"},"returnDate":{"$date":"2026-11-12T08:18:37.147Z"},"status":"returned","renewals":0,"createdAt":{"$date":"2026-12-22T08:18:37.147Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.147Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcdb7"},"user":{"$oid":"6b2a325daba9cb816affcd9e"},"book":{"$oid":"6b2a325daba9cb816affcd8a"},"issuedBy":{"$oid":"6b2a325daba9cb816affcd9a"},"issueDate":{"$date":"2026-11-22T08:18:37.149Z"},"dueDate":{"$date":"2026-12-06T08:18:37.149Z"},"returnDate":null,"status":"issued","renewals":0,"createdAt":{"$date":"2026-12-22T08:18:37.149Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.149Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcdb8"},"user":{"$oid":"6b2a325daba9cb816affcd9f"},"book":{"$oid":"6b2a325daba9cb816affcd7b"},"issuedBy":{"$oid":"6b2a325daba9cb816affcd9a"},"issueDate":{"$date":"2026-11-07T08:18:37.156Z"},"dueDate":{"$date":"2026-11-21T08:18:37.156Z"},"returnDate":{"$date":"2026-11-27T08:18:37.156Z"},"status":"returned","renewals":0,"createdAt":{"$date":"2026-12-22T08:18:37.157Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.157Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcdba"},"user":{"$oid":"6b2a325daba9cb816affcd9f"},"book":{"$oid":"6b2a325daba9cb816affcd87"},"issuedBy":{"$oid":"6b2a325daba9cb816affcd9a"},"issueDate":{"$date":"2026-12-17T08:18:37.160Z"},"dueDate":{"$date":"2026-12-31T08:18:37.160Z"},"returnDate":null,"status":"issued","renewals":0,"createdAt":{"$date":"2026-12-22T08:18:37.160Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.160Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcdbb"},"user":{"$oid":"6b2a325daba9cb816affcda0"},"book":{"$oid":"6b2a325daba9cb816affcd7d"},"issuedBy":{"$oid":"6b2a325daba9cb816affcd9a"},"issueDate":{"$date":"2026-11-17T08:18:37.166Z"},"dueDate":{"$date":"2026-12-01T08:18:37.166Z"},"returnDate":{"$date":"2026-12-02T08:18:37.166Z"},"status":"returned","renewals":0,"createdAt":{"$date":"2026-12-22T08:18:37.166Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.166Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcdbd"},"user":{"$oid":"6b2a325daba9cb816affcda0"},"book":{"$oid":"6b2a325daba9cb816affcd7e"},"issuedBy":{"$oid":"6b2a325daba9cb816affcd9a"},"issueDate":{"$date":"2026-11-27T08:18:37.170Z"},"dueDate":{"$date":"2026-12-11T08:18:37.170Z"},"returnDate":null,"status":"issued","renewals":0,"createdAt":{"$date":"2026-12-22T08:18:37.170Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.170Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcdbe"},"user":{"$oid":"6b2a325daba9cb816affcda1"},"book":{"$oid":"6b2a325daba9cb816affcd7f"},"issuedBy":{"$oid":"6b2a325daba9cb816affcd9a"},"issueDate":{"$date":"2026-12-02T08:18:37.179Z"},"dueDate":{"$date":"2026-12-16T08:18:37.179Z"},"returnDate":{"$date":"2026-12-10T08:18:37.179Z"},"status":"returned","renewals":0,"createdAt":{"$date":"2026-12-22T08:18:37.179Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.179Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcdbf"},"user":{"$oid":"6b2a325daba9cb816affcda2"},"book":{"$oid":"6b2a325daba9cb816affcd81"},"issuedBy":{"$oid":"6b2a325daba9cb816affcd9a"},"issueDate":{"$date":"2026-12-07T08:18:37.181Z"},"dueDate":{"$date":"2026-12-21T08:18:37.181Z"},"returnDate":{"$date":"2026-12-19T08:18:37.181Z"},"status":"returned","renewals":0,"createdAt":{"$date":"2026-12-22T08:18:37.182Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.182Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcdc0"},"user":{"$oid":"6b2a325daba9cb816affcda3"},"book":{"$oid":"6b2a325daba9cb816affcd8a"},"issuedBy":{"$oid":"6b2a325daba9cb816affcd9a"},"issueDate":{"$date":"2026-12-14T08:18:37.183Z"},"dueDate":{"$date":"2026-12-28T08:18:37.183Z"},"returnDate":null,"status":"issued","renewals":0,"createdAt":{"$date":"2026-12-22T08:18:37.183Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.183Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcdc1"},"user":{"$oid":"6b2a325daba9cb816affcd9c"},"book":{"$oid":"6b2a325daba9cb816affcd88"},"issuedBy":{"$oid":"6b2a325daba9cb816affcd9a"},"issueDate":{"$date":"2026-08-14T08:18:37.191Z"},"dueDate":{"$date":"2026-08-28T08:18:37.191Z"},"returnDate":{"$date":"2026-08-26T08:18:37.191Z"},"status":"returned","renewals":0,"createdAt":{"$date":"2026-12-22T08:18:37.191Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.191Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcdc2"},"user":{"$oid":"6b2a325daba9cb816affcd9d"},"book":{"$oid":"6b2a325daba9cb816affcd7f"},"issuedBy":{"$oid":"6b2a325daba9cb816affcd9a"},"issueDate":{"$date":"2026-08-24T08:18:37.197Z"},"dueDate":{"$date":"2026-09-07T08:18:37.197Z"},"returnDate":{"$date":"2026-09-03T08:18:37.197Z"},"status":"returned","renewals":0,"createdAt":{"$date":"2026-12-22T08:18:37.197Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.197Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcdc3"},"user":{"$oid":"6b2a325daba9cb816affcda4"},"book":{"$oid":"6b2a325daba9cb816affcd80"},"issuedBy":{"$oid":"6b2a325daba9cb816affcd9a"},"issueDate":{"$date":"2026-09-13T08:18:37.198Z"},"dueDate":{"$date":"2026-09-27T08:18:37.198Z"},"returnDate":{"$date":"2026-10-13T08:18:37.198Z"},"status":"returned","renewals":0,"createdAt":{"$date":"2026-12-22T08:18:37.198Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.198Z"}}],"reservations":[{"_id":{"$oid":"6b2a325daba9cb816affcdc5"},"user":{"$oid":"6b2a325daba9cb816affcda1"},"book":{"$oid":"6b2a325daba9cb816affcd7e"},"status":"pending","reservedAt":{"$date":"2026-12-18T08:18:37.202Z"},"createdAt":{"$date":"2026-12-22T08:18:37.203Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.203Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcdc6"},"user":{"$oid":"6b2a325daba9cb816affcda2"},"book":{"$oid":"6b2a325daba9cb816affcd7e"},"status":"pending","reservedAt":{"$date":"2026-12-20T08:18:37.202Z"},"createdAt":{"$date":"2026-12-22T08:18:37.203Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.203Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcdc7"},"user":{"$oid":"6b2a325daba9cb816affcda4"},"book":{"$oid":"6b2a325daba9cb816affcd7d"},"status":"pending","reservedAt":{"$date":"2026-12-21T08:18:37.202Z"},"createdAt":{"$date":"2026-12-22T08:18:37.203Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.203Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcdc8"},"user":{"$oid":"6b2a325daba9cb816affcd9d"},"book":{"$oid":"6b2a325daba9cb816affcd8c"},"status":"cancelled","reservedAt":{"$date":"2026-12-02T08:18:37.202Z"},"createdAt":{"$date":"2026-12-22T08:18:37.203Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.203Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcdca"},"user":{"$oid":"6b2a325daba9cb816affcda5"},"book":{"$oid":"6b2a325daba9cb816affcd8a"},"status":"pending","reservedAt":{"$date":"2026-12-19T08:18:37.202Z"},"createdAt":{"$date":"2026-12-22T08:18:37.203Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.203Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcdc9"},"user":{"$oid":"6b2a325daba9cb816affcd9e"},"book":{"$oid":"6b2a325daba9cb816affcd7f"},"status":"fulfilled","reservedAt":{"$date":"2026-11-01T08:18:37.202Z"},"createdAt":{"$date":"2026-12-22T08:18:37.203Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.203Z"}}],"fines":[{"_id":{"$oid":"6b2a325daba9cb816affcdb2"},"user":{"$oid":"6b2a325daba9cb816affcd9c"},"borrowing":{"$oid":"6b2a325daba9cb816affcdb1"},"book":{"$oid":"6b2a325daba9cb816affcd7f"},"reason":"overdue","daysLate":6,"amount":120,"paidAmount":120,"status":"paid","createdAt":{"$date":"2026-12-22T08:18:37.127Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.215Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcdb9"},"user":{"$oid":"6b2a325daba9cb816affcd9f"},"borrowing":{"$oid":"6b2a325daba9cb816affcdb8"},"book":{"$oid":"6b2a325daba9cb816affcd7b"},"reason":"overdue","daysLate":6,"amount":120,"paidAmount":60,"status":"unpaid","createdAt":{"$date":"2026-12-22T08:18:37.159Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.222Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcdbc"},"user":{"$oid":"6b2a325daba9cb816affcda0"},"borrowing":{"$oid":"6b2a325daba9cb816affcdbb"},"book":{"$oid":"6b2a325daba9cb816affcd7d"},"reason":"overdue","daysLate":1,"amount":20,"paidAmount":0,"status":"unpaid","createdAt":{"$date":"2026-12-22T08:18:37.168Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.168Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcdc4"},"user":{"$oid":"6b2a325daba9cb816affcda4"},"borrowing":{"$oid":"6b2a325daba9cb816affcdc3"},"book":{"$oid":"6b2a325daba9cb816affcd80"},"reason":"overdue","daysLate":16,"amount":320,"paidAmount":0,"status":"unpaid","createdAt":{"$date":"2026-12-22T08:18:37.201Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.201Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcdcb"},"user":{"$oid":"6b2a325daba9cb816affcda3"},"reason":"damage","daysLate":0,"amount":500,"paidAmount":0,"status":"unpaid","createdAt":{"$date":"2026-12-22T08:18:37.208Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.208Z"}}],"payments":[{"_id":{"$oid":"6b2a325daba9cb816affcdcc"},"fine":{"$oid":"6b2a325daba9cb816affcdb2"},"user":{"$oid":"6b2a325daba9cb816affcd9c"},"amount":120,"method":"cash","status":"completed","receivedBy":{"$oid":"6b2a325daba9cb816affcd9a"},"paidAt":{"$date":"2026-12-22T08:18:37.219Z"},"createdAt":{"$date":"2026-12-22T08:18:37.219Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.219Z"}},{"_id":{"$oid":"6b2a325daba9cb816affcdcd"},"fine":{"$oid":"6b2a325daba9cb816affcdb9"},"user":{"$oid":"6b2a325daba9cb816affcd9f"},"amount":60,"method":"cash","status":"completed","receivedBy":{"$oid":"6b2a325daba9cb816affcd9a"},"paidAt":{"$date":"2026-12-22T08:18:37.223Z"},"createdAt":{"$date":"2026-12-22T08:18:37.223Z"},"updatedAt":{"$date":"2026-12-22T08:18:37.223Z"}}]});
for (const [name, docs] of Object.entries(data)) db.getCollection(name).insertMany(docs);
// 4. Advanced queries
for (const [name, build] of Object.entries(queries)) {
  const [c, method, spec, o = {}] = build();
  let cur = method === 'aggregate' ? db.getCollection(c).aggregate(spec) : db.getCollection(c).find(spec, o.projection || {});
  if (o.sort) cur = cur.sort(o.sort);
  if (o.limit) cur = cur.limit(o.limit);
  print(name + ': ' + cur.toArray().length + ' rows');
}
// 5. Aggregation reports
for (const [name, build] of Object.entries(reports)) {
  const [c, pipeline] = build();
  print('\n== ' + name + ' ==');
  printjson(db.getCollection(c).aggregate(pipeline).toArray());
}
