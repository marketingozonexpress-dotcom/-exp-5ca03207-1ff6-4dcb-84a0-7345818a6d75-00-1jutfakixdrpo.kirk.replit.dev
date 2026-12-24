// Tableaux de bord : parent, enseignant, direction
import { backend, toast, toastErr, state, t, get, icon, esc, avatar, fmtDate, fmtShort, timeAgo, dueLabel, subjColor, currentChild, setChild, emptyState, todayStr } from '../core.js';

const hello = () => { const h = new Date().getHours(); return h < 12 ? t('Bonjour') : h < 18 ? t('Bon après-midi') : t('Bonsoir'); };

export function childChips(onPick) {
  if (state.children.length < 2) return '';
  const cur = currentChild();
  setTimeout(() => document.querySelectorAll('[data-child]').forEach((b) => b.addEventListener('click', () => { setChild(b.dataset.child); onPick(); })));
  return `<div class="chips" style="margin-bottom:16px">${state.children.map((c) => `<button class="chip ${c.id === cur.id ? 'on' : ''}" data-child="${c.id}">${avatar(c, 'sm')}${esc(c.firstName)}</button>`).join('')}</div>`;
}

export const postMini = (a) => `<a class="li click" href="#/feed/${a.id}">
  <div style="width:46px;height:46px;border-radius:14px;flex:none;overflow:hidden;display:grid;place-items:center;background:${a.type === 'announcement' ? 'var(--orange-soft)' : 'var(--blue-soft)'};font-size:20px">${a.images && a.images[0] ? `<img src="${esc(a.images[0])}" style="width:100%;height:100%;object-fit:cover">` : { activity: '📸', announcement: '📢', event: '📅' }[a.type]}</div>
  <div class="grow"><div class="t ellipsis">${esc(a.title)}</div><div class="s">${esc(a.audienceName)} · ${timeAgo(a.createdAt)}</div></div>${icon('chevron', 'sm flip')}</a>`;

export const hwMini = (h) => { const d = dueLabel(h.dueDate); return `<a class="li click" href="#/homework">
  <div class="hw" style="padding:0;border:0;box-shadow:none;background:none"><div class="subj" style="background:${subjColor(h.subject)}">${esc((h.subject || h.title)[0])}</div></div>
  <div class="grow"><div class="t ellipsis">${esc(h.title)}</div><div class="s">${esc(h.subject)}${h.className && state.user.role !== 'parent' ? ' · ' + esc(h.className) : ''}</div></div>
  <span class="badge ${h.isDone ? 'green' : d.cls}">${h.isDone ? t('Fait') : d.text}</span></a>`; };

export async function homePage(ctx) {
  const r = state.user.role;
  if (r === 'parent') return parentHome(ctx);
  if (r === 'teacher') return teacherHome(ctx);
  return adminHome(ctx);
}

