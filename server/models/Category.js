const { Schema, model } = require('mongoose');

module.exports = model('Category', new Schema({
  name: { type: String, required: true, trim: true, maxlength: 60 },
  description: { type: String, trim: true, maxlength: 300 },
  status: { type: String, enum: ['active', 'inactive'], default: 'active' },
}, { timestamps: true }));
