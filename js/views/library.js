import { h, icon, chip, segmented, toggle, bottomBar, navigate, toast, emptyState, equipIcon, savePlan, machineCard, MUSCLE_NAMES } from '../ui.js';
import { store } from '../store.js';
import { EQUIP, MACHINES, isAvailable } from '../data/equipment.js';
import { EXERCISES } from '../data/exercises.js';

/* ---------- preferencias de sesión ---------- */
const PREF_KEY = 'forma.lib';
const loadPrefs = () => {
  const d = { tab: 'maquina', cat: 'fuerza', mine: true };
  try { return Object.assign(d, JSON.parse(sessionStorage.getItem(PREF_KEY) || '{}')); } catch (e) { return d; }
};
const savePrefs = (p) => { try { sessionStorage.setItem(PREF_KEY, JSON.stringify(p)); } catch (e) { /* noop */ } };

const CATS = [
  ['fuerza', 'Fuerza'], ['estiramiento', 'Estiramiento'], ['cardio', 'Cardio'], ['pliometria', 'Pliometría'], ['olimpico', 'Olímpico'],
];
const catOf = (e) => e.cat || 'fuerza';

// Búsqueda sin acentos ni mayúsculas.
const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/* ---------- piezas ---------- */
function exRow(ex, st) {
  const chips = [...ex.primary.map((m) => chip(MUSCLE_NAMES[m] || m, { color: 'primary' })),
    ...ex.secondary.map((m) => chip(MUSCLE_NAMES[m] || m, { color: 'secondary' }))].slice(0, 3);
  return h('button', {
    class: 'xrow' + (isAvailable(ex, st) ? '' : ' dim'), type: 'button',
    on: { click: () => navigate('#/ejercicio/' + ex.id) },
  },
  h('img', { class: 'xt', src: ex.img[1] || ex.img[0], alt: '', loading: 'lazy', decoding: 'async', draggable: 'false' }),
  h('div', { class: 'xm' }, h('div', { class: 'xn' }, ex.name), h('div', { class: 'chips' }, chips)),
  h('div', { class: 'xe' }, icon(equipIcon(ex.equip), 20), icon('chevron-right', 20)));
}

const PAGE = 30;
/* Lista incremental: 30 filas y más al acercarse al final (IntersectionObserver). */
function exList(list, st, cleanups) {
  if (!list.length) return emptyState('search', 'Sin resultados');
  const wrap = h('div', { class: 'xlist fade-in' });
  const sentinel = h('div', { class: 'more-sentinel' });
  let n = 0;
  let io = null;
  const more = () => {
    const end = Math.min(list.length, n + PAGE);
    const frag = document.createDocumentFragment();
    for (; n < end; n++) frag.appendChild(exRow(list[n], st));
    wrap.insertBefore(frag, sentinel);
    if (n >= list.length) { if (io) io.disconnect(); sentinel.remove(); }
  };
  wrap.appendChild(sentinel);
  more();
  if (n < list.length) {
    if ('IntersectionObserver' in window) {
      io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) more(); }, { rootMargin: '600px 0px' });
      io.observe(sentinel);
      cleanups.push(() => io.disconnect());
    } else { while (n < list.length) more(); }
  }
  return wrap;
}

function searchField(onInput, value = '') {
  return h('div', { class: 'search' }, icon('search', 20),
    h('input', { class: 'field', type: 'search', placeholder: 'Buscar', value, autocomplete: 'off', enterkeyhint: 'search', on: { input: (e) => onInput(e.target.value) } }));
}

/* Fila de chips horizontal. items: [{id, label}]; selected null = "Todo" (si allLabel). */
function chipRow(items, selected, onSelect, { allLabel = null, cls = '' } = {}) {
  const all = allLabel ? [{ id: null, label: allLabel }, ...items] : items;
  return h('div', { class: 'hscroll fchips ' + cls }, all.map((it) => h('button', {
    class: 'pick sm' + (selected === it.id ? ' on' : ''), type: 'button',
    on: { click: () => onSelect(it.id === selected && allLabel ? null : it.id) },
  }, it.label)));
}

const catChips = (prefs, onChange) => chipRow(CATS.map(([id, label]) => ({ id, label })), prefs.cat, (v) => { if (v) { prefs.cat = v; savePrefs(prefs); onChange(); } });

const countBy = (list, keyFn) => {
  const m = new Map();
  list.forEach((e) => { const ks = keyFn(e); (Array.isArray(ks) ? ks : [ks]).forEach((k) => { if (k) m.set(k, (m.get(k) || 0) + 1); }); });
  return m;
};

export async function render(root, params = {}) {
  const st = store.get();
  const cleanups = [];
  const mode = params.mode;
  const id = params.id;
  if (mode === 'equipo' && id) renderEquipList(root, id, st, cleanups);
  else if (mode === 'musculo' && id) renderMuscleList(root, id, st, cleanups);
  else await renderRoot(root, st, cleanups);
  return () => { cleanups.forEach((fn) => { try { fn(); } catch (e) { /* noop */ } }); };
}

