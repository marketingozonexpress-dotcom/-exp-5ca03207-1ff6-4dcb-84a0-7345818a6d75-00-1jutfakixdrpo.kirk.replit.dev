// Élèves, profils parents (père / mère), classes, enseignants, inscriptions
import { state, t, get, post, put, del, icon, esc, avatar, fmtDate, fmtShort, timeAgo, age, relLabel, modal, toast, toastErr, confirmBox, showCredentials, pickFiles, emptyState, field, formData, dueLabel, subjColor } from '../core.js';

const LEVELS = ['Maternelle', 'Primaire', 'Collège', 'Lycée'];
const SUBJECTS = ['Mathématiques', 'Français', 'Arabe', 'Anglais', 'Sciences', 'Éveil', 'Éducation islamique', 'Histoire-Géo', 'Physique-Chimie', 'SVT', 'Informatique', 'Sport', 'Arts plastiques', 'Musique'];
const isAdmin = () => state.user.role === 'admin';

/* ---------------- carte profil parent (« profil pro ») ---------------- */
function parentCard(p, rel, { admin, self }) {
  const ribbon = `<span class="ribbon">${relLabel(rel)}</span>`;
  if (!p) {
    return `<div class="card parent-card ${rel}">${ribbon}<div class="empty" style="padding:24px 0">${icon('user', 'lg')}<div class="small" style="margin-top:8px">${t('Profil non renseigné')}</div>${admin ? `<a class="btn sm ghost" style="margin-top:10px" href="#/student/${self}/edit">${t('Compléter')}</a>` : ''}</div></div>`;
  }
  const line = (ic, label, val, href) => (val ? `<dt>${icon(ic, 'sm')}${label}</dt><dd>${href ? `<a href="${href}" style="color:var(--navy-3)">${esc(val)}</a>` : esc(val)}</dd>` : '');
  const mine = p.id === state.user.id;
  return `<div class="card parent-card ${rel}">${ribbon}
    <div class="row" style="gap:14px">${avatar(p, 'lg')}<div class="grow"><h3 style="font-size:18px;font-weight:800">${esc(p.name)}</h3>
      <div class="small muted">${esc(p.profession || t('Profession non renseignée'))}${p.employer ? ` · ${esc(p.employer)}` : ''}</div></div></div>
    <dl class="kv">
      ${line('phone', t('Mobile'), p.phone, `tel:${p.phone}`)}
      ${line('mail', t('E-mail'), p.email, `mailto:${p.email}`)}
      ${line('brief', t('Profession'), p.profession)}
      ${line('building', t('Employeur'), p.employer)}
      ${line('phone', t('Tél. pro'), p.workPhone, `tel:${p.workPhone}`)}
      ${line('pin', t('Adresse'), [p.address, p.city].filter(Boolean).join(', '))}
    </dl>
    <div class="row wrap" style="margin-top:16px;gap:8px">
      ${p.phone ? `<a class="btn xs ghost" href="tel:${esc(p.phone)}">${icon('phone', 'sm')} ${t('Appeler')}</a><a class="btn xs success" target="_blank" rel="noopener" href="https://wa.me/212${esc(p.phone.replace(/\s/g, '').replace(/^0/, ''))}">${icon('wa', 'sm')} WhatsApp</a>` : ''}
      ${mine ? `<a class="btn xs soft" href="#/profile">${icon('edit', 'sm')} ${t('Modifier mon profil')}</a>` : ''}
      ${admin ? `<button class="btn xs ghost" data-reset="${p.id}">${icon('key', 'sm')} ${t('Réinitialiser l’accès')}</button>` : ''}
    </div>
    ${admin ? `<div class="xs muted" style="margin-top:10px">${p.lastLoginAt ? `${t('Dernière connexion')} : ${timeAgo(p.lastLoginAt)}` : `⚠️ ${t('Jamais connecté(e)')}`}</div>` : ''}
  </div>`;
}
function bindResets(root) {
  root.querySelectorAll('[data-reset]').forEach((b) => b.onclick = async () => {
    if (!(await confirmBox(t('Envoyer un e-mail de réinitialisation du mot de passe ?')))) return;
    try { const r = await post(`/users/${b.dataset.reset}/reset-password`); if (r.sent) toast(t('E-mail de réinitialisation envoyé à {e}', { e: r.email })); else showCredentials(r.credentials, t('Nouveaux identifiants')); } catch (e) { toastErr(e); }
  });
}

