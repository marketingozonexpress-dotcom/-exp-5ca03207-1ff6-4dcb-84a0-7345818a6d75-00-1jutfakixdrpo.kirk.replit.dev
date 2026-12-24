// Valley School — API REST de la plateforme.
// Utilisée par server.js (Replit / local) et par functions.js (Firebase Cloud Functions).
const express = require('express');
const path = require('path');
const fs = require('fs');
const db = require('./db');
const { hashPassword, verifyPassword, sign, tempPassword, requireAuth, requireRole } = require('./auth');
const { seedIfEmpty } = require('./seed');

const app = express();
const UPLOAD_DIR = path.join(__dirname, '..', 'public', 'uploads');
const FIREBASE = db.MODE === 'firestore';
if (!FIREBASE) fs.mkdirSync(UPLOAD_DIR, { recursive: true });

// Sur Firebase, les fichiers envoyés sont stockés dans Firestore (collection vs_files),
// découpés en morceaux de 900 Ko : aucun service supplémentaire à configurer.
const CHUNK = 900 * 1024;
async function storeFile(name, buf, contentType) {
  const fs_ = db.firestore();
  const ref = fs_.collection(db.prefix + 'files').doc(name);
  const n = Math.ceil(buf.length / CHUNK) || 1;
  for (let i = 0; i < n; i++) await ref.collection('chunks').doc(String(i)).set({ i, data: buf.subarray(i * CHUNK, (i + 1) * CHUNK) });
  await ref.set({ contentType, size: buf.length, chunks: n, createdAt: new Date().toISOString() });
}
async function readFile(name) {
  const ref = db.firestore().collection(db.prefix + 'files').doc(name);
  const meta = await ref.get();
  if (!meta.exists) return null;
  const snap = await ref.collection('chunks').orderBy('i').get();
  return { contentType: meta.data().contentType, buf: Buffer.concat(snap.docs.map((d) => Buffer.from(d.data().data))) };
}

// Chargement des données (+ données de démonstration au tout premier démarrage)
const ready = db.ready().then(() => seedIfEmpty());
ready.catch((e) => console.error('Échec du chargement des données', e));

