const { Schema, model } = require('mongoose');

const ref = (name) => ({ type: Schema.Types.ObjectId, ref: name });

module.exports = model('Payment', new Schema({
  fine: { ...ref('Fine'), required: true },
  user: { ...ref('User'), required: true },
  amount: { type: Number, required: true, min: [1, 'Payment must be at least 1'] },
  method: { type: String, enum: ['cash', 'bank_transfer', 'other'], default: 'cash' },
  reference: { type: String, trim: true, maxlength: 60 },
  status: { type: String, enum: ['completed'], default: 'completed' },
  receivedBy: { ...ref('User'), required: true },
  paidAt: { type: Date, default: Date.now, required: true },
}, { timestamps: true }));
