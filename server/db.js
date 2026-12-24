// Stockage JSON simple et sans dépendance (fichier data/db.json, écriture atomique).
// Pour la production à grande échelle, remplacer par PostgreSQL en gardant la même interface.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');

const COLLECTIONS = [
  'users', 'classes', 'students', 'registrations',
  'activities', 'homework', 'attendance', 'notifications', 'messages',
];

let state = null;
let saveTimer = null;

function empty() {
  const s = { meta: { createdAt: new Date().toISOString() } };
  COLLECTIONS.forEach((c) => { s[c] = []; });
  return s;
}

function load() {
  if (state) return state;
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (fs.existsSync(DB_FILE)) {
    state = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
    COLLECTIONS.forEach((c) => { if (!state[c]) state[c] = []; });
  } else {
    state = empty();
  }
  return state;
}

function flush() {
  const tmp = DB_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(state, null, 1));
  fs.renameSync(tmp, DB_FILE);
}

function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(flush, 50);
}

function reset() { state = empty(); flush(); }

const id = (prefix) => `${prefix}_${crypto.randomBytes(6).toString('hex')}`;

const db = {
  load, save, flush, reset, id,
  all: (c) => load()[c],
  get: (c, key) => load()[c].find((x) => x.id === key),
  find: (c, fn) => load()[c].filter(fn),
  findOne: (c, fn) => load()[c].find(fn),
  insert(c, obj) {
    const rec = { id: obj.id || id(c.slice(0, 3)), createdAt: new Date().toISOString(), ...obj };
    load()[c].push(rec); save(); return rec;
  },
  update(c, key, patch) {
    const rec = db.get(c, key); if (!rec) return null;
    Object.assign(rec, patch, { updatedAt: new Date().toISOString() }); save(); return rec;
  },
  remove(c, fn) {
    const s = load(); const before = s[c].length;
    s[c] = s[c].filter((x) => !fn(x)); save(); return before - s[c].length;
  },
};

process.on('exit', () => { if (state) { try { flush(); } catch (_) {} } });
['SIGINT', 'SIGTERM'].forEach((sig) => process.on(sig, () => process.exit(0)));

module.exports = db;