/* ---------------- fiche élève ---------------- */
export async function studentPage({ el, params, setTitle }) {
  const s = await get('/students/' + params[0]);
  const admin = isAdmin();
  setTitle(s.name, `${s.className || ''} · ${t(s.level || '')}`);
  const [abs, hw] = await Promise.all([get('/absences?studentId=' + s.id), get('/homework?studentId=' + s.id)]);
  const yn = (v) => (v ? `<span class="badge green">${t('Oui')}</span>` : `<span class="badge">${t('Non')}</span>`);
  el.innerHTML = `<div>
    <div class="profile-hero">
      <div class="cover"></div>
      <div class="body">
        <div style="position:relative">${avatar(s, 'xl')}${admin ? `<button class="icon-btn" id="photoBtn" style="position:absolute;bottom:0;inset-inline-end:-4px;width:34px;height:34px;border-radius:50%">${icon('camera', 'sm')}</button>` : ''}</div>
        <div class="grow" style="padding-bottom:4px;min-width:200px"><div class="row wrap" style="gap:6px;margin-bottom:6px"><span class="badge navy">${esc(s.className || '—')}</span><span class="badge orange">${t(s.level || '')}</span>${s.massar ? `<span class="badge">Massar ${esc(s.massar)}</span>` : ''}</div>
          <h2>${esc(s.name)}</h2><div class="muted small">${s.gender === 'F' ? t('Fille') : t('Garçon')} · ${age(s.birthDate)} · ${t('né(e) le')} ${fmtDate(s.birthDate)}${s.birthPlace ? ` ${t('à')} ${esc(s.birthPlace)}` : ''}</div></div>
        ${admin ? `<div class="row" style="padding-bottom:4px"><a class="btn sm ghost" href="#/student/${s.id}/edit">${icon('edit', 'sm')} ${t('Modifier')}</a><button class="btn sm danger icon" id="delSt" title="${t('Supprimer')}">${icon('trash', 'sm')}</button></div>` : ''}
      </div>
    </div>
    <div class="grid g4" style="margin-top:16px">
      <div class="stat orange"><div class="ic">${icon('book')}</div><div class="v">${s.stats.homeworkPending}</div><div class="l">${t('Devoirs à faire')}</div></div>
      <div class="stat red"><div class="ic">${icon('absent')}</div><div class="v">${s.stats.absences}</div><div class="l">${t('Absences')}</div></div>
      <div class="stat amber"><div class="ic">${icon('clock')}</div><div class="v">${s.stats.late}</div><div class="l">${t('Retards')}</div></div>
      <div class="stat"><div class="ic">${icon('alert')}</div><div class="v">${s.stats.unjustified}</div><div class="l">${t('Non justifiées')}</div></div>
    </div>
    <div class="section-title">${t('Profils des parents')}</div>
    <div class="grid g2">${parentCard(s.father, 'father', { admin, self: s.id })}${parentCard(s.mother, 'mother', { admin, self: s.id })}</div>
    <div class="grid g2" style="margin-top:16px">
      <div class="card"><div class="card-h"><h3>${icon('heartPulse')} ${t('Santé & vie scolaire')}</h3></div>
        <dl class="kv" style="margin-top:0">
          <dt>${t('Allergies')}</dt><dd>${esc(s.allergies || '—')}</dd>
          <dt>${t('Notes médicales')}</dt><dd>${esc(s.medicalNotes || '—')}</dd>
          <dt>${t("Contact d'urgence")}</dt><dd>${esc(s.emergencyName || '—')} ${s.emergencyPhone ? `· <a href="tel:${esc(s.emergencyPhone)}">${esc(s.emergencyPhone)}</a>` : ''}</dd>
          <dt>${t('Cantine')}</dt><dd>${yn(s.canteen)}</dd>
          <dt>${t('Transport scolaire')}</dt><dd>${yn(s.transport)}</dd>
          <dt>${t('École précédente')}</dt><dd>${esc(s.previousSchool || '—')}</dd>
        </dl></div>
      <div class="card"><div class="card-h"><h3>${icon('users')} ${t('Équipe pédagogique')}</h3></div>
        <div class="list">${s.teachers.map((tt) => `<div class="li">${avatar(tt, 'sm')}<div class="grow"><div class="t">${esc(tt.name)}</div><div class="s">${esc((tt.subjects || []).join(', '))}</div></div></div>`).join('') || emptyState('users', t('Aucun enseignant'))}</div></div>
    </div>
    <div class="grid g2" style="margin-top:16px">
      <div class="card"><div class="card-h"><h3>${t('Dernières absences')}</h3>${state.user.role === 'parent' ? `<a class="link" href="#/absences">${t('Tout voir')}</a>` : ''}</div>
        <div class="list">${abs.slice(0, 5).map((a) => `<div class="li"><span class="badge ${a.status === 'late' ? 'amber' : 'red'}">${a.status === 'late' ? t('Retard') : t('Absence')}</span><div class="grow small"><b>${fmtShort(a.date)}</b> ${a.period ? '· ' + esc(a.period) : ''}</div>${a.justified ? `<span class="badge green">${t('Justifiée')}</span>` : ''}</div>`).join('') || emptyState('check', t('Aucune absence 👏'))}</div></div>
      <div class="card"><div class="card-h"><h3>${t('Devoirs récents')}</h3></div>
        <div class="list">${hw.slice(0, 5).map((h) => { const d = dueLabel(h.dueDate); return `<div class="li"><div class="av sm" style="background:${subjColor(h.subject)}">${esc((h.subject || '?')[0])}</div><div class="grow"><div class="t ellipsis">${esc(h.title)}</div><div class="s">${esc(h.subject)}</div></div><span class="badge ${h.isDone ? 'green' : d.cls}">${h.isDone ? t('Fait') : d.text}</span></div>`; }).join('') || emptyState('book', t('Aucun devoir'))}</div></div>
    </div>
  </div>`;
  bindResets(el);
  if (admin) {
    el.querySelector('#photoBtn').onclick = async () => { const f = await pickFiles(); if (!f[0]) return; await put('/students/' + s.id, { photo: f[0].data }); toast(t('Photo mise à jour')); studentPage({ el, params, setTitle }); };
    el.querySelector('#delSt').onclick = async () => { if (await confirmBox(t('Supprimer définitivement {name} ?', { name: esc(s.name) }), t('Supprimer'), 'danger')) { await del('/students/' + s.id); toast(t('Élève supprimé')); location.hash = '#/students'; } };
  }
}

