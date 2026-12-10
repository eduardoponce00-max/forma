// Reglas de técnica por patrón. Entrada: landmarks de MediaPipe por frame. Salida: chequeos en español.
// Convenciones: ángulos en grados; coordenadas normalizadas (y hacia abajo); x se multiplica por
// (ancho/alto) para que los ángulos y distancias sean métricamente correctos.

// ---------------------------------------------------------------------------------------------
// UMBRALES (todo ajustable aquí)
// ---------------------------------------------------------------------------------------------
export const THRESHOLDS = {
  smoothWindow: 5,        // media móvil (frames)
  maxGapFrames: 8,        // huecos de detección que se interpolan
  minLandmarkVis: 0.25,   // visibilidad mínima para usar un punto
  minBodyVis: 0.5,        // visibilidad media mínima de las articulaciones necesarias
  minDetectedFrac: 0.4,   // fracción mínima de frames con persona
  maxOutOfFrameFrac: 0.35,// fracción máxima de frames con articulaciones fuera de cuadro
  passFraction: 0.7,      // un chequeo "pasa" si ≥ 70 % de las reps lo cumplen
  minReps: 2,             // menos que esto → "Graba 3 a 5 repeticiones"
  repMinSec: 0.8, repMaxSec: 15, // duración razonable de una rep
  peakTailSec: 0.4,       // ventana tras volver arriba para buscar el pico final de la rep
  facingRatio: 0.6,       // ancho de hombros / largo de torso: > esto = de frente a la cámara
  weightRom: 2, weightSafety: 2, weightOther: 1,

  // Detección de reps: señal principal, modo y umbrales con histéresis (más holgados que los chequeos
  // para que una rep corta se cuente y se marque como "poco rango").
  // mode 'min': empieza arriba (>= start), baja hasta <= ext. mode 'max': empieza abajo (<= start), sube hasta >= ext.
  detect: {
    squat:            { sig: 'knee',  mode: 'min', start: 155, ext: 125 },
    'leg-press':      { sig: 'knee',  mode: 'min', start: 150, ext: 115 },
    lunge:            { sig: 'knee',  mode: 'min', start: 150, ext: 125 },
    hinge:            { sig: 'hip',   mode: 'min', start: 150, ext: 125 },
    row:              { sig: 'elbow', mode: 'min', start: 140, ext: 105 },
    pushup:           { sig: 'elbow', mode: 'min', start: 145, ext: 115 },
    bench:            { sig: 'elbow', mode: 'min', start: 145, ext: 115 },
    'shoulder-press': { sig: 'elbow', mode: 'max', start: 110, ext: 145 },
    pulldown:         { sig: 'elbow', mode: 'min', start: 140, ext: 105 },
    pullup:           { sig: 'elbow', mode: 'min', start: 140, ext: 105 },
    curl:             { sig: 'elbow', mode: 'min', start: 130, ext: 90 },
    triceps:          { sig: 'elbow', mode: 'max', start: 110, ext: 145 },
    'lateral-raise':  { sig: 'shAng', mode: 'max', start: 40,  ext: 65 },
    'knee-ext':       { sig: 'knee',  mode: 'max', start: 115, ext: 150 },
    'knee-flex':      { sig: 'knee',  mode: 'min', start: 145, ext: 115 },
    bridge:           { sig: 'hip',   mode: 'max', start: 140, ext: 158 }
  },

  squat:  { kneeDepth: 100, hipBelowKnee: 0.01, torsoMax: 50, heelLift: 0.02, valgusRatio: 0.85, tempoDown: 1.2, lockout: 160 },
  'leg-press': { kneeDepth: 95, lockoutMax: 172, tempoDown: 1.2 },
  lunge:  { kneeMin: 75, kneeMax: 105, torsoMax: 20, tempoDown: 1.0 },
  hinge:  { kneeMin: 140, hipMax: 110, wristAnkleDx: 0.10, neckMin: 150 }, // dx en alturas de imagen
  row:    { elbowStart: 150, elbowPeak: 90, torsoVar: 15, leanMin: 30, leanMax: 60 },
  pushup: { elbowBottom: 100, elbowTop: 155, bodyMin: 160 },
  bench:  { elbowBottom: 95, elbowTop: 155, tempoDown: 1.0 },
  'shoulder-press': { elbowBottom: 95, elbowTop: 160, torsoVar: 12 },
  pulldown: { elbowStart: 150, elbowPeak: 80, torsoVar: 15 },
  pullup:   { elbowStart: 150, elbowPeak: 80, torsoVar: 15 },
  curl:   { elbowStart: 150, elbowPeak: 55, shoulderVar: 20, torsoVar: 12 },
  triceps: { elbowExt: 160, shoulderVar: 15 },
  'lateral-raise': { peakMin: 75, peakMax: 105, tooHigh: 115, torsoVar: 12 },
  'knee-ext':  { kneeTop: 160, tempoReturn: 1.5 },
  'knee-flex': { kneeBottom: 100, kneeStart: 150, tempoReturn: 1.5 },
  plank:  { bodyMin: 165, fracOk: 0.85, minSec: 4 },
  bridge: { hipTop: 165, holdSec: 0.5, holdSlack: 10 }
};
const T = THRESHOLDS;

