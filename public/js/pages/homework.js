// Devoirs : consultation (parents) et publication (enseignants / direction)
import { state, t, get, post, put, del, icon, esc, dueLabel, fmtDate, subjColor, currentChild, modal, toast, toastErr, confirmBox, pickFiles, emptyState, field, formData, todayStr, fileUrl } from '../core.js';
import { childChips } from './home.js';

const SUBJECTS = ['Mathématiques', 'Français', 'Arabe', 'Anglais', 'Sciences', 'Éveil', 'Éducation islamique', 'Histoire-Géo', 'Physique-Chimie', 'SVT', 'Informatique'];

const attachments = (h) => (h.attachments || []).map((f) => `<a class="attach" href="${esc(fileUrl(f.url))}" target="_blank" rel="noopener">${icon('clip', 'sm')} ${esc(f.name)}</a>`).join('');

function hwCard(h, { parent }) {
  const d = dueLabel(h.dueDate);
  return `<div class="hw ${h.isDone ? 'done' : ''}" data-id="${h.id}">
    <div class="subj" style="background:${subjColor(h.subject)}">${esc((h.subject || h.title)[0])}</div>
    <div class="grow">
      <div class="row wrap" style="gap:6px;margin-bottom:4px"><span class="xs muted" style="font-weight:800;text-transform:uppercase;letter-spacing:.06em">${esc(h.subject)}</span>${!parent ? `<span class="badge">${esc(h.className)}</span>` : ''}<span class="badge ${h.isDone ? 'green' : d.cls}">${icon('calendar', 'sm')} ${d.text}</span></div>
      <div class="title">${esc(h.title)}</div>
      ${h.description ? `<div class="desc">${esc(h.description)}</div>` : ''}
      ${attachments(h)}
      <div class="xs muted" style="margin-top:8px">${esc(h.teacher)} · ${t('à rendre le')} ${fmtDate(h.dueDate, { weekday: 'long', day: 'numeric', month: 'long' })}${!parent ? ` · ${t('{n} élève(s) ont terminé', { n: h.doneCount || 0 })}` : ''}</div>
    </div>
    ${parent ? `<button class="tick ${h.isDone ? 'on' : ''}" data-tick title="${t('Marquer comme fait')}">${icon('check', 'sm')}</button>`
      : `<div class="stack" style="gap:6px"><button class="icon-btn" data-edit style="width:34px;height:34px">${icon('edit', 'sm')}</button><button class="icon-btn" data-del style="width:34px;height:34px">${icon('trash', 'sm')}</button></div>`}
  </div>`;
}

