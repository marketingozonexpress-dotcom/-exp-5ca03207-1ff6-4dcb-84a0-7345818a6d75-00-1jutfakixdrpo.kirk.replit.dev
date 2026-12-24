// =====================================================================
// Backend Firebase de la plateforme Valley School
//   • Comptes : Firebase Authentication (e-mail / mot de passe)
//   • Données : Cloud Firestore (sécurité par firestore.rules)
//   • Fichiers : Firestore (collection files, ≤ 900 Ko par fichier)
// Aucun serveur à héberger : fonctionne avec le forfait gratuit Spark.
// Ce module reproduit les routes REST de l'ancienne API (get('/students'), post('/attendance')…)
// pour que les écrans restent identiques.
// =====================================================================
import * as F from '../vendor/firebase.js';

const CFG = window.VS_FIREBASE || null;
export const configured = !!(CFG && CFG.apiKey && CFG.projectId);

export const SCHOOL = {
  name: 'Valley School', legalName: 'Groupe Scolaire La Vallée',
  levels: ['Maternelle', 'Primaire', 'Collège', 'Lycée'],
  phone: '05 22 69 43 42', email: 'contact@gslavallee.com', website: 'www.gslavallee.com', year: '2026/2027',
};
const PARENT_FIELDS = ['firstName', 'lastName', 'phone', 'email', 'profession', 'employer', 'workPhone', 'address', 'city', 'nationality'];
const STUDENT_FIELDS = ['firstName', 'lastName', 'gender', 'birthDate', 'birthPlace', 'massar', 'classId', 'previousSchool', 'allergies', 'medicalNotes', 'emergencyName', 'emergencyPhone', 'transport', 'canteen'];
const PHONE_DOMAIN = 'tel.valleyschool.app';

let app; let auth; let fs;
let me = null; // profil Firestore de l'utilisateur connecté
let authReady;

/* ------------------------------------------------------------------ init */
export function init() {
  if (!configured || app) return;
  app = F.initializeApp(CFG);
  auth = F.getAuth(app);
  const opts = { ignoreUndefinedProperties: true };
  if (!CFG.emulator) { try { opts.localCache = F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }); } catch (_) { /* cache facultatif */ } }
  fs = F.initializeFirestore(app, opts);
  if (CFG.emulator) {
    F.connectAuthEmulator(auth, `http://${CFG.emulator}:9099`, { disableWarnings: true });
    F.connectFirestoreEmulator(fs, CFG.emulator, 8080);
  }
  authReady = new Promise((res) => { const un = F.onAuthStateChanged(auth, (u) => { un(); res(u); }); });
}
export async function currentUser() { init(); return configured ? authReady.then(() => auth.currentUser) : null; }

/* ------------------------------------------------------------------ helpers */
const now = () => new Date().toISOString();
const todayStr = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
const fullName = (u) => (u ? `${u.firstName || ''} ${u.lastName || ''}`.trim() : '');
const pick = (o, keys) => Object.fromEntries(keys.filter((k) => o && o[k] !== undefined && o[k] !== null).map((k) => [k, typeof o[k] === 'string' ? o[k].trim() : o[k]]));
const col = (c) => F.collection(fs, c);
const ref = (c, id) => F.doc(fs, c, id);
const newId = (c) => F.doc(col(c)).id;
async function one(c, id) { if (!id) return null; const s = await F.getDoc(ref(c, id)); return s.exists() ? { id: s.id, ...s.data() } : null; }
async function many(q) { return (await F.getDocs(q)).docs.map((d) => ({ id: d.id, ...d.data() })); }
const Q = (c, ...w) => F.query(col(c), ...w);
const W = F.where;
function fail(msg) { const e = new Error(msg); e.vs = true; throw e; }
const chunks = (arr, n) => { const out = []; for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n)); return out; };
async function manyIn(c, field, values, ...extra) {
  const vals = [...new Set(values.filter(Boolean))];
  if (!vals.length) return [];
  const parts = await Promise.all(chunks(vals, 30).map((v) => many(Q(c, W(field, 'in', v), ...extra))));
  return parts.flat();
}
async function commitOps(ops) { for (const part of chunks(ops, 450)) { const b = F.writeBatch(fs); part.forEach((op) => op(b)); await b.commit(); } }

export const loginEmail = (id) => {
  const s = String(id || '').trim().toLowerCase();
  if (s.includes('@')) return s;
  const d = s.replace(/\D/g, '');
  return d ? `${d}@${PHONE_DOMAIN}` : s;
};
async function sha(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(text).trim().toLowerCase()));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
}
/** Un parent peut se connecter avec son téléphone OU son e-mail : l'e-mail renvoie vers le compte téléphone. */
async function resolveLogin(identifier) {
  const id = String(identifier || '').trim().toLowerCase();
  if (!id.includes('@')) return loginEmail(id);
  try { const m = await F.getDoc(ref('logins', await sha(id))); if (m.exists()) return m.data().authEmail; } catch (_) { /* pas de correspondance */ }
  return id;
}
const isSynthetic = (email) => String(email || '').endsWith('@' + PHONE_DOMAIN);
function tempPassword() {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  const a = new Uint32Array(8); crypto.getRandomValues(a);
  return Array.from(a, (x) => chars[x % chars.length]).join('');
}
function friendly(e) {
  if (e && e.vs) return e;
  const c = (e && e.code) || '';
  const map = {
    'auth/invalid-credential': 'Identifiant ou mot de passe incorrect.', 'auth/wrong-password': 'Identifiant ou mot de passe incorrect.',
    'auth/user-not-found': 'Identifiant ou mot de passe incorrect.', 'auth/invalid-email': 'Identifiant invalide.',
    'auth/email-already-in-use': 'Un compte existe déjà avec cet e-mail / téléphone.', 'auth/weak-password': 'Mot de passe trop court (6 caractères minimum).',
    'auth/too-many-requests': 'Trop de tentatives. Réessayez dans quelques minutes.', 'auth/network-request-failed': 'Connexion impossible. Vérifiez votre réseau.',
    'auth/requires-recent-login': 'Reconnectez-vous puis réessayez.', 'auth/operation-not-allowed': 'Activez la connexion « E-mail / mot de passe » dans Firebase Authentication.',
    'permission-denied': 'Accès refusé.', unavailable: 'Connexion impossible. Vérifiez votre réseau.', 'failed-precondition': 'Opération impossible pour le moment.',
  };
  const out = new Error(map[c] || (e && e.message) || 'Erreur');
  out.code = c;
  return out;
}
const publicUser = (u) => (u ? { ...u, name: fullName(u) } : null);

