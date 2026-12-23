// Marks: what a player or a bot points out to the team. They live in G.marks; only your own side is shown.
import * as THREE from '../../vendor/three.js';

export const KINDS = { // name, sign, colour, seconds it stays
  spot: ['Marked', '●', '#f1ede2', 45], enemy: ['Enemy', '✖', '#ff5a4a', 12], loot: ['Loot', '◆', '#ffd84a', 60],
  go: ['Go here', '➤', '#6fe08a', 45], danger: ['Danger', '!', '#ff9a3a', 30], defend: ['Defend', '■', '#6cb8ff', 45],
};
export const WHEEL = ['enemy', 'loot', 'go', 'danger', 'defend', 'remove'];
const REMOVE = ['Remove', '⊘', '#f1ede2'];
const SEEN = new Set(['ground', 'down', 'fall', 'chute', 'ride']), HOLD = 0.35, REACH = 220;

export function makeMarks({ G, world, me, items, chestOf, nameOf, ui }) {
  const list = G.marks, chest = new THREE.Vector3(), at = new THREE.Vector3(), botNext = [];
  const remove = m => { const k = list.indexOf(m); if (k >= 0) list.splice(k, 1); };
  const unmark = m => { remove(m); if (m.by === me) ui.toast?.('Mark removed'); };
  // your own mark under the sight: the point or the sign over it
  const aimed = (by, o, d) => list.find(m => m.by === by && [0, 0.7].some(up => {
    const s = (m.x - o.x) * d.x + (m.y + up - o.y) * d.y + (m.z - o.z) * d.z;
    return s > 0 && Math.hypot(o.x + d.x * s - m.x, o.y + d.y * s - m.y - up, o.z + d.z * s - m.z) < 0.4 + s * 0.025;
  }));
  function add(by, kind, p, more = {}) { // one for a place and one for a thing: the new one takes its place
    for (const m of list.filter(m => m.by === by && (m.kind === 'loot') === (kind === 'loot'))) remove(m);
    const m = { kind, text: KINDS[kind][0], x: p.x, y: p.y, z: p.z, by, team: by.team, life: KINDS[kind][3], ...more };
    list.push(m); ui.mark?.(m);
    return m;
  }
  // what is under the sight: an enemy, a thing on the ground, or the place itself
  function find(by, o, d) {
    const hit = world.ray(o, d, 600);
    let best = null, score = 1;
    const near = (p, size, max) => {
      const s = (p.x - o.x) * d.x + (p.y - o.y) * d.y + (p.z - o.z) * d.z;
      if (s < 0 || s > Math.min(max, hit.t + 0.5)) return false;
      const off = Math.hypot(o.x + d.x * s - p.x, o.y + d.y * s - p.y, o.z + d.z * s - p.z) / (size + s * 0.012);
      if (off >= score) return false;
      score = off; return true;
    };
    for (const t of [...G.agents, ...G.horde?.list ?? []]) {
      if (t.team === by.team || !SEEN.has(t.state) || t.inJail !== by.inJail || !near(chestOf(t, chest), 0.7, 400) || !G.los(by, t)) continue;
      best = { kind: 'enemy', x: chest.x, y: chest.y, z: chest.z };
    }
    if (best) return best;
    for (const it of items) if (near(it.pos, 0.4, 80)) best = { kind: 'loot', x: it.pos.x, y: it.pos.y, z: it.pos.z, it, text: nameOf(it) };
    if (best || !hit.what) return best;
    at.copy(o).addScaledVector(d, hit.t);
    const text = hit.what === 'wall' ? (hit.box[4] - hit.box[1] > 2 ? 'Building' : 'Cover') : hit.what === 'tree' ? 'Tree' : 'Spot';
    return { kind: 'spot', x: at.x, y: at.y, z: at.z, text };
  }
  function ping(by, o, d, kind) { // kind: picked on the wheel, else what was found
    if (!kind || kind === 'remove') {
      const m = aimed(by, o, d);
      if (m) return unmark(m), m;
    }
    if (kind === 'remove') { // aimed at none: all of yours
      const own = list.filter(m => m.by === by);
      own.forEach(unmark);
      return own[0] ?? null;
    }
    const f = find(by, o, d);
    if (!f) return null;
    const k = kind ?? f.kind;
    return add(by, k, f, k === f.kind ? { ...f.text && { text: f.text }, ...f.it && { it: f.it } } : {});
  }
  function tick(dt) {
    for (let k = list.length - 1; k >= 0; k--) { const m = list[k]; if ((m.life -= dt) <= 0 || (m.it && !items.includes(m.it))) list.splice(k, 1); }
  }
  function goal(a) { // where a teammate with nothing better to do should head: yours first, then the newest
    let best = null;
    for (const m of list) if (m.team === a.team && (m.kind === 'go' || m.kind === 'enemy') && Math.hypot(m.x - a.s.pos.x, m.z - a.s.pos.z) < REACH && (!best || m.by === me || best.by !== me)) best = m;
    return best;
  }
  function spotted(a, t) { // a bot on your side calls out an enemy now and then
    if (a.team !== me.team || !t.bot || G.t < (botNext[a.team] ?? 0) || Math.random() > 0.35) return;
    if (list.some(m => m.team === a.team && m.kind === 'enemy' && Math.hypot(m.x - t.s.pos.x, m.z - t.s.pos.z) < 25)) return;
    botNext[a.team] = G.t + 10;
    add(a, 'enemy', chestOf(t, chest));
  }
  return { list: () => list, add, remove, unmark, find, ping, tick, goal, spotted, ground: (x, z) => ({ x, z, y: world.floor(x, z, world.height(x, z) + 1.5) }), me };
}

