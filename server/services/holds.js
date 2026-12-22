const { Book, Reservation } = require('../models');
const { getSettings } = require('./settings');

const DAY = 86400000;

/**
 * Expires lapsed holds, then "notifies" the members at the head of each queue:
 * one pending reservation per available copy gets notifiedAt and expiresAt.
 */
async function refreshHolds(bookId) {
  const now = new Date();
  await Reservation.updateMany({ status: 'pending', expiresAt: { $lt: now } }, { status: 'expired' });
  const bookIds = bookId ? [bookId] : await Reservation.distinct('book', { status: 'pending' });
  const { holdDays } = await getSettings();
  for (const id of bookIds) {
    const book = await Book.findById(id).select('availableCopies');
    if (!book?.availableCopies) continue;
    const head = await Reservation.find({ book: id, status: 'pending' }).sort({ reservedAt: 1 }).limit(book.availableCopies);
    const waiting = head.filter((r) => !r.notifiedAt).map((r) => r._id);
    if (waiting.length) {
      await Reservation.updateMany({ _id: { $in: waiting } }, { notifiedAt: now, expiresAt: new Date(now.getTime() + holdDays * DAY) });
    }
  }
}

module.exports = { refreshHolds };
