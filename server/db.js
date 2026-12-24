// Stockage des données — deux modes, même interface synchrone :
//  • "file"      : fichier data/db.json (développement local / Replit)
//  • "firestore" : Firebase Firestore (production sur Firebase)
// En mode Firestore, toutes les données sont chargées en mémoire au démarrage de la
// Cloud Function (instance unique : maxInstances = 1) et chaque modification est
// écrite dans Firestore avant l'envoi de la réponse (voir db.commit()).
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const MODE = process.env.VS_STORAGE || (process.env.K_SERVICE || process.env.FUNCTION_TARGET ? 'firestore' : 'file');
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const PREFIX = process.env.VS_COLLECTION_PREFIX || 'vs_';

const COLLECTIONS = [
  'users', 'classes', 'students', 'registrations',
  'activities', 'homework', 'attendance', 'notifications',
];

let state = null;
let saveTimer = null;
let readyPromise = null;
let firestore = null;
const dirty = new Map(); // collection -> Set(ids) modifiés
const removed = new Map(); // collection -> Set(ids) supprimés
const pendingTasks = []; // promesses (ex. envois de fichiers) à attendre avant de répondre
let metaDirty = false;

function empty() {
  const s = { meta: { createdAt: new Date().toISOString() } };
  COLLECTIONS.forEach((c) => { s[c] = []; });
  return s;
}
const mark = (map, c, key) => { if (!map.has(c)) map.set(c, new Set()); map.get(c).add(key); };

/* ---------------- chargement ---------------- */
async function loadFirestore() {
  const admin = require('firebase-admin');
  if (!admin.apps.length) admin.initializeApp();
  firestore = admin.firestore();
  firestore.settings({ ignoreUndefinedProperties: true });
  state = empty();
  await Promise.all(COLLECTIONS.map(async (c) => {
    const snap = await firestore.collection(PREFIX + c).get();
    state[c] = snap.docs.map((d) => d.data());
  }));
  const meta = await firestore.collection(PREFIX + 'meta').doc('main').get();
  if (meta.exists) state.meta = meta.data();
  console.log(`Firestore chargé : ${COLLECTIONS.map((c) => `${c}=${state[c].length}`).join(' ')}`);
}

function loadFile() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (fs.existsSync(DB_FILE)) {
    state = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
    COLLECTIONS.forEach((c) => { if (!state[c]) state[c] = []; });
    if (!state.meta) state.meta = {};
  } else state = empty();
}

function ready() {
  if (!readyPromise) readyPromise = MODE === 'firestore' ? loadFirestore() : Promise.resolve(loadFile());
  return readyPromise;
}
function load() {
  if (!state) {
    if (MODE === 'firestore') throw new Error('db.ready() doit être attendu avant utilisation');
    loadFile();
    readyPromise = Promise.resolve();
  }
  return state;
}

/* ---------------- écriture ---------------- */
function flushFile() {
  const tmp = DB_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(state, null, 1));
  fs.renameSync(tmp, DB_FILE);
}

async function flushFirestore() {
  const ops = [];
  for (const [c, ids] of removed) for (const key of ids) ops.push((b) => b.delete(firestore.collection(PREFIX + c).doc(key)));
  for (const [c, ids] of dirty) {
    for (const key of ids) {
      if (removed.get(c)?.has(key)) continue;
      const rec = state[c].find((x) => x.id === key);
      if (rec) { const data = JSON.parse(JSON.stringify(rec)); ops.push((b) => b.set(firestore.collection(PREFIX + c).doc(key), data)); }
    }
  }
  if (metaDirty) { const m = { ...state.meta }; ops.push((b) => b.set(firestore.collection(PREFIX + 'meta').doc('main'), m)); }
  dirty.clear(); removed.clear(); metaDirty = false;
  for (let i = 0; i < ops.length; i += 450) {
    const batch = firestore.batch();
    ops.slice(i, i + 450).forEach((op) => op(batch));
    await batch.commit();
  }
}

/** Attend que toutes les modifications (données + fichiers) soient enregistrées. */
async function commit() {
  clearTimeout(saveTimer);
  const tasks = pendingTasks.splice(0);
  if (tasks.length) await Promise.all(tasks);
  if (MODE === 'firestore') { if (dirty.size || removed.size || metaDirty) await flushFirestore(); } else if (state) flushFile();
}
const hasPending = () => dirty.size > 0 || removed.size > 0 || metaDirty || pendingTasks.length > 0;

function save() {
  if (MODE === 'firestore') return; // écrit par commit() à la fin de chaque requête
  clearTimeout(saveTimer);
  saveTimer = setTimeout(flushFile, 50);
}

function reset() {
  load();
  COLLECTIONS.forEach((c) => state[c].forEach((x) => mark(removed, c, x.id)));
  const meta = state.meta || {};
  state = empty();
  if (meta.secret) state.meta.secret = meta.secret;
  metaDirty = true;
  if (MODE === 'file') flushFile();
}

const id = (prefix) => `${prefix}_${crypto.randomBytes(6).toString('hex')}`;

const db = {
  MODE, ready, load, save, commit, hasPending, reset, id,
  firestore: () => firestore, prefix: PREFIX,
  flush: () => (MODE === 'file' ? flushFile() : commit()),
  track(promise) { pendingTasks.push(promise); return promise; },
  meta: () => load().meta,
  setMeta(patch) { Object.assign(load().meta, patch); metaDirty = true; save(); },
  all: (c) => load()[c],
  get: (c, key) => load()[c].find((x) => x.id === key),
  find: (c, fn) => load()[c].filter(fn),
  findOne: (c, fn) => load()[c].find(fn),
  insert(c, obj) {
    const rec = { id: obj.id || id(c.slice(0, 3)), createdAt: new Date().toISOString(), ...obj };
    load()[c].push(rec); mark(dirty, c, rec.id); save(); return rec;
  },
  update(c, key, patch) {
    const rec = db.get(c, key); if (!rec) return null;
    Object.assign(rec, patch, { updatedAt: new Date().toISOString() }); mark(dirty, c, rec.id); save(); return rec;
  },
  remove(c, fn) {
    const s = load(); const before = s[c].length;
    s[c].filter(fn).forEach((x) => mark(removed, c, x.id));
    s[c] = s[c].filter((x) => !fn(x)); save(); return before - s[c].length;
  },
};

if (MODE === 'file') {
  process.on('exit', () => { if (state) { try { flushFile(); } catch (_) {} } });
  ['SIGINT', 'SIGTERM'].forEach((sig) => process.on(sig, () => process.exit(0)));
}

module.exports = db;
