import { ICONS } from './icons.js';
import { store } from './store.js';
import { EQUIP } from './data/equipment.js';

export const MUSCLE_NAMES = { chest: 'Pecho', deltoids: 'Hombro', biceps: 'Bíceps', triceps: 'Tríceps', forearm: 'Antebrazo', abs: 'Abdomen', obliques: 'Oblicuos', trapezius: 'Trapecio', 'upper-back': 'Espalda alta', 'lower-back': 'Espalda baja', gluteal: 'Glúteo', quadriceps: 'Cuádriceps', hamstring: 'Femoral', adductors: 'Aductores', calves: 'Pantorrilla', neck: 'Cuello' };

/* ---------- DOM ---------- */
export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  if (props) {
    for (const [k, v] of Object.entries(props)) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'style') { if (typeof v === 'string') el.style.cssText = v; else Object.assign(el.style, v); }
      else if (k === 'on') for (const [ev, fn] of Object.entries(v)) el.addEventListener(ev, fn);
      else if (k === 'html') el.innerHTML = v;
      else if (k === 'value' || k === 'checked' || k === 'disabled' || k === 'selected') el[k] = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
  }
  append(el, children);
  return el;
}

function append(el, children) {
  for (const c of children) {
    if (c == null || c === false) continue;
    if (Array.isArray(c)) append(el, c);
    else el.appendChild(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

export function icon(name, size = 24) {
  const t = document.createElement('template');
  t.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="' + size + '" height="' + size +
    '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="ic ic-' + name + '">' +
    (ICONS[name] || ICONS.info) + '</svg>';
  return t.content.firstChild;
}

export function mount(root, node) {
  root.replaceChildren(node);
}

export function navigate(hash) {
  if (location.hash === hash) window.dispatchEvent(new HashChangeEvent('hashchange'));
  else location.hash = hash;
}

export function fmtTime(sec) {
  sec = Math.max(0, Math.round(sec));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m + ':' + String(s).padStart(2, '0');
}

/* ---------- Componentes ---------- */
export function button(label, { style = 'primary', icon: ic, onClick, cls = '' } = {}) {
  return h('button', { class: 'btn btn-' + style + ' ' + cls, type: 'button', on: { click: onClick || (() => {}) } },
    ic ? icon(ic, 22) : null, label ? h('span', null, label) : null);
}

export function chip(text, { color = null, icon: ic = null, onClick = null } = {}) {
  return h(onClick ? 'button' : 'span', {
    class: 'chip' + (color ? ' chip-' + color : '') + (onClick ? ' tappable' : ''),
    type: onClick ? 'button' : null,
    on: onClick ? { click: onClick } : null,
  }, ic ? icon(ic, 16) : null, text);
}

export function muscleChips(exercise) {
  const wrap = h('div', { class: 'chips' });
  (exercise.primary || []).forEach((m) => wrap.appendChild(chip(MUSCLE_NAMES[m] || m, { color: 'primary' })));
  (exercise.secondary || []).forEach((m) => wrap.appendChild(chip(MUSCLE_NAMES[m] || m, { color: 'secondary' })));
  return wrap;
}

export function segmented(options, value, onChange) {
  const opts = options.map((o) => (typeof o === 'object' ? o : { value: o, label: String(o) }));
  let idx = Math.max(0, opts.findIndex((o) => o.value === value));
  const thumb = h('i', { class: 'seg-thumb' });
  const btns = opts.map((o, i) => h('button', {
    class: 'seg-btn' + (i === idx ? ' on' : ''), type: 'button',
    on: {
      click: () => {
        if (i === idx) return;
        idx = i; sync(); haptic('light'); onChange && onChange(o.value);
      },
    },
  }, o.label));
  const el = h('div', { class: 'seg' }, thumb, btns);
  function sync() {
    thumb.style.width = 'calc((100% - 4px) / ' + opts.length + ')';
    thumb.style.transform = 'translateX(' + idx * 100 + '%)';
    btns.forEach((b, i) => b.classList.toggle('on', i === idx));
  }
  sync();
  el.setValue = (v) => { const i = opts.findIndex((o) => o.value === v); if (i >= 0) { idx = i; sync(); } };
  return el;
}

export function toggle(on, onChange) {
  const el = h('button', { class: 'switch' + (on ? ' on' : ''), type: 'button', role: 'switch', 'aria-checked': String(!!on) },
    h('i'));
  el.addEventListener('click', () => {
    const v = !el.classList.contains('on');
    el.classList.toggle('on', v);
    el.setAttribute('aria-checked', String(v));
    haptic('light');
    onChange && onChange(v);
  });
  return el;
}

export function stepper({ value, step = 1, min = 0, max = 9999, unit = '', onChange }) {
  let v = value;
  const out = h('div', { class: 'stp-val' });
  const dec = (n) => (Math.round(n * 100) / 100);
  const show = () => { out.textContent = dec(v) + (unit ? ' ' + unit : ''); };
  const bump = (d) => {
    const n = Math.min(max, Math.max(min, dec(v + d * step)));
    if (n === v) return false;
    v = n; show(); onChange && onChange(v); return true;
  };
  const hold = (d) => {
    const b = h('button', { class: 'stp-btn', type: 'button', 'aria-label': d > 0 ? 'Más' : 'Menos' }, icon(d > 0 ? 'plus' : 'minus', 22));
    let timer = null;
    let rep = null;
    const stop = () => { clearTimeout(timer); clearInterval(rep); timer = rep = null; };
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (bump(d)) haptic('light');
      timer = setTimeout(() => { rep = setInterval(() => bump(d), 90); }, 400);
    });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => b.addEventListener(ev, stop));
    b.addEventListener('contextmenu', (e) => e.preventDefault());
    return b;
  };
  show();
  const el = h('div', { class: 'stp' }, hold(-1), out, hold(1));
  el.setValue = (n) => { v = n; show(); };
  el.getValue = () => v;
  return el;
}

