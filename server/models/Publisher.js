const { Schema, model } = require('mongoose');
const { EMAIL } = require('../utils/rules');

module.exports = model('Publisher', new Schema({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  address: { type: String, trim: true, maxlength: 200 },
  contactNumber: { type: String, trim: true, maxlength: 20 },
  website: { type: String, trim: true, maxlength: 200 },
  email: { type: String, trim: true, lowercase: true, match: [EMAIL, 'Invalid email address'] },
}, { timestamps: true }));
