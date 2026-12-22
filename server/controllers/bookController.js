const { Book, Category, Author, Publisher, Borrowing, Reservation } = require('../models');
const { fail } = require('../services/errors');
const { escapeRegex } = require('../utils/rules');
const { pick } = require('./crudFactory');

const FIELDS = ['title', 'isbn', 'category', 'authors', 'publisher', 'publishedYear', 'totalCopies', 'shelfNumber', 'description', 'language', 'edition', 'coverImage'];
const POPULATE = [{ path: 'category', select: 'name' }, { path: 'authors', select: 'name' }, { path: 'publisher', select: 'name' }];

async function assertReferences(data) {
  if (data.category && !(await Category.exists({ _id: data.category }))) fail(400, 'Category does not exist');
  if (data.publisher && !(await Publisher.exists({ _id: data.publisher }))) fail(400, 'Publisher does not exist');
  if (data.authors) {
    const ids = [...new Set([].concat(data.authors).map(String))];
    if ((await Author.countDocuments({ _id: { $in: ids } })) !== ids.length) fail(400, 'One or more authors do not exist');
    data.authors = ids;
  }
}

async function list(req, res) {
  const { q, category, author, available } = req.query;
  const filter = {};
  if (typeof q === 'string' && q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    const authors = await Author.find({ name: rx }).distinct('_id');
    filter.$or = [{ title: rx }, { isbn: rx }, { authors: { $in: authors } }];
  }
  if (category) filter.category = category;
  if (author) filter.authors = author;
  if (available === 'true') filter.availableCopies = { $gt: 0 };
  const year = Number(req.query.year);
  if (Number.isInteger(year) && req.query.year) filter.publishedYear = year;
  const sorts = { title: { title: 1 }, newest: { publishedYear: -1, title: 1 }, oldest: { publishedYear: 1, title: 1 }, available: { availableCopies: -1, title: 1 } };
  const sort = Object.hasOwn(sorts, req.query.sort) ? sorts[req.query.sort] : sorts.title;
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 10));
  const [items, total] = await Promise.all([
    Book.find(filter).populate(POPULATE).sort(sort).skip((page - 1) * limit).limit(limit),
    Book.countDocuments(filter),
  ]);
  res.json({ items, total, page, pages: Math.ceil(total / limit) || 1 });
}

async function get(req, res) {
  res.json((await Book.findById(req.params.id).populate(POPULATE)) || fail(404, 'Book not found'));
}

async function create(req, res) {
  const data = pick(req.body, FIELDS);
  await assertReferences(data);
  res.status(201).json(await Book.create({ ...data, availableCopies: data.totalCopies }));
}

async function update(req, res) {
  const data = pick(req.body, FIELDS);
  await assertReferences(data);
  const book = (await Book.findById(req.params.id)) || fail(404, 'Book not found');
  const stock = { totalCopies: book.totalCopies, availableCopies: book.availableCopies };
  const onLoan = stock.totalCopies - stock.availableCopies;
  book.set(data);
  if (data.totalCopies !== undefined) {
    if (book.totalCopies >= 0 && book.totalCopies < onLoan) fail(409, `${onLoan} copies are on loan; total cannot be lower`);
    book.availableCopies = book.totalCopies - onLoan;
    // Refuse to overwrite stock that a simultaneous loan or return has changed.
    book.$where = stock;
  }
  try {
    res.json(await book.save());
  } catch (err) {
    if (err.name === 'DocumentNotFoundError') fail(409, 'Stock changed at the same time, please retry');
    throw err;
  }
}

async function remove(req, res) {
  const book = (await Book.findById(req.params.id)) || fail(404, 'Book not found');
  if (await Borrowing.exists({ book: book._id })) fail(409, 'Cannot delete: book has borrowing history (set copies to 0 to retire it)');
  if (await Reservation.exists({ book: book._id, status: 'pending' })) fail(409, 'Cannot delete: book has pending reservations');
  await Reservation.deleteMany({ book: book._id });
  await book.deleteOne();
  res.status(204).end();
}

module.exports = { list, get, create, update, remove };