/* ---------------- liste des élèves (direction) ---------------- */
export async function studentsPage({ el, setTitle }) {
  setTitle(t('Élèves'), t('Dossiers élèves & familles'));
  const [students, classes] = await Promise.all([get('/students'), get('/classes')]);
  let q = ''; let cid = '';
  function draw() {
    const shown = students.filter((s) => (!cid || s.classId === cid) && (!q || `${s.name} ${s.father?.name || ''} ${s.mother?.name || ''} ${s.massar || ''}`.toLowerCase().includes(q)));
    el.querySelector('#res').innerHTML = shown.map((s) => `<a class="li click" href="#/student/${s.id}">${avatar(s)}
      <div class="grow"><div class="t">${esc(s.name)}</div><div class="s ellipsis">👨 ${esc(s.father?.name || '—')} · 👩 ${esc(s.mother?.name || '—')}</div></div>
      <span class="badge navy">${esc(s.className || '—')}</span>${icon('chevron', 'sm flip')}</a>`).join('') || emptyState('search', t('Aucun résultat'));
    el.querySelector('#cnt').textContent = shown.length;
  }
  el.innerHTML = `<div>
    <div class="toolbar"><div class="input-icon">${icon('search')}<input class="input" id="q" placeholder="${t('Rechercher un élève, un parent, un code Massar…')}"></div>
      <select class="input" id="cf" style="max-width:240px"><option value="">${t('Toutes les classes')}</option>${classes.map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select>
      <a class="btn orange" href="#/student/new">${icon('plus', 'sm')} ${t('Nouvel élève')}</a></div>
    <div class="card" style="padding:8px 12px"><div class="small muted" style="padding:6px 8px"><b id="cnt"></b> ${t('élèves')}</div><div class="list" id="res"></div></div></div>`;
  el.querySelector('#q').oninput = (e) => { q = e.target.value.toLowerCase(); draw(); };
  el.querySelector('#cf').onchange = (e) => { cid = e.target.value; draw(); };
  draw();
}

/* ---------------- formulaire élève + profils père / mère ---------------- */
const parentForm = (who, p = {}) => `<div class="grid g2">
  ${field(t('Prénom'), `${who}.firstName`, { value: p.firstName })}
  ${field(t('Nom'), `${who}.lastName`, { value: p.lastName })}
  ${field(t('Téléphone mobile'), `${who}.phone`, { type: 'tel', value: p.phone })}
  ${field(t('E-mail (identifiant de connexion)'), `${who}.email`, { type: 'email', value: p.email })}
  ${field(t('Profession'), `${who}.profession`, { value: p.profession })}
  ${field(t('Employeur / Société'), `${who}.employer`, { value: p.employer })}
  ${field(t('Téléphone professionnel'), `${who}.workPhone`, { type: 'tel', value: p.workPhone })}
  ${field(t('Ville'), `${who}.city`, { value: p.city })}
  ${field(t('Adresse'), `${who}.address`, { value: p.address, full: true })}
</div>`;

