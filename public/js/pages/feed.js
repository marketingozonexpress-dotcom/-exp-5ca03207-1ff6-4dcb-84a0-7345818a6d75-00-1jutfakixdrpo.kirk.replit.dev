// Fil d'actualités : activités, annonces, événements
import { state, t, get, post, del, icon, esc, avatar, timeAgo, fmtDate, modal, toast, toastErr, confirmBox, pickFiles, lightbox, emptyState, field, formData, roleLabel, fileUrl } from '../core.js';

const TYPES = { activity: ['📸', 'Activité'], announcement: ['📢', 'Annonce'], event: ['📅', 'Événement'] };

function postCard(a) {
  const canDel = state.user.role === 'admin' || a.author?.id === state.user.id;
  const [emo, lbl] = TYPES[a.type] || TYPES.activity;
  const ev = a.eventDate ? new Date(a.eventDate + 'T12:00:00') : null;
  return `<article class="card post" data-id="${a.id}">
    <div class="post-h">${avatar(a.author)}
      <div class="grow"><b>${esc(a.author?.name || 'Valley School')}</b><div class="xs muted">${roleLabel(a.author?.role)} · ${timeAgo(a.createdAt)}</div></div>
      ${a.pinned ? `<span class="badge orange">${icon('pinned', 'sm')} ${t('Épinglé')}</span>` : ''}
      <span class="badge navy">${emo} ${t(lbl)}</span>
      ${canDel ? `<button class="icon-btn" data-del title="${t('Supprimer')}" style="width:34px;height:34px">${icon('trash', 'sm')}</button>` : ''}
    </div>
    ${a.images?.length ? `<div class="post-imgs">${a.images.slice(0, 4).map((src) => `<img src="${esc(fileUrl(src))}" loading="lazy" alt="">`).join('')}</div>` : `<div class="post-cover ${a.type === 'announcement' ? 'ann' : ''}">${emo}</div>`}
    <div class="post-b" style="padding-top:14px">
      <div class="row" style="align-items:flex-start;gap:14px">
        ${ev ? `<div class="event-date"><b>${ev.getDate()}</b><span>${ev.toLocaleDateString(state.lang === 'ar' ? 'ar-MA' : 'fr-FR', { month: 'short' })}</span></div>` : ''}
        <div class="grow"><h3>${esc(a.title)}</h3><p>${esc(a.body)}</p>
        <div class="xs muted" style="margin-top:10px">${icon('users', 'sm')} ${esc(a.audienceName)}${ev ? ` · ${icon('calendar', 'sm')} ${fmtDate(a.eventDate, { weekday: 'long', day: 'numeric', month: 'long' })}` : ''}</div></div>
      </div>
    </div>
    <div class="post-f">
      <button data-like class="${a.liked ? 'liked' : ''}">${icon('heart', 'sm')} ${a.likeCount || ''} ${t("J'aime")}</button>
      <button data-cmt>${icon('msg', 'sm')} ${a.comments.length || ''} ${t('Commentaires')}</button>
    </div>
    <div class="comments ${a.comments.length ? '' : 'hide'}" data-cbox>
      ${a.comments.map((c) => `<div class="cmt">${avatar(c, 'sm')}<div class="bub"><b>${esc(c.name)} <span class="muted xs" style="font-weight:500">· ${timeAgo(c.at)}</span></b>${esc(c.text)}</div></div>`).join('')}
      <form class="row" data-cform style="margin-top:8px">${avatar(state.user, 'sm')}<input class="input" name="text" placeholder="${t('Écrire un commentaire…')}" style="height:40px"><button class="btn sm icon">${icon('send', 'sm')}</button></form>
    </div>
  </article>`;
}

