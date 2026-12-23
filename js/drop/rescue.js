// Picking up the fallen: one free teammate is sent to each, the others come to cover.
const FAR = 200, NEAR = 80;

export function makeRescue({ G, agents, me, ui }) {
  const able = a => !!a.bot && !a.inJail && (a.state === 'ground' || a.state === 'ride');
  const fallen = v => v.state === 'down' && !v.inJail;
  const gap = (a, v) => a.s.pos.distanceTo(v.s.pos);
  let wait = 0;

  function tick(dt) {
    if ((wait -= dt) > 0) return;
    wait = 0.25;
    for (const a of agents) if (a.bot?.aid && !(able(a) && fallen(a.bot.aid) && a.bot.aid.helper === a)) a.bot.aid = null;
    for (const v of agents) {
      const had = v.helper;
      if (!fallen(v)) { v.helper = null; continue; }
      let h = had?.bot.aid === v ? had : null, best = null, bd = FAR;
      for (const a of agents) if (a !== v && a.team === v.team && able(a) && !a.bot.aid && gap(a, v) < bd) { best = a; bd = gap(a, v); }
      if (best && (!h || (!h.reviving && bd < gap(h, v) - 15))) { // someone much nearer is free now
        if (h) h.bot.aid = null;
        h = best; h.bot.aid = v; h.bot.ride = null; h.bot.think = 0;
        if (v === me) ui.toast(h.name + ' is coming to help');
      }
      v.helper = h;
    }
  }

  // the fallen teammate this one should go to: its own to pick up, or one near by to cover
  function near(a) {
    if (a.bot.aid) return a.bot.aid;
    let best = null, bd = NEAR;
    for (const v of agents) if (v !== a && v.team === a.team && fallen(v) && gap(a, v) < bd) { best = v; bd = gap(a, v); }
    return best;
  }

  // where to stand: the helper at the body, the rest a few steps out toward whoever did it
  function plan(a) {
    const b = a.bot, v = near(a);
    if (!v) return false;
    b.want = b.cover = null;
    b.goal.copy(v.s.pos);
    b.revive = b.aid === v && a.s.pos.distanceTo(v.s.pos) < 1.7;
    if (b.aid !== v) {
      const t = v.downBy?.state === 'ground' ? v.downBy.s.pos : null, x = t ? t.x - v.s.pos.x : b.offset.x, z = t ? t.z - v.s.pos.z : b.offset.z, d = Math.hypot(x, z) || 1;
      b.goal.x += x / d * 6 + b.offset.x * 0.4; b.goal.z += z / d * 6 + b.offset.z * 0.4;
    }
    return true;
  }

  // under fire: one smoke thrown down between the body and whoever is shooting
  function smoke(a, c, t) {
    const b = a.bot, v = b.aid, from = t ?? (v.downBy?.state === 'ground' ? v.downBy : null);
    if (!from || !a.nades.smoke || a.s.act || b.smokeT > G.t || gap(a, v) > 10 || Math.min(a.hurtT, v.hurtT) > 3) return;
    b.smokeT = G.t + 15; b.throwPitch = -0.7; b.throwV = 8;
    a.nk = 'smoke'; c.nade = true;
    a.yaw = Math.atan2(from.s.pos.x - a.s.pos.x, from.s.pos.z - a.s.pos.z);
  }

  return { tick, near, plan, smoke };
}
