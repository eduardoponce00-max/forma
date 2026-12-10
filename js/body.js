// Mapa corporal SVG. Paths: react-native-body-highlighter (MIT), ver body-data.js.
// Mapeo: tibialis -> calves; head/hair/hands/feet/knees/ankles + contorno = silueta neutra.
import { BODY_DATA } from './body-data.js';

export const MUSCLES = ['chest', 'deltoids', 'biceps', 'triceps', 'forearm', 'abs', 'obliques', 'trapezius', 'upper-back', 'lower-back', 'gluteal', 'quadriceps', 'hamstring', 'adductors', 'calves', 'neck'];

const NS = 'http://www.w3.org/2000/svg';
const HEIGHTS = { sm: 120, md: 260, lg: 380 };
const NAMES = { chest: 'pecho', deltoids: 'hombro', biceps: 'bíceps', triceps: 'tríceps', forearm: 'antebrazo', abs: 'abdomen', obliques: 'oblicuos', trapezius: 'trapecio', 'upper-back': 'espalda alta', 'lower-back': 'espalda baja', gluteal: 'glúteo', quadriceps: 'cuádriceps', hamstring: 'femoral', adductors: 'aductores', calves: 'pantorrilla', neck: 'cuello' };

const C_PRIMARY = 'var(--c-primary,#FF7A1A)';
const C_SECOND = 'var(--c-secondary,#FFD60A)';
const C_BASE = 'var(--surface2,#2C2C2E)';
const C_SEP = 'var(--sep,rgba(255,255,255,.08))';
const C_SIL = 'var(--surface3,#3A3A3C)';

function svgEl(tag, attrs) {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  return e;
}

export function bodyMap({ sex = 'm', side = 'front', highlight = { primary: [], secondary: [] }, onTap = null, size = 'md', recovery = null } = {}) {
  const g = BODY_DATA[sex === 'f' ? 'f' : 'm'];
  const state = { side: side === 'back' ? 'back' : 'front', hl: normalize(highlight) };
  const H = HEIGHTS[size] || HEIGHTS.md;
  const svg = svgEl('svg', { role: 'img', focusable: 'false' });
  svg.style.display = 'block';
  svg.style.maxWidth = '100%';
  svg.style.overflow = 'visible';
  const wrap = document.createElement('div');
  wrap.className = 'body-map';
  wrap.style.cssText = 'display:inline-block;line-height:0;';
  wrap.appendChild(svg);
  let nodes = {};

  function normalize(h) {
    h = h || {};
    return { primary: h.primary || [], secondary: h.secondary || [] };
  }

  function colorFor(slug) {
    const { primary, secondary } = state.hl;
    if (primary.includes(slug)) return { fill: C_PRIMARY, op: 1 };
    if (secondary.includes(slug)) return { fill: C_SECOND, op: 1 };
    if (!primary.length && !secondary.length && recovery && recovery[slug] != null) {
      const v = Math.max(0, Math.min(1, +recovery[slug]));
      if (v > 0) return { fill: `color-mix(in srgb, #30D158 ${Math.round(v * 85)}%, ${C_BASE})`, op: 1, fb: '#30D158', fbOp: v * 0.85 };
    }
    return { fill: C_BASE, op: 1 };
  }

  function paint() {
    for (const slug in nodes) {
      const c = colorFor(slug);
      const n = nodes[slug];
      n.style.fill = c.fb ? c.fb : c.fill;
      n.style.fillOpacity = c.fb ? c.fbOp : 1;
      if (c.fb && window.CSS && CSS.supports('fill', 'color-mix(in srgb, red 50%, blue)')) { n.style.fill = c.fill; n.style.fillOpacity = 1; }
    }
    const p = state.hl.primary.map(s => NAMES[s]).filter(Boolean);
    const s2 = state.hl.secondary.map(s => NAMES[s]).filter(Boolean);
    let label = `Cuerpo ${sex === 'f' ? 'femenino' : 'masculino'}, ${state.side === 'front' ? 'frente' : 'espalda'}`;
    if (p.length) label += `. Principal: ${p.join(', ')}`;
    if (s2.length) label += `. Secundario: ${s2.join(', ')}`;
    svg.setAttribute('aria-label', label);
  }

  function pulse(n) {
    if (!n.animate) return;
    n.style.transformBox = 'fill-box';
    n.style.transformOrigin = 'center';
    n.animate([{ transform: 'scale(1)', opacity: 1 }, { transform: 'scale(1.06)', opacity: .7 }, { transform: 'scale(1)', opacity: 1 }], { duration: 150, easing: 'ease-out' });
  }

  function build() {
    const d = g[state.side];
    const [vx, vy, vw, vh] = d.vb.split(' ').map(Number);
    svg.setAttribute('viewBox', d.vb);
    // escala común (referencia 1448 de alto) para que frente y espalda se vean del mismo tamaño
    const k = H / 1448;
    svg.style.width = (vw * k) + 'px';
    svg.style.height = 'auto';
    svg.style.aspectRatio = vw + ' / ' + vh;
    svg.replaceChildren();
    nodes = {};
    svg.appendChild(svgEl('path', { d: d.outline, fill: C_SIL }));
    svg.appendChild(svgEl('path', { d: d.base, fill: C_SIL }));
    for (const slug of MUSCLES) {
      const pd = d.parts[slug];
      if (!pd) continue;
      const p = svgEl('path', { d: pd, 'data-muscle': slug, 'stroke-width': 1.5, 'stroke-linejoin': 'round', 'vector-effect': 'non-scaling-stroke' });
      p.style.stroke = C_SEP;
      p.style.transition = 'fill .2s, fill-opacity .2s';
      if (onTap) {
        p.style.cursor = 'pointer';
        p.addEventListener('click', e => { e.stopPropagation(); pulse(p); onTap(slug); });
      }
      svg.appendChild(p);
      nodes[slug] = p;
    }
    paint();
  }

  build();
  return {
    el: wrap,
    setSide(s) { s = s === 'back' ? 'back' : 'front'; if (s !== state.side) { state.side = s; build(); } },
    setHighlight(h) { state.hl = normalize(h); paint(); },
  };
}
