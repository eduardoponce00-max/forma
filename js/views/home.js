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

const CSS = `
.rh-rut { margin-top: 16px; background: var(--s1); border-radius: 20px; overflow: hidden; }
.rh-main { display: flex; align-items: center; gap: 14px; width: 100%; min-height: 84px; padding: 16px; text-align: left; transition: transform .2s var(--ease); }
.rh-main:active { transform: scale(.98); }
.rh-ic { flex: none; width: 48px; height: 48px; border-radius: 50%; background: var(--s2); display: flex; align-items: center; justify-content: center; }
.rh-go { flex: none; color: var(--t3); display: flex; }
.rh-sub { display: flex; align-items: center; gap: 10px; width: 100%; min-height: 52px; padding: 0 16px; border-top: .5px solid var(--sep); color: var(--t2); font: 600 15px/20px var(--font); text-align: left; }
.rh-sub .rh-go { margin-left: auto; }
.rh-link { display: flex; align-items: center; justify-content: center; gap: 6px; width: 100%; min-height: 48px; margin-top: 8px; color: var(--t2); font: 600 15px/20px var(--font); }
.rh-pill { display: inline-flex; align-items: center; gap: 4px; min-height: 44px; margin: -8px 0 8px -8px; padding: 0 12px 0 4px; color: var(--t2); font: 600 15px/20px var(--font); }
.rh-note { margin-top: 12px; color: var(--t2); }
.rh-prog { height: 6px; border-radius: 3px; background: var(--s2); overflow: hidden; margin-top: 14px; }
.rh-prog i { display: block; height: 100%; border-radius: 3px; background: var(--c-ok); }
`;
function injectCss() {
  if (document.getElementById('home-css')) return;
  const s = document.createElement('style');
  s.id = 'home-css';
  s.textContent = CSS;
  document.head.appendChild(s);
}

function loadPrefs() {
  try { return Object.assign({ focus: 'auto', minutes: 45, free: false }, JSON.parse(sessionStorage.getItem('forma.home') || '{}')); } catch (e) { return { focus: 'auto', minutes: 45, free: false }; }
}
function savePrefs(p) { try { sessionStorage.setItem('forma.home', JSON.stringify(p)); } catch (e) { /* noop */ } }

async function tryImport(path) {
  try { return await import(path); } catch (e) { console.warn('[home] no se pudo cargar', path, e); return null; }
}

