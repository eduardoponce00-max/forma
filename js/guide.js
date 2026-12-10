import { h, icon, speak, haptic } from './ui.js';
import { bindAspect, setAspect } from './motion.js';

/* Visor de guía: fotos reales + esqueleto animado + anotaciones paso a paso.
   guideViewer(exercise, {mode:'move'|'steps', autoplay}) → {el, play, pause, setStep, setMode, destroy, ready, hasSteps, steps} */

const HOLD_A = 0.6;
const HOLD_B = 0.4;
const ease = (u) => (u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2);
const fmt = (n) => (Math.round(n * 10) / 10).toString().replace(/\.0$/, '');
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const NS = 'http://www.w3.org/2000/svg';
const MIN_V = 0.3;

/* ---------- datos ---------- */
// Preferido: data/guide/<id>.json = {w,h,A,B,steps} (carga perezosa, DATA_SPEC §4).
// Respaldo: módulos antiguos POSES/GUIDES (si existen).
const guideCache = new Map();
let legacyP = null;
function loadLegacy() {
  if (!legacyP) {
    const tryImp = async (p, k) => { try { const m = await import(p); return m[k] || null; } catch (e) { return null; } };
    legacyP = Promise.all([tryImp('./data/poses.js', 'POSES'), tryImp('./data/guides.js', 'GUIDES')])
      .then(([POSES, GUIDES]) => ({ POSES, GUIDES }));
  }
  return legacyP;
}
// → {w, h, A, B, steps} | null
function loadGuide(exercise) {
  const id = exercise.id;
  if (guideCache.has(id)) return guideCache.get(id);
  const imgs = exercise.img || [];
  const p = (async () => {
    if (exercise.guide !== false) {
      try {
        const res = await fetch(new URL('../data/guide/' + id + '.json', import.meta.url));
        if (res.ok) {
          const j = await res.json();
          if (j && Array.isArray(j.A) && Array.isArray(j.B) && j.w > 0 && j.h > 0) {
            return { w: j.w, h: j.h, A: j.A, B: j.B, steps: Array.isArray(j.steps) ? j.steps : [] };
          }
        }
      } catch (e) { /* sin JSON: respaldo */ }
    }
    const { POSES, GUIDES } = await loadLegacy();
    const pa = POSES && POSES[imgs[0]];
    const pb = POSES && POSES[imgs[1] || imgs[0]];
    if (pa && pb && pa.lm && pb.lm) {
      const g = GUIDES && GUIDES[id];
      return { w: pa.w, h: pa.h, A: pa.lm, B: pb.lm, steps: g && Array.isArray(g.steps) ? g.steps : [] };
    }
    return null;
  })();
  guideCache.set(id, p);
  return p;
}

/* ---------- CSS inyectado ---------- */
function injectCss() {
  if (document.getElementById('guide-css')) return;
  const st = document.createElement('style');
  st.id = 'guide-css';
  st.textContent = `
.gd-svg{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;overflow:hidden}
.gd-svg text{font-family:var(--font,-apple-system,system-ui,sans-serif)}
.gd-skel{transition:opacity .3s var(--ease)}
.gd-steps .gd-skel{opacity:.55}
.gd-draw{stroke-dasharray:1 2;stroke-dashoffset:0;animation:gd-draw .7s var(--ease) both}
@keyframes gd-draw{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}
.gd-fade{animation:gd-fade .5s ease .25s both}
@keyframes gd-fade{from{opacity:0}to{opacity:1}}
.gd-pop{transform-box:fill-box;transform-origin:center;animation:gd-pop .45s var(--ease) .1s both}
@keyframes gd-pop{from{opacity:0;transform:scale(.6)}to{opacity:1;transform:none}}
.gd-pulse{transform-box:fill-box;transform-origin:center;animation:gd-pulse 1.5s ease-out infinite}
@keyframes gd-pulse{0%{transform:scale(.8);opacity:.95}70%{transform:scale(1.5);opacity:0}100%{transform:scale(1.5);opacity:0}}
.gd-bar{display:none;position:absolute;left:0;right:0;bottom:0;height:116px;padding:10px 12px 8px;background:#111;color:#fff;z-index:3}
.gd-steps .gd-bar{display:block}
/* Steps mode: the step bar sits BELOW the photo so it never hides the body/angles.
   Foto completa (contain); la barra suma 116px al alto del visor. */
.gd-steps .mv-stage{bottom:116px}
.mv.gd-steps:not(.mv-hero):not(.compact){box-sizing:content-box;padding-bottom:116px}
.mv-hero.gd-steps{height:calc(clamp(200px, calc(min(100vw, 560px) / var(--ar, 1.5) + var(--safe-t)), 62vh) + 116px)}
.mv.compact.gd-steps{height:296px}
.gd-steps .mv-pill,.gd-steps .mv-ctrls,.gd-steps .mv-play,.gd-steps .mv-shade{display:none}
.gd-row1{display:flex;align-items:center;gap:12px;padding:0 4px;min-height:40px}
.gd-num{flex:none;width:32px;height:32px;border-radius:50%;display:flex;align-items:center;justify-content:center;font:700 17px/1 var(--font);background:var(--c-ok);color:#000;transition:background .25s}
.gd-num.avoid{background:var(--c-bad);color:#fff}
.gd-text{flex:1;font:600 17px/22px var(--font);color:#fff;min-width:0;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}
.gd-time{flex:none;display:none;flex-direction:column;padding:3px 10px;border-radius:12px;background:rgba(255,255,255,.14);font:600 12px/15px var(--font);color:#fff;font-variant-numeric:tabular-nums;white-space:nowrap}
.gd-time.on{display:flex}
.gd-slow{width:44px;height:44px;margin-left:2px}
.gd-slow.on{background:#fff;color:#000}
.gd-row2{display:flex;align-items:center;gap:0;margin-top:2px}
.gd-nav{flex:none;width:48px;height:48px;display:flex;align-items:center;justify-content:center;color:#fff;border-radius:50%;transition:transform .2s var(--ease),opacity .2s}
.gd-nav:active{transform:scale(.88)}
.gd-nav[disabled]{opacity:.3}
.gd-dots{flex:1;display:flex;align-items:center;justify-content:center;gap:6px;min-width:0}
.gd-dots i{display:block;width:7px;height:7px;border-radius:4px;background:rgba(255,255,255,.35);transition:all .3s var(--ease)}
.gd-dots i.on{width:22px;background:#fff}
.gd-dots i.avoid.on{background:var(--c-bad)}
.gd-guide{flex:none;height:48px;padding:0 14px;margin-left:2px;border-radius:999px;display:inline-flex;align-items:center;gap:6px;background:#fff;color:#000;font:600 15px/18px var(--font);transition:transform .2s var(--ease)}
.gd-guide:active{transform:scale(.95)}
@media (prefers-reduced-motion:reduce){.gd-draw,.gd-fade,.gd-pop,.gd-pulse{animation:none}}
`;
  document.head.appendChild(st);
}

