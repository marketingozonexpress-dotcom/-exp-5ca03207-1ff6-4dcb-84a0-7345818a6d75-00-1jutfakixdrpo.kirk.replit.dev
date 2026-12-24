// Connexion & pré-inscription en ligne
import { state, t, api, icon, esc, toast, toastErr, field, formData, setLang, $, fmtDate, backend } from '../core.js';

const langSwitch = () => `<button class="btn xs ghost" id="authLang" style="position:absolute;top:calc(16px + env(safe-area-inset-top));inset-inline-end:16px;z-index:5">${icon('globe', 'sm')} ${state.lang === 'ar' ? 'Français' : 'العربية'}</button>`;

export function loginPage(root, onLogin) {
  document.title = 'Connexion · Valley School';
  root.innerHTML = `
  <div class="auth">
    <section class="auth-visual">
      <div class="bg"></div>
      <div class="row" style="gap:8px"><span class="badge orange" style="background:rgba(219,121,60,.9);color:#fff">${t('Inscriptions ouvertes')} ${new Date().getFullYear()}/${new Date().getFullYear() + 1}</span></div>
      <div>
        <div class="kicker" style="font-size:12px;letter-spacing:.2em;text-transform:uppercase;color:#F6B07F;font-weight:800;margin-bottom:10px">${t('Bienvenue à')}</div>
        <h2>VALLEY<br>SCHOOL</h2>
        <p style="max-width:440px;color:rgba(255,255,255,.85);font-size:16px">${t("L'espace numérique qui relie l'école et les familles : activités, devoirs, absences et vie scolaire, en temps réel.")}</p>
        <div class="levels"><span>${t('Maternelle')}</span><span>${t('Primaire')}</span><span>${t('Collège')}</span><span>${t('Lycée')}</span></div>
        <div class="contact-line" style="margin-top:28px"><span>${icon('phone', 'sm')} 05 22 69 43 42</span><span>${icon('mail', 'sm')} contact@gslavallee.com</span><span>${icon('globe', 'sm')} www.gslavallee.com</span></div>
      </div>
    </section>
    <section class="auth-form" style="position:relative">
      ${langSwitch()}
      <div class="auth-box">
        <div class="auth-logo"><img src="img/logo.png" alt=""><div><b>VALLEY SCHOOL</b><small>${t('Espace Parents & École')}</small></div></div>
        <h2 style="font-size:26px;font-weight:800">${t('Connexion')}</h2>
        <p class="muted" style="margin:6px 0 24px">${t('Accédez au suivi scolaire de vos enfants.')}</p>
        <form id="loginForm" class="stack">
          <div class="field"><label>${t('E-mail ou téléphone')}</label><div class="input-icon">${icon('user')}<input class="input" name="identifier" autocomplete="username" required placeholder="exemple@mail.com"></div></div>
          <div class="field"><label>${t('Mot de passe')}</label><div class="input-icon">${icon('key')}<input class="input" type="password" name="password" autocomplete="current-password" required placeholder="••••••••"></div></div>
          <button class="btn orange block" style="height:50px;margin-top:6px">${t('Se connecter')}</button>
        </form>
        <div class="row" style="margin:22px 0 0;gap:12px"><div style="height:1px;background:var(--line);flex:1"></div><span class="small muted">${t('Nouvelle famille ?')}</span><div style="height:1px;background:var(--line);flex:1"></div></div>
        <a href="#/register" class="btn ghost block" style="margin-top:14px;height:50px">${icon('sparkle')} ${t('Demande d’inscription en ligne')}</a>
        <a href="download/ValleySchool.apk" id="apkLink" class="btn ghost block hide" style="margin-top:10px;height:50px" download>${icon('smartphone')} ${t("Télécharger l'application Android")}</a>
        <div class="demo hide" id="demoBox">
          <b>${t('Comptes de démonstration')}</b>
          <div class="grid g3" style="margin-top:10px;gap:8px">
            <button data-demo="pere@demo.ma|parent123">👨‍👧 ${t('Parent')}<br><span class="muted xs">pere@demo.ma</span></button>
            <button data-demo="k.benali@gslavallee.com|prof123">👩‍🏫 ${t('Enseignant')}<br><span class="muted xs">k.benali@…</span></button>
            <button data-demo="admin@gslavallee.com|admin123">🏫 ${t('Direction')}<br><span class="muted xs">admin@…</span></button>
          </div>
        </div>
      </div>
    </section>
  </div>`;
  $('#authLang').onclick = () => { setLang(state.lang === 'ar' ? 'fr' : 'ar'); loginPage(root, onLogin); };
  if (/android/i.test(navigator.userAgent) && !window.VSApp) {
    fetch('download/ValleySchool.apk', { method: 'HEAD' }).then((r) => { if (r.ok && /android|octet/.test(r.headers.get('content-type') || '')) $('#apkLink')?.classList.remove('hide'); }).catch(() => {});
  }
  backend.demoLoaded().then((ok) => { if (ok) $('#demoBox')?.classList.remove('hide'); }).catch(() => {});
  const form = $('#loginForm');
  root.querySelectorAll('[data-demo]').forEach((b) => b.addEventListener('click', () => {
    const [i, p] = b.dataset.demo.split('|');
    form.identifier.value = i; form.password.value = p; form.requestSubmit();
  }));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = form.querySelector('button'); btn.disabled = true; btn.textContent = t('Connexion…');
    try {
      const r = await api('/auth/login', { method: 'POST', body: formData(form), auth: false });
      state.token = r.token;
      toast(t('Bienvenue {name} !', { name: r.user.firstName }));
      await onLogin();
    } catch (err) { toastErr(err); btn.disabled = false; btn.textContent = t('Se connecter'); }
  });
}