// Landmarks [izquierda, derecha]
const IDX = {
  ear: [7, 8], sh: [11, 12], el: [13, 14], wr: [15, 16], hp: [23, 24],
  kn: [25, 26], an: [27, 28], heel: [29, 30], toe: [31, 32]
};

// Articulaciones necesarias para decir que "el cuerpo está en cuadro"
const NEED = {
  squat: ['sh', 'hp', 'kn', 'an'], 'leg-press': ['sh', 'hp', 'kn', 'an'], lunge: ['sh', 'hp', 'kn', 'an'],
  hinge: ['sh', 'hp', 'kn', 'an'], pushup: ['sh', 'hp', 'kn', 'an'], plank: ['sh', 'hp', 'kn', 'an'],
  bridge: ['sh', 'hp', 'kn', 'an'], 'knee-ext': ['hp', 'kn', 'an'], 'knee-flex': ['hp', 'kn', 'an']
};
const NEED_UPPER = ['sh', 'el', 'wr', 'hp'];

const deg = r => r * 180 / Math.PI;
const sortedMedian = a => { const s = a.slice().sort((x, y) => x - y); return s.length ? s[s.length >> 1] : NaN; };

function angleAt(a, b, c) {
  const v1x = a.x - b.x, v1y = a.y - b.y, v2x = c.x - b.x, v2y = c.y - b.y;
  return Math.abs(deg(Math.atan2(v1x * v2y - v1y * v2x, v1x * v2x + v1y * v2y)));
}

function fillGaps(arr, maxGap) {
  const out = arr.slice();
  let i = 0;
  while (i < out.length) {
    if (!Number.isNaN(out[i])) { i++; continue; }
    let j = i;
    while (j < out.length && Number.isNaN(out[j])) j++;
    if (i > 0 && j < out.length && j - i <= maxGap) {
      for (let k = i; k < j; k++) out[k] = out[i - 1] + (out[j] - out[i - 1]) * (k - i + 1) / (j - i + 1);
    }
    i = j;
  }
  return out;
}

function smooth(arr, win) {
  const h = win >> 1;
  return arr.map((v, i) => {
    if (Number.isNaN(v)) return NaN;
    let s = 0, n = 0;
    for (let k = Math.max(0, i - h); k <= Math.min(arr.length - 1, i + h); k++) {
      if (!Number.isNaN(arr[k])) { s += arr[k]; n++; }
    }
    return s / n;
  });
}

function rng(s, a, b) {
  let min = Infinity, max = -Infinity, imin = -1, imax = -1;
  for (let i = Math.max(0, a); i <= Math.min(s.length - 1, b); i++) {
    const v = s[i];
    if (Number.isNaN(v)) continue;
    if (v < min) { min = v; imin = i; }
    if (v > max) { max = v; imax = i; }
  }
  return imin < 0 ? null : { min, max, imin, imax, span: max - min };
}

// Cuenta repeticiones completas con histéresis. Devuelve [{i0, ie, i1}] (inicio, extremo, final).
function detectReps(sig, cfg, ts, fps) {
  const flip = cfg.mode === 'max';
  const s = sig.map(v => flip ? 180 - v : v);
  const hi = flip ? 180 - cfg.start : cfg.start;
  const lo = flip ? 180 - cfg.ext : cfg.ext;
  const tail = Math.max(1, Math.round(T.peakTailSec * fps));
  const argmax = (a, b) => { let bi = a, bv = -Infinity; for (let i = a; i <= b; i++) if (!Number.isNaN(s[i]) && s[i] > bv) { bv = s[i]; bi = i; } return bi; };
  const argmin = (a, b) => { let bi = a, bv = Infinity; for (let i = a; i <= b; i++) if (!Number.isNaN(s[i]) && s[i] < bv) { bv = s[i]; bi = i; } return bi; };

  const reps = [];
  let state = null, segStart = 0, i0 = 0, reachedAt = 0;
  for (let i = 0; i < s.length; i++) {
    const v = s[i];
    if (Number.isNaN(v)) continue;
    if (state === null) { if (v >= hi) { state = 'up'; segStart = i; } continue; } // ignora lo previo al primer "arriba"
    if (state === 'up') {
      if (v <= lo) { state = 'low'; reachedAt = i; i0 = argmax(segStart, i); }
    } else if (v >= hi) {
      const ie = argmin(reachedAt, i);
      reps.push({ i0, ie, i1: argmax(ie, Math.min(s.length - 1, i + tail)) });
      state = 'up'; segStart = i;
    }
  }
  return reps.filter(r => {
    const d = ts[r.i1] - ts[r.i0];
    return r.i0 < r.ie && r.ie < r.i1 && d >= T.repMinSec && d <= T.repMaxSec;
  });
}

