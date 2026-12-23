// Helmets, armor plates and backpacks: the levels and what they do. No drawing here.
// cut: the share of a hit that is stopped. hp: how much it stops before it breaks.
export const HELMET = [null, { name: 'Bump helmet', cut: 0.25, hp: 40 }, { name: 'Combat helmet', cut: 0.4, hp: 70 }, { name: 'Visor helmet', cut: 0.55, hp: 110 }];
export const PLATE = [null, { name: 'Steel plate', cut: 0.55, hp: 35 }, { name: 'Composite plate', cut: 0.7, hp: 50 }, { name: 'Ceramic plate', cut: 0.85, hp: 70 }];
// what can be carried. nade: a share of the usual number of each thing thrown
export const PACK = [
  { name: 'Pockets', ammo: 120, plates: 1, meds: 1, nade: 0.5 }, { name: 'Day pack', ammo: 180, plates: 2, meds: 2, nade: 1 },
  { name: 'Patrol pack', ammo: 240, plates: 3, meds: 3, nade: 1 }, { name: 'Expedition ruck', ammo: 300, plates: 5, meds: 4, nade: 1.5 },
];
export const SLOTS = 3; // plates worn at once
const TYPES = { helmet: HELMET, plate: PLATE, pack: PACK };
export const gearName = (kind, lv = 2) => TYPES[kind][lv].name;
export const lootLevel = (r = Math.random()) => r < 0.62 ? 1 : r < 0.9 ? 2 : 3;
export const fresh = (T, lv) => ({ lv, hp: T[lv].hp });
const worth = (T, p) => p ? p.hp * T[p.lv].cut : 0;
export const better = (T, p, cur) => worth(T, p) > worth(T, cur) * 1.2;
export const cap = (a, f, most) => f === 'nade' ? Math.max(1, Math.round(most * PACK[a.pack].nade)) : PACK[a.pack][f];
export const stow = (a, lv, hp = PLATE[lv].hp) => { a.stock.push({ lv, hp }); a.stock.sort((p, q) => worth(PLATE, q) - worth(PLATE, p)); }; // spare plates, best first

// gives an agent its gear. armor is what the worn plates can still stop, plates the spares carried
export function protect(a) {
  Object.assign(a, { helmet: null, vest: [], stock: [], pack: 0 });
  return Object.defineProperties(a, {
    armor: {
      enumerable: true, get() { return this.vest.reduce((t, p) => t + p.hp, 0); },
      set(v) { this.vest = []; for (; v > 0 && this.vest.length < SLOTS; v -= PLATE[2].hp) this.vest.push({ lv: 2, hp: Math.min(v, PLATE[2].hp) }); },
    },
    plates: { enumerable: true, get() { return this.stock.length; }, set(n) { while (this.stock.length < n) stow(this, 2); this.stock.length = Math.max(0, n); } },
  });
}

// a hit of n: the helmet meets head hits, the plates the rest. What gets through, and what broke
export function absorb(a, n, head) {
  const broke = [];
  if (head) {
    const h = a.helmet;
    if (!h) return { flesh: n, broke };
    const stop = Math.min(h.hp, n * HELMET[h.lv].cut);
    if ((h.hp -= stop) < 0.5) { a.helmet = null; broke.push({ kind: 'helmet', lv: h.lv }); }
    return { flesh: n - stop, broke };
  }
  let left = n, flesh = 0;
  while (left > 0 && a.vest.length) {
    const p = a.vest[0], cut = PLATE[p.lv].cut, met = Math.min(left, p.hp / cut); // how much of the blow this plate meets before it gives
    p.hp -= met * cut; flesh += met * (1 - cut); left -= met;
    if (p.hp < 0.5) { a.vest.shift(); broke.push({ kind: 'plate', lv: p.lv }); }
  }
  return { flesh: flesh + left, broke };
}
export function strip(a, n) { // a blast tears at the plates before it reaches you
  const broke = [];
  while (n > 0 && a.vest.length) {
    const p = a.vest[0], take = Math.min(p.hp, n);
    p.hp -= take; n -= take;
    if (p.hp < 0.5) { a.vest.shift(); broke.push({ kind: 'plate', lv: p.lv }); }
  }
  return broke;
}

const weakest = a => a.vest.reduce((w, p, i) => worth(PLATE, p) < worth(PLATE, a.vest[w]) ? i : w, 0);
export const canPlate = a => a.stock.length > 0 && (a.vest.length < SLOTS || better(PLATE, a.stock[0], a.vest[weakest(a)]));
export function insert(a) { // the best spare goes in. Returns the plate it pushed out
  const p = a.stock.shift();
  if (a.vest.length < SLOTS) { a.vest.push(p); return null; }
  const i = weakest(a), old = a.vest[i];
  a.vest[i] = p;
  return old;
}
export const worn = a => [...a.vest.map(p => [PLATE, p]), ...a.helmet ? [[HELMET, a.helmet]] : []];
export const damaged = a => worn(a).some(([T, p]) => p.hp < T[p.lv].hp);
export const mend = a => { for (const [T, p] of worn(a)) p.hp = T[p.lv].hp; };
