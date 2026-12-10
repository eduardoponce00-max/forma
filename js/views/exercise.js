import { h, icon, chip, muscleChips, stepper, bottomBar, navigate, speak, toast, sheet, emptyState, equipIcon, levelDots, savePlan, haptic, segmented } from '../ui.js';
import { store } from '../store.js';
import { guideViewer } from '../guide.js';
import { getExercise } from '../data/exercises.js';
import { EQUIP, MACHINES } from '../data/equipment.js';

async function tryImport(path) {
  try { return await import(path); } catch (e) { return null; }
}

/** Reduce la foto a 1280 px máx. y la devuelve como Blob JPEG. */
async function resizePhoto(file, max = 1280) {
  let src;
  let w;
  let hh;
  if (window.createImageBitmap) {
    try {
      src = await createImageBitmap(file, { imageOrientation: 'from-image' });
      w = src.width; hh = src.height;
    } catch (e) { src = null; }
  }
  if (!src) {
    const url = URL.createObjectURL(file);
    src = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    w = src.naturalWidth; hh = src.naturalHeight;
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
  const k = Math.min(1, max / Math.max(w, hh));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * k);
  canvas.height = Math.round(hh * k);
  canvas.getContext('2d').drawImage(src, 0, 0, canvas.width, canvas.height);
  if (src.close) src.close();
  return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('blob'))), 'image/jpeg', 0.85));
}

function section(iconName, title, rows, kind) {
  return h('section', { class: 'sec' },
    h('div', { class: 'sec-h' }, icon(iconName, 16), title),
    h('div', { class: 'lines' }, rows.map((t) => h('div', { class: 'line ' + kind },
      icon(kind === 'ok' ? 'check' : kind === 'bad' ? 'x' : 'chevron-right', 22), h('span', null, t)))));
}

