// The gauges on the screen: a helmet and three plates, each in the shape of its level. They drain, crack and shatter.
import { SLOTS, HELMET, PLATE } from './protect.js';

// outlines in a box 40 wide and 48 high, after the models
const SHAPES = {
  plate: [null, 'M5 3H35L38 6V42L35 45H5L2 42V6Z', 'M11 3H29L38 16V43L35 45H5L2 43V16Z', 'M14 2H26L30 5 34 18 39 19V31L33 33 34 46H6L7 33 1 31V19L6 18 10 5Z'],
  helmet: [null, 'M5 31Q5 9 20 9T35 31L31 34 27 30H13L9 34Z', 'M3 34Q3 6 20 6T37 34L39 38 31 39 28 34H12L9 39 1 38Z', 'M3 26Q3 3 20 3T37 26V36L32 37 31 43Q20 49 9 43L8 37 3 36Z'],
};
const EXTRA = { helmet: [null, '<path class="cut" d="M14 12 12 24M20 11V24M26 12 28 24"/>', '<path class="cut" d="M4 27Q20 22 36 27"/>', '<path class="cut" d="M5 27Q20 22 35 27L32 37Q20 42 8 37Z"/>'] };
const CRACKS = ['M22 8 18 18 24 24 19 33', 'M8 22 17 27 13 34 18 44M33 26 25 31 30 40'];
let ids = 0;

const svg = (kind, lv, frac) => {
  const d = SHAPES[kind][lv], id = 'gear' + ++ids;
  return `<svg viewBox="0 0 40 50"><clipPath id="${id}"><path d="${d}"/></clipPath><path class="back" d="${d}"/>`
    + `<g clip-path="url(#${id})"><rect class="fill" x="0" y="${(48 - 46 * frac).toFixed(1)}" width="40" height="50"/>`
    + CRACKS.map((c, i) => frac < [0.66, 0.33][i] ? `<path class="crack" d="${c}"/>` : '').join('') + `</g><path class="rim" d="${d}"/>${EXTRA[kind]?.[lv] ?? ''}</svg>`;
};

export function makeProtectHud(el) {
  const slots = Array.from({ length: SLOTS + 1 }, () => el.appendChild(document.createElement('i')));
  function draw(k, kind, T, p) {
    const i = slots[k], frac = p ? Math.max(0.02, p.hp / T[p.lv].hp) : 0, key = p ? `${p.lv} ${Math.ceil(frac * 40)}` : '';
    if (i._key === key) return;
    i._key = key;
    i.className = `${kind}${p ? ' lv' + p.lv : ' none'}${p && frac < 0.34 ? ' low' : ''}`;
    i.innerHTML = p ? svg(kind, p.lv, frac) + `<b>${p.lv}</b>` : `<svg viewBox="0 0 40 50"><path class="rim" d="${SHAPES[kind][2]}"/></svg>`;
  }
  return {
    show(a) {
      draw(0, 'helmet', HELMET, a.helmet);
      for (let k = 0; k < SLOTS; k++) draw(k + 1, 'plate', PLATE, a.vest[k]);
    },
    broke(list) { // the outline bursts into four pieces where its gauge was
      for (const { kind, lv } of list) {
        const box = slots[kind === 'helmet' ? 0 : 1].getBoundingClientRect();
        for (const q of [1, 2, 3, 4]) {
          const s = el.ownerDocument.body.appendChild(document.createElement('div'));
          s.className = `shard q${q}`; s.innerHTML = svg(kind, lv, 1);
          Object.assign(s.style, { left: box.left + 'px', top: box.top + 'px', width: box.width + 'px', height: box.height + 'px' });
          setTimeout(() => s.remove(), 800);
        }
      }
    },
  };
}
