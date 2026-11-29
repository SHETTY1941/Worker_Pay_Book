// Connection test: npm run db:check
// Connects with MONGO_URI from backend/.env, then checks that the app can read and write.
require('dotenv').config();
const mongoose = require('mongoose');
const { connectDB, explainConnectionError, redactUri } = require('../config/db');

const ok = (msg) => console.log(`  ✔ ${msg}`);
const fail = (msg) => console.log(`  ✘ ${msg}`);

async function main() {
  const uri = (process.env.MONGO_URI || '').trim();
  console.log('\nMongoDB connection check\n');

  if (!uri) {
    fail('MONGO_URI is empty in backend/.env');
    process.exit(1);
  }
  if (/<db_password>|<password>/i.test(uri)) {
    fail('MONGO_URI still contains the <db_password> placeholder. Replace it (and the < >) with the real password.');
    process.exit(1);
  }
  ok(`MONGO_URI found: ${redactUri(uri)}`);
  ok(uri.startsWith('mongodb+srv://') ? 'Atlas-style (mongodb+srv://) connection string' : 'Standard mongodb:// connection string');

  try {
    await connectDB(uri);
  } catch (err) {
    fail(`Connection failed: ${err.message}`);
    const hints = explainConnectionError(err);
    if (hints.length) {
      console.log('\n  How to fix:');
      hints.forEach((h) => console.log(`    - ${h}`));
    }
    process.exit(1);
  }
  const db = mongoose.connection.db;
  ok(`Connected to database "${db.databaseName}"`);

  const hello = await db.admin().command({ hello: 1 });
  const info = await db.admin().command({ buildInfo: 1 });
  ok(`MongoDB server version ${info.version}`);
  if (hello.setName) ok(`Replica set "${hello.setName}": entries saved together use real transactions`);
  else console.log('  • Standalone server: no transactions; the app uses its safe fallback');

  const probe = db.collection('_connection_check');
  try {
    const { insertedId } = await probe.insertOne({ at: new Date() });
    await probe.deleteOne({ _id: insertedId });
    ok('Write and delete permissions work');
  } catch (err) {
    fail(`Cannot write: ${err.message}`);
    console.log('    - In Atlas > Database Access, give the user the "Read and write to any database" role.');
    process.exit(1);
  } finally {
    await probe.drop().catch(() => {});
  }

  const counts = await Promise.all(
    ['workers', 'workentries', 'salarycalculations'].map(async (c) => `${c}: ${await db.collection(c).countDocuments()}`)
  );
  ok(`Existing documents — ${counts.join(', ')}`);

  console.log('\nAll good. Start the API with: npm run dev\n');
  await mongoose.disconnect();
}

main().catch(async (err) => {
  fail(err.message);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
