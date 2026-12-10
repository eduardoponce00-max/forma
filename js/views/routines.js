// Rutinas: #/rutinas (zonas) · #/rutinas/<zona> (opciones) · #/rutinas/plan (Mi plan por bloques).
import { h, icon, navigate, haptic, sheet, toast, bottomBar, savePlan, segmented, emptyState, MUSCLE_NAMES } from '../ui.js';
import { store } from '../store.js';
import * as R from '../engine/routine.js';
import { getExercise } from '../data/exercises.js';

const CSS = `
.rt-top { display: flex; align-items: center; gap: 4px; margin: 0 0 8px -12px; }
.rt-sub { margin: -4px 0 20px; }
.rt-cta { display: flex; align-items: center; gap: 14px; width: 100%; min-height: 84px; padding: 16px; border-radius: 20px; background: var(--s1); text-align: left; transition: transform .2s var(--ease); }
.rt-cta:active { transform: scale(.97); }
.rt-ic { flex: none; width: 48px; height: 48px; border-radius: 50%; background: var(--s2); display: flex; align-items: center; justify-content: center; }
.rt-cta .go, .rt-var .go { color: var(--t3); flex: none; }
.rt-sec { margin: 24px 0 12px; }
.rt-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.rt-zone { position: relative; min-height: 132px; padding: 14px; border-radius: 20px; background: var(--s1); overflow: hidden; display: flex; flex-direction: column; justify-content: flex-end; text-align: left; transition: transform .2s var(--ease); }
.rt-zone:active { transform: scale(.97); }
.rt-zone .zn { font: 600 17px/22px var(--font); padding-right: 8px; }
.rt-zone .bm { position: absolute; top: 10px; right: 10px; width: 54px; }
.rt-list { display: flex; flex-direction: column; gap: 12px; }
.rt-var { display: block; width: 100%; padding: 16px; border-radius: 20px; background: var(--s1); text-align: left; transition: transform .2s var(--ease); }
.rt-var:active { transform: scale(.98); }
.rt-var .vt { display: flex; align-items: center; gap: 8px; }
.rt-var .vn { font: 600 17px/22px var(--font); flex: 1; min-width: 0; }
.rt-meta { display: flex; flex-wrap: wrap; gap: 4px 14px; margin-top: 6px; color: var(--t2); font: 400 15px/20px var(--font); }
.rt-meta span { display: inline-flex; align-items: center; gap: 6px; white-space: nowrap; }
.rt-meta span:first-child .ic { color: var(--c-rest); }
.rt-th { display: flex; gap: 8px; margin-top: 12px; overflow: hidden; }
.rt-th img, .rt-th b { flex: none; width: 62px; height: 46px; border-radius: 10px; object-fit: cover; background: var(--s2); display: block; }
.rt-th b { display: flex; align-items: center; justify-content: center; font: 600 14px/18px var(--font); color: var(--t2); }
.rt-names { margin-top: 10px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.rt-row { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 72px; padding: 8px 0; text-align: left; }
.rt-row img { flex: none; width: 64px; height: 48px; border-radius: 12px; object-fit: cover; background: var(--s2); }
.rt-row .rn { font: 600 16px/21px var(--font); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.rt-row .rs { font: 400 13px/18px var(--font); color: var(--t2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.rt-sw { flex: none; width: 48px; height: 48px; border-radius: 14px; background: var(--s2); display: flex; align-items: center; justify-content: center; transition: transform .2s var(--ease); }
.rt-sw:active { transform: scale(.92); }
.rt-pm { margin: -6px 0 8px; }
.rt-prog { height: 6px; border-radius: 3px; background: var(--s2); overflow: hidden; margin-top: 14px; }
.rt-prog i { display: block; height: 100%; border-radius: 3px; background: var(--c-ok); transition: width .4s var(--ease); }
.rt-note { margin-top: 12px; color: var(--t2); }
.rt-day { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 72px; padding: 12px 16px; border-radius: 18px; background: var(--s1); text-align: left; transition: transform .2s var(--ease); }
.rt-day:active { transform: scale(.98); }
.rt-day.now { box-shadow: inset 0 0 0 2px var(--t1); }
.rt-day .dn { flex: none; width: 32px; height: 32px; border-radius: 50%; background: var(--s2); color: var(--t2); display: flex; align-items: center; justify-content: center; font: 600 15px/20px var(--font); }
.rt-day.done .dn { background: var(--tint-ok); color: var(--c-ok-t); }
.rt-day .dt { font: 600 17px/22px var(--font); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.rt-opt { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 64px; padding: 12px 16px; border-radius: 16px; background: var(--s1); text-align: left; box-shadow: inset 0 0 0 2px transparent; transition: transform .2s var(--ease), box-shadow .2s; }
.rt-opt:active { transform: scale(.98); }
.rt-opt.on { box-shadow: inset 0 0 0 2px var(--t1); }
.rt-opt .ot { font: 600 17px/22px var(--font); }
.rt-opt .tick { margin-left: auto; flex: none; color: var(--t1); opacity: 0; }
.rt-opt.on .tick { opacity: 1; }
.rt-acts { display: flex; gap: 10px; margin-top: 20px; }
.rt-acts .btn { height: 48px; font-size: 15px; border-radius: 14px; }
.rt-link { display: block; width: 100%; min-height: 48px; margin-top: 8px; color: var(--c-bad-t); font: 600 15px/20px var(--font); text-align: center; }
`;

