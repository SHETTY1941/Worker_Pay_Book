const mongoose = require('mongoose');

const ROLES = Object.freeze({ ADMIN: 'ADMIN', CONTRACTOR: 'CONTRACTOR' });
const USER_STATUS = Object.freeze({ PENDING: 'PENDING', ACTIVE: 'ACTIVE', REJECTED: 'REJECTED', SUSPENDED: 'SUSPENDED' });

const emailCodeSchema = new mongoose.Schema(
  {
    purpose: { type: String, enum: ['RESET', 'VERIFY_EMAIL'], required: true },
    codeHash: { type: String, required: true },
    salt: { type: String, required: true },
    expiresAt: { type: Date, required: true },
    attempts: { type: Number, default: 0 },
    pendingEmail: { type: String, default: '' },
  },
  { _id: false }
);

// One document per person who can sign in: the platform admin, or a contractor.
// A contractor owns workers, records and calculations through `contractorId` on those documents.
const userSchema = new mongoose.Schema(
  {
    role: { type: String, enum: Object.values(ROLES), required: true },
    status: { type: String, enum: Object.values(USER_STATUS), required: true },
    name: { type: String, trim: true, maxlength: 100, default: '' },
    username: { type: String, required: true, trim: true, lowercase: true, maxlength: 50 },
    // Optional sign-in names. Left undefined (not '') when absent so the unique indexes allow many blanks.
    phone: { type: String, trim: true, default: undefined },
    email: { type: String, trim: true, lowercase: true, default: undefined },
    // Only a verified email can receive "forgot PIN" codes.
    emailVerified: { type: Boolean, default: false },
    credentialType: { type: String, enum: ['PASSWORD', 'PIN'], required: true },
    secretHash: { type: String, required: true },
    failedAttempts: { type: Number, default: 0 },
    lockedUntil: { type: Date, default: null },
    emailCode: { type: emailCodeSchema, default: null },
    codeSends: {
      windowStart: { type: Date, default: null },
      count: { type: Number, default: 0 },
      lastSentAt: { type: Date, default: null },
    },
    // Google sign-in: linked by Google's permanent account id ("sub"), never by email alone.
    googleSub: { type: String, default: undefined },
    googleEmail: { type: String, default: undefined },
    googleLinkedAt: { type: Date, default: null },
    reviewedAt: { type: Date, default: null },
    lastLoginAt: { type: Date, default: null },
  },
  { timestamps: true }
);

userSchema.index({ username: 1 }, { unique: true });
userSchema.index({ phone: 1 }, { unique: true, sparse: true });
userSchema.index({ email: 1 }, { unique: true, sparse: true });
userSchema.index({ googleSub: 1 }, { unique: true, sparse: true });
userSchema.index({ role: 1, status: 1, createdAt: -1 });

module.exports = mongoose.model('User', userSchema);
module.exports.ROLES = ROLES;
module.exports.USER_STATUS = USER_STATUS;
