// Modo entrenamiento: pantalla completa, sin teclado, controles en la zona del pulgar.
import { h, icon, mount, sheet, toast, haptic, speak, beep, keepAwake, navigate, fmtTime, stepper, muscleChips } from '../ui.js';
import { store } from '../store.js';
import { motionViewer } from '../motion.js';
import { guideViewer } from '../guide.js';
import { getExercise } from '../data/exercises.js';
import { MACHINES } from '../data/equipment.js';
import { suggestWeight, afterSet, finishSession, alternatives, plates, warmup } from '../engine/routine.js';

const CSS = `
.wk{position:fixed;inset:0;z-index:20;display:flex;flex-direction:column;background:var(--bg,#000);color:var(--text,#fff);
  -webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent;touch-action:manipulation;overscroll-behavior:none}
.wk button{font:inherit;color:inherit;border:0;background:none;cursor:pointer;-webkit-tap-highlight-color:transparent;touch-action:manipulation;
  transition:transform .2s cubic-bezier(.2,.8,.2,1),background .2s}
.wk button:active{transform:scale(.97)}
.wk-top{display:flex;align-items:center;gap:8px;padding:calc(env(safe-area-inset-top) + 8px) 8px 8px 4px;flex:none}
.wk-x{width:48px;height:48px;border-radius:24px;display:grid;place-items:center;color:var(--text2,rgba(235,235,245,.6))}
.wk-segs{flex:1;display:flex;gap:4px;min-width:0}
.wk-seg{flex:1;height:22px;display:flex;align-items:center;padding:0}
.wk-seg i{display:block;width:100%;height:4px;border-radius:2px;background:var(--text3,rgba(235,235,245,.3));opacity:.5}
.wk-seg.cur i{background:var(--text,#fff);opacity:1}
.wk-seg.done i{background:var(--c-ok,#30D158);opacity:1}
.wk-clock{min-width:52px;text-align:right;font-size:15px;font-weight:600;font-variant-numeric:tabular-nums;color:var(--text2,rgba(235,235,245,.6));padding-right:8px}
.wk-body{flex:1;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:4px 16px 24px}
@media (min-width:390px){.wk-body{padding-left:20px;padding-right:20px}}
.wk-view{position:relative;border-radius:20px;overflow:hidden;background:var(--surface,#1C1C1E)}
.wk-expand{position:absolute;top:8px;right:8px;width:40px;height:40px;border-radius:20px;display:grid;place-items:center;background:rgba(0,0,0,.5);color:#fff;z-index:3}
.wk-name{font-size:22px;line-height:28px;font-weight:700;margin:16px 0 8px}
.wk-chips{display:flex;flex-wrap:wrap;gap:8px}
.wk-setup{display:inline-flex;align-items:center;gap:8px;min-height:48px;margin-top:4px;font-size:15px;color:var(--text2,rgba(235,235,245,.6));text-align:left}
.wk-tools{display:flex;gap:8px;margin:12px 0 16px}
.wk-tool{flex:1;height:58px;border-radius:16px;background:var(--surface2,#2C2C2E);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;font:600 11px/13px var(--font,system-ui)}
.wk-tool span{opacity:.75}
.wk-tool.on{background:var(--text,#fff);color:var(--bg,#000)}
.wk-sets{display:flex;flex-direction:column;gap:8px}
.wk-set{background:var(--surface,#1C1C1E);border-radius:20px;padding:12px 12px 12px 16px}
.wk-set.next{background:var(--surface2,#2C2C2E)}
.wk-sethead{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:56px}
.wk-setlab{font-size:15px;font-weight:600}
.wk-setlab small{display:block;font-size:12px;font-weight:500;color:var(--text2,rgba(235,235,245,.6))}
.wk-steps{display:flex;gap:8px;margin-top:4px}
.wk-st{flex:1;min-width:0;display:flex}
.wk-st>.stp{flex:1;width:100%;justify-content:space-between;background:rgba(127,127,127,.16)}
.wk-set{container-type:inline-size}
@container (max-width:380px){.wk-steps{flex-direction:column}}
.wk-chk{width:56px;height:56px;border-radius:28px;border:2px solid var(--text3,rgba(235,235,245,.3));display:grid;place-items:center;flex:none;color:var(--text2,rgba(235,235,245,.6))}
.wk-set.done{background:color-mix(in srgb,var(--c-ok,#30D158) 16%,var(--surface,#1C1C1E));padding-top:4px;padding-bottom:4px}
.wk-set.done .wk-chk{background:var(--c-ok,#30D158);border-color:var(--c-ok,#30D158);color:#000}
.wk-set.done .wk-setlab{color:var(--c-ok,#30D158)}
.wk-set.done .wk-setlab small{color:var(--text,#fff);font-size:17px;font-weight:600;font-variant-numeric:tabular-nums}
.wk-bar{flex:none;padding:12px 16px calc(env(safe-area-inset-bottom) + 16px);background:linear-gradient(to top,var(--bg,#000) 70%,transparent)}
.wk-primary{width:100%;height:56px;border-radius:16px;background:var(--btn-bg,#fff)!important;color:var(--btn-fg,#000)!important;font-size:17px;font-weight:600}
.wk-primary.sec{background:var(--surface2,#2C2C2E)!important;color:var(--text,#fff)!important}
[data-theme=light] .wk-primary{--btn-bg:#000;--btn-fg:#fff}
.wk-ov{position:absolute;inset:0;z-index:5;background:var(--bg,#000);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:24px;
  padding:env(safe-area-inset-top) 24px calc(env(safe-area-inset-bottom) + 24px);animation:wkfade .25s cubic-bezier(.2,.8,.2,1)}
@keyframes wkfade{from{opacity:0}to{opacity:1}}
.wk-ring{position:relative;width:min(80vw,300px);aspect-ratio:1}
.wk-ring svg{width:100%;height:100%;transform:rotate(-90deg)}
.wk-ring circle{fill:none;stroke-width:14;stroke-linecap:round}
.wk-ring .bg{stroke:var(--surface2,#2C2C2E)}
.wk-ring .fg{stroke:var(--c-rest,#0A84FF);transition:stroke-dashoffset .25s linear}
.wk-big{position:absolute;inset:0;display:grid;place-items:center;font-size:76px;font-weight:700;font-variant-numeric:tabular-nums;color:var(--c-rest,#0A84FF);letter-spacing:-1px}
.wk-sub{font-size:17px;color:var(--text2,rgba(235,235,245,.6));text-align:center;min-height:22px;max-width:320px}
.wk-ovbtns{display:flex;gap:12px;width:100%;max-width:360px}
.wk-ovbtns button{flex:1;height:56px;border-radius:16px;background:var(--surface2,#2C2C2E);font-size:17px;font-weight:600;color:var(--text,#fff)}
.wk-ovbtns .skip{background:var(--c-rest,#0A84FF);color:#fff}
.wk-feel{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.wk-feel button{height:96px;border-radius:20px;background:var(--surface2,#2C2C2E);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;font-size:15px;font-weight:600}
.wk-feel b{font-size:36px;line-height:40px;font-weight:400}
.wk-pain{display:block;margin:12px auto 0;min-height:48px;padding:0 20px;border-radius:24px;background:color-mix(in srgb,var(--c-bad,#FF453A) 16%,transparent)!important;color:var(--c-bad,#FF453A)!important;font-size:15px;font-weight:600}
.wk-alt{display:flex;align-items:center;gap:12px;width:100%;min-height:72px;padding:8px;border-radius:16px;background:var(--surface2,#2C2C2E);text-align:left;margin-bottom:8px}
.wk-alt img{width:88px;height:60px;object-fit:cover;border-radius:12px;background:var(--surface,#1C1C1E);flex:none}
.wk-alt span{font-size:16px;font-weight:600;line-height:21px}
.wk-alt small{display:block;font-size:13px;font-weight:400;color:var(--text2,rgba(235,235,245,.6))}
.wk-plates{display:flex;flex-direction:column;align-items:center;gap:12px}
.wk-plates svg{width:100%;height:auto;max-height:200px}
.wk-plates .txt{font-size:22px;font-weight:700;font-variant-numeric:tabular-nums;text-align:center}
.wk-plates .tot{display:flex;justify-content:center}
.wk-info{display:flex;flex-direction:column;gap:12px}
.wk-info ul{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:8px}
.wk-info li{display:flex;gap:8px;align-items:center;font-size:16px;line-height:21px}
.wk-info li svg{flex:none}
.wk-info .ok{color:var(--c-ok,#30D158)}.wk-info .bad{color:var(--c-bad,#FF453A)}
.wk-info .br{color:var(--text2,rgba(235,235,245,.6));font-size:15px}
.wk-mset{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:12px;font-size:17px;font-weight:600}
.wk-sum{flex:1;overflow-y:auto;padding:calc(env(safe-area-inset-top) + 24px) 20px 24px;text-align:center}
.wk-done-ic{width:72px;height:72px;border-radius:36px;background:var(--c-ok,#30D158);color:#000;display:grid;place-items:center;margin:8px auto 12px}
.wk-sum h1{font-size:28px;line-height:34px;margin:0 0 24px}
.wk-stats{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:24px}
.wk-stat{background:var(--surface,#1C1C1E);border-radius:20px;padding:16px 4px}
.wk-stat b{display:block;font-size:28px;line-height:34px;font-variant-numeric:tabular-nums}
.wk-stat span{font-size:12px;font-weight:500;color:var(--text2,rgba(235,235,245,.6))}
.wk-rows{display:flex;flex-direction:column;gap:8px;text-align:left}
.wk-row{display:flex;align-items:center;justify-content:space-between;gap:8px;background:var(--surface,#1C1C1E);border-radius:16px;padding:12px 16px;font-size:16px;font-weight:600}
.wk-row small{display:block;font-size:13px;font-weight:400;color:var(--text2,rgba(235,235,245,.6));font-variant-numeric:tabular-nums}
.wk-up{flex:none;display:inline-flex;align-items:center;gap:4px;font-size:13px;font-weight:700;color:#000;background:var(--c-ok,#30D158);border-radius:999px;padding:4px 10px}
.wk-empty{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;padding:24px}
@media (prefers-reduced-motion:reduce){.wk *{animation:none!important;transition:none!important}}
`;

