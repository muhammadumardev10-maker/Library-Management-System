const { Schema, model } = require('mongoose');

module.exports = model('Author', new Schema({
  name: { type: String, required: true, trim: true, maxlength: 80 },
  country: { type: String, trim: true },
  biography: { type: String, trim: true, maxlength: 1000 },
  dateOfBirth: Date,
}, { timestamps: true }));