app.disable('x-powered-by');
app.use((req, res, next) => ready.then(() => next(), next));
app.use(express.json({ limit: '30mb' }));
app.use((req, res, next) => {
  // Autorise l'app mobile (Capacitor) à appeler l'API
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

/* ---------------------------------------------------------------- helpers */
const SCHOOL = {
  name: 'Valley School',
  legalName: 'Groupe Scolaire La Vallée',
  levels: ['Maternelle', 'Primaire', 'Collège', 'Lycée'],
  phone: '05 22 69 43 42',
  email: 'contact@gslavallee.com',
  website: 'www.gslavallee.com',
  year: '2026/2027',
};
const PARENT_FIELDS = ['firstName', 'lastName', 'phone', 'email', 'profession', 'employer', 'workPhone', 'address', 'city', 'nationality'];
const STUDENT_FIELDS = ['firstName', 'lastName', 'gender', 'birthDate', 'birthPlace', 'massar', 'classId', 'previousSchool', 'allergies', 'medicalNotes', 'emergencyName', 'emergencyPhone', 'transport', 'canteen'];
const pick = (obj, keys) => Object.fromEntries(keys.filter((k) => obj && obj[k] !== undefined).map((k) => [k, typeof obj[k] === 'string' ? obj[k].trim() : obj[k]]));
const fullName = (u) => (u ? `${u.firstName || ''} ${u.lastName || ''}`.trim() : '');
const today = () => new Date(Date.now() + 3600e3).toISOString().slice(0, 10); // Maroc ≈ UTC+1
// Exécute la route, enregistre les modifications (Firestore / Storage) puis répond.
const wrap = (fn) => async (req, res) => {
  try {
    const out = fn(req, res);
    if (db.hasPending()) await db.commit();
    if (out !== undefined && !res.headersSent) res.json(out);
  } catch (e) {
    if (!e.status) console.error(e);
    if (db.hasPending()) await db.commit().catch((err) => console.error(err));
    if (!res.headersSent) res.status(e.status || 500).json({ error: e.status ? e.message : 'Erreur serveur.' });
  }
};
const fail = (status, message) => { const e = new Error(message); e.status = status; throw e; };

function publicUser(u) {
  if (!u) return null;
  const { passwordHash, ...rest } = u;
  return { ...rest, name: fullName(u) };
}

function saveDataUrl(dataUrl, prefix = 'f') {
  if (!dataUrl || typeof dataUrl !== 'string') return null;
  if (dataUrl.startsWith('/uploads/')) return dataUrl; // déjà enregistré
  const m = dataUrl.match(/^data:(image\/(png|jpeg|jpg|webp|gif)|application\/pdf);base64,(.+)$/);
  if (!m) fail(400, 'Format de fichier non supporté (images ou PDF).');
  const buf = Buffer.from(m[3], 'base64');
  if (buf.length > 8 * 1024 * 1024) fail(400, 'Fichier trop volumineux (8 Mo max).');
  const ext = m[1] === 'application/pdf' ? 'pdf' : m[2] === 'jpeg' ? 'jpg' : m[2];
  const name = `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}.${ext}`;
  if (FIREBASE) {
    const contentType = m[1] === 'application/pdf' ? 'application/pdf' : `image/${ext === 'jpg' ? 'jpeg' : ext}`;
    db.track(storeFile(name, buf, contentType));
  } else {
    fs.writeFileSync(path.join(UPLOAD_DIR, name), buf);
  }
  return `/uploads/${name}`;
}
function saveFiles(list, prefix) {
  return (Array.isArray(list) ? list : []).slice(0, 10).map((f) => {
    if (typeof f === 'string') return { url: saveDataUrl(f, prefix), name: 'fichier' };
    return { url: saveDataUrl(f.data || f.url, prefix), name: (f.name || 'fichier').slice(0, 120) };
  }).filter((f) => f.url);
}

const teacherClassIds = (u) => db.find('classes', (c) => (c.teacherIds || []).includes(u.id)).map((c) => c.id);
const childrenOf = (u) => db.find('students', (s) => s.fatherId === u.id || s.motherId === u.id || s.guardianId === u.id);
const parentIdsOf = (s) => [s.fatherId, s.motherId, s.guardianId].filter(Boolean);

function visibleStudents(u) {
  if (u.role === 'admin') return db.all('students');
  if (u.role === 'teacher') { const ids = teacherClassIds(u); return db.find('students', (s) => ids.includes(s.classId)); }
  return childrenOf(u);
}
function canSeeStudent(u, s) { return !!s && visibleStudents(u).some((x) => x.id === s.id); }
function visibleClassIds(u) {
  if (u.role === 'admin') return db.all('classes').map((c) => c.id);
  if (u.role === 'teacher') return teacherClassIds(u);
  return [...new Set(childrenOf(u).map((s) => s.classId).filter(Boolean))];
}
function assertClassAccess(u, classId) {
  if (!visibleClassIds(u).includes(classId)) fail(403, 'Accès refusé à cette classe.');
}

function className(id) { const c = db.get('classes', id); return c ? c.name : '—'; }
function studentView(s, { withParents = false } = {}) {
  const c = db.get('classes', s.classId);
  const out = { ...s, name: fullName(s), className: c ? c.name : null, level: c ? c.level : null };
  if (withParents) {
    out.father = publicUser(db.get('users', s.fatherId));
    out.mother = publicUser(db.get('users', s.motherId));
    out.guardian = publicUser(db.get('users', s.guardianId));
  }
  return out;
}

function notify(userIds, n) {
  [...new Set(userIds)].filter(Boolean).forEach((uid) => db.insert('notifications', { userId: uid, read: false, ...n }));
}
const parentsOfClass = (classId) => db.find('students', (s) => s.classId === classId).flatMap(parentIdsOf);
const allParents = () => db.find('users', (u) => u.role === 'parent' && !u.disabled).map((u) => u.id);

/**
 * Crée ou met à jour un compte parent à partir d'un profil (père / mère).
 * Si un parent avec le même e-mail ou téléphone existe déjà (fratrie), il est réutilisé.
 */
function upsertParent(data, relation, credentials) {
  if (!data || !(data.firstName || data.lastName)) return null;
  const fields = pick(data, PARENT_FIELDS);
  if (data.id) {
    const ex = db.get('users', data.id);
    if (ex && ex.role === 'parent') { db.update('users', ex.id, fields); return ex.id; }
  }
  const email = (fields.email || '').toLowerCase();
  const phone = (fields.phone || '').replace(/\s/g, '');
  const existing = db.findOne('users', (u) => u.role === 'parent' && ((email && (u.email || '').toLowerCase() === email) || (phone && (u.phone || '').replace(/\s/g, '') === phone)));
  if (existing) { db.update('users', existing.id, fields); return existing.id; }
  const pw = tempPassword();
  const u = db.insert('users', { role: 'parent', relation, ...fields, email, passwordHash: hashPassword(pw), mustChangePassword: true });
  if (credentials) credentials.push({ name: fullName(u), relation, login: u.email || u.phone, password: pw });
  return u.id;
}

/* ---------------------------------------------------------------- public */
app.get('/api/school', wrap(() => ({ ...SCHOOL, classes: db.all('classes').map((c) => ({ id: c.id, name: c.name, level: c.level })) })));

app.post('/api/auth/login', wrap((req) => {
  const ident = String(req.body.identifier || '').trim().toLowerCase().replace(/\s/g, '');
  const user = db.findOne('users', (u) => !u.disabled && ((u.email || '').toLowerCase() === ident || (u.phone || '').replace(/\s/g, '') === ident));
  if (!user || !verifyPassword(req.body.password || '', user.passwordHash)) fail(401, 'Identifiant ou mot de passe incorrect.');
  db.update('users', user.id, { lastLoginAt: new Date().toISOString() });
  return { token: sign(user.id), user: publicUser(user) };
}));

// Pré-inscription en ligne (sans compte)
app.post('/api/registrations', wrap((req) => {
  const { student, father, mother, level, desiredClass, message } = req.body || {};
  if (!student || !student.firstName || !student.lastName || !student.birthDate) fail(400, "Renseignez le nom, le prénom et la date de naissance de l'élève.");
  if (!(father && father.phone) && !(mother && mother.phone)) fail(400, "Au moins un numéro de téléphone (père ou mère) est obligatoire.");
  const reg = db.insert('registrations', {
    status: 'pending',
    ref: 'VS-' + Date.now().toString(36).toUpperCase().slice(-6),
    level: level || '', desiredClass: desiredClass || '', message: (message || '').slice(0, 1000),
    student: pick(student, STUDENT_FIELDS),
    father: pick(father, PARENT_FIELDS), mother: pick(mother, PARENT_FIELDS),
  });
  notify(db.find('users', (u) => u.role === 'admin').map((u) => u.id), {
    type: 'registration', title: 'Nouvelle demande d’inscription', body: `${fullName(reg.student)} — ${reg.level || ''}`, link: '#/registrations',
  });
  return { ok: true, ref: reg.ref };
}));

/* ---------------------------------------------------------------- authentifié */
const api = express.Router();
api.use(requireAuth);

api.get('/me', wrap((req) => {
  const u = req.user;
  const out = { user: publicUser(u), school: SCHOOL };
  if (u.role === 'parent') out.children = childrenOf(u).map((s) => studentView(s, { withParents: true }));
  if (u.role === 'teacher') out.classes = db.find('classes', (c) => (c.teacherIds || []).includes(u.id));
  out.unread = db.find('notifications', (n) => n.userId === u.id && !n.read).length;
  return out;
}));

api.put('/me', wrap((req) => {
  const patch = pick(req.body, [...PARENT_FIELDS, 'bio', 'subjects']);
  if (patch.email) {
    patch.email = patch.email.toLowerCase();
    if (db.findOne('users', (x) => x.id !== req.user.id && (x.email || '').toLowerCase() === patch.email)) fail(400, 'Cet e-mail est déjà utilisé.');
  }
  if (req.body.avatar !== undefined) patch.avatar = req.body.avatar ? saveDataUrl(req.body.avatar, 'av') : null;
  return { user: publicUser(db.update('users', req.user.id, patch)) };
}));

api.put('/me/password', wrap((req) => {
  const { current, next } = req.body || {};
  if (!verifyPassword(current || '', req.user.passwordHash)) fail(400, 'Mot de passe actuel incorrect.');
  if (!next || next.length < 6) fail(400, 'Le nouveau mot de passe doit contenir au moins 6 caractères.');
  db.update('users', req.user.id, { passwordHash: hashPassword(next), mustChangePassword: false });
  return { ok: true };
}));

/* ---- statistiques (admin) */
api.get('/stats', requireRole('admin'), wrap(() => {
  const d = today();
  const students = db.all('students');
  const att = db.all('attendance');
  const byLevel = SCHOOL.levels.map((l) => ({ level: l, count: students.filter((s) => (db.get('classes', s.classId) || {}).level === l).length }));
  const last14 = [...Array(14)].map((_, i) => {
    const day = new Date(Date.now() + 3600e3 - (13 - i) * 864e5).toISOString().slice(0, 10);
    return { date: day, absent: att.filter((a) => a.date === day && a.status === 'absent').length, late: att.filter((a) => a.date === day && a.status === 'late').length };
  });
  return {
    students: students.length,
    classes: db.all('classes').length,
    teachers: db.find('users', (u) => u.role === 'teacher' && !u.disabled).length,
    parents: db.find('users', (u) => u.role === 'parent' && !u.disabled).length,
    pendingRegistrations: db.find('registrations', (r) => r.status === 'pending').length,
    absentToday: att.filter((a) => a.date === d && a.status === 'absent').length,
    lateToday: att.filter((a) => a.date === d && a.status === 'late').length,
    unjustified: att.filter((a) => a.status === 'absent' && !a.justified).length,
    pendingJustifications: att.filter((a) => a.justification && !a.justified).length,
    homeworkWeek: db.find('homework', (h) => h.dueDate >= d).length,
    byLevel, last14,
  };
}));

/* ---- inscriptions (admin) */
api.get('/registrations', requireRole('admin'), wrap(() => db.all('registrations').slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt))));

