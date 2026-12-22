const { Schema, model } = require('mongoose');

const ref = (name) => ({ type: Schema.Types.ObjectId, ref: name });

module.exports = model('Fine', new Schema({
  user: { ...ref('User'), required: true },
  borrowing: ref('Borrowing'),
  book: ref('Book'),
  reason: { type: String, enum: ['overdue', 'damage', 'lost', 'other'], default: 'overdue', required: true },
  daysLate: { type: Number, default: 0, min: 0 },
  amount: { type: Number, required: true, min: [0, 'Fine amount cannot be negative'] },
  paidAmount: { type: Number, default: 0, min: 0 },
  status: { type: String, enum: ['unpaid', 'paid', 'waived'], default: 'unpaid', required: true },
}, { timestamps: true }));
