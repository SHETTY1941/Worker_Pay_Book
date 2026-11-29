require('dotenv').config();

const app = require('./app');
const { connectDB, disconnectDB, explainConnectionError, redactUri } = require('./config/db');

const PORT = Number(process.env.PORT) || 5000;

async function start() {
  const uri = (process.env.MONGO_URI || '').trim();
  if (!uri) {
    console.error('MONGO_URI is not set. Copy backend/.env.example to backend/.env and fill it in.');
    process.exit(1);
  }

  try {
    await connectDB(uri);
  } catch (err) {
    console.error(`\nCould not connect to MongoDB at ${redactUri(uri)}`);
    console.error(`Reason: ${err.message}\n`);
    explainConnectionError(err).forEach((line) => console.error(`  - ${line}`));
    console.error('\nRun "npm run db:check" for a step-by-step connection test.');
    process.exit(1);
  }

  const server = app.listen(PORT, () => {
    console.log(`API running on http://localhost:${PORT}/api`);
  });
  // A slow or stuck client cannot hold a connection forever.
  server.requestTimeout = 120000; // whole request (Excel export included)
  server.headersTimeout = 65000;
  server.keepAliveTimeout = 61000; // longer than hosting proxies' idle timeout (avoids random 502s)

  let stopping = false;
  const shutdown = (reason, code = 0) => {
    if (stopping) return;
    stopping = true;
    console.log(`${reason}: shutting down...`);
    // Finish requests already running, then stop. If that takes too long, stop anyway.
    setTimeout(() => process.exit(code), 10000).unref();
    server.close(async () => {
      await disconnectDB().catch(() => {});
      process.exit(code);
    });
  };
  process.on('SIGINT', () => shutdown('SIGINT received'));
  process.on('SIGTERM', () => shutdown('SIGTERM received'));

  // A forgotten promise error is logged; it does not take the whole server down.
  process.on('unhandledRejection', (reason) => {
    console.error('Unhandled promise rejection (the server keeps running):', reason);
  });
  // A truly unexpected bug leaves the program in an unknown state: stop cleanly with an error code,
  // and the host (Render, Docker, nodemon) starts a fresh copy within seconds.
  process.on('uncaughtException', (err) => {
    console.error('Unexpected error, restarting the server:', err);
    shutdown('uncaughtException', 1);
  });
}

start();
