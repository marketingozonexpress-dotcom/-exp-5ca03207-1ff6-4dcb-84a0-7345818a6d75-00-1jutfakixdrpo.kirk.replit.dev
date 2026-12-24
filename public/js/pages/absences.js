// Absences & appel
import { state, t, get, post, icon, esc, avatar, fmtDate, currentChild, modal, toast, toastErr, pickFiles, emptyState, todayStr, fileUrl } from '../core.js';
import { childChips } from './home.js';

const statusBadge = (a) => a.status === 'late'
  ? `<span class="badge amber">${icon('clock', 'sm')} ${t('Retard')}</span>`
  : `<span class="badge red">${icon('absent', 'sm')} ${t('Absence')}</span>`;
const justBadge = (a) => a.justified
  ? `<span class="badge green">${icon('check', 'sm')} ${t('Justifiée')}</span>`
  : a.justification ? `<span class="badge orange">${t('En cours de validation')}</span>` : `<span class="badge">${t('Non justifiée')}</span>`;

function absRow(a, { showStudent, parent, admin }) {
  return `<div class="li" data-id="${a.id}" style="align-items:flex-start;padding:14px 4px">
    <div style="width:54px;flex:none;text-align:center"><div style="font-size:22px;font-weight:800;line-height:1">${a.date.slice(8)}</div><div class="xs muted" style="text-transform:uppercase;font-weight:700">${fmtDate(a.date, { month: 'short' })}</div></div>
    <div class="grow">
      ${showStudent ? `<div class="t">${esc(a.studentName)} <span class="muted small" style="font-weight:600">· ${esc(a.className)}</span></div>` : ''}
      <div class="row wrap" style="gap:6px;margin:4px 0">${statusBadge(a)}${a.status === 'absent' || a.justification ? justBadge(a) : ''}${a.period ? `<span class="badge navy">${esc(a.period)}</span>` : ''}</div>
      <div class="s">${fmtDate(a.date, { weekday: 'long', day: 'numeric', month: 'long' })} · ${t('signalé par')} ${esc(a.recordedByName)}${a.note ? ' · ' + esc(a.note) : ''}</div>
      ${a.justification ? `<div class="small" style="margin-top:8px;padding:10px 12px;border-radius:12px;background:var(--bg)">📝 ${esc(a.justification)} ${a.justificationFile ? `<a class="attach" href="${esc(fileUrl(a.justificationFile))}" target="_blank">${icon('clip', 'sm')} ${t('Pièce jointe')}</a>` : ''}</div>` : ''}
    </div>
    <div class="stack" style="gap:6px;align-items:flex-end">
      ${parent && !a.justified ? `<button class="btn xs soft" data-just>${a.justification ? t('Modifier') : t('Justifier')}</button>` : ''}
      ${admin && !a.justified ? `<button class="btn xs success" data-ok>${icon('check', 'sm')} ${t('Valider')}</button>${a.justification ? `<button class="btn xs danger" data-no>${t('Refuser')}</button>` : ''}` : ''}
    </div>
  </div>`;
}