api.post('/registrations/:id/approve', requireRole('admin'), wrap((req) => {
  const reg = db.get('registrations', req.params.id);
  if (!reg || reg.status !== 'pending') fail(404, 'Demande introuvable ou déjà traitée.');
  const classId = req.body.classId;
  if (!db.get('classes', classId)) fail(400, 'Choisissez une classe.');
  const credentials = [];
  const fatherId = upsertParent(reg.father, 'father', credentials);
  const motherId = upsertParent(reg.mother, 'mother', credentials);
  const st = db.insert('students', { ...reg.student, classId, fatherId, motherId, status: 'active', registrationId: reg.id });
  db.update('registrations', reg.id, { status: 'approved', studentId: st.id, processedBy: req.user.id, processedAt: new Date().toISOString() });
  notify([fatherId, motherId], { type: 'welcome', title: 'Bienvenue à Valley School 🎓', body: `L’inscription de ${fullName(st)} est validée (${className(classId)}).`, link: `#/child/${st.id}` });
  return { student: studentView(st), credentials };
}));

api.post('/registrations/:id/reject', requireRole('admin'), wrap((req) => {
  const reg = db.get('registrations', req.params.id);
  if (!reg) fail(404, 'Demande introuvable.');
  db.update('registrations', reg.id, { status: 'rejected', note: (req.body.note || '').slice(0, 500), processedBy: req.user.id, processedAt: new Date().toISOString() });
  return { ok: true };
}));

