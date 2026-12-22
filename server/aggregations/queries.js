// The advanced queries, shared by the API and mongosh.
// Each entry returns [collection, 'find'|'aggregate', filterOrPipeline, options].
const escape = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

module.exports = {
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
