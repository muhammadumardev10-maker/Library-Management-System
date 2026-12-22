// Run from the project root: mongosh library_management_db database/schemas/apply-validation.js
const validators = require(require('path').resolve('database/schemas/validators.js'));
const existing = db.getCollectionNames();
for (const [name, validator] of Object.entries(validators)) {
  if (!existing.includes(name)) db.createCollection(name);
  db.runCommand({ collMod: name, validator, validationLevel: 'strict', validationAction: 'error' });
  print(`validator applied: ${name}`);
}
