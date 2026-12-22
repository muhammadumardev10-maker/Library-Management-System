const { Schema, model } = require('mongoose');

const whole = (min, max) => ({ type: Number, required: true, min, max });

module.exports = model('Setting', new Schema({
  key: { type: String, default: 'library' },
  finePerDay: whole(0, 10000),
  borrowLimit: whole(1, 20),
  loanDays: whole(1, 90),
  maxRenewals: whole(0, 10),
  holdDays: whole(1, 30),
}, { timestamps: true }));