/* ---------------- pré-inscription ---------------- */
const LEVELS = ['Maternelle', 'Primaire', 'Collège', 'Lycée'];
const GRADES = {
  Maternelle: ['Petite Section', 'Moyenne Section', 'Grande Section'],
  Primaire: ['1ère année (1AP)', '2ème année (2AP)', '3ème année (3AP)', '4ème année (4AP)', '5ème année (5AP)', '6ème année (6AP)'],
  Collège: ['1ère année collège (1AC)', '2ème année collège (2AC)', '3ème année collège (3AC)'],
  Lycée: ['Tronc commun', '1ère année Bac', '2ème année Bac'],
};

export function registerPage(root) {
  document.title = 'Inscription en ligne · Valley School';
  const data = { student: { gender: 'M' }, father: {}, mother: {}, level: 'Primaire', desiredClass: '' };
  let step = 0;
  const STEPS = [t('Élève'), t('Père'), t('Mère'), t('Validation')];

  const parentFields = (who, d) => `<div class="grid g2">
    ${field(t('Prénom'), `${who}.firstName`, { value: d.firstName })}
    ${field(t('Nom'), `${who}.lastName`, { value: d.lastName })}
    ${field(t('Téléphone mobile'), `${who}.phone`, { type: 'tel', value: d.phone, ph: '06 00 00 00 00' })}
    ${field(t('E-mail'), `${who}.email`, { type: 'email', value: d.email, ph: 'nom@mail.com' })}
    ${field(t('Profession'), `${who}.profession`, { value: d.profession })}
    ${field(t('Employeur / Société'), `${who}.employer`, { value: d.employer })}
    ${field(t('Téléphone professionnel'), `${who}.workPhone`, { type: 'tel', value: d.workPhone })}
    ${field(t('Ville'), `${who}.city`, { value: d.city || 'Casablanca' })}
    ${field(t('Adresse'), `${who}.address`, { value: d.address, full: true })}
  </div>`;

  function draw() {
    const s = data.student;
    let body = '';
    if (step === 0) {
      body = `<div class="form-sec"><h4><span class="bubble">${icon('user', 'sm')}</span>${t("Informations de l'élève")}</h4>
        <div class="grid g2">
          ${field(t('Prénom'), 'student.firstName', { value: s.firstName, req: true })}
          ${field(t('Nom'), 'student.lastName', { value: s.lastName, req: true })}
          ${field(t('Sexe'), 'student.gender', { value: s.gender, options: [['M', t('Garçon')], ['F', t('Fille')]] })}
          ${field(t('Date de naissance'), 'student.birthDate', { type: 'date', value: s.birthDate, req: true })}
          ${field(t('Lieu de naissance'), 'student.birthPlace', { value: s.birthPlace })}
          ${field(t('Code Massar (si disponible)'), 'student.massar', { value: s.massar })}
          ${field(t('Cycle souhaité'), 'level', { value: data.level, options: LEVELS.map((l) => [l, t(l)]), attrs: 'id="lvl"' })}
          ${field(t('Niveau souhaité'), 'desiredClass', { value: data.desiredClass, options: GRADES[data.level].map((g) => [g, g]), attrs: 'id="grade"' })}
          ${field(t('École précédente'), 'student.previousSchool', { value: s.previousSchool, full: true })}
          ${field(t('Allergies / informations médicales'), 'student.allergies', { value: s.allergies, full: true })}
        </div></div>`;
    } else if (step === 1) {
      body = `<div class="form-sec"><h4><span class="bubble">${icon('user', 'sm')}</span>${t('Profil du père')}</h4>${parentFields('father', data.father)}</div>`;
    } else if (step === 2) {
      body = `<div class="form-sec"><h4><span class="bubble o">${icon('user', 'sm')}</span>${t('Profil de la mère')}</h4>${parentFields('mother', data.mother)}</div>`;
    } else {
      const p = (x) => `${esc(x.firstName || '')} ${esc(x.lastName || '')}<div class="small muted">${esc(x.phone || '')} ${x.profession ? '· ' + esc(x.profession) : ''}</div>`;
      body = `<div class="grid g3">
        <div class="card flat"><div class="badge navy">${t('Élève')}</div><div style="margin-top:10px;font-weight:700">${esc(s.firstName)} ${esc(s.lastName)}<div class="small muted">${fmtDate(s.birthDate)} · ${esc(data.desiredClass)}</div></div></div>
        <div class="card flat"><div class="badge navy">${t('Père')}</div><div style="margin-top:10px;font-weight:700">${p(data.father)}</div></div>
        <div class="card flat"><div class="badge orange">${t('Mère')}</div><div style="margin-top:10px;font-weight:700">${p(data.mother)}</div></div>
      </div>
      <div class="field" style="margin-top:16px"><label>${t('Message à la direction (facultatif)')}</label><textarea class="input" name="message">${esc(data.message || '')}</textarea></div>
      <label class="check" style="margin-top:14px"><input type="checkbox" id="consent"> <span class="small">${t("J'accepte que ces informations soient utilisées par Valley School pour traiter ma demande d'inscription.")}</span></label>`;
    }
    root.innerHTML = `<div class="reg-page">${langSwitch()}
      <div class="reg-head"><div class="in">
        <a href="#/login" class="row" style="gap:12px"><img src="img/logo.png" style="width:50px;height:50px;border-radius:8px;background:#fff;padding:2px" alt=""><div><b class="brand-font" style="font-size:20px;font-weight:400">VALLEY SCHOOL</b><div class="xs" style="color:#F6B07F;letter-spacing:.14em;text-transform:uppercase;font-weight:700">${t('Inscription en ligne')}</div></div></a>
        <h2 style="font-size:28px;font-weight:800;margin-top:26px">${t('Demande d’inscription')}</h2>
        <p style="color:rgba(255,255,255,.75);margin:6px 0 0">${t('Remplissez le dossier en 3 minutes. La direction vous contactera pour finaliser l’inscription.')}</p>
      </div></div>
      <div class="reg-body"><div class="card" style="padding:22px">
        <div class="steps">${STEPS.map((x, i) => `<div class="${i <= step ? 'on' : ''}"><i></i>${i + 1}. ${x}</div>`).join('')}</div>
        <form id="regForm">${body}
          <div class="row between" style="margin-top:20px">
            ${step > 0 ? `<button type="button" class="btn ghost" id="prev">${icon('back', 'sm flip')} ${t('Retour')}</button>` : `<a class="btn ghost" href="#/login">${t('Annuler')}</a>`}
            <button class="btn ${step === 3 ? 'orange' : ''}">${step === 3 ? `${icon('send', 'sm')} ${t('Envoyer la demande')}` : `${t('Continuer')} ${icon('chevron', 'sm flip')}`}</button>
          </div>
        </form>
      </div>
      <p class="center small muted" style="margin-top:18px">${icon('phone', 'sm')} 05 22 69 43 42 · contact@gslavallee.com</p></div>
    </div>`;
    $('#authLang').onclick = () => { collect(); setLang(state.lang === 'ar' ? 'fr' : 'ar'); draw(); };
    const lvl = $('#lvl');
    if (lvl) lvl.onchange = () => { $('#grade').innerHTML = GRADES[lvl.value].map((g) => `<option>${g}</option>`).join(''); };
    if ($('#prev')) $('#prev').onclick = () => { collect(); step--; draw(); };
    $('#regForm').onsubmit = async (e) => {
      e.preventDefault();
      collect();
      if (step < 3) {
        if (step === 1 && !data.father.firstName && !data.father.phone) { step++; draw(); window.scrollTo(0, 0); return; }
        if (step === 2 && !data.father.phone && !data.mother.phone) return toast(t('Au moins un numéro de téléphone est requis.'), 'err');
        step++; draw(); window.scrollTo(0, 0); return;
      }
      if (!$('#consent').checked) return toast(t('Veuillez accepter les conditions.'), 'err');
      try {
        const r = await api('/registrations', { method: 'POST', body: data, auth: false });
        done(r.ref);
      } catch (err) { toastErr(err); }
    };
  }
  function collect() {
    const f = formData($('#regForm'));
    ['student', 'father', 'mother'].forEach((k) => { if (f[k]) Object.assign(data[k], f[k]); });
    ['level', 'desiredClass', 'message'].forEach((k) => { if (f[k] !== undefined) data[k] = f[k]; });
  }
  function done(ref) {
    root.innerHTML = `<div class="reg-page"><div class="reg-head"><div class="in"></div></div><div class="reg-body"><div class="card center" style="padding:40px 24px">
      <div style="width:84px;height:84px;margin:0 auto 18px;border-radius:26px;background:var(--green-soft);color:var(--green);display:grid;place-items:center">${icon('check', 'lg')}</div>
      <h2 style="font-size:24px;font-weight:800">${t('Demande envoyée avec succès !')}</h2>
      <p class="muted">${t('Votre numéro de dossier')}</p>
      <div style="font-size:28px;font-weight:800;letter-spacing:.12em;color:var(--orange)">${esc(ref)}</div>
      <p class="muted" style="max-width:420px;margin:14px auto 24px">${t('La direction étudiera votre dossier et vous contactera très rapidement. Vos identifiants parent vous seront communiqués après validation.')}</p>
      <a href="#/login" class="btn">${t("Retour à l'accueil")}</a></div></div></div>`;
  }
  draw();
}