/* ---- classes */
api.get('/classes', wrap((req) => {
  const ids = visibleClassIds(req.user);
  return db.find('classes', (c) => ids.includes(c.id)).map((c) => ({
    ...c,
    studentCount: db.find('students', (s) => s.classId === c.id).length,
    teachers: (c.teacherIds || []).map((t) => publicUser(db.get('users', t))).filter(Boolean).map((t) => ({ id: t.id, name: t.name, subjects: t.subjects })),
  })).sort((a, b) => (a.order || 0) - (b.order || 0) || a.name.localeCompare(b.name));
}));
api.post('/classes', requireRole('admin'), wrap((req) => {
  const b = pick(req.body, ['name', 'level', 'room', 'teacherIds', 'order']);
  if (!b.name || !b.level) fail(400, 'Nom et cycle obligatoires.');
  return db.insert('classes', { teacherIds: [], ...b });
}));
api.put('/classes/:id', requireRole('admin'), wrap((req) => db.update('classes', req.params.id, pick(req.body, ['name', 'level', 'room', 'teacherIds', 'order'])) || fail(404, 'Classe introuvable.')));
api.delete('/classes/:id', requireRole('admin'), wrap((req) => {
  if (db.find('students', (s) => s.classId === req.params.id).length) fail(400, 'Cette classe contient des élèves : déplacez-les d’abord.');
  db.remove('classes', (c) => c.id === req.params.id); return { ok: true };
}));

/* ---- élèves */
api.get('/students', wrap((req) => {
  let list = visibleStudents(req.user);
  if (req.query.classId) list = list.filter((s) => s.classId === req.query.classId);
  const q = (req.query.q || '').toLowerCase();
  if (q) list = list.filter((s) => `${fullName(s)} ${s.massar || ''}`.toLowerCase().includes(q));
  return list.map((s) => studentView(s, { withParents: req.user.role !== 'teacher' || !!req.query.parents })).sort((a, b) => a.lastName.localeCompare(b.lastName));
}));

api.get('/students/:id', wrap((req) => {
  const s = db.get('students', req.params.id);
  if (!canSeeStudent(req.user, s)) fail(404, 'Élève introuvable.');
  const att = db.find('attendance', (a) => a.studentId === s.id);
  const d = today();
  const hw = db.find('homework', (h) => h.classId === s.classId);
  return {
    ...studentView(s, { withParents: true }),
    teachers: ((db.get('classes', s.classId) || {}).teacherIds || []).map((t) => publicUser(db.get('users', t))).filter(Boolean).map((t) => ({ id: t.id, name: t.name, subjects: t.subjects, email: t.email })),
    stats: {
      absences: att.filter((a) => a.status === 'absent').length,
      late: att.filter((a) => a.status === 'late').length,
      unjustified: att.filter((a) => a.status === 'absent' && !a.justified).length,
      homeworkPending: hw.filter((h) => h.dueDate >= d && !(h.done || []).includes(s.id)).length,
      homeworkTotal: hw.length,
    },
  };
}));