export async function studentFormPage({ el, params, setTitle }) {
  const editing = !!params[0];
  const [classes, s] = await Promise.all([get('/classes'), editing ? get('/students/' + params[0]) : Promise.resolve({})]);
  setTitle(editing ? t('Modifier {name}', { name: s.name }) : t('Nouvel élève'), t('Fiche élève & profils parents'));
  let photo;
  el.innerHTML = `<form id="sf" class="stack" style="max-width:900px">
    <div class="form-sec"><h4><span class="bubble">${icon('user', 'sm')}</span>${t("Informations de l'élève")}</h4>
      <div class="row" style="gap:16px;margin-bottom:16px"><div id="ph">${avatar(s, 'lg')}</div><button type="button" class="btn ghost sm" id="phBtn">${icon('camera', 'sm')} ${t('Photo')}</button></div>
      <div class="grid g3">
        ${field(t('Prénom'), 'student.firstName', { value: s.firstName, req: true })}
        ${field(t('Nom'), 'student.lastName', { value: s.lastName, req: true })}
        ${field(t('Classe'), 'student.classId', { value: s.classId, options: classes.map((c) => [c.id, `${c.name} — ${t(c.level)}`]) })}
        ${field(t('Sexe'), 'student.gender', { value: s.gender, options: [['M', t('Garçon')], ['F', t('Fille')]] })}
        ${field(t('Date de naissance'), 'student.birthDate', { type: 'date', value: s.birthDate })}
        ${field(t('Lieu de naissance'), 'student.birthPlace', { value: s.birthPlace })}
        ${field(t('Code Massar'), 'student.massar', { value: s.massar })}
        ${field(t('École précédente'), 'student.previousSchool', { value: s.previousSchool })}
        ${field(t('Allergies'), 'student.allergies', { value: s.allergies })}
        ${field(t("Contact d'urgence"), 'student.emergencyName', { value: s.emergencyName })}
        ${field(t("Tél. d'urgence"), 'student.emergencyPhone', { type: 'tel', value: s.emergencyPhone })}
        ${field(t('Notes médicales'), 'student.medicalNotes', { value: s.medicalNotes })}
      </div>
      <div class="row" style="gap:24px;margin-top:14px"><label class="check"><input type="checkbox" name="student.canteen" ${s.canteen ? 'checked' : ''}> ${t('Cantine')}</label><label class="check"><input type="checkbox" name="student.transport" ${s.transport ? 'checked' : ''}> ${t('Transport scolaire')}</label></div>
    </div>
    <div class="form-sec"><h4><span class="bubble">${icon('user', 'sm')}</span>${t('Profil du père')}</h4>${parentForm('father', s.father || {})}</div>
    <div class="form-sec"><h4><span class="bubble o">${icon('user', 'sm')}</span>${t('Profil de la mère')}</h4>${parentForm('mother', s.mother || {})}</div>
    <div class="banner navy">${icon('key')}<span>${t('Un compte parent est créé automatiquement pour le père et la mère. Si le parent existe déjà (frère / sœur), son compte est réutilisé.')}</span></div>
    <div class="row" style="justify-content:flex-end"><a class="btn ghost" href="${editing ? '#/student/' + s.id : '#/students'}">${t('Annuler')}</a><button class="btn orange">${icon('check', 'sm')} ${editing ? t('Enregistrer') : t("Créer l'élève")}</button></div>
  </form>`;
  el.querySelector('#phBtn').onclick = async () => { const f = await pickFiles(); if (f[0]) { photo = f[0].data; el.querySelector('#ph').innerHTML = `<img class="av lg" src="${photo}">`; } };
  el.querySelector('#sf').onsubmit = async (e) => {
    e.preventDefault();
    const d = formData(e.target);
    if (photo) d.photo = photo;
    try {
      const r = editing ? await put('/students/' + s.id, d) : await post('/students', d);
      toast(editing ? t('Fiche mise à jour') : t('Élève créé'));
      if (r.credentials?.length) await showCredentials(r.credentials);
      location.hash = '#/student/' + r.student.id;
    } catch (err) { toastErr(err); }
  };
}