function injectCss() {
  if (document.getElementById('routines-css')) return;
  const s = document.createElement('style');
  s.id = 'routines-css';
  s.textContent = CSS;
  document.head.appendChild(s);
}

let bodyMap = null;
let openSheets = [];

function track(sh) {
  openSheets.push(sh);
  return sh;
}

const repsText = (ex, it) => (ex.type === 'time' ? `${it.reps[0]}–${it.reps[1]} s` : `${it.reps[0]}–${it.reps[1]} reps`);

function backRow(to, label) {
  return h('div', { class: 'rt-top' },
    h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Atrás', on: { click: () => navigate(to) } }, icon('chevron-left', 26)),
    label ? h('span', { class: 'subhead t2' }, label) : null);
}

function exRow(it, onSwap) {
  const ex = getExercise(it.exerciseId);
  if (!ex) return null;
  return h('div', { class: 'rt-row' },
    h('img', { src: ex.img[0], alt: '', loading: 'lazy', draggable: 'false' }),
    h('div', { class: 'grow' }, h('div', { class: 'rn' }, ex.name), h('div', { class: 'rs' }, `${it.sets} × ${repsText(ex, it)}`)),
    onSwap ? h('button', { class: 'rt-sw', type: 'button', 'aria-label': 'Cambiar ejercicio', on: { click: onSwap } }, icon('swap', 22)) : null);
}

function metaLine(minutes, count) {
  return h('div', { class: 'rt-meta' },
    h('span', null, icon('timer', 18), minutes + ' min'),
    h('span', null, icon('list', 18), count + ' ejercicios'));
}

/* ---------- arrancar ---------- */
function startItems(title, focus, items) {
  const s = store.get();
  const prepared = R.prepareItems(items, s);
  if (!prepared.length) { toast('Rutina vacía', 'bad'); return; }
  haptic('light');
  if (s.plan && s.plan.started) store.update((st) => { st.plan.started = null; }); // esta sesión no es del plan
  savePlan({ title, focus, estMinutes: R.estimateMinutes(prepared), items: prepared });
  navigate('#/entrenar');
}

function startPlanDay() {
  const s = store.get();
  const info = R.planToday(s);
  if (!info) { toast('Sin ejercicios disponibles', 'bad'); return; }
  haptic('light');
  store.update((st) => {
    st.plan.started = { block: st.plan.block, week: st.plan.week, day: st.plan.day, ids: info.items.map((i) => i.exerciseId), at: Date.now() };
  });
  savePlan({ title: info.title, focus: info.focus, estMinutes: info.estMinutes, items: info.items });
  navigate('#/entrenar');
}

