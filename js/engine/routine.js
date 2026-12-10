// Motor de rutinas: generador, progresión, recuperación, discos y calentamiento.
// Puro (sin DOM). Todos los pesos se guardan en kg.
import { EXERCISES, getExercise } from '../data/exercises.js';
import { MACHINES, EQUIP, isAvailable } from '../data/equipment.js';

const ALL_MUSCLES = ['chest', 'deltoids', 'biceps', 'triceps', 'forearm', 'abs', 'obliques', 'trapezius',
  'upper-back', 'lower-back', 'gluteal', 'quadriceps', 'hamstring', 'adductors', 'calves', 'neck'];
const UPPER = ['chest', 'deltoids', 'biceps', 'triceps', 'upper-back', 'trapezius', 'forearm'];
const LOWER = ['quadriceps', 'hamstring', 'gluteal', 'calves', 'adductors'];
const PLATES = [25, 20, 15, 10, 5, 2.5, 1.25];
const MUSCLE_ES = { chest: 'Pecho', deltoids: 'Hombro', biceps: 'Bíceps', triceps: 'Tríceps', forearm: 'Antebrazo',
  abs: 'Abdomen', obliques: 'Oblicuos', trapezius: 'Trapecio', 'upper-back': 'Espalda', 'lower-back': 'Lumbar',
  gluteal: 'Glúteo', quadriceps: 'Cuádriceps', hamstring: 'Femoral', adductors: 'Aductores', calves: 'Pantorrilla', neck: 'Cuello' };

/* ---------- fechas ---------- */
const pad = n => String(n).padStart(2, '0');
const dayKey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const startOfDay = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());

// Horas desde una fecha (ISO completa o solo día). Mismo día calendario = 0.
function hoursSince(when, now = new Date()) {
  if (!when) return Infinity;
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(when);
  const d = dateOnly ? new Date(+when.slice(0, 4), +when.slice(5, 7) - 1, +when.slice(8, 10)) : new Date(when);
  if (isNaN(d)) return Infinity;
  const days = Math.round((startOfDay(now) - startOfDay(d)) / 864e5);
  if (days <= 0) return 0;
  return dateOnly ? days * 24 : Math.max(0, (now - d) / 36e5);
}

/* ---------- pesos ---------- */
const clean = n => Math.round(n * 100) / 100;

// Redondea al paso del ejercicio; mancuernas: 1 kg bajo 10 kg, 2 kg desde 10.
function roundWeight(w, ex) {
  if (!(w > 0)) return 0;
  if (ex.equip === 'dumbbell') return w < 10 ? Math.max(1, Math.round(w)) : Math.round(w / 2) * 2;
  const s = ex.step || 2.5;
  return clean(Math.max(s, Math.round(w / s) * s));
}

function startWeight(ex, profile) {
  if (!ex.start) return 0;
  let w = profile.sex === 'f' ? (ex.start.f ?? ex.start.m) : (ex.start.m ?? ex.start.f);
  if (profile.level === 2) w *= 1.3;
  return roundWeight(w, ex);
}

export function suggestWeight(exerciseId, state, profile) {
  const ex = getExercise(exerciseId);
  if (!ex || !ex.start) return 0;
  profile = profile || (state && state.profile) || {};
  const next = state && state.nextWeight && state.nextWeight[exerciseId];
  if (next > 0) return roundWeight(next, ex);
  const last = state && state.lastPerf && state.lastPerf[exerciseId];
  if (last && last.sets && last.sets.length) {
    const w = Math.max(...last.sets.map(s => s.w || 0));
    if (w > 0) return roundWeight(w, ex);
  }
  return startWeight(ex, profile);
}

const fmtKg = w => `${Number.isInteger(w) ? w : clean(w)} kg`;

// Progresión dentro de la sesión (mensaje ≤ 4 palabras).
export function afterSet({ exercise, set, feel, reps, weight }) {
  const ex = exercise || {};
  const r = reps ?? (set && set.r) ?? 0;
  const w = weight ?? (set && set.w) ?? 0;
  const range = ex.reps || [8, 12];
  const weighted = !!ex.start && w > 0;
  if ((set && set.pain) || feel === 'pain') return { nextWeight: w, message: 'Para si duele' };
  if (feel === 'easy' && r >= range[1]) {
    if (!weighted) return { nextWeight: w, message: 'Haz más reps' };
    const nw = roundWeight(w + (ex.step || 2.5), ex);
    return { nextWeight: nw, message: `Sube a ${fmtKg(nw)}` };
  }
  if (feel === 'hard' && r < range[0]) {
    if (!weighted) return { nextWeight: w, message: 'Descansa más' };
    const nw = roundWeight(Math.max(ex.step || 2.5, w - (ex.step || 2.5)), ex);
    return { nextWeight: nw, message: `Baja a ${fmtKg(nw)}` };
  }
  return { nextWeight: w, message: weighted ? `Mantén ${fmtKg(w)}` : 'Mantén el ritmo' };
}