/* ---------- Hojas inferiores ---------- */
let sheetCount = 0;
export function sheet({ title, content, actions } = {}) {
  const panel = h('div', { class: 'sheet-panel', role: 'dialog', 'aria-modal': 'true' });
  const backdrop = h('div', { class: 'sheet-backdrop' }, panel);
  let closed = false;
  const api = {
    close() {
      if (closed) return;
      closed = true;
      if (--sheetCount <= 0) { sheetCount = 0; document.documentElement.style.overflow = ''; }
      backdrop.classList.remove('open');
      panel.style.transform = '';
      setTimeout(() => backdrop.remove(), 320);
      document.removeEventListener('keydown', onKey);
      if (api.onClose) api.onClose();
    },
    el: panel,
  };
  const onKey = (e) => { if (e.key === 'Escape') api.close(); };
  document.addEventListener('keydown', onKey);

  const head = h('div', { class: 'sheet-head' }, h('div', { class: 'sheet-grab' }), title ? h('h2', { class: 'sheet-title' }, title) : null);
  panel.appendChild(head);
  if (content) panel.appendChild(h('div', { class: 'sheet-body' }, content));
  if (actions && actions.length) {
    panel.appendChild(h('div', { class: 'sheet-actions' }, actions.map((a) => h('button', {
      class: 'btn btn-' + (a.style || 'secondary'), type: 'button',
      on: { click: async () => { const r = a.onClick ? await a.onClick(api) : undefined; if (r !== false) api.close(); } },
    }, a.label))));
  }
  backdrop.addEventListener('click', (e) => { if (e.target === backdrop) api.close(); });

  // Arrastrar hacia abajo desde la cabecera para cerrar
  let y0 = null;
  head.addEventListener('touchstart', (e) => { y0 = e.touches[0].clientY; panel.style.transition = 'none'; }, { passive: true });
  head.addEventListener('touchmove', (e) => {
    if (y0 == null) return;
    const dy = Math.max(0, e.touches[0].clientY - y0);
    panel.style.transform = 'translateY(' + dy + 'px)';
  }, { passive: true });
  head.addEventListener('touchend', (e) => {
    if (y0 == null) return;
    const dy = e.changedTouches[0].clientY - y0;
    y0 = null;
    panel.style.transition = '';
    if (dy > 90) api.close(); else panel.style.transform = '';
  });

  document.body.appendChild(backdrop);
  sheetCount++;
  document.documentElement.style.overflow = 'hidden';
  requestAnimationFrame(() => requestAnimationFrame(() => backdrop.classList.add('open')));
  return api;
}