/* ---------------- classes ---------------- */
export async function classesPage(ctx) {
  const { el, setTitle } = ctx;
  const admin = isAdmin();
  setTitle(admin ? t('Classes') : t('Mes classes'), t('Maternelle · Primaire · Collège · Lycée'));
  const classes = await get('/classes');
  const teachers = admin ? await get('/users?role=teacher') : [];
  el.innerHTML = `<div>
    ${admin ? `<div class="toolbar"><button class="btn orange" id="newC" style="margin-inline-start:auto">${icon('plus', 'sm')} ${t('Nouvelle classe')}</button></div>` : ''}
    ${LEVELS.map((lvl) => { const cs = classes.filter((c) => c.level === lvl); return cs.length ? `<div class="section-title">${t(lvl)}</div><div class="grid g3">${cs.map((c) => `
      <div class="card" style="padding:18px"><div class="row"><div class="stat" style="padding:0;border:0;box-shadow:none"><div class="ic">${icon('school')}</div></div><div class="grow"><a href="#/class/${c.id}"><b style="font-size:16px">${esc(c.name)}</b></a><div class="small muted">${t('Salle')} ${esc(c.room || '—')}</div></div>${admin ? `<button class="icon-btn" data-edit="${c.id}" style="width:34px;height:34px">${icon('edit', 'sm')}</button>` : ''}</div>
        <div class="row" style="margin-top:14px"><span class="badge navy">${icon('users', 'sm')} ${c.studentCount} ${t('élèves')}</span><span class="badge orange">${icon('brief', 'sm')} ${c.teachers.length} ${t('profs')}</span></div>
        <div class="small muted ellipsis" style="margin-top:10px">${c.teachers.map((x) => esc(x.name)).join(', ') || '—'}</div>
        <a class="btn sm ghost block" href="#/class/${c.id}" style="margin-top:14px">${t('Ouvrir la classe')}</a></div>`).join('')}</div>` : ''; }).join('') || `<div class="card">${emptyState('school', t('Aucune classe'))}</div>`}
  </div>`;
  if (!admin) return;
  const edit = (c) => modal({
    title: c ? t('Modifier la classe') : t('Nouvelle classe'),
    body: `<form id="cf" class="stack"><div class="grid g2">${field(t('Nom de la classe'), 'name', { value: c?.name, req: true, ph: '3AP-B' })}${field(t('Cycle'), 'level', { value: c?.level, options: LEVELS.map((l) => [l, t(l)]) })}${field(t('Salle'), 'room', { value: c?.room })}</div>
      <div class="field"><label>${t('Enseignants')}</label><div class="grid g2" style="gap:8px">${teachers.map((tt) => `<label class="check small"><input type="checkbox" value="${tt.id}" data-t ${(c?.teacherIds || []).includes(tt.id) ? 'checked' : ''}> ${esc(tt.name)}</label>`).join('')}</div></div></form>`,
    actions: [
      ...(c ? [{ label: t('Supprimer'), cls: 'danger', onClick: async () => { await del('/classes/' + c.id); toast(t('Classe supprimée')); } }] : []),
      { label: t('Annuler'), cls: 'ghost', value: false },
      { label: t('Enregistrer'), cls: 'orange', onClick: async (root) => {
        const d = formData(root.querySelector('#cf'));
        d.teacherIds = [...root.querySelectorAll('[data-t]:checked')].map((x) => x.value);
        if (c) await put('/classes/' + c.id, d); else await post('/classes', d);
        toast(t('Classe enregistrée'));
      } }],
  }).then((ok) => { if (ok) classesPage(ctx); });
  el.querySelector('#newC').onclick = () => edit(null);
  el.querySelectorAll('[data-edit]').forEach((b) => b.onclick = () => edit(classes.find((c) => c.id === b.dataset.edit)));
}

export async function classPage({ el, params, setTitle }) {
  const [classes, students] = await Promise.all([get('/classes'), get('/students?parents=1&classId=' + params[0])]);
  const c = classes.find((x) => x.id === params[0]);
  if (!c) throw new Error(t('Classe introuvable'));
  setTitle(c.name, `${t(c.level)} · ${students.length} ${t('élèves')}`);
  el.innerHTML = `<div>
    <div class="grid g3" style="margin-bottom:16px">
      <a class="btn orange" href="#/attendance" id="goAtt">${icon('checklist', 'sm')} ${t("Faire l'appel")}</a>
      <a class="btn ghost" href="#/homework">${icon('book', 'sm')} ${t('Devoirs')}</a>
      <a class="btn ghost" href="#/feed">${icon('camera', 'sm')} ${t('Publier une activité')}</a>
    </div>
    <div class="card" style="padding:8px 12px"><div class="list">${students.map((s) => `<a class="li click" href="#/student/${s.id}">${avatar(s)}<div class="grow"><div class="t">${esc(s.name)}</div><div class="s ellipsis">${esc(s.father?.name || '')}${s.father?.phone ? ' · ' + esc(s.father.phone) : ''}</div></div>${s.allergies ? `<span class="badge red" title="${esc(s.allergies)}">${icon('heartPulse', 'sm')}</span>` : ''}${icon('chevron', 'sm flip')}</a>`).join('') || emptyState('users', t('Aucun élève'))}</div></div>
  </div>`;
  el.querySelector('#goAtt').onclick = () => sessionStorage.setItem('vs_att_class', c.id);
}

