const config = require('../config/env');

// No email provider is configured. Outside production the reset link is printed
// in the server console; replace sendPasswordReset to send real email.
module.exports = {
  async sendPasswordReset(email, token) {
    if (config.production) return console.warn('Password reset requested, but no email service is configured.');
    return console.log(`\nPassword reset link for ${email} (valid 30 minutes):\n${config.clientOrigin}/reset-password/${token}\n`);
  },
};