/* ---------- vista previa de una rutina (con cambio de ejercicios) ---------- */
function openPreview(r, { editable = true } = {}) {
  const s = store.get();
  const items = r.items.map((i) => Object.assign({}, i, { reps: i.reps.slice() }));
  const meta = h('div', { class: 'subhead t2 rt-pm' });
  const list = h('div');

  function draw() {
    meta.textContent = `${R.estimateMinutes(items)} min · ${items.length} ejercicios`;
    list.replaceChildren(...items.map((it, idx) => exRow(it, editable ? () => openSwap(idx) : null)).filter(Boolean));
  }

  function openSwap(idx) {
    const cur = getExercise(items[idx].exerciseId);
    if (!cur) return;
    const taken = new Set(items.map((i) => i.exerciseId));
    const alts = R.alternatives(cur.id, s.profile, s.gym, 10).filter((a) => !taken.has(a.id)).slice(0, 6);
    if (!alts.length) { toast('Sin alternativas'); return; }
    haptic('light');
    const sw = track(sheet({
      title: 'Cambiar ejercicio',
      content: h('div', null, alts.map((a) => h('button', {
        class: 'rt-row', type: 'button',
        on: {
          click: () => {
            const old = items[idx];
            const same = a.type === cur.type;
            items[idx] = { exerciseId: a.id, sets: old.sets, reps: same ? old.reps : a.reps.slice(), rest: same ? old.rest : (a.rest || 60) };
            sw.close();
            haptic('success');
            draw();
          },
        },
      },
      h('img', { src: a.img[0], alt: '', loading: 'lazy', draggable: 'false' }),
      h('div', { class: 'grow' }, h('div', { class: 'rn' }, a.name), h('div', { class: 'rs' }, (a.primary || []).map((m) => MUSCLE_NAMES[m] || m).join(' · '))),
      icon('chevron-right', 20)))),
    }));
  }

  draw();
  const actions = editable
    ? [
      { label: 'Empezar', style: 'primary', onClick: () => { startItems(r.name || r.title, r.focus, items); } },
      {
        label: '♡ Guardar', style: 'secondary', onClick: () => {
          const res = store.saveRoutine({ title: r.name || r.title, focus: r.focus, estMinutes: R.estimateMinutes(items), items }, r.name || r.title);
          if (res.dup) toast('Ya la tienes guardada');
          else { haptic('success'); toast(res.name + ' guardada', 'ok'); }
          return false;
        },
      },
    ]
    : [{ label: 'Cerrar', style: 'secondary' }];
  track(sheet({ title: r.name || r.title, content: h('div', null, meta, list), actions }));
}

/* ---------- paso 1: zonas ---------- */
function zoneCard(z, sex) {
  let map = null;
  if (bodyMap) {
    try { map = h('div', { class: 'bm' }, bodyMap({ sex, side: z.side, size: 'sm', highlight: { primary: z.muscles, secondary: [] } }).el); } catch (e) { map = null; }
  }
  return h('button', { class: 'rt-zone', type: 'button', on: { click: () => { haptic('light'); navigate('#/rutinas/' + z.id); } } },
    map, h('div', { class: 'zn' }, z.name));
}

function drawHub(root) {
  const s = store.get();
  const info = R.planSummary(s);
  const today = info ? R.planToday(s) : null;
  const cta = h('button', { class: 'rt-cta', type: 'button', on: { click: () => navigate('#/rutinas/plan') } },
    h('div', { class: 'rt-ic' }, icon('refresh', 24)),
    h('div', { class: 'grow' },
      h('div', { class: 'headline' }, 'Mi plan'),
      h('div', { class: 'subhead t2' }, today ? `Hoy: ${today.title} · ${info.label}` : 'Rutinas que cambian cada pocas semanas')),
    h('span', { class: 'go' }, icon('chevron-right', 22)));
  root.classList.remove('has-bar');
  root.replaceChildren(
    backRow('#/hoy'),
    h('h1', { class: 'largeTitle' }, 'Rutinas'),
    h('div', { class: 'subhead t2 rt-sub' }, 'Con las máquinas de tu gym'),
    cta,
    h('div', { class: 'title2 rt-sec' }, 'Por zona'),
    h('div', { class: 'rt-grid' }, R.zonesFor(s.profile.sex).map((z) => zoneCard(z, s.profile.sex))));
}

