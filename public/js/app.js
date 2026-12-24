// Point d'entrée : préchargeur, routeur, coque de l'application
import { state, t, applyLang, setLang, refreshMe, icon, esc, avatar, $, $$, logout, get, roleLabel, modal, backend, toastErr, lightbox } from './core.js';
import { loginPage, registerPage, setupPage, configPage } from './pages/auth.js';
import { homePage } from './pages/home.js';
import { feedPage } from './pages/feed.js';
import { homeworkPage } from './pages/homework.js';
import { absencesPage, attendancePage } from './pages/absences.js';
import { studentsPage, studentPage, studentFormPage, classesPage, classPage, staffPage, parentsPage, registrationsPage } from './pages/people.js';
import { profilePage, notificationsPage, childrenPage } from './pages/me.js';

applyLang();

/* ---------------- navigation par rôle ---------------- */
const NAV = {
  parent: [
    { h: '#/home', i: 'home', l: 'Accueil' },
    { h: '#/feed', i: 'feed', l: 'Activités' },
    { h: '#/homework', i: 'book', l: 'Devoirs' },
    { h: '#/absences', i: 'absent', l: 'Absences' },
    { h: '#/children', i: 'users', l: 'Mes enfants' },
  ],
  teacher: [
    { h: '#/home', i: 'home', l: 'Accueil' },
    { h: '#/attendance', i: 'checklist', l: 'Appel' },
    { h: '#/homework', i: 'book', l: 'Devoirs' },
    { h: '#/feed', i: 'feed', l: 'Activités' },
    { h: '#/classes', i: 'school', l: 'Mes classes' },
    { h: '#/absences', i: 'absent', l: 'Absences', desk: true },
  ],
  admin: [
    { h: '#/home', i: 'grid', l: 'Tableau de bord', short: 'Accueil' },
    { h: '#/registrations', i: 'inbox', l: 'Inscriptions', pill: 'reg' },
    { h: '#/students', i: 'users', l: 'Élèves' },
    { h: '#/absences', i: 'absent', l: 'Absences' },
    { h: '#/more', i: 'menu', l: 'Plus', mob: true },
    { h: '#/classes', i: 'school', l: 'Classes', desk: true, sec: 'Organisation' },
    { h: '#/staff', i: 'brief', l: 'Enseignants', desk: true },
    { h: '#/parents', i: 'user', l: 'Parents', desk: true },
    { h: '#/attendance', i: 'checklist', l: 'Appel', desk: true, sec: 'Vie scolaire' },
    { h: '#/homework', i: 'book', l: 'Devoirs', desk: true },
    { h: '#/feed', i: 'feed', l: 'Activités', desk: true },
  ],
};

