// CRUD walkthrough. Usage: mongosh library_management_db database/queries/crud-examples.js
// Creates temporary documents and removes them at the end.
const categoryId = db.categories.insertOne({ name: 'CRUD Demo' }).insertedId;
const authorId = db.authors.insertOne({ name: 'CRUD Demo Author' }).insertedId;
const publisherId = db.publishers.insertOne({ name: 'CRUD Demo Press' }).insertedId;

// CREATE
db.books.insertOne({
  title: 'CRUD Demo Book', isbn: '9780000000002', category: categoryId, authors: [authorId],
  publisher: publisherId, publishedYear: 2024, totalCopies: 2, availableCopies: 2,
});
// READ
printjson(db.books.findOne({ isbn: '9780000000002' }));
// UPDATE
printjson(db.books.updateOne({ isbn: '9780000000002' }, { $inc: { totalCopies: 1, availableCopies: 1 } }));
// DELETE
printjson(db.books.deleteOne({ isbn: '9780000000002' }));
db.categories.deleteOne({ _id: categoryId });
db.authors.deleteOne({ _id: authorId });
db.publishers.deleteOne({ _id: publisherId });
