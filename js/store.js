import { EQUIP, MACHINES } from './data/equipment.js';

const KEY = 'forma.v1';

function defaults() {
  return {
    profile: { name: '', sex: 'm', level: 1, goal: 'muscle', onboarded: false },
    gym: { equip: EQUIP.map((e) => e.id), machines: MACHINES.map((m) => m.id) },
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
  };
}

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);

// Merge profundo: los valores guardados ganan, los faltantes se rellenan con defaults.
function merge(base, saved) {
  if (!isObj(base) || !isObj(saved)) return saved === undefined ? base : saved;
  const out = { ...base };
  for (const k of Object.keys(saved)) {
    out[k] = isObj(base[k]) && isObj(saved[k]) ? merge(base[k], saved[k]) : saved[k];
  }
  return out;
}

function sanitize(s) {
  const d = defaults();
  if (!Array.isArray(s.history)) s.history = d.history;
  if (!Array.isArray(s.technique)) s.technique = d.technique;
  if (!Array.isArray(s.gym.equip)) s.gym.equip = d.gym.equip;
  if (!Array.isArray(s.gym.machines)) s.gym.machines = d.gym.machines;
  for (const k of ['machineSetup', 'lastPerf', 'nextWeight', 'muscleLog']) if (!isObj(s[k])) s[k] = {};
  return s;
}

let state = null;

function load() {
  let saved = null;
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) saved = JSON.parse(raw);
  } catch (e) { saved = null; }
  state = sanitize(merge(defaults(), isObj(saved) ? saved : {}));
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
    state = sanitize(merge(defaults(), data));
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
