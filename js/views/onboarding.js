import { h, icon, bottomBar, navigate, haptic, levelDots, machineCard } from '../ui.js';
import { store } from '../store.js';
import { EQUIP, MACHINES } from '../data/equipment.js';

/** Cuadrícula de "mi gym" (compartida con Ajustes). Muta `gym` y llama onChange(gym). */
export function gymGrid(gym, onChange) {
  const wrap = h('div');
  const tile = (iconName, label, on, onTap) => h('button', {
    class: 'gtile' + (on ? ' sel' : ''), type: 'button', on: { click: () => { haptic('light'); onTap(); } },
  }, h('span', { class: 'tick' }, icon('check', 14)), icon(iconName, 28), h('span', null, label));

  function toggleIn(list, id) {
    const i = list.indexOf(id);
    if (i >= 0) list.splice(i, 1); else list.push(id);
  }

  function draw() {
    wrap.replaceChildren(
      h('div', { class: 'gym-grid' }, EQUIP.map((e) => tile(e.icon, e.name, gym.equip.includes(e.id), () => {
        const was = gym.equip.includes(e.id);
        toggleIn(gym.equip, e.id);
        MACHINES.filter((m) => m.equip === e.id).forEach((m) => {
          const has = gym.machines.includes(m.id);
          if (was && has) toggleIn(gym.machines, m.id);
          if (!was && !has) gym.machines.push(m.id);
        });
        onChange && onChange(gym); draw();
      }))),
      h('div', { class: 'footnote t2 gym-sec' }, 'Máquinas'),
      h('div', { class: 'mgrid' }, MACHINES.map((m) => machineCard(m, {
        selected: gym.machines.includes(m.id),
        onClick: (card) => {
          haptic('light');
          toggleIn(gym.machines, m.id);
          if (gym.machines.includes(m.id) && !gym.equip.includes(m.equip)) { gym.equip.push(m.equip); onChange && onChange(gym); draw(); return; }
          card.setSelected(gym.machines.includes(m.id));
          onChange && onChange(gym);
        },
      }))));
  }
  draw();
  return wrap;
}

export function render(root) {
  const st = store.get();
  const draft = {
    name: st.profile.name || '',
    sex: st.profile.sex || 'm',
    level: st.profile.level || 1,
    goal: st.profile.goal || 'muscle',
    gym: { equip: [...st.gym.equip], machines: [...st.gym.machines] },
  };
  let step = 0;
  let dir = 'fwd';

  const page = h('div', { class: 'ob' });
  root.replaceChildren(page);

  function choice(selected, onTap, ...kids) {
    return h('button', { class: 'big' + (selected ? ' sel' : ''), type: 'button', on: { click: () => { haptic('light'); onTap(); } } }, kids);
  }

  function stepWho() {
    const input = h('input', {
      class: 'field', type: 'text', placeholder: 'Tu nombre (opcional)', value: draft.name, maxlength: 24,
      autocomplete: 'given-name', enterkeyhint: 'done',
      on: { input: (e) => { draft.name = e.target.value; } },
    });
    const pair = h('div', { class: 'pair' });
    const draw = () => pair.replaceChildren(
      choice(draft.sex === 'm', () => { draft.sex = 'm'; draw(); }, icon('user', 36), 'Hombre'),
      choice(draft.sex === 'f', () => { draft.sex = 'f'; draw(); }, icon('user', 36), 'Mujer'));
    draw();
    return [h('h1', { class: 'largeTitle' }, '¿Quién entrena?'), h('div', { style: 'height:24px' }), input, h('div', { style: 'height:16px' }), pair];
  }

  function stepLevel() {
    const pair = h('div', { class: 'pair' });
    const chips = h('div', { class: 'chips' });
    const goals = [['muscle', 'Músculo'], ['strength', 'Fuerza'], ['tone', 'Tonificar']];
    const draw = () => {
      pair.replaceChildren(
        choice(draft.level === 1, () => { draft.level = 1; draw(); }, levelDots(1), 'Empiezo'),
        choice(draft.level === 2, () => { draft.level = 2; draw(); }, levelDots(2), 'Ya entreno'));
      chips.replaceChildren(...goals.map(([id, label]) => h('button', {
        class: 'pick' + (draft.goal === id ? ' on' : ''), type: 'button',
        on: { click: () => { haptic('light'); draft.goal = id; draw(); } },
      }, label)));
    };
    draw();
    return [h('h1', { class: 'largeTitle' }, 'Tu nivel'), h('div', { style: 'height:24px' }), pair,
      h('div', { class: 'title2 ob-label' }, 'Objetivo'), chips];
  }

  function stepGym() {
    return [h('h1', { class: 'largeTitle' }, '¿Qué hay en tu gym?'), h('div', { class: 'callout t2 lead' }, 'Toca para quitar lo que no tengas.'),
      gymGrid(draft.gym)];
  }

  function finish() {
    store.update((s) => {
      s.profile.name = draft.name.trim();
      s.profile.sex = draft.sex;
      s.profile.level = draft.level;
      s.profile.goal = draft.goal;
      s.profile.onboarded = true;
      s.gym = { equip: draft.gym.equip, machines: draft.gym.machines, seen: s.gym.seen };
    });
    haptic('success');
    navigate('#/hoy');
  }

  function draw() {
    const body = [stepWho, stepLevel, stepGym][step]();
    const last = step === 2;
    page.replaceChildren(
      h('div', { class: 'ob-dots' }, [0, 1, 2].map((i) => h('i', { class: i === step ? 'on' : '' }))),
      h('div', { class: 'ob-step' + (dir === 'back' ? ' back' : '') }, body),
      bottomBar(
        step > 0 ? h('button', { class: 'btn btn-secondary btn-icon', type: 'button', 'aria-label': 'Atrás', on: { click: () => { dir = 'back'; step--; draw(); } } }, icon('chevron-left', 24)) : null,
        h('button', { class: 'btn btn-primary', type: 'button', on: { click: () => { if (last) finish(); else { dir = 'fwd'; step++; draw(); } } } }, last ? 'Listo' : 'Siguiente')));
  }
  draw();
}