// Doble progresión al cerrar la sesión; actualiza history, lastPerf, nextWeight y muscleLog.
export function finishSession(state, session) {
  const date = session.date || new Date().toISOString();
  const rec = { id: session.id || `s${Date.now()}`, date, durationSec: session.durationSec || 0, exercises: session.exercises || [] };
  state.history = state.history || [];
  state.lastPerf = state.lastPerf || {};
  state.nextWeight = state.nextWeight || {};
  state.muscleLog = state.muscleLog || {};
  state.history.push(rec);
  const today = dayKey(new Date(date));

  for (const entry of rec.exercises) {
    const ex = getExercise(entry.exerciseId);
    const sets = (entry.sets || []).filter(s => s && s.r > 0);
    if (!ex || !sets.length) continue;
    const pain = sets.some(s => s.pain);
    state.lastPerf[ex.id] = { date, sets: sets.map(s => ({ w: s.w || 0, r: s.r, feel: s.feel })), pain: pain || undefined };

    // Los músculos secundarios no se guardan aquí: recovery() los lee del historial con peso 0.5.
    (ex.primary || []).forEach(m => { state.muscleLog[m] = today; });

    if (!ex.start || ex.type === 'time') continue; // sin carga que progresar
    const range = entry.reps || ex.reps;
    const work = Math.max(...sets.map(s => s.w || 0));
    if (!(work > 0)) continue;
    const step = ex.step || 2.5;
    const allTop = sets.every(s => s.r >= range[1]);
    const anyHard = sets.some(s => s.feel === 'hard');
    const failed = sets.some(s => s.r < range[0] && s.feel === 'hard');
    let next = work;
    if (pain) next = work;                          // dolor: nunca subir
    else if (allTop && !anyHard) next = work + step; // llegó al tope sin sufrir
    else if (failed) next = Math.max(step, work - step);
    state.nextWeight[ex.id] = roundWeight(next, ex);
  }
  return rec;
}

/* ---------- recuperación ---------- */
// 0 = trabajado hoy, 1 = ≥ 72 h. Un músculo secundario cuenta la mitad de fatiga.
export function recovery(state) {
  const now = new Date();
  const rec = {};
  ALL_MUSCLES.forEach(m => { rec[m] = 1; });
  const stress = (m, when, weight) => {
    if (!(m in rec)) return;
    const r = Math.min(1, hoursSince(when, now) / 72);
    const v = 1 - weight * (1 - r);
    if (v < rec[m]) rec[m] = v;
  };
  Object.entries((state && state.muscleLog) || {}).forEach(([m, d]) => stress(m, d, 1));
  for (const s of (state && state.history) || []) {
    if (hoursSince(s.date, now) > 72) continue;
    for (const e of s.exercises || []) {
      const ex = getExercise(e.exerciseId);
      if (!ex) continue;
      (ex.primary || []).forEach(m => stress(m, s.date, 1));
      (ex.secondary || []).forEach(m => stress(m, s.date, 0.5));
    }
  }
  return rec;
}

const meanRec = (rec, muscles) => muscles.reduce((a, m) => a + rec[m], 0) / muscles.length;

/* ---------- discos y calentamiento ---------- */
export function plates(totalKg, barKg = 20) {
  let side = Math.round(((totalKg - barKg) / 2) * 100); // centésimas de kg, evita errores de flotante
  const out = [];
  if (side <= 0) return out;
  for (const kg of PLATES) {
    const u = Math.round(kg * 100);
    const count = Math.floor(side / u);
    if (count) { out.push({ kg, count }); side -= count * u; }
  }
  return out;
}

