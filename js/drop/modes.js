// The modes. cls: only that kind of weapon is anywhere. start: what everyone begins with.
import { GUNS } from './guns.js';

export const MODES = {
  solo: { name: 'Solo', size: 1, br: true }, duo: { name: 'Duo', size: 2, br: true }, squad: { name: 'Squad', size: 4, br: true }, war: { name: 'War', size: 50, br: false },
  sniper: { name: 'Sniper', size: 1, br: true, cls: 'sniper', start: 'sniper' },
  pan: { name: 'Pans', size: 1, br: true, cls: 'melee', only: ['pan', 'brick', 'rock'], start: 'pan', throws: { rock: 3, brick: 1 }, noRides: true },
  zombie: { name: 'Zombies', size: 4, br: false, zombie: true, noRides: true, noShip: true, clock: 140 }, // your squad of four against rounds of them
};
export const allowed = (M, k) => M.only ? M.only.includes(k) : M.cls ? GUNS[k].cls === M.cls : !GUNS[k].melee;
export const lootOf = M => Object.keys(GUNS).filter(k => GUNS[k].loot && allowed(M, k));