/* ---------- paso 2: opciones de la zona ---------- */
function variantCard(v) {
  const exs = v.items.map((i) => getExercise(i.exerciseId)).filter(Boolean);
  const shown = exs.slice(0, 5);
  const more = exs.length - shown.length;
  return h('button', { class: 'rt-var', type: 'button', on: { click: () => { haptic('light'); openPreview(v); } } },
    h('div', { class: 'vt' },
      h('div', { class: 'vn' }, v.name),
      h('span', { class: 'go' }, icon('chevron-right', 22))),
    h('div', { class: 'footnote t2' }, v.note),
    metaLine(v.estMinutes, v.items.length),
    h('div', { class: 'rt-th' },
      shown.map((ex) => h('img', { src: ex.img[0], alt: '', loading: 'lazy', draggable: 'false' })),
      more > 0 ? h('b', null, '+' + more) : null),
    h('div', { class: 'footnote t2 rt-names' }, exs.map((e) => e.name).join(' · ')));
}

function drawZone(root, z) {
  const s = store.get();
  const variants = R.routineVariants({ zone: z.id, profile: s.profile, gym: s.gym, state: s });
  root.classList.remove('has-bar');
  root.replaceChildren(
    backRow('#/rutinas'),
    h('h1', { class: 'largeTitle' }, z.name),
    h('div', { class: 'subhead t2 rt-sub' }, variants.length ? 'Elige una rutina' : ''),
    variants.length
      ? h('div', { class: 'rt-list' }, variants.map(variantCard))
      : h('div', { class: 'card' },
        emptyState('dumbbell', 'Sin rutinas aquí', 'Tu gym no tiene equipo para esta zona'),
        h('button', { class: 'btn btn-secondary', type: 'button', style: 'width:100%', on: { click: () => navigate('#/ajustes') } }, 'Mi gimnasio')));
}

/* ---------- Mi plan ---------- */
function drawPlan(root, forceSetup = false) {
  const s = store.get();
  try { if (R.refreshPlan(s)) store.save(); } catch (e) { console.warn('[rutinas] plan', e); }
  const p = s.plan;
  if (p && p.active && !forceSetup) drawPlanOverview(root);
  else drawPlanSetup(root);
}

function drawPlanSetup(root) {
  const s = store.get();
  const editing = !!(s.plan && s.plan.active);
  let days = (editing && s.plan.daysPerWeek) || 3;
  let style = (editing && s.plan.style) || (s.profile.sex === 'f' ? 'glute' : 'full');

  const opts = R.PLAN_STYLES.map((st) => {
    const el = h('button', { class: 'rt-opt' + (st.id === style ? ' on' : ''), type: 'button', on: { click: () => { style = st.id; haptic('light'); sync(); } } },
      h('div', { class: 'grow' }, h('div', { class: 'ot' }, st.name), h('div', { class: 'footnote t2' }, st.note)),
      h('span', { class: 'tick' }, icon('check', 22)));
    el.dataset.id = st.id;
    return el;
  });
  function sync() { opts.forEach((el) => el.classList.toggle('on', el.dataset.id === style)); }

  const seg = segmented([2, 3, 4, 5].map((n) => ({ value: n, label: n + ' días' })), days, (v) => { days = v; });

  function create() {
    const st = store.get();
    let np = null;
    try { np = R.createPlan({ style, days, profile: st.profile, gym: st.gym }); } catch (e) { console.warn('[rutinas] createPlan', e); }
    if (!np || !np.days.length || np.days.some((d) => !d.items.length)) { toast('Revisa tu gimnasio', 'bad'); return; }
    store.update((x) => { x.plan = np; });
    haptic('success');
    toast('Plan listo', 'ok');
    drawPlan(root);
  }

  const btn = h('button', { class: 'btn btn-primary', type: 'button', on: { click: create } }, editing ? 'Guardar plan' : 'Crear plan');
  root.classList.add('has-bar');
  root.replaceChildren(
    backRow(editing ? '#/rutinas/plan' : '#/rutinas'),
    h('h1', { class: 'largeTitle' }, 'Mi plan'),
    h('div', { class: 'subhead t2 rt-sub' }, R.blockNote()),
    h('div', { class: 'headline', style: 'margin-bottom:12px' }, 'Días por semana'),
    seg,
    h('div', { class: 'headline', style: 'margin:24px 0 12px' }, 'Enfoque'),
    h('div', { class: 'rt-list', style: 'gap:8px' }, opts),
    editing ? h('div', { class: 'footnote t2 rt-note' }, 'Al guardar, empiezas de nuevo en el Bloque 1.') : null,
    bottomBar(btn));
}

