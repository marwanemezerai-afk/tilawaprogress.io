/* Tilāwa · تلاوة — v2 (direction « Zellige »)
   Coran complet, progression sauvegardée, audio + repères conservés par sourate. */
'use strict';

/* ════════════════════════════════════════════════════════════════════
   Stockage : IndexedDB (durable, fichiers audio) + copie localStorage
   ════════════════════════════════════════════════════════════════════ */
const DB = (() => {
  let opening;
  const open = () => opening || (opening = new Promise((res, rej) => {
    const r = indexedDB.open('tilawa', 1);
    r.onupgradeneeded = () => { const db = r.result; db.createObjectStore('kv'); db.createObjectStore('audio'); };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  }));
  const run = async (store, mode, fn) => {
    const db = await open();
    return new Promise((res, rej) => {
      const t = db.transaction(store, mode), req = fn(t.objectStore(store));
      t.oncomplete = () => res(req && req.result);
      t.onerror = t.onabort = () => rej(t.error);
    });
  };
  return {
    get: (s, k) => run(s, 'readonly', st => st.get(k)),
    set: (s, k, v) => run(s, 'readwrite', st => st.put(v, k)),
    del: (s, k) => run(s, 'readwrite', st => st.delete(k)),
    keys: s => run(s, 'readonly', st => st.getAllKeys()),
  };
})();

async function loadSmall(key, fallback) {
  try { const v = await DB.get('kv', key); if (v !== undefined) return v; } catch (e) {}
  try { const v = localStorage.getItem('tilawa:' + key); if (v) return JSON.parse(v); } catch (e) {}
  return fallback;
}
const saveTimers = {}, pending = {};
function writeNow(key) {
  if (!(key in pending)) return;
  const val = pending[key]; delete pending[key]; clearTimeout(saveTimers[key]);
  try { localStorage.setItem('tilawa:' + key, JSON.stringify(val)); } catch (e) {}
  DB.set('kv', key, val).catch(() => {});
}
function saveSmall(key, val, delay = 250) {
  pending[key] = val; clearTimeout(saveTimers[key]);
  if (key.startsWith('markers:')) S.allMarkers[key.slice(8)] = val;
  if (key === 'mem') S.memVer++;
  saveTimers[key] = setTimeout(() => writeNow(key), delay);
}
const flushSaves = () => Object.keys(pending).forEach(writeNow);

/* ════════════════════════════════════════════════════════════════════
   État et outils
   ════════════════════════════════════════════════════════════════════ */
const S = {
  meta: null, surahs: [], data: {},
  tab: 'nav', navMode: 'surah', search: '',
  surah: 1, rendered: 0,
  mem: {}, memVer: 0, allMarkers: {},
  last: null,
  set: { ph: false, fr: false, rate: 1, mode: 'list' },
  audioKeys: new Set(),
  markers: {}, aud: null, loop: null, active: 0, sel: 0,
  scrollY: {},
};
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const arNum = n => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
const fmt = t => (!isFinite(t) || t < 0) ? '0:00' : `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const pctFr = p => p > 0 && p < 0.1 ? '< 0,1 %' : (p < 1 && p > 0 ? p.toFixed(1) : Math.round(p)).toString().replace('.', ',') + ' %';
const norm = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[ʿʾ'‘’`\-\s]/g, '').toLowerCase();
const normAr = s => s.replace(/[ً-ٰٟۖ-ۭـ]/g, '').replace(/[أإآٱ]/g, 'ا');
const I = {
  prev: '<svg class="i" viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
  next: '<svg class="i" viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg>',
  play: '<svg class="f" viewBox="0 0 24 24"><path d="M7 4l13 8-13 8z"/></svg>',
  pause: '<svg class="f" viewBox="0 0 24 24"><path d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg>',
  close: '<svg class="i" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  note: '<svg class="i aud" viewBox="0 0 24 24"><path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/></svg>',
  audio: '<svg class="i" viewBox="0 0 24 24"><path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/></svg>',
  pin: '<svg class="i" viewBox="0 0 24 24"><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>',
};
let MC = null, MCV = -1;
const memCount = s => {
  if (MCV !== S.memVer) { MC = new Array(115).fill(0); for (const k in S.mem) MC[parseInt(k)]++; MCV = S.memVer; }
  return MC[s];
};
const starCls = (m, tot) => m >= tot ? 'done' : m > 0 ? 'part' : '';
function toast(msg, ms = 2400) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('on');
  clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('on'), ms);
}
// Confirmation intégrée (confirm() est bloqué dans certains contextes)
function ask(msg, ok = 'Continuer') {
  return new Promise(res => {
    const d = $('#dlg'); $('#dlg-t').textContent = msg; $('#dlg-ok').textContent = ok; d.hidden = false;
    const done = v => { d.hidden = true; $('#dlg-ok').onclick = $('#dlg-no').onclick = null; res(v); };
    $('#dlg-ok').onclick = () => done(true); $('#dlg-no').onclick = () => done(false);
    $('#dlg-ok').focus();
  });
}

/* Index global des versets (juz / hizb) */
let OFF = [], RUBMAP = {}, JUZMAP = {};
const gid = (s, a) => OFF[s] + a;
function juzOf(s, a) {
  const g = gid(s, a), J = S.meta.juz; let lo = 0, hi = J.length - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (gid(...J[m]) <= g) lo = m; else hi = m - 1; }
  return lo + 1;
}
const quarter = q => ['', '¼', '½', '¾'][q];
function divTag(s, a) {
  const k = s + ':' + a, j = JUZMAP[k], r = RUBMAP[k];
  if (j && !(s === 1 && a === 1)) return `Début du juz ${j}`;
  if (r) return `۞ Hizb ${Math.floor(r / 4) + 1}${r % 4 ? ' ' + quarter(r % 4) : ''}`;
  return '';
}

/* ════════════════════════════════════════════════════════════════════
   Démarrage
   ════════════════════════════════════════════════════════════════════ */
