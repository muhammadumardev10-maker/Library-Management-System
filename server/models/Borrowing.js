const { Schema, model } = require('mongoose');

const ref = (name) => ({ type: Schema.Types.ObjectId, ref: name });

const schema = new Schema({
  user: { ...ref('User'), required: true },
  book: { ...ref('Book'), required: true },
  issuedBy: { ...ref('User'), required: true },
  issueDate: { type: Date, required: true, default: Date.now },
  dueDate: { type: Date, required: true },
  returnDate: {
    type: Date,
    default: null,
    validate: { validator(v) { return !v || v >= this.issueDate; }, message: 'Return date cannot be earlier than issue date' },
  },
  status: { type: String, enum: ['issued', 'returned'], default: 'issued', required: true },
  renewals: { type: Number, default: 0, min: 0 },
}, { timestamps: true });

schema.pre('validate', function checkDueDate() {
  if (this.dueDate && this.issueDate && this.dueDate < this.issueDate) {
    this.invalidate('dueDate', 'Due date cannot be earlier than issue date');
  }
});

module.exports = model('Borrowing', schema);