api.post('/students', requireRole('admin'), wrap((req) => {
  const b = req.body || {};
  const st = pick(b.student || b, STUDENT_FIELDS);
  if (!st.firstName || !st.lastName) fail(400, 'Nom et prénom obligatoires.');
  if (st.classId && !db.get('classes', st.classId)) fail(400, 'Classe inconnue.');
  const credentials = [];
  const fatherId = upsertParent(b.father, 'father', credentials);
  const motherId = upsertParent(b.mother, 'mother', credentials);
  const photo = b.photo ? saveDataUrl(b.photo, 'st') : null;
  const s = db.insert('students', { ...st, photo, fatherId, motherId, status: 'active' });
  return { student: studentView(s, { withParents: true }), credentials };
}));

api.put('/students/:id', requireRole('admin'), wrap((req) => {
  const s = db.get('students', req.params.id);
  if (!s) fail(404, 'Élève introuvable.');
  const b = req.body || {};
  const credentials = [];
  const patch = pick(b.student || b, STUDENT_FIELDS);
  if (b.father) patch.fatherId = upsertParent({ ...b.father, id: b.father.id || s.fatherId }, 'father', credentials);
  if (b.mother) patch.motherId = upsertParent({ ...b.mother, id: b.mother.id || s.motherId }, 'mother', credentials);
  if (b.photo !== undefined) patch.photo = b.photo ? saveDataUrl(b.photo, 'st') : null;
  db.update('students', s.id, patch);
  return { student: studentView(db.get('students', s.id), { withParents: true }), credentials };
}));

api.delete('/students/:id', requireRole('admin'), wrap((req) => {
  db.remove('students', (s) => s.id === req.params.id);
  db.remove('attendance', (a) => a.studentId === req.params.id);
  return { ok: true };
}));

/* ---- utilisateurs (admin) */
api.get('/users', requireRole('admin'), wrap((req) => {
  const role = req.query.role;
  return db.find('users', (u) => (!role || u.role === role) && !u.disabled).map((u) => {
    const p = publicUser(u);
    if (u.role === 'parent') p.children = childrenOf(u).map((s) => ({ id: s.id, name: fullName(s), className: className(s.classId) }));
    if (u.role === 'teacher') p.classes = db.find('classes', (c) => (c.teacherIds || []).includes(u.id)).map((c) => ({ id: c.id, name: c.name }));
    return p;
  }).sort((a, b) => a.name.localeCompare(b.name));
}));
api.post('/users', requireRole('admin'), wrap((req) => {
  const b = req.body || {};
  if (!['teacher', 'admin', 'parent'].includes(b.role)) fail(400, 'Rôle invalide.');
  if (!b.firstName || !(b.email || b.phone)) fail(400, 'Nom et e-mail (ou téléphone) obligatoires.');
  const email = (b.email || '').toLowerCase().trim();
  if (email && db.findOne('users', (u) => (u.email || '').toLowerCase() === email)) fail(400, 'Cet e-mail est déjà utilisé.');
  const pw = b.password || tempPassword();
  const u = db.insert('users', { role: b.role, ...pick(b, PARENT_FIELDS), email, subjects: b.subjects || [], passwordHash: hashPassword(pw), mustChangePassword: !b.password });
  if (Array.isArray(b.classIds)) b.classIds.forEach((cid) => { const c = db.get('classes', cid); if (c) db.update('classes', cid, { teacherIds: [...new Set([...(c.teacherIds || []), u.id])] }); });
  return { user: publicUser(u), credentials: [{ name: fullName(u), login: u.email || u.phone, password: pw }] };
}));
api.put('/users/:id', requireRole('admin'), wrap((req) => {
  const u = db.get('users', req.params.id); if (!u) fail(404, 'Utilisateur introuvable.');
  const patch = pick(req.body, [...PARENT_FIELDS, 'subjects']);
  if (patch.email) patch.email = patch.email.toLowerCase();
  db.update('users', u.id, patch);
  if (Array.isArray(req.body.classIds) && u.role === 'teacher') {
    db.all('classes').forEach((c) => {
      const has = (c.teacherIds || []).includes(u.id); const want = req.body.classIds.includes(c.id);
      if (has !== want) db.update('classes', c.id, { teacherIds: want ? [...(c.teacherIds || []), u.id] : c.teacherIds.filter((t) => t !== u.id) });
    });
  }
  return { user: publicUser(db.get('users', u.id)) };
}));
api.post('/users/:id/reset-password', requireRole('admin'), wrap((req) => {
  const u = db.get('users', req.params.id); if (!u) fail(404, 'Utilisateur introuvable.');
  const pw = tempPassword();
  db.update('users', u.id, { passwordHash: hashPassword(pw), mustChangePassword: true });
  return { credentials: [{ name: fullName(u), login: u.email || u.phone, password: pw }] };
}));
api.delete('/users/:id', requireRole('admin'), wrap((req) => {
  if (req.params.id === req.user.id) fail(400, 'Vous ne pouvez pas désactiver votre propre compte.');
  db.update('users', req.params.id, { disabled: true });
  db.all('classes').forEach((c) => { if ((c.teacherIds || []).includes(req.params.id)) db.update('classes', c.id, { teacherIds: c.teacherIds.filter((t) => t !== req.params.id) }); });
  return { ok: true };
}));

