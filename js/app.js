import './dom-guard.js';
import { store } from './store.js';
import { h, icon, applyTheme, emptyState } from './ui.js';

const host = document.getElementById('view-host');
const tabbarIn = document.getElementById('tabbar-in');

const TABS = [
  { id: 'hoy', label: 'Hoy', icon: 'home' },
  { id: 'ejercicios', label: 'Ejercicios', icon: 'list' },
  { id: 'tecnica', label: 'Técnica', icon: 'camera' },
  { id: 'ajustes', label: 'Ajustes', icon: 'settings' },
];

const tabEls = TABS.map((t) => {
  const a = h('a', { class: 'tab', href: '#/' + t.id, 'aria-label': t.label }, icon(t.icon, 26), h('span', null, t.label));
  tabbarIn.appendChild(a);
  return a;
});

/* Resuelve el hash en {view, tab, params, depth, full}. */
function parse(hash) {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
  const [a, b, c] = parts;
  switch (a) {
    case 'ejercicios':
      return { view: 'library', tab: 'ejercicios', depth: parts.length > 1 ? 1 : 0, params: { mode: b || null, id: c || null } };
    case 'ejercicio':
      return { view: 'exercise', tab: 'ejercicios', depth: 2, params: { id: b } };
    case 'tecnica':
      return { view: 'technique', tab: 'tecnica', depth: b ? 1 : 0, params: { id: b || null } };
    case 'rutinas': // #/rutinas · #/rutinas/<zona> · #/rutinas/plan
      return { view: 'routines', tab: 'hoy', depth: b ? 2 : 1, params: { zone: b || null } };
    case 'ajustes':
      return { view: 'settings', tab: 'ajustes', depth: 0, params: {} };
    case 'entrenar': {
      let plan = null;
      try { plan = JSON.parse(sessionStorage.getItem('forma.plan') || 'null'); } catch (e) { /* noop */ }
      return { view: 'workout', tab: null, depth: 3, full: true, params: { plan } };
    }
    default:
      return { view: 'home', tab: 'hoy', depth: 0, params: {} };
  }
}

let token = 0;
let cleanup = null;
let current = { depth: 0, hash: '' };
const scrolls = new Map();

function runCleanup() {
  if (typeof cleanup === 'function') { try { cleanup(); } catch (e) { /* noop */ } }
  cleanup = null;
}

function errorCard(retry) {
  const box = h('div', { class: 'card', style: { marginTop: '40px' } },
    emptyState('alert', 'Algo salió mal'),
    h('div', { style: { display: 'flex', gap: '12px', marginTop: '8px' } },
      h('button', { class: 'btn btn-primary', type: 'button', on: { click: retry } }, 'Reintentar'),
      h('button', { class: 'btn btn-secondary', type: 'button', on: { click: () => { location.hash = '#/hoy'; } } }, 'Inicio')));
  return box;
}

async function route() {
  const my = ++token;
  const hash = location.hash;
  if (window.__formaPendingReload && !window.__formaReloading && !hash.startsWith('#/entrenar')) {
    window.__formaReloading = true;
    location.reload();
    return;
  }
  let r = parse(hash);
  const onboarded = store.get().profile.onboarded;
  const isOnboarding = !onboarded;
  if (isOnboarding) r = { view: 'onboarding', tab: null, depth: 0, full: true, params: {} };

  const prev = current;
  scrolls.set(prev.hash, window.scrollY);
  const dir = r.depth > prev.depth ? 'fwd' : r.depth < prev.depth ? 'back' : 'fade';
  current = { depth: r.depth, hash };

  runCleanup();
  document.body.classList.toggle('no-tabs', !!r.full);
  tabEls.forEach((el, i) => el.classList.toggle('on', TABS[i].id === r.tab));

  const view = h('div', { class: 'view enter-' + dir });
  host.replaceChildren(view);
  if (my === token) window.scrollTo(0, dir === 'back' && scrolls.has(hash) ? scrolls.get(hash) : 0);

  const load = async () => {
    try {
      const mod = await import('./views/' + r.view + '.js');
      if (my !== token) return;
      const out = await mod.render(view, r.params);
      if (my !== token) { if (typeof out === 'function') out(); return; }
      cleanup = out;
      if (dir === 'back' && scrolls.has(hash)) requestAnimationFrame(() => window.scrollTo(0, scrolls.get(hash)));
    } catch (err) {
      console.error('[forma] vista', r.view, err);
      if (my !== token) return;
      view.replaceChildren(errorCard(() => { view.replaceChildren(); load(); }));
    }
  };
  load();
}

window.addEventListener('hashchange', route);
window.addEventListener('forma:change', applyTheme);
if (window.matchMedia) {
  const mq = matchMedia('(prefers-color-scheme: light)');
  (mq.addEventListener ? mq.addEventListener.bind(mq, 'change') : mq.addListener && mq.addListener.bind(mq))(applyTheme);
}

applyTheme();
route();

// No SW on local dev hosts so edits show immediately.
const isDev = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
if ('serviceWorker' in navigator && !isDev) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
    const had = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!had || window.__formaReloading) return;
      // Nunca recargar en pleno entrenamiento: se aplaza hasta salir de #/entrenar
      if (location.hash.startsWith('#/entrenar')) { window.__formaPendingReload = true; return; }
      window.__formaReloading = true;
      location.reload();
    });
  });
}