const metres = (m, p) => Math.round(Math.hypot(m.x - p.x, m.y - p.y, m.z - p.z)) + ' m';

// ---------- the map: both take toScreen(x, z) → [px, py] on the canvas ----------
export function drawMarks(g, toScreen, marks, me, { size, f = 1, labels = false }) {
  g.save(); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 3 * f; g.strokeStyle = '#000';
  for (const m of marks) {
    if (m.team !== me.team) continue;
    const [sign, col] = KINDS[m.kind].slice(1, 3), [x, y] = toScreen(m.x, m.z).map(v => Math.min(size - 7 * f, Math.max(7 * f, v))); // far ones wait at the edge
    const text = (t, ty) => { g.strokeText(t, x, ty); g.fillText(t, x, ty); };
    g.fillStyle = col; g.font = `700 ${14 * f}px system-ui`; text(sign, y);
    if (labels) { g.font = `600 ${10 * f}px system-ui`; text(`${m.text} ${metres(m, me.s.pos)}`, y + 14 * f); }
  }
  g.restore();
}
export function clickMarks(marking, toScreen, px, py, f = 1) { // on your own mark: gone; anywhere else: a new one
  const me = marking.me, o = toScreen(0, 0), a = toScreen(1, 0), b = toScreen(0, 1);
  const hit = marking.list().find(m => m.by === me && Math.hypot(toScreen(m.x, m.z)[0] - px, toScreen(m.x, m.z)[1] - py) < 20 * f);
  if (hit) return marking.unmark(hit);
  const ux = a[0] - o[0], uy = a[1] - o[1], vx = b[0] - o[0], vy = b[1] - o[1], det = ux * vy - vx * uy;
  marking.add(me, 'go', marking.ground(((px - o[0]) * vy - (py - o[1]) * vx) / det, ((py - o[1]) * ux - (px - o[0]) * uy) / det));
}

// ---------- on screen: a sign over each mark, at the edge with an arrow when out of view ----------
export function makeMarkView(root) {
  const els = [], v = new THREE.Vector3();
  return (camera, marks, me) => {
    camera.updateMatrixWorld();
    let n = 0;
    for (const m of marks) {
      if (m.team !== me.team) continue;
      const el = els[n++] ??= root.appendChild(Object.assign(document.createElement('div'), { className: 'mark shade', innerHTML: '<i>▲</i><b></b><span></span>' }));
      const [arrow, sign, label] = el.children, W = innerWidth, H = innerHeight;
      v.set(m.x, m.y + (m.kind === 'enemy' ? 0.9 : 0.6), m.z).applyMatrix4(camera.matrixWorldInverse);
      const ang = Math.atan2(v.y, v.x), behind = v.z >= 0;
      v.applyMatrix4(camera.projectionMatrix);
      const off = behind || Math.abs(v.x) > 0.92 || Math.abs(v.y) > 0.85;
      let x = (v.x + 1) / 2 * W, y = (1 - v.y) / 2 * H;
      if (off) {
        const c = Math.cos(ang), s = Math.sin(ang), k = Math.min((W / 2 - 40) / Math.abs(c), (H / 2 - 60) / Math.abs(s));
        x = W / 2 + c * k; y = H / 2 - s * k;
        arrow.style.transform = `rotate(${Math.PI / 2 - ang}rad) translateY(-17px)`;
      }
      el.hidden = false; arrow.hidden = !off; el.style.left = x + 'px'; el.style.top = y + 'px'; el.style.color = KINDS[m.kind][2];
      sign.textContent = KINDS[m.kind][1]; label.textContent = `${m.text} ${metres(m, me.s.pos)}`;
    }
    for (let k = n; k < els.length; k++) els[k].hidden = true;
  };
}

// ---------- the button: a tap marks what is under the sight, held it opens the wheel ----------
export const sector = (x, y) => Math.hypot(x, y) < 28 ? -1 : (Math.round(Math.atan2(x, -y) / (Math.PI * 2) * WHEEL.length) + WHEEL.length) % WHEEL.length;
export function makePinger(box, aim, ping) {
  let t = null, ray = null, x = 0, y = 0;
  const light = () => [...box.children].forEach((el, i) => el.classList.toggle('on', i === sector(x, y)));
  const stop = () => { t = null; box.hidden = true; };
  WHEEL.forEach((k, i) => {
    const a = i / WHEEL.length * Math.PI * 2, el = box.appendChild(document.createElement('div'));
    const [name, sign, col] = KINDS[k] ?? REMOVE;
    el.innerHTML = `<b style="color:${col}">${sign}</b>${name}`;
    el.style.left = Math.sin(a) * 96 + 'px'; el.style.top = -Math.cos(a) * 96 + 'px';
  });
  return {
    get open() { return !box.hidden; },
    down() { t = 0; ray = aim(); x = y = 0; light(); },
    move(dx, dy) { // a drag or the mouse picks on the wheel
      x += dx; y += dy;
      const k = Math.min(1, 90 / (Math.hypot(x, y) || 1)); x *= k; y *= k; light();
    },
    tick(dt, held) {
      if (t === null) return;
      if (held) { if ((t += dt) >= HOLD) box.hidden = false; return; }
      const i = sector(x, y);
      if (box.hidden) ping(ray); else if (i >= 0) ping(ray, WHEEL[i]); // let go in the middle: nothing
      stop();
    },
    cancel: stop,
  };
}