/* ---- activités / actualités */
function activityView(a, u) {
  const author = db.get('users', a.authorId);
  return {
    ...a,
    author: author ? { id: author.id, name: fullName(author), role: author.role, avatar: author.avatar } : null,
    audienceName: a.audience === 'all' ? 'Toute l’école' : className(a.audience),
    likeCount: (a.likes || []).length, liked: (a.likes || []).includes(u.id),
    comments: (a.comments || []).map((c) => { const cu = db.get('users', c.userId); return { ...c, name: fullName(cu), role: cu && cu.role, avatar: cu && cu.avatar }; }),
  };
}
api.get('/activities', wrap((req) => {
  const ids = visibleClassIds(req.user);
  let list = db.find('activities', (a) => a.audience === 'all' || ids.includes(a.audience) || req.user.role === 'admin');
  if (req.query.classId) list = list.filter((a) => a.audience === req.query.classId || a.audience === 'all');
  if (req.query.type) list = list.filter((a) => a.type === req.query.type);
  return list.sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || b.createdAt.localeCompare(a.createdAt)).slice(0, 100).map((a) => activityView(a, req.user));
}));
api.post('/activities', requireRole('admin', 'teacher'), wrap((req) => {
  const b = req.body || {};
  if (!b.title) fail(400, 'Titre obligatoire.');
  const audience = b.audience || 'all';
  if (req.user.role === 'teacher' && audience === 'all') fail(403, 'Un enseignant publie pour ses classes uniquement.');
  if (audience !== 'all') assertClassAccess(req.user, audience);
  const a = db.insert('activities', {
    authorId: req.user.id, type: ['activity', 'announcement', 'event'].includes(b.type) ? b.type : 'activity',
    title: b.title.slice(0, 160), body: (b.body || '').slice(0, 5000), audience, eventDate: b.eventDate || null,
    images: saveFiles(b.images, 'act').map((f) => f.url), likes: [], comments: [], pinned: !!b.pinned && req.user.role === 'admin',
  });
  const icon = { activity: '📸', announcement: '📢', event: '📅' }[a.type];
  notify(audience === 'all' ? allParents() : parentsOfClass(audience), { type: 'activity', title: `${icon} ${a.title}`, body: a.body.slice(0, 120), link: `#/feed/${a.id}` });
  return activityView(a, req.user);
}));
api.post('/activities/:id/like', wrap((req) => {
  const a = db.get('activities', req.params.id); if (!a) fail(404, 'Publication introuvable.');
  const likes = new Set(a.likes || []);
  likes.has(req.user.id) ? likes.delete(req.user.id) : likes.add(req.user.id);
  db.update('activities', a.id, { likes: [...likes] });
  return activityView(a, req.user);
}));
api.post('/activities/:id/comments', wrap((req) => {
  const a = db.get('activities', req.params.id); if (!a) fail(404, 'Publication introuvable.');
  const text = String(req.body.text || '').trim().slice(0, 1000); if (!text) fail(400, 'Commentaire vide.');
  db.update('activities', a.id, { comments: [...(a.comments || []), { id: db.id('c'), userId: req.user.id, text, at: new Date().toISOString() }] });
  if (a.authorId !== req.user.id) notify([a.authorId], { type: 'comment', title: `💬 ${fullName(req.user)} a commenté`, body: text.slice(0, 100), link: `#/feed/${a.id}` });
  return activityView(a, req.user);
}));
api.delete('/activities/:id', wrap((req) => {
  const a = db.get('activities', req.params.id); if (!a) fail(404, 'Publication introuvable.');
  if (req.user.role !== 'admin' && a.authorId !== req.user.id) fail(403, 'Accès refusé.');
  db.remove('activities', (x) => x.id === a.id); return { ok: true };
}));

