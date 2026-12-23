// The bar at the bottom: one slot a type, the kind chosen in it, and the backpack's drag and menu.

const TYPES = { nade: ['nades', 'nk'], gear: ['kit', 'kitPick'] }; // types with several kinds: where they are counted, which one is chosen
export const SLOTS = [['gun1', 'slot1'], ['gun2', 'slot2'], ['nade', 'nadeNext'], ['med', 'medhold'], ['gear', 'gearNext'], ['blade', 'blade']]; // slot, its key in controls.js

const foot = a => a.state === 'ground' && !a.swim;
const next = (a, id) => { // the next kind you carry, after the chosen one
  const [bag, pick] = TYPES[id], all = Object.keys(a[bag]), i = all.indexOf(a[pick]);
  return [...all.slice(i + 1), ...all.slice(0, i + 1)].find(k => a[bag][k] > 0) ?? a[pick];
};
const any = (a, id) => Object.values(a[TYPES[id][0]]).some(n => n > 0);
export function has(a, id) { // is there a slot for it now
  const passenger = a.state === 'ride' && a.seat > 0;
  if (id === 'gun1' || id === 'gun2') return !!a.guns[id === 'gun1' ? 0 : 1] && (foot(a) || passenger);
  if (id === 'nade') return (any(a, id) || !!a.cook) && (foot(a) || passenger);
  if (id === 'gear') return any(a, id) && foot(a);
  return foot(a) && (id === 'med' ? a.meds > 0 : !!a.blade);
}
export function settle(a) { // a chosen kind lasts until it runs out, then the next one is chosen
  for (const id in TYPES) { const [bag, pick] = TYPES[id]; if (!(a[bag][a[pick]] > 0)) a[pick] = next(a, id); }
  if (a.hand && !has(a, a.hand)) a.hand = null;
}
export function choose(a, id) { // take a slot in hand; again for the next kind. A gun only empties the hand
  settle(a);
  if (!has(a, id)) return false;
  if (id.startsWith('gun')) a.hand = null;
  else { if (a.hand === id && TYPES[id]) a[TYPES[id][1]] = next(a, id); a.hand = id; }
  return true;
}
export function setDefault(a, id, kind) { const [bag, pick] = TYPES[id]; if (a[bag][kind] > 0) a[pick] = kind; }
export function swapGuns(a) {
  if (!a.guns[0] || !a.guns[1]) return;
  a.guns.reverse(); a.slot = 1 - a.slot;
  if (a.s?.act?.kind === 'swap') a.s.act = null;
}
export const slotOf = e => e.kind === 'gun' ? 'gun' + (e.slot + 1) : ['nade', 'gear', 'med', 'blade'].includes(e.kind) ? e.kind : null; // for a thing in the backpack
export const handHint = (a, fire) => !a.hand ? '' : `${fire} to ${a.hand === 'nade' ? (a.cook || ['rock', 'brick', 'pan'].includes(a.nk) ? 'throw' : 'pull the pin') : a.hand === 'blade' ? 'swing' : a.hand === 'gear' && a.kitPick !== 'repair' ? 'place' : 'use'}`;

