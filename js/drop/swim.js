// Swimming and diving: the rules of depth and breath. No DOM.
export const AIR = 25, DROWN = 10, FLOAT = -1.3, UNDER = -1.55; // seconds of breath; health lost each second without; where the feet are afloat, and when the head is under
export const headUnder = y => y < UNDER;

// one step of breath: gives back the health lost
export function breathe(a, dt) {
  if (!headUnder(a.s.pos.y) || !a.swim) { a.air = Math.min(AIR, a.air + dt * AIR / 3); a.choke = 0; return 0; }
  if ((a.air = Math.max(0, a.air - dt)) > 0 || (a.choke -= dt) > 0) return 0;
  a.choke = 1; return DROWN;
}

// how fast a swimmer wants to rise: up, dive, where you look (only a steep look starts a dive), or just afloat
export function rise({ up, dive, steer, down, y, fwd, pitch, speed }) {
  if (down) return 0.8;
  if (dive) return -1.8;
  if (up) return 1.8;
  if (steer && fwd > 0.3 && (headUnder(y) ? Math.abs(pitch) > 0.12 : pitch < -0.55)) return Math.sin(pitch) * speed;
  return headUnder(y) ? 0.3 : 0.7;
}
