// Forgot the PIN or password? Run on the server / your computer:  npm run reset-login
// Finds the account by phone, email or username, sets a new PIN/password and signs out every device.
require('dotenv').config();
const readline = require('readline');
const { connectDB, disconnectDB } = require('../config/db');
const { validateCredentials } = require('../utils/validators');
const { resetCredentials } = require('../services/authService');

function ask(question, { hidden = false } = {}) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    if (hidden) {
      // Print the question, then hide what is typed.
      rl._writeToOutput = (text) => {
        if (text.includes(question)) rl.output.write(text);
        else if (text.match(/\r|\n/)) rl.output.write('\n');
      };
    }
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

(async () => {
  const uri = (process.env.MONGO_URI || '').trim();
  if (!uri) {
    console.error('MONGO_URI is not set in backend/.env');
    process.exit(1);
  }
  console.log('\nReset a login (admin or contractor)\n');
  const identifier = await ask('Account phone, email or username: ');
  const kind = (await ask('Use a PIN or a password? (pin/password): ')).toLowerCase();
  const credentialType = kind.startsWith('pin') ? 'PIN' : 'PASSWORD';
  const secret = await ask(credentialType === 'PIN' ? 'New PIN (4-6 digits, hidden): ' : 'New password (8+ characters, hidden): ', { hidden: true });
  const again = await ask('Type it again: ', { hidden: true });
  if (secret !== again) {
    console.error('\nThey do not match. Nothing was changed.');
    process.exit(1);
  }
  const { value, errors } = validateCredentials({ username: 'placeholder', credentialType, secret });
  if (errors) {
    Object.values(errors).forEach((e) => console.error(`  - ${e}`));
    process.exit(1);
  }
  await connectDB(uri);
  const user = await resetCredentials(identifier, value);
  console.log(`\nDone. "${user.username}" can sign in with the new ${credentialType === 'PIN' ? 'PIN' : 'password'}. Their devices were signed out.\n`);
  await disconnectDB();
})().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