/* ---------- Raíz: Máquina | Músculo | Equipo ---------- */
async function renderRoot(root, st, cleanups) {
  const prefs = loadPrefs();
  let query = '';
  const content = h('div');
  const head = h('div', { class: 'head' }, h('h1', { class: 'largeTitle' }, 'Ejercicios'));
  const seg = segmented([{ value: 'maquina', label: 'Máquina' }, { value: 'musculo', label: 'Músculo' }, { value: 'equipo', label: 'Equipo' }],
    prefs.tab, (v) => { prefs.tab = v; savePrefs(prefs); draw(); });
  const search = searchField((v) => { query = v.trim(); draw(); });
  const searchWrap = h('div', { style: 'margin-bottom:12px' }, search);
  const segWrap = h('div', { style: 'margin-bottom:12px' }, seg);
  const catHost = h('div');
  root.replaceChildren(head, searchWrap, catHost, segWrap, content);

  let bodyMapFn = null;
  try { bodyMapFn = (await import('../body.js')).bodyMap; } catch (e) { /* sin mapa */ }
  let side = 'front';
  let map = null;
  const inCat = () => EXERCISES.filter((e) => catOf(e) === prefs.cat);

  function machineTab() {
    const counts = countBy(inCat(), (e) => e.machine);
    const mine = MACHINES.filter((m) => st.gym.machines.includes(m.id) && counts.get(m.id));
    if (!mine.length) return emptyState('machine', 'Sin máquinas aquí', 'Revisa Mi gimnasio en Ajustes');
    return h('div', { class: 'fade-in mgrid' }, mine.map((m) => {
      const card = machineCard(m, { count: counts.get(m.id), onClick: () => navigate('#/ejercicios/equipo/' + m.id) });
      store.getPhotoURL(m.id).then((u) => { if (u) card.setPhoto(u); });
      return card;
    }));
  }

  function equipTab() {
    const counts = countBy(inCat(), (e) => e.equip);
    const tiles = EQUIP.filter((e) => counts.get(e.id)).map((e) => h('button', { class: 'tile', type: 'button', on: { click: () => navigate('#/ejercicios/equipo/' + e.id) } },
      icon(e.icon, 32),
      h('div', null, h('div', { class: 'tn' }, e.name), h('div', { class: 'tc' }, counts.get(e.id) + ' ejercicios'))));
    return h('div', { class: 'fade-in' }, tiles.length ? h('div', { class: 'tiles' }, tiles) : emptyState('search', 'Sin resultados'));
  }

  function muscleTab() {
    if (!bodyMapFn) return emptyState('body', 'Mapa no disponible');
    map = bodyMapFn({ sex: st.profile.sex, side, size: 'lg', onTap: (slug) => navigate('#/ejercicios/musculo/' + slug) });
    const sideSeg = segmented([{ value: 'front', label: 'Frente' }, { value: 'back', label: 'Espalda' }], side, (v) => { side = v; map.setSide(v); });
    return h('div', { class: 'fade-in' }, h('div', { style: 'max-width:240px;margin:0 auto 16px' }, sideSeg),
      h('div', { class: 'bm bm-lg' }, map.el),
      h('div', { class: 'footnote t2', style: 'text-align:center;margin-top:12px' }, 'Toca un músculo'));
  }

  function draw() {
    cleanups.splice(0).forEach((fn) => fn());
    if (query) {
      const q = norm(query);
      segWrap.style.display = 'none';
      catHost.replaceChildren();
      content.replaceChildren(exList(EXERCISES.filter((e) => norm(e.name).includes(q)), st, cleanups));
      return;
    }
    segWrap.style.display = '';
    catHost.replaceChildren(catChips(prefs, draw));
    content.replaceChildren(prefs.tab === 'maquina' ? machineTab() : prefs.tab === 'equipo' ? equipTab() : muscleTab());
  }
  draw();
}

/* ---------- Listas filtradas ---------- */
function backHead(title) {
  const back = h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Atrás', on: { click: () => navigate('#/ejercicios') } }, icon('chevron-left', 26));
  return h('div', { class: 'lib-head' }, back, h('h1', { class: 'title1' }, title));
}

function makeRoutineBtn(label, focus) {
  return bottomBar(h('button', {
    class: 'btn btn-primary', type: 'button',
    on: {
      click: async () => {
        try {
          const { generate } = await import('../engine/routine.js');
          const s = store.get();
          let minutes = 45;
          try { minutes = JSON.parse(sessionStorage.getItem('forma.home') || '{}').minutes || 45; } catch (e) { /* noop */ }
          const plan = generate({ focus, minutes, profile: s.profile, gym: s.gym, state: s });
          if (!plan || !plan.items || !plan.items.length) throw new Error('vacío');
          savePlan(plan);
          navigate('#/entrenar');
        } catch (e) {
          console.warn('[library] rutina', e);
          toast('No se pudo crear la rutina', 'bad');
        }
      },
    },
  }, icon('play', 20), label));
}

