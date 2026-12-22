const { Schema, model } = require('mongoose');
const { EMAIL } = require('../utils/rules');

const userSchema = new Schema({
  name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
  email: { type: String, required: true, trim: true, lowercase: true, match: [EMAIL, 'Invalid email address'] },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: ['admin', 'librarian', 'member'], default: 'member', required: true },
  phone: { type: String, trim: true, maxlength: 20 },
  // Embedded: small, owned by one user, always read together with the user.
  address: {
    street: { type: String, trim: true },
    city: { type: String, trim: true },
  },
  registrationNumber: { type: String, trim: true, maxlength: 30 },
  membershipType: { type: String, enum: ['student', 'faculty', 'general'], default: 'student' },
  isActive: { type: Boolean, default: true },
  termsAcceptedAt: Date,
  // Raised on password change so that older tokens stop working.
  tokenVersion: { type: Number, default: 0, select: false },
  resetTokenHash: { type: String, select: false },
  resetTokenExpires: { type: Date, select: false },
  activeLoans: { type: Number, default: 0, min: 0 },
}, { timestamps: true });

userSchema.set('toJSON', { transform: (_doc, ret) => { delete ret.passwordHash; delete ret.tokenVersion; delete ret.resetTokenHash; delete ret.resetTokenExpires; return ret; } });

module.exports = model('User', userSchema);