/* ---- devoirs */
function homeworkView(h, u, studentId) {
  const t = db.get('users', h.teacherId);
  const out = { ...h, className: className(h.classId), teacher: t ? fullName(t) : '' };
  if (studentId) out.isDone = (h.done || []).includes(studentId);
  if (u.role !== 'parent') out.doneCount = (h.done || []).length;
  return out;
}
api.get('/homework', wrap((req) => {
  const u = req.user;
  if (req.query.studentId) {
    const s = db.get('students', req.query.studentId);
    if (!canSeeStudent(u, s)) fail(404, 'Élève introuvable.');
    return db.find('homework', (h) => h.classId === s.classId).sort((a, b) => b.dueDate.localeCompare(a.dueDate)).map((h) => homeworkView(h, u, s.id));
  }
  const ids = visibleClassIds(u);
  let list = db.find('homework', (h) => ids.includes(h.classId));
  if (req.query.classId) list = list.filter((h) => h.classId === req.query.classId);
  return list.sort((a, b) => b.dueDate.localeCompare(a.dueDate)).map((h) => homeworkView(h, u));
}));
api.post('/homework', requireRole('admin', 'teacher'), wrap((req) => {
  const b = req.body || {};
  if (!b.classId || !b.title || !b.dueDate) fail(400, 'Classe, titre et date de remise obligatoires.');
  assertClassAccess(req.user, b.classId);
  const h = db.insert('homework', {
    classId: b.classId, subject: (b.subject || '').slice(0, 60), title: b.title.slice(0, 160), description: (b.description || '').slice(0, 5000),
    dueDate: b.dueDate, teacherId: req.user.id, attachments: saveFiles(b.attachments, 'hw'), done: [],
  });
  notify(parentsOfClass(h.classId), { type: 'homework', title: `📚 Nouveau devoir — ${h.subject || h.title}`, body: `${h.title} · pour le ${h.dueDate.split('-').reverse().join('/')}`, link: '#/homework' });
  return homeworkView(h, req.user);
}));
api.put('/homework/:id', requireRole('admin', 'teacher'), wrap((req) => {
  const h = db.get('homework', req.params.id); if (!h) fail(404, 'Devoir introuvable.');
  assertClassAccess(req.user, h.classId);
  const patch = pick(req.body, ['subject', 'title', 'description', 'dueDate']);
  if (req.body.attachments) patch.attachments = saveFiles(req.body.attachments, 'hw');
  return homeworkView(db.update('homework', h.id, patch), req.user);
}));
api.delete('/homework/:id', requireRole('admin', 'teacher'), wrap((req) => {
  const h = db.get('homework', req.params.id); if (!h) fail(404, 'Devoir introuvable.');
  assertClassAccess(req.user, h.classId);
  db.remove('homework', (x) => x.id === h.id); return { ok: true };
}));
api.post('/homework/:id/done', wrap((req) => {
  const h = db.get('homework', req.params.id); if (!h) fail(404, 'Devoir introuvable.');
  const s = db.get('students', req.body.studentId);
  if (!canSeeStudent(req.user, s) || s.classId !== h.classId) fail(403, 'Accès refusé.');
  const done = new Set(h.done || []);
  req.body.done ? done.add(s.id) : done.delete(s.id);
  db.update('homework', h.id, { done: [...done] });
  return homeworkView(h, req.user, s.id);
}));