/* ---------------- enseignants ---------------- */
export async function staffPage(ctx) {
  const { el, setTitle } = ctx;
  setTitle(t('Enseignants'), t('Équipe pédagogique'));
  const [list, classes] = await Promise.all([get('/users?role=teacher'), get('/classes')]);
  el.innerHTML = `<div><div class="toolbar"><button class="btn orange" id="newT" style="margin-inline-start:auto">${icon('plus', 'sm')} ${t('Ajouter un enseignant')}</button></div>
    <div class="grid g3">${list.map((u) => `<div class="card"><div class="row">${avatar(u, 'lg')}<div class="grow"><b>${esc(u.name)}</b><div class="small muted">${esc((u.subjects || []).join(', '))}</div></div></div>
      <div class="small" style="margin-top:12px">${icon('mail', 'sm')} ${esc(u.email)}</div><div class="small">${icon('phone', 'sm')} ${esc(u.phone || '—')}</div>
      <div class="row wrap" style="margin-top:10px;gap:6px">${(u.classes || []).map((c) => `<span class="badge navy">${esc(c.name)}</span>`).join('')}</div>
      <div class="row" style="margin-top:14px"><button class="btn xs ghost" data-edit="${u.id}">${icon('edit', 'sm')} ${t('Modifier')}</button><button class="btn xs ghost" data-reset="${u.id}">${icon('key', 'sm')} ${t('Accès')}</button><button class="btn xs danger" data-off="${u.id}">${icon('trash', 'sm')}</button></div></div>`).join('') || `<div class="card">${emptyState('brief', t('Aucun enseignant'))}</div>`}</div></div>`;
  bindResets(el);
  const edit = (u) => modal({
    title: u ? t('Modifier l’enseignant') : t('Nouvel enseignant'),
    body: `<form id="tf" class="stack"><div class="grid g2">${field(t('Prénom'), 'firstName', { value: u?.firstName, req: true })}${field(t('Nom'), 'lastName', { value: u?.lastName, req: true })}${field(t('E-mail'), 'email', { type: 'email', value: u?.email, req: true })}${field(t('Téléphone'), 'phone', { type: 'tel', value: u?.phone })}</div>
      <div class="field"><label>${t('Matières')}</label><div class="grid g3" style="gap:8px">${SUBJECTS.map((s) => `<label class="check small"><input type="checkbox" data-s value="${s}" ${(u?.subjects || []).includes(s) ? 'checked' : ''}> ${s}</label>`).join('')}</div></div>
      <div class="field"><label>${t('Classes')}</label><div class="grid g3" style="gap:8px">${classes.map((c) => `<label class="check small"><input type="checkbox" data-c value="${c.id}" ${(u?.classes || []).some((x) => x.id === c.id) ? 'checked' : ''}> ${esc(c.name)}</label>`).join('')}</div></div></form>`,
    actions: [{ label: t('Annuler'), cls: 'ghost', value: false }, { label: t('Enregistrer'), cls: 'orange', onClick: async (root) => {
      const d = formData(root.querySelector('#tf'));
      d.subjects = [...root.querySelectorAll('[data-s]:checked')].map((x) => x.value);
      d.classIds = [...root.querySelectorAll('[data-c]:checked')].map((x) => x.value);
      if (u) { await put('/users/' + u.id, d); toast(t('Enseignant mis à jour')); return true; }
      const r = await post('/users', { ...d, role: 'teacher' });
      setTimeout(() => showCredentials(r.credentials, t('Identifiants enseignant')), 50);
      return true;
    } }],
  }).then((ok) => { if (ok) staffPage(ctx); });
  el.querySelector('#newT').onclick = () => edit(null);
  el.querySelectorAll('[data-edit]').forEach((b) => b.onclick = () => edit(list.find((x) => x.id === b.dataset.edit)));
  el.querySelectorAll('[data-off]').forEach((b) => b.onclick = async () => { if (await confirmBox(t('Désactiver ce compte enseignant ?'), t('Désactiver'), 'danger')) { await del('/users/' + b.dataset.off); staffPage(ctx); } });
}