async function boot() {
  S.meta = await fetch('data/meta.json').then(r => r.json());
  S.surahs = S.meta.surahs.map(([name, ar, fr, verses, type], i) => ({ n: i + 1, name, ar, fr, verses, type }));
  OFF = [0, 0]; for (let i = 1; i <= 114; i++) OFF[i + 1] = OFF[i] + S.surahs[i - 1].verses;
  S.meta.rub.forEach(([s, a], i) => RUBMAP[s + ':' + a] = i);
  S.meta.juz.forEach(([s, a], i) => JUZMAP[s + ':' + a] = i + 1);

  const [mem, last, set] = await Promise.all([loadSmall('mem', {}), loadSmall('last', null), loadSmall('settings', {})]);
  S.mem = mem || {}; S.last = last; S.set = Object.assign(S.set, set || {});
  applySettings();
  try { S.audioKeys = new Set(await DB.keys('audio')); } catch (e) {}
  try {
    for (const k of await DB.keys('kv')) if (String(k).startsWith('markers:')) S.allMarkers[k.slice(8)] = await DB.get('kv', k);
  } catch (e) {
    try { Object.keys(localStorage).filter(k => k.startsWith('tilawa:markers:')).forEach(k => { S.allMarkers[k.slice(15)] = JSON.parse(localStorage.getItem(k)); }); } catch (e2) {}
  }
  if (S.last) S.surah = S.last.s;

  bindStatic();
  renderTaj();
  showTab('nav');
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    try { navigator.serviceWorker.register('sw.js').catch(() => {}); } catch (e) {}
  }
}
function applySettings() {
  document.body.classList.toggle('show-ph', !!S.set.ph);
  document.body.classList.toggle('show-fr', !!S.set.fr);
}

function setTabUI(tab) {
  document.querySelectorAll('#tabs button').forEach(b => { const on = b.dataset.tab === tab; b.classList.toggle('on', on); b.setAttribute('aria-current', on ? 'page' : 'false'); });
  document.querySelectorAll('.view').forEach(v => v.classList.toggle('on', v.id === 'v-' + tab));
  updateSheet();
}
function showTab(tab) {
  S.scrollY[S.tab] = window.scrollY;
  S.tab = tab; setTabUI(tab);
  if (tab === 'nav') renderNav();
  if (tab === 'prog') renderProg();
  if (tab === 'read' && S.rendered !== S.surah) { openSurah(S.surah, S.last && S.last.s === S.surah ? S.last.a : 1); return; }
  window.scrollTo(0, S.scrollY[tab] || 0);
}

/* ════════════════════════════════════════════════════════════════════
   Onglet Coran
   ════════════════════════════════════════════════════════════════════ */
function surahItem(s) {
  const m = memCount(s.n), p = m / s.verses * 100;
  return `<button class="item" data-go="${s.n}:1">
    <span class="star ${starCls(m, s.verses)}">${s.n}</span>
    <span class="m"><span class="t">${esc(s.name)}${S.audioKeys.has(s.n) ? I.note : ''}</span>
      <span class="s">${esc(s.fr)} · ${s.verses} versets</span>
      ${m ? `<span class="mini"><i class="${p >= 100 ? 'full' : ''}" style="width:${p}%"></i></span>` : ''}</span>
    <span><span class="a">${s.ar}</span>${m ? `<span class="p" style="display:block">${m} / ${s.verses}</span>` : ''}</span>
  </button>`;
}
const ref = ([s, a]) => `${esc(S.surahs[s - 1].name)}, verset ${a}`;
function juzStats() {
  const starts = S.meta.juz.map(x => gid(...x)), tot = starts.map((g, i) => (starts[i + 1] || 6237) - g), mem = new Array(30).fill(0);
  for (const k in S.mem) { const [s, a] = k.split(':').map(Number); mem[juzOf(s, a) - 1]++; }
  return { tot, mem };
}
function filterSurahs() {
  const q = S.search.trim(), nq = norm(q), aq = normAr(q);
  return !q ? S.surahs : S.surahs.filter(s => String(s.n) === q || norm(s.name).includes(nq) || norm(s.fr).includes(nq) || (aq && normAr(s.ar).includes(aq)));
}

