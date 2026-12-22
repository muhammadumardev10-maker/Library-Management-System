// Run from the project root: mongosh library_management_db database/indexes/create-indexes.js
for (const [collection, keys, options] of require(require('path').resolve('database/indexes/indexes.js'))) {
  print(`${collection}: ${db.getCollection(collection).createIndex(keys, options)}`);
}
