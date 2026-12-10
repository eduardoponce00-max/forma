import { h, icon, segmented, toggle, sheet, toast, prefetchExercises } from '../ui.js';
import { EXERCISES } from '../data/exercises.js';
import { store } from '../store.js';
import { gymGrid } from './onboarding.js';

const group = (title, ...items) => h('div', null,
  title ? h('div', { class: 'group-t' }, title) : null,
  h('div', { class: 'group' }, items));

const row = (label, control, iconName) => h('div', { class: 'item' },
  h('span', { class: 'lbl' }, iconName ? icon(iconName, 22) : null, label), control);

const stackRow = (label, control) => h('div', { class: 'item stack' }, h('span', null, label), control);

const tapRow = (label, iconName, onClick, { value, danger } = {}) => h('button', {
  class: 'item tapable' + (danger ? ' danger' : ''), type: 'button', on: { click: onClick },
}, h('span', { class: 'lbl' }, iconName ? icon(iconName, 22) : null, label),
value !== undefined ? h('span', { class: 'val' }, value, icon('chevron-right', 20)) : null);

export function render(root) {
  const st = store.get();
  const set = (fn) => store.update(fn);

  // Perfil
  const nameInput = h('input', {
    class: 'nm', type: 'text', placeholder: 'Opcional', value: st.profile.name, maxlength: 24, autocomplete: 'given-name',
    on: { change: (e) => set((s) => { s.profile.name = e.target.value.trim(); }) },
  });

  const gymValue = () => store.get().gym.machines.length + ' máquinas';
  const gymRow = tapRow('Mi gimnasio', 'gym', openGym, { value: gymValue() });

  function openGym() {
    const s = store.get();
    const grid = gymGrid(s.gym, () => store.save());
    sheet({
      title: '¿Qué hay en tu gym?', content: grid,
      actions: [{ label: 'Listo', style: 'primary' }],
    }).onClose = () => {
      const v = gymRow.querySelector('.val');
      if (v) v.firstChild.textContent = gymValue();
    };
  }

  const fileIn = h('input', { type: 'file', accept: 'application/json,.json', style: 'display:none' });
  fileIn.addEventListener('change', async () => {
    const f = fileIn.files && fileIn.files[0];
    fileIn.value = '';
    if (!f) return;
    try {
      const ok = store.importJSON(await f.text());
      if (!ok) throw new Error('inválido');
      toast('Copia importada', 'ok');
      setTimeout(() => location.reload(), 600);
    } catch (e) {
      toast('Archivo no válido', 'bad');
    }
  });

  function exportData() {
    const blob = new Blob([store.exportJSON()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = h('a', { href: url, download: 'forma-copia-' + new Date().toISOString().slice(0, 10) + '.json' });
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    toast('Copia exportada', 'ok');
  }

  function confirmReset() {
    sheet({
      title: '¿Borrar todo?',
      content: h('div', { class: 'callout t2' }, 'Se borran rutinas, historial y fotos de este dispositivo. No se puede deshacer.'),
      actions: [
        {
          label: 'Borrar todo', style: 'danger',
          onClick: () => { store.reset(); setTimeout(() => { location.hash = '#/hoy'; location.reload(); }, 400); return false; },
        },
        { label: 'Cancelar', style: 'secondary' },
      ],
    });
  }

  // Descargar todo (fotos + guías) a la caché 'forma-media' para usar sin internet.
  let dlBusy = false;
  const dlBar = h('i');
  const dlProg = h('div', { class: 'dl-prog', style: 'display:none;margin:0 16px 14px' }, dlBar);
  const dlVal = h('span', { class: 'val' }, '');
  const dlRow = h('button', { class: 'item tapable', type: 'button', on: { click: startDownload } },
    h('span', { class: 'lbl' }, icon('download', 22), 'Descargar para usar sin internet'), dlVal);
  async function startDownload() {
    if (dlBusy) return;
    if (!navigator.onLine) { toast('Sin conexión', 'bad'); return; }
    dlBusy = true;
    dlProg.style.display = '';
    dlBar.style.width = '0%';
    dlVal.textContent = '0%';
    try {
      await prefetchExercises(EXERCISES.map((e) => e.id), (d, total) => {
        const p = total ? Math.round((d / total) * 100) : 100;
        dlBar.style.width = p + '%';
        dlVal.textContent = p + '%';
      });
      dlVal.textContent = '';
      dlVal.replaceChildren(icon('check', 20));
      toast('Listo para usar sin internet', 'ok');
    } catch (e) {
      dlVal.textContent = '';
      toast('No se pudo descargar', 'bad');
    }
    dlBusy = false;
    setTimeout(() => { dlProg.style.display = 'none'; }, 1200);
  }

  const toggles = (key) => toggle(!!st.settings[key], (v) => set((s) => { s.settings[key] = v; }));

  root.replaceChildren(
    h('div', { class: 'head' }, h('h1', { class: 'largeTitle' }, 'Ajustes')),

    group('Perfil',
      row('Nombre', nameInput),
      stackRow('Sexo', segmented([{ value: 'm', label: 'Hombre' }, { value: 'f', label: 'Mujer' }], st.profile.sex, (v) => set((s) => { s.profile.sex = v; }))),
      stackRow('Nivel', segmented([{ value: 1, label: 'Empiezo' }, { value: 2, label: 'Ya entreno' }], st.profile.level, (v) => set((s) => { s.profile.level = v; }))),
      stackRow('Objetivo', segmented([{ value: 'muscle', label: 'Músculo' }, { value: 'strength', label: 'Fuerza' }, { value: 'tone', label: 'Tonificar' }], st.profile.goal, (v) => set((s) => { s.profile.goal = v; })))),

    group('Mi gimnasio', gymRow),

    group('Entrenamiento',
      stackRow('Descanso por defecto', segmented(
        [{ value: 'auto', label: 'Auto' }, { value: 60, label: '60' }, { value: 90, label: '90' }, { value: 120, label: '120' }, { value: 180, label: '180' }],
        st.settings.restDefault == null ? 'auto' : st.settings.restDefault,
        (v) => set((s) => { s.settings.restDefault = v === 'auto' ? null : v; }))),
      row('Metrónomo', toggles('metronome'), 'music')),

    group('Voz y sonido',
      row('Voz', toggles('voice'), 'volume'),
      row('Sonidos', toggles('sounds'), 'timer'),
      row('Vibración', toggles('haptics'), 'rotate')),

    group('Pantalla',
      stackRow('Tema', segmented([{ value: 'auto', label: 'Auto' }, { value: 'dark', label: 'Oscuro' }, { value: 'light', label: 'Claro' }], st.settings.theme, (v) => set((s) => { s.settings.theme = v; }))),
      row('Mantener encendida', toggles('keepAwake'))),

    group('Datos',
      h('div', { class: 'dl-wrap' }, dlRow, dlProg),
      tapRow('Exportar copia', 'download', exportData),
      tapRow('Importar copia', 'upload', () => fileIn.click()),
      tapRow('Borrar todo', 'trash', confirmReset, { danger: true })),

    h('div', { class: 'foot footnote' }, 'Forma 1.0'),
    fileIn);
}