function renderNav() {
  const total = Object.keys(S.mem).length;
  const L = S.last && S.surahs[S.last.s - 1];
  const started = S.surahs.filter(s => memCount(s.n)).length;
  let h = `<header class="band home-band">
    <div class="wordmark"><b>Tilāwa</b><span>تلاوة</span></div>
    ${L ? `<button class="resume" data-go="${S.last.s}:${S.last.a}">
        <span><span class="t" style="display:block">Reprendre</span><span class="n" style="display:block">${esc(L.name)}</span><span class="s" style="display:block">Verset ${S.last.a} sur ${L.verses}</span></span>
        <span class="go">${I.play}</span></button>`
      : `<h1>Commence par une sourate</h1><div class="sub">Choisis-la ci-dessous. Tilāwa retiendra où tu t'es arrêté.</div>`}
    <div class="home-stats"><div><b>${total}</b><span>versets mémorisés</span></div><div><b>${started}</b><span>sourates commencées</span></div><div><b>${pctFr(total / 6236 * 100)}</b><span>du Coran</span></div></div>
  </header><div class="wrap">
    <div class="seg" role="tablist">${[['surah', 'Sourates'], ['juz', 'Juz'], ['hizb', 'Hizb']].map(([k, l]) => `<button role="tab" aria-selected="${S.navMode === k}" data-mode="${k}" class="${S.navMode === k ? 'on' : ''}">${l}</button>`).join('')}</div>`;

  if (S.navMode === 'surah') {
    h += `<input class="search" id="search" type="search" placeholder="Nom, numéro ou عبس" aria-label="Rechercher une sourate" value="${esc(S.search)}" autocomplete="off">
      <div class="list two" id="slist">${filterSurahs().map(surahItem).join('') || '<div class="empty">Aucune sourate ne correspond. Essaie son numéro.</div>'}</div>`;
  } else if (S.navMode === 'juz') {
    const st = juzStats();
    h += `<div class="list two">${S.meta.juz.map((x, i) => `<button class="item" data-go="${x[0]}:${x[1]}">
        <span class="star ${starCls(st.mem[i], st.tot[i])}">${i + 1}</span>
        <span class="m"><span class="t">Juz ${i + 1}</span><span class="s">Commence à ${ref(x)}</span>
        ${st.mem[i] ? `<span class="mini"><i style="width:${st.mem[i] / st.tot[i] * 100}%"></i></span>` : ''}</span>
        <span><span class="a">الجزء ${arNum(i + 1)}</span>${st.mem[i] ? `<span class="p" style="display:block">${pctFr(st.mem[i] / st.tot[i] * 100)}</span>` : ''}</span>
      </button>`).join('')}</div>`;
  } else {
    const R = S.meta.rub; let x = '';
    for (let i = 0; i < 60; i++) {
      const q = R.slice(i * 4, i * 4 + 4);
      x += `<div class="hz"><button class="item" data-go="${q[0][0]}:${q[0][1]}">
          <span class="star">${i + 1}</span>
          <span class="m"><span class="t">Hizb ${i + 1}</span><span class="s">Juz ${(i >> 1) + 1} · ${ref(q[0])}</span></span>
          <span class="a">الحزب ${arNum(i + 1)}</span></button>
        <div class="qs">${q.slice(1).map((y, k) => `<button data-go="${y[0]}:${y[1]}" aria-label="${quarter(k + 1)} du hizb ${i + 1}, ${ref(y)}">${quarter(k + 1)} · ${y[0]}:${y[1]}</button>`).join('')}</div></div>`;
    }
    h += `<div class="list two">${x}</div>`;
  }
  $('#v-nav').innerHTML = h + '</div>';
  const inp = $('#search');
  if (inp) inp.addEventListener('input', e => {
    S.search = e.target.value;
    $('#slist').innerHTML = filterSurahs().map(surahItem).join('') || '<div class="empty">Aucune sourate ne correspond. Essaie son numéro.</div>';
  });
}

/* ════════════════════════════════════════════════════════════════════
   Onglet Lecture
   ════════════════════════════════════════════════════════════════════ */
let quranLoad = null;
async function getSurah(n) {
  if (S.data[n]) return S.data[n];
  if (!quranLoad) quranLoad = fetch('data/quran.json').then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then(all => { all.forEach((x, i) => S.data[i + 1] = x); }).catch(e => { quranLoad = null; throw e; });
  await quranLoad;
  return S.data[n];
}

function go(s, a = 1) {
  if (S.tab !== 'read') S.scrollY[S.tab] = window.scrollY;
  S.tab = 'read'; setTabUI('read');
  if (S.rendered === s) scrollToAyah(a); else openSurah(s, a);
}
function scrollToAyah(a, smooth) {
  const el = document.getElementById('v' + a);
  if (a <= 1 || !el) { window.scrollTo({ top: 0, behavior: smooth ? 'smooth' : 'auto' }); return; }
  el.scrollIntoView({ block: 'start', behavior: smooth ? 'smooth' : 'auto' });
}

function readerBand(s) {
  const m = memCount(s.n);
  return `<header class="band rband">
    <div class="nav">
      <button class="nb" data-go="${s.n - 1}:1" ${s.n === 1 ? 'disabled' : ''} aria-label="Sourate précédente">${I.prev}</button>
      <div class="mid"><div class="kick">Sourate ${s.n} · Juz ${juzOf(s.n, 1)} · ${s.type === 'M' ? 'mecquoise' : 'médinoise'}</div><h1>${esc(s.name)}</h1></div>
      <div class="ar" aria-hidden="true">${s.ar}</div>
      <button class="nb" data-go="${s.n + 1}:1" ${s.n === 114 ? 'disabled' : ''} aria-label="Sourate suivante">${I.next}</button>
    </div>
    <div class="bar" role="progressbar" aria-label="Versets mémorisés" aria-valuemin="0" aria-valuemax="${s.verses}" aria-valuenow="${m}"><i id="rb-bar" style="width:${m / s.verses * 100}%"></i></div>
    <div class="rmini" id="rmini" aria-hidden="true"><b>${esc(s.name)}</b><div class="bar"><i id="rm-bar" style="width:${m / s.verses * 100}%"></i></div><span id="rm-lbl">${m} / ${s.verses}</span><span class="ar">${s.ar}</span></div>
    <div class="barlbl"><span id="rb-lbl">${m ? `${m} verset${m > 1 ? 's' : ''} mémorisé${m > 1 ? 's' : ''} sur ${s.verses}` : `${s.verses} versets · ${esc(s.fr)}`}</span><span>${m ? pctFr(m / s.verses * 100) : ''}</span></div>
  </header>`;
}
function updateBand() {
  const s = S.surahs[S.surah - 1], m = memCount(s.n), b = $('#rb-bar'), l = $('#rb-lbl');
  if (!b) return;
  b.style.width = m / s.verses * 100 + '%'; $('#rm-bar').style.width = b.style.width; $('#rm-lbl').textContent = `${m} / ${s.verses}`;
  l.textContent = m ? `${m} verset${m > 1 ? 's' : ''} mémorisé${m > 1 ? 's' : ''} sur ${s.verses}` : `${s.verses} versets · ${s.fr}`;
  l.nextElementSibling.textContent = m ? pctFr(m / s.verses * 100) : '';
}

function toolbar() {
  const mush = S.set.mode === 'mushaf';
  return `<div class="chips">
    <button class="chip ${mush ? '' : 'on'}" data-mode2="list" aria-pressed="${!mush}">Verset par verset</button>
    <button class="chip ${mush ? 'on' : ''}" data-mode2="mushaf" aria-pressed="${mush}">Mushaf</button>
    ${mush ? '' : `<button class="chip ${S.set.ph ? 'on' : ''}" data-opt="ph" aria-pressed="${!!S.set.ph}">Phonétique</button>
    <button class="chip ${S.set.fr ? 'on' : ''}" data-opt="fr" aria-pressed="${!!S.set.fr}">Français</button>`}
    ${S.aud ? '' : `<button class="chip" data-act="import">${I.audio}Ajouter l'audio</button>`}
  </div>`;
}

function verseState(a) {
  const k = S.surah + ':' + a;
  return S.mem[k] ? 'done' : (S.sel === a || S.active === a) ? 'part' : '';
}
function verseHTML(a) {
  const d = S.data[S.surah], tag = divTag(S.surah, a);
  const cls = ['verse', S.sel === a ? 'sel' : '', S.active === a ? 'act' : ''].join(' ');
  return `<div class="${cls}" id="v${a}" data-a="${a}" role="button" tabindex="0" aria-label="Verset ${a}${S.mem[S.surah + ':' + a] ? ', mémorisé' : ''}">
    <span class="star ${verseState(a)}">${a}</span>
    <div class="body">${tag ? `<div class="tag">${tag}</div>` : ''}
      <div class="ayah" lang="ar">${d.a[a - 1]}</div>
      <div class="ph">${esc(d.p[a - 1])}</div><div class="fr">${esc(d.f[a - 1])}</div></div>
  </div>`;
}
function mushafHTML() {
  const d = S.data[S.surah];
  return `<div class="mushaf" lang="ar">${d.a.map((t, i) => {
    const a = i + 1, done = S.mem[S.surah + ':' + a], r = RUBMAP[S.surah + ':' + a];
    const hz = r ? `<span class="hz" aria-label="${esc(divTag(S.surah, a))}">۞ </span>` : '';
    return `${hz}<span class="v ${S.sel === a ? 'sel' : ''} ${S.active === a ? 'act' : ''}" id="v${a}" data-a="${a}" role="button" tabindex="0">${t} <span class="n ${done ? 'done' : ''}">﴿${arNum(a)}﴾</span></span> `;
  }).join('')}</div>`;
}
function renderText() {
  const box = $('#text'); if (!box) return;
  box.innerHTML = S.set.mode === 'mushaf' ? mushafHTML() : S.data[S.surah].a.map((_, i) => verseHTML(i + 1)).join('');
}
function refreshVerse(a) {
  if (S.set.mode === 'mushaf') { renderText(); return; }
  const el = document.getElementById('v' + a); if (el) el.outerHTML = verseHTML(a);
}

async function openSurah(n, a = 1) {
  const el = $('#v-read');
  if (S.aud && S.aud.surah !== n) stopAudio();
  S.surah = n; S.rendered = 0; S.loop = null; S.active = 0; S.sel = 0; updateSheet();
  const s = S.surahs[n - 1];
  el.innerHTML = readerBand(s) + `<div class="loading"><div class="star"></div>Ouverture de ${esc(s.name)}…</div>`;
  window.scrollTo(0, 0);
  try { await getSurah(n); }
  catch (e) {
    el.innerHTML = readerBand(s) + `<div class="wrap"><div class="empty">Le texte du Coran n'a pas pu être chargé. Vérifie ta connexion pour la première ouverture, puis réessaie.<br><br><button class="btn pri" data-go="${n}:${a}">Réessayer</button></div></div>`;
    return;
  }
  if (S.surah !== n) return;
  S.markers = await loadSmall('markers:' + n, {});
  await loadAudioFor(n);
  if (S.surah !== n) return;
  el.innerHTML = readerBand(s) + `<div class="wrap"><div id="tb">${toolbar()}</div>` +
    (n !== 1 && n !== 9 ? '<div class="basmala" lang="ar">بِسۡمِ ٱللَّهِ ٱلرَّحۡمَٰنِ ٱلرَّحِيمِ</div>' : '') + `<div id="text"></div></div>`;
  renderText();
  S.rendered = n;
  const band = el.querySelector('.rband'), mini = $('#rmini');
  if (window.IntersectionObserver) { if (S.bandObs) S.bandObs.disconnect(); S.bandObs = new IntersectionObserver(([e]) => mini.classList.toggle('on', !e.isIntersecting && S.tab === 'read')); S.bandObs.observe(band); }
  requestAnimationFrame(() => scrollToAyah(a));
  setLast(n, a);
}
function rerenderToolbar() { const t = $('#tb'); if (t) t.innerHTML = toolbar(); }