/* ---------------- installation : premier compte direction ---------------- */
const simpleShell = (inner) => `<div class="reg-page"><div class="reg-head"><div class="in">
  <div class="row" style="gap:12px"><img src="img/logo.png" style="width:50px;height:50px;border-radius:8px;background:#fff;padding:2px" alt=""><div><b class="brand-font" style="font-size:20px;font-weight:400">VALLEY SCHOOL</b><div class="xs" style="color:#F6B07F;letter-spacing:.14em;text-transform:uppercase;font-weight:700">${t('Installation de la plateforme')}</div></div></div>
  </div></div><div class="reg-body"><div class="card" style="padding:22px">${inner}</div></div></div>`;

export function setupPage(root, onLogin) {
  document.title = 'Installation · Valley School';
  root.innerHTML = simpleShell(`
    <h2 style="font-size:24px;font-weight:800">${t('Créer le compte de la direction')}</h2>
    <p class="muted" style="margin:6px 0 20px">${t('Première ouverture de la plateforme : créez le compte administrateur. Il pourra ensuite ajouter les enseignants, les classes, les élèves et les parents.')}</p>
    <form id="sf" class="stack"><div class="grid g2">
      ${field(t('Prénom'), 'firstName', { req: true, value: 'Direction' })}${field(t('Nom'), 'lastName', { value: 'Valley School' })}</div>
      ${field(t('E-mail'), 'email', { type: 'email', req: true, ph: 'admin@gslavallee.com' })}
      ${field(t('Mot de passe'), 'password', { type: 'password', req: true, ph: t('6 caractères minimum') })}
      <button class="btn orange block" style="height:50px">${icon('check', 'sm')} ${t('Créer le compte et commencer')}</button>
    </form>`);
  $('#sf').onsubmit = async (e) => {
    e.preventDefault();
    const btn = e.target.querySelector('button'); btn.disabled = true;
    try {
      const r = await backend.createFirstAdmin(formData(e.target));
      state.token = r.token;
      toast(t('Bienvenue {name} !', { name: r.user.firstName }));
      await onLogin();
    } catch (err) { toastErr(err); btn.disabled = false; }
  };
}

export function configPage(root) {
  document.title = 'Configuration · Valley School';
  root.innerHTML = simpleShell(`
    <h2 style="font-size:22px;font-weight:800">${t('Configuration Firebase requise')}</h2>
    <p class="muted">${t('La plateforme fonctionne avec Firebase. Renseignez la configuration de votre projet dans le fichier')} <code>public/firebase-config.js</code>.</p>
    <ol class="small" style="line-height:1.8;padding-inline-start:20px">
      <li>Firebase Console → ${t('Créer un projet')}</li>
      <li>Authentication → ${t('Activer « E-mail / mot de passe »')}</li>
      <li>Firestore Database → ${t('Créer la base, puis coller les règles')} <code>firestore.rules</code></li>
      <li>⚙️ ${t('Paramètres du projet → Ajouter une application Web → copier firebaseConfig')}</li>
    </ol>`);
}