export async function absencesPage(ctx) {
  const { el, setTitle } = ctx;
  setTitle(t('Absences & retards'), t('Suivi de l’assiduité'));
  const role = state.user.role;
  const parent = role === 'parent'; const admin = role === 'admin';
  let child = null; let list;
  if (parent) {
    child = currentChild();
    if (!child) { el.innerHTML = `<div class="card">${emptyState('users', t('Aucun enfant lié à votre compte'))}</div>`; return; }
    list = await get('/absences?studentId=' + child.id);
  } else list = await get('/absences');
  let tab = admin ? 'pending' : 'all';

  function draw() {
    const abs = list.filter((a) => a.status === 'absent'); const late = list.filter((a) => a.status === 'late');
    const pending = list.filter((a) => a.justification && !a.justified);
    const unj = abs.filter((a) => !a.justified);
    const shown = tab === 'pending' ? pending : tab === 'unjustified' ? unj : tab === 'late' ? late : list;
    el.innerHTML = `<div>
      ${parent ? childChips(() => absencesPage(ctx)) : ''}
      <div class="grid g4" style="margin-bottom:16px">
        <div class="stat red"><div class="ic">${icon('absent')}</div><div class="v">${abs.length}</div><div class="l">${t('Absences')}</div></div>
        <div class="stat amber"><div class="ic">${icon('clock')}</div><div class="v">${late.length}</div><div class="l">${t('Retards')}</div></div>
        <div class="stat"><div class="ic">${icon('alert')}</div><div class="v">${unj.length}</div><div class="l">${t('Non justifiées')}</div></div>
        <div class="stat green"><div class="ic">${icon('check')}</div><div class="v">${abs.length - unj.length}</div><div class="l">${t('Justifiées')}</div></div>
      </div>
      ${parent && child ? `<div class="banner navy">${icon('shield')}<span>${t("Vous êtes notifié(e) à chaque absence ou retard de {name}. Justifiez directement depuis l'application.", { name: esc(child.firstName) })}</span></div>` : ''}
      <div class="seg" style="margin-bottom:14px;flex-wrap:wrap">${[...(admin ? [['pending', `${t('À valider')} · ${pending.length}`]] : []), ['all', t('Tout')], ['unjustified', t('Non justifiées')], ['late', t('Retards')]].map(([k, l]) => `<button class="${tab === k ? 'on' : ''}" data-tab="${k}">${l}</button>`).join('')}</div>
      <div class="card" style="padding:6px 16px"><div class="list">${shown.map((a) => absRow(a, { showStudent: !parent, parent, admin })).join('') || emptyState('check', t('Aucune absence à afficher 👏'))}</div></div>
    </div>`;
    el.querySelectorAll('[data-tab]').forEach((b) => b.onclick = () => { tab = b.dataset.tab; draw(); });
    el.querySelectorAll('[data-id]').forEach((row) => {
      const a = list.find((x) => x.id === row.dataset.id);
      const j = row.querySelector('[data-just]'); if (j) j.onclick = () => justify(a).then(reload);
      const ok = row.querySelector('[data-ok]'); if (ok) ok.onclick = async () => { await post(`/absences/${a.id}/validate`, { justified: true }); toast(t('Absence justifiée')); reload(); };
      const no = row.querySelector('[data-no]'); if (no) no.onclick = async () => { await post(`/absences/${a.id}/validate`, { justified: false }); toast(t('Justificatif refusé')); reload(); };
    });
  }
  async function reload(changed) { if (changed === null) return; list = parent ? await get('/absences?studentId=' + child.id) : await get('/absences'); draw(); }
  draw();
}

function justify(a) {
  let file = null;
  return modal({
    title: t('Justifier l’absence du {d}', { d: fmtDate(a.date, { day: 'numeric', month: 'long' }) }),
    body: `<div class="stack">
      <div class="row wrap" style="gap:8px">${['Maladie', 'Rendez-vous médical', 'Raison familiale', 'Transport'].map((m) => `<button type="button" class="chip" data-m="${t(m)}" style="padding:6px 14px">${t(m)}</button>`).join('')}</div>
      <div class="field"><label>${t('Motif')}</label><textarea class="input" id="jt" placeholder="${t('Précisez le motif…')}">${esc(a.justification || '')}</textarea></div>
      <div><button type="button" class="btn ghost sm" id="jf">${icon('camera', 'sm')} ${t('Joindre un certificat (photo ou PDF)')}</button> <span id="jfn" class="small muted"></span></div>
    </div>`,
    onMount: (root) => {
      root.querySelectorAll('[data-m]').forEach((b) => b.onclick = () => { root.querySelector('#jt').value = b.dataset.m; });
      root.querySelector('#jf').onclick = async () => { const f = await pickFiles({ accept: 'image/*,application/pdf' }); if (f[0]) { file = f[0]; root.querySelector('#jfn').textContent = '✓ ' + f[0].name; } };
    },
    actions: [{ label: t('Annuler'), cls: 'ghost', value: null }, { label: t('Envoyer le justificatif'), cls: 'orange', onClick: async (root) => {
      await post(`/absences/${a.id}/justify`, { text: root.querySelector('#jt').value, file: file?.data });
      toast(t('Justificatif envoyé à l’administration'));
      return true;
    } }],
  });
}

