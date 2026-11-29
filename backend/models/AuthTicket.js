const mongoose = require('mongoose');

// Short-lived, single-use server-side values:
//  GOOGLE_NONCE  - put into Google's ID token so a captured token cannot be replayed
//  GOOGLE_SIGNUP - remembers a verified Google identity while the person completes sign-up
const authTicketSchema = new mongoose.Schema({
  value: { type: String, required: true, unique: true },
  purpose: { type: String, enum: ['GOOGLE_NONCE', 'GOOGLE_SIGNUP'], required: true },
  data: { type: Object, default: null },
  expiresAt: { type: Date, required: true },
});

authTicketSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model('AuthTicket', authTicketSchema);
