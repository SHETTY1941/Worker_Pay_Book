// Best-effort emails about accounts. They never block or fail the action that triggered them.
const User = require('../models/User');
const { sendMail, isEnabled } = require('./mailService');

async function safeSend(message) {
  if (!isEnabled() || !message.to) return;
  try {
    await sendMail(message);
  } catch (err) {
    console.error('Notification email failed:', err.message);
  }
}

/** Tell the admin (if they have a verified email) that someone is waiting for approval. */
async function newSignup(user) {
  const admin = await User.findOne({ role: 'ADMIN', emailVerified: true }).lean();
  if (!admin) return;
  await safeSend({
    to: admin.email,
    subject: `New contractor waiting for approval: ${user.name}`,
    text: `${user.name} signed up.\n\nUsername: ${user.username}\nPhone: ${user.phone || '-'}\nEmail: ${user.email || '-'}\n\nOpen the app's Admin page to approve or reject.`,
  });
}

/** Tell a contractor their account was approved (sent to the email they signed up with, if any). */
async function approved(user) {
  await safeSend({
    to: user.email,
    subject: 'Your account is approved',
    text: `Hello ${user.name},\n\nYour Worker Pay Book account is approved. You can now sign in with your phone number, email or username "${user.username}".\n\nపనివారి చెల్లింపుల పుస్తకం యాప్‌లో మీ ఖాతా ఆమోదించబడింది. ఇప్పుడు మీరు లాగిన్ అవ్వవచ్చు.`,
  });
}

module.exports = { newSignup, approved };