export function warmup(workKg, exercise) {
  if (!exercise || exercise.kind !== 'compound' || !(workKg >= 20)) return [];
  const rnd = v => {
    if (exercise.bar) return Math.max(20, Math.round(v / 2.5) * 2.5); // mínimo barra vacía
    return roundWeight(v, exercise);
  };
  const out = [];
  [{ w: rnd(workKg * 0.5), r: 8 }, { w: rnd(workKg * 0.75), r: 4 }].forEach(s => {
    if (s.w < workKg && !out.some(o => o.w === s.w)) out.push(s);
  });
  return out;
}

/* ---------- tiempo ---------- */
// Por serie: reps medias × segundos de tempo + descanso; +60 s de preparación por ejercicio.
export function estimateMinutes(items) {
  let sec = 0;
  for (const it of items) {
    const ex = getExercise(it.exerciseId);
    if (!ex) continue;
    const avg = (it.reps[0] + it.reps[1]) / 2;
    const tempo = ex.type === 'time' ? 1 : (ex.tempo || [2, 1]).reduce((a, b) => a + b, 0);
    sec += it.sets * (avg * tempo + it.rest) + 60 + (it.warmup ? it.warmup.length * 50 : 0);
  }
  return Math.round(sec / 60);
}

/* ---------- selección de ejercicios ---------- */
function goalParams(goal) {
  if (goal === 'strength') return { reps: [5, 8], rest: 150 };
  if (goal === 'tone') return { reps: [12, 15], rest: 60 };
  return { reps: [8, 12], rest: 90 };
}

const catOf = ex => ex.cat || 'fuerza';
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const KICK = /patada|kickback|coz|donkey/;

// PRNG con semilla (mulberry32): la misma semilla da la misma variante.
function makeRand(seed) {
  let a = (seed >>> 0) || 1;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Cada "slot" = {p: patrones (el primero es el preferido), m?: músculos principales, re?: regex del nombre}.
const S = (p, extra) => Object.assign({ p: Array.isArray(p) ? p : [p] }, extra || {});
const ACCESSORY = () => S(['raise', 'triceps', 'curl', 'core']);

function slotsFor(key, minutes, sex) {
  const f = sex === 'f';
  switch (key) {
    case 'full':
      return [S(['squat', 'lunge']), S(f ? ['bridge', 'hinge'] : ['hinge', 'bridge']), S('push-h'), S(['pull-v', 'pull-h']),
        ACCESSORY(), ...(minutes >= 50 ? [ACCESSORY()] : [])];
    case 'upper':
      return [S('push-h'), S('pull-v'), S('push-v'), S('pull-h'), S('curl'), S('triceps'), S('raise'), ...(minutes >= 60 ? [S('rear-delt')] : [])];
    case 'lower':
      return f
        ? [S('squat'), S('bridge'), S('hinge'), S('lunge'), S('abduction'), S('knee-ext'), S('knee-flex'), S('core')]
        : [S('squat'), S('hinge'), S('lunge'), S('knee-ext'), S('knee-flex'), S('bridge'), S('calf'), S('core')];
    case 'legs':
      return [S('squat'), S('lunge'), S('knee-ext'), S('hinge'), S('knee-flex'), S('calf'), S('adduction')];
    case 'glute':
      return [S('bridge', { m: ['gluteal'] }), S('hinge', { m: ['gluteal', 'hamstring'] }), S('lunge', { m: ['gluteal'] }), S('abduction'),
        S(['bridge', 'abduction', 'hinge'], { re: KICK }), S('squat', { m: ['gluteal'] }), S('core')];
    case 'hamstring':
      return [S('hinge', { m: ['hamstring'] }), S('knee-flex'), S('hinge', { m: ['hamstring', 'gluteal'] }), S('bridge'), S('knee-flex'), S('calf')];
    case 'chest':
      return [S('push-h', { m: ['chest'] }), S('push-h', { m: ['chest'] }), S('push-v'), S('fly', { m: ['chest'] }), S('triceps')];
    case 'back':
      return [S('pull-v', { m: ['upper-back'] }), S('pull-h', { m: ['upper-back'] }), S('pull-h'), S(['rear-delt', 'shrug']), S('curl')];
    case 'shoulder':
      return [S('push-v', { m: ['deltoids'] }), S('raise'), S('raise'), S('rear-delt'), S('shrug')];
    case 'arms':
      return [S('curl'), S('triceps'), S('curl'), S('triceps'), S('curl')];
    case 'abs':
      return [S('core'), S('core'), S('core-rot'), S('core'), S('core-rot')];
    case 'push': return [S('push-h'), S('push-v'), S('triceps'), S('raise')];
    case 'pull': return [S('pull-v'), S('pull-h'), S('curl'), S('core')];
    default: return [];
  }
}

const TITLES = {
  full: 'Cuerpo completo', upper: 'Tren superior', lower: 'Tren inferior', legs: 'Pierna', glute: 'Glúteo', hamstring: 'Femoral',
  chest: 'Pecho', back: 'Espalda', shoulder: 'Hombro', arms: 'Brazos', abs: 'Abdomen', push: 'Empuje', pull: 'Jalón',
};

function lastSessionIds(state, n) {
  const h = ((state && state.history) || []).slice().sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, n);
  return h.map(s => new Set((s.exercises || []).map(e => e.exerciseId)));
}

