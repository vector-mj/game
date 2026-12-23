// How the gunship flies: the take-off roll, the air, the stall, touchdown and the autopilot. No drawing here.
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

export const GEAR_H = 2.6;                              // the middle of the body above the ground on its wheels
export const VR = 34, STALL = 28, TOP = 72;             // m/s: lift off, stall with wings level, full throttle
const THRUST = 4.5, DRAG = THRUST / (TOP * TOP), ROLL = 0.5, BRAKE = 6;
export const FUEL = 100, IDLE_BURN = 0.08, FULL_BURN = 0.5; // a full tank: 5 min at 60% throttle, 3 min 20 s flat out, 20 min idling
export const burn = thr => IDLE_BURN + (FULL_BURN - IDLE_BURN) * thr; // fuel a second
export const SOFT = 4, HARD = 9;                        // sink at touchdown: up to SOFT is clean, over HARD is a crash

const near = (v, to, step) => v + clamp(to - v, -step, step);

// S: pos, vel, yaw, speed, climb (angle of the path), bank (right is +), thr, landed, stall, fuel.
// i: turn (right +), thr (-1..1, moves the lever), up, down, power (1 is whole engines).
// env: ground(x, z), wet(x, z), rough(x, z) is land you cannot roll on.
// Returns null, or what happened: { crash } or { sink, hurt }.
export function step(S, dt, i, env) {
  const p = S.pos, running = S.fuel > 0 && (i.power ?? 1) > 0;
  S.thr = clamp(S.thr + (i.thr ?? 0) * 0.6 * dt, 0, 1);
  if (running) S.fuel = Math.max(0, S.fuel - burn(S.thr) * dt);
  const push = running ? THRUST * S.thr * (i.power ?? 1) : 0, was = env.ground(p.x, p.z);
  let out = null;
  if (S.landed) {
    const brake = i.down || (S.thr <= 0.001 && (i.thr ?? 0) < 0) || i.park;
    S.speed = Math.max(0, S.speed + (push - DRAG * S.speed ** 2 - (S.speed > 0.01 || push > ROLL ? ROLL : 0) - (brake ? BRAKE : 0)) * dt);
    S.yaw -= (i.turn ?? 0) * Math.min(S.speed, 8) / 8 * 0.7 / (1 + S.speed / 30) * dt;
    Object.assign(S, { bank: near(S.bank, 0, dt), climb: 0, stall: false });
    p.x += Math.sin(S.yaw) * S.speed * dt; p.z += Math.cos(S.yaw) * S.speed * dt;
    const g = env.ground(p.x, p.z) + GEAR_H;
    if (env.wet(p.x, p.z)) out = { crash: 'water' };
    else if (S.speed >= VR && i.up) { S.landed = false; S.climb = 0.08; p.y = g + 0.15; }
    else if (g < p.y - 1.2) S.landed = false; // the ground fell away under the wheels
    else if (g - p.y > 1.5 && S.speed > 14) out = { crash: 'wall' };
    else { p.y = g; if (S.speed > 20 && env.rough(p.x, p.z)) out = { sink: 0, hurt: S.speed * 4 * dt }; }
  } else {
    const hold = clamp((S.speed - 20) / 20, 0.2, 1), stallAt = STALL / Math.sqrt(Math.cos(S.bank));
    S.stall = S.speed < (S.stall ? stallAt * 1.15 : stallAt);
    S.bank = near(S.bank, (i.turn ?? 0) * 0.7 + (S.stall ? Math.sin(S.pos.x * 0.21 + S.pos.z * 0.17) * 0.35 : 0), 0.9 * hold * dt);
    const low = p.y - was - GEAR_H;
    // hands off it holds its speed: level with power, nose a little down without
    let want = i.up ? (low < 12 && S.thr < 0.3 ? -0.025 : 0.24) : i.down ? -0.35 : clamp((S.speed - 45) * 0.012, -0.2, 0);
    if (S.stall) want = -0.7;
    S.climb = near(S.climb, want, (want > S.climb ? 0.25 * hold : 0.35) * dt);
    S.speed = clamp(S.speed + (push - DRAG * S.speed ** 2 - 9.8 * Math.sin(S.climb) - 1.2 * (1 / Math.cos(S.bank) - 1)) * dt, 8, 95);
    S.yaw -= 1.6 * 9.8 * Math.tan(S.bank) / Math.max(S.speed, 30) * dt;
    const flat = Math.cos(S.climb) * S.speed * dt;
    p.x += Math.sin(S.yaw) * flat; p.z += Math.cos(S.yaw) * flat; p.y += Math.sin(S.climb) * S.speed * dt;
    if (p.y > 420) { p.y = 420; S.climb = Math.min(S.climb, 0); }
    const g = env.ground(p.x, p.z);
    if (p.y <= g + GEAR_H) out = touch(S, (g - was) / dt - Math.sin(S.climb) * S.speed, g, env);
  }
  S.vel.set(Math.sin(S.yaw) * Math.cos(S.climb) * S.speed, Math.sin(S.climb) * S.speed, Math.cos(S.yaw) * Math.cos(S.climb) * S.speed);
  return out;
}
// wheels meet the ground: how hard, how level, and on what
function touch(S, sink, g, env) {
  const p = S.pos, lean = Math.abs(S.bank);
  p.y = g + GEAR_H;
  if (env.wet(p.x, p.z)) return { crash: 'water', sink };
  if (sink > HARD || lean > 0.55 || S.speed > 75) return { crash: 'hit', sink };
  if (env.rough(p.x, p.z) && S.speed > 45) return { crash: 'rough', sink };
  const hurt = Math.max(0, sink - SOFT) * 150 + Math.max(0, lean - 0.2) * 600 + Math.max(0, S.speed - 55) * 10;
  Object.assign(S, { landed: true, climb: 0, stall: false });
  return { sink, hurt };
}

