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

module.exports = {
  fineByMonth, mostBorrowedBooks, monthlyBorrowing, categoryDistribution,
  topActiveMembers, fineCollection, overdueBooks,
};