/* ---------------- parents ---------------- */
export async function parentsPage(ctx) {
  const { el, setTitle } = ctx;
  setTitle(t('Parents'), t('Comptes & profils professionnels'));
  const list = await get('/users?role=parent');
  let q = '';
  function draw() {
    const shown = list.filter((p) => !q || `${p.name} ${p.email} ${p.phone} ${p.profession || ''} ${(p.children || []).map((c) => c.name).join(' ')}`.toLowerCase().includes(q));
    el.querySelector('#res').innerHTML = shown.map((p) => `<div class="li click" data-p="${p.id}">${avatar(p)}<div class="grow"><div class="t">${esc(p.name)} <span class="badge ${p.relation === 'mother' ? 'orange' : 'navy'}" style="margin-inline-start:4px">${relLabel(p.relation)}</span></div>
      <div class="s ellipsis">${esc(p.profession || '—')}${p.employer ? ' · ' + esc(p.employer) : ''} · ${(p.children || []).map((c) => esc(c.name)).join(', ')}</div></div>
      ${p.lastLoginAt ? `<span class="badge green">${t('Actif')}</span>` : `<span class="badge">${t('Jamais connecté')}</span>`}</div>`).join('') || emptyState('search', t('Aucun résultat'));
    el.querySelectorAll('[data-p]').forEach((r) => r.onclick = () => openParent(list.find((x) => x.id === r.dataset.p)));
  }
  const openParent = (p) => modal({
    title: t('Profil parent'), wide: true,
    body: `${parentCard(p, p.relation, { admin: true })}<div class="section-title">${t('Enfants')}</div><div class="row wrap">${(p.children || []).map((c) => `<a class="chip" href="#/student/${c.id}" data-close>${esc(c.name)} · ${esc(c.className)}</a>`).join('')}</div>
      <div class="section-title">${t('Modifier le profil')}</div><form id="pf">${parentForm('p', p)}</form>`,
    onMount: (root) => bindResets(root),
    actions: [{ label: t('Fermer'), cls: 'ghost', value: false }, { label: t('Enregistrer'), cls: 'orange', onClick: async (root) => { await put('/users/' + p.id, formData(root.querySelector('#pf')).p); toast(t('Profil mis à jour')); return true; } }],
  }).then((ok) => { if (ok) parentsPage(ctx); });
  el.innerHTML = `<div><div class="toolbar"><div class="input-icon">${icon('search')}<input class="input" id="q" placeholder="${t('Rechercher un parent, une profession, un enfant…')}"></div></div>
    <div class="card" style="padding:8px 12px"><div class="small muted" style="padding:6px 8px">${list.length} ${t('comptes parents')}</div><div class="list" id="res"></div></div></div>`;
  el.querySelector('#q').oninput = (e) => { q = e.target.value.toLowerCase(); draw(); };
  draw();
}