/* ---------------- appel ---------------- */
export async function attendancePage(ctx) {
  const { el, setTitle } = ctx;
  setTitle(t("Faire l'appel"), t('Présences du jour'));
  const classes = await get('/classes');
  if (!classes.length) { el.innerHTML = `<div class="card">${emptyState('school', t('Aucune classe assignée'))}</div>`; return; }
  let classId = sessionStorage.getItem('vs_att_class'); if (!classes.find((c) => c.id === classId)) classId = classes[0].id;
  let date = todayStr();
  let sheet;

  async function load() { sheet = await get(`/attendance?classId=${classId}&date=${date}`); draw(); }
  function draw() {
    const cnt = (s) => sheet.students.filter((x) => x.status === s).length;
    el.innerHTML = `<div>
      <div class="toolbar">
        <select class="input" id="ac" style="max-width:280px">${classes.map((c) => `<option value="${c.id}" ${c.id === classId ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>
        <input type="date" class="input" id="ad" value="${date}" max="${todayStr()}" style="max-width:190px">
        <select class="input" id="ap" style="max-width:170px">${['Journée', 'Matin', 'Après-midi', '8h30', '10h30', '14h30', '16h30'].map((p) => `<option value="${p}">${t(p)}</option>`).join('')}</select>
        <button class="btn ghost sm" id="allP" style="margin-inline-start:auto">${icon('check', 'sm')} ${t('Tous présents')}</button>
      </div>
      ${sheet.taken ? `<div class="banner navy">${icon('check')}<span>${t("L'appel a déjà été fait pour cette date. Vous pouvez le modifier.")}</span></div>` : ''}
      <div class="card" style="padding:0;overflow:hidden">
        <div class="row" style="padding:14px 16px;border-bottom:1px solid var(--line-2)"><b class="grow">${esc(sheet.className)} · ${sheet.students.length} ${t('élèves')}</b>
          <span class="xs muted" style="font-weight:800">P = ${t('Présent')} · A = ${t('Absent')} · R = ${t('Retard')}</span></div>
        ${sheet.students.map((s) => `<div class="att-row ${s.status}" data-sid="${s.id}">${avatar(s, 'sm')}<div class="grow"><b>${esc(s.name)}</b>${s.status !== 'present' && s.period ? `<div class="xs muted">${esc(s.period)}</div>` : ''}</div>
          <div class="att-seg">${[['present', 'P', 'p'], ['absent', 'A', 'a'], ['late', 'R', 'r']].map(([v, l, c]) => `<button class="${c} ${s.status === v ? 'on' : ''}" data-st="${v}" aria-label="${v}">${l}</button>`).join('')}</div></div>`).join('') || emptyState('users', t('Aucun élève dans cette classe'))}
      </div>
      <div class="sticky-save"><div class="grow small"><b>${cnt('present')}</b> ${t('présents')} · <b>${cnt('absent')}</b> ${t('absents')} · <b>${cnt('late')}</b> ${t('retards')}</div>
        <button class="btn orange" id="saveAtt">${icon('check', 'sm')} ${t("Valider l'appel")}</button></div>
    </div>`;
    el.querySelector('#ac').onchange = (e) => { classId = e.target.value; sessionStorage.setItem('vs_att_class', classId); load(); };
    el.querySelector('#ad').onchange = (e) => { date = e.target.value; load(); };
    el.querySelector('#allP').onclick = () => { sheet.students.forEach((s) => { s.status = 'present'; }); draw(); };
    el.querySelectorAll('[data-sid]').forEach((row) => row.querySelectorAll('[data-st]').forEach((b) => b.onclick = () => {
      const s = sheet.students.find((x) => x.id === row.dataset.sid); s.status = b.dataset.st;
      if (s.status !== 'present') s.period = el.querySelector('#ap').value;
      const y = window.scrollY; draw(); window.scrollTo(0, y);
    }));
    el.querySelector('#saveAtt').onclick = async (e) => {
      e.currentTarget.disabled = true;
      try {
        const r = await post('/attendance', { classId, date, records: sheet.students.map((s) => ({ studentId: s.id, status: s.status, period: s.period })) });
        toast(r.absent + r.late ? t('Appel enregistré · {n} signalement(s) envoyé(s) aux parents', { n: r.absent + r.late }) : t('Appel enregistré · Tous présents ✅'));
        load();
      } catch (err) { toastErr(err); e.currentTarget.disabled = false; }
    };
  }
  load();
}
