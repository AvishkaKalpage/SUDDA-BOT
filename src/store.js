const fs = require('fs');
const path = require('path');

const dataDir = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const file = path.join(dataDir, 'settings.json');
let database = {};

try {
  if (fs.existsSync(file)) database = JSON.parse(fs.readFileSync(file, 'utf8'));
} catch (error) {
  console.error('Could not read settings database:', error.message);
  database = {};
}

function save() {
  fs.mkdirSync(dataDir, { recursive: true });
  const temporary = file + '.tmp';
  fs.writeFileSync(temporary, JSON.stringify(database, null, 2), 'utf8');
  fs.renameSync(temporary, file);
}

function get(namespace, key, fallback) {
  return database[namespace]?.[key] ?? fallback;
}

function set(namespace, key, value) {
  if (!database[namespace]) database[namespace] = {};
  database[namespace][key] = value;
  save();
  return value;
}

module.exports = { get, set };
