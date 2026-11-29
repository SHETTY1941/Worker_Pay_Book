const path = require('path');
const fs = require('fs');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const { shedLoad } = require('./middleware/overload');

const workerRoutes = require('./routes/workerRoutes');
const entryRoutes = require('./routes/entryRoutes');
const calculationRoutes = require('./routes/calculationRoutes');
const attendanceRoutes = require('./routes/attendanceRoutes');
const exportRoutes = require('./routes/exportRoutes');
const authRoutes = require('./routes/authRoutes');
const { requireAuth, requireRole } = require('./middleware/requireAuth');
const adminRoutes = require('./routes/adminRoutes');
const notFound = require('./middleware/notFound');
const errorHandler = require('./middleware/errorHandler');

const app = express();

// CLIENT_URL may hold several comma-separated origins. On Render, the service's own
// public address (RENDER_EXTERNAL_URL) is always allowed too.
const allowedOrigins = [process.env.CLIENT_URL || 'http://localhost:5173', process.env.RENDER_EXTERNAL_URL || '']
  .join(',')
  .split(',')
  .map((o) => o.trim().replace(/\/$/, ''))
  .filter(Boolean);

app.disable('x-powered-by');
// Behind a hosting proxy (Render, Railway...) the real client IP is in X-Forwarded-For.
// Without this, rate limits would treat every visitor as the same person.
if (process.env.NODE_ENV === 'production' || process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY) || 1);

// Strict browser security policy. It allows only this site, Google sign-in and Google Fonts.
app.use(
  helmet({
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", 'https://accounts.google.com/gsi/client'],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com', 'https://accounts.google.com/gsi/style'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
        imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
        connectSrc: ["'self'", 'https://accounts.google.com/gsi/'],
        frameSrc: ['https://accounts.google.com/gsi/'],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        frameAncestors: ["'self'"],
        upgradeInsecureRequests: (process.env.RENDER_EXTERNAL_URL || process.env.PUBLIC_URL || '').startsWith('https://') ? [] : null,
      },
    },
    // Google sign-in opens a popup that must be able to report back to this page.
    crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
    crossOriginEmbedderPolicy: false,
  })
);
app.use(
  cors({
    origin(origin, callback) {
      // Allow same-origin tools (curl, Postman) that send no Origin header.
      if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
      return callback(null, false);
    },
    methods: ['GET', 'POST', 'PUT', 'DELETE'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    exposedHeaders: ['Content-Disposition', 'Retry-After'],
  })
);
// Overload protection first: when the server is swamped, extra requests get a quick
// "busy, try again" instead of everyone waiting until the server falls over.
if (process.env.NODE_ENV !== 'test') app.use('/api', shedLoad);

// Per visitor (IP address). Generous, because several people can share one IP
// (a college or office network); configurable with API_RATE_LIMIT.
app.use(
  '/api',
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: Number(process.env.API_RATE_LIMIT) || 3000,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { success: false, message: 'Too many requests. Please wait a few minutes and try again.' },
  })
);
app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: false, limit: '100kb' }));
// Request log. In production only problems are logged (not every request, and not the quick
// "busy" answers), which keeps logging cheap when the server is under heavy load.
if (process.env.NODE_ENV === 'production') {
  app.use(morgan('tiny', { skip: (req, res) => res.statusCode < 400 || res.statusCode === 503 }));
} else if (process.env.NODE_ENV !== 'test') {
  app.use(morgan('dev'));
}

app.get('/api/health', (req, res) => {
  res.json({ success: true, data: { status: 'ok' } });
});

// Public: health check and sign-in. Everything after requireAuth needs a session.
app.use('/api/auth', authRoutes);
app.use('/api', requireAuth);

// The platform admin manages accounts; it never sees workers.
app.use('/api/admin', requireRole('ADMIN'), adminRoutes);

// Contractors manage only their own data (every service filters by req.user._id).
const contractorOnly = requireRole('CONTRACTOR');
app.use('/api/workers', contractorOnly, workerRoutes);
app.use('/api/entries', contractorOnly, entryRoutes);
app.use('/api/calculations', contractorOnly, calculationRoutes);
app.use('/api/attendance', contractorOnly, attendanceRoutes);
app.use('/api/export', contractorOnly, exportRoutes);

// The built frontend (frontend/dist), when present, is served by this same server:
// one service, one address, no cross-site setup needed.
const distDir = process.env.FRONTEND_DIST || path.join(__dirname, '..', 'frontend', 'dist');
if (fs.existsSync(path.join(distDir, 'index.html'))) {
  // Hashed asset files never change, so browsers can keep them for a year.
  app.use('/assets', express.static(path.join(distDir, 'assets'), { immutable: true, maxAge: '1y', fallthrough: false }));
  app.use(express.static(distDir, { index: false, maxAge: '1h' }));
  // Any non-API address (e.g. /workers/123 after a refresh) gets the app's index page.
  app.get(/^\/(?!api(\/|$)).*/, (req, res) => {
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.use(notFound);
app.use(errorHandler);

module.exports = app;
