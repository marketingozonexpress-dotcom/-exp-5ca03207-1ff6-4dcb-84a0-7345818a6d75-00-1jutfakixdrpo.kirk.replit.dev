// Noyau : API, état, traduction, composants d'interface
import { AR } from './i18n.js';

const CFG = window.VS_CONFIG || {};
export const API_BASE = (CFG.apiBase || '').replace(/\/$/, '');

/* ---------------- état ---------------- */
export const state = {
  token: localStorage.getItem('vs_token'),
  user: null, school: null, children: [], classes: [], unread: 0,
  lang: localStorage.getItem('vs_lang') || 'fr',
  childId: localStorage.getItem('vs_child') || null,
};
export function setChild(id) { state.childId = id; localStorage.setItem('vs_child', id); }
export function currentChild() {
  return state.children.find((c) => c.id === state.childId) || state.children[0] || null;
}

/* ---------------- i18n ---------------- */
export const t = (s, vars) => {
  let out = state.lang === 'ar' && AR[s] ? AR[s] : s;
  if (vars) Object.entries(vars).forEach(([k, v]) => { out = out.replaceAll(`{${k}}`, v); });
  return out;
};
export function applyLang() {
  document.documentElement.lang = state.lang;
  document.documentElement.dir = state.lang === 'ar' ? 'rtl' : 'ltr';
}
export function setLang(l) { state.lang = l; localStorage.setItem('vs_lang', l); applyLang(); }

/* ---------------- API ---------------- */
export async function api(path, { method = 'GET', body, auth = true } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (auth && state.token) headers.Authorization = `Bearer ${state.token}`;
  let res;
  try {
    res = await fetch(API_BASE + '/api' + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  } catch (e) {
    throw new Error(t('Connexion impossible. Vérifiez votre réseau.'));
  }
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && auth) { logout(true); throw new Error(data.error || 'Session expirée'); }
  if (!res.ok) throw new Error(data.error || 'Erreur');
  return data;
}
export const get = (p) => api(p);
export const post = (p, body) => api(p, { method: 'POST', body: body || {} });
export const put = (p, body) => api(p, { method: 'PUT', body });
export const del = (p) => api(p, { method: 'DELETE' });

export function logout(silent) {
  localStorage.removeItem('vs_token');
  state.token = null; state.user = null; state.children = [];
  if (!silent) toast(t('À bientôt 👋'));
  location.hash = '#/login';
}

export async function refreshMe() {
  const me = await get('/me');
  state.user = me.user; state.school = me.school; state.children = me.children || []; state.classes = me.classes || []; state.unread = me.unread || 0;
  if (state.user.role === 'parent' && !state.children.find((c) => c.id === state.childId) && state.children[0]) setChild(state.children[0].id);
  return me;
}