const ROUTES = [
  [/^#\/home$/, homePage],
  [/^#\/feed(?:\/([\w]+))?$/, feedPage],
  [/^#\/homework$/, homeworkPage],
  [/^#\/absences$/, absencesPage],
  [/^#\/attendance$/, attendancePage, ['teacher', 'admin']],
  [/^#\/children$/, childrenPage, ['parent']],
  [/^#\/child\/([\w]+)$/, studentPage],
  [/^#\/students$/, studentsPage, ['admin']],
  [/^#\/student\/new$/, studentFormPage, ['admin']],
  [/^#\/student\/([\w]+)\/edit$/, studentFormPage, ['admin']],
  [/^#\/student\/([\w]+)$/, studentPage],
  [/^#\/classes$/, classesPage, ['teacher', 'admin']],
  [/^#\/class\/([\w]+)$/, classPage, ['teacher', 'admin']],
  [/^#\/staff$/, staffPage, ['admin']],
  [/^#\/parents$/, parentsPage, ['admin']],
  [/^#\/registrations$/, registrationsPage, ['admin']],
  [/^#\/profile$/, profilePage],
  [/^#\/notifications$/, notificationsPage],
  [/^#\/more$/, morePage, ['admin']],
];

let regPending = 0;

function shell() {
  const u = state.user;
  const items = NAV[u.role];
  const desk = items.filter((x) => !x.mob);
  const mob = items.filter((x) => !x.desk).slice(0, 5);
  $('#app').innerHTML = `
  <div class="shell">
    <aside class="side">
      <a class="side-brand" href="#/home"><img src="img/logo.png" alt="Valley School"><div><b>VALLEY SCHOOL</b><small>${t('Maternelle · Primaire · Collège · Lycée')}</small></div></a>
      <nav>${desk.map((x) => `${x.sec ? `<div class="nav-label">${t(x.sec)}</div>` : ''}<a class="nav-item" href="${x.h}">${icon(x.i)}<span>${t(x.l)}</span>${x.pill ? '<span class="pill hide" data-pill="reg"></span>' : ''}</a>`).join('')}</nav>
      <div class="side-foot">
        <a class="side-user" href="#/profile">${avatar(u, 'sm')}<div class="grow"><div class="ellipsis" style="font-weight:700;font-size:14px">${esc(u.name)}</div><div class="xs" style="color:rgba(255,255,255,.55)">${roleLabel(u.role)}</div></div>${icon('chevron', 'sm flip')}</a>
      </div>
    </aside>
    <div class="main">
      <header class="topbar">
        <img class="mobile-brand" src="img/logo.png" alt="">
        <div class="grow"><h1 id="pageTitle"></h1><div class="sub" id="pageSub"></div></div>
        <div class="top-actions">
          <button class="icon-btn lang-btn" id="langBtn" title="Langue">${state.lang === 'ar' ? 'FR' : 'ع'}</button>
          <a class="icon-btn" href="#/notifications" title="${t('Notifications')}">${icon('bell')}<span class="dot hide" id="bellDot"></span></a>
          <a class="icon-btn mob-only" href="#/profile" style="padding:0;overflow:hidden" id="topAvatar">${avatar(u, 'sm')}</a>
        </div>
      </header>
      <main class="content" id="view"></main>
    </div>
    <nav class="bottom-nav">${mob.map((x) => `<a href="${x.h}">${icon(x.i)}<span>${t(x.short || x.l)}</span>${x.pill ? '<span class="pill hide" data-pill="reg"></span>' : ''}</a>`).join('')}</nav>
  </div>`;
  $('#langBtn').onclick = () => { setLang(state.lang === 'ar' ? 'fr' : 'ar'); shell(); route(); };
  const topAv = $('#topAvatar');
  const mq = matchMedia('(max-width:960px)');
  const syncAv = () => { topAv.style.display = mq.matches ? '' : 'none'; };
  mq.addEventListener('change', syncAv); syncAv();
  updateBadges();
}

function updateBadges() {
  const dot = $('#bellDot');
  if (dot) { dot.textContent = state.unread > 9 ? '9+' : state.unread; dot.classList.toggle('hide', !state.unread); }
  $$('[data-pill="reg"]').forEach((p) => { p.textContent = regPending; p.classList.toggle('hide', !regPending); });
}

export function setTitle(title, sub = '') {
  const h = $('#pageTitle'); if (h) h.textContent = title;
  const s = $('#pageSub'); if (s) s.textContent = sub;
  document.title = `${title} · Valley School`;
}

async function route() {
  const hash = location.hash || '#/home';
  // pages publiques
  if (!backend.configured) return configPage($('#app'));
  if (hash.startsWith('#/register')) return registerPage($('#app'));
  if (!state.token && hash === '#/setup') return setupPage($('#app'), onLogin);
  if (!state.token) { if (hash !== '#/login') history.replaceState(null, '', '#/login'); return loginPage($('#app'), onLogin); }
  if (hash === '#/login') { location.hash = '#/home'; return; }
  if (!state.user) {
    try { await refreshMe(); } catch (e) { return; }
    shell();
  } else if (!$('#view')) shell();

  const view = $('#view');
  $$('.nav-item, .bottom-nav a').forEach((a) => {
    const h = a.getAttribute('href');
    a.classList.toggle('active', hash === h || (h !== '#/home' && hash.startsWith(h.replace(/s$/, ''))) || (h === '#/children' && hash.startsWith('#/child/')) || (h === '#/students' && hash.startsWith('#/student')) || (h === '#/classes' && hash.startsWith('#/class/')));
  });
  let match = null;
  for (const [re, fn, roles] of ROUTES) {
    const m = hash.match(re);
    if (m && (!roles || roles.includes(state.user.role))) { match = [fn, m.slice(1)]; break; }
  }
  if (!match) { location.hash = '#/home'; return; }
  view.innerHTML = `<div class="stack"><div class="skeleton" style="height:140px"></div><div class="skeleton" style="height:90px"></div><div class="skeleton" style="height:90px"></div></div>`;
  window.scrollTo(0, 0);
  try {
    await match[0]({ el: view, params: match[1], setTitle, refreshBadges: pollBadges });
    view.firstElementChild?.classList.add('fade-in');
  } catch (e) {
    console.error(e);
    view.innerHTML = `<div class="card empty"><div class="ill">${icon('alert', 'lg')}</div><b>${esc(e.message)}</b><div style="margin-top:14px"><button class="btn sm ghost" onclick="location.reload()">${t('Réessayer')}</button></div></div>`;
  }
}

function morePage({ el, setTitle: st }) {
  st(t('Plus'));
  const items = NAV.admin.filter((x) => x.desk);
  el.innerHTML = `<div class="grid g2">${items.map((x) => `<a class="card row" href="${x.h}" style="padding:16px"><div class="stat" style="padding:0;border:0;box-shadow:none"><div class="ic">${icon(x.i)}</div></div><b class="grow">${t(x.l)}</b>${icon('chevron', 'sm flip')}</a>`).join('')}
    <a class="card row" href="#/profile" style="padding:16px"><div class="stat orange" style="padding:0;border:0;box-shadow:none"><div class="ic">${icon('user')}</div></div><b class="grow">${t('Mon profil')}</b>${icon('chevron', 'sm flip')}</a></div>`;
}

async function pollBadges() {
  if (!state.token || !state.user) return;
  try {
    const me = await get('/me');
    state.unread = me.unread || 0; state.user = me.user; state.children = me.children || state.children;
    if (state.user.role === 'admin') { const s = await get('/stats'); regPending = s.pendingRegistrations; }
    updateBadges();
  } catch (_) { /* hors ligne */ }
}

async function onLogin() {
  state.user = null;
  await refreshMe();
  shell();
  location.hash = '#/home';
  route();
  pollBadges();
  if (state.user.mustChangePassword) {
    modal({ title: t('Bienvenue 👋'), body: `<p style="margin:0">${t('Pour sécuriser votre compte, veuillez choisir un nouveau mot de passe personnel.')}</p>`, actions: [{ label: t('Plus tard'), cls: 'ghost', value: false }, { label: t('Changer maintenant'), cls: 'orange', value: true }] })
      .then((ok) => { if (ok) location.hash = '#/profile'; });
  }
}

/* ---------------- démarrage ---------------- */
function hidePreloader() {
  const pl = $('#preloader'); if (!pl) return;
  const wait = Math.max(0, 2600 - (Date.now() - (window.__plStart || 0)));
  setTimeout(() => { pl.classList.add('done'); setTimeout(() => pl.remove(), 700); }, wait);
}

window.addEventListener('hashchange', route);
// Fichiers stockés dans Firestore : ouverture à la demande
document.addEventListener('click', (e) => {
  const a = e.target.closest && e.target.closest('a[href^="#file:"]');
  if (!a) return;
  e.preventDefault();
  backend.openFile(a.getAttribute('href').slice(6)).catch(toastErr);
});

(async () => {
  try {
    if (backend.configured) {
      const u = await backend.currentUser();
      if (u) state.token = 'firebase';
      else if (!(location.hash || '').startsWith('#/register')) {
        const st = await backend.setupStatus().catch(() => ({ done: true }));
        if (!st.done) history.replaceState(null, '', '#/setup');
      }
    }
    await route();
  } finally { hidePreloader(); }
  if (state.user) pollBadges();
  setInterval(pollBadges, 60000);
})();

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); window.__installPrompt = e; });
export { logout };
