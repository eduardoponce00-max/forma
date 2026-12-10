// Pestaña Técnica: elegir ejercicio -> grabar/elegir video -> análisis -> resultado con esqueleto.
import { h, icon, mount, sheet, toast, haptic, speak, navigate } from '../ui.js';
import { store } from '../store.js';
import { motionViewer } from '../motion.js';
import { EXERCISES, getExercise } from '../data/exercises.js';
import { loadPose, analyzeVideo } from '../engine/pose.js';
import { evaluate } from '../engine/rules.js';

const OK = '#30D158', BAD = '#FF453A';

const CSS = `
.tq{padding:12px 16px 32px;color:var(--text,#fff);max-width:640px;margin:0 auto}
@media(min-width:390px){.tq{padding-left:20px;padding-right:20px}}
.tq-emb .tq{padding:0 0 24px;max-width:none}
.tq-emb .tq-top{margin-left:-12px}
.tq-emb .tq-center{min-height:50vh}
.tq-h1{font-size:34px;line-height:41px;font-weight:700;margin:8px 0 16px}
.tq-h2{font-size:22px;line-height:28px;font-weight:700;margin:0}
.tq-sub{font-size:13px;line-height:18px;color:var(--text2,rgba(235,235,245,.6));margin:24px 0 8px;font-weight:600;text-transform:uppercase;letter-spacing:.04em}
.tq-top{display:flex;align-items:center;gap:4px;margin:0 0 8px -12px}
.tq-icon-btn{width:48px;height:48px;border:0;background:none;color:inherit;display:grid;place-items:center;border-radius:24px;cursor:pointer;-webkit-tap-highlight-color:transparent;touch-action:manipulation}
.tq-grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.tq-tile{border:0;padding:0;text-align:left;color:inherit;background:var(--surface,#1C1C1E);border-radius:20px;overflow:hidden;cursor:pointer;transition:transform .2s cubic-bezier(.2,.8,.2,1);-webkit-tap-highlight-color:transparent;touch-action:manipulation;user-select:none}
.tq-tile:active,.tq-btn:active,.tq-row:active{transform:scale(.97)}
.tq-tile img{display:block;width:100%;aspect-ratio:3/2;object-fit:cover;background:var(--surface2,#2C2C2E)}
.tq-tile span{display:block;padding:10px 12px 12px;font-size:15px;line-height:20px;font-weight:600;min-height:44px}
.tq-list{background:var(--surface,#1C1C1E);border-radius:20px;overflow:hidden}
.tq-row{display:flex;align-items:center;gap:12px;width:100%;min-height:56px;padding:8px 16px;border:0;background:none;color:inherit;text-align:left;font:inherit;cursor:pointer;border-bottom:1px solid var(--sep,rgba(255,255,255,.08));-webkit-tap-highlight-color:transparent;transition:transform .2s cubic-bezier(.2,.8,.2,1)}
.tq-row:last-child{border-bottom:0}
.tq-row b{flex:1;font-size:16px;font-weight:600;line-height:21px}
.tq-row small{display:block;font-size:13px;line-height:18px;color:var(--text2,rgba(235,235,245,.6));font-weight:400}
.tq-pill{min-width:44px;text-align:center;padding:4px 10px;border-radius:999px;font-size:15px;font-weight:700;font-variant-numeric:tabular-nums;background:var(--surface2,#2C2C2E)}
.tq-pill.ok{color:var(--c-ok,#30D158)}.tq-pill.bad{color:var(--c-bad,#FF453A)}
.tq-pic{background:var(--surface,#1C1C1E);border-radius:20px;padding:12px;color:var(--text2,rgba(235,235,245,.6))}
.tq-pic svg{display:block;width:100%;height:auto;max-height:190px}
.tq-bullets{display:flex;justify-content:space-between;gap:8px;margin:16px 0 20px}
.tq-bullets div{flex:1;display:flex;flex-direction:column;align-items:center;gap:6px;font-size:13px;line-height:18px;font-weight:500;text-align:center;color:var(--text2,rgba(235,235,245,.6))}
.tq-bullets svg{color:var(--text,#fff)}
.tq-btns{display:grid;gap:12px}
.tq-btn{position:relative;height:56px;border-radius:16px;border:0;display:flex;align-items:center;justify-content:center;gap:10px;font:inherit;font-size:17px;font-weight:600;cursor:pointer;background:var(--surface2,#2C2C2E);color:var(--text,#fff);-webkit-tap-highlight-color:transparent;touch-action:manipulation;user-select:none;transition:transform .2s cubic-bezier(.2,.8,.2,1);overflow:hidden}
.tq-btn.primary{background:var(--btn-bg,#fff);color:var(--btn-fg,#000)}
.tq-btn input{position:absolute;inset:0;width:100%;height:100%;opacity:0;font-size:0;cursor:pointer}
.tq-ref{border-radius:20px;overflow:hidden}
.tq-center{min-height:60vh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:20px;text-align:center}
.tq-ring{position:relative;width:132px;height:132px}
.tq-ring svg{width:100%;height:100%;transform:rotate(-90deg)}
.tq-ring circle{fill:none;stroke-width:9;stroke-linecap:round}
.tq-ring .bg{stroke:var(--surface2,#2C2C2E)}
.tq-ring .fg{stroke:var(--text,#fff);transition:stroke-dashoffset .2s linear}
.tq-ring b{position:absolute;inset:0;display:grid;place-items:center;font-size:30px;font-weight:700;font-variant-numeric:tabular-nums}
.tq-msg{font-size:17px;line-height:22px;font-weight:600}
.tq-msg small{display:block;margin-top:4px;font-size:13px;line-height:18px;font-weight:400;color:var(--text2,rgba(235,235,245,.6))}
.tq-vid{position:relative;margin:0 auto;border-radius:20px;overflow:hidden;background:#000}
.tq-vid video,.tq-vid canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
.tq-vid video{object-fit:contain}
.tq-vid canvas{pointer-events:none}
.tq-bar{display:flex;align-items:center;gap:8px;margin-top:4px}
.tq-bar input{flex:1;height:48px;accent-color:var(--text,#fff)}
.tq-score{display:flex;align-items:baseline;gap:12px;margin:12px 0 4px}
.tq-score b{font-size:64px;line-height:68px;font-weight:700;font-variant-numeric:tabular-nums}
.tq-score span{font-size:15px;line-height:20px;color:var(--text2,rgba(235,235,245,.6))}
.tq-chk{display:flex;gap:12px;align-items:flex-start;width:100%;padding:12px 16px;border:0;background:none;color:inherit;font:inherit;text-align:left;border-bottom:1px solid var(--sep,rgba(255,255,255,.08));-webkit-tap-highlight-color:transparent}
.tq-chk:last-child{border-bottom:0}
.tq-chk.tap{cursor:pointer}
.tq-chk svg{flex:none;margin-top:1px}
.tq-chk b{display:block;font-size:17px;line-height:22px;font-weight:600}
.tq-chk small{display:block;font-size:15px;line-height:20px;color:var(--text2,rgba(235,235,245,.6));margin-top:2px}
.tq-cmp{display:grid;gap:12px}
.tq-cmp canvas{width:100%;border-radius:20px;background:#000;display:block}
.tq-cmp p{margin:0 0 6px;font-size:13px;font-weight:600;color:var(--text2,rgba(235,235,245,.6));text-transform:uppercase;letter-spacing:.04em}
@media(prefers-reduced-motion:reduce){.tq *{transition:none!important}}
`;