export async function render(root) {
  injectCss();
  const state = store.get();
  const prefs = loadPrefs();
  const [bodyMod, routine, exMod] = await Promise.all([
    tryImport('../body.js'), tryImport('../engine/routine.js'), tryImport('../data/exercises.js'),
  ]);
  const bodyMap = bodyMod && bodyMod.bodyMap;
  const getExercise = exMod && exMod.getExercise;
  const sex = state.profile.sex;
  if (!FOCUS_IDS.includes(prefs.focus)) prefs.focus = 'auto';
  let plan = null;          // rutina automática (Auto / Otra)
  let generated = false;
  let seed = 0; // 0 = mejor variante; otro valor = variante distinta (botón Otra)

  // Plan por bloques: se regenera solo si cambió el gym; si no hay plan activo, Hoy muestra la rutina automática.
  let planInfo = null;
  try {
    if (routine && routine.refreshPlan && routine.refreshPlan(store.get())) store.save();
    planInfo = routine && routine.planToday ? routine.planToday(store.get()) : null;
  } catch (e) { console.warn('[home] plan', e); planInfo = null; }
  let mode = planInfo && !prefs.free ? 'plan' : 'auto';

  const greet = h('div', { class: 'greet' },
    h('div', { class: 'subhead t2' }, state.profile.name ? 'Hola, ' + state.profile.name : 'Hola'),
    h('h1', { class: 'largeTitle' }, 'Hoy'));

  const planHost = h('div');
  const startBtn = h('button', { class: 'btn btn-primary', type: 'button', on: { click: onStart } }, icon('play', 20), 'Empezar');
  const bar = bottomBar(startBtn);

  // Una sesión que no es del plan no debe avanzar el plan.
  function clearStarted() {
    const p = store.get().plan;
    if (p && p.started) store.update((s) => { s.plan.started = null; });
  }

  function onStart() { if (mode === 'plan') startPlanDay(); else start(); }

  function start() {
    if (!plan || !plan.items || !plan.items.length) return;
    haptic('light');
    clearStarted();
    savePlan(plan);
    navigate('#/entrenar');
  }

  function startPlanDay() {
    const info = routine && routine.planToday ? routine.planToday(store.get()) : null;
    if (!info) { toast('Sin ejercicios disponibles', 'bad'); return; }
    haptic('light');
    store.update((s) => {
      s.plan.started = { block: s.plan.block, week: s.plan.week, day: s.plan.day, ids: info.items.map((i) => i.exerciseId), at: Date.now() };
    });
    savePlan({ title: info.title, focus: info.focus, estMinutes: info.estMinutes, items: info.items });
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

  function thumbsFor(p) {
    return p.items.map((it) => {
      const ex = getExercise && getExercise(it.exerciseId);
      if (!ex) return null;
      return h('button', { class: 'thumb', type: 'button', 'aria-label': ex.name, on: { click: () => navigate('#/ejercicio/' + ex.id) } },
        h('img', { src: ex.img[0], alt: '', loading: 'lazy', draggable: 'false' }));
    });
  }

  function metaFor(p) {
    return h('div', { class: 'plan-meta subhead' },
      h('span', null, icon('timer', 18), (p.estMinutes || prefs.minutes) + ' min'),
      h('span', null, icon('list', 18), p.items.length + ' ejercicios'));
  }

  /* ---------- Hoy toca (plan) ---------- */
  function planDayCard() {
    const p = planInfo;
    const maps = mapsFor({ cls: 'bm bm-sm', size: 'sm', highlight: muscleSets(p) });
    const fresh = p.week === 1 && p.day === 1 && p.block > 1;
    return h('div', { class: 'card plan-card fade-in' },
      h('div', { class: 'plan-top' },
        h('div', { class: 'grow' },
          h('div', { class: 'caption t2' }, 'Hoy toca'),
          h('h2', { class: 'title2', style: 'margin-top:2px' }, p.title),
          h('div', { class: 'subhead t2' }, `${p.label} · ${p.weekLabel}`),
          metaFor(p)),
        maps ? h('div', { style: 'display:flex;gap:4px' }, maps) : null),
      h('div', { class: 'thumbs' }, thumbsFor(p)),
      h('div', { class: 'rh-prog' }, h('i', { style: 'width:' + Math.round(p.progress * 100) + '%' })),
      h('div', { class: 'footnote rh-note' }, `Bloque ${p.block} · ${p.scheme} ${p.reps} reps${fresh ? ' · Ejercicios nuevos' : ''}`),
      h('div', { class: 'footnote t2', style: 'margin-top:2px' }, p.note),
      h('div', { class: 'plan-acts' },
        h('button', { class: 'btn btn-secondary', type: 'button', on: { click: () => navigate('#/rutinas/plan') } }, icon('list', 20), 'Ver plan')));
  }

  /* ---------- Rutina automática ---------- */
  function planCard() {
    if (!plan || !plan.items || !plan.items.length) return empty();
    const maps = mapsFor({ cls: 'bm bm-sm', size: 'sm', highlight: muscleSets(plan) });
    return h('div', { class: 'card plan-card fade-in' },
      h('div', { class: 'plan-top' },
        h('div', { class: 'grow' },
          h('div', { class: 'caption t2' }, 'Rutina de hoy'),
          h('h2', { class: 'title2', style: 'margin-top:2px' }, plan.title || 'Rutina'),
          metaFor(plan)),
        maps ? h('div', { style: 'display:flex;gap:4px' }, maps) : null),
      h('div', { class: 'thumbs' }, thumbsFor(plan)),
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

  function save() {
    if (!plan || !plan.items || !plan.items.length) return;
    const res = store.saveRoutine(plan);
    if (res.dup) { toast('Ya la tienes guardada'); return; }
    haptic('success');
    toast(res.name + ' guardada', 'ok');
    drawSaved();
  }

  /* ---------- Rutinas (menú) ---------- */
  function rutinasCard() {
    return h('div', { class: 'rh-rut' },
      h('button', { class: 'rh-main', type: 'button', on: { click: () => { haptic('light'); navigate('#/rutinas'); } } },
        h('div', { class: 'rh-ic' }, icon('list', 24)),
        h('div', { class: 'grow' },
          h('div', { class: 'headline' }, 'Rutinas'),
          h('div', { class: 'subhead t2' }, 'Elige por zona del cuerpo')),
        h('span', { class: 'rh-go' }, icon('chevron-right', 22))),
      planInfo ? null : h('button', { class: 'rh-sub', type: 'button', on: { click: () => navigate('#/rutinas/plan') } },
        icon('refresh', 20), 'Crear mi plan semanal', h('span', { class: 'rh-go' }, icon('chevron-right', 20))));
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
    clearStarted();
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
    generated = true;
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
    if (mode === 'auto') startBtn.disabled = !(plan && plan.items && plan.items.length);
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
  const ctrl = h('div', { class: 'ctrl' }, focusRow, seg);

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

  /* ---------- composición: plan arriba si hay; si no, la rutina automática ---------- */
  const view = h('div');
  function layout() {
    const kids = [greet];
    if (mode === 'plan') {
      startBtn.disabled = false;
      kids.push(planDayCard(), rutinasCard(),
        h('button', { class: 'rh-link', type: 'button', on: { click: () => { haptic('light'); prefs.free = true; savePrefs(prefs); mode = 'auto'; layout(); } } }, 'Entrenar otra cosa hoy'),
        savedHost, recCard);
    } else {
      if (planInfo) {
        kids.push(h('button', { class: 'rh-pill', type: 'button', on: { click: () => { haptic('light'); prefs.free = false; savePrefs(prefs); mode = 'plan'; layout(); } } },
          icon('chevron-left', 22), 'Volver a tu plan'));
      }
      kids.push(planHost, ctrl, rutinasCard(), savedHost, recCard);
      if (!generated) generatePlan();
      else startBtn.disabled = !(plan && plan.items && plan.items.length);
    }
    view.replaceChildren(...kids.filter(Boolean));
  }

  root.classList.add('has-bar');
  root.replaceChildren(view, bar);
  drawSaved();
  layout();
}
