const { Schema, model } = require('mongoose');

const ref = (name) => ({ type: Schema.Types.ObjectId, ref: name });

module.exports = model('Reservation', new Schema({
  user: { ...ref('User'), required: true },
  book: { ...ref('Book'), required: true },
  status: { type: String, enum: ['pending', 'fulfilled', 'cancelled', 'expired'], default: 'pending', required: true },
  reservedAt: { type: Date, default: Date.now, required: true },
  // Set when a copy becomes available; the hold lapses at expiresAt.
  notifiedAt: Date,
  expiresAt: Date,
  note: { type: String, maxlength: 200 },
}, { timestamps: true }));