function score(ex, patIdx, patLen, ctx) {
  let s = (patLen - patIdx) * 3;                      // respeta el orden de preferencia del slot
  if (ctx.level === 1) {                              // principiante: guiado > libre
    if (ex.equip === 'machine' || ex.equip === 'cable') s += 6;
    if (ex.equip === 'barbell') s -= 6;
    if (ex.level >= 2) s -= 4;
  } else {
    if (ex.kind === 'compound' && (ex.equip === 'barbell' || ex.equip === 'dumbbell')) s += 3;
    if (ex.level >= 3) s -= 3;
  }
  if (ctx.sex === 'f' && ctx.glutePref && (ex.pattern === 'bridge' || ex.pattern === 'lunge' || ex.pattern === 'abduction')) s += 4;
  if (ctx.recent[0] && ctx.recent[0].has(ex.id)) s -= 3; // variedad respecto a la última sesión
  else if (ctx.recent[1] && ctx.recent[1].has(ex.id)) s -= 1;
  if (ctx.avoid && ctx.avoid.has(ex.id)) s -= 12;       // "Otra": evita lo de la variante anterior si hay alternativa
  s += meanRec(ctx.rec, ex.primary.length ? ex.primary : ['abs']) * 2; // prefiere músculos descansados
  return s;
}

// Elige entre los mejores (ponderado, con la semilla) o el mejor si no hay semilla.
function choose(scored, ctx) {
  if (!scored.length) return null;
  scored.sort((a, b) => b.s - a.s);
  if (!ctx.rand) return scored[0].ex;
  const top = scored.slice(0, 6);
  const w = top.map(x => Math.exp((x.s - top[0].s) / 3));
  let r = ctx.rand() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < top.length; i++) { r -= w[i]; if (r <= 0) return top[i].ex; }
  return top[0].ex;
}

function pickSlot(slot, ctx, chosen) {
  const cands = strict => ctx.pool.filter(ex => slot.p.includes(ex.pattern) && !chosen.includes(ex) &&
    (!strict || ((!slot.m || ex.primary.some(m => slot.m.includes(m))) && (!slot.re || slot.re.test(norm(ex.name))))));
  let c = cands(true);
  if (!c.length) c = cands(false);
  return choose(c.map(ex => ({ ex, s: score(ex, slot.p.indexOf(ex.pattern), slot.p.length, ctx) })), ctx);
}

// Para foco por músculo/equipo/máquina: compuestos primero, un patrón distinto antes de repetir.
function pickList(cands, ctx, limit) {
  const sc = new Map(cands.map(ex => [ex, score(ex, 0, 1, ctx) + (ctx.rand ? ctx.rand() * 5 : 0)]));
  const sorted = cands.slice().sort((a, b) => (b.kind === 'compound') - (a.kind === 'compound') || sc.get(b) - sc.get(a));
  const uniq = new Set(), a = [], b = [];
  for (const ex of sorted) { if (uniq.has(ex.pattern)) b.push(ex); else { uniq.add(ex.pattern); a.push(ex); } }
  return [...a, ...b].slice(0, limit);
}

// Un estiramiento al final (series de tiempo) sobre los músculos trabajados.
function pickStretch(ctx, exs, avail, maxLevel) {
  const worked = new Set(exs.flatMap(e => e.primary));
  let c = EXERCISES.filter(ex => catOf(ex) === 'estiramiento' && ex.level <= maxLevel && avail(ex) && !exs.includes(ex));
  const rel = c.filter(ex => ex.primary.some(m => worked.has(m)));
  if (rel.length) c = rel;
  return choose(c.map(ex => ({
    ex,
    s: ex.primary.filter(m => worked.has(m)).length * 3 + (ex.equip === 'bodyweight' || ex.equip === 'other' ? 2 : 0)
      - (ctx.avoid && ctx.avoid.has(ex.id) ? 12 : 0),
  })), ctx);
}

