import { h, icon, chip, segmented, bottomBar, navigate, toast, emptyState, equipIcon, savePlan, MUSCLE_NAMES } from '../ui.js';
import { store } from '../store.js';
import { EQUIP, MACHINES, isAvailable } from '../data/equipment.js';
import { EXERCISES } from '../data/exercises.js';

const TAB_KEY = 'forma.libtab';
const getTab = () => { try { return sessionStorage.getItem(TAB_KEY) || 'equipo'; } catch (e) { return 'equipo'; } };
const setTab = (v) => { try { sessionStorage.setItem(TAB_KEY, v); } catch (e) { /* noop */ } };

const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

function exRow(ex, profile) {
  const chips = [...ex.primary.map((m) => chip(MUSCLE_NAMES[m] || m, { color: 'primary' })),
    ...ex.secondary.map((m) => chip(MUSCLE_NAMES[m] || m, { color: 'secondary' }))].slice(0, 3);
  return h('button', {
    class: 'xrow' + (isAvailable(ex, profile) ? '' : ' dim'), type: 'button',
    on: { click: () => navigate('#/ejercicio/' + ex.id) },
  },
  h('img', { class: 'xt', src: ex.img[1] || ex.img[0], alt: '', loading: 'lazy', draggable: 'false' }),
  h('div', { class: 'xm' }, h('div', { class: 'xn' }, ex.name), h('div', { class: 'chips' }, chips)),
  h('div', { class: 'xe' }, icon(equipIcon(ex.equip), 20), icon('chevron-right', 20)));
}

function exList(list, profile) {
  if (!list.length) return emptyState('search', 'Sin resultados');
  return h('div', { class: 'xlist fade-in' }, list.map((e) => exRow(e, profile)));
}

function searchField(onInput, value = '') {
  return h('div', { class: 'search' }, icon('search', 20),
    h('input', { class: 'field', type: 'search', placeholder: 'Buscar', value, autocomplete: 'off', enterkeyhint: 'search', on: { input: (e) => onInput(e.target.value) } }));
}

export async function render(root, params = {}) {
  const st = store.get();
  const profile = st; // isAvailable lee .gym
  const mode = params.mode;
  const id = params.id;

  if (mode === 'equipo' && id) return renderEquipList(root, id, st, profile);
  if (mode === 'musculo' && id) return renderMuscleList(root, id, profile);
  return renderRoot(root, st, profile);
}

/* ---------- Raíz: Equipo | Músculo ---------- */
async function renderRoot(root, st, profile) {
  let tab = getTab();
  let query = '';
  const content = h('div');
  const head = h('div', { class: 'head' }, h('h1', { class: 'largeTitle' }, 'Ejercicios'));
  const seg = segmented([{ value: 'equipo', label: 'Equipo' }, { value: 'musculo', label: 'Músculo' }], tab, (v) => { tab = v; setTab(v); draw(); });
  const search = searchField((v) => { query = v.trim(); draw(); });
  const searchWrap = h('div', { style: 'margin-bottom:12px' }, search);
  const segWrap = h('div', { style: 'margin-bottom:20px' }, seg);
  root.replaceChildren(head, searchWrap, segWrap, content);

  let bodyMapFn = null;
  try { bodyMapFn = (await import('../body.js')).bodyMap; } catch (e) { /* sin mapa */ }
  let side = 'front';
  let map = null;

  function equipTab() {
    const tiles = EQUIP.map((e) => h('button', { class: 'tile', type: 'button', on: { click: () => navigate('#/ejercicios/equipo/' + e.id) } },
      icon(e.icon, 32),
      h('div', null, h('div', { class: 'tn' }, e.name), h('div', { class: 'tc' }, EXERCISES.filter((x) => x.equip === e.id).length + ' ejercicios'))));
    const mine = MACHINES.filter((m) => st.gym.machines.includes(m.id));
    const mTiles = mine.map((m) => {
      const t = h('button', { class: 'tile', type: 'button', on: { click: () => navigate('#/ejercicios/equipo/' + m.id) } },
        icon(EQUIP.find((e) => e.id === m.equip).icon, 28),
        h('div', null, h('div', { class: 'tn' }, m.name), h('div', { class: 'tc' }, EXERCISES.filter((x) => x.machine === m.id).length + ' ejercicios')));
      store.getPhotoURL(m.id).then((u) => {
        if (!u || !t.isConnected) return;
        t.classList.add('photo');
        t.prepend(h('div', { class: 'ph-shade' }));
        t.prepend(h('img', { class: 'ph', src: u, alt: '' }));
        const ic = t.querySelector('.ic'); if (ic) ic.remove();
      });
      return t;
    });
    return h('div', { class: 'fade-in' }, h('div', { class: 'tiles' }, tiles),
      mine.length ? h('div', { class: 'title2 sec-title' }, 'Mis máquinas') : null,
      mine.length ? h('div', { class: 'tiles' }, mTiles) : null);
  }

  function muscleTab() {
    if (!bodyMapFn) return emptyState('body', 'Mapa no disponible');
    map = bodyMapFn({ sex: profile.profile.sex, side, size: 'lg', onTap: (slug) => navigate('#/ejercicios/musculo/' + slug) });
    const sideSeg = segmented([{ value: 'front', label: 'Frente' }, { value: 'back', label: 'Espalda' }], side, (v) => { side = v; map.setSide(v); });
    return h('div', { class: 'fade-in' }, h('div', { style: 'max-width:240px;margin:0 auto 16px' }, sideSeg),
      h('div', { class: 'bm bm-lg' }, map.el),
      h('div', { class: 'footnote t2', style: 'text-align:center;margin-top:12px' }, 'Toca un músculo'));
  }

  function draw() {
    if (query) {
      const q = norm(query);
      segWrap.style.display = 'none';
      content.replaceChildren(exList(EXERCISES.filter((e) => norm(e.name).includes(q)), profile));
      return;
    }
    segWrap.style.display = '';
    content.replaceChildren(tab === 'equipo' ? equipTab() : muscleTab());
  }
  draw();
}

