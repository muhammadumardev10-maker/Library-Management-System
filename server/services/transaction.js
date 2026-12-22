const mongoose = require('mongoose');

let supported; // cached per process

/** Transactions need a replica set or a sharded cluster. */
async function supportsTransactions() {
  if (supported === undefined) {
    const hello = await mongoose.connection.db.admin().command({ hello: 1 });
    supported = Boolean(hello.setName || hello.msg === 'isdbgrid');
  }
  return supported;
}

/**
 * Runs work(session, onRollback) atomically.
 * Replica set: a real ACID transaction (onRollback is ignored).
 * Standalone server: session is null and the registered compensating actions
 * are executed in reverse order if a later step fails. This is best-effort:
 * a process crash between two writes can still leave partial data.
 */
async function runAtomic(work) {
  if (await supportsTransactions()) {
    const session = await mongoose.startSession();
    try {
      let result;
      await session.withTransaction(async () => {
        result = await work(session, () => {});
      });
      return result;
    } finally {
      await session.endSession();
    }
  }
  const undo = [];
  try {
    return await work(null, (fn) => undo.push(fn));
  } catch (err) {
    for (const fn of undo.reverse()) await fn().catch((e) => console.error('Rollback failed:', e.message));
    throw err;
  }
}

module.exports = { runAtomic, supportsTransactions };