export async function homeworkPage(ctx) {
  const { el, setTitle } = ctx;
  setTitle(t('Devoirs'), t('Cahier de textes numérique'));
  const parent = state.user.role === 'parent';
  if (parent) return parentView(ctx);

  const classes = await get('/classes');
  let classId = '';
  let list = await get('/homework');
  function draw() {
    const shown = classId ? list.filter((h) => h.classId === classId) : list;
    const up = shown.filter((h) => h.dueDate >= todayStr()).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    const past = shown.filter((h) => h.dueDate < todayStr());
    el.innerHTML = `<div>
      <div class="toolbar"><select class="input" id="cf" style="max-width:260px"><option value="">${t('Toutes les classes')}</option>${classes.map((c) => `<option value="${c.id}" ${c.id === classId ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>
      <button class="btn orange" id="newHw" style="margin-inline-start:auto">${icon('plus', 'sm')} ${t('Nouveau devoir')}</button></div>
      <div class="section-title" style="margin-top:4px">${t('À venir')} (${up.length})</div>
      <div class="stack">${up.map((h) => hwCard(h, {})).join('') || `<div class="card">${emptyState('book', t('Aucun devoir à venir'))}</div>`}</div>
      ${past.length ? `<div class="section-title">${t('Passés')}</div><div class="stack">${past.map((h) => hwCard(h, {})).join('')}</div>` : ''}
    </div>`;
    el.querySelector('#cf').onchange = (e) => { classId = e.target.value; draw(); };
    el.querySelector('#newHw').onclick = () => editor(null, classes, classId).then(async (ok) => { if (ok) { list = await get('/homework'); draw(); } });
    el.querySelectorAll('.hw').forEach((c) => {
      const h = list.find((x) => x.id === c.dataset.id);
      c.querySelector('[data-edit]').onclick = () => editor(h, classes).then(async (ok) => { if (ok) { list = await get('/homework'); draw(); } });
      c.querySelector('[data-del]').onclick = async () => { if (await confirmBox(t('Supprimer ce devoir ?'), t('Supprimer'), 'danger')) { await del('/homework/' + h.id); list = list.filter((x) => x.id !== h.id); draw(); toast(t('Devoir supprimé')); } };
    });
  }
  draw();
}

async function parentView(ctx) {
  const { el } = ctx;
  const child = currentChild();
  if (!child) { el.innerHTML = `<div class="card">${emptyState('users', t('Aucun enfant lié à votre compte'))}</div>`; return; }
  let list = await get('/homework?studentId=' + child.id);
  let tab = 'todo';
  function draw() {
    const today = todayStr();
    const groups = {
      todo: list.filter((h) => h.dueDate >= today && !h.isDone).sort((a, b) => a.dueDate.localeCompare(b.dueDate)),
      done: list.filter((h) => h.isDone),
      past: list.filter((h) => h.dueDate < today && !h.isDone),
    };
    el.innerHTML = `<div>${childChips(() => homeworkPage(ctx))}
      <div class="seg" style="margin-bottom:16px">${[['todo', 'À faire'], ['done', 'Terminés'], ['past', 'Passés']].map(([k, l]) => `<button class="${tab === k ? 'on' : ''}" data-tab="${k}">${t(l)} · ${groups[k].length}</button>`).join('')}</div>
      <div class="stack">${groups[tab].map((h) => hwCard(h, { parent: true })).join('') || `<div class="card">${emptyState('check', tab === 'todo' ? t('Rien à faire, bravo ! 🎉') : t('Aucun devoir'))}</div>`}</div></div>`;
    el.querySelectorAll('[data-tab]').forEach((b) => b.onclick = () => { tab = b.dataset.tab; draw(); });
    el.querySelectorAll('[data-tick]').forEach((b) => b.onclick = async () => {
      const id = b.closest('.hw').dataset.id; const h = list.find((x) => x.id === id);
      try { const r = await post(`/homework/${id}/done`, { studentId: child.id, done: !h.isDone }); h.isDone = r.isDone; if (r.isDone) toast(t('Bravo {name} ! ✅', { name: child.firstName })); draw(); } catch (e) { toastErr(e); }
    });
  }
  draw();
}

async function editor(h, classes, defClass) {
  let files = h ? [...(h.attachments || [])] : [];
  const subjects = [...new Set([...(state.user.subjects || []), ...SUBJECTS])];
  const tomorrow = new Date(Date.now() + 864e5).toISOString().slice(0, 10);
  const drawFiles = (root) => { root.querySelector('#files').innerHTML = files.map((f, i) => `<span class="attach">${icon('clip', 'sm')} ${esc(f.name)} <button type="button" data-rm="${i}" style="border:0;background:none;cursor:pointer">${icon('x', 'sm')}</button></span>`).join('');
    root.querySelectorAll('[data-rm]').forEach((b) => b.onclick = () => { files.splice(+b.dataset.rm, 1); drawFiles(root); }); };
  return modal({
    title: h ? t('Modifier le devoir') : t('Nouveau devoir'),
    body: `<form class="stack" id="hf"><div class="grid g2">
      ${field(t('Classe'), 'classId', { value: h?.classId || defClass || classes[0]?.id, options: classes.map((c) => [c.id, c.name]), attrs: h ? 'disabled' : '' })}
      ${field(t('Matière'), 'subject', { value: h?.subject || subjects[0], options: subjects.map((s) => [s, s]) })}</div>
      ${field(t('Titre'), 'title', { value: h?.title, req: true, ph: t('Ex : Exercices page 42') })}
      ${field(t('Consignes'), 'description', { type: 'textarea', value: h?.description, ph: t('Détaillez le travail à faire…') })}
      ${field(t('À rendre le'), 'dueDate', { type: 'date', value: h?.dueDate || tomorrow, req: true })}
      <div><button type="button" class="btn ghost sm" id="addF">${icon('clip', 'sm')} ${t('Joindre un fichier (photo, PDF)')}</button><div id="files" style="margin-top:6px"></div></div>
    </form>`,
    onMount: (root) => { drawFiles(root); root.querySelector('#addF').onclick = async () => { files = [...files, ...(await pickFiles({ accept: 'image/*,application/pdf', multiple: true }))]; drawFiles(root); }; },
    actions: [{ label: t('Annuler'), cls: 'ghost', value: false }, { label: h ? t('Enregistrer') : t('Publier le devoir'), cls: 'orange', onClick: async (root) => {
      const d = formData(root.querySelector('#hf'));
      const payload = { ...d, attachments: files.map((f) => ({ name: f.name, data: f.data || f.url })) };
      if (h) await put('/homework/' + h.id, payload); else await post('/homework', payload);
      toast(h ? t('Devoir mis à jour') : t('Devoir publié ! Les parents sont notifiés.'));
      return true;
    } }],
  });
}
