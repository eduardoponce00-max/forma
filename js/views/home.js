import { h, icon, segmented, bottomBar, navigate, haptic, emptyState, savePlan, sheet, toast, prefetchExercises } from '../ui.js';
import { store } from '../store.js';

const LABELS = {
  auto: 'Auto', full: 'Cuerpo completo', upper: 'Superior', lower: 'Inferior', push: 'Empuje', pull: 'Jalón',
  chest: 'Pecho', back: 'Espalda', shoulder: 'Hombro', arms: 'Brazos', legs: 'Pierna', glute: 'Glúteo', hamstring: 'Femoral', abs: 'Abdomen',
};
// Orden de las opciones según el sexo del perfil.
const ORDER_F = ['auto', 'glute', 'lower', 'legs', 'upper', 'full', 'hamstring', 'push', 'pull', 'chest', 'back', 'shoulder', 'arms', 'abs'];
const ORDER_M = ['auto', 'full', 'upper', 'lower', 'chest', 'back', 'shoulder', 'arms', 'legs', 'push', 'pull', 'glute', 'hamstring', 'abs'];
const focusList = (sex) => (sex === 'f' ? ORDER_F : ORDER_M).map((id) => [id, LABELS[id]]);
const FOCUS_IDS = Object.keys(LABELS);

function loadPrefs() {
  try { return Object.assign({ focus: 'auto', minutes: 45 }, JSON.parse(sessionStorage.getItem('forma.home') || '{}')); } catch (e) { return { focus: 'auto', minutes: 45 }; }
}
function savePrefs(p) { try { sessionStorage.setItem('forma.home', JSON.stringify(p)); } catch (e) { /* noop */ } }

async function tryImport(path) {
  try { return await import(path); } catch (e) { console.warn('[home] no se pudo cargar', path, e); return null; }
}