async function parentHome(ctx) {
  const { el, setTitle } = ctx;
  setTitle(`${hello()}, ${state.user.firstName}`, t('Espace parent'));
  const child = currentChild();
  if (!child) { el.innerHTML = `<div class="card">${emptyState('users', t('Aucun enfant lié à votre compte'), t("Contactez l'administration de l'école."))}</div>`; return; }
  const [detail, hw, feed] = await Promise.all([get('/students/' + child.id), get('/homework?studentId=' + child.id), get('/activities')]);
  const upcoming = hw.filter((h) => h.dueDate >= todayStr()).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const s = detail.stats;
  el.innerHTML = `<div>
    ${childChips(() => homePage(ctx))}
    <div class="hero">
      <div class="row" style="gap:16px;align-items:center">
        ${avatar(child, 'lg')}
        <div class="grow"><div class="kicker">${t(child.level || '')} · ${t('Année')} ${esc(state.school.year)}</div><h2>${esc(child.name)}</h2><div class="muted">${esc(child.className || '')} · ${age(child.birthDate)}</div></div>
        <a class="btn sm ghost" href="#/child/${child.id}" style="background:rgba(255,255,255,.1);color:#fff;border-color:rgba(255,255,255,.2)">${t('Fiche')} ${icon('chevron', 'sm flip')}</a>
      </div>
      <div class="grid g4" style="margin-top:20px;gap:10px">
        <div class="stat"><div class="ic">${icon('book', 'sm')}</div><div class="v">${s.homeworkPending}</div><div class="l">${t('Devoirs à faire')}</div></div>
        <div class="stat"><div class="ic">${icon('absent', 'sm')}</div><div class="v">${s.absences}</div><div class="l">${t('Absences')}</div></div>
        <div class="stat"><div class="ic">${icon('clock', 'sm')}</div><div class="v">${s.late}</div><div class="l">${t('Retards')}</div></div>
        <div class="stat"><div class="ic">${icon('alert', 'sm')}</div><div class="v">${s.unjustified}</div><div class="l">${t('Non justifiées')}</div></div>
      </div>
    </div>
    ${s.unjustified ? `<a class="banner" href="#/absences" style="margin-top:16px">${icon('alert')}<span class="grow">${t('{n} absence(s) en attente de justification', { n: s.unjustified })}</span>${icon('chevron', 'sm flip')}</a>` : ''}
    <div class="grid g2" style="margin-top:18px">
      <div class="card"><div class="card-h"><h3>${t('Devoirs à venir')}</h3><a class="link" href="#/homework">${t('Tout voir')}</a></div>
        <div class="list">${upcoming.slice(0, 4).map(hwMini).join('') || emptyState('check', t('Aucun devoir à venir 🎉'))}</div></div>
      <div class="card"><div class="card-h"><h3>${t('Vie de l’école')}</h3><a class="link" href="#/feed">${t('Tout voir')}</a></div>
        <div class="list">${feed.slice(0, 4).map(postMini).join('') || emptyState('feed', t('Aucune publication'))}</div></div>
    </div>
    <div class="section-title">${t('Équipe pédagogique')}</div>
    <div class="grid g3">${detail.teachers.map((tt) => `<div class="card row" style="padding:14px">${avatar(tt)}<div class="grow"><b>${esc(tt.name)}</b><div class="small muted ellipsis">${esc((tt.subjects || []).join(', '))}</div></div></div>`).join('')}</div>
  </div>`;
}

function age(b) { if (!b) return ''; const d = new Date(b); const n = new Date(); let a = n.getFullYear() - d.getFullYear(); if (n < new Date(n.getFullYear(), d.getMonth(), d.getDate())) a--; return t('{n} ans', { n: a }); }

