const { Setting } = require('../models');
const config = require('../config/env');

const defaults = () => ({
  finePerDay: config.finePerDay, borrowLimit: config.borrowLimit, loanDays: config.loanDays,
  maxRenewals: config.maxRenewals, holdDays: config.holdDays,
});

async function getSettings() {
  const saved = await Setting.findOne({ key: 'library' }).lean();
  return { ...defaults(), ...saved };
}

async function updateSettings(changes) {
  const current = await getSettings();
  const doc = (await Setting.findOne({ key: 'library' })) || new Setting();
  for (const k of Object.keys(defaults())) doc[k] = changes[k] ?? current[k];
  return doc.save();
}

module.exports = { getSettings, updateSettings };
