const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** ISBN-13 with a valid check digit (hyphens are removed before validation). */
function isValidIsbn13(value) {
  if (!/^97[89]\d{10}$/.test(value)) return false;
  const sum = [...value].reduce((acc, d, i) => acc + Number(d) * (i % 2 ? 3 : 1), 0);
  return sum % 10 === 0;
}

const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** At least 8 characters with upper case, lower case and a digit (bcrypt reads at most 72 bytes). */
const isStrongPassword = (v) => typeof v === 'string' && v.length >= 8 && Buffer.byteLength(v) <= 72
  && /[a-z]/.test(v) && /[A-Z]/.test(v) && /\d/.test(v);

module.exports = { isStrongPassword, EMAIL, isValidIsbn13, escapeRegex };
