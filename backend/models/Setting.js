const mongoose = require('mongoose');

const SIGNUP_MODES = Object.freeze({
  OPEN: 'OPEN', // anyone can sign up and start immediately
  APPROVAL: 'APPROVAL', // anyone can sign up; the admin approves before they can sign in
  ADMIN_ONLY: 'ADMIN_ONLY', // no sign-up page; only the admin creates accounts
});

// Platform-wide settings, one document.
const settingSchema = new mongoose.Schema(
  {
    key: { type: String, default: 'platform', unique: true, immutable: true },
    signupMode: { type: String, enum: Object.values(SIGNUP_MODES), default: SIGNUP_MODES.APPROVAL },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Setting', settingSchema);
module.exports.SIGNUP_MODES = SIGNUP_MODES;
