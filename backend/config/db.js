const dns = require('dns');
const mongoose = require('mongoose');

// Reject unknown query operators coming from user input ($gt, $where, ...).
mongoose.set('sanitizeFilter', true);
mongoose.set('strictQuery', true);

const DEFAULT_DB_NAME = 'construction_workers';

/**
 * Optional: DNS_SERVERS=8.8.8.8,1.1.1.1 makes Node use these resolvers.
 * Atlas "mongodb+srv://" strings need an SRV DNS lookup, which some routers,
 * college networks and ISPs refuse (error: querySrv ECONNREFUSED / ETIMEOUT).
 */
function applyDnsServers() {
  const servers = (process.env.DNS_SERVERS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (servers.length) {
    dns.setServers(servers);
    console.log(`Using DNS servers: ${servers.join(', ')}`);
  }
}

/** True when the URI already names a database, e.g. ...mongodb.net/construction_workers?... */
function uriHasDbName(uri) {
  const match = uri.match(/^mongodb(?:\+srv)?:\/\/[^/]+\/([^?]*)/);
  return Boolean(match && match[1]);
}

/** The URI with the password replaced, safe to print. */
function redactUri(uri) {
  return uri.replace(/\/\/([^:/@]+):([^@]+)@/, '//$1:****@');
}

/** Turns common connection failures into a plain explanation and a fix. */
function explainConnectionError(err) {
  const msg = `${err && err.message ? err.message : err}`;

  if (/bad auth|authentication failed|AuthenticationFailed/i.test(msg)) {
    return [
      'Atlas rejected the username or password.',
      'Use the DATABASE USER from Atlas > Database Access, not your Atlas login email.',
      'If the password contains @ : / ? # [ ] %, URL-encode it (e.g. @ becomes %40), or reset it to letters and digits only.',
      'Make sure you replaced <db_password> including the angle brackets.',
    ];
  }
  if (/querySrv|_mongodb\._tcp/i.test(msg)) {
    return [
      'Your network could not look up the Atlas address (SRV DNS lookup failed).',
      'Fix 1: add DNS_SERVERS=8.8.8.8,1.1.1.1 to backend/.env and restart.',
      'Fix 2: switch networks (e.g. a mobile hotspot); college Wi-Fi often blocks this.',
      'Fix 3: in Atlas > Connect > Drivers, choose an older driver version (e.g. Node.js 2.2.12) to get a "mongodb://" string without SRV.',
    ];
  }
  if (/ECONNREFUSED/i.test(msg)) {
    return [
      'Nothing is accepting connections at that address.',
      'For a local MongoDB, start the MongoDB service. For Atlas, use the mongodb+srv:// string from Atlas instead.',
    ];
  }
  if (/ENOTFOUND|getaddrinfo/i.test(msg)) {
    return [
      'The cluster host name in MONGO_URI does not exist.',
      'Copy the connection string again from Atlas > Clusters > Connect > Drivers.',
    ];
  }
  if (/whitelist|IP that isn't|not authorized to access|Server selection timed out|ETIMEDOUT|ECONNRESET|MongoServerSelectionError/i.test(msg)) {
    return [
      'Could not reach the cluster. Usually your IP address is not on the Atlas access list.',
      'In Atlas > Network Access, add your current IP (or 0.0.0.0/0 for development only). Changes take about a minute.',
      'Your IP changes when you switch Wi-Fi or mobile data, so add the new one each time.',
      'If it still fails, your network may block port 27017; try a mobile hotspot.',
      'Also check the cluster is not paused (free clusters pause after long inactivity).',
    ];
  }
  if (/Invalid scheme|Invalid connection string|URI must include hostname|mongodb\+srv URI cannot have port/i.test(msg)) {
    return [
      'MONGO_URI is not a valid connection string.',
      'It must start with mongodb+srv:// (Atlas) or mongodb:// and have no spaces or quotes around it.',
    ];
  }
  return [];
}

async function connectDB(uri) {
  applyDnsServers();
  // A bounded pool: a burst of requests waits for a free connection instead of opening
  // hundreds (the free Atlas tier allows about 500 connections in total).
  const options = { serverSelectionTimeoutMS: 15000, maxPoolSize: Number(process.env.MONGO_POOL_SIZE) || 20 };
  // Atlas strings come without a database name; without one, data would go to "test".
  if (!uriHasDbName(uri)) options.dbName = process.env.MONGO_DB_NAME || DEFAULT_DB_NAME;

  await mongoose.connect(uri, options);
  if (!mongoose.connection.listenerCount('disconnected')) {
    // Mongoose reconnects by itself after a network blip; these lines only make it visible in the logs.
    mongoose.connection.on('disconnected', () => console.warn('MongoDB connection lost; reconnecting...'));
    mongoose.connection.on('reconnected', () => console.log('MongoDB reconnected.'));
  }
  const { host, name } = mongoose.connection;
  console.log(`MongoDB connected: ${host} / database "${name}"`);
  if (!options.skipMigrations) await require('../services/migrationService').runMigrations();
  return mongoose.connection;
}

async function disconnectDB() {
  await mongoose.connection.close();
}

module.exports = { connectDB, disconnectDB, explainConnectionError, redactUri, uriHasDbName, DEFAULT_DB_NAME };