function autoFocus(state, profile) {
  const rec = recovery(state);
  const up = meanRec(rec, UPPER), low = meanRec(rec, LOWER);
  if ((profile.level || 1) < 2) {
    // Principiante: cuerpo completo salvo que piernas o torso sigan claramente cansados.
    if (low < 0.5 && up >= 0.6) return 'upper';
    if (up < 0.5 && low >= 0.6) return 'lower';
    return 'full';
  }
  // Nivel 2: alterna superior/inferior según la última sesión; la recuperación desempata.
  const last = ((state && state.history) || []).slice().sort((a, b) => (a.date < b.date ? 1 : -1))[0];
  if (!last) return up >= low ? 'upper' : 'lower';
  let u = 0, l = 0;
  for (const e of last.exercises || []) {
    const ex = getExercise(e.exerciseId);
    if (!ex) continue;
    if (ex.primary.some(m => LOWER.includes(m))) l++; else u++;
  }
  const alt = l > u ? 'upper' : 'lower';
  const other = alt === 'upper' ? 'lower' : 'upper';
  const ra = alt === 'upper' ? up : low, ro = alt === 'upper' ? low : up;
  return ro - ra > 0.25 ? other : alt;
}

function titleFor(focus) {
  if (typeof focus === 'string') return TITLES[focus] || 'Entreno';
  if (focus.machine) { const m = MACHINES.find(x => x.id === focus.machine); return m ? m.name : 'Máquina'; }
  if (focus.equip) { const e = EQUIP.find(x => x.id === focus.equip); return e ? e.name : 'Equipo'; }
  if (focus.muscles) return focus.muscles.slice(0, 2).map(m => MUSCLE_ES[m] || m).join(' y ');
  return 'Entreno';
}

function buildItem(ex, ctx, sets) {
  const g = goalParams(ctx.profile.goal);
  const compound = ex.kind === 'compound';
  const timed = ex.type === 'time';
  const reps = timed ? ex.reps.slice() : (compound || ctx.profile.goal !== 'strength' ? g.reps.slice() : [8, 12]);
  const rest = timed ? Math.min(ex.rest || 60, 60) : (compound ? g.rest : Math.min(g.rest, 75));
  if (sets == null) {
    if (ctx.level === 1) sets = compound && !timed ? 3 : 2;       // principiante: 2–3 series
    else sets = ex.sets || 3;
  }
  const weight = suggestWeight(ex.id, ctx.state, ctx.profile);
  return { exerciseId: ex.id, sets, reps, rest, weight, warmup: warmup(weight, ex) };
}

/* generate({focus, minutes, profile, gym, state, seed?, avoid?})
   focus: 'auto'|'full'|'upper'|'lower'|'push'|'pull'|'legs'|'glute'|'hamstring'|'chest'|'back'|'shoulder'|'arms'|'abs'
          |{muscles}|{equip}|{machine}
   seed (opcional): otra variante reproducible (sin seed = la mejor). avoid (opcional): ids a evitar si hay alternativa.
   → {title, focus, seed, estMinutes, items} */
