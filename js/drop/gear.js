// Gear you use or put down. Bots never carry any of it: they only react to it.
export const GEAR = { // time: seconds your hands are busy; loot: how often it is found
  repair: { name: 'Repair kit', price: 900, max: 2, time: 3, loot: 3, col: 0x3f6d8f },
};
export const noGear = () => Object.fromEntries(Object.keys(GEAR).map(k => [k, 0]));
const KINDS = Object.keys(GEAR), LOOTS = KINDS.flatMap(k => Array(GEAR[k].loot).fill(k));
export const lootGear = () => LOOTS[Math.floor(Math.random() * LOOTS.length)];
export const nextGear = a => { const i = KINDS.indexOf(a.gk); for (let j = 1; j <= KINDS.length; j++) { const k = KINDS[(i + j) % KINDS.length]; if (a.gear[k] > 0) return k; } return a.gk; };

export function makeGear({ me, ui, fx }) {
  function start(a) { // hands busy; it happens when they are done
    const k = a.gk, s = a.s;
    if (k === 'repair' && a.armor >= 150) { if (a === me) ui.toast('Your armor is whole'); return; }
    s.reload = null; s.act = { kind: k === 'repair' ? 'plate' : 'heal', gear: k, t: 0, dur: GEAR[k].time };
    if (a.near) fx.play(s.act.kind, s.pos, 0.6, { far: 6 });
  }
  function finish(a, k) {
    if (!(a.gear[k] > 0)) return;
    if (k === 'repair') a.armor = 150;
    a.gear[k]--;
    if (!a.gear[k]) a.gk = nextGear(a);
  }
  return { start, finish };
}