/* ---------- Lista filtrada ---------- */
function listShell(root, title, items, profile, bottom) {
  let query = '';
  const listHost = h('div');
  const draw = () => {
    const q = norm(query);
    listHost.replaceChildren(exList(q ? items.filter((e) => norm(e.name).includes(q)) : items, profile));
  };
  const back = h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Atrás', on: { click: () => navigate('#/ejercicios') } }, icon('chevron-left', 26));
  root.classList.toggle('has-bar', !!bottom);
  root.replaceChildren(
    h('div', { class: 'lib-head' }, back, h('h1', { class: 'title1' }, title)),
    h('div', { style: 'margin-bottom:12px' }, searchField((v) => { query = v.trim(); draw(); })),
    listHost, bottom || null);
  draw();
}

function makeRoutineBtn(label, focus) {
  return bottomBar(h('button', {
    class: 'btn btn-primary', type: 'button',
    on: {
      click: async () => {
        try {
          const { generate } = await import('../engine/routine.js');
          const s = store.get();
          let minutes = 45;
          try { minutes = JSON.parse(sessionStorage.getItem('forma.home') || '{}').minutes || 45; } catch (e) { /* noop */ }
          const plan = generate({ focus, minutes, profile: s.profile, gym: s.gym, state: s });
          if (!plan || !plan.items || !plan.items.length) throw new Error('vacío');
          savePlan(plan);
          navigate('#/entrenar');
        } catch (e) {
          console.warn('[library] rutina', e);
          toast('No se pudo crear la rutina', 'bad');
        }
      },
    },
  }, icon('play', 20), label));
}

function renderEquipList(root, id, st, profile) {
  const eq = EQUIP.find((e) => e.id === id);
  const mc = MACHINES.find((m) => m.id === id);
  if (!eq && !mc) { navigate('#/ejercicios'); return; }
  const items = EXERCISES.filter((e) => (eq ? e.equip === id : e.machine === id));
  listShell(root, eq ? eq.name : mc.name, items, profile,
    makeRoutineBtn(eq ? 'Rutina con este equipo' : 'Rutina con esta máquina', eq ? { equip: id } : { machine: id }));
}

function renderMuscleList(root, slug, profile) {
  const items = EXERCISES.filter((e) => e.primary.includes(slug) || e.secondary.includes(slug))
    .sort((a, b) => Number(b.primary.includes(slug)) - Number(a.primary.includes(slug)));
  listShell(root, MUSCLE_NAMES[slug] || slug, items, profile, null);
}
