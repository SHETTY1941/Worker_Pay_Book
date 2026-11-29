const router = require('express').Router();
const rateLimit = require('express-rate-limit');
const { requireAuth } = require('../middleware/requireAuth');
const auth = require('../controllers/authController');

// Extra limit on guessing, on top of the 5-attempt account lock.
const attemptLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: process.env.NODE_ENV === 'test' ? 5000 : 30,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { success: false, message: 'Too many attempts. Please wait 15 minutes.' },
});

// Fetching a single-use Google nonce reveals nothing guessable, but each button render needs one,
// so it gets its own, looser limit instead of sharing the strict PIN-guessing limit.
const nonceLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: process.env.NODE_ENV === 'test' ? 5000 : 300,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { success: false, message: 'Too many requests. Please wait a few minutes.' },
});

router.get('/status', auth.status);
router.post('/setup', attemptLimiter, auth.setup);
router.post('/signup', attemptLimiter, auth.signup);
router.post('/login', attemptLimiter, auth.login);
router.post('/forgot', attemptLimiter, auth.forgot);
router.post('/reset', attemptLimiter, auth.reset);
router.post('/google/nonce', nonceLimiter, auth.googleNonce);
router.post('/google', attemptLimiter, auth.googleSignIn);
router.post('/google/signup', attemptLimiter, auth.googleSignup);

router.get('/me', requireAuth, auth.me);
router.post('/logout', requireAuth, auth.logout);
router.post('/logout-others', requireAuth, auth.logoutOthers);
router.put('/credentials', requireAuth, attemptLimiter, auth.changeCredentials);
router.put('/profile', requireAuth, auth.updateProfile);
router.post('/recovery-email', requireAuth, attemptLimiter, auth.startEmailChange);
router.post('/recovery-email/verify', requireAuth, attemptLimiter, auth.confirmEmailChange);
router.post('/recovery-email/remove', requireAuth, attemptLimiter, auth.removeEmail);
router.post('/google/link', requireAuth, attemptLimiter, auth.googleLink);
router.post('/google/unlink', requireAuth, attemptLimiter, auth.googleUnlink);
router.post('/account/delete', requireAuth, attemptLimiter, auth.deleteAccount);

module.exports = router;
