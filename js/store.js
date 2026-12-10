import { EQUIP, MACHINES } from './data/equipment.js';

const KEY = 'forma.v1';
// Sube este número al añadir equipo/máquinas nuevas o cambiar la forma del estado.
const SCHEMA = 5;
// Ids que ya existían antes de que se guardara `gym.seen` (v1-v3).
const LEGACY_EQUIP = ['machine', 'cable', 'barbell', 'dumbbell', 'bodyweight', 'band'];
const LEGACY_MACHINES = ['leg-press', 'leg-extension', 'leg-curl', 'chest-press', 'lat-pulldown', 'cable-row', 'cable-tower', 'squat-rack', 'bench', 'pullup-bar'];

function defaults() {
  return {
    schema: SCHEMA,
    profile: { name: '', sex: 'm', level: 1, goal: 'muscle', onboarded: false },
    gym: { equip: EQUIP.map((e) => e.id), machines: MACHINES.map((m) => m.id), seen: { equip: EQUIP.map((e) => e.id), machines: MACHINES.map((m) => m.id) } },
    settings: {
      units: 'kg', theme: 'dark', voice: true, metronome: false, sounds: true,
      haptics: true, keepAwake: true, restDefault: null,
    },
    machineSetup: {},
    history: [],
    lastPerf: {},
    nextWeight: {},
    muscleLog: {},
    technique: [],
    savedRoutines: [],
    // Plan por bloques (apagado por defecto). Ver engine/routine.js: createPlan / planToday / nextBlock.
    plan: { active: false },
  };
}

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);

// Merge profundo: los valores guardados ganan, los faltantes se rellenan con defaults.
function merge(base, saved) {
  if (saved == null) return base;
  if (!isObj(base) || !isObj(saved)) return saved;
  const out = { ...base };
  for (const k of Object.keys(saved)) {
    out[k] = isObj(base[k]) ? merge(base[k], saved[k]) : saved[k];
  }
  return out;
}

function sanitize(s) {
  const d = defaults();
  if (!Array.isArray(s.history)) s.history = d.history;
  if (!Array.isArray(s.technique)) s.technique = d.technique;
  if (!Array.isArray(s.gym.equip)) s.gym.equip = d.gym.equip;
  if (!Array.isArray(s.gym.machines)) s.gym.machines = d.gym.machines;
  if (!Array.isArray(s.savedRoutines)) s.savedRoutines = [];
  // Plan: si falta o está dañado, queda apagado (migración v5).
  if (!isObj(s.plan)) s.plan = d.plan;
  if (s.plan.active && (!Array.isArray(s.plan.days) || !s.plan.days.length || !(s.plan.daysPerWeek >= 2) || !(s.plan.blockWeeks >= 1))) s.plan = { active: false };
  if (s.plan.active) {
    s.plan.block = Math.max(1, +s.plan.block || 1);
    s.plan.week = Math.min(s.plan.blockWeeks, Math.max(1, +s.plan.week || 1));
    s.plan.day = Math.min(s.plan.daysPerWeek, Math.max(1, +s.plan.day || 1));
    if (!Array.isArray(s.plan.prevIds)) s.plan.prevIds = [];
  }
  // Migración: lo nuevo del catálogo se añade seleccionado; lo que el usuario quitó se respeta.
  if (!isObj(s.gym.seen)) s.gym.seen = { equip: LEGACY_EQUIP.slice(), machines: LEGACY_MACHINES.slice() };
  for (const [key, all] of [['equip', EQUIP], ['machines', MACHINES]]) {
    const seen = Array.isArray(s.gym.seen[key]) ? s.gym.seen[key] : [];
    for (const it of all) if (!seen.includes(it.id)) { if (!s.gym[key].includes(it.id)) s.gym[key].push(it.id); }
    s.gym.seen[key] = all.map((it) => it.id);
  }
  s.schema = SCHEMA;
  for (const k of ['machineSetup', 'lastPerf', 'nextWeight', 'muscleLog']) if (!isObj(s[k])) s[k] = {};
  return s;
}

// Estados guardados antes de `gym.seen`: lo que ya existía cuenta como visto (para que lo nuevo se añada).
function legacySeen(saved) {
  if (isObj(saved) && isObj(saved.gym) && !isObj(saved.gym.seen)) {
    saved.gym.seen = { equip: LEGACY_EQUIP.slice(), machines: LEGACY_MACHINES.slice() };
  }
  return saved;
}