async function teacherHome({ el, setTitle }) {
  setTitle(`${hello()}, ${state.user.firstName}`, (state.user.subjects || []).join(' · '));
  const [classes, hw, feed] = await Promise.all([get('/classes'), get('/homework'), get('/activities')]);
  const sheets = await Promise.all(classes.map((c) => get(`/attendance?classId=${c.id}&date=${todayStr()}`)));
  el.innerHTML = `<div>
    <div class="hero">
      <div class="kicker">${fmtDate(todayStr(), { weekday: 'long', day: 'numeric', month: 'long' })}</div>
      <h2 style="margin-top:6px">${t('Votre journée')}</h2>
      <div class="grid g3" style="margin-top:18px;gap:10px">
        <div class="stat"><div class="ic">${icon('school', 'sm')}</div><div class="v">${classes.length}</div><div class="l">${t('Classes')}</div></div>
        <div class="stat"><div class="ic">${icon('users', 'sm')}</div><div class="v">${classes.reduce((a, c) => a + c.studentCount, 0)}</div><div class="l">${t('Élèves')}</div></div>
        <div class="stat"><div class="ic">${icon('book', 'sm')}</div><div class="v">${hw.filter((h) => h.dueDate >= todayStr()).length}</div><div class="l">${t('Devoirs en cours')}</div></div>
      </div>
    </div>
    <div class="section-title">${t("Appel d'aujourd'hui")}</div>
    <div class="grid g2">${classes.map((c, i) => {
      const sh = sheets[i]; const abs = sh.students.filter((x) => x.status === 'absent').length;
      return `<div class="card row" style="padding:16px"><div class="stat" style="padding:0;border:0;box-shadow:none"><div class="ic">${icon('school')}</div></div>
        <div class="grow"><b>${esc(c.name)}</b><div class="small muted">${c.studentCount} ${t('élèves')} · ${t('Salle')} ${esc(c.room || '—')}</div></div>
        ${sh.taken ? `<span class="badge green">${icon('check', 'sm')} ${abs ? t('{n} abs.', { n: abs }) : t('Fait')}</span>` : ''}
        <a class="btn sm ${sh.taken ? 'ghost' : 'orange'}" href="#/attendance" data-cls="${c.id}">${sh.taken ? t('Modifier') : t("Faire l'appel")}</a></div>`;
    }).join('')}</div>
    <div class="grid g2" style="margin-top:18px">
      <div class="card"><div class="card-h"><h3>${t('Derniers devoirs')}</h3><a class="link" href="#/homework">${t('Tout voir')}</a></div><div class="list">${hw.slice(0, 4).map(hwMini).join('') || emptyState('book', t('Aucun devoir'))}</div></div>
      <div class="card"><div class="card-h"><h3>${t('Activités')}</h3><a class="link" href="#/feed">${t('Publier')}</a></div><div class="list">${feed.slice(0, 4).map(postMini).join('')}</div></div>
    </div></div>`;
  el.querySelectorAll('[data-cls]').forEach((a) => a.addEventListener('click', () => sessionStorage.setItem('vs_att_class', a.dataset.cls)));
}