/* ---- appel / absences */
api.get('/attendance', requireRole('admin', 'teacher'), wrap((req) => {
  const { classId } = req.query; const date = req.query.date || today();
  assertClassAccess(req.user, classId);
  const recs = db.find('attendance', (a) => a.classId === classId && a.date === date);
  const students = db.find('students', (s) => s.classId === classId).sort((a, b) => a.lastName.localeCompare(b.lastName));
  return {
    date, classId, className: className(classId),
    taken: recs.length > 0 || !!db.findOne('attendance', (a) => a.classId === classId && a.date === date && a.status === 'present'),
    students: students.map((s) => { const r = recs.find((x) => x.studentId === s.id); return { id: s.id, name: fullName(s), photo: s.photo, gender: s.gender, status: r ? r.status : 'present', note: r ? r.note : '', period: r ? r.period : '' }; }),
  };
}));
api.post('/attendance', requireRole('admin', 'teacher'), wrap((req) => {
  const { classId, records } = req.body || {}; const date = req.body.date || today();
  assertClassAccess(req.user, classId);
  const prev = db.find('attendance', (a) => a.classId === classId && a.date === date);
  db.remove('attendance', (a) => a.classId === classId && a.date === date);
  let absent = 0; let late = 0;
  (records || []).forEach((r) => {
    const s = db.get('students', r.studentId); if (!s || s.classId !== classId) return;
    if (r.status !== 'absent' && r.status !== 'late') return;
    const old = prev.find((p) => p.studentId === s.id && p.status === r.status);
    db.insert('attendance', {
      studentId: s.id, classId, date, status: r.status, period: r.period || '', note: (r.note || '').slice(0, 300), recordedBy: req.user.id,
      justified: old ? old.justified : false, justification: old ? old.justification : null, justificationFile: old ? old.justificationFile : null,
    });
    if (!old) {
      const label = r.status === 'absent' ? 'absent(e)' : 'en retard';
      notify(parentIdsOf(s), { type: 'absence', title: r.status === 'absent' ? '⚠️ Absence signalée' : '⏰ Retard signalé', body: `${fullName(s)} était ${label} le ${date.split('-').reverse().join('/')}${r.period ? ' (' + r.period + ')' : ''}.`, link: '#/absences' });
    }
    r.status === 'absent' ? absent++ : late++;
  });
  // Marqueur "appel fait" pour la journée
  db.insert('attendance', { classId, date, status: 'present', studentId: null, recordedBy: req.user.id, marker: true });
  return { ok: true, absent, late };
}));
api.get('/absences', wrap((req) => {
  const u = req.user;
  let list;
  if (req.query.studentId) {
    const s = db.get('students', req.query.studentId);
    if (!canSeeStudent(u, s)) fail(404, 'Élève introuvable.');
    list = db.find('attendance', (a) => a.studentId === s.id);
  } else {
    const ids = visibleStudents(u).map((s) => s.id);
    list = db.find('attendance', (a) => a.studentId && ids.includes(a.studentId));
  }
  list = list.filter((a) => !a.marker);
  if (req.query.status) list = list.filter((a) => a.status === req.query.status);
  if (req.query.pending) list = list.filter((a) => a.justification && !a.justified);
  return list.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 500).map((a) => {
    const s = db.get('students', a.studentId);
    return { ...a, studentName: fullName(s), className: className(a.classId), recordedByName: fullName(db.get('users', a.recordedBy)) };
  });
}));
api.post('/absences/:id/justify', requireRole('parent', 'admin'), wrap((req) => {
  const a = db.get('attendance', req.params.id); if (!a || !a.studentId) fail(404, 'Absence introuvable.');
  if (!canSeeStudent(req.user, db.get('students', a.studentId))) fail(403, 'Accès refusé.');
  const text = String(req.body.text || '').trim().slice(0, 1000);
  if (!text) fail(400, 'Indiquez le motif.');
  const patch = { justification: text, justifiedAt: new Date().toISOString(), justifiedBy: req.user.id };
  if (req.body.file) patch.justificationFile = saveDataUrl(req.body.file, 'just');
  if (req.user.role === 'admin') patch.justified = true;
  db.update('attendance', a.id, patch);
  if (req.user.role === 'parent') notify(db.find('users', (x) => x.role === 'admin').map((x) => x.id), { type: 'justification', title: '📝 Justificatif reçu', body: `${fullName(db.get('students', a.studentId))} — ${text.slice(0, 80)}`, link: '#/absences' });
  return { ok: true };
}));
api.post('/absences/:id/validate', requireRole('admin'), wrap((req) => {
  const a = db.get('attendance', req.params.id); if (!a) fail(404, 'Absence introuvable.');
  const ok = req.body.justified !== false;
  db.update('attendance', a.id, ok ? { justified: true } : { justified: false, justification: null, justificationFile: null });
  const s = db.get('students', a.studentId);
  if (s) notify(parentIdsOf(s), { type: 'absence', title: req.body.justified !== false ? '✅ Absence justifiée' : '❌ Justificatif refusé', body: `${fullName(s)} — ${a.date.split('-').reverse().join('/')}`, link: '#/absences' });
  return { ok: true };
}));

/* ---- notifications */
api.get('/notifications', wrap((req) => db.find('notifications', (n) => n.userId === req.user.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 60)));
api.post('/notifications/read-all', wrap((req) => {
  db.find('notifications', (n) => n.userId === req.user.id && !n.read).forEach((n) => db.update('notifications', n.id, { read: true }));
  return { ok: true };
}));

app.use('/api', api);
app.use('/api', (req, res) => res.status(404).json({ error: 'Route inconnue.' }));

/* ---------------------------------------------------------------- fichiers envoyés (Firebase) */
if (FIREBASE) {
  app.get('/uploads/:name', async (req, res) => {
    const name = String(req.params.name).replace(/[^\w.-]/g, '');
    try {
      const f = await readFile(name);
      if (!f) return res.status(404).end();
      res.setHeader('Content-Type', f.contentType || 'application/octet-stream');
      res.setHeader('Cache-Control', 'public, max-age=31536000, s-maxage=31536000, immutable'); // mis en cache par le CDN Firebase
      res.end(f.buf);
    } catch (e) { console.error(e); res.status(500).end(); }
  });
}

module.exports = app;
