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

module.exports = {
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