async function adminHome({ el, setTitle }) {
  setTitle(t('Tableau de bord'), `${t('Année scolaire')} ${state.school.year}`);
  const [s, regs, pend] = await Promise.all([get('/stats'), get('/registrations'), get('/absences?pending=1')]);
  const max = Math.max(1, ...s.last14.map((d) => d.absent + d.late));
  const totalLvl = Math.max(1, s.students);
  const pendingRegs = regs.filter((r) => r.status === 'pending');
  el.innerHTML = `<div>
    ${s.students === 0 ? `<div class="hero" style="margin-bottom:16px"><div class="kicker">${t('Bienvenue sur votre plateforme')}</div><h2 style="margin-top:6px">${t('Commencez en 1 clic')}</h2>
      <p class="muted" style="max-width:560px">${t('Chargez des données de démonstration (enseignants, classes, familles, devoirs, absences) pour découvrir la plateforme, ou commencez directement par créer vos classes.')}</p>
      <div class="row wrap" style="margin-top:14px"><button class="btn orange" id="demoBtn">${icon('sparkle', 'sm')} ${t('Charger les données de démonstration')}</button><a class="btn ghost" href="#/classes" style="background:rgba(255,255,255,.1);color:#fff;border-color:rgba(255,255,255,.2)">${t('Créer mes classes')}</a></div>
      <div class="small" id="demoMsg" style="margin-top:10px;color:#F6B07F"></div></div>` : ''}
    <div class="grid g4">
      <a class="stat" href="#/students"><div class="ic">${icon('users')}</div><div class="v">${s.students}</div><div class="l">${t('Élèves inscrits')}</div></a>
      <a class="stat orange" href="#/registrations"><div class="ic">${icon('inbox')}</div><div class="v">${s.pendingRegistrations}</div><div class="l">${t('Demandes d’inscription')}</div></a>
      <a class="stat red" href="#/absences"><div class="ic">${icon('absent')}</div><div class="v">${s.absentToday}</div><div class="l">${t("Absents aujourd'hui")}</div></a>
      <a class="stat green" href="#/staff"><div class="ic">${icon('brief')}</div><div class="v">${s.teachers}</div><div class="l">${t('Enseignants')}</div></a>
    </div>
    <div class="grid g21" style="margin-top:16px">
      <div class="card"><div class="card-h"><h3>${t('Absences & retards — 14 derniers jours')}</h3></div>
        <div class="bars">${s.last14.map((d) => `<div class="b" title="${d.date}: ${d.absent} / ${d.late}"><div class="col late" style="height:${(d.late / max) * 100}%;border-radius:3px;${d.late ? '' : 'display:none'}"></div><div class="col" style="height:${(d.absent / max) * 100}%"></div><small>${d.date.slice(8)}</small></div>`).join('')}</div>
        <div class="row small muted" style="margin-top:10px;gap:16px"><span class="row" style="gap:6px"><i style="width:10px;height:10px;border-radius:3px;background:var(--orange)"></i>${t('Absences')}</span><span class="row" style="gap:6px"><i style="width:10px;height:10px;border-radius:3px;background:var(--navy-3)"></i>${t('Retards')}</span></div>
      </div>
      <div class="card"><div class="card-h"><h3>${t('Élèves par cycle')}</h3></div>
        ${s.byLevel.map((l) => `<div class="levelbar"><b style="width:96px" class="small">${t(l.level)}</b><div class="track"><i style="width:${(l.count / totalLvl) * 100}%"></i></div><b>${l.count}</b></div>`).join('')}
        <div class="grid g2" style="margin-top:16px;gap:10px">
          <div class="stat amber" style="padding:12px"><div class="v" style="font-size:22px">${s.unjustified}</div><div class="l">${t('Absences non justifiées')}</div></div>
          <div class="stat" style="padding:12px"><div class="v" style="font-size:22px">${s.parents}</div><div class="l">${t('Comptes parents')}</div></div>
        </div>
      </div>
    </div>
    <div class="grid g2" style="margin-top:16px">
      <div class="card"><div class="card-h"><h3>${t('Nouvelles demandes d’inscription')}</h3><a class="link" href="#/registrations">${t('Tout voir')}</a></div>
        <div class="list">${pendingRegs.slice(0, 5).map((r) => `<a class="li click" href="#/registrations">${avatar(r.student)}<div class="grow"><div class="t">${esc(r.student.firstName)} ${esc(r.student.lastName)}</div><div class="s">${esc(r.desiredClass || r.level)} · ${timeAgo(r.createdAt)}</div></div><span class="badge orange">${t('En attente')}</span></a>`).join('') || emptyState('inbox', t('Aucune demande en attente'))}</div></div>
      <div class="card"><div class="card-h"><h3>${t('Justificatifs à valider')}</h3><a class="link" href="#/absences">${t('Tout voir')}</a></div>
        <div class="list">${pend.slice(0, 5).map((a) => `<a class="li click" href="#/absences"><div class="av sm o">${icon('file', 'sm')}</div><div class="grow"><div class="t">${esc(a.studentName)}</div><div class="s ellipsis">${fmtShort(a.date)} · ${esc(a.justification)}</div></div></a>`).join('') || emptyState('check', t('Tout est à jour'))}</div></div>
    </div>
    <div class="grid g4" style="margin-top:16px">
      <a class="btn ghost" href="#/student/new">${icon('plus', 'sm')} ${t('Nouvel élève')}</a>
      <a class="btn ghost" href="#/attendance">${icon('checklist', 'sm')} ${t("Faire l'appel")}</a>
      <a class="btn ghost" href="#/feed">${icon('feed', 'sm')} ${t('Publier une actualité')}</a>
      <a class="btn ghost" href="#/staff">${icon('brief', 'sm')} ${t('Ajouter un enseignant')}</a>
    </div>
  </div>`;
  const demo = el.querySelector('#demoBtn');
  if (demo) demo.onclick = async () => {
    demo.disabled = true;
    try {
      await backend.loadDemoData((m) => { const x = el.querySelector('#demoMsg'); if (x) x.textContent = t(m); });
      toast(t('Données de démonstration chargées ✅'));
      location.reload();
    } catch (e) { toastErr(e); demo.disabled = false; }
  };
}