/* Sélection d'un verset → feuille d'actions */
function selectAyah(a) {
  const prev = S.sel;
  S.sel = prev === a ? 0 : a;
  if (S.set.mode === 'mushaf') {
    if (prev) document.getElementById('v' + prev)?.classList.remove('sel');
    if (S.sel) document.getElementById('v' + S.sel)?.classList.add('sel');
  } else { if (prev) refreshVerse(prev); if (S.sel) refreshVerse(S.sel); }
  updateSheet();
  if (S.sel) requestAnimationFrame(() => ensureVisible(S.sel));
}
function ensureVisible(a) {
  const el = document.getElementById('v' + a), sh = $('#sheet'); if (!el) return;
  const r = el.getBoundingClientRect(), limit = sh.hidden ? window.innerHeight - 140 : sh.getBoundingClientRect().top;
  if (r.bottom > limit - 12) window.scrollBy({ top: Math.min(r.bottom - limit + 24, r.top - 80), behavior: 'smooth' });
  else if (r.top < 70) window.scrollBy({ top: r.top - 90, behavior: 'smooth' });
}
function updateSheet() {
  const sh = $('#sheet'), a = S.sel;
  const show = a && S.tab === 'read' && S.rendered === S.surah;
  sh.hidden = !show; document.body.classList.toggle('has-sheet', !!show);
  if (!show) return;
  const d = S.data[S.surah], k = S.surah + ':' + a, mem = !!S.mem[k], t = S.markers[a];
  const looping = S.loop && S.loop.a1 === a && S.loop.a2 === a;
  let audioBtn = '';
  if (S.aud) audioBtn = t !== undefined
    ? `<button class="btn sec" data-act="loopa">${looping ? 'Arrêter la boucle' : 'Répéter ce verset'}</button>`
    : `<button class="btn sec" data-act="mark">Repère ici · <span id="sh-time">${fmt(au.currentTime)}</span></button>`;
  sh.innerHTML = `<div class="sh-top"><span class="star ${mem ? 'done' : 'part'}">${a}</span>
      <div><div class="t">Verset ${a}</div><div class="s">${esc(S.surahs[S.surah - 1].name)}${t !== undefined ? ` · repère à ${fmt(t)} <button class="lnk" data-act="unmark" style="color:var(--cobalt);min-height:auto">effacer</button>` : ''}</div></div>
      <button class="x" data-act="unsel" aria-label="Fermer">${I.close}</button></div>
    ${S.set.mode === 'mushaf' || !S.set.fr ? `<div class="sh-fr">${esc(d.f[a - 1])}</div>` : '<div style="height:12px"></div>'}
    <div class="sh-acts">${audioBtn}<button class="btn memo ${mem ? 'on' : ''}" data-act="mem" aria-pressed="${mem}">${mem ? 'Mémorisé ✓' : 'Je le connais'}</button></div>`;
}