export async function render(root, params = {}) {
  const ex = getExercise(params.id);
  if (!ex) {
    root.replaceChildren(
      h('button', { class: 'icon-btn', type: 'button', on: { click: () => navigate('#/ejercicios') } }, icon('chevron-left', 26)),
      emptyState('search', 'No encontrado'));
    return;
  }
  const state = store.get();
  const machine = ex.machine ? MACHINES.find((m) => m.id === ex.machine) : null;
  const eq = EQUIP.find((e) => e.id === ex.equip);

  const viewer = guideViewer(ex, { autoplay: true });
  viewer.el.classList.add('mv-hero');
  try { await viewer.ready; } catch (e) { /* sin guía */ }
  const voiceBtn = h('button', { class: 'icon-btn glass', type: 'button', 'aria-label': 'Escuchar', on: { click: () => { haptic('light'); speak(ex.voice); } } }, icon('volume', 24));
  const backBtn = h('button', { class: 'icon-btn glass', type: 'button', 'aria-label': 'Atrás', on: { click: () => { if (history.length > 1) history.back(); else navigate('#/ejercicios'); } } }, icon('chevron-left', 26));
  const hero = h('div', { class: 'hero' }, viewer.el, h('div', { class: 'hero-btns' }, backBtn, voiceBtn));

  const head = h('div', null,
    h('h1', { class: 'title1 ex-title' }, ex.name),
    h('div', { class: 'ex-chips' },
      chip(eq ? eq.name : ex.equip, { icon: equipIcon(ex.equip) }),
      levelDots(ex.level)),
    h('div', { style: 'margin-top:8px' }, muscleChips(ex)));

  const parts = [hero];
  if (viewer.hasSteps) {
    const seg = segmented([{ value: 'move', label: 'Movimiento' }, { value: 'steps', label: 'Paso a paso' }], 'move', (v) => {
      viewer.setMode(v);
      haptic('light');
    });
    parts.push(h('div', { class: 'gd-seg', style: 'margin:12px 0 0' }, seg));
    const list = h('div', { class: 'gd-steplist', style: 'margin-top:12px;background:var(--s1);border-radius:20px;padding:4px 16px' },
      viewer.steps.map((s, i) => h('button', {
        type: 'button',
        style: 'display:flex;align-items:center;gap:12px;width:100%;min-height:48px;text-align:left;padding:8px 0;font:500 17px/22px var(--font);color:var(--t1)',
        on: {
          click: () => {
            seg.setValue('steps');
            viewer.setMode('steps');
            viewer.setStep(i);
            hero.scrollIntoView({ behavior: 'smooth', block: 'start' });
            haptic('light');
          },
        },
      },
      h('span', { style: 'flex:none;width:28px;height:28px;border-radius:50%;display:flex;align-items:center;justify-content:center;font:700 15px/1 var(--font);background:' + (s.kind === 'avoid' ? 'var(--c-bad);color:#fff' : 'var(--c-ok);color:#000') }, String(i + 1)),
      h('span', null, s.t))));
    parts.push(list);
  }
  if (ex.analysis) {
    parts.push(h('button', { class: 'btn btn-secondary', type: 'button', style: 'width:100%;margin-top:12px', on: { click: openRecord } }, icon('camera', 22), h('span', null, 'Grabarme')));
  }
  parts.push(head);
  if (ex.setup && ex.setup.length) parts.push(section('settings', 'Ajuste', ex.setup, 'neutral'));
  parts.push(section('check', 'Claves', ex.cues || [], 'ok'));
  parts.push(section('x', 'Errores', ex.errors || [], 'bad'));
  if (ex.breath) parts.push(section('wind', 'Respira', [ex.breath], 'neutral'));
  if (machine) parts.push(machineCard(machine));

  // Mapa corporal pequeño
  const mapHost = h('div', { class: 'ex-map' });
  parts.push(mapHost);
  tryImport('../body.js').then((m) => {
    if (!m || !m.bodyMap || !mapHost.isConnected) return;
    try {
      const hl = { primary: ex.primary, secondary: ex.secondary };
      ['front', 'back'].forEach((side) => mapHost.appendChild(h('div', { class: 'bm bm-md', style: 'width:130px' }, m.bodyMap({ sex: state.profile.sex, side, size: 'md', highlight: hl }).el)));
    } catch (e) { /* sin mapa */ }
  });

  const doNow = h('button', { class: 'btn btn-primary', type: 'button', on: { click: startNow } }, icon('play', 20), 'Hacer ahora');

  root.classList.add('flush', 'has-bar');
  // Sin análisis de video (estiramientos, cardio, pliometría, olímpicos…): sin botón de técnica.
  root.replaceChildren(...parts, bottomBar(doNow));

  // "Grabarme": flujo de técnica en una hoja a pantalla casi completa (sin salir de la ficha)
  let recSheet = null;
  let recTq = null;
  async function openRecord() {
    if (recSheet) return;
    haptic('light');
    try { viewer.pause(); } catch (e) { /* noop */ }
    let mod;
    try { mod = await import('./technique.js'); } catch (e) { toast('No se pudo abrir', 'bad'); return; }
    if (recSheet) return;
    const host = h('div');
    const sh = sheet({ content: host });
    recSheet = sh;
    sh.el.style.height = 'calc(100vh - 12px)';
    sh.el.style.height = 'calc(100dvh - 12px)';
    sh.el.style.maxHeight = 'calc(100vh - 12px)';
    sh.el.style.maxHeight = 'calc(100dvh - 12px)';
    sh.onClose = () => {
      if (recTq) { recTq.destroy(); recTq = null; }
      recSheet = null;
      try { viewer.play(); } catch (e) { /* noop */ }
    };
    recTq = mod.mountTechnique(host, ex, { onClose: () => sh.close() });
  }

  async function startNow() {
    let weight = null;
    try {
      const r = await tryImport('../engine/routine.js');
      const s = store.get();
      if (r && r.suggestWeight) weight = r.suggestWeight(ex.id, s, s.profile);
      else if (ex.start) weight = ex.start[s.profile.sex] != null ? ex.start[s.profile.sex] : ex.start.m;
    } catch (e) { weight = ex.start ? ex.start.m : null; }
    savePlan({
      title: ex.name, focus: { exerciseId: ex.id },
      estMinutes: Math.round(ex.sets * 2.5),
      items: [{ exerciseId: ex.id, sets: ex.sets, reps: ex.reps, rest: ex.rest, weight, warmup: [] }],
    });
    navigate('#/entrenar');
  }

  function machineCard(m) {
    // Foto de catálogo 4:3 (la propia es opcional y la reemplaza).
    const img = h('img', { src: m.photo, alt: m.name, decoding: 'async' });
    img.addEventListener('error', () => { img.style.visibility = 'hidden'; });
    const mine = h('button', { class: 'mphoto-mine', type: 'button', 'aria-label': 'Usar mi foto' }, icon('camera', 18), 'Mi foto');
    const photo = h('div', { class: 'mphoto-big' }, img, mine);
    const input = h('input', { type: 'file', accept: 'image/*', capture: 'environment', style: 'display:none' });
    function setPhoto(url) {
      img.src = url; img.style.visibility = '';
      mine.replaceChildren(icon('camera', 18), 'Cambiar');
    }
    mine.addEventListener('click', () => input.click());
    input.addEventListener('change', async () => {
      const f = input.files && input.files[0];
      input.value = '';
      if (!f) return;
      try {
        const blob = await resizePhoto(f);
        await store.putPhoto(m.id, blob);
        const url = await store.getPhotoURL(m.id);
        if (url) setPhoto(url);
        haptic('success');
        toast('Foto guardada', 'ok');
      } catch (e) {
        console.warn('[exercise] foto', e);
        toast('No se pudo guardar', 'bad');
      }
    });
    store.getPhotoURL(m.id).then((u) => { if (u && photo.isConnected) setPhoto(u); });

    const saved = () => (store.get().machineSetup[m.id] || {});
    const rows = m.settings.map((name) => {
      const cur = parseInt(saved()[name], 10);
      return h('div', { class: 'mach-set' },
        h('span', { class: 'headline' }, name),
        stepper({
          value: Number.isFinite(cur) ? cur : 1, step: 1, min: 1, max: 20,
          onChange: (v) => store.update((s) => {
            if (!s.machineSetup[m.id]) s.machineSetup[m.id] = {};
            s.machineSetup[m.id][name] = String(v);
          }),
        }));
    });
    return h('section', { class: 'sec' },
      h('div', { class: 'sec-h' }, icon('machine', 16), 'Mi máquina'),
      h('div', { class: 'card mach' },
        photo,
        h('div', { class: 'mach-title' },
          h('div', { class: 'headline' }, m.name),
          m.alias ? h('div', { class: 'footnote t2' }, m.alias) : null),
        rows, input));
  }
  return () => { if (recSheet) recSheet.close(); viewer.destroy(); try { if ('speechSynthesis' in window) speechSynthesis.cancel(); } catch (e) { /* noop */ } };
}