export async function feedPage(ctx) {
  const { el, setTitle, params } = ctx;
  setTitle(t('Activités & actualités'), t("La vie de l'école en images"));
  let filter = '';
  let list = await get('/activities');
  const canPost = state.user.role !== 'parent';

  function draw() {
    const shown = filter ? list.filter((a) => a.type === filter) : list;
    el.innerHTML = `<div style="max-width:720px;margin:0 auto">
      ${canPost ? `<div class="card row" style="padding:14px;margin-bottom:16px;cursor:pointer" id="composer">${avatar(state.user)}<div class="input grow" style="display:flex;align-items:center;color:var(--muted)">${t('Partager une activité, une annonce…')}</div><button class="btn orange icon">${icon('camera')}</button></div>` : ''}
      <div class="seg" style="margin-bottom:16px">${[['', 'Tout'], ['activity', 'Activités'], ['announcement', 'Annonces'], ['event', 'Événements']].map(([v, l]) => `<button class="${filter === v ? 'on' : ''}" data-f="${v}">${t(l)}</button>`).join('')}</div>
      <div class="stack" id="posts">${shown.map(postCard).join('') || `<div class="card">${emptyState('feed', t('Aucune publication pour le moment'))}</div>`}</div>
    </div>`;
    el.querySelectorAll('[data-f]').forEach((b) => b.onclick = () => { filter = b.dataset.f; draw(); });
    if (canPost) el.querySelector('#composer').onclick = () => composer(async (a) => { list.unshift(a); draw(); });
    el.querySelectorAll('.post').forEach(bindPost);
    if (params[0]) { const p = el.querySelector(`[data-id="${params[0]}"]`); if (p) { p.scrollIntoView({ block: 'center' }); p.style.outline = '3px solid var(--orange-2)'; } }
  }
  function bindPost(card) {
    const id = card.dataset.id;
    const replace = (a) => { list = list.map((x) => (x.id === a.id ? a : x)); const n = document.createElement('div'); n.innerHTML = postCard(a); const nc = n.firstElementChild; card.replaceWith(nc); bindPost(nc); return nc; };
    card.querySelector('[data-like]').onclick = async () => { try { replace(await post(`/activities/${id}/like`)); } catch (e) { toastErr(e); } };
    card.querySelector('[data-cmt]').onclick = () => { const b = card.querySelector('[data-cbox]'); b.classList.toggle('hide'); b.querySelector('input').focus(); };
    card.querySelector('[data-cform]').onsubmit = async (e) => {
      e.preventDefault(); const text = e.target.text.value.trim(); if (!text) return;
      try { const nc = replace(await post(`/activities/${id}/comments`, { text })); nc.querySelector('[data-cbox]').classList.remove('hide'); } catch (err) { toastErr(err); }
    };
    card.querySelectorAll('.post-imgs img').forEach((img) => img.onclick = () => lightbox(img.src));
    const d = card.querySelector('[data-del]');
    if (d) d.onclick = async () => { if (await confirmBox(t('Supprimer cette publication ?'), t('Supprimer'), 'danger')) { await del('/activities/' + id); list = list.filter((x) => x.id !== id); card.remove(); toast(t('Publication supprimée')); } };
  }
  draw();
}

async function composer(onDone) {
  const classes = await get('/classes');
  const audiences = [...(state.user.role === 'admin' ? [['all', t('Toute l’école')]] : []), ...classes.map((c) => [c.id, c.name])];
  let images = [];
  const drawThumbs = (root) => { root.querySelector('#thumbs').innerHTML = images.map((im, i) => `<div style="position:relative"><img src="${im.data}" style="width:84px;height:84px;object-fit:cover;border-radius:12px"><button type="button" data-rm="${i}" class="icon-btn" style="position:absolute;top:-8px;inset-inline-end:-8px;width:26px;height:26px;border-radius:50%">${icon('x', 'sm')}</button></div>`).join('');
    root.querySelectorAll('[data-rm]').forEach((b) => b.onclick = () => { images.splice(+b.dataset.rm, 1); drawThumbs(root); }); };
  await modal({
    title: t('Nouvelle publication'),
    body: `<form class="stack" id="pf">
      <div class="grid g2">${field(t('Type'), 'type', { options: Object.entries(TYPES).map(([k, [e, l]]) => [k, `${e} ${t(l)}`]) })}${field(t('Destinataires'), 'audience', { options: audiences })}</div>
      ${field(t('Titre'), 'title', { req: true, ph: t('Ex : Sortie au parc, Fête de fin d’année…') })}
      ${field(t('Description'), 'body', { type: 'textarea', ph: t('Racontez ce qui s’est passé…') })}
      <div class="hide" id="evd">${field(t("Date de l'événement"), 'eventDate', { type: 'date' })}</div>
      ${state.user.role === 'admin' ? `<label class="check"><input type="checkbox" name="pinned"> ${t('Épingler en haut du fil')}</label>` : ''}
      <div><button type="button" class="btn ghost sm" id="addImg">${icon('camera', 'sm')} ${t('Ajouter des photos')}</button><div class="row wrap" id="thumbs" style="margin-top:12px;gap:12px"></div></div>
    </form>`,
    onMount: (root) => {
      root.querySelector('#addImg').onclick = async () => { images = [...images, ...(await pickFiles({ multiple: true }))].slice(0, 6); drawThumbs(root); };
      const ty = root.querySelector('[name=type]'); ty.onchange = () => root.querySelector('#evd').classList.toggle('hide', ty.value !== 'event');
    },
    actions: [{ label: t('Annuler'), cls: 'ghost', value: false }, { label: `${icon('send', 'sm')} ${t('Publier')}`, cls: 'orange', onClick: async (root) => {
      const d = formData(root.querySelector('#pf'));
      if (!d.title) throw new Error(t('Le titre est obligatoire.'));
      const a = await post('/activities', { ...d, images: images.map((i) => i.data) });
      toast(t('Publié ! Les parents sont notifiés.'));
      onDone(a);
    } }],
  });
}
