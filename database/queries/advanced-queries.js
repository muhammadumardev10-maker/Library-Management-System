// Run from the project root: mongosh library_management_db database/queries/advanced-queries.js
const queries = require(require('path').resolve('server/aggregations/queries.js'));
for (const [name, build] of Object.entries(queries)) {
  const [collection, method, spec, options = {}] = build();
  const c = db.getCollection(collection);
  let cursor;
  if (method === 'aggregate') cursor = c.aggregate(spec);
  else {
    cursor = c.find(spec, options.projection || {});
    if (options.sort) cursor = cursor.sort(options.sort);
    if (options.limit) cursor = cursor.limit(options.limit);
  }
  const rows = cursor.toArray();
  print(`\n===== ${name} (${rows.length} rows) =====`);
  printjson(rows.slice(0, 5));
}
