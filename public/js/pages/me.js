// Mon profil, notifications, mes enfants
import { state, t, get, post, put, icon, esc, avatar, timeAgo, age, relLabel, roleLabel, toast, toastErr, pickFiles, emptyState, field, formData, logout, setLang, refreshMe } from '../core.js';

export async function profilePage(ctx) {
  const { el, setTitle } = ctx;
  setTitle(t('Mon profil'), roleLabel(state.user.role));
  const u = state.user;
  const parent = u.role === 'parent';
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const nativeApp = !!window.VSApp;
  const standalone = nativeApp || matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  el.innerHTML = `<div class="grid g21" style="align-items:start">
    <div class="stack">
      ${u.mustChangePassword ? `<div class="banner">${icon('key')}<span>${t('Pour sécuriser votre compte, veuillez choisir un nouveau mot de passe personnel.')}</span></div>` : ''}
      <div class="profile-hero"><div class="cover"></div><div class="body">
        <div style="position:relative">${avatar(u, 'xl')}<button class="icon-btn" id="avBtn" style="position:absolute;bottom:0;inset-inline-end:-4px;width:34px;height:34px;border-radius:50%">${icon('camera', 'sm')}</button></div>
        <div class="grow" style="padding-bottom:4px"><span class="badge ${u.relation === 'mother' ? 'orange' : 'navy'}">${parent ? relLabel(u.relation) : roleLabel(u.role)}</span><h2 style="margin-top:6px">${esc(u.name)}</h2><div class="small muted">${esc(u.profession || '')}${u.employer ? ' · ' + esc(u.employer) : ''}</div></div>
      </div></div>
      <form class="card" id="pf"><div class="card-h"><h3>${parent ? t('Mon profil professionnel') : t('Mes informations')}</h3></div>
        <div class="grid g2">
          ${field(t('Prénom'), 'firstName', { value: u.firstName })}
          ${field(t('Nom'), 'lastName', { value: u.lastName })}
          ${field(t('Téléphone mobile'), 'phone', { type: 'tel', value: u.phone })}
          ${field(t('E-mail'), 'email', { type: 'email', value: u.email })}
          ${field(t('Profession'), 'profession', { value: u.profession })}
          ${field(t('Employeur / Société'), 'employer', { value: u.employer })}
          ${field(t('Téléphone professionnel'), 'workPhone', { type: 'tel', value: u.workPhone })}
          ${field(t('Ville'), 'city', { value: u.city })}
          ${field(t('Adresse'), 'address', { value: u.address, full: true })}
        </div>
        <div class="row" style="justify-content:flex-end;margin-top:16px"><button class="btn orange">${icon('check', 'sm')} ${t('Enregistrer')}</button></div>
      </form>
    </div>
    <div class="stack">
      <form class="card" id="pw"><div class="card-h"><h3>${icon('key')} ${t('Mot de passe')}</h3></div>
        <div class="stack">${field(t('Mot de passe actuel'), 'current', { type: 'password' })}${field(t('Nouveau mot de passe'), 'next', { type: 'password', ph: t('6 caractères minimum') })}<button class="btn">${t('Changer le mot de passe')}</button></div></form>
      <div class="card"><div class="card-h"><h3>${icon('smartphone')} ${t("Application mobile")}</h3></div>
        <p class="small muted" style="margin-top:0">${t('Installez Valley School sur votre téléphone pour un accès rapide et les notifications.')}</p>
        ${standalone ? `<span class="badge green">${icon('check', 'sm')} ${t('Application installée')}</span>${nativeApp ? `<button class="btn xs ghost" id="srv" style="margin-inline-start:8px">${icon('globe', 'sm')} ${t('Adresse du serveur')}</button>` : ''}` : isIOS
          ? `<div class="small" style="padding:12px;border-radius:12px;background:var(--bg)">🍎 ${t('Sur iPhone : touchez')} <b>${t('Partager')}</b> ⬆️ ${t('puis')} <b>${t("« Sur l'écran d'accueil »")}</b>.</div>`
          : `<button class="btn orange block" id="inst">${icon('download', 'sm')} ${t("Installer l'application")}</button><div class="xs muted" style="margin-top:8px">${t('Android : menu ⋮ → « Installer l’application » si le bouton ne réagit pas.')}</div>`}
      </div>
      <div class="card"><div class="card-h"><h3>${icon('globe')} ${t('Langue')}</h3></div>
        <div class="seg"><button class="${state.lang === 'fr' ? 'on' : ''}" data-l="fr">Français</button><button class="${state.lang === 'ar' ? 'on' : ''}" data-l="ar">العربية</button></div></div>
      <button class="btn danger block" id="out">${icon('logout', 'sm')} ${t('Se déconnecter')}</button>
      <p class="center xs muted">Valley School · ${esc(state.school.phone)} · ${esc(state.school.email)}</p>
    </div>
  </div>`;
  el.querySelector('#avBtn').onclick = async () => { const f = await pickFiles(); if (!f[0]) return; try { await put('/me', { avatar: f[0].data }); await refreshMe(); toast(t('Photo mise à jour')); location.reload(); } catch (e) { toastErr(e); } };
  el.querySelector('#pf').onsubmit = async (e) => { e.preventDefault(); try { await put('/me', formData(e.target)); await refreshMe(); toast(t('Profil enregistré')); } catch (err) { toastErr(err); } };
  el.querySelector('#pw').onsubmit = async (e) => { e.preventDefault(); try { await put('/me/password', formData(e.target)); e.target.reset(); await refreshMe(); toast(t('Mot de passe modifié')); } catch (err) { toastErr(err); } };
  el.querySelector('#out').onclick = () => logout();
  el.querySelectorAll('[data-l]').forEach((b) => b.onclick = () => { setLang(b.dataset.l); location.reload(); });
  const srv = el.querySelector('#srv');
  if (srv) srv.onclick = () => { const u = prompt(t('Adresse du serveur'), window.VSApp.getServer()); if (u) window.VSApp.setServer(u); };
  const inst = el.querySelector('#inst');
  if (inst) inst.onclick = async () => { const p = window.__installPrompt; if (!p) return toast(t('Utilisez le menu du navigateur → Installer'), 'err'); p.prompt(); await p.userChoice; window.__installPrompt = null; };
}