// Máquina o equipo: chips de músculo (solo los que tienen resultados).
function renderEquipList(root, id, st, cleanups) {
  const eq = EQUIP.find((e) => e.id === id);
  const mc = MACHINES.find((m) => m.id === id);
  if (!eq && !mc) { navigate('#/ejercicios'); return; }
  const prefs = loadPrefs();
  const base = EXERCISES.filter((e) => (eq ? e.equip === id : e.machine === id));
  // Si la categoría elegida no tiene nada aquí, usa la primera que sí tenga.
  if (!base.some((e) => catOf(e) === prefs.cat)) {
    const first = CATS.find(([c]) => base.some((e) => catOf(e) === c));
    if (first) prefs.cat = first[0];
  }
  let query = ''; let muscle = null;
  const chipsHost = h('div'); const listHost = h('div');
  const bottom = makeRoutineBtn(eq ? 'Rutina con este equipo' : 'Rutina con esta máquina', eq ? { equip: id } : { machine: id });

  function draw() {
    cleanups.splice(0).forEach((fn) => fn());
    const q = norm(query);
    const inCat = base.filter((e) => catOf(e) === prefs.cat && (!q || norm(e.name).includes(q)));
    const counts = countBy(inCat, (e) => e.primary);
    if (muscle && !counts.get(muscle)) muscle = null;
    const catsPresent = CATS.filter(([c]) => base.some((e) => catOf(e) === c));
    chipsHost.replaceChildren(
      catsPresent.length > 1 ? catChips(Object.assign(prefs, {}), () => { muscle = null; draw(); }) : null,
      chipRow([...counts.entries()].sort((a, b) => b[1] - a[1]).map(([m]) => ({ id: m, label: MUSCLE_NAMES[m] || m })), muscle,
        (v) => { muscle = v; draw(); }, { allLabel: 'Todos' }));
    const list = inCat.filter((e) => !muscle || e.primary.includes(muscle));
    listHost.replaceChildren(exList(list, st, cleanups));
  }
  root.classList.toggle('has-bar', true);
  root.replaceChildren(backHead(eq ? eq.name : mc.name),
    h('div', { style: 'margin-bottom:12px' }, searchField((v) => { query = v.trim(); draw(); })),
    chipsHost, listHost, bottom);
  draw();
}

// Músculo: chips de equipo/máquina (solo con resultados) + "Solo lo de mi gym".
function renderMuscleList(root, slug, st, cleanups) {
  const prefs = loadPrefs();
  const base = EXERCISES.filter((e) => e.primary.includes(slug) || e.secondary.includes(slug))
    .sort((a, b) => Number(b.primary.includes(slug)) - Number(a.primary.includes(slug)));
  let query = ''; let eqF = null; // eqF: {t:'e'|'m', id}
  const key = (f) => (f ? f.t + ':' + f.id : null);
  const chipsHost = h('div'); const listHost = h('div'); const mineHost = h('div');

  const mineToggle = toggle(prefs.mine, (v) => { prefs.mine = v; savePrefs(prefs); draw(); });
  mineHost.appendChild(h('div', { class: 'fbar' }, h('span', { class: 'lbl' }, 'Solo lo de mi gym'), mineToggle));

  function draw() {
    cleanups.splice(0).forEach((fn) => fn());
    const q = norm(query);
    const pool = base.filter((e) => catOf(e) === prefs.cat && (!q || norm(e.name).includes(q)) && (!prefs.mine || isAvailable(e, st)));
    const eCounts = countBy(pool, (e) => e.equip);
    const mCounts = countBy(pool, (e) => e.machine);
    const items = [
      ...EQUIP.filter((e) => eCounts.get(e.id)).map((e) => ({ id: 'e:' + e.id, label: e.name })),
      ...MACHINES.filter((m) => mCounts.get(m.id)).map((m) => ({ id: 'm:' + m.id, label: m.name })),
    ];
    if (eqF && !items.some((i) => i.id === key(eqF))) eqF = null;
    chipsHost.replaceChildren(
      catChips(prefs, () => { eqF = null; draw(); }),
      items.length > 1 ? chipRow(items, key(eqF), (v) => { eqF = v ? { t: v[0], id: v.slice(2) } : null; draw(); }, { allLabel: 'Todo' }) : null);
    const list = pool.filter((e) => !eqF || (eqF.t === 'e' ? e.equip === eqF.id : e.machine === eqF.id));
    listHost.replaceChildren(exList(list, st, cleanups));
  }
  root.classList.remove('has-bar');
  root.replaceChildren(backHead(MUSCLE_NAMES[slug] || slug),
    h('div', { style: 'margin-bottom:12px' }, searchField((v) => { query = v.trim(); draw(); })),
    chipsHost, mineHost, listHost);
  draw();
}