export function evaluate(key, frames, opts = {}) {
  const n = frames ? frames.length : 0;
  const aspect = opts.width && opts.height ? opts.width / opts.height : (opts.aspect || 9 / 16);
  const ts = (frames || []).map(f => f.t);
  const pts = (frames || []).map(f => f.lm ? f.lm.map(p => ({ x: p.x * aspect, y: p.y, v: p.visibility == null ? 1 : p.visibility, rx: p.x })) : null);
  const valid = pts.filter(Boolean);
  const dts = ts.slice(1).map((t, i) => t - ts[i]).filter(d => d > 0);
  const dt = sortedMedian(dts) || 1 / 12;
  const fps = 1 / dt;
  const isPlank = key === 'plank';

  const result = (checks, extra = {}) => ({ reps: 0, score: 0, checks, perRep: [], insufficient: true, ...extra });

  // ---- lado más visible ----
  const sideVis = [0, 1].map(s => {
    let sum = 0, c = 0;
    for (const p of valid) for (const nme of ['sh', 'el', 'wr', 'hp', 'kn', 'an']) { sum += p[IDX[nme][s]].v; c++; }
    return c ? sum / c : 0;
  });
  // Si ambos lados se ven parecido (cámara en 3/4), elegir el lado con más rango
  // de movimiento proyectado: es el que queda más perpendicular a la cámara.
  const rangeOf = s => {
    let total = 0;
    for (const [a, b, c] of [['hp', 'kn', 'an'], ['sh', 'hp', 'kn'], ['sh', 'el', 'wr']]) {
      let lo = Infinity, hi = -Infinity;
      for (const p of valid) {
        const A = p[IDX[a][s]], B = p[IDX[b][s]], C = p[IDX[c][s]];
        if (A.v < T.minLandmarkVis || B.v < T.minLandmarkVis || C.v < T.minLandmarkVis) continue;
        const v = angleAt(A, B, C);
        if (v < lo) lo = v; if (v > hi) hi = v;
      }
      if (hi > lo) total += hi - lo;
    }
    return total;
  };
  const side = Math.abs(sideVis[1] - sideVis[0]) < 0.08
    ? (rangeOf(1) > rangeOf(0) ? 1 : 0)
    : (sideVis[1] > sideVis[0] ? 1 : 0);
  const J = (p, name, s = side) => p[IDX[name][s]];
  const j = names => names.map(nm => IDX[nm][side]);
  const jb = names => names.flatMap(nm => [IDX[nm][0], IDX[nm][1]]);
  const usable = (...q) => q.every(o => o && o.v >= T.minLandmarkVis);

  // ---- 1) ¿cuerpo completo en cuadro? ----
  const needNames = NEED[key] || NEED_UPPER;
  let visSum = 0, visCnt = 0, outFrames = 0;
  for (const p of valid) {
    let out = false;
    for (const nm of needNames) {
      const q = J(p, nm);
      visSum += q.v; visCnt++;
      if (q.rx < -0.01 || q.rx > 1.01 || q.y < -0.01 || q.y > 1.01) out = true;
    }
    if (out) outFrames++;
  }
  const meanVis = visCnt ? visSum / visCnt : 0;
  const detectedFrac = n ? valid.length / n : 0;
  const bodyOk = detectedFrac >= T.minDetectedFrac && meanVis >= T.minBodyVis &&
    (valid.length ? outFrames / valid.length <= T.maxOutOfFrameFrac : false);
  const visCheck = {
    id: 'visible', ok: bodyOk, label: 'Cuerpo completo en cuadro',
    fix: bodyOk ? '' : 'Aléjate hasta que se vean pies y cabeza',
    times: [], joints: [], weight: 0
  };
  if (!bodyOk) return result([visCheck], { reason: valid.length ? 'visibility' : 'noperson' });

  // ---- series suavizadas (lazy) ----
  const cache = {};
  const build = fn => smooth(fillGaps(pts.map(p => p ? fn(p) : NaN), T.maxGapFrames), T.smoothWindow);
  const ang3 = (p, a, b, c) => { const A = J(p, a), B = J(p, b), C = J(p, c); return usable(A, B, C) ? angleAt(A, B, C) : NaN; };
  const sdefs = {
    knee: p => ang3(p, 'hp', 'kn', 'an'),
    hip: p => ang3(p, 'sh', 'hp', 'kn'),
    elbow: p => ang3(p, 'sh', 'el', 'wr'),
    shAng: p => ang3(p, 'hp', 'sh', 'el'),   // brazo vs torso (abducción / adelanto del hombro)
    neck: p => ang3(p, 'ear', 'sh', 'hp'),
    body: p => ang3(p, 'sh', 'hp', 'an'),
    torso: p => {                              // inclinación del torso respecto a la vertical (0 = erguido)
      const sh = J(p, 'sh'), hp = J(p, 'hp');
      return usable(sh, hp) ? deg(Math.atan2(Math.abs(sh.x - hp.x), hp.y - sh.y)) : NaN;
    },
    hipDev: p => {                             // + = cadera por debajo de la línea hombro-tobillo (caída)
      const sh = J(p, 'sh'), hp = J(p, 'hp'), an = J(p, 'an');
      if (!usable(sh, hp, an) || Math.abs(an.x - sh.x) < 1e-3) return NaN;
      return hp.y - (sh.y + (an.y - sh.y) * (hp.x - sh.x) / (an.x - sh.x));
    },
    footDelta: p => {                          // punta - talón (en y); cambia si el talón se levanta
      const hl = J(p, 'heel'), tp = J(p, 'toe');
      return usable(hl, tp) ? tp.y - hl.y : NaN;
    }
  };
  const S = new Proxy({}, { get: (_, k) => cache[k] || (cache[k] = build(sdefs[k])) });
  const at = (s, i) => { const v = s[i]; return Number.isNaN(v) ? NaN : v; };
  const mean3 = (s, i) => { let a = 0, c = 0; for (let k = i - 1; k <= i + 1; k++) if (s[k] != null && !Number.isNaN(s[k])) { a += s[k]; c++; } return c ? a / c : NaN; };

  // ---- 2) pista de cámara (suave, no afecta la puntuación) ----
  const ratios = valid.map(p => {
    const l = p[11], r = p[12], hl = p[23], hr = p[24];
    const sw = Math.abs(l.x - r.x);
    const torsoLen = Math.hypot((l.x + r.x) / 2 - (hl.x + hr.x) / 2, (l.y + r.y) / 2 - (hl.y + hr.y) / 2);
    return torsoLen > 0.02 ? sw / torsoLen : NaN;
  }).filter(v => !Number.isNaN(v));
  const facing = sortedMedian(ratios);
  const viewFront = facing > T.facingRatio;
  const cameraChecks = [];
  if (opts.camera === 'side' && viewFront) {
    cameraChecks.push({ id: 'camera', ok: false, soft: true, label: 'Graba de lado', fix: 'Pon el teléfono de costado', times: [], joints: [], weight: 0 });
  } else if (opts.camera === 'front' && facing != null && !viewFront && !Number.isNaN(facing)) {
    cameraChecks.push({ id: 'camera', ok: false, soft: true, label: 'Graba de frente', fix: 'Pon el teléfono de frente', times: [], joints: [], weight: 0 });
  }

  const tt = i => ts[Math.max(0, Math.min(n - 1, i))];

  // ---- 3) plancha: sin reps, se mide el tiempo ----
  if (isPlank) {
    const body = S.body, dev = S.hipDev;
    const idxs = []; for (let i = 0; i < n; i++) if (!Number.isNaN(body[i])) idxs.push(i);
    if (!idxs.length || tt(idxs[idxs.length - 1]) - tt(idxs[0]) < T.plank.minSec) {
      return result([visCheck, { id: 'reps', ok: false, label: 'Graba 10 segundos', fix: 'Mantén la plancha unos 10 segundos', times: [], joints: [], weight: 0 }, ...cameraChecks], { reason: 'short' });
    }
    const bad = idxs.filter(i => body[i] < T.plank.bodyMin);
    const frac = 1 - bad.length / idxs.length;
    const ok = frac >= T.plank.fracOk;
    let sag = 0, pike = 0;
    bad.forEach(i => { if (dev[i] > 0) sag++; else pike++; });
    const times = [];
    bad.forEach((i, k) => { if (k === 0 || i - bad[k - 1] > 1) times.push(tt(i)); });
    const sagging = sag >= pike;
    const check = {
      id: 'line', ok, weight: T.weightRom,
      label: ok ? 'Cuerpo en línea' : (sagging ? 'Cadera caída' : 'Cadera muy alta'),
      fix: ok ? '' : (sagging ? 'Sube la cadera, aprieta abdomen' : 'Baja la cadera, cuerpo recto'),
      times: ok ? [] : times, joints: j(['sh', 'hp', 'an'])
    };
    return { reps: 0, score: Math.round(frac >= 1 ? 100 : Math.min(100, (frac / T.plank.fracOk) * 100)), checks: [visCheck, check, ...cameraChecks], perRep: [{ t0: ts[idxs[0]], t1: ts[idxs[idxs.length - 1]], ok }], seconds: tt(idxs[idxs.length - 1]) - tt(idxs[0]) };
  }

  // ---- 4) repeticiones ----
  const cfg = T.detect[key];
  if (!cfg) return result([visCheck, { id: 'reps', ok: false, label: 'Ejercicio sin análisis', fix: '', times: [], joints: [], weight: 0 }]);
  const reps = detectReps(S[cfg.sig], cfg, ts, fps).map(r => ({ ...r, t0: tt(r.i0), te: tt(r.ie), t1: tt(r.i1) }));
  if (reps.length < T.minReps) {
    return result([visCheck, { id: 'reps', ok: false, label: 'Graba 3 a 5 repeticiones', fix: 'Graba 3 a 5 repeticiones completas', times: [], joints: [], weight: 0 }, ...cameraChecks],
      { reps: reps.length, reason: 'reps' });
  }

  // ---- 5) chequeos por ejercicio ----
  const P = (i, nm, s = side) => pts[i] ? J(pts[i], nm, s) : null;
  const C = (id, w, ok, bad, fix, joints, test) => ({ id, w, ok, bad, fix, joints, test });
  const R = (pass, r, tIdx, extra) => ({ pass, t: tIdx == null ? r.te : tt(tIdx), ...extra });
  const tempoDown = (min) => r => R(r.te - r.t0 >= min, r, Math.round((r.i0 + r.ie) / 2));
  const tempoRet = (min) => r => R(r.t1 - r.te >= min, r, Math.round((r.ie + r.i1) / 2));
  const rep = (a, b) => (r, sig) => rng(S[sig], r.i0, r.i1);
  const swing = (sig, max) => r => { const g = rng(S[sig], r.i0, r.i1); return g ? R(g.span <= max, r, g.imax) : null; };
  const rngOf = (sig, r) => rng(S[sig], r.i0, r.i1);

  let defs = [];
  const W = { rom: T.weightRom, safe: T.weightSafety, oth: T.weightOther };

  switch (key) {
    case 'squat': {
      const K = T.squat;
      defs = [
        C('depth', W.rom, 'Buena profundidad', 'Poca profundidad', 'Baja más: cadera a la altura de rodilla', j(['hp', 'kn', 'an']), r => {
          const g = rngOf('knee', r); if (!g) return null;
          const hp = P(r.ie, 'hp'), kn = P(r.ie, 'kn');
          const hipLow = hp && kn && hp.v > T.minLandmarkVis && kn.v > T.minLandmarkVis && hp.y >= kn.y - K.hipBelowKnee;
          return R(g.min <= K.kneeDepth || hipLow, r);
        }),
        C('torso', W.safe, 'Torso firme', 'Torso muy inclinado', 'Pecho arriba, mira al frente', j(['sh', 'hp']), r => {
          const v = mean3(S.torso, r.ie); return Number.isNaN(v) ? null : R(v <= K.torsoMax, r);
        }),
        C('heels', W.oth, 'Talones firmes', 'Talones levantados', 'Mantén los talones en el piso', j(['heel', 'toe', 'an']), r => {
          const a = mean3(S.footDelta, r.i0), b = mean3(S.footDelta, r.ie);
          return Number.isNaN(a) || Number.isNaN(b) ? null : R(b - a <= K.heelLift, r);
        }),
        ...(viewFront ? [C('knees', W.safe, 'Rodillas alineadas', 'Rodillas hacia dentro', 'Empuja las rodillas hacia afuera', [25, 26, 27, 28], r => {
          const p = pts[r.ie]; if (!p || !usable(p[25], p[26], p[27], p[28])) return null;
          const ad = Math.abs(p[27].x - p[28].x); if (ad < 0.02) return null;
          return R(Math.abs(p[25].x - p[26].x) / ad >= K.valgusRatio, r);
        })] : []),
        C('tempo', W.oth, 'Bajada controlada', 'Bajas muy rápido', 'Baja contando dos segundos', j(['hp', 'kn']), tempoDown(K.tempoDown)),
        C('lockout', W.oth, 'Extensión completa', 'Sin extender arriba', 'Termina de pararte por completo', j(['hp', 'kn', 'an']), r => {
          const v = Math.max(at(S.knee, r.i0) || 0, at(S.knee, r.i1) || 0); return v ? R(v >= K.lockout, r, r.i1) : null;
        })
      ];
      break;
    }
    case 'leg-press': {
      const K = T['leg-press'];
      defs = [
        C('depth', W.rom, 'Buena profundidad', 'Poca profundidad', 'Baja hasta 90° en la rodilla', j(['hp', 'kn', 'an']), r => {
          const g = rngOf('knee', r); return g ? R(g.min <= K.kneeDepth, r) : null;
        }),
        C('lock', W.safe, 'Rodillas sin bloquear', 'Rodillas bloqueadas', 'Frena antes de estirar del todo', j(['hp', 'kn', 'an']), r => {
          const g = rngOf('knee', r); return g ? R(g.max <= K.lockoutMax, r, g.imax) : null;
        }),
        C('tempo', W.oth, 'Bajada controlada', 'Bajas muy rápido', 'Baja contando dos segundos', j(['hp', 'kn']), tempoDown(K.tempoDown))
      ];
      break;
    }
    case 'lunge': {
      const K = T.lunge;
      // pierna delantera = la de tobillo más lejos de la cadera en horizontal
      const front = r => {
        const p = pts[r.ie]; if (!p) return side;
        return Math.abs(p[27].x - p[23].x) * (p[27].v + p[23].v) > Math.abs(p[28].x - p[24].x) * (p[28].v + p[24].v) ? 0 : 1;
      };
      const frontKnee = r => {
        const s = front(r); let a = 0, c = 0;
        for (let i = r.ie - 1; i <= r.ie + 1; i++) {
          const p = pts[i]; if (!p) continue;
          const H = J(p, 'hp', s), Kn = J(p, 'kn', s), A = J(p, 'an', s);
          if (usable(H, Kn, A)) { a += angleAt(H, Kn, A); c++; }
        }
        return c ? { v: a / c, s } : null;
      };
      defs = [
        C('depth', W.rom, 'Rodilla a 90°', 'Rodilla fuera de rango', 'Baja hasta 90° en la rodilla', j(['hp', 'kn', 'an']), r => {
          const f = frontKnee(r); if (!f) return null;
          const jj = ['hp', 'kn', 'an'].map(nm => IDX[nm][f.s]);
          if (f.v > K.kneeMax) return R(false, r, null, { label: 'Poca profundidad', fix: 'Baja hasta 90° en la rodilla', joints: jj });
          if (f.v < K.kneeMin) return R(false, r, null, { label: 'Rodilla muy cerrada', fix: 'No bajes tanto: rodilla a 90°', joints: jj });
          return R(true, r);
        }),
        C('torso', W.oth, 'Torso erguido', 'Torso inclinado', 'Pecho arriba, espalda recta', j(['sh', 'hp']), r => {
          const v = mean3(S.torso, r.ie); return Number.isNaN(v) ? null : R(v <= K.torsoMax, r);
        }),
        C('tempo', W.oth, 'Bajada controlada', 'Bajas muy rápido', 'Baja contando dos segundos', j(['hp', 'kn']), tempoDown(K.tempoDown))
      ];
      break;
    }
    case 'hinge': {
      const K = T.hinge;
      defs = [
        C('knees', W.oth, 'Rodillas casi fijas', 'Doblas mucho rodillas', 'Menos rodillas, cadera hacia atrás', j(['hp', 'kn', 'an']), r => {
          const g = rngOf('knee', r); return g ? R(g.min >= K.kneeMin, r, g.imin) : null;
        }),
        C('hips', W.rom, 'Cadera hacia atrás', 'Poca bisagra de cadera', 'Empuja la cadera hacia atrás', j(['sh', 'hp', 'kn']), r => {
          const g = rngOf('hip', r); return g ? R(g.min <= K.hipMax, r, g.imin) : null;
        }),
        C('bar', W.safe, 'Barra pegada al cuerpo', 'Barra lejos del cuerpo', 'Pega la barra a las piernas', j(['wr', 'an']), r => {
          const w = P(r.ie, 'wr'), a = P(r.ie, 'an');
          return usable(w, a) ? R(Math.abs(w.x - a.x) <= K.wristAnkleDx, r) : null;
        }),
        C('neck', W.safe, 'Cuello neutro', 'Cuello doblado', 'Mira al piso, cuello alineado', j(['ear', 'sh', 'hp']), r => {
          const v = mean3(S.neck, r.ie); return Number.isNaN(v) ? null : R(v >= K.neckMin, r);
        })
      ];
      break;
    }
    case 'row': {
      const K = T.row;
      defs = [
        C('range', W.rom, 'Buen rango de codo', 'Rango incompleto', 'Jala hasta que el codo pase la espalda', j(['sh', 'el', 'wr']), r => {
          const g = rngOf('elbow', r); if (!g) return null;
          if (g.max < K.elbowStart) return R(false, r, g.imax, { label: 'No estiras completo', fix: 'Estira del todo los brazos' });
          return R(g.min <= K.elbowPeak, r, g.imin);
        }),
        C('torso', W.safe, 'Torso estable', 'Torso se balancea', 'Mantén el torso quieto', j(['sh', 'hp']), swing('torso', K.torsoVar)),
        ...(opts.exerciseId === 'barbell-row' ? [C('lean', W.oth, 'Inclinación correcta', 'Inclinación incorrecta', 'Inclina el torso unos 45°', j(['sh', 'hp']), r => {
          const m = mean3(S.torso, r.i0 + Math.round((r.ie - r.i0) / 2)); return Number.isNaN(m) ? null : R(m >= K.leanMin && m <= K.leanMax, r);
        })] : [])
      ];
      break;
    }
    case 'pushup': {
      const K = T.pushup;
      defs = [
        C('range', W.rom, 'Buen rango de codo', 'Rango incompleto', 'Baja el pecho, estira arriba', j(['sh', 'el', 'wr']), r => {
          const g = rngOf('elbow', r); if (!g) return null;
          if (g.min > K.elbowBottom) return R(false, r, g.imin, { label: 'No bajas lo suficiente', fix: 'Baja hasta casi tocar el piso' });
          if (g.max < K.elbowTop) return R(false, r, g.imax, { label: 'No estiras arriba', fix: 'Estira los brazos arriba' });
          return R(true, r, g.imin);
        }),
        C('line', W.safe, 'Cuerpo en línea', 'Cuerpo sin línea recta', 'Aprieta abdomen y glúteos', j(['sh', 'hp', 'an']), r => {
          const g = rngOf('body', r); if (!g) return null;
          if (g.min >= K.bodyMin) return R(true, r, g.imin);
          const sag = (at(S.hipDev, g.imin) || 0) > 0;
          return R(false, r, g.imin, sag
            ? { label: 'Cadera caída', fix: 'Sube la cadera, aprieta abdomen' }
            : { label: 'Cadera muy alta', fix: 'Baja la cadera, cuerpo recto' });
        })
      ];
      break;
    }
    case 'bench': {
      const K = T.bench;
      defs = [
        C('range', W.rom, 'Buen rango de codo', 'Rango incompleto', 'Baja hasta tocar el pecho, estira arriba', j(['sh', 'el', 'wr']), r => {
          const g = rngOf('elbow', r); if (!g) return null;
          if (g.min > K.elbowBottom) return R(false, r, g.imin, { label: 'No bajas lo suficiente', fix: 'Baja hasta rozar el pecho' });
          if (g.max < K.elbowTop) return R(false, r, g.imax, { label: 'No estiras arriba', fix: 'Estira los brazos arriba' });
          return R(true, r, g.imin);
        }),
        C('tempo', W.oth, 'Bajada controlada', 'Bajas muy rápido', 'Baja contando uno o dos', j(['sh', 'el', 'wr']), tempoDown(K.tempoDown))
      ];
      break;
    }
    case 'shoulder-press': {
      const K = T['shoulder-press'];
      defs = [
        C('range', W.rom, 'Buen rango de codo', 'Rango incompleto', 'Baja a 90° y estira arriba', j(['sh', 'el', 'wr']), r => {
          const g = rngOf('elbow', r); if (!g) return null;
          if (g.min > K.elbowBottom) return R(false, r, g.imin, { label: 'No bajas lo suficiente', fix: 'Baja hasta 90° en el codo' });
          if (g.max < K.elbowTop) return R(false, r, g.imax, { label: 'No estiras arriba', fix: 'Estira los brazos arriba' });
          return R(true, r, g.imax);
        }),
        C('arch', W.safe, 'Sin arquear espalda', 'Espalda arqueada', 'Aprieta abdomen, costillas abajo', j(['sh', 'hp']), swing('torso', K.torsoVar))
      ];
      break;
    }
    case 'pulldown': case 'pullup': {
      const K = T[key];
      defs = [
        C('range', W.rom, 'Buen rango de codo', 'Rango incompleto', 'Jala hasta el pecho, estira abajo', j(['sh', 'el', 'wr']), r => {
          const g = rngOf('elbow', r); if (!g) return null;
          if (g.max < K.elbowStart) return R(false, r, g.imax, { label: 'No estiras completo', fix: 'Estira del todo los brazos' });
          if (g.min > K.elbowPeak) return R(false, r, g.imin, { label: 'No jalas lo suficiente', fix: 'Jala hasta el pecho' });
          return R(true, r, g.imin);
        }),
        C('swing', W.oth, 'Sin balanceo', 'Te balanceas', 'Mantén el torso quieto', j(['sh', 'hp']), swing('torso', K.torsoVar))
      ];
      break;
    }
    case 'curl': {
      const K = T.curl;
      defs = [
        C('range', W.rom, 'Buen rango de codo', 'Rango incompleto', 'Estira abajo, sube hasta el hombro', j(['sh', 'el', 'wr']), r => {
          const g = rngOf('elbow', r); if (!g) return null;
          if (g.max < K.elbowStart) return R(false, r, g.imax, { label: 'No estiras abajo', fix: 'Estira del todo el brazo' });
          if (g.min > K.elbowPeak) return R(false, r, g.imin, { label: 'No subes lo suficiente', fix: 'Sube hasta el hombro' });
          return R(true, r, g.imin);
        }),
        C('elbow', W.rom, 'Codo fijo', 'Codo se mueve', 'Pega el codo al costado', j(['sh', 'el']), swing('shAng', K.shoulderVar)),
        C('swing', W.oth, 'Sin balanceo', 'Te balanceas', 'Mantén el torso quieto', j(['sh', 'hp']), swing('torso', K.torsoVar))
      ];
      break;
    }
    case 'triceps': {
      const K = T.triceps;
      defs = [
        C('ext', W.rom, 'Extensión completa', 'Sin extender completo', 'Estira los brazos hasta abajo', j(['sh', 'el', 'wr']), r => {
          const g = rngOf('elbow', r); return g ? R(g.max >= K.elbowExt, r, g.imax) : null;
        }),
        C('elbow', W.rom, 'Codo pegado', 'Codo se despega', 'Pega los codos a las costillas', j(['sh', 'el']), swing('shAng', K.shoulderVar))
      ];
      break;
    }
    case 'lateral-raise': {
      const K = T['lateral-raise'];
      defs = [
        C('height', W.rom, 'Altura correcta', 'Altura incorrecta', 'Sube hasta la altura del hombro', j(['hp', 'sh', 'el']), r => {
          const g = rngOf('shAng', r); if (!g) return null;
          if (g.max > K.tooHigh) return R(false, r, g.imax, { label: 'Subes demasiado', fix: 'No subas más del hombro' });
          if (g.max < K.peakMin) return R(false, r, g.imax, { label: 'Subes poco', fix: 'Sube hasta la altura del hombro' });
          return R(true, r, g.imax);
        }),
        C('swing', W.oth, 'Sin balanceo', 'Te balanceas', 'Mantén el torso quieto', j(['sh', 'hp']), swing('torso', K.torsoVar))
      ];
      break;
    }
    case 'knee-ext': {
      const K = T['knee-ext'];
      defs = [
        C('range', W.rom, 'Rango completo', 'Rango corto', 'Estira la pierna por completo', j(['hp', 'kn', 'an']), r => {
          const g = rngOf('knee', r); return g ? R(g.max >= K.kneeTop, r, g.imax) : null;
        }),
        C('tempo', W.oth, 'Regreso controlado', 'Regresas muy rápido', 'Regresa lento, cuenta dos', j(['hp', 'kn', 'an']), tempoRet(K.tempoReturn))
      ];
      break;
    }
    case 'knee-flex': {
      const K = T['knee-flex'];
      defs = [
        C('range', W.rom, 'Rango completo', 'Rango corto', 'Flexiona más la rodilla', j(['hp', 'kn', 'an']), r => {
          const g = rngOf('knee', r); return g ? R(g.min <= K.kneeBottom, r, g.imin) : null;
        }),
        C('tempo', W.oth, 'Regreso controlado', 'Regresas muy rápido', 'Regresa lento, cuenta dos', j(['hp', 'kn', 'an']), tempoRet(K.tempoReturn))
      ];
      break;
    }
    case 'bridge': {
      const K = T.bridge;
      defs = [
        C('ext', W.rom, 'Cadera arriba completa', 'Cadera sin subir', 'Sube hasta línea recta rodilla-hombro', j(['sh', 'hp', 'kn']), r => {
          const g = rngOf('hip', r); return g ? R(g.max >= K.hipTop, r, g.imax) : null;
        }),
        C('hold', W.oth, 'Pausa arriba', 'Sin pausa arriba', 'Mantén arriba un segundo', j(['sh', 'hp', 'kn']), r => {
          const g = rngOf('hip', r); if (!g) return null;
          const thr = g.max - K.holdSlack;
          let a = g.imax, b = g.imax;
          while (a > r.i0 && S.hip[a - 1] >= thr) a--;
          while (b < r.i1 && S.hip[b + 1] >= thr) b++;
          return R(tt(b) - tt(a) >= K.holdSec, r, g.imax);
        })
      ];
      break;
    }
    default:
      return result([visCheck, { id: 'reps', ok: false, label: 'Ejercicio sin análisis', fix: '', times: [], joints: [], weight: 0 }]);
  }

  // ---- 6) agregación ----
  const repOk = reps.map(() => true);
  let num = 0, den = 0;
  const checks = [visCheck];
  for (const d of defs) {
    const res = reps.map(r => d.test(r));
    const meas = res.filter(Boolean);
    if (!meas.length) continue;
    res.forEach((x, k) => { if (x && !x.pass) repOk[k] = false; });
    const fails = meas.filter(x => !x.pass);
    const frac = (meas.length - fails.length) / meas.length;
    const ok = frac >= T.passFraction;
    const first = fails[0];
    const joints = new Set(d.joints);
    if (!ok) fails.forEach(f => (f.joints || []).forEach(q => joints.add(q)));
    num += d.w * frac; den += d.w;
    checks.push({
      id: d.id, ok,
      label: ok ? d.ok : (first && first.label) || d.bad,
      fix: ok ? '' : (first && first.fix) || d.fix,
      times: fails.map(f => f.t),
      joints: [...joints],
      weight: d.w
    });
  }
  checks.push(...cameraChecks);
  return {
    reps: reps.length,
    score: den ? Math.round(num / den * 100) : 0,
    checks,
    perRep: reps.map((r, k) => ({ t0: r.t0, t1: r.t1, ok: repOk[k] }))
  };
}
