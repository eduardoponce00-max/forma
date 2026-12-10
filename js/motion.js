import { h, icon } from './ui.js';

const HOLD_A = 0.6;
const HOLD_B = 0.4;
const ease = (u) => (u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2);
const fmt = (n) => (Math.round(n * 10) / 10).toString().replace(/\.0$/, '');

/* Proporción de la foto → --ar en el visor. El alto se adapta (ancho / proporción,
   limitado a [200px, 62vh] por CSS): fotos verticales dan un héroe más alto. */
export function setAspect(el, w, hh) {
  if (!(w > 0 && hh > 0)) return;
  el.style.setProperty('--ar', (w / hh).toFixed(4));
}
export function bindAspect(el, img) {
  const apply = () => setAspect(el, img.naturalWidth, img.naturalHeight);
  if (img.complete && img.naturalWidth) apply();
  else img.addEventListener('load', apply, { once: true });
}

/**
 * Visor de movimiento: dos fotos reales con crossfade sincronizado al tempo.
 * Devuelve {el, play(), pause(), setSpeed(x), destroy()}.
 */
export function motionViewer(exercise, { autoplay = true, compact = false, speed = 1 } = {}) {
  const tempo = Array.isArray(exercise.tempo) ? exercise.tempo : [2, 1];
  const phase = Array.isArray(exercise.phase) ? exercise.phase : ['Baja', 'Sube'];
  const imgs = exercise.img || [];
  const reduced = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  const mkImg = (src, cls) => h('img', { class: 'mv-img ' + cls, src: src || '', alt: '', draggable: 'false', decoding: 'async' });
  // Copia desenfocada y oscurecida: rellena la caja (sin barras negras) detrás de la foto completa.
  const bgImg = h('img', { class: 'mv-bg', src: imgs[0] || '', alt: '', draggable: 'false', decoding: 'async', 'aria-hidden': 'true' });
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

  const el = h('div', { class: 'mv' + (compact ? ' compact' : '') },
    bgImg, stage, h('div', { class: 'mv-shade' }), pill, ctrls, playIcon);

  imgs.forEach((_, i) => { /* precarga */ const im = new Image(); im.src = imgs[i]; });
  [imgA, imgB, bgImg].forEach((im) => im.addEventListener('error', () => { im.style.visibility = 'hidden'; }));
  bindAspect(el, imgA);

  let playing = false;
  let visible = true;
  let frozen = null; // null | 'A' | 'B'
  let t = 0;
  let last = 0;
  let raf = 0;
  let lastLabel = '';
  const segs = () => [HOLD_A, tempo[0], HOLD_B, tempo[1]];

  function setLabel(idx) {
    // 0 hold A, 1 A→B, 2 hold B, 3 B→A
    const toB = idx === 0 || idx === 1;
    const key = (toB ? 0 : 1) + ':' + speed;
    if (key === lastLabel) return;
    lastLabel = key;
    phaseName.textContent = phase[toB ? 0 : 1];
    phaseTime.textContent = fmt(tempo[toB ? 0 : 1] / speed) + ' s';
  }

  function draw(p, barP, idx) {
    imgB.style.opacity = p;
    // Sin zoom: la foto siempre se ve completa.
    bar.style.transform = 'scaleX(' + barP.toFixed(3) + ')';
    setLabel(idx);
  }

  function frame(now) {
    raf = 0;
    if (!running()) return;
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    t += dt * speed;
    const s = segs();
    const total = s[0] + s[1] + s[2] + s[3];
    t %= total;
    let acc = 0;
    let idx = 0;
    while (idx < 3 && t >= acc + s[idx]) { acc += s[idx]; idx++; }
    const u = s[idx] ? (t - acc) / s[idx] : 1;
    if (idx === 0) draw(0, 0, 0);
    else if (idx === 1) draw(ease(u), u, 1);
    else if (idx === 2) draw(1, 0, 2);
    else draw(1 - ease(u), u, 3);
    raf = requestAnimationFrame(frame);
  }

  const running = () => playing && visible && !document.hidden && !frozen;

  function kick() {
    el.classList.toggle('paused', !playing);
    if (running() && !raf) { last = performance.now(); raf = requestAnimationFrame(frame); }
  }

  function applyFrozen() {
    el.classList.toggle('frozen', !!frozen);
    freezeBtn.textContent = frozen || 'A|B';
    if (frozen) {
      stage.classList.add('snap');
      draw(frozen === 'B' ? 1 : 0, 0, frozen === 'B' ? 2 : 0);
      t = frozen === 'B' ? HOLD_A + tempo[0] : 0;
    } else {
      stage.classList.remove('snap');
      t = t; // reanuda desde la posición congelada
    }
    kick();
  }

  el.addEventListener('click', (e) => {
    if (e.target.closest('.mv-btn')) return;
    api[playing ? 'pause' : 'play']();
  });
  speedBtn.addEventListener('click', () => api.setSpeed(speed === 1 ? 0.5 : 1));
  freezeBtn.addEventListener('click', () => {
    frozen = frozen === null ? 'A' : frozen === 'A' ? 'B' : null;
    applyFrozen();
  });

  let io = null;
  if ('IntersectionObserver' in window) {
    io = new IntersectionObserver((entries) => {
      visible = entries[entries.length - 1].isIntersecting;
      kick();
    }, { threshold: 0.1 });
    io.observe(el);
  }
  const onVis = () => kick();
  document.addEventListener('visibilitychange', onVis);

  const api = {
    el,
    play() { playing = true; kick(); },
    pause() { playing = false; if (raf) { cancelAnimationFrame(raf); raf = 0; } kick(); },
    setSpeed(x) {
      speed = x;
      speedBtn.classList.toggle('on', x < 1);
      lastLabel = '';
      const s = segs();
      if (frozen) return;
      const total = s[0] + s[1] + s[2] + s[3];
      setLabel(t < s[0] ? 0 : t < s[0] + s[1] ? 1 : t < s[0] + s[1] + s[2] ? 2 : 3);
      void total;
    },
    destroy() {
      playing = false;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      if (io) io.disconnect();
      document.removeEventListener('visibilitychange', onVis);
    },
  };

  speedBtn.classList.toggle('on', speed < 1);
  draw(0, 0, 0);
  playing = !!autoplay;
  kick();
  return api;
}
