const { fail } = require('../services/errors');
const { escapeRegex } = require('../utils/rules');

const pick = (body, fields) => Object.fromEntries(fields.filter((f) => body[f] !== undefined).map((f) => [f, body[f]]));

/** CRUD for simple reference collections, with referential integrity on delete. */
function crud(Model, fields, { usedBy } = {}) {
  const find = async (id) => (await Model.findById(id)) || fail(404, `${Model.modelName} not found`);
  return {
    list: async (req, res) => {
      const q = typeof req.query.q === 'string' ? req.query.q : '';
      res.json(await Model.find(q ? { name: new RegExp(escapeRegex(q), 'i') } : {}).sort({ name: 1 }));
    },
    get: async (req, res) => res.json(await find(req.params.id)),
    create: async (req, res) => res.status(201).json(await Model.create(pick(req.body, fields))),
    update: async (req, res) => {
      const doc = await find(req.params.id);
      doc.set(pick(req.body, fields));
      res.json(await doc.save());
    },
    remove: async (req, res) => {
      const doc = await find(req.params.id);
      if (usedBy && (await usedBy(doc._id))) fail(409, `Cannot delete: ${Model.modelName.toLowerCase()} is used by books`);
      await doc.deleteOne();
      res.status(204).end();
    },
  };
}

module.exports = { crud, pick };