const SVGNS = 'http://www.w3.org/2000/svg';
function svg(tag, attrs = {}, ...kids) {
  const n = document.createElementNS(SVGNS, tag);
  for (const k in attrs) n.setAttribute(k, attrs[k]);
  kids.forEach(c => c && n.appendChild(c));
  return n;
}

function injectCss() {
  if (document.getElementById('workout-css')) return;
  const s = document.createElement('style');
  s.id = 'workout-css';
  s.textContent = CSS;
  document.head.appendChild(s);
}

const ss = {
  get(k) { try { return JSON.parse(sessionStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch { /* noop */ } },
  del(k) { try { sessionStorage.removeItem(k); } catch { /* noop */ } }
};

const planKey = p => `${p.title || ''}|${p.items.map(i => i.exerciseId).join(',')}`;
const kgText = w => `${Number.isInteger(w) ? w : Math.round(w * 100) / 100} kg`;
const btn = (cls, kids, onClick, label) =>
  h('button', { class: cls, type: 'button', 'aria-label': label || null, on: { click: onClick } }, kids);

function loadPlan(params) {
  let p = (params && params.plan) || ss.get('forma.plan');
  if (Array.isArray(p)) p = { title: 'Entreno', items: p };
  if (!p || !Array.isArray(p.items)) return null;
  p.items = p.items.filter(i => i && getExercise(i.exerciseId));
  return p.items.length ? p : null;
}

// Una entrada de la sesión: calentamientos + series de trabajo con valores prellenados.
function makeEntry(ex, item, st, weight) {
  const reps = item.reps || ex.reps;
  const n = item.sets || ex.sets || 3;
  const hasW = ex.start != null;
  const w = hasW ? (weight ?? item.weight ?? 0) : 0;
  const last = st.lastPerf && st.lastPerf[ex.id];
  const ls = last && last.sets && last.sets[0];
  // Misma carga que la última vez → mismas reps; carga nueva → empieza en el mínimo del rango.
  const r0 = ls && Math.abs((ls.w || 0) - w) < 0.01 ? ls.r : reps[0];
  const sets = (item.warmup || []).map(u => ({ w: u.w, r: u.r, warm: true, done: false }));
  for (let i = 0; i < n; i++) sets.push({ w, r: r0, done: false });
  return { exerciseId: ex.id, reps, rest: item.rest || ex.rest || 90, sets, skipped: false };
}

export function render(root, params = {}) {
  injectCss();
  const plan = loadPlan(params);
  if (!plan) {
    mount(root, h('div', { class: 'wk' }, h('div', { class: 'wk-empty' },
      h('div', { class: 'wk-name' }, 'Sin rutina'),
      btn('wk-primary', 'Volver', () => navigate('#/hoy')))));
    return () => {};
  }

  const st0 = store.get();
  const profile = st0.profile || {};
  const gym = st0.gym || {};
  const key = planKey(plan);
  let S = ss.get('forma.active');
  if (!S || S.key !== key || !Array.isArray(S.list)) {
    S = {
      key, startedAt: Date.now(), idx: 0, finished: false,
      list: plan.items.map(it => makeEntry(getExercise(it.exerciseId), it, st0, it.weight))
    };
  }
  const persist = () => ss.set('forma.active', S);
  persist();

  /* ---- timers y recursos: todo se limpia en cleanup ---- */
  const intervals = new Set(), timeouts = new Set(), viewers = new Set();
  let metroT = null, overlay = null;
  const every = (fn, ms) => { const id = setInterval(fn, ms); intervals.add(id); return id; };
  const stopEvery = id => { clearInterval(id); intervals.delete(id); };
  const later = (fn, ms) => { const id = setTimeout(() => { timeouts.delete(id); fn(); }, ms); timeouts.add(id); return id; };
  const makeViewer = (ex, opts) => { const v = motionViewer(ex, opts); viewers.add(v); return v; };
  const dropViewer = v => { if (v) { try { v.destroy(); } catch { /* noop */ } viewers.delete(v); } };

  const wrap = h('div', { class: 'wk' });
  const clockEl = h('div', { class: 'wk-clock' }, '0:00');
  const segsEl = h('div', { class: 'wk-segs' });
  const bodyEl = h('div', { class: 'wk-body' });
  const barEl = h('div', { class: 'wk-bar' });
  let mainViewer = null, infoViewer = null;

  const exOf = e => getExercise(e.exerciseId);
  const work = e => e.sets.filter(s => !s.warm);
  const complete = e => e.skipped || work(e).every(s => s.done);
  const allComplete = () => S.list.every(complete);
  const elapsed = () => Math.round(((S.endedAt || Date.now()) - S.startedAt) / 1000);

  /* ---------- cabecera ---------- */
  function drawTop() {
    segsEl.replaceChildren(...S.list.map((e, i) =>
      h('button', {
        class: `wk-seg${i === S.idx ? ' cur' : ''}${complete(e) ? ' done' : ''}`, type: 'button',
        'aria-label': `Ejercicio ${i + 1}`, on: { click: () => goTo(i) }
      }, h('i'))));
  }
  every(() => { clockEl.textContent = fmtTime(elapsed()); }, 1000);

  /* ---------- metrónomo ---------- */
  let metroOn = !!(st0.settings && st0.settings.metronome);
  function stopMetro() { if (metroT) { clearTimeout(metroT); timeouts.delete(metroT); metroT = null; } }
  function runMetro() {
    stopMetro();
    if (!metroOn || overlay || S.finished) return;
    const ex = exOf(S.list[S.idx]);
    if (!ex || ex.type === 'time') return;
    const tempo = ex.tempo || [2, 1];
    let phase = 0;
    const step = () => {
      beep('tick');
      const s = store.get().settings || {};
      if (s.voice !== false && ex.phase) speak(ex.phase[phase]);
      const ms = tempo[phase] * 1000;
      phase = 1 - phase;
      metroT = later(step, ms);
    };
    step();
  }

  /* ---------- navegación entre ejercicios ---------- */
  function goTo(i) {
    stopMetro();
    S.idx = Math.max(0, Math.min(S.list.length - 1, i));
    persist();
    drawAll();
  }
  function nextIncomplete(from) {
    for (let k = 1; k <= S.list.length; k++) {
      const i = (from + k) % S.list.length;
      if (!complete(S.list[i])) return i;
    }
    return -1;
  }
  function advance() {
    if (allComplete()) return showSummary();
    const i = nextIncomplete(S.idx);
    goTo(i < 0 ? S.idx : i);
  }

  /* ---------- pantalla principal ---------- */
  function drawAll() {
    drawTop();
    drawBody();
    drawBar();
    if (metroOn) runMetro();
  }

  function machineOf(ex) { return ex.machine ? MACHINES.find(m => m.id === ex.machine) : null; }

  function setupLine(ex) {
    const m = machineOf(ex);
    if (!m || !m.settings || !m.settings.length) return null;
    const saved = (store.get().machineSetup || {})[m.id] || {};
    const txt = m.settings.filter(n => saved[n] != null && saved[n] !== '').map(n => `${n} ${saved[n]}`).join(' · ');
    return h('button', { class: 'wk-setup', type: 'button', 'aria-label': 'Ajuste de máquina', on: { click: () => editSetup(m) } },
      txt || 'Guardar ajuste', icon('settings', 18));
  }

  function drawBody() {
    dropViewer(mainViewer);
    const sameEx = bodyEl.dataset.i === String(S.idx);
    const prevScroll = bodyEl.scrollTop;
    const cur = S.list[S.idx];
    const ex = exOf(cur);
    mainViewer = makeViewer(ex, { autoplay: true, compact: true });
    const expand = btn('wk-expand', icon('info', 20), () => openInfo(ex), 'Ver ficha');
    const setupWrap = h('div');
    const sl = setupLine(ex);
    if (sl) setupWrap.appendChild(sl);

    const tl = (name, text) => [icon(name, 22), h('span', {}, text)];
    const tools = h('div', { class: 'wk-tools' },
      btn('wk-tool', tl('volume', 'Voz'), () => speak(ex.voice || ex.cues.join('. ')), 'Claves'),
      ex.type === 'time' ? null : btn(`wk-tool${metroOn ? ' on' : ''}`, tl('music', 'Ritmo'), e => {
        metroOn = !metroOn;
        e.currentTarget.classList.toggle('on', metroOn);
        if (metroOn) runMetro(); else { stopMetro(); try { window.speechSynthesis && window.speechSynthesis.cancel(); } catch { /* noop */ } }
      }, 'Metrónomo'),
      btn('wk-tool', tl('swap', 'Ocupada'), () => openAlternatives(), 'Ocupada'),
      ex.bar ? btn('wk-tool', tl('weight', 'Discos'), () => openPlates(), 'Discos') : null,
      btn('wk-tool', tl('info', 'Técnica'), () => openInfo(ex), 'Info'));

    const setsEl = h('div', { class: 'wk-sets' });
    drawSets(setsEl, cur, ex);

    bodyEl.replaceChildren(
      h('div', { class: 'wk-view' }, mainViewer.el, expand),
      h('div', { class: 'wk-name' }, ex.name),
      h('div', { class: 'wk-chips' }, muscleChips(ex)),
      setupWrap, tools, setsEl);
    bodyEl.scrollTop = sameEx ? prevScroll : 0;
    bodyEl.dataset.i = String(S.idx);
  }

  function drawSets(el, cur, ex) {
    const firstUndone = cur.sets.findIndex(s => !s.done);
    let wn = 0;
    const rows = cur.sets.map((s, i) => {
      if (!s.warm) wn++;
      return setRow(cur, ex, s, i, s.warm ? null : wn, i === firstUndone && !cur.skipped);
    });
    el.replaceChildren(...rows);
  }

  function setRow(cur, ex, s, i, num, isNext) {
    const timed = ex.type === 'time';
    const hasW = ex.start != null;
    const label = s.warm ? 'Calentar' : `Serie ${num}`;
    const valText = `${hasW ? kgText(s.w) + ' × ' : ''}${s.r}${timed ? ' s' : ''}`;
    const chk = btn('wk-chk', s.done ? icon('check', 28) : (timed && !s.warm ? icon('play', 26) : icon('check', 28)),
      () => (s.done ? undoSet(cur, s) : (timed && !s.warm ? startTimed(cur, ex, s) : completeSet(cur, ex, s))),
      s.done ? 'Deshacer' : 'Hecho');
    if (s.done) {
      return h('div', { class: 'wk-set done' }, h('div', { class: 'wk-sethead' },
        h('div', { class: 'wk-setlab' }, label, h('small', null, valText)), chk));
    }
    const steps = h('div', { class: 'wk-steps' });
    if (hasW) steps.appendChild(h('div', { class: 'wk-st' }, stepper({
      value: s.w, step: ex.step || 2.5, min: 0, unit: 'kg', onChange: v => { s.w = v; persist(); }
    })));
    steps.appendChild(h('div', { class: 'wk-st' }, stepper({
      value: s.r, step: timed ? 5 : 1, min: timed ? 5 : 1, unit: timed ? 's' : '', onChange: v => { s.r = v; persist(); }
    })));
    const target = s.warm ? 'Suave' : `${cur.reps[0]}–${cur.reps[1]}${timed ? ' s' : ' reps'}`;
    return h('div', { class: `wk-set${isNext ? ' next' : ''}` },
      h('div', { class: 'wk-sethead' }, h('div', { class: 'wk-setlab' }, label, h('small', null, target)), chk), steps);
  }

  function drawBar() {
    const cur = S.list[S.idx];
    const last = S.idx === S.list.length - 1 || nextIncomplete(S.idx) < 0;
    let b;
    if (complete(cur)) b = btn('wk-primary', allComplete() ? 'Ver resumen' : 'Siguiente ejercicio', advance);
    else b = btn('wk-primary sec', last && nextIncomplete(S.idx) < 0 ? 'Terminar' : 'Saltar ejercicio', () => {
      cur.skipped = true; persist(); advance();
    });
    barEl.replaceChildren(b);
  }

  /* ---------- completar series ---------- */
  function undoSet(cur, s) {
    s.done = false; persist(); drawAll();
  }

  function completeSet(cur, ex, s) {
    haptic('light');
    s.done = true;
    if (!s.feel) s.feel = 'good';
    persist();
    if (s.warm) { drawAll(); return afterDone(cur, 45); }
    // sin reiniciar el metrónomo mientras la hoja está abierta
    stopMetro();
    drawTop(); drawBody(); drawBar();
    askFeel(feel => {
      s.feel = feel === 'pain' ? 'hard' : feel;
      s.pain = feel === 'pain';
      const res = afterSet({ exercise: { ...ex, reps: cur.reps || ex.reps }, set: s, feel: s.feel, reps: s.r, weight: s.w });
      if (!s.pain && res.nextWeight !== s.w) {
        cur.sets.forEach(x => { if (!x.warm && !x.done) x.w = res.nextWeight; });
      }
      toast(res.message, s.pain ? 'bad' : (/^Sube/.test(res.message) ? 'ok' : undefined));
      persist();
      drawAll();
      afterDone(cur, cur.rest);
    });
  }

  function afterDone(cur, restSec) {
    if (allComplete()) return later(showSummary, 400);
    const s = (store.get().settings || {}).restDefault;
    startRest(s != null && restSec > 45 ? s : restSec);
  }

  function askFeel(cb) {
    let picked = false;
    const pick = f => { if (picked) return; picked = true; sh.close(); cb(f); };
    const opt = (f, face, text) => h('button', { type: 'button', on: { click: () => pick(f) } }, h('b', null, face), text);
    const sh = sheet({
      title: '¿Cómo se sintió?',
      content: h('div', null,
        h('div', { class: 'wk-feel' }, opt('easy', '😌', 'Fácil'), opt('good', '🙂', 'Bien'), opt('hard', '😣', 'Al límite')),
        h('button', { class: 'wk-pain', type: 'button', on: { click: () => pick('pain') } }, 'Dolor')),
      actions: []
    });
    // cerrar sin elegir (fondo / deslizar / Esc) = "Bien"
    sh.onClose = () => pick('good');
  }

  /* ---------- overlay (descanso / cronómetro) ---------- */
  const C = 2 * Math.PI * 120;
  function buildOverlay() {
    const fg = svg('circle', { class: 'fg', cx: 150, cy: 150, r: 120, 'stroke-dasharray': C, 'stroke-dashoffset': 0 });
    const big = h('div', { class: 'wk-big' }, '');
    const sub = h('div', { class: 'wk-sub' }, '');
    const btns = h('div', { class: 'wk-ovbtns' });
    const el = h('div', { class: 'wk-ov' },
      h('div', { class: 'wk-ring' }, svg('svg', { viewBox: '0 0 300 300' }, svg('circle', { class: 'bg', cx: 150, cy: 150, r: 120 }), fg), big),
      sub, btns);
    wrap.appendChild(el);
    return {
      el, big, sub, btns,
      progress: f => fg.setAttribute('stroke-dashoffset', String(C * (1 - Math.max(0, Math.min(1, f))))),
    };
  }
  function closeOverlay() {
    if (!overlay) return;
    if (overlay.iv) stopEvery(overlay.iv);
    overlay.el.remove();
    overlay = null;
  }

  function nextUp() {
    const cur = S.list[S.idx];
    let e = cur, s = e.sets.findIndex(x => !x.done);
    if (s < 0 || e.skipped) {
      const i = nextIncomplete(S.idx);
      if (i < 0) return '';
      e = S.list[i]; s = e.sets.findIndex(x => !x.done);
    }
    const n = e.sets.slice(0, s + 1).filter(x => !x.warm).length;
    return `Siguiente: ${exOf(e).name} · ${e.sets[s].warm ? 'calentar' : `serie ${n}`}`;
  }

  function startRest(sec) {
    stopMetro();
    closeOverlay();
    let total = Math.max(5, sec), end = Date.now() + total * 1000, lastShown = -1;
    const ov = buildOverlay();
    overlay = ov;
    ov.sub.textContent = nextUp();
    const addT = d => {
      end += d * 1000;
      total = Math.max(total + (d > 0 ? d : 0), (end - Date.now()) / 1000);
      tick();
    };
    const finish = () => {
      closeOverlay();
      const cur = S.list[S.idx];
      if (complete(cur)) advance(); else drawAll();
    };
    ov.btns.append(
      btn('', '−15', () => addT(-15), 'Menos 15 segundos'),
      btn('', '+15', () => addT(15), 'Más 15 segundos'),
      btn('skip', 'Saltar', finish, 'Saltar descanso'));
    function tick() {
      const rem = (end - Date.now()) / 1000;
      if (rem <= 0) {
        beep('done'); haptic('success'); speak('Siguiente serie');
        return finish();
      }
      const shown = Math.ceil(rem);
      ov.big.textContent = fmtTime(shown);
      ov.progress(rem / total);
      if (shown !== lastShown) {
        if (shown <= 3) beep('tick');
        lastShown = shown;
      }
    }
    tick();
    ov.iv = every(tick, 200);
  }

  /* ---------- ejercicio por tiempo (plancha) ---------- */
  function startTimed(cur, ex, s) {
    stopMetro();
    closeOverlay();
    const target = s.r;
    const ov = buildOverlay();
    overlay = ov;
    let t0 = 0, phase = 'count', shown = 0, lastSec = -1;
    const cdStart = Date.now();
    ov.btns.append(btn('', 'Cancelar', () => closeOverlay(), 'Cancelar'));
    ov.sub.textContent = ex.name;
    const announce = n => { ov.big.textContent = String(n); ov.progress(0); beep('tick'); speak(String(n)); };
    const finish = () => {
      beep('done'); haptic('success'); speak('Listo');
      closeOverlay();
      s.done = true; s.feel = 'good'; s.r = target;
      persist(); drawAll();
      afterDone(cur, cur.rest);
    };
    const tick = () => {
      if (overlay !== ov) return;
      if (phase === 'count') { // cuenta regresiva 3-2-1 con marcas de tiempo absolutas
        const left = 3 - Math.floor((Date.now() - cdStart) / 1000);
        if (left > 0) { if (left !== shown) { shown = left; announce(left); } return; }
        phase = 'run'; t0 = Date.now();
        beep('go'); haptic('light'); speak('Ya');
        ov.sub.textContent = `de ${target} s`;
        ov.big.textContent = '0:00';
        return;
      }
      const sec = Math.floor((Date.now() - t0) / 1000);
      ov.big.textContent = fmtTime(sec);
      ov.progress(sec / target);
      if (sec !== lastSec) {
        lastSec = sec;
        if (target - sec <= 3 && target - sec > 0) beep('tick');
      }
      if (sec >= target) finish();
    };
    tick();
    ov.iv = every(tick, 200);
  }
  /* ---------- hojas ---------- */
  function openInfo(ex) {
    dropViewer(infoViewer);
    const gv = guideViewer(ex, { mode: 'steps', autoplay: true });
    viewers.add(gv);
    infoViewer = gv;
    const list = (items, cls, ic) => h('ul', { class: cls }, items.map(t => h('li', null, icon(ic, 20), t)));
    const infoSheet = sheet({
      title: ex.name,
      content: h('div', { class: 'wk-info' },
        infoViewer.el,
        h('div', { class: 'wk-chips' }, muscleChips(ex)),
        ex.setup && ex.setup.length ? h('ul', null, ex.setup.map(t => h('li', null, icon('info', 20), t))) : null,
        list(ex.cues, 'ok', 'check'),
        list(ex.errors, 'bad', 'x'),
        ex.breath ? h('div', { class: 'br' }, ex.breath) : null),
      actions: []
    });
    infoSheet.onClose = () => { dropViewer(gv); if (infoViewer === gv) infoViewer = null; };
  }

  function editSetup(m) {
    const saved = Object.assign({}, (store.get().machineSetup || {})[m.id]);
    const vals = {};
    const rows = m.settings.map(n => {
      const v = parseFloat(saved[n]);
      vals[n] = Number.isFinite(v) ? v : 1;
      return h('div', { class: 'wk-mset' }, h('span', null, n),
        stepper({ value: vals[n], step: 1, min: 0, unit: '', onChange: x => { vals[n] = x; } }));
    });
    const sh = sheet({
      title: m.name,
      content: h('div', null, rows),
      actions: [{
        label: 'Guardar', style: 'primary', onClick: () => {
          store.update(s => { s.machineSetup = s.machineSetup || {}; s.machineSetup[m.id] = {}; m.settings.forEach(n => { s.machineSetup[m.id][n] = String(vals[n]); }); });
          if (sh && sh.close) sh.close();
          drawBody();
        }
      }]
    });
  }

  function openAlternatives() {
    const cur = S.list[S.idx];
    if (cur.sets.some(s => s.done)) return toast('Ya hay series hechas');
    const alts = alternatives(cur.exerciseId, profile, gym, 4);
    if (!alts.length) return toast('Sin alternativas');
    const sh = sheet({
      title: 'Ocupada',
      content: h('div', null, alts.map(a => h('button', {
        class: 'wk-alt', type: 'button', on: { click: () => { sh.close(); swapTo(a); } }
      }, h('img', { src: a.img[0], alt: '', loading: 'lazy' }),
        h('span', null, a.name, h('small', null, (machineOf(a) || {}).name || '')) ))),
      actions: []
    });
  }

  function swapTo(a) {
    const cur = S.list[S.idx];
    const st = store.get();
    const w = suggestWeight(a.id, st, profile);
    const item = { reps: cur.reps, sets: work(cur).length, rest: cur.rest, warmup: warmup(w, a) };
    S.list[S.idx] = makeEntry(a, item, st, w);
    persist();
    drawAll();
  }

  function openPlates() {
    const cur = S.list[S.idx];
    const ex = exOf(cur);
    const first = cur.sets.find(s => !s.done && !s.warm) || work(cur)[0];
    let total = first ? first.w : 20;
    const box = h('div', { class: 'wk-plates' });
    const GREY = { 25: '#E5E5EA', 20: '#C7C7CC', 15: '#AEAEB2', 10: '#8E8E93', 5: '#636366', 2.5: '#48484A', 1.25: '#3A3A3C' };
    const draw = () => {
      const list = plates(total, 20);
      const g = svg('svg', { viewBox: '0 0 320 140', role: 'img', 'aria-label': 'Barra con discos' });
      const cy = 70;
      g.appendChild(svg('rect', { x: 8, y: cy - 4, width: 304, height: 8, rx: 4, fill: '#8E8E93' }));
      g.appendChild(svg('rect', { x: 150, y: cy - 7, width: 20, height: 14, rx: 3, fill: '#636366' }));
      [1, -1].forEach(dir => {
        let x = dir === 1 ? 176 : 144;
        list.forEach(p => {
          for (let i = 0; i < p.count; i++) {
            const hh = 36 + p.kg * 3.4, ww = 6 + Math.min(14, p.kg * 0.7);
            g.appendChild(svg('rect', {
              x: dir === 1 ? x : x - ww, y: cy - hh / 2, width: ww, height: hh, rx: 3, fill: GREY[p.kg]
            }));
            x += dir * (ww + 2);
          }
        });
      });
      const txt = total <= 20 ? 'Solo barra' : `Por lado: ${list.flatMap(p => Array(p.count).fill(p.kg)).join(' + ') || '—'}`;
      box.replaceChildren(g, h('div', { class: 'txt' }, txt),
        h('div', { class: 'tot' }, stepper({ value: total, step: 2.5, min: 20, unit: 'kg', onChange: v => { total = v; draw(); } })));
    };
    draw();
    sheet({ title: ex.name, content: box, actions: [] });
  }

  /* ---------- salir ---------- */
  function confirmExit() {
    const any = S.list.some(e => work(e).some(s => s.done));
    const sh = sheet({
      title: '¿Salir del entreno?',
      content: h('div'),
      actions: [
        { label: 'Seguir', style: 'primary', onClick: () => sh.close() },
        any ? { label: 'Terminar y guardar', style: 'secondary', onClick: () => { sh.close(); showSummary(); } } : null,
        { label: 'Salir sin guardar', style: 'danger', onClick: () => { sh.close(); discard(); } }
      ].filter(Boolean)
    });
  }
  function discard() {
    ss.del('forma.active'); ss.del('forma.plan');
    navigate('#/hoy');
  }

  /* ---------- resumen ---------- */
  function showSummary() {
    stopMetro(); closeOverlay();
    if (!S.endedAt) S.endedAt = Date.now();
    S.finished = true;
    persist();
    const st = store.get();
    const done = S.list.map(e => ({ e, ex: exOf(e), sets: work(e).filter(s => s.done) })).filter(x => x.sets.length);
    const totalSets = done.reduce((a, x) => a + x.sets.length, 0);
    const volume = Math.round(done.reduce((a, x) => a + x.sets.reduce((b, s) => b + (s.w || 0) * s.r, 0), 0));

    // Mejora frente a la última vez: más carga o, sin carga, más repeticiones/segundos.
    const improvement = x => {
      const prev = st.lastPerf && st.lastPerf[x.ex.id];
      if (!prev || !prev.sets || !prev.sets.length) return null;
      const pw = Math.max(...prev.sets.map(s => s.w || 0)), nw = Math.max(...x.sets.map(s => s.w || 0));
      if (nw > pw) return `+${Math.round((nw - pw) * 100) / 100} kg`;
      if (nw === pw) {
        const pr = prev.sets.reduce((a, s) => a + s.r, 0), nr = x.sets.reduce((a, s) => a + s.r, 0);
        if (nr > pr) return `+${nr - pr} ${x.ex.type === 'time' ? 's' : 'reps'}`;
      }
      return null;
    };

    const stat = (v, l) => h('div', { class: 'wk-stat' }, h('b', null, v), h('span', null, l));
    const rows = done.map(x => {
      const up = improvement(x);
      return h('div', { class: 'wk-row' },
        h('div', null, x.ex.name, h('small', null, x.sets.map(s => `${x.ex.start != null ? `${s.w}×` : ''}${s.r}`).join(' · '))),
        up ? h('span', { class: 'wk-up' }, '↑ ', up) : null);
    });
    let saving = false;
    const finish = () => {
      if (saving) return;
      saving = true;
      if (done.length) {
        const session = {
          id: `s${S.startedAt}`, date: new Date(S.startedAt).toISOString(), durationSec: elapsed(),
          exercises: done.map(x => ({
            exerciseId: x.ex.id, reps: x.e.reps,
            sets: x.sets.map(s => ({ w: s.w || 0, r: s.r, feel: s.feel || 'good', pain: !!s.pain }))
          }))
        };
        finishSession(store.get(), session);
        store.save();
      }
      ss.del('forma.active'); ss.del('forma.plan');
      navigate('#/hoy');
    };
    wrap.replaceChildren(
      h('div', { class: 'wk-sum' },
        h('div', { class: 'wk-done-ic' }, icon('check', 40)),
        h('h1', null, done.length ? '¡Listo!' : 'Sin series'),
        done.length ? h('div', { class: 'wk-stats' }, stat(fmtTime(elapsed()), 'Tiempo'), stat(String(totalSets), 'Series'), stat(volume.toLocaleString('es-MX'), 'kg')) : null,
        h('div', { class: 'wk-rows' }, rows)),
      h('div', { class: 'wk-bar' }, btn('wk-primary', 'Listo', finish)));
  }

  /* ---------- arranque ---------- */
  wrap.append(
    h('div', { class: 'wk-top' }, btn('wk-x', icon('x', 24), confirmExit, 'Cerrar'), segsEl, clockEl),
    bodyEl, barEl);
  mount(root, wrap);
  clockEl.textContent = fmtTime(elapsed());
  if ((st0.settings || {}).keepAwake !== false) { window.__formaWantAwake = true; keepAwake(true); }
  if (S.finished) showSummary(); else drawAll();

  return function cleanup() {
    stopMetro();
    intervals.forEach(clearInterval); intervals.clear();
    timeouts.forEach(clearTimeout); timeouts.clear();
    viewers.forEach(v => { try { v.destroy(); } catch { /* noop */ } }); viewers.clear();
    try { window.speechSynthesis && window.speechSynthesis.cancel(); } catch { /* noop */ }
    window.__formaWantAwake = false;
    keepAwake(false);
  };
}

