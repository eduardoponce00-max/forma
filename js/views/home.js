import { h, icon, segmented, bottomBar, navigate, haptic, emptyState, savePlan } from '../ui.js';
import { store } from '../store.js';

const FOCUS = [
  ['auto', 'Auto'], ['full', 'Cuerpo completo'], ['upper', 'Superior'], ['lower', 'Inferior'],
  ['push', 'Empuje'], ['pull', 'Jalón'], ['legs', 'Pierna'],
];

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
  let plan = null;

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
      h('div', { class: 'thumbs' }, thumbs));
  }

  function generatePlan() {
    plan = null;
    try {
      if (!routine || !routine.generate) throw new Error('sin motor');
      const s = store.get();
      plan = routine.generate({ focus: prefs.focus, minutes: prefs.minutes, profile: s.profile, gym: s.gym, state: s });
    } catch (e) {
      console.warn('[home] generate falló', e);
      plan = null;
    }
    planHost.replaceChildren(planCard());
    startBtn.disabled = !(plan && plan.items && plan.items.length);
  }

  const focusRow = h('div', { class: 'hscroll' });
  function drawFocus() {
    focusRow.replaceChildren(...FOCUS.map(([id, label]) => h('button', {
      class: 'pick' + (prefs.focus === id ? ' on' : ''), type: 'button',
      on: { click: () => { haptic('light'); prefs.focus = id; savePrefs(prefs); drawFocus(); generatePlan(); } },
    }, label)));
  }
  drawFocus();

  const seg = segmented([{ value: 30, label: '30 min' }, { value: 45, label: '45 min' }, { value: 60, label: '60 min' }], prefs.minutes,
    (v) => { prefs.minutes = v; savePrefs(prefs); generatePlan(); });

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

  const view = h('div', null, greet, planHost, h('div', { class: 'ctrl' }, focusRow, seg), recCard);
  root.classList.add('has-bar');
  root.replaceChildren(view, bar);
  generatePlan();
}
