const { Schema, model } = require('mongoose');
const { isValidIsbn13 } = require('../utils/rules');

const ref = (name) => ({ type: Schema.Types.ObjectId, ref: name });
const wholeNumber = { validator: Number.isInteger, message: '{PATH} must be a whole number' };

module.exports = model('Book', new Schema({
  title: { type: String, required: true, trim: true, maxlength: 200 },
  isbn: {
    type: String, required: true,
    set: (v) => String(v).replace(/[-\s]/g, ''),
    validate: { validator: isValidIsbn13, message: 'ISBN must be a valid ISBN-13' },
  },
  category: { ...ref('Category'), required: true },
  authors: {
    type: [ref('Author')],
    validate: { validator: (v) => v.length > 0, message: 'At least one author is required' },
  },
  publisher: { ...ref('Publisher'), required: true },
  publishedYear: { type: Number, required: true, min: 1450, max: 2100, validate: wholeNumber },
  totalCopies: { type: Number, required: true, min: 0, validate: wholeNumber },
  availableCopies: { type: Number, required: true, min: 0, validate: wholeNumber },
  language: { type: String, trim: true, default: 'English', maxlength: 40 },
  edition: { type: String, trim: true, maxlength: 30 },
  shelfNumber: { type: String, trim: true, maxlength: 20 },
  coverImage: { type: String, trim: true, maxlength: 500, match: [/^(https?:\/\/\S+)?$/, 'Cover image must be an http(s) URL'] },
  description: { type: String, maxlength: 1000 },
}, { timestamps: true }));
