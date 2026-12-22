// Ladders: getting on, up, down and off.
// A ladder is { x, z, nx, nz, y0, y1, stops: [{ y, x, z }] }: its foot on the plan, the way out from it
// to where the climber hangs, and at each floor the place you step off to.
export const HANG = 0.32, RATE = 2.6;

// which ladder someone at p walking (mx, mz) gets on: from the ground on the climbing side, or from a floor at the top
export function mount(ladders, p, mx, mz, grounded) {
  const m = Math.hypot(mx, mz);
  if (m < 0.3) return null;
  for (const L of ladders) {
    const dx = p.x - L.x, dz = p.z - L.z;
    if (Math.abs(dx) > 1.5 || Math.abs(dz) > 1.5 || Math.abs(dx * L.nz - dz * L.nx) > 0.5) continue;
    const a = dx * L.nx + dz * L.nz, into = -(mx * L.nx + mz * L.nz) / m;
    if (a > 0.05 && a < 0.62 && into > 0.6 && p.y > L.y0 - 0.5 && p.y < L.y1 - 1) return { L, sign: 1, y: Math.max(p.y, L.y0) };
    if (grounded && a > -0.65 && a <= 0.05 && into < -0.6) {
      const s = L.stops.find(s => s.y > L.y0 + 1 && Math.abs(p.y - s.y) < 0.4);
      if (s) return { L, sign: -1, y: s.y - 0.05 };
    }
  }
  return null;
}

// one step on the ladder. up: the stick, forward is +1; side: left or right of it; off: asked to get off
// returns null while still on it, or where the climber is let go: { y, x, z, jump }
export function climb(on, p, dt, up, side, off, jump) {
  const L = on.L;
  if (Math.abs(up) < 0.2) on.sign = 1; // got on from the top: forward goes on down until the stick is let go
  const v = up * on.sign * RATE;
  p.y = on.y = Math.min(L.y1, Math.max(L.y0, on.y + v * dt));
  p.x = L.x + L.nx * HANG; p.z = L.z + L.nz * HANG;
  if (jump) return { y: p.y, x: p.x, z: p.z, jump: true };
  if (v > 0 && p.y >= L.y1) return L.stops.at(-1);
  if (v < 0 && p.y <= L.y0) return L.stops[0];
  if (off || Math.abs(side) > 0.7) return L.stops.find(s => Math.abs(s.y - p.y) < 0.7) ?? null;
  return null;
}