/* ------------------------------------------------------------------ fichiers */
function shrinkImage(dataUrl, max, quality = 0.82) {
  return new Promise((resolve) => {
    if (!dataUrl || !/^data:image\/(png|jpe?g|webp)/.test(dataUrl)) return resolve(dataUrl);
    const img = new Image();
    img.onload = () => {
      const s = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      resolve(c.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}
async function saveFile(data, name = 'fichier') {
  if (!data) return null;
  if (typeof data === 'string' && (data.startsWith('fs:') || data.startsWith('img/') || data.startsWith('http'))) return data;
  if (!/^data:(image\/(png|jpeg|jpg|webp|gif)|application\/pdf);base64,/.test(data)) fail('Format de fichier non supporté (images ou PDF).');
  const small = data.startsWith('data:image/') ? await shrinkImage(data, 1280, 0.8) : data;
  if (small.length > 1000000) fail('Fichier trop volumineux (700 Ko max pour un PDF). Envoyez plutôt une photo.');
  const id = newId('files');
  await F.setDoc(ref('files', id), { data: small, name: String(name).slice(0, 120), type: small.slice(5, small.indexOf(';')), ownerUid: auth.currentUser.uid, createdAt: now() });
  return 'fs:' + id;
}
const fileCache = new Map();
export async function fileData(idOrRef) {
  const id = String(idOrRef).replace(/^fs:/, '');
  if (!fileCache.has(id)) fileCache.set(id, one('files', id).then((f) => (f ? f.data : null)));
  return fileCache.get(id);
}
async function hydrateImages(list) { return Promise.all((list || []).map((u) => (String(u).startsWith('fs:') ? fileData(u) : u))); }
export async function openFile(id) {
  const data = await fileData(id);
  if (!data) return;
  const blob = await (await fetch(data)).blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.target = '_blank'; a.rel = 'noopener';
  if (!blob.type.startsWith('image/')) a.download = 'document.' + (blob.type.split('/')[1] || 'bin');
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

/* ------------------------------------------------------------------ comptes */
/** Crée un compte Firebase Auth sans déconnecter l'administrateur (application secondaire). */
async function createAccount(email, password) {
  const sec = F.initializeApp(CFG, 'sec-' + Date.now() + Math.random().toString(36).slice(2));
  try {
    const sa = F.getAuth(sec);
    if (CFG.emulator) F.connectAuthEmulator(sa, `http://${CFG.emulator}:9099`, { disableWarnings: true });
    await F.setPersistence(sa, F.inMemoryPersistence);
    const cred = await F.createUserWithEmailAndPassword(sa, email, password);
    await F.signOut(sa);
    return cred.user.uid;
  } catch (e) { throw friendly(e); } finally { F.deleteApp(sec).catch(() => {}); }
}

async function loadMe() {
  const u = auth.currentUser;
  me = u ? await one('users', u.uid) : null;
  return me;
}
const role = () => me && me.role;
const isAdmin = () => role() === 'admin';
const isStaff = () => role() === 'admin' || role() === 'teacher';
const requireAdmin = () => { if (!isAdmin()) fail('Accès refusé.'); };
const requireStaff = () => { if (!isStaff()) fail('Accès refusé.'); };

/* ------------------------------------------------------------------ cache classes / utilisateurs */
let classCache = null;
async function classes() { if (!classCache) classCache = many(col('classes')); return classCache; }
const invalidate = () => { classCache = null; userCache.clear(); };
const className = async (id) => ((await classes()).find((c) => c.id === id) || {}).name || '—';
const userCache = new Map();
function user(id) { if (!id) return Promise.resolve(null); if (!userCache.has(id)) userCache.set(id, one('users', id).catch(() => null)); return userCache.get(id); }
async function myClassIds() {
  if (isAdmin()) return (await classes()).map((c) => c.id);
  if (role() === 'teacher') return (await classes()).filter((c) => (c.teacherIds || []).includes(me.id)).map((c) => c.id);
  return me.classIds || [];
}

async function studentView(s, withParents = false) {
  const c = (await classes()).find((x) => x.id === s.classId);
  const out = { ...s, name: fullName(s), className: c ? c.name : null, level: c ? c.level : null };
  if (withParents) {
    const [f, m] = await Promise.all([user(s.fatherId), user(s.motherId)]);
    out.father = publicUser(f); out.mother = publicUser(m);
  }
  return out;
}
async function visibleStudents() {
  if (isStaff()) {
    if (isAdmin()) return many(col('students'));
    return manyIn('students', 'classId', await myClassIds());
  }
  return many(Q('students', W('parentIds', 'array-contains', me.id)));
}

/* ------------------------------------------------------------------ notifications */
function notifyOps(uids, n) {
  const at = now();
  return [...new Set(uids.filter(Boolean))].map((uid) => (b) => b.set(F.doc(F.collection(fs, 'users', uid, 'notifications')), { read: false, createdAt: at, ...n }));
}
async function parentsOfClass(classId) {
  const st = await many(Q('students', W('classId', '==', classId)));
  return st.flatMap((s) => s.parentIds || []);
}

/* ------------------------------------------------------------------ familles */
async function upsertParent(data, relation, creds) {
  if (!data || !(data.firstName || data.lastName)) return null;
  const fields = pick(data, PARENT_FIELDS);
  fields.email = (fields.email || '').toLowerCase();
  if (data.id) { const ex = await one('users', data.id); if (ex && ex.role === 'parent') { await F.updateDoc(ref('users', ex.id), { ...fields, updatedAt: now() }); userCache.delete(ex.id); return ex.id; } }
  const phone = (fields.phone || '').replace(/\s/g, '');
  let existing = null;
  if (fields.email) existing = (await many(Q('users', W('email', '==', fields.email)))).find((u) => u.role === 'parent');
  if (!existing && phone) existing = (await many(Q('users', W('phoneKey', '==', phone)))).find((u) => u.role === 'parent');
  if (existing) { await F.updateDoc(ref('users', existing.id), { ...fields, phoneKey: phone, updatedAt: now() }); userCache.delete(existing.id); return existing.id; }
  // Identifiant de connexion : le téléphone (prioritaire), sinon l'e-mail ; l'e-mail reste utilisable via « logins ».
  const authEmail = phone ? loginEmail(phone) : fields.email;
  if (!authEmail) fail(`Indiquez au moins un e-mail ou un téléphone pour ${fullName(fields) || 'le parent'}.`);
  const pw = data._password || tempPassword();
  const uid = await createAccount(authEmail, pw);
  if (phone && fields.email) await F.setDoc(ref('logins', await sha(fields.email)), { authEmail, uid });
  await F.setDoc(ref('users', uid), {
    role: 'parent', relation, ...fields, phoneKey: phone, authEmail, mustChangePassword: !data._password,
    childIds: [], classIds: [], familyUids: [uid], createdAt: now(),
  });
  if (creds) creds.push({ name: fullName(fields), relation, login: fields.email || phone, password: pw });
  return uid;
}
/** Met à jour, pour chaque parent, ses enfants, leurs classes et les autres parents de la famille. */
async function syncFamily(parentIds) {
  const ops = [];
  for (const pid of [...new Set(parentIds.filter(Boolean))]) {
    const kids = await many(Q('students', W('parentIds', 'array-contains', pid)));
    ops.push((b) => b.update(ref('users', pid), {
      childIds: kids.map((k) => k.id),
      classIds: [...new Set(kids.map((k) => k.classId).filter(Boolean))],
      familyUids: [...new Set([pid, ...kids.flatMap((k) => k.parentIds || [])])],
    }));
    userCache.delete(pid);
  }
  await commitOps(ops);
}

/* ================================================================== routes */
const R = [];
const route = (method, pattern, fn) => R.push([method, new RegExp('^' + pattern.replace(/:\w+/g, '([\\w-]+)') + '$'), fn]);

/* ---- session */
route('POST', '/auth/login', async (_, b) => {
  const cred = await F.signInWithEmailAndPassword(auth, await resolveLogin(b.identifier), b.password || '');
  const prof = await loadMe();
  if (!prof || prof.disabled) { await F.signOut(auth); fail(prof ? 'Ce compte est désactivé.' : "Ce compte n'a pas de profil dans l'école."); }
  F.updateDoc(ref('users', cred.user.uid), { lastLoginAt: now() }).catch(() => {});
  return { token: 'firebase', user: publicUser(prof) };
});
export async function logout() { me = null; invalidate(); if (auth) await F.signOut(auth); }

route('GET', '/me', async () => {
  await loadMe();
  if (!me) fail('Session expirée');
  const out = { user: publicUser(me), school: SCHOOL };
  if (role() === 'parent') out.children = await Promise.all((await visibleStudents()).map((s) => studentView(s, true)));
  if (role() === 'teacher') out.classes = (await classes()).filter((c) => (c.teacherIds || []).includes(me.id));
  out.unread = (await F.getCountFromServer(F.query(F.collection(fs, 'users', me.id, 'notifications'), W('read', '==', false)))).data().count;
  return out;
});
route('PUT', '/me', async (_, b) => {
  const patch = pick(b, [...PARENT_FIELDS, 'bio']);
  if (patch.email) patch.email = patch.email.toLowerCase();
  if (patch.phone !== undefined) patch.phoneKey = patch.phone.replace(/\s/g, '');
  if (b.avatar !== undefined) patch.avatar = b.avatar ? await shrinkImage(b.avatar, 384) : null;
  if (role() !== 'parent') delete patch.phoneKey;
  await F.updateDoc(ref('users', me.id), { ...patch, updatedAt: now() });
  return { user: publicUser(await loadMe()) };
});
route('PUT', '/me/password', async (_, b) => {
  if (!b.next || b.next.length < 6) fail('Le nouveau mot de passe doit contenir au moins 6 caractères.');
  const u = auth.currentUser;
  try { await F.reauthenticateWithCredential(u, F.EmailAuthProvider.credential(u.email, b.current || '')); } catch (_) { fail('Mot de passe actuel incorrect.'); }
  await F.updatePassword(u, b.next);
  await F.updateDoc(ref('users', me.id), { mustChangePassword: false });
  return { ok: true };
});

/* ---- première installation : compte direction */
export async function setupStatus() { init(); const s = await one('meta', 'setup').catch(() => null); return { done: !!s }; }
export async function createFirstAdmin({ firstName, lastName, email, password }) {
  try {
    const cred = await F.createUserWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
    const b = F.writeBatch(fs);
    b.set(ref('users', cred.user.uid), { role: 'admin', firstName, lastName: lastName || '', email: email.trim().toLowerCase(), authEmail: email.trim().toLowerCase(), profession: 'Direction', createdAt: now(), lastLoginAt: now() });
    b.set(ref('meta', 'setup'), { adminUid: cred.user.uid, createdAt: now() });
    await b.commit();
    await loadMe();
    return { token: 'firebase', user: publicUser(me) };
  } catch (e) { throw friendly(e); }
}

/* ---- statistiques */
route('GET', '/stats', async () => {
  requireAdmin();
  const d = todayStr();
  const from = new Date(Date.now() - 13 * 864e5).toISOString().slice(0, 10);
  const [students, cls, users, regs, att, hwCount] = await Promise.all([
    many(col('students')), classes(), many(col('users')), many(Q('registrations', W('status', '==', 'pending'))),
    many(Q('attendance', W('date', '>=', from))), F.getCountFromServer(Q('homework', W('dueDate', '>=', d))),
  ]);
  const allAbs = await many(Q('attendance', W('status', '==', 'absent')));
  const lvl = (s) => (cls.find((c) => c.id === s.classId) || {}).level;
  return {
    students: students.length, classes: cls.length,
    teachers: users.filter((u) => u.role === 'teacher' && !u.disabled).length,
    parents: users.filter((u) => u.role === 'parent' && !u.disabled).length,
    pendingRegistrations: regs.length,
    absentToday: att.filter((a) => a.date === d && a.status === 'absent').length,
    lateToday: att.filter((a) => a.date === d && a.status === 'late').length,
    unjustified: allAbs.filter((a) => !a.justified).length,
    pendingJustifications: allAbs.filter((a) => a.justification && !a.justified).length,
    homeworkWeek: hwCount.data().count,
    byLevel: SCHOOL.levels.map((l) => ({ level: l, count: students.filter((s) => lvl(s) === l).length })),
    last14: [...Array(14)].map((_, i) => {
      const day = new Date(Date.now() - (13 - i) * 864e5).toISOString().slice(0, 10);
      return { date: day, absent: att.filter((a) => a.date === day && a.status === 'absent').length, late: att.filter((a) => a.date === day && a.status === 'late').length };
    }),
  };
});

/* ---- inscriptions */
route('POST', '/registrations', async (_, b) => {
  const { student, father, mother } = b || {};
  if (!student || !student.firstName || !student.lastName || !student.birthDate) fail("Renseignez le nom, le prénom et la date de naissance de l'élève.");
  if (!(father && father.phone) && !(mother && mother.phone)) fail('Au moins un numéro de téléphone (père ou mère) est obligatoire.');
  const reff = 'VS-' + Date.now().toString(36).toUpperCase().slice(-6);
  await F.setDoc(ref('registrations', newId('registrations')), {
    status: 'pending', ref: reff, level: b.level || '', desiredClass: b.desiredClass || '', message: (b.message || '').slice(0, 1000),
    student: pick(student, STUDENT_FIELDS), father: pick(father, PARENT_FIELDS), mother: pick(mother, PARENT_FIELDS), createdAt: now(),
  });
  return { ok: true, ref: reff };
});
route('GET', '/registrations', async () => { requireAdmin(); return (await many(col('registrations'))).sort((a, b) => b.createdAt.localeCompare(a.createdAt)); });
route('POST', '/registrations/:id/approve', async ([id], b) => {
  requireAdmin();
  const reg = await one('registrations', id);
  if (!reg || reg.status !== 'pending') fail('Demande introuvable ou déjà traitée.');
  if (!(await classes()).find((c) => c.id === b.classId)) fail('Choisissez une classe.');
  const credentials = [];
  const fatherId = await upsertParent(reg.father, 'father', credentials);
  const motherId = await upsertParent(reg.mother, 'mother', credentials);
  const sid = newId('students');
  const st = { ...reg.student, classId: b.classId, fatherId, motherId, parentIds: [fatherId, motherId].filter(Boolean), status: 'active', registrationId: reg.id, createdAt: now() };
  await commitOps([
    (bb) => bb.set(ref('students', sid), st),
    (bb) => bb.update(ref('registrations', reg.id), { status: 'approved', studentId: sid, processedBy: me.id, processedAt: now() }),
    ...notifyOps([fatherId, motherId], { type: 'welcome', title: 'Bienvenue à Valley School 🎓', body: `L’inscription de ${fullName(st)} est validée (${await className(b.classId)}).`, link: `#/child/${sid}` }),
  ]);
  await syncFamily([fatherId, motherId]);
  return { student: await studentView({ id: sid, ...st }), credentials };
});
route('POST', '/registrations/:id/reject', async ([id], b) => {
  requireAdmin();
  await F.updateDoc(ref('registrations', id), { status: 'rejected', note: (b.note || '').slice(0, 500), processedBy: me.id, processedAt: now() });
  return { ok: true };
});

/* ---- classes */
route('GET', '/classes', async () => {
  const ids = await myClassIds();
  const cls = (await classes()).filter((c) => ids.includes(c.id));
  const st = isStaff() ? await visibleStudents() : [];
  const out = await Promise.all(cls.map(async (c) => ({
    ...c,
    studentCount: st.filter((s) => s.classId === c.id).length,
    teachers: (await Promise.all((c.teacherIds || []).map(user))).filter(Boolean).map((t) => ({ id: t.id, name: fullName(t), subjects: t.subjects })),
  })));
  return out.sort((a, b) => (a.order || 0) - (b.order || 0) || a.name.localeCompare(b.name));
});
route('POST', '/classes', async (_, b) => {
  requireAdmin();
  const d = pick(b, ['name', 'level', 'room', 'teacherIds', 'order']);
  if (!d.name || !d.level) fail('Nom et cycle obligatoires.');
  const id = newId('classes');
  await F.setDoc(ref('classes', id), { teacherIds: [], order: Date.now() % 100000, ...d, createdAt: now() });
  invalidate();
  return { id, ...d };
});
route('PUT', '/classes/:id', async ([id], b) => { requireAdmin(); await F.updateDoc(ref('classes', id), pick(b, ['name', 'level', 'room', 'teacherIds', 'order'])); invalidate(); return { ok: true }; });
route('DELETE', '/classes/:id', async ([id]) => {
  requireAdmin();
  if ((await many(Q('students', W('classId', '==', id)))).length) fail('Cette classe contient des élèves : déplacez-les d’abord.');
  await F.deleteDoc(ref('classes', id)); invalidate(); return { ok: true };
});

/* ---- élèves */
route('GET', '/students', async (_, __, q) => {
  let list = await visibleStudents();
  if (q.classId) list = list.filter((s) => s.classId === q.classId);
  const term = (q.q || '').toLowerCase();
  if (term) list = list.filter((s) => `${fullName(s)} ${s.massar || ''}`.toLowerCase().includes(term));
  const withParents = role() !== 'teacher' || !!q.parents;
  return (await Promise.all(list.map((s) => studentView(s, withParents)))).sort((a, b) => (a.lastName || '').localeCompare(b.lastName || ''));
});
route('GET', '/students/:id', async ([id]) => {
  const s = await one('students', id).catch(() => null);
  if (!s) fail('Élève introuvable.');
  const c = (await classes()).find((x) => x.id === s.classId) || {};
  const attQ = role() === 'parent' ? Q('attendance', W('studentId', '==', id), W('parentIds', 'array-contains', me.id)) : Q('attendance', W('studentId', '==', id));
  const [att, hw, teachers] = await Promise.all([many(attQ), many(Q('homework', W('classId', '==', s.classId || '-'))), Promise.all((c.teacherIds || []).map(user))]);
  const d = todayStr();
  return {
    ...(await studentView(s, true)),
    teachers: teachers.filter(Boolean).map((t) => ({ id: t.id, name: fullName(t), subjects: t.subjects, email: t.email })),
    stats: {
      absences: att.filter((a) => a.status === 'absent').length, late: att.filter((a) => a.status === 'late').length,
      unjustified: att.filter((a) => a.status === 'absent' && !a.justified).length,
      homeworkPending: hw.filter((h) => h.dueDate >= d && !(h.done || []).includes(s.id)).length, homeworkTotal: hw.length,
    },
  };
});
route('POST', '/students', async (_, b) => {
  requireAdmin();
  const st = pick(b.student || b, STUDENT_FIELDS);
  if (!st.firstName || !st.lastName) fail('Nom et prénom obligatoires.');
  const credentials = [];
  const fatherId = await upsertParent(b.father, 'father', credentials);
  const motherId = await upsertParent(b.mother, 'mother', credentials);
  const id = newId('students');
  const rec = { ...st, photo: b.photo ? await shrinkImage(b.photo, 384) : null, fatherId, motherId, parentIds: [fatherId, motherId].filter(Boolean), status: 'active', createdAt: now() };
  await F.setDoc(ref('students', id), rec);
  await syncFamily(rec.parentIds);
  return { student: await studentView({ id, ...rec }, true), credentials };
});
route('PUT', '/students/:id', async ([id], b) => {
  requireAdmin();
  const s = await one('students', id); if (!s) fail('Élève introuvable.');
  const credentials = [];
  const patch = pick(b.student || b, STUDENT_FIELDS);
  if (b.father) patch.fatherId = await upsertParent({ ...b.father, id: b.father.id || s.fatherId }, 'father', credentials);
  if (b.mother) patch.motherId = await upsertParent({ ...b.mother, id: b.mother.id || s.motherId }, 'mother', credentials);
  if (b.photo !== undefined) patch.photo = b.photo ? await shrinkImage(b.photo, 384) : null;
  const fatherId = patch.fatherId !== undefined ? patch.fatherId : s.fatherId;
  const motherId = patch.motherId !== undefined ? patch.motherId : s.motherId;
  patch.parentIds = [fatherId, motherId].filter(Boolean);
  await F.updateDoc(ref('students', id), { ...patch, updatedAt: now() });
  await syncFamily([...(s.parentIds || []), ...patch.parentIds]);
  return { student: await studentView({ ...s, ...patch }, true), credentials };
});
route('DELETE', '/students/:id', async ([id]) => {
  requireAdmin();
  const s = await one('students', id);
  const att = await many(Q('attendance', W('studentId', '==', id)));
  await commitOps([(b) => b.delete(ref('students', id)), ...att.map((a) => (b) => b.delete(ref('attendance', a.id)))]);
  if (s) await syncFamily(s.parentIds || []);
  return { ok: true };
});

/* ---- utilisateurs (direction) */
route('GET', '/users', async (_, __, q) => {
  requireAdmin();
  const [list, st, cls] = await Promise.all([many(q.role ? Q('users', W('role', '==', q.role)) : col('users')), many(col('students')), classes()]);
  return list.filter((u) => !u.disabled).map((u) => {
    const p = publicUser(u);
    if (u.role === 'parent') p.children = st.filter((s) => (s.parentIds || []).includes(u.id)).map((s) => ({ id: s.id, name: fullName(s), className: (cls.find((c) => c.id === s.classId) || {}).name }));
    if (u.role === 'teacher') p.classes = cls.filter((c) => (c.teacherIds || []).includes(u.id)).map((c) => ({ id: c.id, name: c.name }));
    return p;
  }).sort((a, b) => a.name.localeCompare(b.name));
});
route('POST', '/users', async (_, b) => {
  requireAdmin();
  if (!['teacher', 'admin'].includes(b.role)) fail('Rôle invalide.');
  if (!b.firstName || !(b.email || b.phone)) fail('Nom et e-mail (ou téléphone) obligatoires.');
  const email = (b.email || '').toLowerCase().trim();
  const authEmail = email || loginEmail(b.phone);
  const pw = b.password || tempPassword();
  const uid = await createAccount(authEmail, pw);
  const rec = { role: b.role, ...pick(b, PARENT_FIELDS), email, authEmail, subjects: b.subjects || [], mustChangePassword: !b.password, createdAt: now() };
  const ops = [(bb) => bb.set(ref('users', uid), rec)];
  (b.classIds || []).forEach((cid) => ops.push((bb) => bb.update(ref('classes', cid), { teacherIds: F.arrayUnion(uid) })));
  await commitOps(ops); invalidate();
  return { user: publicUser({ id: uid, ...rec }), credentials: [{ name: fullName(rec), login: email || b.phone, password: pw }] };
});
route('PUT', '/users/:id', async ([id], b) => {
  requireAdmin();
  const patch = pick(b, [...PARENT_FIELDS, 'subjects']);
  if (patch.email) patch.email = patch.email.toLowerCase();
  if (patch.phone !== undefined) patch.phoneKey = patch.phone.replace(/\s/g, '');
  const ops = [(bb) => bb.update(ref('users', id), { ...patch, updatedAt: now() })];
  if (Array.isArray(b.classIds)) (await classes()).forEach((c) => {
    const has = (c.teacherIds || []).includes(id); const want = b.classIds.includes(c.id);
    if (has !== want) ops.push((bb) => bb.update(ref('classes', c.id), { teacherIds: want ? F.arrayUnion(id) : F.arrayRemove(id) }));
  });
  await commitOps(ops); invalidate();
  return { user: publicUser(await one('users', id)) };
});
route('POST', '/users/:id/reset-password', async ([id]) => {
  requireAdmin();
  const u = await one('users', id);
  if (!u) fail('Utilisateur introuvable.');
  if (!u.authEmail || isSynthetic(u.authEmail)) fail("Ce compte se connecte par téléphone : la réinitialisation se fait par e-mail. Demandez au parent de vous contacter, ou ajoutez un e-mail et recréez son accès.");
  await F.sendPasswordResetEmail(auth, u.authEmail);
  return { sent: true, email: u.authEmail };
});
route('DELETE', '/users/:id', async ([id]) => {
  requireAdmin();
  if (id === me.id) fail('Vous ne pouvez pas désactiver votre propre compte.');
  const ops = [(b) => b.update(ref('users', id), { disabled: true })];
  (await classes()).filter((c) => (c.teacherIds || []).includes(id)).forEach((c) => ops.push((b) => b.update(ref('classes', c.id), { teacherIds: F.arrayRemove(id) })));
  await commitOps(ops); invalidate();
  return { ok: true };
});

/* ---- activités */
async function activityView(a) {
  const comments = a.commentCount ? (await many(F.collection(fs, 'activities', a.id, 'comments'))).sort((x, y) => x.at.localeCompare(y.at)) : [];
  return {
    ...a,
    images: await hydrateImages(a.images),
    author: { id: a.authorId, name: a.authorName, role: a.authorRole, avatar: a.authorAvatar || null },
    audienceName: a.audience === 'all' ? 'Toute l’école' : await className(a.audience),
    likeCount: (a.likes || []).length, liked: (a.likes || []).includes(me.id),
    comments: comments.map((c) => ({ ...c, avatar: null })),
  };
}
route('GET', '/activities', async (_, __, q) => {
  let list;
  if (isStaff()) {
    list = await many(col('activities'));
    if (!isAdmin()) { const ids = await myClassIds(); list = list.filter((a) => a.audience === 'all' || ids.includes(a.audience)); }
  } else {
    list = await many(Q('activities', W('audience', 'in', ['all', ...(me.classIds || [])].slice(0, 30))));
  }
  if (q.type) list = list.filter((a) => a.type === q.type);
  list.sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || b.createdAt.localeCompare(a.createdAt));
  return Promise.all(list.slice(0, 40).map(activityView));
});
route('POST', '/activities', async (_, b) => {
  requireStaff();
  if (!b.title) fail('Titre obligatoire.');
  const audience = b.audience || 'all';
  if (!isAdmin() && audience === 'all') fail('Un enseignant publie pour ses classes uniquement.');
  const images = [];
  for (const im of (b.images || []).slice(0, 6)) images.push(await saveFile(im, 'photo.jpg'));
  const id = newId('activities');
  const type = ['activity', 'announcement', 'event'].includes(b.type) ? b.type : 'activity';
  const rec = {
    authorId: me.id, authorName: fullName(me), authorRole: me.role, authorAvatar: me.avatar || null,
    type, title: b.title.slice(0, 160), body: (b.body || '').slice(0, 5000), audience, eventDate: b.eventDate || null,
    images, likes: [], commentCount: 0, pinned: !!b.pinned && isAdmin(), createdAt: now(),
  };
  const targets = audience === 'all' ? (await many(Q('users', W('role', '==', 'parent')))).map((u) => u.id) : await parentsOfClass(audience);
  const icon = { activity: '📸', announcement: '📢', event: '📅' }[type];
  await commitOps([(bb) => bb.set(ref('activities', id), rec), ...notifyOps(targets, { type: 'activity', title: `${icon} ${rec.title}`, body: rec.body.slice(0, 120), link: `#/feed/${id}` })]);
  return activityView({ id, ...rec });
});
route('POST', '/activities/:id/like', async ([id]) => {
  const a = await one('activities', id); if (!a) fail('Publication introuvable.');
  const liked = (a.likes || []).includes(me.id);
  await F.updateDoc(ref('activities', id), { likes: liked ? F.arrayRemove(me.id) : F.arrayUnion(me.id) });
  return activityView(await one('activities', id));
});
route('POST', '/activities/:id/comments', async ([id], b) => {
  const text = String(b.text || '').trim().slice(0, 1000); if (!text) fail('Commentaire vide.');
  const a = await one('activities', id); if (!a) fail('Publication introuvable.');
  const ops = [
    (bb) => bb.set(F.doc(F.collection(fs, 'activities', id, 'comments')), { userId: me.id, name: fullName(me), role: me.role, text, at: now() }),
    (bb) => bb.update(ref('activities', id), { commentCount: (a.commentCount || 0) + 1 }),
  ];
  if (a.authorId !== me.id) ops.push(...notifyOps([a.authorId], { type: 'comment', title: `💬 ${fullName(me)} a commenté`, body: text.slice(0, 100), link: `#/feed/${id}` }));
  await commitOps(ops);
  return activityView(await one('activities', id));
});
route('DELETE', '/activities/:id', async ([id]) => { await F.deleteDoc(ref('activities', id)); return { ok: true }; });

/* ---- devoirs */
async function homeworkView(h, studentId) {
  const out = { ...h, className: await className(h.classId), teacher: h.teacherName || '' };
  if (studentId) out.isDone = (h.done || []).includes(studentId);
  if (isStaff()) out.doneCount = (h.done || []).length;
  return out;
}
route('GET', '/homework', async (_, __, q) => {
  let list; let sid = null;
  if (q.studentId) {
    const s = await one('students', q.studentId).catch(() => null);
    if (!s) fail('Élève introuvable.');
    sid = s.id;
    list = await many(Q('homework', W('classId', '==', s.classId || '-')));
  } else {
    requireStaff();
    list = isAdmin() ? await many(col('homework')) : await manyIn('homework', 'classId', await myClassIds());
    if (q.classId) list = list.filter((h) => h.classId === q.classId);
  }
  list.sort((a, b) => b.dueDate.localeCompare(a.dueDate));
  return Promise.all(list.map((h) => homeworkView(h, sid)));
});
async function saveAttachments(list) {
  const out = [];
  for (const f of (list || []).slice(0, 6)) {
    const url = await saveFile(f.data || f.url, f.name);
    if (url) out.push({ name: (f.name || 'fichier').slice(0, 120), url });
  }
  return out;
}
route('POST', '/homework', async (_, b) => {
  requireStaff();
  if (!b.classId || !b.title || !b.dueDate) fail('Classe, titre et date de remise obligatoires.');
  if (!(await myClassIds()).includes(b.classId)) fail('Accès refusé à cette classe.');
  const id = newId('homework');
  const rec = {
    classId: b.classId, subject: (b.subject || '').slice(0, 60), title: b.title.slice(0, 160), description: (b.description || '').slice(0, 5000),
    dueDate: b.dueDate, teacherId: me.id, teacherName: fullName(me), attachments: await saveAttachments(b.attachments), done: [], createdAt: now(),
  };
  await commitOps([(bb) => bb.set(ref('homework', id), rec), ...notifyOps(await parentsOfClass(b.classId), { type: 'homework', title: `📚 Nouveau devoir — ${rec.subject || rec.title}`, body: `${rec.title} · pour le ${rec.dueDate.split('-').reverse().join('/')}`, link: '#/homework' })]);
  return homeworkView({ id, ...rec });
});
route('PUT', '/homework/:id', async ([id], b) => {
  requireStaff();
  const patch = pick(b, ['subject', 'title', 'description', 'dueDate']);
  if (b.attachments) patch.attachments = await saveAttachments(b.attachments);
  await F.updateDoc(ref('homework', id), { ...patch, updatedAt: now() });
  return homeworkView(await one('homework', id));
});
route('DELETE', '/homework/:id', async ([id]) => { requireStaff(); await F.deleteDoc(ref('homework', id)); return { ok: true }; });
route('POST', '/homework/:id/done', async ([id], b) => {
  await F.updateDoc(ref('homework', id), { done: b.done ? F.arrayUnion(b.studentId) : F.arrayRemove(b.studentId) });
  return homeworkView(await one('homework', id), b.studentId);
});

/* ---- appel & absences */
route('GET', '/attendance', async (_, __, q) => {
  requireStaff();
  const date = q.date || todayStr();
  if (!(await myClassIds()).includes(q.classId)) fail('Accès refusé à cette classe.');
  const [recs, students, marker] = await Promise.all([
    many(Q('attendance', W('classId', '==', q.classId), W('date', '==', date))),
    many(Q('students', W('classId', '==', q.classId))),
    one('attendanceDays', `${q.classId}_${date}`),
  ]);
  students.sort((a, b) => (a.lastName || '').localeCompare(b.lastName || ''));
  return {
    date, classId: q.classId, className: await className(q.classId), taken: !!marker || recs.length > 0,
    students: students.map((s) => { const r = recs.find((x) => x.studentId === s.id); return { id: s.id, name: fullName(s), photo: s.photo, gender: s.gender, status: r ? r.status : 'present', note: r ? r.note : '', period: r ? r.period : '' }; }),
  };
});
route('POST', '/attendance', async (_, b) => {
  requireStaff();
  const date = b.date || todayStr();
  if (!(await myClassIds()).includes(b.classId)) fail('Accès refusé à cette classe.');
  const [prev, students] = await Promise.all([many(Q('attendance', W('classId', '==', b.classId), W('date', '==', date))), many(Q('students', W('classId', '==', b.classId)))]);
  const cname = await className(b.classId);
  const ops = [];
  const reused = new Set();
  let absent = 0; let late = 0;
  for (const r of b.records || []) {
    const s = students.find((x) => x.id === r.studentId);
    if (!s || (r.status !== 'absent' && r.status !== 'late')) continue;
    const old = prev.find((p) => p.studentId === s.id && p.status === r.status);
    if (old) reused.add(old.id);
    const rec = {
      studentId: s.id, studentName: fullName(s), classId: b.classId, className: cname, parentIds: s.parentIds || [], date, status: r.status,
      period: r.period || '', note: (r.note || '').slice(0, 300), recordedBy: me.id, recordedByName: fullName(me), createdAt: old ? old.createdAt : now(),
      justified: old ? !!old.justified : false, justification: old ? old.justification || null : null, justificationFile: old ? old.justificationFile || null : null,
    };
    ops.push((bb) => bb.set(ref('attendance', old ? old.id : newId('attendance')), rec));
    if (!old) {
      ops.push(...notifyOps(s.parentIds || [], {
        type: 'absence', title: r.status === 'absent' ? '⚠️ Absence signalée' : '⏰ Retard signalé',
        body: `${fullName(s)} était ${r.status === 'absent' ? 'absent(e)' : 'en retard'} le ${date.split('-').reverse().join('/')}${r.period ? ' (' + r.period + ')' : ''}.`, link: '#/absences',
      }));
    }
    r.status === 'absent' ? absent++ : late++;
  }
  prev.filter((p) => !reused.has(p.id)).forEach((p) => ops.unshift((bb) => bb.delete(ref('attendance', p.id))));
  ops.push((bb) => bb.set(ref('attendanceDays', `${b.classId}_${date}`), { classId: b.classId, date, by: me.id, at: now() }));
  await commitOps(ops);
  return { ok: true, absent, late };
});
route('GET', '/absences', async (_, __, q) => {
  let list;
  if (role() === 'parent') {
    list = await many(q.studentId ? Q('attendance', W('studentId', '==', q.studentId), W('parentIds', 'array-contains', me.id)) : Q('attendance', W('parentIds', 'array-contains', me.id)));
  } else if (isAdmin()) {
    list = q.studentId ? await many(Q('attendance', W('studentId', '==', q.studentId))) : await many(col('attendance'));
  } else {
    list = q.studentId ? await many(Q('attendance', W('studentId', '==', q.studentId))) : await manyIn('attendance', 'classId', await myClassIds());
  }
  if (q.status) list = list.filter((a) => a.status === q.status);
  if (q.pending) list = list.filter((a) => a.justification && !a.justified);
  return list.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 500);
});
route('POST', '/absences/:id/justify', async ([id], b) => {
  const text = String(b.text || '').trim().slice(0, 1000);
  if (!text) fail('Indiquez le motif.');
  const patch = { justification: text, justifiedAt: now(), justifiedBy: me.id };
  if (b.file) patch.justificationFile = await saveFile(b.file, 'justificatif');
  const ops = [(bb) => bb.update(ref('attendance', id), isAdmin() ? { ...patch, justified: true } : patch)];
  if (role() === 'parent') {
    const a = await one('attendance', id).catch(() => null);
    const admins = (await many(Q('users', W('role', '==', 'admin')))).map((u) => u.id);
    ops.push(...notifyOps(admins, { type: 'justification', title: '📝 Justificatif reçu', body: `${a ? a.studentName : ''} — ${text.slice(0, 80)}`, link: '#/absences' }));
  }
  await commitOps(ops);
  return { ok: true };
});
route('POST', '/absences/:id/validate', async ([id], b) => {
  requireAdmin();
  const ok = b.justified !== false;
  const a = await one('attendance', id);
  await commitOps([
    (bb) => bb.update(ref('attendance', id), ok ? { justified: true } : { justified: false, justification: null, justificationFile: null }),
    ...notifyOps(a ? a.parentIds || [] : [], { type: 'absence', title: ok ? '✅ Absence justifiée' : '❌ Justificatif refusé', body: `${a ? a.studentName : ''} — ${a ? a.date.split('-').reverse().join('/') : ''}`, link: '#/absences' }),
  ]);
  return { ok: true };
});

/* ---- notifications */
route('GET', '/notifications', async () => (await many(F.query(F.collection(fs, 'users', me.id, 'notifications'), F.orderBy('createdAt', 'desc'), F.limit(60)))));
route('POST', '/notifications/read-all', async () => {
  const list = await many(F.query(F.collection(fs, 'users', me.id, 'notifications'), W('read', '==', false)));
  await commitOps(list.map((n) => (b) => b.update(F.doc(fs, 'users', me.id, 'notifications', n.id), { read: true })));
  return { ok: true };
});

/* ================================================================== dispatcher */
export async function request(path, { method = 'GET', body } = {}) {
  init();
  if (!configured) fail('Firebase n’est pas encore configuré (public/firebase-config.js).');
  const [p, qs] = path.split('?');
  const query = Object.fromEntries(new URLSearchParams(qs || ''));
  for (const [m, re, fn] of R) {
    const match = m === method && p.match(re);
    if (!match) continue;
    try {
      const isPublic = p === '/auth/login' || (p === '/registrations' && method === 'POST');
      if (!isPublic) {
        await authReady;
        if (!auth.currentUser) { const e = new Error('Session expirée'); e.status = 401; throw e; }
        if (!me || me.id !== auth.currentUser.uid) await loadMe();
        if (!me) { const e = new Error("Ce compte n'a pas de profil dans l'école."); e.status = 401; throw e; }
      }
      return await fn(match.slice(1), body || {}, query);
    } catch (e) {
      if (e.status === 401) throw e;
      console.warn('[VS]', method, path, e);
      throw friendly(e);
    }
  }
  fail('Route inconnue : ' + path);
}

/* ================================================================== données de démonstration */
export async function loadDemoData(progress = () => {}) {
  requireAdmin();
  const day = (o) => { const d = new Date(Date.now() + o * 864e5); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
  const ago = (h) => new Date(Date.now() - h * 3600e3).toISOString();
  progress('Enseignants…');
  const T = {};
  for (const [k, fn, ln, email, subj] of [['benali', 'Karim', 'Benali', 'k.benali@gslavallee.com', ['Mathématiques', 'Sciences']], ['idrissi', 'Salma', 'Idrissi', 's.idrissi@gslavallee.com', ['Français']], ['tazi', 'Youssef', 'Tazi', 'y.tazi@gslavallee.com', ['Arabe', 'Éducation islamique']], ['amrani', 'Nadia', 'Amrani', 'n.amrani@gslavallee.com', ['Éveil', 'Anglais']]]) {
    const ex = (await many(Q('users', W('email', '==', email))))[0];
    T[k] = ex ? ex.id : (await request('/users', { method: 'POST', body: { role: 'teacher', firstName: fn, lastName: ln, email, phone: '', subjects: subj, password: 'prof123' } })).user.id;
  }
  progress('Classes…');
  const C = {};
  for (const [k, name, level, room, order, tids] of [['gs', 'GS — Grande Section', 'Maternelle', 'M2', 1, [T.amrani]], ['ap3', '3AP-A', 'Primaire', 'P5', 2, [T.idrissi, T.tazi, T.benali]], ['ap6', '6AP-A', 'Primaire', 'P9', 3, [T.benali, T.idrissi]], ['ac1', '1AC-A', 'Collège', 'C3', 4, [T.benali, T.tazi]], ['tc', 'Tronc Commun Sciences', 'Lycée', 'L1', 5, [T.benali]]]) {
    const id = newId('classes'); C[k] = id;
    await F.setDoc(ref('classes', id), { name, level, room, order, teacherIds: tids, createdAt: now() });
  }
  invalidate();
  progress('Familles & élèves…');
  const fam = (fn, ln, email, phone, prof, emp, rel) => ({ firstName: fn, lastName: ln, email, phone, profession: prof, employer: emp, city: 'Casablanca', _password: 'parent123', relation: rel });
  const S = {};
  const families = [
    ['adam', { firstName: 'Adam', lastName: 'Alami', gender: 'M', birthDate: '2018-04-12', birthPlace: 'Casablanca', massar: 'J130045871', classId: C.ap3, allergies: 'Arachides', emergencyName: 'Fatima Alami (grand-mère)', emergencyPhone: '0611000009', canteen: true, transport: true },
      fam('Hicham', 'Alami', 'pere@demo.ma', '0611000001', 'Ingénieur informatique', 'OCP Group', 'father'), fam('Imane', 'Alami', 'mere@demo.ma', '0611000002', 'Médecin pédiatre', 'Clinique Al Hayat', 'mother')],
    ['lina', { firstName: 'Lina', lastName: 'Alami', gender: 'F', birthDate: '2021-09-03', classId: C.gs, canteen: true },
      fam('Hicham', 'Alami', 'pere@demo.ma', '0611000001', 'Ingénieur informatique', 'OCP Group', 'father'), fam('Imane', 'Alami', 'mere@demo.ma', '0611000002', 'Médecin pédiatre', 'Clinique Al Hayat', 'mother')],
    ['rayan', { firstName: 'Rayan', lastName: 'Bennani', gender: 'M', birthDate: '2018-01-20', classId: C.ap3 },
      fam('Omar', 'Bennani', 'o.bennani@demo.ma', '0611000003', 'Commerçant', 'Indépendant', 'father'), fam('Sara', 'Bennani', 's.bennani@demo.ma', '0611000004', 'Enseignante', 'Lycée Ibn Toumert', 'mother')],
    ['yasmine', { firstName: 'Yasmine', lastName: 'Bennani', gender: 'F', birthDate: '2013-06-30', classId: C.ac1 },
      fam('Omar', 'Bennani', 'o.bennani@demo.ma', '0611000003', 'Commerçant', 'Indépendant', 'father'), fam('Sara', 'Bennani', 's.bennani@demo.ma', '0611000004', 'Enseignante', 'Lycée Ibn Toumert', 'mother')],
    ['ilyas', { firstName: 'Ilyas', lastName: 'Chraibi', gender: 'M', birthDate: '2015-11-02', classId: C.ap6 },
      fam('Mehdi', 'Chraibi', 'm.chraibi@demo.ma', '0611000005', 'Architecte', 'Atelier Chraibi', 'father'), fam('Leila', 'Chraibi', 'l.chraibi@demo.ma', '0611000006', 'Pharmacienne', 'Pharmacie Al Amal', 'mother')],
    ['aya', { firstName: 'Aya', lastName: 'Berrada', gender: 'F', birthDate: '2010-03-15', classId: C.tc },
      fam('Rachid', 'Berrada', 'pere.berrada@demo.ma', '0622000001', 'Comptable', 'Cabinet Berrada', 'father'), fam('Khadija', 'Berrada', 'mere.berrada@demo.ma', '0633000001', 'Banquière', 'Attijariwafa', 'mother')],
    ['hamza', { firstName: 'Hamza', lastName: 'El Fassi', gender: 'M', birthDate: '2018-08-21', classId: C.ap3 },
      fam('Amine', 'El Fassi', 'pere.elfassi@demo.ma', '0622000002', 'Médecin', 'CHU Ibn Rochd', 'father'), fam('Meryem', 'El Fassi', 'mere.elfassi@demo.ma', '0633000002', 'Professeure', 'Université Hassan II', 'mother')],
    ['malak', { firstName: 'Malak', lastName: 'Ouazzani', gender: 'F', birthDate: '2021-02-11', classId: C.gs },
      fam('Khalid', 'Ouazzani', 'pere.ouazzani@demo.ma', '0622000003', 'Entrepreneur', 'Ouazzani SARL', 'father'), fam('Asmae', 'Ouazzani', 'mere.ouazzani@demo.ma', '0633000003', 'Ingénieure', 'Renault Maroc', 'mother')],
  ];
  for (const [k, st, f, m] of families) {
    const r = await request('/students', { method: 'POST', body: { student: st, father: f, mother: m } });
    S[k] = r.student;
    progress(`Élève ${st.firstName} ${st.lastName}…`);
  }
  const users = await many(Q('users', W('role', '==', 'parent')));
  const P = (email) => (users.find((u) => u.email === email) || {}).id;
  progress('Activités, devoirs, absences…');
  const adminName = fullName(me);
  const ops = [];
  const act = (o) => ops.push((b) => b.set(ref('activities', newId('activities')), { likes: [], commentCount: 0, images: [], pinned: false, eventDate: null, authorAvatar: null, ...o }));
  act({ authorId: me.id, authorName: adminName, authorRole: 'admin', type: 'announcement', pinned: true, audience: 'all', title: 'Vacances d’hiver : reprise des cours le lundi 4 janvier', body: 'Chers parents, l’école sera fermée du 26 décembre au 3 janvier. Les cours reprendront normalement le lundi 4 janvier à 8h30. Toute l’équipe Valley School vous souhaite de très belles fêtes ! 🎄', createdAt: ago(5), likes: [P('pere@demo.ma')].filter(Boolean) });
  act({ authorId: T.amrani, authorName: 'Nadia Amrani', authorRole: 'teacher', type: 'activity', audience: C.gs, title: 'Atelier peinture & couleurs en Grande Section 🎨', body: 'Cette semaine nos petits artistes ont découvert le mélange des couleurs primaires. Bravo à tous pour leur créativité !', createdAt: ago(28) });
  act({ authorId: me.id, authorName: adminName, authorRole: 'admin', type: 'event', audience: 'all', eventDate: day(16), title: 'Journée portes ouvertes', body: 'Venez découvrir nos locaux, rencontrer l’équipe pédagogique et visiter nos salles de Maternelle, Primaire, Collège et Lycée.', images: ['img/building.jpg'], createdAt: ago(50) });
  act({ authorId: T.benali, authorName: 'Karim Benali', authorRole: 'teacher', type: 'activity', audience: C.ap3, title: 'Sortie pédagogique au Musée des Sciences 🔬', body: 'Les élèves de 3AP-A ont participé à des ateliers d’expériences : électricité, magnétisme et le cycle de l’eau.', createdAt: ago(76) });
  const hw = (o) => ops.push((b) => b.set(ref('homework', newId('homework')), { attachments: [], done: [], ...o }));
  hw({ classId: C.ap3, teacherId: T.benali, teacherName: 'Karim Benali', subject: 'Mathématiques', title: 'Tables de multiplication 6 à 9', description: 'Apprendre les tables de 6 à 9 et faire les exercices 3, 4 et 5 page 42 du fichier.', dueDate: day(1), createdAt: ago(20) });
  hw({ classId: C.ap3, teacherId: T.idrissi, teacherName: 'Salma Idrissi', subject: 'Français', title: 'Rédaction : mon animal préféré', description: 'Écrire 8 à 10 lignes pour décrire ton animal préféré.', dueDate: day(3), createdAt: ago(30), done: [S.adam.id] });
  hw({ classId: C.ap3, teacherId: T.tazi, teacherName: 'Youssef Tazi', subject: 'Arabe', title: 'حفظ القصيدة', description: 'حفظ الأبيات الأربعة الأولى من قصيدة "الشجرة" صفحة 57.', dueDate: day(4), createdAt: ago(32) });
  hw({ classId: C.gs, teacherId: T.amrani, teacherName: 'Nadia Amrani', subject: 'Éveil', title: 'Ramener une feuille d’arbre', description: 'Pour notre herbier de classe.', dueDate: day(2), createdAt: ago(10) });
  hw({ classId: C.ac1, teacherId: T.benali, teacherName: 'Karim Benali', subject: 'Mathématiques', title: 'Exercices nombres relatifs', description: 'Série n°4, exercices 1 à 6.', dueDate: day(2), createdAt: ago(12) });
  const ab = (s, o) => ops.push((b) => b.set(ref('attendance', newId('attendance')), { studentId: s.id, studentName: s.name, classId: s.classId, className: s.className, parentIds: s.parentIds || [], period: '', note: '', justified: false, justification: null, justificationFile: null, createdAt: now(), ...o }));
  ab(S.adam, { date: day(-3), status: 'absent', period: 'Matin', recordedBy: T.idrissi, recordedByName: 'Salma Idrissi' });
  ab(S.adam, { date: day(-9), status: 'late', period: '8h30', note: '15 min', recordedBy: T.benali, recordedByName: 'Karim Benali', justified: true });
  ab(S.lina, { date: day(-1), status: 'absent', period: 'Après-midi', recordedBy: T.amrani, recordedByName: 'Nadia Amrani', justification: 'Rendez-vous chez le dentiste.' });
  ab(S.rayan, { date: day(0), status: 'absent', period: 'Matin', recordedBy: T.idrissi, recordedByName: 'Salma Idrissi' });
  ab(S.ilyas, { date: day(-2), status: 'late', period: '14h30', recordedBy: T.benali, recordedByName: 'Karim Benali' });
  ops.push((b) => b.set(ref('registrations', newId('registrations')), {
    status: 'pending', ref: 'VS-DEMO01', level: 'Primaire', desiredClass: '3ème année (3AP)', message: 'Nous déménageons à Casablanca en janvier.', createdAt: ago(8),
    student: { firstName: 'Sami', lastName: 'Lazrak', gender: 'M', birthDate: '2018-07-14', birthPlace: 'Rabat', previousSchool: 'École Al Andalous, Rabat' },
    father: { firstName: 'Tarik', lastName: 'Lazrak', phone: '0644000001', email: 't.lazrak@demo.ma', profession: 'Pilote', employer: 'Royal Air Maroc' },
    mother: { firstName: 'Ghita', lastName: 'Lazrak', phone: '0644000002', email: 'g.lazrak@demo.ma', profession: 'Avocate', employer: 'Cabinet Lazrak' },
  }));
  ops.push(...notifyOps([P('pere@demo.ma'), P('mere@demo.ma')], { type: 'homework', title: '📚 Nouveau devoir — Mathématiques', body: 'Tables de multiplication 6 à 9', link: '#/homework' }));
  ops.push((b) => b.set(ref('meta', 'demo'), { loadedAt: now(), by: me.id }));
  await commitOps(ops);
  invalidate();
  progress('Terminé ✅');
}
export async function demoLoaded() { return !!(await one('meta', 'demo').catch(() => null)); }