function drawPlanOverview(root) {
  const s = store.get();
  const p = s.plan;
  const info = R.planSummary(s);
  const style = R.PLAN_STYLES.find((x) => x.id === p.style);

  const days = p.days.map((d, i) => {
    const n = i + 1;
    const cls = n < p.day ? ' done' : n === p.day ? ' now' : '';
    return h('button', { class: 'rt-day' + cls, type: 'button', on: { click: () => openPreview({ name: d.title, title: d.title, focus: d.key, items: d.items }, { editable: false }) } },
      h('div', { class: 'dn' }, n < p.day ? icon('check', 18) : String(n)),
      h('div', { class: 'grow' },
        h('div', { class: 'dt' }, d.title),
        h('div', { class: 'footnote t2' }, `${d.estMinutes} min · ${d.items.length} ejercicios${n === p.day ? ' · Hoy toca' : ''}`)),
      h('span', { class: 'go', style: 'color:var(--t3)' }, icon('chevron-right', 20)));
  });

  function changeNow() {
    track(sheet({
      title: '¿Cambiar de bloque?',
      content: h('div', { class: 'subhead t2', style: 'padding-bottom:8px' }, 'Nuevos ejercicios y otro rango de repeticiones. Empiezas en el día 1.'),
      actions: [
        {
          label: 'Cambiar ya', style: 'primary', onClick: () => {
            store.update((st) => { R.nextBlock(st); });
            haptic('success');
            toast('Bloque nuevo listo', 'ok');
            drawPlan(root);
          },
        },
        { label: 'Cancelar', style: 'secondary' },
      ],
    }));
  }

  function removePlan() {
    track(sheet({
      title: '¿Quitar el plan?',
      content: h('div', { class: 'subhead t2', style: 'padding-bottom:8px' }, 'Tus rutinas guardadas y tu historial no se borran.'),
      actions: [
        {
          label: 'Quitar plan', style: 'danger', onClick: () => {
            store.update((st) => { st.plan = { active: false }; });
            drawPlan(root);
          },
        },
        { label: 'Cancelar', style: 'secondary' },
      ],
    }));
  }

  root.classList.add('has-bar');
  root.replaceChildren(
    backRow('#/rutinas'),
    h('h1', { class: 'largeTitle', style: 'margin-bottom:16px' }, 'Mi plan'),
    h('div', { class: 'card' },
      h('div', { class: 'row' },
        h('div', { class: 'grow' },
          h('div', { class: 'caption t2' }, `Bloque ${info.block} · ${info.scheme}`),
          h('div', { class: 'title2', style: 'margin-top:2px' }, info.weekLabel),
          h('div', { class: 'subhead t2' }, `${info.reps} reps · ${p.daysPerWeek} días${style ? ' · ' + style.name : ''}`))),
      h('div', { class: 'rt-prog' }, h('i', { style: 'width:' + Math.round(info.progress * 100) + '%' })),
      h('div', { class: 'footnote rt-note' }, info.note)),
    h('div', { class: 'title2 rt-sec' }, 'Esta semana'),
    h('div', { class: 'rt-list', style: 'gap:8px' }, days),
    h('div', { class: 'rt-acts' },
      h('button', { class: 'btn btn-secondary', type: 'button', on: { click: changeNow } }, icon('refresh', 20), 'Cambiar ya'),
      h('button', { class: 'btn btn-secondary', type: 'button', on: { click: () => drawPlan(root, true) } }, 'Editar')),
    h('button', { class: 'rt-link', type: 'button', on: { click: removePlan } }, 'Quitar plan'),
    bottomBar(h('button', { class: 'btn btn-primary', type: 'button', on: { click: startPlanDay } }, icon('play', 20), 'Empezar')));
}

/* ---------- entrada ---------- */
export async function render(root, params = {}) {
  injectCss();
  openSheets = [];
  try { bodyMap = (await import('../body.js')).bodyMap; } catch (e) { bodyMap = null; }
  const zone = params && params.zone;
  if (zone === 'plan') drawPlan(root);
  else if (zone && R.zoneById(zone)) drawZone(root, R.zoneById(zone));
  else drawHub(root);
  return () => {
    openSheets.forEach((sh) => { try { sh.close(); } catch (e) { /* noop */ } });
    openSheets = [];
  };
}