/* ---------------- helpers ---------------- */
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const todayStr = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
const locale = () => (state.lang === 'ar' ? 'ar-MA' : 'fr-FR');
export function fmtDate(d, opts = { day: 'numeric', month: 'long', year: 'numeric' }) {
  if (!d) return '—';
  const date = d.length === 10 ? new Date(d + 'T12:00:00') : new Date(d);
  return date.toLocaleDateString(locale(), opts);
}
export const fmtShort = (d) => fmtDate(d, { weekday: 'short', day: 'numeric', month: 'short' });
export function timeAgo(iso) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return t("à l'instant");
  if (s < 3600) return t('il y a {n} min', { n: Math.floor(s / 60) });
  if (s < 86400) return t('il y a {n} h', { n: Math.floor(s / 3600) });
  if (s < 86400 * 7) return t('il y a {n} j', { n: Math.floor(s / 86400) });
  return fmtDate(iso, { day: 'numeric', month: 'short' });
}
export function dueLabel(d) {
  const diff = Math.round((new Date(d + 'T12:00:00') - new Date(todayStr() + 'T12:00:00')) / 864e5);
  if (diff === 0) return { text: t("Pour aujourd'hui"), cls: 'red' };
  if (diff === 1) return { text: t('Pour demain'), cls: 'orange' };
  if (diff > 1 && diff < 7) return { text: t('Dans {n} jours', { n: diff }), cls: 'navy' };
  if (diff < 0) return { text: t('Échu'), cls: '' };
  return { text: fmtDate(d, { day: 'numeric', month: 'short' }), cls: 'navy' };
}
export function age(birth) {
  if (!birth) return '';
  const b = new Date(birth); const n = new Date();
  let a = n.getFullYear() - b.getFullYear();
  if (n < new Date(n.getFullYear(), b.getMonth(), b.getDate())) a--;
  return t('{n} ans', { n: a });
}
export const initials = (name) => (name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
const AV_COLORS = ['', 'o', 'g', 'p'];
export function avatar(person, size = '') {
  if (!person) return `<div class="av ${size}">?</div>`;
  const name = person.name || `${person.firstName || ''} ${person.lastName || ''}`;
  const src = person.photo || person.avatar;
  if (src) return `<img class="av ${size}" src="${esc(API_BASE + src)}" alt="">`;
  const c = AV_COLORS[(name.charCodeAt(0) + name.length) % 4];
  return `<div class="av ${size} ${c}">${esc(initials(name))}</div>`;
}
export const fileUrl = (u) => (u && u.startsWith('/') ? API_BASE + u : u);
export const roleLabel = (r) => ({ admin: t('Administration'), teacher: t('Enseignant(e)'), parent: t('Parent') }[r] || r);
export const relLabel = (r) => ({ father: t('Père'), mother: t('Mère'), guardian: t('Tuteur') }[r] || '');
const SUBJ_COLORS = { 'Mathématiques': '#00264A', 'Français': '#DB793C', 'Arabe': '#2A8C77', 'Sciences': '#3C7BC4', 'Anglais': '#8358C2', 'Éveil': '#E39A1B', 'Éducation islamique': '#1F8A5B', 'Histoire-Géo': '#A34A6B', 'Physique-Chimie': '#2E5E9A', 'SVT': '#4C9A2A', 'Informatique': '#475569' };
export const subjColor = (s) => SUBJ_COLORS[s] || '#123F6E';

/* ---------------- icônes (style Lucide) ---------------- */
const P = {
  home: '<path d="m3 10 9-7 9 7v10a2 2 0 0 1-2 2h-4v-7H9v7H5a2 2 0 0 1-2-2z"/>',
  feed: '<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21"/>',
  book: '<path d="M4 19.5V5a2 2 0 0 1 2-2h14v15H6.5a2.5 2.5 0 0 0 0 5H20"/><path d="M8 7h8M8 11h6"/>',
  absent: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18M10 14l4 4M14 14l-4 4"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/>',
  school: '<path d="M14 22v-4a2 2 0 1 0-4 0v4"/><path d="m18 10 4 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-8l4-2"/><path d="M18 5v17M6 5v17"/><path d="m4 6 8-4 8 4"/><circle cx="12" cy="9" r="2"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  checklist: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="m8 10 2 2 4-4M8 16h8"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  heart: '<path d="M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.8 0-3 .5-4.5 2-1.5-1.5-2.7-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7z"/>',
  msg: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  camera: '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3z"/><circle cx="12" cy="13" r="3"/>',
  chevron: '<path d="m9 18 6-6-6-6"/>',
  back: '<path d="m15 18-6-6 6-6"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/>',
  mail: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-10 6L2 7"/>',
  brief: '<rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>',
  building: '<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M9 22v-4h6v4M8 6h.01M16 6h.01M12 6h.01M12 10h.01M12 14h.01M16 10h.01M16 14h.01M8 10h.01M8 14h.01"/>',
  pin: '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  trash: '<path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  key: '<circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6M15.5 7.5l3 3L22 7l-3-3"/>',
  file: '<path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5z"/><path d="M14 2v6h6"/>',
  clip: '<path d="m21.4 11-9.2 9.2a6 6 0 0 1-8.5-8.5l9.2-9.2a4 4 0 0 1 5.7 5.7l-9.2 9.2a2 2 0 0 1-2.8-2.8l8.5-8.5"/>',
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  alert: '<circle cx="12" cy="12" r="10"/><path d="M12 8v4M12 16h.01"/>',
  inbox: '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.5 5.1 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.5-6.9A2 2 0 0 0 16.8 4H7.2a2 2 0 0 0-1.7 1.1"/>',
  globe: '<circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15 15 0 0 1 0 20 15 15 0 0 1 0-20"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/>',
  send: '<path d="m22 2-7 20-4-9-9-4z"/><path d="M22 2 11 13"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10"/>',
  heartPulse: '<path d="M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.8 0-3 .5-4.5 2-1.5-1.5-2.7-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7z"/><path d="M3.2 12H9l.5-1 2 4.5 2-7 1.5 3.5h5.3"/>',
  sparkle: '<path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3z"/>',
  wa: '<path d="M3 21l1.7-5A9 9 0 1 1 8 19.3z"/><path d="M9 10a.5.5 0 0 0 1 0V9a.5.5 0 0 0-1 0v1a5 5 0 0 0 5 5h1a.5.5 0 0 0 0-1h-1a.5.5 0 0 0 0 1"/>',
  copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  smartphone: '<rect x="5" y="2" width="14" height="20" rx="2"/><path d="M12 18h.01"/>',
  pinned: '<path d="M12 17v5M9 10.8a2 2 0 0 1-1.1 1.8l-1.8.9A2 2 0 0 0 5 15.2V17h14v-1.8a2 2 0 0 0-1.1-1.8l-1.8-.9a2 2 0 0 1-1.1-1.8V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/>',
};
export const icon = (name, cls = '') => `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true">${P[name] || ''}</svg>`;

/* ---------------- toast ---------------- */
export function toast(msg, type = 'ok') {
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.innerHTML = `${icon(type === 'err' ? 'alert' : 'check')}<span>${esc(msg)}</span>`;
  $('#toasts').appendChild(el);
  setTimeout(() => { el.style.transition = '.3s'; el.style.opacity = '0'; el.style.transform = 'translateY(-8px)'; }, 2800);
  setTimeout(() => el.remove(), 3200);
}
export const toastErr = (e) => toast(e.message || String(e), 'err');

/* ---------------- modal ---------------- */
export function modal({ title, body, actions = [], wide = false, onMount }) {
  return new Promise((resolve) => {
    const bg = document.createElement('div');
    bg.className = 'modal-bg';
    bg.innerHTML = `<div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true">
      <div class="modal-h"><h3 class="grow">${title}</h3><button class="icon-btn" data-close aria-label="${t('Fermer')}">${icon('x')}</button></div>
      <div class="modal-b">${body}</div>
      ${actions.length ? `<div class="modal-f">${actions.map((a, i) => `<button class="btn ${a.cls || ''}" data-act="${i}">${a.label}</button>`).join('')}</div>` : ''}
    </div>`;
    const close = (v) => { bg.remove(); document.removeEventListener('keydown', onKey); resolve(v); };
    const onKey = (e) => { if (e.key === 'Escape') close(null); };
    document.addEventListener('keydown', onKey);
    bg.addEventListener('click', (e) => { if (e.target === bg || e.target.closest('[data-close]')) close(null); });
    const root = bg.querySelector('.modal');
    actions.forEach((a, i) => {
      root.querySelector(`[data-act="${i}"]`).addEventListener('click', async (e) => {
        if (!a.onClick) return close(a.value ?? i);
        const btn = e.currentTarget; btn.disabled = true;
        try { const r = await a.onClick(root); if (r !== false) close(r ?? true); } catch (err) { toastErr(err); } finally { btn.disabled = false; }
      });
    });
    document.body.appendChild(bg);
    if (onMount) onMount(root, close);
    const first = root.querySelector('input,textarea,select'); if (first && window.innerWidth > 700) first.focus();
  });
}
export const confirmBox = (text, okLabel = t('Confirmer'), cls = 'orange') =>
  modal({ title: t('Confirmation'), body: `<p style="margin:0">${text}</p>`, actions: [{ label: t('Annuler'), cls: 'ghost', value: false }, { label: okLabel, cls, value: true }] });

export function showCredentials(creds, title = t('Identifiants de connexion')) {
  if (!creds || !creds.length) return;
  const url = location.origin;
  const body = `<p class="muted small" style="margin-top:0">${t('Transmettez ces identifiants aux parents. Ils devront changer leur mot de passe à la première connexion.')}</p>
    ${creds.map((c, i) => {
      const msg = `Valley School — ${t('Votre espace parent')}\n${c.name}\n${t('Identifiant')} : ${c.login}\n${t('Mot de passe')} : ${c.password}\n${url}`;
      return `<div class="cred"><div class="row between"><b>${esc(c.name)}</b>${c.relation ? `<span class="badge ${c.relation === 'mother' ? 'orange' : 'navy'}">${relLabel(c.relation)}</span>` : ''}</div>
      <div class="small" style="margin-top:8px">${t('Identifiant')} : <code>${esc(c.login)}</code></div>
      <div class="small" style="margin-top:6px">${t('Mot de passe')} : <code>${esc(c.password)}</code></div>
      <div class="row" style="margin-top:10px"><button class="btn xs ghost" data-copy="${i}">${icon('copy', 'sm')} ${t('Copier')}</button>
      <a class="btn xs success" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(msg)}">${icon('wa', 'sm')} WhatsApp</a></div>
      <textarea class="hide" data-msg="${i}">${esc(msg)}</textarea></div>`;
    }).join('')}`;
  return modal({
    title, body, actions: [{ label: t('Terminé'), cls: 'orange' }],
    onMount: (root) => root.querySelectorAll('[data-copy]').forEach((b) => b.addEventListener('click', () => {
      navigator.clipboard?.writeText(root.querySelector(`[data-msg="${b.dataset.copy}"]`).value).then(() => toast(t('Copié !')));
    })),
  });
}

