// Run from the project root: mongosh library_management_db database/aggregations/reports.js
const reports = require(require('path').resolve('server/aggregations/index.js'));
for (const [name, build] of Object.entries(reports)) {
  const [collection, pipeline] = build();
  print(`\n===== ${name} =====`);
  printjson(db.getCollection(collection).aggregate(pipeline).toArray());
}