export async function render(root) {
  const state = store.get();
  const prefs = loadPrefs();
  const [bodyMod, routine, exMod] = await Promise.all([
    tryImport('../body.js'), tryImport('../engine/routine.js'), tryImport('../data/exercises.js'),
  ]);
  const bodyMap = bodyMod && bodyMod.bodyMap;
  const getExercise = exMod && exMod.getExercise;
  const sex = state.profile.sex;
  if (!FOCUS_IDS.includes(prefs.focus)) prefs.focus = 'auto';
  let plan = null;
  let seed = 0; // 0 = mejor variante; otro valor = variante distinta (botón Otra)

  const greet = h('div', { class: 'greet' },
    h('div', { class: 'subhead t2' }, state.profile.name ? 'Hola, ' + state.profile.name : 'Hola'),
    h('h1', { class: 'largeTitle' }, 'Hoy'));

  const planHost = h('div');
  const startBtn = h('button', { class: 'btn btn-primary', type: 'button', on: { click: start } }, icon('play', 20), 'Empezar');
  const bar = bottomBar(startBtn);

  function start() {
    if (!plan || !plan.items || !plan.items.length) return;
    haptic('light');
    savePlan(plan);
    navigate('#/entrenar');
  }

  function muscleSets(p) {
    const prim = new Set();
    const sec = new Set();
    p.items.forEach((it) => {
      const ex = getExercise && getExercise(it.exerciseId);
      if (!ex) return;
      ex.primary.forEach((m) => prim.add(m));
      ex.secondary.forEach((m) => sec.add(m));
    });
    prim.forEach((m) => sec.delete(m));
    return { primary: [...prim], secondary: [...sec] };
  }

  function mapsFor(opts) {
    if (!bodyMap) return null;
    try {
      return ['front', 'back'].map((side) => h('div', { class: opts.cls }, bodyMap({ sex, side, size: opts.size, highlight: opts.highlight, recovery: opts.recovery }).el));
    } catch (e) { return null; }
  }

  function empty() {
    return h('div', { class: 'card fade-in' },
      emptyState('dumbbell', 'Sin rutina por ahora', 'Revisa tu gimnasio en Ajustes'),
      h('button', { class: 'btn btn-secondary', type: 'button', style: 'width:100%', on: { click: () => navigate('#/ajustes') } }, 'Mi gimnasio'));
  }

  function planCard() {
    if (!plan || !plan.items || !plan.items.length) return empty();
    const maps = mapsFor({ cls: 'bm bm-sm', size: 'sm', highlight: muscleSets(plan) });
    const thumbs = plan.items.map((it) => {
      const ex = getExercise && getExercise(it.exerciseId);
      if (!ex) return null;
      return h('button', { class: 'thumb', type: 'button', 'aria-label': ex.name, on: { click: () => navigate('#/ejercicio/' + ex.id) } },
        h('img', { src: ex.img[0], alt: '', loading: 'lazy', draggable: 'false' }));
    });
    return h('div', { class: 'card plan-card fade-in' },
      h('div', { class: 'plan-top' },
        h('div', { class: 'grow' },
          h('div', { class: 'caption t2' }, 'Rutina de hoy'),
          h('h2', { class: 'title2', style: 'margin-top:2px' }, plan.title || 'Rutina'),
          h('div', { class: 'plan-meta subhead' },
            h('span', null, icon('timer', 18), (plan.estMinutes || prefs.minutes) + ' min'),
            h('span', null, icon('list', 18), plan.items.length + ' ejercicios'))),
        maps ? h('div', { style: 'display:flex;gap:4px' }, maps) : null),
      h('div', { class: 'thumbs' }, thumbs),
      h('div', { class: 'plan-acts' },
        h('button', { class: 'btn btn-secondary', type: 'button', on: { click: otra } }, icon('shuffle', 20), 'Otra'),
        h('button', { class: 'btn btn-secondary', type: 'button', on: { click: save } }, icon('heart', 20), 'Guardar')));
  }

  function otra() {
    if (!plan) return;
    haptic('light');
    const avoid = plan.items.map((i) => i.exerciseId);
    seed = 1 + Math.floor(Math.random() * 1e9);
    generatePlan({ avoid });
  }

  const planKey = (p) => p.items.map((i) => i.exerciseId).join(',');
  function save() {
    if (!plan || !plan.items || !plan.items.length) return;
    const saved = store.get().savedRoutines || [];
    if (saved.some((r) => planKey(r.plan) === planKey(plan))) { toast('Ya la tienes guardada'); return; }
    const base = plan.title || 'Rutina';
    let n = saved.filter((r) => (r.base || r.name) === base || String(r.name).startsWith(base + ' ')).length;
    const names = new Set(saved.map((r) => r.name));
    let name = base + ' ' + String.fromCharCode(65 + (n % 26));
    while (names.has(name)) { n++; name = base + ' ' + String.fromCharCode(65 + (n % 26)) + (n >= 26 ? Math.floor(n / 26) : ''); }
    store.update((s) => {
      s.savedRoutines = s.savedRoutines || [];
      s.savedRoutines.push({
        id: 'r' + Date.now().toString(36), name, base, created: new Date().toISOString(),
        plan: { title: plan.title, focus: plan.focus, estMinutes: plan.estMinutes, items: plan.items.map((i) => ({ exerciseId: i.exerciseId, sets: i.sets, reps: i.reps, rest: i.rest })) },
      });
    });
    haptic('success');
    toast(name + ' guardada', 'ok');
    drawSaved();
  }

  /* ---------- Mis rutinas ---------- */
  const savedHost = h('div');
  function startSaved(r) {
    const s = store.get();
    const items = (r.plan.items || []).filter((i) => getExercise && getExercise(i.exerciseId)).map((i) => {
      const ex = getExercise(i.exerciseId);
      const weight = routine && routine.suggestWeight ? routine.suggestWeight(ex.id, s, s.profile) : 0;
      return Object.assign({}, i, { weight, warmup: routine && routine.warmup ? routine.warmup(weight, ex) : [] });
    });
    if (!items.length) { toast('Rutina vacía', 'bad'); return; }
    haptic('light');
    savePlan({ title: r.name, focus: r.plan.focus, estMinutes: r.plan.estMinutes, items });
    navigate('#/entrenar');
  }
  function openSaved(r) {
    sheet({
      title: r.name,
      actions: [
        { label: 'Empezar', style: 'primary', onClick: () => { startSaved(r); } },
        {
          label: 'Eliminar', style: 'danger', onClick: () => {
            store.update((s) => { s.savedRoutines = (s.savedRoutines || []).filter((x) => x.id !== r.id); });
            drawSaved();
          },
        },
      ],
    });
  }
  function drawSaved() {
    const list = store.get().savedRoutines || [];
    if (!list.length) { savedHost.replaceChildren(); return; }
    savedHost.replaceChildren(
      h('div', { class: 'title2 saved-t' }, 'Mis rutinas'),
      h('div', { class: 'saved' }, list.map((r) => {
        let timer = 0; let long = false;
        const el = h('div', { class: 'scard', role: 'button', tabindex: '0' },
          h('div', { class: 'sn' }, r.name),
          h('div', { class: 'sm' }, (r.plan.estMinutes || 0) + ' min · ' + r.plan.items.length + ' ejerc.'),
          h('button', { class: 'more', type: 'button', 'aria-label': 'Opciones', on: { click: (e) => { e.stopPropagation(); openSaved(r); } } }, icon('more', 22)));
        const clear = () => { clearTimeout(timer); timer = 0; };
        el.addEventListener('pointerdown', () => { long = false; clear(); timer = setTimeout(() => { long = true; haptic('warning'); openSaved(r); }, 550); });
        ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => el.addEventListener(ev, clear));
        el.addEventListener('contextmenu', (e) => e.preventDefault());
        el.addEventListener('click', () => { if (long) { long = false; return; } startSaved(r); });
        return el;
      })));
  }

  function generatePlan({ avoid = [] } = {}) {
    plan = null;
    try {
      if (!routine || !routine.generate) throw new Error('sin motor');
      const s = store.get();
      plan = routine.generate({ focus: prefs.focus, minutes: prefs.minutes, profile: s.profile, gym: s.gym, state: s, seed, avoid });
      // Calienta la caché sin conexión con las fotos/guías de la rutina
      if (plan && plan.items) prefetchExercises(plan.items.map((i) => i.exerciseId));
    } catch (e) {
      console.warn('[home] generate falló', e);
      plan = null;
    }
    planHost.replaceChildren(planCard());
    startBtn.disabled = !(plan && plan.items && plan.items.length);
  }

  const focusRow = h('div', { class: 'hscroll' });
  function drawFocus() {
    focusRow.replaceChildren(...focusList(sex).map(([id, label]) => h('button', {
      class: 'pick' + (prefs.focus === id ? ' on' : ''), type: 'button',
      on: { click: () => { haptic('light'); prefs.focus = id; savePrefs(prefs); seed = 0; drawFocus(); generatePlan(); } },
    }, label)));
  }
  drawFocus();

  const seg = segmented([{ value: 30, label: '30 min' }, { value: 45, label: '45 min' }, { value: 60, label: '60 min' }], prefs.minutes,
    (v) => { prefs.minutes = v; savePrefs(prefs); seed = 0; generatePlan(); });

  // Recuperación
  let recCard = null;
  if (bodyMap && routine && routine.recovery) {
    try {
      const rec = routine.recovery(store.get());
      const maps = mapsFor({ cls: 'bm bm-md', size: 'md', highlight: { primary: [], secondary: [] }, recovery: rec });
      if (maps) {
        recCard = h('div', { class: 'card rec-card' },
          h('div', { class: 'headline' }, 'Recuperación'),
          h('div', { class: 'rec-maps' }, maps),
          h('div', { class: 'legend footnote' },
            h('span', null, h('i', { style: 'background:var(--c-ok)' }), 'Listo'),
            h('span', null, h('i', { style: 'background:var(--s2)' }), 'Cansado')));
      }
    } catch (e) { console.warn('[home] recuperación', e); }
  }

  const view = h('div', null, greet, planHost, h('div', { class: 'ctrl' }, focusRow, seg), savedHost, recCard);
  root.classList.add('has-bar');
  root.replaceChildren(view, bar);
  drawSaved();
  generatePlan();
}