export function lightbox(src) {
  const el = document.createElement('div');
  el.className = 'lightbox'; el.innerHTML = `<img src="${esc(src)}" alt="">`;
  el.addEventListener('click', () => el.remove());
  document.body.appendChild(el);
}

/* ---------------- fichiers / images ---------------- */
export function pickFiles({ accept = 'image/*', multiple = false } = {}) {
  return new Promise((resolve) => {
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = accept; inp.multiple = multiple;
    inp.onchange = async () => {
      const out = [];
      for (const f of [...inp.files].slice(0, 10)) out.push({ name: f.name, data: await fileToData(f) });
      resolve(out);
    };
    inp.click();
  });
}
export function fileToData(file, max = 1600) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = () => {
      if (!file.type.startsWith('image/') || file.type === 'image/gif') return resolve(reader.result);
      const img = new Image();
      img.onload = () => {
        const s = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL('image/jpeg', 0.84));
      };
      img.onerror = () => resolve(reader.result);
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

/* ---------------- formulaires ---------------- */
export function formData(root) {
  const o = {};
  root.querySelectorAll('[name]').forEach((el) => {
    const keys = el.name.split('.');
    let target = o;
    keys.slice(0, -1).forEach((k) => { target = target[k] = target[k] || {}; });
    const k = keys[keys.length - 1];
    if (el.type === 'checkbox') target[k] = el.checked;
    else if (el.multiple) target[k] = [...el.selectedOptions].map((x) => x.value);
    else target[k] = el.value.trim();
  });
  return o;
}
export const field = (label, name, { type = 'text', value = '', req = false, ph = '', attrs = '', options, full = false } = {}) => {
  let input;
  if (options) {
    input = `<select class="input" name="${name}" ${attrs}>${options.map((o) => { const [v, l] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}" ${String(v) === String(value) ? 'selected' : ''}>${esc(l)}</option>`; }).join('')}</select>`;
  } else if (type === 'textarea') {
    input = `<textarea class="input" name="${name}" placeholder="${esc(ph)}" ${attrs}>${esc(value)}</textarea>`;
  } else {
    input = `<input class="input" type="${type}" name="${name}" value="${esc(value)}" placeholder="${esc(ph)}" ${req ? 'required' : ''} ${attrs}>`;
  }
  return `<div class="field" ${full ? 'style="grid-column:1/-1"' : ''}><label>${label}${req ? ' <span class="req">*</span>' : ''}</label>${input}</div>`;
};
export const emptyState = (ic, title, text = '') => `<div class="empty"><div class="ill">${icon(ic, 'lg')}</div><b>${title}</b>${text ? `<div class="small" style="margin-top:4px">${text}</div>` : ''}</div>`;