function setLast(s, a) {
  if (S.last && S.last.s === s && S.last.a === a) return;
  S.last = { s, a }; saveSmall('last', S.last, 600);
}
let scrollT = 0;
window.addEventListener('scroll', () => {
  if (S.tab !== 'read' || !S.rendered) return;
  const now = Date.now(); if (now - scrollT < 400) return; scrollT = now;
  const hdr = document.querySelector('#v-read .band');
  const y = (hdr ? hdr.getBoundingClientRect().bottom : 120) + 14;
  const el = document.elementFromPoint(window.innerWidth / 2, y);
  const v = el && el.closest && el.closest('[data-a]');
  if (v) setLast(S.surah, +v.dataset.a);
  else if (window.scrollY < 40) setLast(S.surah, 1);
}, { passive: true });

function toggleMem(a) {
  const k = S.surah + ':' + a, on = !S.mem[k];
  if (on) S.mem[k] = 1; else delete S.mem[k];
  saveSmall('mem', S.mem);
  refreshVerse(a); updateSheet(); updateBand(); askPersist();
  if (on && memCount(S.surah) === S.surahs[S.surah - 1].verses) toast(`Sourate ${S.surahs[S.surah - 1].name} entièrement mémorisée. Bārak Allāhu fīk !`, 3500);
}

/* ════════════════════════════════════════════════════════════════════
   Audio (balise <audio> : économe, continue écran verrouillé)
   ════════════════════════════════════════════════════════════════════ */
const au = new Audio();
au.preload = 'auto';
au.setAttribute('playsinline', '');
let audURL = null, raf = 0;