function injectCss() {
  if (document.getElementById('technique-css')) return;
  const s = document.createElement('style');
  s.id = 'technique-css';
  s.textContent = CSS;
  document.head.appendChild(s);
}

const BONES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28],
  [27, 29], [29, 31], [27, 31], [28, 30], [30, 32], [28, 32]];
const JOINTS = [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32];

function pictogram(camera) {
  const side = camera !== 'front';
  const svg = side
    ? `<svg viewBox="0 0 320 170" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M10 156H310" opacity=".4"/>
        <path d="M44 156l14-48M72 156L58 108M58 108V98" opacity=".7"/>
        <rect x="48" y="62" width="20" height="36" rx="4" fill="var(--surface2,#2C2C2E)" transform="rotate(8 58 80)"/>
        <path d="M72 70L198 36M72 90L198 128" stroke-dasharray="5 6" opacity=".55"/>
        <g stroke="var(--text,#fff)">
          <circle cx="236" cy="38" r="12"/>
          <path d="M236 52v46M236 98l-14 28v30M236 98l20 26v32"/>
          <path d="M236 62l22 18 12 4"/>
        </g></svg>`
    : `<svg viewBox="0 0 320 170" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M10 156H310" opacity=".4"/>
        <path d="M148 156l12-34M172 156l-12-34M160 122v-8" opacity=".7"/>
        <rect x="150" y="84" width="20" height="34" rx="4" fill="var(--surface2,#2C2C2E)"/>
        <path d="M156 84L120 14M164 84L200 14" stroke-dasharray="5 6" opacity=".55"/>
        <g stroke="var(--text,#fff)">
          <circle cx="160" cy="26" r="11"/>
          <path d="M160 38v42M160 80l-14 32v36M160 80l14 32v36"/>
          <path d="M160 46l-24 28M160 46l24 28"/>
        </g></svg>`;
  return h('div', { class: 'tq-pic', html: svg });
}