let state = null;

function load() {
  let saved = null;
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) saved = JSON.parse(raw);
  } catch (e) { saved = null; }
  state = sanitize(merge(defaults(), isObj(saved) ? legacySeen(saved) : {}));
  return state;
}

function persist() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* cuota o modo privado */ }
}

/* ---------- Fotos (IndexedDB) ---------- */
let dbPromise = null;
function db() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      try {
        const req = indexedDB.open('forma-photos', 1);
        req.onupgradeneeded = () => req.result.createObjectStore('photos');
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      } catch (e) { reject(e); }
    });
  }
  return dbPromise;
}

function tx(mode, fn) {
  return db().then((d) => new Promise((resolve, reject) => {
    const t = d.transaction('photos', mode);
    const req = fn(t.objectStore('photos'));
    t.oncomplete = () => resolve(req ? req.result : undefined);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  }));
}

const urlCache = new Map();

export const store = {
  get() { return state || load(); },
  save() {
    persist();
    try { window.dispatchEvent(new CustomEvent('forma:change')); } catch (e) { /* noop */ }
  },
  update(fn) { fn(this.get()); this.save(); },
  /* Guarda una rutina en "Mis rutinas". plan: {title, focus, estMinutes, items}. name opcional.
     → {name} si se guardó, {dup:true} si ya existía una con los mismos ejercicios. */
  saveRoutine(plan, name) {
    const key = (p) => p.items.map((i) => i.exerciseId).join(',');
    const saved = this.get().savedRoutines || [];
    if (saved.some((r) => key(r.plan) === key(plan))) return { dup: true };
    const base = name || plan.title || 'Rutina';
    const names = new Set(saved.map((r) => r.name));
    let nm;
    if (name) {
      nm = name;
      for (let k = 2; names.has(nm); k++) nm = name + ' ' + k;
    } else {
      let n = saved.filter((r) => (r.base || r.name) === base || String(r.name).startsWith(base + ' ')).length;
      nm = base + ' ' + String.fromCharCode(65 + (n % 26));
      while (names.has(nm)) { n++; nm = base + ' ' + String.fromCharCode(65 + (n % 26)) + (n >= 26 ? Math.floor(n / 26) : ''); }
    }
    this.update((s) => {
      s.savedRoutines = s.savedRoutines || [];
      s.savedRoutines.push({
        id: 'r' + Date.now().toString(36), name: nm, base, created: new Date().toISOString(),
        plan: { title: plan.title, focus: plan.focus, estMinutes: plan.estMinutes, items: plan.items.map((i) => ({ exerciseId: i.exerciseId, sets: i.sets, reps: i.reps, rest: i.rest })) },
      });
    });
    return { name: nm };
  },
  reset() {
    state = sanitize(defaults());
    persist();
    for (const u of urlCache.values()) URL.revokeObjectURL(u);
    urlCache.clear();
    db().then(() => tx('readwrite', (s) => s.clear())).catch(() => {});
    window.dispatchEvent(new CustomEvent('forma:change'));
  },
  exportJSON() {
    return JSON.stringify({ app: 'forma', version: 1, data: this.get() }, null, 2);
  },
  importJSON(text) {
    let parsed;
    try { parsed = JSON.parse(text); } catch (e) { return false; }
    const data = parsed && parsed.app === 'forma' && isObj(parsed.data) ? parsed.data : parsed;
    if (!isObj(data) || !isObj(data.profile)) return false;
    state = sanitize(merge(defaults(), legacySeen(data)));
    this.save();
    return true;
  },
  async putPhoto(machineId, blob) {
    await tx('readwrite', (s) => s.put(blob, machineId));
    const old = urlCache.get(machineId);
    if (old) { URL.revokeObjectURL(old); urlCache.delete(machineId); }
  },
  async getPhotoURL(machineId) {
    if (urlCache.has(machineId)) return urlCache.get(machineId);
    try {
      const blob = await tx('readonly', (s) => s.get(machineId));
      if (!blob) return null;
      const url = URL.createObjectURL(blob);
      urlCache.set(machineId, url);
      return url;
    } catch (e) { return null; }
  },
  async deletePhoto(machineId) {
    try { await tx('readwrite', (s) => s.delete(machineId)); } catch (e) { /* noop */ }
    const old = urlCache.get(machineId);
    if (old) { URL.revokeObjectURL(old); urlCache.delete(machineId); }
  },
};

load();