export async function notificationsPage(ctx) {
  const { el, setTitle, refreshBadges } = ctx;
  setTitle(t('Notifications'));
  const list = await get('/notifications');
  el.innerHTML = `<div class="card" style="max-width:720px;margin:0 auto;padding:10px">
    ${list.length ? `<div class="row between" style="padding:6px 10px 10px"><b>${list.filter((n) => !n.read).length} ${t('non lue(s)')}</b><button class="btn xs ghost" id="ra">${icon('check', 'sm')} ${t('Tout marquer comme lu')}</button></div>` : ''}
    ${list.map((n) => `<a class="notif ${n.read ? '' : 'unread'}" href="${esc(n.link || '#/home')}"><div class="ic">${{ homework: '📚', absence: '⚠️', activity: '📢', comment: '💬', registration: '📝', justification: '📎', welcome: '🎓' }[n.type] || '🔔'}</div>
      <div class="grow"><b>${esc(n.title)}</b><div class="small muted">${esc(n.body || '')}</div><div class="xs muted" style="margin-top:4px">${timeAgo(n.createdAt)}</div></div></a>`).join('') || emptyState('bell', t('Aucune notification'))}
  </div>`;
  const ra = el.querySelector('#ra');
  const markAll = async () => { await post('/notifications/read-all'); state.unread = 0; refreshBadges(); };
  if (ra) ra.onclick = async () => { await markAll(); notificationsPage(ctx); };
  if (list.some((n) => !n.read)) setTimeout(markAll, 2500);
}

export async function childrenPage({ el, setTitle }) {
  setTitle(t('Mes enfants'), t('{n} enfant(s) scolarisé(s)', { n: state.children.length }));
  el.innerHTML = `<div class="grid g2">${state.children.map((c) => `<a class="card" href="#/child/${c.id}" style="padding:0;overflow:hidden">
    <div style="height:70px;background:linear-gradient(120deg,var(--navy),var(--navy-2) 60%,var(--orange))"></div>
    <div style="padding:0 18px 18px;margin-top:-34px"><div class="row" style="align-items:flex-end">${avatar(c, 'xl')}<span class="badge navy" style="margin-inline-start:auto">${esc(c.className || '')}</span></div>
      <h3 style="font-size:19px;font-weight:800;margin-top:10px">${esc(c.name)}</h3><div class="small muted">${t(c.level || '')} · ${age(c.birthDate)}</div>
      <div class="grid g2" style="gap:8px;margin-top:14px">
        <div class="small" style="padding:10px;border-radius:12px;background:var(--blue-soft)"><b>👨 ${t('Père')}</b><div class="ellipsis">${esc(c.father?.name || '—')}</div></div>
        <div class="small" style="padding:10px;border-radius:12px;background:var(--orange-soft)"><b>👩 ${t('Mère')}</b><div class="ellipsis">${esc(c.mother?.name || '—')}</div></div>
      </div></div></a>`).join('') || `<div class="card">${emptyState('users', t('Aucun enfant lié à votre compte'))}</div>`}</div>`;
}