export function generate({ focus = 'auto', minutes = 45, profile, gym, state, seed = 0, avoid = [] } = {}) {
  state = state || {};
  profile = profile || state.profile || {};
  gym = gym || state.gym || {};
  const level = profile.level === 2 ? 2 : 1;
  const maxLevel = level === 1 ? 2 : 3;              // principiante: nunca nivel 3
  const avail = ex => isAvailable(ex, Object.assign({}, profile, { gym }));
  const resolved = focus === 'auto' ? autoFocus(state, profile) : focus;
  const key = typeof resolved === 'string' ? resolved : null;
  const ctx = {
    profile, state, level, sex: profile.sex,
    glutePref: key === 'full' || key === 'lower' || key === 'legs' || key === 'glute',
    // trabajo principal: solo fuerza, disponible y de nivel adecuado
    pool: EXERCISES.filter(ex => catOf(ex) === 'fuerza' && ex.level <= maxLevel && avail(ex)),
    recent: lastSessionIds(state, 2),
    rec: recovery(state),
    avoid: new Set(avoid || []),
    rand: seed ? makeRand(seed) : null,
  };
  const cap = level === 1 ? 6 : 8;
  let exs = [];
  let setsOverride = null;

  if (key) {
    const chosen = [];
    for (const slot of slotsFor(key, minutes, profile.sex)) {
      const ex = pickSlot(slot, ctx, chosen);
      if (ex) chosen.push(ex);
    }
    exs = chosen;
  } else if (resolved.muscles) {
    let c = ctx.pool.filter(ex => ex.primary.some(m => resolved.muscles.includes(m)));
    if (c.length < 2) c = c.concat(ctx.pool.filter(ex => !c.includes(ex) && ex.secondary.some(m => resolved.muscles.includes(m))));
    exs = pickList(c, ctx, Math.max(3, Math.min(6, Math.round(minutes / 9))));
  } else if (resolved.equip || resolved.machine) {
    const c = ctx.pool.filter(ex => (resolved.machine ? ex.machine === resolved.machine : ex.equip === resolved.equip));
    exs = pickList(c, ctx, Math.max(2, Math.min(6, Math.round(minutes / 9))));
    // Una sola máquina con un solo ejercicio: más series en lugar de más ejercicios.
    if (resolved.machine && exs.length === 1) setsOverride = level === 1 ? 4 : 5;
  }
  exs = exs.slice(0, cap);

  let items = exs.map(ex => buildItem(ex, ctx, setsOverride));

  // Rematador de peso corporal solo cuando el foco es un tipo de equipo (no máquina concreta).
  if (resolved && resolved.equip && resolved.equip !== 'bodyweight' && items.length < cap) {
    const fin = ['core', 'push-h'].map(p => ctx.pool.find(ex => ex.equip === 'bodyweight' && ex.pattern === p && !exs.includes(ex))).find(Boolean);
    if (fin) items.push(buildItem(fin, ctx, 2));
  }

  // Estiramiento final (1) si el entreno es de 45 min o más.
  if (minutes >= 45 && exs.length) {
    const st = pickStretch(ctx, exs, avail, maxLevel);
    if (st) items.push(buildItem(st, ctx, 2));
  }

  // Ajuste al tiempo: primero baja series de aislamiento a 2, luego quita el último ejercicio (mínimo 3).
  while (items.length && estimateMinutes(items) > minutes) {
    let i = -1;
    for (let k = items.length - 1; k >= 0; k--) {
      const ex = getExercise(items[k].exerciseId);
      if (ex.kind === 'isolation' && items[k].sets > 2) { i = k; break; }
    }
    if (i >= 0) items[i].sets--;
    else if (items.length > 3 && !setsOverride) items.pop();
    else break;
  }
  return { title: titleFor(resolved), focus: resolved, seed: seed || 0, estMinutes: estimateMinutes(items), items };
}

/* ---------- alternativas (máquina ocupada) ---------- */
// Devuelve objetos de ejercicio de toda la base: mismo patrón y músculo principal primero, disponibles.
export function alternatives(exerciseId, profile, gym, n = 3) {
  const base = getExercise(exerciseId);
  if (!base) return [];
  profile = profile || {};
  const level = profile.level === 2 ? 2 : 1;
  const maxLevel = level === 1 ? 2 : 3;
  const full = Object.assign({}, profile, { gym });
  const baseCat = catOf(base);
  const cands = EXERCISES.filter(ex => ex.id !== base.id && catOf(ex) === baseCat && ex.level <= maxLevel && isAvailable(ex, full));
  const rank = ex => {
    const samePat = ex.pattern === base.pattern;
    const shared = ex.primary.filter(m => base.primary.includes(m)).length;
    let s = 0;
    if (samePat) s += 10;
    s += shared * 3;
    if (samePat && shared) s += 10;                 // mismo patrón y músculo principal: primero
    if (ex.kind === base.kind) s += 1;
    if (ex.equip !== base.equip) s += 0.5;          // otra máquina libera la ocupada
    if (level === 1 && ex.level >= 2) s -= 1;
    return s;
  };
  return cands
    .filter(ex => ex.pattern === base.pattern || ex.primary.some(m => base.primary.includes(m)))
    .map(ex => ({ ex, r: rank(ex) }))
    .sort((a, b) => b.r - a.r)
    .slice(0, n)
    .map(x => x.ex);
}