// ---------- the page: the bar itself, dragging onto it, and the menu of a thing ----------
// api: me(), entry(i) a backpack card, pick(slot), use(kind), closeBag(), refresh(), bagOpen()
export function makeHotbar(el, bag, menu, api) {
  const list = el.querySelector('div'), hint = el.querySelector('p');
  let press = null, ate = false, shut = false;

  list.addEventListener('pointerdown', e => {
    const b = e.target.closest('[data-slot]');
    e.stopPropagation();
    if (b && e.button === 0) { api.pick(b.dataset.slot); api.refresh(); }
  });

  const card = t => { const b = t.closest?.('[data-drop]'); return b && { b, e: api.entry(b.dataset.drop) }; };
  const close = () => { menu.hidden = true; };
  const act = (label, run) => [label, run];
  const times = (e, n) => { for (let i = 0; i < n; i++) if (!e.drop()) break; };
  function options(e) {
    const a = api.me(), id = slotOf(e), use = () => { api.closeBag(); api.pick(id); };
    const out = [];
    if (e.kind === 'gun') {
      out.push(act('Use', use));
      if (a.guns[0] && a.guns[1]) out.push(act(`Move to slot ${2 - e.slot}`, () => swapGuns(a)));
    } else if (id) {
      if (TYPES[id]) out.push(act('Set as default', () => setDefault(a, id, e.v)));
      if (e.kind === 'med') out.push(act('Use now', () => { api.closeBag(); api.use('med'); }));
      else out.push(act('Use', () => { if (TYPES[id]) setDefault(a, id, e.v); api.closeBag(); if (a.hand !== id) api.pick(id); }));
    } else if (e.kind === 'plate' && !e.worn) out.push(act('Use now', () => { api.closeBag(); api.use('plate'); }));
    else if (e.kind === 'goggle') out.push(act('Use', () => { api.closeBag(); api.use('goggles'); }));
    out.push(act(e.kind === 'wear' || e.worn ? 'Take off' : 'Drop', () => e.drop()));
    if (['nade', 'gear', 'med', 'plate', 'ammo'].includes(e.kind) && e.n > 1) out.push(act('Drop all', () => times(e, e.n)));
    return out;
  }
  function open(c, x, y) {
    if (!c?.e) return;
    menu.replaceChildren(...options(c.e).map(([label, run]) => {
      const b = document.createElement('button');
      b.textContent = label;
      b.onclick = () => { close(); run(); api.refresh(); };
      return b;
    }));
    menu.hidden = false;
    const r = menu.getBoundingClientRect();
    menu.style.left = Math.max(4, Math.min(x, innerWidth - r.width - 4)) + 'px';
    menu.style.top = Math.max(4, Math.min(y, innerHeight - r.height - 4)) + 'px';
  }

  bag.addEventListener('contextmenu', e => {
    e.preventDefault();
    const c = card(e.target);
    if (c) { if (press) { clearTimeout(press.timer); press.held = true; } ate = true; open(c, e.clientX, e.clientY); }
  });
  addEventListener('pointerdown', e => { shut = !menu.hidden && !menu.contains(e.target); if (shut) close(); }, true);
  bag.addEventListener('pointerdown', e => {
    ate = shut; // the tap that shuts the menu only shuts it
    if (shut) return;
    const c = card(e.target);
    if (!c?.e || e.button !== 0) return;
    press = { c, id: e.pointerId, x: e.clientX, y: e.clientY, touch: e.pointerType !== 'mouse', held: false, ghost: null };
    if (press.touch) press.timer = setTimeout(() => { press.held = ate = true; open(c, press.x, press.y); }, 450);
  });
  const end = () => { clearTimeout(press?.timer); press?.ghost?.remove(); press = null; };
  addEventListener('pointermove', e => {
    if (e.pointerId !== press?.id) return;
    const dx = e.clientX - press.x, dy = e.clientY - press.y;
    if (!press.ghost) {
      if (Math.hypot(dx, dy) < 9) return;
      if (press.touch && !press.held && Math.abs(dy) > Math.abs(dx)) return end(); // a swipe up or down scrolls the list
      clearTimeout(press.timer); close(); ate = true;
      press.ghost = document.body.appendChild(press.c.b.cloneNode(true));
      press.ghost.className += ' ghost';
    }
    press.ghost.style.left = e.clientX + 'px'; press.ghost.style.top = e.clientY + 'px';
  });
  // after a long press the finger drags the thing, not the list
  addEventListener('touchmove', e => { if (press?.held || press?.ghost) e.preventDefault(); }, { passive: false });
  addEventListener('pointerup', e => {
    if (e.pointerId !== press?.id) return;
    const over = press.ghost && document.elementFromPoint(e.clientX, e.clientY);
    if (over && el.contains(over)) {
      const a = api.me(), it = press.c.e, id = slotOf(it), at = over.closest('[data-slot]')?.dataset.slot;
      if (it.kind === 'gun') { if (at?.startsWith('gun') && at !== id) swapGuns(a); }
      else if (TYPES[id]) setDefault(a, id, it.v);
      else if (id) api.pick(id);
      api.refresh();
    }
    end();
  });
  addEventListener('pointercancel', e => { if (e.pointerId === press?.id) end(); });

  return {
    ate: () => ate, // the click that ends a drag or a long press does nothing else
    hide() { el.hidden = true; close(); end(); },
    close,
    show(slots, line) { // slots: [{ id, img, n, key, name, on }]
      el.hidden = !slots.length;
      const html = slots.map(s => `<button data-slot="${s.id}" class="${s.on ? 'on' : ''}" aria-label="${s.name}" title="${s.name}">${s.img}<b>${s.n}</b>${s.key ? `<em>${s.key}</em>` : ''}</button>`).join('');
      if (list._v !== html) { list._v = html; list.innerHTML = html; }
      if (hint._v !== line) { hint._v = line; hint.textContent = line; }
    },
  };
}