// the autopilot: a wide circle, high over everything under it, at a gentle speed
export const RING = 300;
export function engage(S, env) {
  const half = env.half - RING - 160, cx = clamp(S.pos.x - Math.cos(S.yaw) * RING, -half, half), cz = clamp(S.pos.z + Math.sin(S.yaw) * RING, -half, half);
  let top = 0;
  for (let a = 0; a < 64; a++) for (const r of [RING - 80, RING, RING + 80]) top = Math.max(top, env.ground(cx + Math.sin(a / 64 * 6.283) * r, cz + Math.cos(a / 64 * 6.283) * r));
  return { x: cx, z: cz, y: top + 90 };
}
export function autopilot(S, A, env) {
  const p = S.pos, dx = p.x - A.x, dz = p.z - A.z, d = Math.hypot(dx, dz);
  const head = Math.atan2(dx, dz) - Math.PI / 2 - Math.atan((d - RING) / 120);
  const round = Math.atan(S.speed * S.speed / (RING * 15.7)); // the bank that holds the circle
  let ahead = 0;
  for (let k = 50; k <= 450; k += 50) ahead = Math.max(ahead, env.ground(p.x + Math.sin(S.yaw) * k, p.z + Math.cos(S.yaw) * k));
  const want = Math.max(A.y, ahead + 70), hill = ahead + 50 > p.y; // high ground close ahead: climb first, turn gently
  const turn = clamp((wrap(S.yaw - head) * 1.5 + round) / 0.7, -0.9, 0.9);
  return { turn: hill ? turn * 0.3 : turn, up: p.y < want - 8 && S.speed > 36, down: p.y > want + 25, thr: hill || p.y < want - 8 || S.speed < 50 ? 1 : S.speed > 56 ? -1 : 0, power: 1 };
}

// what the pilot is told. field: { x, z } with the runway lying east to west
export function cues(S, env, field) {
  const p = S.pos, alt = Math.max(0, p.y - env.ground(p.x, p.z) - GEAR_H), sink = -Math.sin(S.climb) * S.speed, list = [];
  if (S.landed) {
    if (S.speed >= VR) list.push('PULL UP to lift off');
    else if (S.thr > 0.8 && S.speed > 8) list.push(`lift off at ${Math.round(VR * 3.6)} km/h`);
    else if (S.speed > 3 && S.thr < 0.05) list.push('BRAKE to stop');
  } else {
    if (S.stall) list.push('STALL: nose down, full power');
    else if (S.speed < STALL * 1.15) list.push('TOO SLOW');
    let hill = 0;
    for (let k = 60; k <= 300; k += 60) hill = Math.max(hill, env.ground(p.x + Math.sin(S.yaw) * k, p.z + Math.cos(S.yaw) * k));
    if (hill + 15 > p.y && sink < 2 && hill > env.ground(p.x, p.z) + 8) list.push('HIGH GROUND AHEAD');
    if (alt < 60 && sink > 0.5) { // coming down
      if (sink > HARD - 1) list.push('TOO STEEP');
      else if (alt < 18 && sink > SOFT - 1) list.push('FLARE: pull up gently');
      if (S.speed > 55) list.push('TOO FAST');
      if (Math.abs(S.bank) > 0.2) list.push('WINGS LEVEL');
      if (!list.length) list.push(S.thr > 0.3 ? 'Ease the throttle' : 'Good approach');
    }
  }
  if (field) {
    const end = p.x < field.x ? -150 : 150, dx = field.x + end - p.x, dz = field.z - p.z, far = Math.hypot(dx, dz), a = wrap(Math.atan2(dx, dz) - S.yaw);
    if (far > 120 && !S.landed) list.push(`Runway ${Math.round(far / 10) * 10} m ${Math.abs(a) < 0.15 ? '▲' : a > 0 ? '◀' : '▶'}`);
  }
  return { alt, sink, speed: S.speed, thr: S.thr, fuel: S.fuel / FUEL, left: S.fuel / burn(S.thr), list };
}