export function toast(text, kind) {
  let host = document.getElementById('toasts');
  if (!host) { host = h('div', { id: 'toasts' }); document.body.appendChild(host); }
  const t = h('div', { class: 'toast' + (kind ? ' toast-' + kind : '') },
    kind === 'ok' ? icon('check', 18) : kind === 'bad' ? icon('alert', 18) : kind === 'rest' ? icon('timer', 18) : null, text);
  host.appendChild(t);
  requestAnimationFrame(() => t.classList.add('in'));
  setTimeout(() => { t.classList.remove('in'); setTimeout(() => t.remove(), 300); }, 2400);
}

/* ---------- Dispositivo ---------- */
const settings = () => store.get().settings;

export function haptic(kind = 'light') {
  if (!settings().haptics || !navigator.vibrate) return;
  try { navigator.vibrate(kind === 'success' ? [12, 40, 12] : kind === 'warning' ? [30, 40, 30] : 8); } catch (e) { /* noop */ }
}

let voiceCache = null;
function pickVoice() {
  if (!('speechSynthesis' in window)) return null;
  const vs = speechSynthesis.getVoices();
  if (!vs.length) return null;
  if (voiceCache && vs.includes(voiceCache)) return voiceCache;
  voiceCache = vs.find((v) => v.lang === 'es-MX') || vs.find((v) => v.lang === 'es-US') || vs.find((v) => v.lang.startsWith('es')) || null;
  return voiceCache;
}

export function speak(text, { rate = 1 } = {}) {
  if (!text || !settings().voice || !('speechSynthesis' in window)) return;
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    const v = pickVoice();
    u.lang = v ? v.lang : 'es-MX';
    if (v) u.voice = v;
    u.rate = rate > 0 ? rate : 1.0;
    speechSynthesis.speak(u);
  } catch (e) { /* noop */ }
}

let actx = null;
function getCtx() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  actx = actx || new AC();
  if (actx.state === 'suspended') { try { actx.resume(); } catch (e) { /* noop */ } }
  return actx;
}

// iOS: el audio y la voz solo se habilitan dentro de un gesto del usuario.
document.addEventListener('pointerdown', () => {
  try { getCtx(); } catch (e) { /* noop */ }
  try {
    if ('speechSynthesis' in window) {
      const u = new SpeechSynthesisUtterance('');
      u.volume = 0;
      speechSynthesis.speak(u);
    }
  } catch (e) { /* noop */ }
}, { once: true, capture: true });

export function beep(kind = 'tick') {
  if (!settings().sounds) return;
  try {
    if (!getCtx()) return;
    const tone = (freq, at, dur, vol = 0.18) => {
      const o = actx.createOscillator();
      const g = actx.createGain();
      o.type = 'sine';
      o.frequency.value = freq;
      const t0 = actx.currentTime + at;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol, t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g).connect(actx.destination);
      o.start(t0);
      o.stop(t0 + dur + 0.02);
    };
    if (kind === 'go') tone(1320, 0, 0.35, 0.22);
    else if (kind === 'done') { tone(988, 0, 0.16); tone(1319, 0.2, 0.3); }
    else tone(880, 0, 0.07, 0.12);
  } catch (e) { /* noop */ }
}

let wakeLock = null;
export async function keepAwake(on) {
  try {
    if (!on) { if (wakeLock) { await wakeLock.release(); wakeLock = null; } return; }
    if (!('wakeLock' in navigator) || !settings().keepAwake) return;
    wakeLock = await navigator.wakeLock.request('screen');
    wakeLock.addEventListener('release', () => { wakeLock = null; });
  } catch (e) { /* noop */ }
}
document.addEventListener('visibilitychange', () => {
  // El wake lock se libera al ocultar la pestaña; el visor de entrenamiento vuelve a pedirlo si lo necesita.
  if (document.visibilityState === 'visible' && window.__formaWantAwake) keepAwake(true);
});

/* ---------- Utilidades extra (uso interno de las vistas de A) ---------- */
export function bottomBar(...children) {
  return h('div', { class: 'bottom-bar' }, h('div', { class: 'bb-in' }, children));
}

export function emptyState(iconName, text, sub) {
  return h('div', { class: 'empty' }, h('div', { class: 'empty-ic' }, icon(iconName, 32)),
    h('div', { class: 'headline' }, text), sub ? h('div', { class: 'subhead t2' }, sub) : null);
}

