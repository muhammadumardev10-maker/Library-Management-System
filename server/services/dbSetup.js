const mongoose = require('mongoose');
const validators = require('../../database/schemas/validators');
const indexes = require('../../database/indexes/indexes');

/** Creates collections with validators, then creates all indexes. Safe to re-run. */
async function setupDatabase({ drop = false } = {}) {
  const { db } = mongoose.connection;
  if (drop) await db.dropDatabase();
  const existing = (await db.listCollections().toArray()).map((c) => c.name);
  for (const [name, validator] of Object.entries(validators)) {
    if (!existing.includes(name)) await db.createCollection(name);
    await db.command({ collMod: name, validator, validationLevel: 'strict', validationAction: 'error' });
  }
  for (const [collection, keys, options] of indexes) {
    await db.collection(collection).createIndex(keys, options);
  }
}

module.exports = { setupDatabase };
