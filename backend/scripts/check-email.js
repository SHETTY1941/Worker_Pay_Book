// Email setup test:  npm run email:check -- you@example.com
// Logs in to the SMTP server from backend/.env and sends a test email.
require('dotenv').config();
const { getMode, verifyConnection, sendMail } = require('../services/mailService');

(async () => {
  const to = (process.argv[2] || process.env.SMTP_USER || '').trim();
  console.log('\nEmail check\n');
  const mode = getMode();
  if (mode !== 'smtp' && mode !== 'brevo') {
    console.log('  ✘ Email is not set up. In backend/.env add either');
    console.log('      BREVO_API_KEY and MAIL_FROM   (works on Render free), or');
    console.log('      SMTP_HOST, SMTP_PORT, SMTP_USER and SMTP_PASS (e.g. Gmail app password)');
    console.log('    Without them, codes are only printed in the backend terminal while developing.\n');
    process.exit(1);
  }
  if (mode === 'brevo') {
    console.log(`  • Using Brevo's email API, sending as ${process.env.MAIL_FROM || '(MAIL_FROM not set!)'}`);
    if (!process.env.MAIL_FROM) console.log('  ✘ Set MAIL_FROM to the sender email you verified in Brevo, e.g. MAIL_FROM=Worker Pay Book <you@gmail.com>');
  } else {
    console.log(`  • Server: ${process.env.SMTP_HOST}:${process.env.SMTP_PORT || 587} as ${process.env.SMTP_USER}`);
  }
  try {
    await verifyConnection();
    console.log(mode === 'brevo' ? '  ✔ Brevo accepted the API key' : '  ✔ Logged in to the SMTP server');
  } catch (err) {
    console.log(`  ✘ Could not log in: ${err.message}`);
    if (/Invalid login|Username and Password not accepted|535|534/i.test(err.message)) {
      console.log('    For Gmail, SMTP_PASS must be a 16-letter App Password (Google Account > Security > App passwords),');
      console.log('    not your normal Gmail password. 2-Step Verification must be on.');
    } else if (/ETIMEDOUT|ECONNECTION|ECONNREFUSED|timeout/i.test(err.message)) {
      console.log('    The network or host is blocking this port. Try SMTP_PORT=587 (or 465), or another network.');
    }
    process.exit(1);
  }
  if (!to) {
    console.log('  • No address given, so no test email was sent. Run: npm run email:check -- you@example.com\n');
    return;
  }
  try {
    await sendMail({ to, subject: 'Test email from Worker Pay Book', text: 'If you can read this, password-reset emails will work.' });
    console.log(`  ✔ Test email sent to ${to}. Check the inbox (and spam).\n`);
  } catch (err) {
    console.log(`  ✘ Sending failed: ${err.message}\n`);
    process.exit(1);
  }
})();