export function equipIcon(equip) {
  const e = EQUIP.find((x) => x.id === equip);
  return e ? e.icon : 'machine';
}

/* Tarjeta de máquina con foto de catálogo 4:3, nombre (headline) y alias (footnote) debajo.
   opts: {selected (undefined = no seleccionable), onClick, count, photoUrl (foto propia opcional)} */
export function machineCard(m, { selected, onClick, count, photoUrl } = {}) {
  const pickable = selected !== undefined;
  const ph = h('div', { class: 'mcard-ph' }, icon(EQUIP.find((e) => e.id === m.equip)?.icon || 'machine', 40));
  const img = h('img', { src: photoUrl || m.photo, alt: '', loading: 'lazy', decoding: 'async', draggable: 'false' });
  img.addEventListener('load', () => { if (ph.firstChild && ph.firstChild.tagName !== 'IMG') ph.firstChild.remove(); });
  img.addEventListener('error', () => { img.remove(); });
  ph.appendChild(img);
  if (pickable) ph.appendChild(h('span', { class: 'tick' }, icon('check', 16)));
  if (count != null) ph.appendChild(h('span', { class: 'mc' }, count));
  const el = h('button', {
    class: 'mcard' + (pickable ? ' pickable' : '') + (selected ? ' sel' : ''), type: 'button',
    on: { click: () => { if (onClick) onClick(el); } },
  }, ph, h('div', { class: 'mn' }, m.name), m.alias ? h('div', { class: 'ma' }, m.alias) : null);
  el.setSelected = (v) => el.classList.toggle('sel', !!v);
  el.setPhoto = (url) => { if (url) img.src = url; };
  return el;
}

export function levelDots(level) {
  return h('span', { class: 'dots', 'aria-label': 'Nivel ' + level },
    [1, 2, 3].map((i) => h('i', { class: i <= level ? 'on' : '' })));
}

export function applyTheme() {
  const t = settings().theme || 'dark';
  const dark = t === 'dark' || (t === 'auto' && !(window.matchMedia && matchMedia('(prefers-color-scheme: light)').matches));
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', dark ? '#000000' : '#F2F2F7');
}

export function savePlan(plan) {
  try { sessionStorage.setItem('forma.plan', JSON.stringify(plan)); sessionStorage.removeItem('forma.active'); } catch (e) { /* noop */ }
  // Calienta la caché sin conexión con las fotos y guías del plan (silencioso).
  try { prefetchExercises(((plan && plan.items) || []).map((i) => i.exerciseId)); } catch (e) { /* noop */ }
}

/* ---------- Medios sin conexión ---------- */
// Caché persistente (no se borra al subir VERSION del service worker): fotos de ejercicios y guías.
export const MEDIA_CACHE = 'forma-media';

export function mediaUrlsFor(ex) {
  const abs = (u) => new URL(u, document.baseURI).href;
  const out = (ex.img || []).map(abs);
  if (ex.guide !== false) out.push(new URL('data/guide/' + ex.id + '.json', document.baseURI).href);
  return out;
}

/* Calienta 'forma-media' con las fotos y el JSON de guía de estos ejercicios (ids o ejercicios).
   Silencioso: ignora errores/404. onProgress(hecho, total). Devuelve la cantidad descargada. */
export async function prefetchExercises(ids, onProgress, opts = {}) {
  if (!('caches' in window)) return 0;
  let getEx;
  try { getEx = (await import('./data/exercises.js')).getExercise; } catch (e) { return 0; }
  const urls = [];
  for (const it of ids || []) {
    const ex = typeof it === 'string' ? getEx(it) : it;
    if (ex) urls.push(...mediaUrlsFor(ex));
  }
  const uniq = [...new Set(urls)];
  let cache;
  try { cache = await caches.open(MEDIA_CACHE); } catch (e) { return 0; }
  let done = 0; let got = 0; let i = 0;
  const worker = async () => {
    while (i < uniq.length) {
      if (opts.isCancelled && opts.isCancelled()) return;
      const u = uniq[i++];
      try {
        if (!(await cache.match(u))) {
          const res = await fetch(u);
          if (res && res.ok) { await cache.put(u, res.clone()); got++; }
        }
      } catch (e) { /* sin red o 404: se ignora */ }
      done++;
      if (onProgress) onProgress(done, uniq.length);
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  return got;
}