/* ---------- SVG helpers ---------- */
function S(tag, attrs, ...kids) {
  const e = document.createElementNS(NS, tag);
  if (attrs) for (const k in attrs) if (attrs[k] != null) e.setAttribute(k, attrs[k]);
  kids.forEach((c) => c && e.appendChild(c));
  return e;
}
const setA = (e, o) => { for (const k in o) e.setAttribute(k, typeof o[k] === 'number' ? +o[k].toFixed(2) : o[k]); };
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const DARK = 'rgba(0,0,0,.45)';

const JI = {
  nose: [0, 0], ear: [7, 1], shoulder: [11, 1], elbow: [13, 1], wrist: [15, 1],
  hip: [23, 1], knee: [25, 1], ankle: [27, 1], heel: [29, 1], toe: [31, 1],
};

export function guideViewer(exercise, { mode = 'move', autoplay = true } = {}) {
  injectCss();
  const tempo = Array.isArray(exercise.tempo) ? exercise.tempo : [2, 1];
  const phase = Array.isArray(exercise.phase) ? exercise.phase : ['Baja', 'Sube'];
  const imgs = exercise.img || [];
  const reduced = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const frontCam = exercise.camera === 'front';

  /* --- DOM base (igual que motionViewer) --- */
  const mkImg = (src, cls) => h('img', { class: 'mv-img ' + cls, src: src || '', alt: '', draggable: 'false', decoding: 'async' });
  const imgA = mkImg(imgs[0], 'mv-a');
  const imgB = mkImg(imgs[1] || imgs[0], 'mv-b');
  const stage = h('div', { class: 'mv-stage' }, imgA, imgB);

  const phaseName = h('span', { class: 'mv-phase' });
  const phaseTime = h('span', { class: 'mv-time' });
  const bar = h('i', { class: 'mv-bar-fill' });
  const pill = h('div', { class: 'mv-pill' },
    h('div', { class: 'mv-pill-row' }, phaseName, phaseTime),
    h('div', { class: 'mv-bar' }, bar));
  const speedBtn = h('button', { class: 'mv-btn', 'aria-label': 'Más lento', type: 'button' }, icon('turtle', 20), h('span', null, '0.5×'));
  const freezeBtn = h('button', { class: 'mv-btn mv-ab', 'aria-label': 'Congelar posición', type: 'button' }, 'A|B');
  const ctrls = h('div', { class: 'mv-ctrls' }, speedBtn, freezeBtn);
  const playIcon = h('div', { class: 'mv-play' }, icon('play', 30));
  const barEl = h('div', { class: 'gd-bar' });
  // Copia desenfocada y oscurecida de la foto: rellena la caja sin barras negras.
  const bgImg = h('img', { class: 'mv-bg', src: imgs[0] || '', alt: '', draggable: 'false', decoding: 'async', 'aria-hidden': 'true' });
  const el = h('div', { class: 'mv gd' }, bgImg, stage, h('div', { class: 'mv-shade' }), pill, ctrls, playIcon, barEl);

  imgs.forEach((src) => { const im = new Image(); im.src = src; });
  [imgA, imgB, bgImg].forEach((im) => im.addEventListener('error', () => { im.style.visibility = 'hidden'; }));
  bindAspect(el, imgA);

  /* --- estado --- */
  let playing = false;
  let visible = true;
  let frozen = null;
  let speed = 1;
  let t = 0;
  let last = 0;
  let raf = 0;
  let lastLabel = '';
  let curP = 0;
  let tween = null;
  let curMode = 'move';
  let stepI = 0;
  let destroyed = false;
  let poseA = null;
  let poseB = null;
  let steps = [];
  let W = 1; let H = 1;
  let cw = 0; let ch = 0; let u = 1;
  let side = 0;
  let svg = null; let skelG = null; let annG = null;
  let skelUpdate = null;
  let annItems = [];
  let guiding = false;
  let guideTimer = 0;
  let guideId = 0;
  const segs = () => [HOLD_A, tempo[0], HOLD_B, tempo[1]];

  const api = { el, steps, hasSteps: false, hasPoses: false };

  /* ---------- geometría ---------- */
  function jidx(name, sd) {
    const j = JI[name];
    if (!j) return -1;
    return j[1] ? j[0] + (sd == null ? side : sd) : j[0];
  }
  function ptIdx(idx, p) {
    if (!poseA) return null;
    const a = poseA.lm[idx]; const b = poseB.lm[idx];
    if (!a || !b) return null;
    const v = a[2] + (b[2] - a[2]) * p;
    if (v < MIN_V) return null;
    return { x: (a[0] + (b[0] - a[0]) * p) * W, y: (a[1] + (b[1] - a[1]) * p) * H };
  }
  const P = (name, p, sd) => { const i = jidx(name, sd); return i < 0 ? null : ptIdx(i, p); };

  // Región visible (en unidades de la foto): con "meet" la foto cabe entera y la caja
  // puede sobrar a los lados; las etiquetas se limitan a la caja.
  function visRect() {
    const vw = cw ? cw * u : W; const vh = ch ? ch * u : H;
    const x0 = (W - vw) / 2; const y0 = (H - vh) / 2;
    return { x0, y0, x1: x0 + vw, y1: y0 + vh };
  }

  // u = unidades de la foto por píxel de pantalla (contain): trazos y textos se
  // dimensionan en px reales, no dependen del tamaño de la foto.
  function measure() {
    cw = stage.clientWidth; ch = stage.clientHeight;
    u = cw && ch ? 1 / Math.min(cw / W, ch / H) : 1;
  }

  /* ---------- etiqueta (píldora) ---------- */
  function mkLabel(text) {
    const rect = S('rect', { fill: 'rgba(0,0,0,.6)' });
    const tx = S('text', { fill: '#fff', 'font-weight': 600, 'text-anchor': 'middle' });
    tx.textContent = text;
    const g = S('g', { class: 'gd-pop' }, rect, tx);
    // Texto de 14 px reales en pantalla (≥ 13): todo se escala por u.
    const wpx = String(text).length * 8.2 + 24;
    return {
      g,
      size: () => ({ w: wpx * u, h: 28 * u }),
      place(x, y) {
        const w = wpx * u; const hh = 28 * u; const v = visRect(); const m = 6 * u;
        const lo = v.x0 + w / 2 + m; const hi = v.x1 - w / 2 - m;
        const cx = lo > hi ? (v.x0 + v.x1) / 2 : clamp(x, lo, hi);
        const ly = v.y0 + hh / 2 + m; const hy = v.y1 - hh / 2 - m;
        const cy = ly > hy ? (v.y0 + v.y1) / 2 : clamp(y, ly, hy);
        setA(rect, { x: cx - w / 2, y: cy - hh / 2, width: w, height: hh, rx: hh / 2 });
        setA(tx, { x: cx, y: cy, 'font-size': 14 * u, dy: '.35em' });
      },
    };
  }

  /* segmento con contorno oscuro */
  function mkSeg(g, { w = 3.5, color = 'currentColor', dash = null, op = 1, under = true, cls = '' }) {
    const ul = under ? S('line', { stroke: DARK, 'stroke-linecap': 'round', class: cls }) : null;
    const ol = S('line', { stroke: color, 'stroke-linecap': 'round', opacity: op, class: cls });
    if (ul) g.appendChild(ul);
    g.appendChild(ol);
    return {
      set(a, b) {
        const o = { x1: a.x, y1: a.y, x2: b.x, y2: b.y, 'stroke-width': w * u };
        if (dash) o['stroke-dasharray'] = (dash[0] * u).toFixed(1) + ' ' + (dash[1] * u).toFixed(1);
        setA(ol, o);
        if (ul) { const o2 = Object.assign({}, o, { 'stroke-width': (w + 2) * u }); delete o2['stroke-dasharray']; if (dash) o2['stroke-dasharray'] = o['stroke-dasharray']; setA(ul, o2); }
      },
    };
  }

  function arcGeom(V, a, b, r) {
    const ta = Math.atan2(a.y - V.y, a.x - V.x);
    const tb = Math.atan2(b.y - V.y, b.x - V.x);
    let d = tb - ta;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    const sx = V.x + r * Math.cos(ta); const sy = V.y + r * Math.sin(ta);
    const ex = V.x + r * Math.cos(tb); const ey = V.y + r * Math.sin(tb);
    const sw = d > 0 ? 1 : 0;
    const f = (n) => n.toFixed(2);
    const arc = 'A' + f(r) + ' ' + f(r) + ' 0 0 ' + sw + ' ' + f(ex) + ' ' + f(ey);
    return {
      d: 'M' + f(sx) + ' ' + f(sy) + ' ' + arc,
      wedge: 'M' + f(V.x) + ' ' + f(V.y) + ' L' + f(sx) + ' ' + f(sy) + ' ' + arc + ' Z',
      mid: ta + d / 2,
    };
  }

  /* posición de píldora junto a un arco: sobre la bisectriz, sin tapar el arco */
  function labelAlong(lb, V, mid, r) {
    const s = lb.size();
    const c = Math.cos(mid); const sn = Math.sin(mid);
    const dd = r + 12 * u + Math.abs(c) * s.w / 2 + Math.abs(sn) * s.h / 2;
    lb.place(V.x + c * dd, V.y + sn * dd);
  }

  /* ---------- anotaciones ---------- */
  // cada builder → {nodes:[...], layout(p)} ; sd = lado (0/1) o undefined
  function bAngle(def, sd) {
    const g = S('g', { class: 'gd-fade' });
    const wedge = S('path', { fill: 'currentColor', 'fill-opacity': 0.2, stroke: 'none' });
    const l1 = mkSeg(g, { w: 3.5, op: 0.9 }); const l2 = mkSeg(g, { w: 3.5, op: 0.9 });
    const arcU = S('path', { fill: 'none', stroke: DARK, 'stroke-linecap': 'round', pathLength: 1, class: 'gd-draw' });
    const arc = S('path', { fill: 'none', stroke: 'currentColor', 'stroke-linecap': 'round', pathLength: 1, class: 'gd-draw' });
    const dot = S('circle', { fill: '#fff', stroke: DARK });
    const lb = mkLabel(def.label || '');
    g.insertBefore(wedge, g.firstChild);
    g.append(arcU, arc, dot, lb.g);
    return {
      node: g,
      layout(p) {
        const V = P(def.v, p, sd); const a = P(def.a, p, sd); const b = P(def.b, p, sd);
        if (!V || !a || !b) { g.style.display = 'none'; return; }
        g.style.display = '';
        const r = Math.min(0.13 * H, 0.75 * Math.min(dist(V, a), dist(V, b)));
        const ag = arcGeom(V, a, b, r);
        l1.set(V, a); l2.set(V, b);
        wedge.setAttribute('d', ag.wedge);
        arcU.setAttribute('d', ag.d); arc.setAttribute('d', ag.d);
        arcU.setAttribute('stroke-width', 6 * u); arc.setAttribute('stroke-width', 3.5 * u);
        setA(dot, { cx: V.x, cy: V.y, r: 4 * u, 'stroke-width': 1.5 * u });
        if (def.label) labelAlong(lb, V, ag.mid, r);
      },
    };
  }

  function bIncline(def, sd) {
    const g = S('g', { class: 'gd-fade' });
    const wedge = S('path', { fill: 'currentColor', 'fill-opacity': 0.2, stroke: 'none' });
    const ref = mkSeg(g, { w: 3, color: '#fff', dash: [8, 6], op: 0.85 });
    const seg = mkSeg(g, { w: 3.5, op: 0.95 });
    const arcU = S('path', { fill: 'none', stroke: DARK, 'stroke-linecap': 'round', pathLength: 1, class: 'gd-draw' });
    const arc = S('path', { fill: 'none', stroke: 'currentColor', 'stroke-linecap': 'round', pathLength: 1, class: 'gd-draw' });
    const dot = S('circle', { fill: '#fff', stroke: DARK });
    const lb = mkLabel(def.label || '');
    g.insertBefore(wedge, g.firstChild);
    g.append(arcU, arc, dot, lb.g);
    return {
      node: g,
      layout(p) {
        const F = P(def.from, p, sd); const T = P(def.to, p, sd);
        if (!F || !T) { g.style.display = 'none'; return; }
        g.style.display = '';
        const len = Math.max(dist(F, T), 1);
        const L = Math.max(len, 0.22 * H);
        const horiz = def.ref === 'horizontal';
        const dir = horiz ? { x: (T.x - F.x) >= 0 ? 1 : -1, y: 0 } : { x: 0, y: (T.y - F.y) > 0 ? 1 : -1 };
        const R = { x: F.x + dir.x * L, y: F.y + dir.y * L };
        const r = Math.min(0.14 * H, 0.7 * len);
        const ag = arcGeom(F, R, T, r);
        ref.set(F, R); seg.set(F, T);
        wedge.setAttribute('d', ag.wedge);
        arcU.setAttribute('d', ag.d); arc.setAttribute('d', ag.d);
        arcU.setAttribute('stroke-width', 6 * u); arc.setAttribute('stroke-width', 3.5 * u);
        setA(dot, { cx: F.x, cy: F.y, r: 4 * u, 'stroke-width': 1.5 * u });
        if (def.label) labelAlong(lb, F, ag.mid, r);
      },
    };
  }

  function bMarker(def, sd) {
    const g = S('g');
    const pulse = S('circle', { fill: 'none', stroke: 'currentColor', class: 'gd-pulse' });
    const ringU = S('circle', { fill: 'none', stroke: DARK });
    const ring = S('circle', { fill: 'rgba(0,0,0,.15)', stroke: 'currentColor', class: 'gd-pop' });
    const dot = S('circle', { fill: 'currentColor', class: 'gd-pop' });
    const lb = mkLabel(def.label || '');
    g.append(pulse, ringU, ring, dot, lb.g);
    return {
      node: g,
      layout(p) {
        const c = P(def.at, p, sd);
        if (!c) { g.style.display = 'none'; return; }
        g.style.display = '';
        setA(pulse, { cx: c.x, cy: c.y, r: 14 * u, 'stroke-width': 2 * u });
        setA(ringU, { cx: c.x, cy: c.y, r: 14 * u, 'stroke-width': 5.5 * u });
        setA(ring, { cx: c.x, cy: c.y, r: 14 * u, 'stroke-width': 3 * u });
        setA(dot, { cx: c.x, cy: c.y, r: 3.5 * u });
        if (def.label) {
          const v = visRect();
          const dy = 32 * u;
          lb.place(c.x, c.y - dy < v.y0 + 20 * u ? c.y + dy : c.y - dy);
        }
      },
    };
  }

  function bLine(def, sd) {
    const g = S('g', { class: 'gd-fade' });
    const hl = S('line', { stroke: 'currentColor', 'stroke-opacity': 0.35, 'stroke-linecap': 'round' });
    const core = mkSeg(g, { w: 3, op: 0.95 });
    g.insertBefore(hl, g.firstChild);
    const lb = mkLabel(def.label || '');
    g.appendChild(lb.g);
    return {
      node: g,
      layout(p) {
        const a = P(def.a, p, sd); const b = P(def.b, p, sd);
        if (!a || !b) { g.style.display = 'none'; return; }
        g.style.display = '';
        setA(hl, { x1: a.x, y1: a.y, x2: b.x, y2: b.y, 'stroke-width': 14 * u });
        core.set(a, b);
        if (def.label) {
          const l = Math.max(dist(a, b), 1);
          let nx = -(b.y - a.y) / l; let ny = (b.x - a.x) / l;
          const off = 30 * u;
          const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
          // preferir el lado hacia arriba
          if (ny > 0) { nx = -nx; ny = -ny; }
          lb.place(m.x + nx * off, m.y + ny * off);
        }
      },
    };
  }

  function bAlign(def, sd) {
    const g = S('g', { class: 'gd-fade' });
    const ln = mkSeg(g, { w: 3, dash: [9, 7], op: 0.95 });
    const da = S('circle', { fill: 'currentColor', stroke: DARK });
    const db = S('circle', { fill: 'currentColor', stroke: DARK });
    const lb = mkLabel(def.label || '');
    g.append(da, db, lb.g);
    return {
      node: g,
      layout(p) {
        const a = P(def.a, p, sd); const b = P(def.b, p, sd);
        if (!a || !b) { g.style.display = 'none'; return; }
        g.style.display = '';
        const ext = 0.12 * H;
        let p1; let p2; let end;
        if (def.ref === 'vertical' || def.ref === 'horizontal') {
          const v = def.ref === 'vertical';
          const lo = v ? Math.min(a.y, b.y) : Math.min(a.x, b.x);
          const hi = v ? Math.max(a.y, b.y) : Math.max(a.x, b.x);
          if (v) { p1 = { x: a.x, y: lo - ext }; p2 = { x: a.x, y: hi + ext }; end = p1; }
          else { p1 = { x: lo - ext, y: a.y }; p2 = { x: hi + ext, y: a.y }; end = p2; }
        } else {
          const l = Math.max(dist(a, b), 1);
          const dx = (b.x - a.x) / l; const dy = (b.y - a.y) / l;
          p1 = { x: a.x - dx * ext, y: a.y - dy * ext };
          p2 = { x: b.x + dx * ext, y: b.y + dy * ext };
          end = p2;
        }
        ln.set(p1, p2);
        setA(da, { cx: a.x, cy: a.y, r: 5 * u, 'stroke-width': 1.5 * u });
        setA(db, { cx: b.x, cy: b.y, r: 5 * u, 'stroke-width': 1.5 * u });
        if (def.label) lb.place(end.x + (def.ref === 'vertical' ? 0 : 0), end.y + (def.ref === 'vertical' ? -16 * u : 0));
      },
    };
  }

  function bPath(def, sd, { faint = false, dot = false } = {}) {
    const g = S('g', { class: 'gd-fade', opacity: faint ? 0.4 : 1 });
    const under = S('path', { fill: 'none', stroke: 'rgba(0,0,0,.35)', 'stroke-linecap': 'round', pathLength: 1, class: faint ? '' : 'gd-draw' });
    const line = S('path', { fill: 'none', stroke: '#fff', 'stroke-linecap': 'round', pathLength: 1, class: faint ? '' : 'gd-draw' });
    const head = S('path', { fill: '#fff', stroke: 'rgba(0,0,0,.35)', 'stroke-linejoin': 'round' });
    const dotEl = dot ? S('circle', { fill: '#fff', stroke: DARK }) : null;
    const lb = !faint && def.label ? mkLabel(def.label) : null;
    g.append(under, line, head);
    if (dotEl) g.appendChild(dotEl);
    if (lb) g.appendChild(lb.g);
    let geo = null;
    return {
      node: g,
      layout(p) {
        let A = P(def.at, 0, sd); let B = P(def.at, 1, sd);
        if (!A || !B) { g.style.display = 'none'; return; }
        g.style.display = '';
        let len = dist(A, B);
        const minL = 0.06 * H;
        if (len < minL) {
          const m = { x: (A.x + B.x) / 2, y: (A.y + B.y) / 2 };
          let dx = len > 0.5 ? (B.x - A.x) / len : 0; let dy = len > 0.5 ? (B.y - A.y) / len : 1;
          A = { x: m.x - dx * minL / 2, y: m.y - dy * minL / 2 };
          B = { x: m.x + dx * minL / 2, y: m.y + dy * minL / 2 };
          len = minL;
        }
        const mid = { x: (A.x + B.x) / 2, y: (A.y + B.y) / 2 };
        let nx = -(B.y - A.y) / len; let ny = (B.x - A.x) / len;
        // curvar hacia afuera del cuerpo (lejos del centro hombro-cadera)
        const s1 = P('shoulder', 0.5, sd); const h1 = P('hip', 0.5, sd);
        const cen = s1 && h1 ? { x: (s1.x + h1.x) / 2, y: (s1.y + h1.y) / 2 } : { x: W / 2, y: H / 2 };
        const bulge = 0.22 * len;
        const c1 = { x: mid.x + nx * bulge, y: mid.y + ny * bulge };
        const c2 = { x: mid.x - nx * bulge, y: mid.y - ny * bulge };
        let sg = 1; let C = c1;
        if (dist(c2, cen) > dist(c1, cen)) { C = c2; sg = -1; }
        const tl = Math.max(Math.hypot(B.x - C.x, B.y - C.y), 1);
        const tx = (B.x - C.x) / tl; const ty = (B.y - C.y) / tl;
        const E = { x: B.x - tx * 10 * u, y: B.y - ty * 10 * u };
        const f = (q) => q.x.toFixed(2) + ' ' + q.y.toFixed(2);
        const d = 'M' + f(A) + ' Q' + f(C) + ' ' + f(E);
        under.setAttribute('d', d); line.setAttribute('d', d);
        under.setAttribute('stroke-width', 5 * u); line.setAttribute('stroke-width', 3 * u);
        const hl = 15 * u; const hw = 8 * u;
        const bx = B.x - tx * hl; const by = B.y - ty * hl;
        head.setAttribute('d', 'M' + f(B) + ' L' + (bx - ty * hw).toFixed(2) + ' ' + (by + tx * hw).toFixed(2) + ' L' + (bx + ty * hw).toFixed(2) + ' ' + (by - tx * hw).toFixed(2) + ' Z');
        head.setAttribute('stroke-width', 1 * u);
        geo = { A, C, B };
        if (lb) lb.place(mid.x + nx * sg * (0.5 * bulge + 26 * u), mid.y + ny * sg * (0.5 * bulge + 26 * u));
        this.dotAt(p);
      },
      dotAt(p) {
        if (!dotEl || !geo) return;
        const q = clamp(p, 0, 1); const iq = 1 - q;
        const x = iq * iq * geo.A.x + 2 * iq * q * geo.C.x + q * q * geo.B.x;
        const y = iq * iq * geo.A.y + 2 * iq * q * geo.C.y + q * q * geo.B.y;
        setA(dotEl, { cx: x, cy: y, r: 6 * u, 'stroke-width': 2 * u });
      },
    };
  }

  const BUILDERS = { angle: bAngle, incline: bIncline, marker: bMarker, line: bLine, align: bAlign, path: (d, s) => bPath(d, s, { dot: true }) };

  function clearAnn() { annItems = []; if (annG) annG.replaceChildren(); }

  function buildAnn(step) {
    clearAnn();
    if (!annG || !step) return;
    const col = step.kind === 'avoid' ? 'var(--c-bad)' : 'var(--c-ok)';
    (step.show || []).slice(0, 2).forEach((def, k) => {
      const fn = BUILDERS[def.type];
      if (!fn) return;
      const sides = def.side === 'both' ? [0, 1] : [undefined];
      sides.forEach((sd) => {
        const it = fn(def, sd);
        const g = S('g', { color: col });
        if (k) g.style.animationDelay = '.15s';
        g.appendChild(it.node);
        if (k) it.node.style.animationDelay = '.2s';
        annG.appendChild(g);
        annItems.push(it);
      });
    });
    layoutAnn(annP());
  }

  function buildFaintPaths() {
    clearAnn();
    if (!annG) return;
    const seen = new Set();
    steps.forEach((s) => {
      if (s.kind === 'avoid') return;
      (s.show || []).forEach((def) => {
        if (def.type !== 'path' || seen.has(def.at)) return;
        seen.add(def.at);
        const it = bPath(def, undefined, { faint: true });
        annG.appendChild(it.node);
        annItems.push(it);
      });
    });
    layoutAnn(0);
  }

  const frameOfStep = () => (curMode === 'steps' && steps[stepI] ? (steps[stepI].frame || 'A') : 'move');
  function annP() { const f = frameOfStep(); return f === 'move' ? curP : f === 'B' ? 1 : 0; }
  function layoutAnn(p) { annItems.forEach((it) => it.layout(p)); }

  /* ---------- esqueleto ---------- */
  function buildSkeleton() {
    skelG = S('g', { class: 'gd-skel' });
    const faint = [];
    const mkFaintLine = (i1, i2) => {
      const l = S('line', { stroke: 'rgba(255,255,255,.4)', 'stroke-linecap': 'round' });
      skelG.appendChild(l);
      faint.push({ l, i1, i2 });
    };
    mkFaintLine(11, 12); mkFaintLine(23, 24);
    const sides = frontCam ? [0, 1] : [side];
    const chains = [];
    const dots = [];
    sides.forEach((sd) => {
      const ix = (n) => jidx(n, sd);
      [[['ear', 'shoulder']], [['shoulder', 'elbow', 'wrist']], [['shoulder', 'hip', 'knee', 'ankle', 'toe']], [['ankle', 'heel']]].forEach(([names]) => {
        const under = S('path', { fill: 'none', stroke: DARK, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
        const over = S('path', { fill: 'none', stroke: '#fff', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
        skelG.append(under, over);
        chains.push({ under, over, idx: names.map(ix) });
      });
      ['ear', 'shoulder', 'elbow', 'wrist', 'hip', 'knee', 'ankle', 'toe'].forEach((n) => {
        const c = S('circle', { fill: '#fff', stroke: DARK });
        skelG.appendChild(c);
        dots.push({ c, i: ix(n) });
      });
    });
    const f = (q) => q.x.toFixed(1) + ' ' + q.y.toFixed(1);
    skelUpdate = (p) => {
      faint.forEach((o) => {
        const a = ptIdx(o.i1, p); const b = ptIdx(o.i2, p);
        if (!a || !b) { o.l.style.display = 'none'; return; }
        o.l.style.display = '';
        setA(o.l, { x1: a.x, y1: a.y, x2: b.x, y2: b.y, 'stroke-width': 3 * u });
      });
      chains.forEach((ch2) => {
        let d = ''; let pen = false;
        ch2.idx.forEach((i) => {
          const q = ptIdx(i, p);
          if (!q) { pen = false; return; }
          d += (pen ? ' L' : ' M') + f(q); pen = true;
        });
        ch2.under.setAttribute('d', d); ch2.over.setAttribute('d', d);
        ch2.under.setAttribute('stroke-width', 5 * u); ch2.over.setAttribute('stroke-width', 3 * u);
      });
      dots.forEach((o) => {
        const q = ptIdx(o.i, p);
        if (!q) { o.c.style.display = 'none'; return; }
        o.c.style.display = '';
        setA(o.c, { cx: q.x, cy: q.y, r: 4 * u, 'stroke-width': 1.5 * u });
      });
    };
  }

  /* ---------- dibujo / línea de tiempo ---------- */
  function setLabel(idx) {
    const toB = idx === 0 || idx === 1;
    const key = (toB ? 0 : 1) + ':' + speed;
    if (key === lastLabel) return;
    lastLabel = key;
    phaseName.textContent = phase[toB ? 0 : 1];
    phaseTime.textContent = fmt(tempo[toB ? 0 : 1] / speed) + ' s';
  }


  function draw(p, barP, idx) {
    curP = p;
    imgB.style.opacity = p;
    // Sin zoom ni encuadre: la foto completa siempre es visible y alineada con el SVG.
    bar.style.transform = 'scaleX(' + barP.toFixed(3) + ')';
    if (idx >= 0) setLabel(idx);
    if (skelUpdate) skelUpdate(p);
    if (annItems.length && curMode === 'steps' && frameOfStep() === 'move') {
      layoutAnn(p);
      annItems.forEach((it) => it.dotAt && it.dotAt(p));
    }
  }

  const timelineWanted = () => frameOfStep() === 'move';
  const running = () => !destroyed && visible && !document.hidden && (tween || (timelineWanted() && playing && !frozen));

  function frame(now) {
    raf = 0;
    if (!running()) return;
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (tween) {
      const k = Math.min(1, (now - tween.t0) / tween.dur);
      const p = tween.a + (tween.b - tween.a) * ease(k);
      draw(k >= 1 ? tween.b : p, 0, -1);
      if (k >= 1) tween = null;
    } else {
      t += dt * speed;
      const s = segs();
      const total = s[0] + s[1] + s[2] + s[3];
      t %= total;
      let acc = 0; let idx = 0;
      while (idx < 3 && t >= acc + s[idx]) { acc += s[idx]; idx++; }
      const uu = s[idx] ? (t - acc) / s[idx] : 1;
      if (idx === 0) draw(0, 0, 0);
      else if (idx === 1) draw(ease(uu), uu, 1);
      else if (idx === 2) draw(1, 0, 2);
      else draw(1 - ease(uu), uu, 3);
    }
    raf = requestAnimationFrame(frame);
  }

  function kick() {
    el.classList.toggle('paused', !playing && curMode === 'move');
    if (running() && !raf) { last = performance.now(); raf = requestAnimationFrame(frame); }
  }

  function goFrame(f) {
    if (f === 'move') {
      tween = null;
      t = curP > 0.5 ? HOLD_A + tempo[0] : 0;
    } else {
      const to = f === 'B' ? 1 : 0;
      if (Math.abs(curP - to) < 0.001) { tween = null; draw(to, 0, -1); }
      else tween = { a: curP, b: to, t0: performance.now(), dur: reduced ? 1 : 380 / speed };
    }
    kick();
  }

  function applyFrozen() {
    el.classList.toggle('frozen', !!frozen);
    freezeBtn.textContent = frozen || 'A|B';
    if (frozen) {
      draw(frozen === 'B' ? 1 : 0, 0, frozen === 'B' ? 2 : 0);
      t = frozen === 'B' ? HOLD_A + tempo[0] : 0;
    }
    kick();
  }

  /* ---------- errores del ejercicio como pasos "evita" ---------- */
  const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  function withErrors(base) {
    const out = base.slice();
    const seen = base.filter((s) => s.kind === 'avoid').flatMap((s) => [norm(s.t), norm((s.voice || '').replace(/^evita:?\s*/i, ''))]).filter(Boolean);
    (Array.isArray(exercise.errors) ? exercise.errors : []).forEach((err) => {
      const n = norm(err);
      if (!n || seen.some((x) => x === n || (n.length > 10 && x.length > 10 && (x.includes(n) || n.includes(x))))) return;
      seen.push(n);
      out.push({ t: err, voice: 'Evita: ' + err, frame: 'B', kind: 'avoid', show: [] });
    });
    return out;
  }

  /* ---------- barra de pasos ---------- */
  let numEl; let textEl; let dotsEl; let prevBtn; let nextBtn; let guideBtn; let timeEl; let slowBtn;
  const lc = (s) => (s ? s.charAt(0).toLowerCase() + s.slice(1) : s);
  const secs = (n) => fmt(n).replace('.', ',');
  const secWord = (n) => secs(n) + (n === 1 ? ' segundo' : ' segundos');
  // "Baja en 3 segundos… sube en 1 segundo" (respeta la velocidad: tortuga = el doble)
  const timingSpeech = () => phase[0] + ' en ' + secWord(tempo[0] / speed) + '… ' + lc(phase[1]) + ' en ' + secWord(tempo[1] / speed);
  const endp = (s) => (/[.!?…]$/.test(s) ? s : s + '.');
  function buildBar() {
    numEl = h('div', { class: 'gd-num' });
    textEl = h('div', { class: 'gd-text' });
    timeEl = h('div', { class: 'gd-time', 'aria-hidden': 'true' }, h('span'), h('span'));
    slowBtn = h('button', { class: 'gd-nav gd-slow', type: 'button', 'aria-label': 'Más lento', on: { click: () => { api.setSpeed(speed === 1 ? 0.5 : 1); haptic('light'); } } }, icon('turtle', 22));
    slowBtn.classList.toggle('on', speed < 1);
    dotsEl = h('div', { class: 'gd-dots' }, steps.map((s) => h('i', { class: s.kind === 'avoid' ? 'avoid' : '' })));
    prevBtn = h('button', { class: 'gd-nav', type: 'button', 'aria-label': 'Paso anterior', on: { click: () => { stopGuide(); api.setStep(stepI - 1); haptic('light'); } } }, icon('chevron-left', 26));
    nextBtn = h('button', { class: 'gd-nav', type: 'button', 'aria-label': 'Paso siguiente', on: { click: () => { stopGuide(); api.setStep(stepI + 1); haptic('light'); } } }, icon('chevron-right', 26));
    guideBtn = h('button', { class: 'gd-guide', type: 'button', on: { click: () => (guiding ? stopGuide() : startGuide()) } });
    setGuideBtn();
    barEl.replaceChildren(
      h('div', { class: 'gd-row1' }, numEl, textEl, timeEl),
      h('div', { class: 'gd-row2' }, prevBtn, dotsEl, nextBtn, slowBtn, guideBtn));
  }
  function setGuideBtn() {
    if (!guideBtn) return;
    guideBtn.replaceChildren(icon(guiding ? 'pause' : 'play', 18), guiding ? 'Detener' : 'Guíame');
  }
  function updateBar() {
    const s = steps[stepI];
    if (!s || !numEl) return;
    numEl.textContent = stepI + 1;
    numEl.classList.toggle('avoid', s.kind === 'avoid');
    textEl.textContent = s.t;
    // píldora de tiempo: pasos de movimiento (y el primero mientras "Guíame" da el ritmo)
    const showTime = s.frame === 'move' || (guiding && stepI === 0);
    timeEl.classList.toggle('on', showTime);
    if (showTime) {
      timeEl.children[0].textContent = phase[0] + ' ' + secs(tempo[0] / speed) + ' s';
      timeEl.children[1].textContent = phase[1] + ' ' + secs(tempo[1] / speed) + ' s';
    }
    [...dotsEl.children].forEach((d, i) => d.classList.toggle('on', i === stepI));
    prevBtn.disabled = stepI === 0;
    nextBtn.disabled = stepI === steps.length - 1;
  }

  /* ---------- Guíame (voz) ---------- */
  function stopGuide() {
    guideId++;
    clearInterval(guideTimer); guideTimer = 0;
    if (guiding) { guiding = false; setGuideBtn(); updateBar(); try { if ('speechSynthesis' in window) speechSynthesis.cancel(); } catch (e) { /* noop */ } }
  }
  function startGuide() {
    if (!steps.length) return;
    guiding = true; setGuideBtn();
    const id = ++guideId;
    const run = (i) => {
      if (id !== guideId || destroyed) return;
      api.setStep(i);
      const s = steps[i];
      let text = endp(s.voice || s.t);
      if (s.frame === 'move') text += ' ' + timingSpeech() + '.';
      else if (i === 0) text = 'Ritmo: ' + timingSpeech() + '. ' + text;
      speak(text, { rate: speed < 1 ? 0.75 : 1 });
      const t0 = performance.now();
      let started = false;
      clearInterval(guideTimer);
      guideTimer = setInterval(() => {
        if (id !== guideId || destroyed) { clearInterval(guideTimer); return; }
        const el2 = performance.now() - t0;
        const ss = 'speechSynthesis' in window ? (speechSynthesis.speaking || speechSynthesis.pending) : false;
        if (ss) started = true;
        const done = started ? (!ss && el2 > 800) : el2 >= (speed < 1 ? 5200 : 3500);
        if (done || el2 > 25000) {
          clearInterval(guideTimer); guideTimer = 0;
          setTimeout(() => {
            if (id !== guideId || destroyed) return;
            if (i + 1 >= steps.length) stopGuide(); else run(i + 1);
          }, started ? 500 : 0);
        }
      }, 200);
    };
    run(0);
  }

  /* ---------- eventos ---------- */
  el.addEventListener('click', (e) => {
    if (e.target.closest('.mv-btn, .gd-bar')) return;
    if (curMode === 'steps') { stopGuide(); api.setStep(stepI + 1 >= steps.length ? 0 : stepI + 1); haptic('light'); return; }
    api[playing ? 'pause' : 'play']();
  });
  speedBtn.addEventListener('click', () => api.setSpeed(speed === 1 ? 0.5 : 1));
  freezeBtn.addEventListener('click', () => {
    frozen = frozen === null ? 'A' : frozen === 'A' ? 'B' : null;
    applyFrozen();
  });

  let io = null;
  if ('IntersectionObserver' in window) {
    io = new IntersectionObserver((entries) => { visible = entries[entries.length - 1].isIntersecting; kick(); }, { threshold: 0.1 });
    io.observe(el);
  }
  const onVis = () => kick();
  document.addEventListener('visibilitychange', onVis);
  let ro = null;
  const relayout = () => {
    if (!svg) return;
    measure();
    skelUpdate && skelUpdate(curP);
    layoutAnn(annP());
    annItems.forEach((it) => it.dotAt && it.dotAt(curP));
  };
  if ('ResizeObserver' in window) { ro = new ResizeObserver(() => relayout()); ro.observe(el); }

  /* ---------- API ---------- */
  Object.assign(api, {
    play() { playing = true; kick(); },
    pause() { playing = false; if (raf) { cancelAnimationFrame(raf); raf = 0; } kick(); },
    setSpeed(x) {
      speed = x;
      speedBtn.classList.toggle('on', x < 1);
      if (slowBtn) slowBtn.classList.toggle('on', x < 1);
      lastLabel = '';
      const s = segs();
      setLabel(t < s[0] ? 0 : t < s[0] + s[1] ? 1 : t < s[0] + s[1] + s[2] ? 2 : 3);
      updateBar();
      kick();
    },
    getSpeed() { return speed; },
    setMode(m) {
      if (m === 'steps' && !api.hasSteps) m = 'move';
      stopGuide();
      curMode = m;
      el.classList.toggle('gd-steps', m === 'steps');
      if (m === 'steps') {
        frozen = null; el.classList.remove('frozen'); freezeBtn.textContent = 'A|B';
        playing = true;
        measure();
        updateBar();
        buildAnn(steps[stepI]);
        goFrame(steps[stepI].frame || 'A');
      } else {
        measure();
        buildFaintPaths();
        goFrame('move');
      }
      kick();
    },
    setStep(i) {
      if (!api.hasSteps) return;
      stepI = clamp(i, 0, steps.length - 1);
      if (curMode !== 'steps') return;
      updateBar();
      measure();
      buildAnn(steps[stepI]);
      goFrame(steps[stepI].frame || 'A');
    },
    getStep() { return stepI; },
    destroy() {
      destroyed = true;
      playing = false;
      stopGuide();
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      if (io) io.disconnect();
      if (ro) ro.disconnect();
      document.removeEventListener('visibilitychange', onVis);
      try { if ('speechSynthesis' in window) speechSynthesis.cancel(); } catch (e) { /* noop */ }
    },
  });

  /* ---------- arranque ---------- */
  speedBtn.classList.toggle('on', speed < 1);
  draw(0, 0, 0);
  playing = !!autoplay;
  kick();

  api.ready = loadGuide(exercise).then((g) => {
    if (destroyed) return api;
    if (g) {
      poseA = { w: g.w, h: g.h, lm: g.A }; poseB = { w: g.w, h: g.h, lm: g.B };
      W = g.w; H = g.h;
      setAspect(el, W, H);
      // un solo lado para todo el ejercicio: visibilidad sumada en A y B
      const score = (sd) => [11, 13, 15, 23, 25, 27].reduce((acc, b) => acc + (g.A[b + sd] ? g.A[b + sd][2] : 0) + (g.B[b + sd] ? g.B[b + sd][2] : 0), 0);
      side = score(1) > score(0) ? 1 : 0;
      svg = S('svg', { class: 'gd-svg', viewBox: '0 0 ' + W + ' ' + H, preserveAspectRatio: 'xMidYMid meet', 'aria-hidden': 'true' });
      annG = S('g');
      buildSkeleton();
      svg.append(skelG, annG);
      stage.appendChild(svg);
      api.hasPoses = true;
    }
    // "Paso a paso" solo si hay pasos
    if (g && g.steps.length && api.hasPoses) {
      steps = withErrors(g.steps);
      api.steps = steps;
      api.hasSteps = true;
      buildBar();
    }
    if (api.hasPoses) {
      measure();
      if (mode === 'steps' && api.hasSteps) api.setMode('steps');
      else { curMode = 'move'; buildFaintPaths(); draw(curP, 0, -1); }
    }
    return api;
  });

  return api;
}