/* ---------------- demandes d'inscription ---------------- */
export async function registrationsPage(ctx) {
  const { el, setTitle, refreshBadges } = ctx;
  setTitle(t('Inscriptions'), t('Demandes reçues en ligne'));
  const [regs, classes] = await Promise.all([get('/registrations'), get('/classes')]);
  let tab = 'pending';
  const ST = { pending: ['orange', 'En attente'], approved: ['green', 'Validée'], rejected: ['red', 'Refusée'] };
  function draw() {
    const shown = regs.filter((r) => r.status === tab);
    el.innerHTML = `<div>
      <div class="banner navy">${icon('globe')}<span class="grow">${t('Lien public de pré-inscription à partager :')} <b>${location.origin}/#/register</b></span><button class="btn xs ghost" id="cp">${icon('copy', 'sm')} ${t('Copier')}</button></div>
      <div class="seg" style="margin-bottom:16px">${Object.entries(ST).map(([k, [, l]]) => `<button class="${tab === k ? 'on' : ''}" data-tab="${k}">${t(l)} · ${regs.filter((r) => r.status === k).length}</button>`).join('')}</div>
      <div class="grid g2">${shown.map((r) => `<div class="card"><div class="row">${avatar(r.student)}<div class="grow"><b>${esc(r.student.firstName)} ${esc(r.student.lastName)}</b><div class="small muted">${esc(r.desiredClass || '')} · ${t(r.level || '')}</div></div><span class="badge ${ST[r.status][0]}">${t(ST[r.status][1])}</span></div>
        <div class="small" style="margin-top:12px">👨 ${esc(r.father?.firstName || '—')} ${esc(r.father?.lastName || '')} ${r.father?.phone ? '· ' + esc(r.father.phone) : ''}</div>
        <div class="small">👩 ${esc(r.mother?.firstName || '—')} ${esc(r.mother?.lastName || '')} ${r.mother?.phone ? '· ' + esc(r.mother.phone) : ''}</div>
        <div class="row between" style="margin-top:14px"><span class="xs muted">${esc(r.ref)} · ${timeAgo(r.createdAt)}</span><button class="btn sm ${r.status === 'pending' ? 'orange' : 'ghost'}" data-open="${r.id}">${r.status === 'pending' ? t('Examiner') : t('Voir')}</button></div></div>`).join('') || `<div class="card" style="grid-column:1/-1">${emptyState('inbox', t('Aucune demande'))}</div>`}</div></div>`;
    el.querySelector('#cp').onclick = () => navigator.clipboard?.writeText(location.origin + '/#/register').then(() => toast(t('Lien copié')));
    el.querySelectorAll('[data-tab]').forEach((b) => b.onclick = () => { tab = b.dataset.tab; draw(); });
    el.querySelectorAll('[data-open]').forEach((b) => b.onclick = () => open(regs.find((r) => r.id === b.dataset.open)));
  }
  const kv = (o, keys) => `<dl class="kv" style="margin-top:8px">${keys.filter(([k]) => o?.[k]).map(([k, l]) => `<dt>${t(l)}</dt><dd>${esc(k === 'birthDate' ? fmtDate(o[k]) : o[k])}</dd>`).join('')}</dl>`;
  const PK = [['phone', 'Mobile'], ['email', 'E-mail'], ['profession', 'Profession'], ['employer', 'Employeur'], ['workPhone', 'Tél. pro'], ['address', 'Adresse'], ['city', 'Ville']];
  function open(r) {
    const pending = r.status === 'pending';
    const guess = classes.find((c) => r.desiredClass && c.name.toLowerCase().includes(r.desiredClass.toLowerCase().split(' ')[0].slice(0, 3))) || classes.find((c) => c.level === r.level) || classes[0];
    modal({
      title: `${t('Dossier')} ${esc(r.ref)}`, wide: true,
      body: `<div class="grid g3">
        <div class="form-sec"><h4><span class="bubble">${icon('user', 'sm')}</span>${t('Élève')}</h4><b>${esc(r.student.firstName)} ${esc(r.student.lastName)}</b>${kv(r.student, [['birthDate', 'Né(e) le'], ['birthPlace', 'Lieu'], ['gender', 'Sexe'], ['previousSchool', 'École précédente'], ['allergies', 'Allergies'], ['massar', 'Massar']])}<div class="small" style="margin-top:8px"><b>${t('Niveau souhaité')} :</b> ${esc(r.desiredClass)}</div></div>
        <div class="form-sec"><h4><span class="bubble">${icon('user', 'sm')}</span>${t('Père')}</h4><b>${esc(r.father?.firstName || '—')} ${esc(r.father?.lastName || '')}</b>${kv(r.father, PK)}</div>
        <div class="form-sec"><h4><span class="bubble o">${icon('user', 'sm')}</span>${t('Mère')}</h4><b>${esc(r.mother?.firstName || '—')} ${esc(r.mother?.lastName || '')}</b>${kv(r.mother, PK)}</div>
      </div>
      ${r.message ? `<div class="banner" style="margin-top:16px">💬 ${esc(r.message)}</div>` : ''}
      ${pending ? `<div class="field" style="margin-top:16px;max-width:340px"><label>${t('Affecter à la classe')}</label><select class="input" id="rc">${classes.map((c) => `<option value="${c.id}" ${c.id === guess?.id ? 'selected' : ''}>${esc(c.name)} — ${t(c.level)}</option>`).join('')}</select></div>` : `<p class="muted small" style="margin-top:14px">${r.note ? esc(r.note) : ''}</p>`}`,
      actions: pending ? [
        { label: t('Refuser'), cls: 'danger', onClick: async () => { await post(`/registrations/${r.id}/reject`, {}); r.status = 'rejected'; toast(t('Demande refusée')); } },
        { label: `${icon('check', 'sm')} ${t('Valider & créer les comptes')}`, cls: 'success', onClick: async (root) => {
          const res = await post(`/registrations/${r.id}/approve`, { classId: root.querySelector('#rc').value });
          r.status = 'approved'; r.studentId = res.student.id;
          toast(t('Inscription validée 🎉'));
          setTimeout(() => showCredentials(res.credentials), 50);
        } },
      ] : [...(r.studentId ? [{ label: t('Voir la fiche élève'), cls: 'ghost', onClick: async () => { location.hash = '#/student/' + r.studentId; } }] : []), { label: t('Fermer'), cls: 'orange' }],
    }).then(() => { draw(); refreshBadges && refreshBadges(); });
  }
  draw();
}