function stopAudio() {
  au.pause(); cancelAnimationFrame(raf);
  if (audURL) URL.revokeObjectURL(audURL);
  audURL = null; au.removeAttribute('src'); try { au.load(); } catch (e) {}
  S.aud = null; S.loop = null; S.active = 0;
  $('#player').hidden = true; $('#player').classList.remove('open'); document.body.classList.remove('has-player');
}
async function loadAudioFor(n) {
  if (S.aud && S.aud.surah === n) { updatePlayer(); return; }
  stopAudio();
  if (!S.audioKeys.has(n)) return;
  let rec; try { rec = await DB.get('audio', n); } catch (e) {}
  if (!rec || S.surah !== n) return;
  attachAudio(n, rec);
}
function attachAudio(n, rec) {
  audURL = URL.createObjectURL(rec.blob);
  au.src = audURL;
  au.playbackRate = au.defaultPlaybackRate = S.set.rate;
  S.aud = { surah: n, name: rec.name, size: rec.size };
  $('#player').hidden = false; document.body.classList.add('has-player');
  $('#pl-file').textContent = rec.name;
  $('#rate').value = S.set.rate; $('#rate-v').textContent = '×' + String(S.set.rate).replace('.', ',');
  if ('mediaSession' in navigator) {
    try { navigator.mediaSession.metadata = new MediaMetadata({ title: `Sourate ${S.surahs[n - 1].name}`, artist: 'Tilāwa', album: rec.name, artwork: [{ src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' }] }); } catch (e) {}
  }
  updatePlayer();
}
async function importAudio(file) {
  const n = S.surah;
  if (Object.keys(S.markers).length && !(await ask('Le nouvel audio remplacera l\'ancien et effacera les repères de cette sourate.', 'Remplacer'))) return;
  const rec = { name: file.name, type: file.type, size: file.size, blob: new Blob([file], { type: file.type || 'audio/mp4' }), added: Date.now() };
  try { await DB.set('audio', n, rec); S.audioKeys.add(n); }
  catch (e) { toast('Espace insuffisant : cet audio ne sera pas conservé après fermeture.'); }
  S.markers = {}; saveSmall('markers:' + n, {}, 0);
  stopAudio(); attachAudio(n, rec);
  rerenderToolbar(); renderText(); updateSheet();
  au.addEventListener('error', () => toast('Ce fichier audio ne peut pas être lu sur cet appareil. Essaie un mp3 ou un m4a.'), { once: true });
  toast(`Audio ajouté à ${S.surahs[n - 1].name}. Touche un verset pour placer son repère.`, 3600);
  askPersist();
}

const sortedMarkers = () => Object.entries(S.markers).map(([a, t]) => [+a, t]).sort((x, y) => x[1] - y[1]);
function endOf(a) {
  const t = S.markers[a], nx = sortedMarkers().find(([, x]) => x > t + 0.05);
  return nx ? nx[1] : (au.duration || Infinity);
}
function setLoop(a1, a2, jump = true) {
  if (S.markers[a1] === undefined || S.markers[a2] === undefined) return;
  if (S.markers[a2] < S.markers[a1]) [a1, a2] = [a2, a1];
  S.loop = { a1, a2, start: S.markers[a1], end: endOf(a2) };
  if (jump) { au.currentTime = S.loop.start; play(); }
  updatePlayer(); updateSheet();
}
function clearLoop() { S.loop = null; updatePlayer(); updateSheet(); }
function loopAyah(a) {
  if (S.loop && S.loop.a1 === a && S.loop.a2 === a) { clearLoop(); return; }
  setLoop(a, a);
}
function play() { const p = au.play(); if (p && p.catch) p.catch(() => toast('Touche le bouton lecture pour démarrer.')); }

function markAyah(a) {
  S.markers[a] = Math.round(au.currentTime * 100) / 100;
  saveSmall('markers:' + S.surah, S.markers, 0);
  if (S.loop) S.loop.end = endOf(S.loop.a2);
  drawTicks();
  // enchaîne : sélectionne le verset suivant pour marquer pendant l'écoute
  const nxt = a + 1, max = S.data[S.surah].a.length;
  if (nxt <= max && S.markers[nxt] === undefined) selectAyah(nxt);
  else updateSheet();
}
function unmarkAyah(a) {
  delete S.markers[a];
  saveSmall('markers:' + S.surah, S.markers, 0);
  if (S.loop && (S.loop.a1 === a || S.loop.a2 === a)) S.loop = null;
  drawTicks(); updatePlayer(); updateSheet();
}
function curMarkerIdx(t) {
  const m = sortedMarkers(); let i = -1;
  for (let k = 0; k < m.length; k++) if (t >= m[k][1] - 0.02) i = k;
  return [m, i];
}
function skip(dir) {
  const t = au.currentTime, [m, i] = curMarkerIdx(t);
  if (!m.length) { au.currentTime = Math.max(0, t + dir * 5); return; }
  if (dir < 0) au.currentTime = (i >= 0 && t - m[i][1] > 1.5 ? m[i] : m[Math.max(0, i - 1)])[1];
  else if (i + 1 < m.length) au.currentTime = m[i + 1][1];
  tick(true);
}

function tick(once) {
  const t = au.currentTime, d = au.duration;
  if (S.loop && !au.paused && t >= S.loop.end - 0.04) au.currentTime = S.loop.start;
  const pct = d ? Math.min(100, t / d * 100) : 0;
  $('#pl-fill').style.width = pct + '%'; $('#pl-thumb').style.left = pct + '%'; $('#pl-mini').style.width = pct + '%';
  $('#pl-cur').textContent = fmt(t);
  const st = $('#sh-time'); if (st) st.textContent = fmt(t);
  const [m, i] = curMarkerIdx(t), act = i >= 0 ? m[i][0] : 0;
  if (act !== S.active) {
    const old = S.active; S.active = act;
    if (S.set.mode === 'mushaf') { document.getElementById('v' + old)?.classList.remove('act'); document.getElementById('v' + act)?.classList.add('act'); }
    else { if (old) refreshVerse(old); if (act) refreshVerse(act); }
    const el = document.getElementById('v' + act);
    if (el && !au.paused && S.tab === 'read') {
      const r = el.getBoundingClientRect(), bottom = window.innerHeight - 260;
      if (r.top < 170 || r.top > bottom) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
    updatePlayerTitle();
  }
  if (!once && !au.paused) raf = requestAnimationFrame(() => tick());
}
function updatePlayerTitle() {
  let t = S.surahs[S.surah - 1].name;
  if (S.loop) t = S.loop.a1 === S.loop.a2 ? `Verset ${S.loop.a1} en boucle` : `Versets ${S.loop.a1} à ${S.loop.a2} en boucle`;
  else if (S.active) t = `${t} · verset ${S.active}`;
  $('#pl-t').textContent = t;
}
function updatePlayer() {
  if (!S.aud) return;
  $('#pl-dur').textContent = fmt(au.duration);
  $('#pl-icon').innerHTML = au.paused ? '<path d="M7 4l13 8-13 8z"/>' : '<path d="M6 4h4v16H6zM14 4h4v16h-4z"/>';
  $('#pl-icon').closest('button').setAttribute('aria-label', au.paused ? 'Lecture' : 'Pause');
  const marked = sortedMarkers(), line = $('#pl-loop-line');
  if (marked.length >= 2) {
    const opts = sel => marked.map(([a]) => `<option value="${a}" ${a === sel ? 'selected' : ''}>V. ${a}</option>`).join('');
    const a1 = S.loop ? S.loop.a1 : marked[0][0], a2 = S.loop ? S.loop.a2 : marked[marked.length - 1][0];
    line.innerHTML = `<span class="k">Répéter</span><select id="lp1" aria-label="Du verset">${opts(a1)}</select><span>→</span><select id="lp2" aria-label="Au verset">${opts(a2)}</select><button class="tg ${S.loop ? 'on' : ''}" data-act="loop">${S.loop ? 'Arrêter' : 'Lancer'}</button>`;
    line.hidden = false;
    $('#lp1').onchange = $('#lp2').onchange = () => { if (S.loop) setLoop(+$('#lp1').value, +$('#lp2').value, false); };
  } else {
    line.innerHTML = `<span class="hint" style="color:var(--on-band-3)">Place des repères sur 2 versets ou plus pour répéter un passage.</span>`;
  }
  drawTicks(); updatePlayerTitle(); tick(true);
}
function drawTicks() {
  const d = au.duration;
  $('#pl-ticks').innerHTML = d ? sortedMarkers().map(([, t]) => `<i style="left:${t / d * 100}%"></i>`).join('') : '';
}
au.addEventListener('play', () => { updatePlayer(); cancelAnimationFrame(raf); tick(); });
au.addEventListener('pause', updatePlayer);
au.addEventListener('ended', () => { if (S.loop) { au.currentTime = S.loop.start; play(); } else updatePlayer(); });
au.addEventListener('timeupdate', () => { if (S.loop && !au.paused && au.currentTime >= S.loop.end - 0.04) au.currentTime = S.loop.start; });
au.addEventListener('loadedmetadata', () => { if (S.loop) S.loop.end = endOf(S.loop.a2); updatePlayer(); });
au.addEventListener('durationchange', updatePlayer);
au.addEventListener('seeked', () => tick(true));
if ('mediaSession' in navigator) {
  const ms = navigator.mediaSession;
  [['play', play], ['pause', () => au.pause()], ['previoustrack', () => skip(-1)], ['nexttrack', () => skip(1)],
   ['seekbackward', () => { au.currentTime = Math.max(0, au.currentTime - 5); }], ['seekforward', () => { au.currentTime += 5; }]]
    .forEach(([k, f]) => { try { ms.setActionHandler(k, f); } catch (e) {} });
}
function bindSeek() {
  const bar = $('#pl-bar');
  const seek = e => { const r = bar.getBoundingClientRect(), d = au.duration; if (!d) return; au.currentTime = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * d; tick(true); };
  bar.addEventListener('pointerdown', e => { bar.setPointerCapture(e.pointerId); seek(e); });
  bar.addEventListener('pointermove', e => { if (bar.hasPointerCapture(e.pointerId)) seek(e); });
}

/* ════════════════════════════════════════════════════════════════════
   Onglet Progrès
   ════════════════════════════════════════════════════════════════════ */
async function renderProg() {
  const total = Object.keys(S.mem).length, pct = total / 6236 * 100, st = juzStats();
  const started = S.surahs.filter(s => memCount(s.n)).sort((x, y) => memCount(y.n) / y.verses - memCount(x.n) / x.verses);
  let persisted = null;
  try { persisted = navigator.storage && navigator.storage.persisted ? await navigator.storage.persisted() : null; } catch (e) {}
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const audios = [...S.audioKeys].sort((a, b) => a - b), sizes = {};
  for (const n of audios) { try { const r = await DB.get('audio', n); sizes[n] = r ? r.size : 0; } catch (e) {} }
  const mb = b => (b / 1048576).toFixed(1).replace('.', ',') + ' Mo';

  $('#v-prog').innerHTML = `<header class="band">
      <div class="kick">Ta mémorisation</div>
      <div class="row" style="margin-top:6px"><div><div class="big">${total}</div><div class="sub">versets sur 6 236</div></div><div class="ar" aria-hidden="true">حفظ</div></div>
      <div class="bar"><i style="width:${Math.max(pct, total ? .8 : 0)}%"></i></div>
      <div class="barlbl"><span>${pctFr(pct)} du Coran</span><span>${started.length} sourate${started.length > 1 ? 's' : ''} commencée${started.length > 1 ? 's' : ''}</span></div>
    </header><div class="wrap">
    <h2 class="h2">Par juz</h2>
    <div class="juz">${st.tot.map((t, i) => { const p = st.mem[i] / t * 100;
      return `<button data-go="${S.meta.juz[i][0]}:${S.meta.juz[i][1]}" class="${p >= 100 ? 'full' : ''}" aria-label="Juz ${i + 1}, ${pctFr(p)} mémorisé"><i style="height:${p}%"></i><span>${i + 1}</span></button>`; }).join('')}</div>
    ${started.length ? `<h2 class="h2">Sourates commencées</h2><div class="list">${started.map(surahItem).join('')}</div>` : `<p class="hint" style="margin-top:18px">Touche un verset puis « Je le connais » : il apparaîtra ici.</p>`}

    <h2 class="h2">Sauvegarde</h2>
    <div class="kv"><span class="k">Données protégées par l'iPhone</span><span class="${persisted ? 'ok' : 'warn'}">${persisted ? 'Oui' : 'Pas encore'}</span></div>
    ${!standalone ? `<p class="hint" style="margin:10px 0 0">Pour que Safari ne supprime jamais ta progression : bouton Partager, puis « Sur l'écran d'accueil », et ouvre Tilāwa depuis son icône.</p>` : ''}
    <div class="row2"><button class="btn sec" data-act="export">Exporter ma progression</button><button class="btn memo" data-act="restore">Importer</button></div>
    <p class="hint" style="margin-top:8px">L'export contient tes versets mémorisés et tes repères, sans les fichiers audio.</p>

    <h2 class="h2">Audios enregistrés</h2>
    ${audios.length ? audios.map(n => `<div class="kv"><span class="k">${n}. ${esc(S.surahs[n - 1].name)}</span><span class="v">${mb(sizes[n] || 0)}</span><button class="btn danger" data-delaudio="${n}">Supprimer</button></div>`).join('')
      : '<p class="hint">Aucun audio pour l\'instant. Ouvre une sourate et touche « Ajouter l\'audio ».</p>'}
    <p class="hint" style="margin:22px 0 0;text-align:center">Le texte complet du Coran est enregistré sur l'appareil : Tilāwa fonctionne sans connexion.</p>
  </div>`;
}
function exportBackup() {
  const markers = {};
  for (const [s, v] of Object.entries(S.allMarkers)) if (v && Object.keys(v).length) markers[s] = v;
  const data = { app: 'tilawa', v: 1, date: new Date().toISOString(), mem: S.mem, last: S.last, settings: S.set, markers };
  const d = new Date(), name = `tilawa-sauvegarde-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.json`;
  const file = new File([JSON.stringify(data)], name, { type: 'application/json' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) { navigator.share({ files: [file], title: 'Sauvegarde Tilāwa' }).catch(() => {}); return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
async function importBackup(file) {
  let d; try { d = JSON.parse(await file.text()); } catch (e) { toast('Ce fichier est illisible. Choisis un fichier exporté depuis Tilāwa.'); return; }
  if (!d || d.app !== 'tilawa' || typeof d.mem !== 'object') { toast('Ce fichier ne vient pas de Tilāwa.'); return; }
  const n = Object.keys(d.mem).length;
  if (!(await ask(`Ajouter cette sauvegarde (${n} versets mémorisés) à ta progression actuelle ?`, 'Importer'))) return;
  Object.assign(S.mem, d.mem); saveSmall('mem', S.mem, 0);
  if (d.markers) for (const [s, m] of Object.entries(d.markers)) {
    const cur = Object.assign(await loadSmall('markers:' + s, {}), m);
    saveSmall('markers:' + s, cur, 0); if (+s === S.surah) S.markers = cur;
  }
  if (!S.last && d.last) { S.last = d.last; saveSmall('last', S.last, 0); }
  toast('Sauvegarde importée.');
  renderProg(); if (S.rendered) { renderText(); updateBand(); updatePlayer(); }
}
let persistAsked = false;
function askPersist() { if (persistAsked || !navigator.storage || !navigator.storage.persist) return; persistAsked = true; navigator.storage.persist().catch(() => {}); }

/* ════════════════════════════════════════════════════════════════════
   Onglet Tajwīd
   ════════════════════════════════════════════════════════════════════ */
const RULES = [
  ['Madd', 'مد', 'Prolongation de 2, 4 ou 6 temps sur les lettres de prolongation ا و ي.'],
  ['Ghunna', 'غنة', 'Nasalisation de 2 temps sur ن ou م portant une shadda.'],
  ['Ikhfāʾ', 'إخفاء', 'Le nūn sākin ou le tanwīn est dissimulé devant 15 lettres, avec ghunna.'],
  ['Idghām', 'إدغام', 'Le nūn sākin ou le tanwīn fusionne dans ي ر م ل و ن (avec ghunna pour ي ن م و).'],
  ['Iqlāb', 'إقلاب', 'Le nūn sākin ou le tanwīn devient un م devant la lettre ب.'],
  ['Iẓhār', 'إظهار', 'Le nūn sākin ou le tanwīn se prononce clairement devant ء ه ع ح غ خ.'],
  ['Qalqala', 'قلقلة', 'Léger rebond sur ق ط ب ج د quand elles portent un sukūn.'],
  ['Tafkhīm', 'تفخيم', 'Prononciation épaisse des lettres emphatiques خ ص ض غ ط ق ظ, et du ر selon le contexte.'],
  ['Tarqīq', 'ترقيق', 'Prononciation fine, notamment du ر avec kasra.'],
  ['Waqf', 'وقف', 'Signes de pause : م obligatoire, لا interdite, ج permise, قلى préférable, صلى continuer de préférence.'],
];
function renderTaj() {
  $('#v-taj').innerHTML = `<header class="band"><div class="row"><div><div class="kick">Règles de récitation</div><h1>Tajwīd</h1></div><div class="ar" aria-hidden="true">التجويد</div></div></header>
    <div class="wrap">${RULES.map(([n, a, d], i) => `<div class="rule"><span class="star ${['part', 'done', ''][i % 3]}" aria-hidden="true"></span><div style="flex:1"><div class="t">${n}<span lang="ar">${a}</span></div><p>${d}</p></div></div>`).join('')}
    <div class="note">La coloration tajwīd du texte arrivera dans une prochaine version, à partir d'un texte annoté selon les vraies règles.</div></div>`;
}

/* ════════════════════════════════════════════════════════════════════
   Événements
   ════════════════════════════════════════════════════════════════════ */
function bindStatic() {
  document.addEventListener('click', async e => {
    const v = e.target.closest('[data-a]');
    const b = e.target.closest('button');
    if (!b && v && S.tab === 'read') return selectAyah(+v.dataset.a);
    if (!b) return;
    const ds = b.dataset;
    if (ds.tab) return showTab(ds.tab);
    if (ds.go) { const [s, a] = ds.go.split(':').map(Number); if (s >= 1 && s <= 114) go(s, a); return; }
    if (ds.mode) { S.navMode = ds.mode; renderNav(); return; }
    if (ds.mode2) { S.set.mode = ds.mode2; saveSmall('settings', S.set); rerenderToolbar(); renderText(); if (S.sel) scrollToAyah(S.sel); updateSheet(); return; }
    if (ds.opt) { S.set[ds.opt] = !S.set[ds.opt]; saveSmall('settings', S.set); applySettings(); rerenderToolbar(); updateSheet(); return; }
    if (ds.delaudio) {
      const n = +ds.delaudio;
      if (!(await ask(`Supprimer l'audio de ${S.surahs[n - 1].name} ? Tes repères sont conservés.`, 'Supprimer'))) return;
      await DB.del('audio', n).catch(() => {}); S.audioKeys.delete(n);
      if (S.aud && S.aud.surah === n) { stopAudio(); rerenderToolbar(); updateSheet(); }
      renderProg(); return;
    }
    switch (ds.act) {
      case 'import': $('#f-audio').click(); break;
      case 'play': if (au.src) au.paused ? play() : au.pause(); break;
      case 'expand': $('#player').classList.toggle('open'); break;
      case 'back': au.currentTime = Math.max(0, au.currentTime - 5); tick(true); break;
      case 'fwd': au.currentTime = Math.min(au.duration || 0, au.currentTime + 5); tick(true); break;
      case 'prev': skip(-1); break;
      case 'next': skip(1); break;
      case 'loop': if (S.loop) clearLoop(); else setLoop(+$('#lp1').value, +$('#lp2').value); break;
      case 'unsel': selectAyah(S.sel); break;
      case 'mem': toggleMem(S.sel); break;
      case 'mark': markAyah(S.sel); break;
      case 'unmark': unmarkAyah(S.sel); break;
      case 'loopa': loopAyah(S.sel); break;
      case 'export': exportBackup(); break;
      case 'restore': $('#f-backup').click(); break;
    }
  });
  document.addEventListener('keydown', e => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('[data-a]')) { e.preventDefault(); selectAyah(+e.target.dataset.a); }
    if (e.key === 'Escape' && S.sel) selectAyah(S.sel);
  });
  $('#rate').addEventListener('input', e => {
    S.set.rate = +e.target.value; au.playbackRate = au.defaultPlaybackRate = S.set.rate;
    $('#rate-v').textContent = '×' + String(S.set.rate).replace('.', ','); saveSmall('settings', S.set);
  });
  $('#f-audio').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) importAudio(f); });
  $('#f-backup').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) importBackup(f); });
  bindSeek();
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushSaves(); });
  window.addEventListener('pagehide', flushSaves);
}

boot().catch(e => {
  document.getElementById('app').innerHTML = `<div class="wrap"><div class="empty" style="margin-top:80px">Tilāwa n'a pas pu démarrer : ${esc(e.message)}. Recharge la page.</div></div>`;
});