function fmtDate(iso) {
  try { return new Date(iso).toLocaleDateString('es-MX', { day: 'numeric', month: 'short' }); } catch (e) { return ''; }
}

function recentOrder() {
  const st = store.get();
  const last = {};
  (st.history || []).forEach(s => (s.exercises || []).forEach(e => { if (!last[e.exerciseId] || s.date > last[e.exerciseId]) last[e.exerciseId] = s.date; }));
  (st.technique || []).forEach(t => { if (!last[t.exerciseId] || t.date > last[t.exerciseId]) last[t.exerciseId] = t.date; });
  // Solo ejercicios con análisis de video (analysis !== null)
  return EXERCISES.filter(e => e.analysis).map((e, i) => ({ e, i, d: last[e.id] || '' }))
    .sort((a, b) => (a.d < b.d ? 1 : a.d > b.d ? -1 : a.i - b.i)).map(x => x.e);
}

const scoreClass = s => (s >= 80 ? 'ok' : s < 50 ? 'bad' : '');

function createController(root, { embedded = false, onClose = null } = {}) {
  injectCss();
  if (embedded) root.classList.add('tq-emb');
  let alive = true;
  let url = null;                  // object URL del video analizado
  let stopDraw = null;             // detiene el bucle de dibujo
  let viewer = null;               // motionViewer de referencia
  let cmpViewer = null;
  let timers = [];

  const teardownResult = () => {
    if (stopDraw) { stopDraw(); stopDraw = null; }
    timers.forEach(clearTimeout); timers = [];
    if (viewer) { try { viewer.destroy(); } catch (e) {} viewer = null; }
    if (cmpViewer) { try { cmpViewer.destroy(); } catch (e) {} cmpViewer = null; }
    if (url) { URL.revokeObjectURL(url); url = null; }
  };
  const show = (node) => { teardownResult(); if (alive) mount(root, node); };

  // ---------- pantalla 1: elegir ejercicio ----------
  function showPicker() {
    const tiles = recentOrder().map(ex => h('button', { class: 'tq-tile', on: { click: () => navigate('#/tecnica/' + ex.id) } },
      h('img', { src: ex.img && (ex.img[1] || ex.img[0]), alt: '', loading: 'lazy', decoding: 'async' }),
      h('span', null, ex.name)));
    const hist = (store.get().technique || []).slice(-8).reverse();
    show(h('div', { class: 'tq' },
      h('h1', { class: 'tq-h1' }, 'Técnica'),
      h('div', { class: 'tq-grid' }, tiles),
      hist.length ? h('div', null,
        h('div', { class: 'tq-sub' }, 'Análisis anteriores'),
        h('div', { class: 'tq-list' }, hist.map(t => {
          const ex = getExercise(t.exerciseId);
          return h('button', { class: 'tq-row', on: { click: () => navigate('#/tecnica/' + t.exerciseId) } },
            h('b', null, ex ? ex.name : t.exerciseId, h('small', null, fmtDate(t.date))),
            h('span', { class: 'tq-pill ' + scoreClass(t.score) }, String(t.score)));
        }))) : null));
  }

  // ---------- pantalla 2: cómo grabar ----------
  function showSetup(ex) {
    const fileInput = (capture) => {
      const i = document.createElement('input');
      i.type = 'file'; i.accept = 'video/*';
      if (capture) i.setAttribute('capture', 'environment');
      i.addEventListener('change', () => {
        const f = i.files && i.files[0];
        i.value = '';
        if (f) process(ex, f);
      });
      return i;
    };
    const refHost = h('div', { class: 'tq-ref' });
    show(h('div', { class: 'tq' },
      h('div', { class: 'tq-top' },
        h('button', { class: 'tq-icon-btn', 'aria-label': embedded ? 'Cerrar' : 'Atrás', on: { click: () => { if (embedded) { if (onClose) onClose(); } else navigate('#/tecnica'); } } }, icon(embedded ? 'x' : 'chevron-left', 28)),
        h('h2', { class: 'tq-h2' }, ex.name)),
      pictogram(ex.camera),
      h('div', { class: 'tq-bullets' },
        h('div', null, icon('body', 28), 'Cuerpo completo'),
        h('div', null, icon('rotate', 28), ex.camera === 'front' ? 'De frente' : 'De lado'),
        h('div', null, icon('refresh', 28), '3–5 reps')),
      h('div', { class: 'tq-btns' },
        h('label', { class: 'tq-btn primary' }, icon('camera', 24), 'Grabar', fileInput(true)),
        h('label', { class: 'tq-btn' }, icon('video', 24), 'Elegir video', fileInput(false))),
      h('div', null, h('div', { class: 'tq-sub' }, 'Así se ve bien'), refHost)));
    // se crea después de show() (que hace teardown) para que no se destruya al instante
    try {
      viewer = motionViewer(ex, { autoplay: true, compact: true });
      refHost.appendChild(viewer.el);
    } catch (e) { viewer = null; }
  }

  // ---------- pantalla 3: procesando ----------
  function showProcessing() {
    const C = 2 * Math.PI * 54;
    const pct = h('b', null, '0%');
    const msg = h('div', { class: 'tq-msg' }, 'Preparando (solo la 1ª vez)');
    const ring = h('div', { class: 'tq-ring', html: '<svg viewBox="0 0 132 132" aria-hidden="true"><circle class="bg" cx="66" cy="66" r="54"/><circle class="fg" cx="66" cy="66" r="54"/></svg>' });
    ring.appendChild(pct);
    const fg2 = ring.querySelector('.fg');
    fg2.style.strokeDasharray = String(C); fg2.style.strokeDashoffset = String(C);
    show(h('div', { class: 'tq' }, h('div', { class: 'tq-center' }, ring, msg)));
    return {
      set(p) { const v = Math.max(0, Math.min(1, p)); fg2.style.strokeDashoffset = String(C * (1 - v)); pct.textContent = Math.round(v * 100) + '%'; },
      text(t) { msg.textContent = t; }
    };
  }

  function showError(ex, text, sub) {
    show(h('div', { class: 'tq' }, h('div', { class: 'tq-center' },
      h('div', { style: 'color:var(--c-bad,#FF453A)' }, icon('alert', 48)),
      h('div', { class: 'tq-msg' }, text, sub ? h('small', null, sub) : null),
      h('div', { class: 'tq-btns', style: 'width:100%' },
        h('button', { class: 'tq-btn primary', on: { click: () => showSetup(ex) } }, icon('video', 24), 'Otro video')))));
  }

  async function process(ex, file) {
    const ui = showProcessing();
    try {
      await loadPose(p => alive && ui.set(p));
      if (!alive) return;
      ui.set(0); ui.text('Analizando…');
      const data = await analyzeVideo(file, { fps: 12, maxSec: 60, onProgress: p => alive && ui.set(p) });
      if (!alive) { URL.revokeObjectURL(data.url); return; }
      const found = data.frames.filter(f => f.lm).length;
      if (found < Math.max(3, data.frames.length * 0.1)) {
        URL.revokeObjectURL(data.url);
        return showError(ex, 'No veo a una persona', 'Graba con el cuerpo completo en cuadro');
      }
      const res = evaluate(ex.analysis, data.frames, { camera: ex.camera, width: data.width, height: data.height, exerciseId: ex.id });
      showResult(ex, data, res);
    } catch (e) {
      if (!alive) return;
      console.warn('technique', e);
      showError(ex, 'No pude leer el video. Prueba con otro.');
    }
  }

  // ---------- pantalla 4: resultado ----------
  function showResult(ex, data, res) {
    const { frames } = data;
    const step = frames.length > 1 ? frames[1].t - frames[0].t : 1 / 12;
    const ar = data.width / data.height;
    const fails = res.checks.filter(c => !c.ok && !c.soft && c.times && c.times.length);

    const video = document.createElement('video');
    video.muted = true; video.defaultMuted = true; video.loop = true; video.playsInline = true;
    video.setAttribute('playsinline', ''); video.setAttribute('webkit-playsinline', ''); video.setAttribute('muted', '');
    video.preload = 'auto';
    video.src = data.url;
    const canvas = document.createElement('canvas');
    const wrap = h('div', { class: 'tq-vid', style: `aspect-ratio:${ar};width:min(100%,calc(52vh * ${ar}))` }, video, canvas);

    const frameAt = t => frames[Math.max(0, Math.min(frames.length - 1, Math.round(t / step)))];
    const redSet = t => {
      const s = new Set();
      fails.forEach(c => { if (c.times.some(x => Math.abs(x - t) <= 0.5)) c.joints.forEach(q => s.add(q)); });
      return s;
    };
    // dibuja el esqueleto del instante t en ctx (w x h px)
    const paint = (ctx, w, hh, t) => {
      ctx.clearRect(0, 0, w, hh);
      const f = frameAt(t);
      if (!f || !f.lm) return;
      const lm = f.lm, red = redSet(f.t), lw = Math.max(3, w / 110);
      ctx.lineCap = 'round';
      for (const [a, b] of BONES) {
        if (lm[a].visibility < 0.4 || lm[b].visibility < 0.4) continue;
        ctx.strokeStyle = red.has(a) && red.has(b) ? BAD : OK;
        ctx.lineWidth = lw;
        ctx.beginPath(); ctx.moveTo(lm[a].x * w, lm[a].y * hh); ctx.lineTo(lm[b].x * w, lm[b].y * hh); ctx.stroke();
      }
      ctx.fillStyle = '#fff';
      for (const q of JOINTS) {
        if (lm[q].visibility < 0.4) continue;
        ctx.beginPath(); ctx.arc(lm[q].x * w, lm[q].y * hh, lw * 0.6, 0, 7); ctx.fill();
      }
    };
    const ctx = canvas.getContext('2d');
    const draw = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = Math.round(wrap.clientWidth * dpr), hh = Math.round(wrap.clientHeight * dpr);
      if (!w) return;
      if (canvas.width !== w || canvas.height !== hh) { canvas.width = w; canvas.height = hh; }
      paint(ctx, w, hh, video.currentTime);
    };

    // bucle de dibujo: requestVideoFrameCallback si existe, si no rAF
    let running = true, handle = 0;
    const slider = document.createElement('input');
    slider.type = 'range'; slider.min = '0'; slider.max = String(data.duration); slider.step = '0.01'; slider.value = '0';
    slider.setAttribute('aria-label', 'Tiempo');
    let scrubbing = false;
    const tick = () => {
      if (!running) return;
      if (video.currentTime > data.duration) video.currentTime = 0;
      draw();
      if (!scrubbing) slider.value = String(video.currentTime);
      handle = video.requestVideoFrameCallback ? video.requestVideoFrameCallback(tick) : requestAnimationFrame(tick);
    };
    const startLoop = () => { handle = video.requestVideoFrameCallback ? video.requestVideoFrameCallback(tick) : requestAnimationFrame(tick); };
    const onSeeked = () => draw();
    video.addEventListener('seeked', onSeeked);
    video.addEventListener('loadeddata', draw);
    slider.addEventListener('input', () => { scrubbing = true; video.pause(); video.currentTime = parseFloat(slider.value); draw(); });
    slider.addEventListener('change', () => { scrubbing = false; });
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(draw) : null;
    if (ro) ro.observe(wrap);
    const stop = () => {
      running = false;
      try { video.requestVideoFrameCallback ? video.cancelVideoFrameCallback(handle) : cancelAnimationFrame(handle); } catch (e) {}
      if (ro) ro.disconnect();
      video.pause(); video.removeAttribute('src'); video.load();
    };

    const playBtn = h('button', { class: 'tq-icon-btn', 'aria-label': 'Reproducir o pausar' }, icon('pause', 24));
    const syncPlay = () => { playBtn.replaceChildren(icon(video.paused ? 'play' : 'pause', 24)); };
    const toggle = () => { video.paused ? video.play().catch(() => {}) : video.pause(); };
    playBtn.addEventListener('click', toggle);
    wrap.addEventListener('click', toggle);
    video.addEventListener('play', syncPlay); video.addEventListener('pause', syncPlay);

    // ---- puntuación ----
    const sc = res.score;
    const scoreEl = res.insufficient
      ? h('div', { class: 'tq-msg', style: 'margin:16px 0 4px' }, res.checks.find(c => !c.ok) ? res.checks.find(c => !c.ok).label : 'Sin resultado',
        h('small', null, res.checks.find(c => !c.ok) ? res.checks.find(c => !c.ok).fix : ''))
      : h('div', { class: 'tq-score' },
        h('b', { style: sc >= 80 ? `color:var(--c-ok,${OK})` : sc < 50 ? `color:var(--c-bad,${BAD})` : '' }, String(sc)),
        h('span', null, ex.analysis === 'plank'
          ? `${Math.round(res.seconds || 0)} s`
          : `${res.reps} repeticion${res.reps === 1 ? '' : 'es'}`));

    // ---- chequeos ----
    let pauseTimer = null;
    const cycle = {};
    const jump = (c) => {
      const i = cycle[c.id] = ((cycle[c.id] ?? -1) + 1) % c.times.length;
      video.pause();
      video.currentTime = Math.max(0, c.times[i] - 0.05);
      try { wrap.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (e) {}
      haptic('light');
      clearTimeout(pauseTimer);
      pauseTimer = setTimeout(() => { if (alive) video.play().catch(() => {}); }, 2500);
      timers.push(pauseTimer);
    };
    const rows = res.checks.map(c => {
      const tappable = !c.ok && !c.soft && c.times && c.times.length;
      const ic = c.ok ? h('span', { style: `color:var(--c-ok,${OK});display:flex` }, icon('check', 24))
        : c.soft ? h('span', { style: 'color:var(--text2,rgba(235,235,245,.6));display:flex' }, icon('alert', 24))
          : h('span', { style: `color:var(--c-bad,${BAD});display:flex` }, icon('x', 24));
      return h(tappable ? 'button' : 'div', { class: 'tq-chk' + (tappable ? ' tap' : ''), on: tappable ? { click: () => jump(c) } : {} },
        ic, h('div', null, h('b', null, c.label), !c.ok && c.fix ? h('small', null, c.fix) : null));
    });

    // ---- acciones ----
    const summary = () => {
      const fx = res.checks.filter(c => !c.ok && !c.soft && c.fix).slice(0, 3).map(c => c.fix);
      return fx.length ? 'Para mejorar: ' + fx.join('. ') + '.' : '¡Muy bien! Técnica correcta';
    };
    const compare = async () => {
      const t = fails.length ? fails[0].times[0] : video.currentTime;
      const wasPlaying = !video.paused, prev = video.currentTime;
      video.pause();
      await new Promise(r => {
        const f = () => { video.removeEventListener('seeked', f); r(); };
        video.addEventListener('seeked', f); setTimeout(f, 900);
        video.currentTime = Math.max(0, t - 0.05);
      });
      const W = Math.min(720, data.width), H = Math.round(W / ar);
      const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
      const c2 = cv.getContext('2d');
      try { c2.drawImage(video, 0, 0, W, H); } catch (e) {}
      const tmp = document.createElement('canvas'); tmp.width = W; tmp.height = H;
      paint(tmp.getContext('2d'), W, H, video.currentTime);
      c2.drawImage(tmp, 0, 0);
      cv.style.aspectRatio = String(ar); cv.style.maxHeight = '40vh'; cv.style.objectFit = 'contain';
      if (cmpViewer) { try { cmpViewer.destroy(); } catch (e) {} cmpViewer = null; }
      let mv = null;
      try { cmpViewer = motionViewer(ex, { autoplay: true, compact: true }); mv = cmpViewer.el; } catch (e) {}
      const s = sheet({
        title: 'Comparar',
        content: h('div', { class: 'tq-cmp' },
          h('div', null, h('p', null, 'Correcto'), mv || ''),
          h('div', null, h('p', null, 'Tu video'), cv)),
        actions: [{ label: 'Listo', style: 'primary', onClick: () => { try { s.close(); } catch (e) {} } }]
      });
      video.currentTime = prev;
      if (wasPlaying) video.play().catch(() => {});
    };

    show(h('div', { class: 'tq' },
      h('div', { class: 'tq-top' },
        h('button', { class: 'tq-icon-btn', 'aria-label': 'Atrás', on: { click: () => showSetup(ex) } }, icon('chevron-left', 28)),
        h('h2', { class: 'tq-h2' }, ex.name)),
      wrap,
      h('div', { class: 'tq-bar' }, playBtn, slider),
      scoreEl,
      h('div', { class: 'tq-list', style: 'margin:12px 0 20px' }, rows),
      h('div', { class: 'tq-btns' },
        h('button', { class: 'tq-btn primary', on: { click: () => { speak(summary()); haptic('light'); } } }, icon('volume', 24), 'Escuchar'),
        h('div', { style: 'display:grid;grid-template-columns:1fr 1fr;gap:12px' },
          h('button', { class: 'tq-btn', on: { click: compare } }, icon('swap', 22), 'Comparar'),
          h('button', { class: 'tq-btn', on: { click: () => showSetup(ex) } }, icon('video', 22), 'Otro video')))));

    // `show` hizo teardown del resultado anterior; ahora este es el activo
    url = data.url;
    stopDraw = stop;
    video.play().catch(() => {});
    startLoop();

    if (!res.insufficient) {
      const st = store.get();
      st.technique = (st.technique || []).concat([{
        date: new Date().toISOString(), exerciseId: ex.id, score: res.score,
        issues: res.checks.filter(c => !c.ok && !c.soft).map(c => c.id)
      }]).slice(-50);
      store.save();
      haptic(res.score >= 80 ? 'success' : 'light');
    }
  }

  return {
    showPicker, showSetup,
    destroy() {
      alive = false;
      teardownResult();
      try { speechSynthesis.cancel(); } catch (e) {}
    },
  };
}

// Pestaña Técnica
export function render(root, params = {}) {
  const ctl = createController(root);
  const ex = params.id ? getExercise(params.id) : null;
  if (ex && ex.analysis) ctl.showSetup(ex); else ctl.showPicker();
  return function cleanup() { ctl.destroy(); };
}

/** Monta el flujo completo (grabar/elegir video -> progreso -> resultado) en cualquier contenedor.
 *  Devuelve { destroy } (limpia video, URL de objeto, temporizadores y voz). */
export function mountTechnique(container, exercise, { onClose = null } = {}) {
  const ctl = createController(container, { embedded: true, onClose });
  ctl.showSetup(exercise);
  return { destroy: ctl.destroy };
}
