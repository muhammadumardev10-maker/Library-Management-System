// explain("executionStats") before and after an index, in a scratch collection.
// Usage: mongosh library_management_db database/queries/explain.js
db.explain_demo.drop();
db.explain_demo.insertMany(Array.from({ length: 20000 }, (_, i) => ({ isbn: `ISBN-${i}`, title: `Book ${i}` })));
const show = (label) => {
  const r = db.explain_demo.find({ isbn: 'ISBN-12345' }).explain('executionStats');
  const s = r.executionStats;
  print(label);
  printjson({ executionTimeMillis: s.executionTimeMillis, totalDocsExamined: s.totalDocsExamined, totalKeysExamined: s.totalKeysExamined, winningPlan: r.queryPlanner.winningPlan });
};
show('BEFORE INDEX');
db.explain_demo.createIndex({ isbn: 1 }, { unique: true });
show('AFTER INDEX');
db.explain_demo.drop();
