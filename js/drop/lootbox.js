// The small see-through window over a loot box: what lies there, numbered, while the match goes on.
import { itemIcon, gunIcon } from './icons.js';

// What a number key means: the nine on view count from 1, and 0 turns the page. null: the key keeps its usual job.
export function lootPick(code, first, shown, count) {
  const m = /^(Digit|Numpad)(\d)$/.exec(code);
  if (!m) return null;
  const n = +m[2];
  if (!n) return count > shown ? 'page' : null;
  return n <= Math.min(9, shown) && first + n - 1 < count ? first + n - 1 : null;
}

const picture = e => e.kind === 'gun' ? `<img class="gun" alt="" src="${gunIcon(e.v, e.att)}">` : itemIcon(e.kind, e.v) || itemIcon('crate');

export function makeLootWindow(el, full) {
  const list = el.querySelector('div');
  let items = [], drag = null;
  function view() {
    const h = list.firstElementChild?.offsetHeight || 1, cols = getComputedStyle(list).gridTemplateColumns.split(' ').length;
    return { h, first: Math.round(list.scrollTop / h) * cols, shown: Math.round(list.clientHeight / h) * cols };
  }
  function number() {
    const { first, shown } = view();
    [...list.children].forEach((b, i) => { b.dataset.n = i >= first && i - first < Math.min(9, shown) ? i - first + 1 : ''; });
  }
  function take(i) { if (items[i]?.take() === false) full(); }
  list.addEventListener('scroll', number);
  // by pointer events, not clicks, so a second thumb works while the first is on the stick; nothing reaches the look or the stick
  list.addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); drag = { id: e.pointerId, y: e.clientY, top: list.scrollTop, b: e.target.closest('button'), moved: false }; list.setPointerCapture(e.pointerId); });
  list.addEventListener('pointermove', e => {
    if (e.pointerId !== drag?.id) return;
    drag.moved ||= Math.abs(e.clientY - drag.y) > 8;
    if (drag.moved) list.scrollTop = drag.top - (e.clientY - drag.y);
  });
  list.addEventListener('pointerup', e => { if (e.pointerId !== drag?.id) return; if (!drag.moved && drag.b) take(+drag.b.dataset.i); drag = null; });
  list.addEventListener('pointercancel', () => { drag = null; });
  return {
    show(found) {
      items = found; el.hidden = !found.length;
      const html = found.map((e, i) => `<button data-i="${i}">${picture(e)}<span>${e.name.replace('Box: ', '')}</span></button>`).join('');
      if (list._v !== html) { list._v = html; list.innerHTML = html; }
      if (el.hidden) list.scrollTop = 0; else number();
    },
    key(code) { // true when the window used the key
      if (el.hidden) return false;
      const { h, first, shown } = view(), i = lootPick(code, first, shown, items.length);
      if (i === 'page') list.scrollTop = list.scrollTop + list.clientHeight >= list.scrollHeight - 2 ? 0 : list.scrollTop + list.clientHeight;
      else if (i !== null) take(i);
      return i !== null;
    },
    wheel(dy) { // true when there is a list to scroll; else the wheel changes guns as usual
      if (el.hidden || list.scrollHeight <= list.clientHeight) return false;
      list.scrollTop += Math.sign(dy) * view().h;
      return true;
    },
  };
}
