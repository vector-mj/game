// Your own controls: keys and mouse buttons on a computer, the place and size of every button on a phone.
export const ACTIONS = [ // id, name, usual keys
  ['forward', 'Forward', ['KeyW', 'ArrowUp']], ['back', 'Back', ['KeyS', 'ArrowDown']], ['left', 'Left', ['KeyA', 'ArrowLeft']], ['right', 'Right', ['KeyD', 'ArrowRight']],
  ['sprint', 'Sprint, fly fast', ['ShiftLeft', 'ShiftRight']], ['jump', 'Jump, vault, climb, chute, brake, swim up', ['Space']], ['crouch', 'Crouch, descend, dive', ['KeyC', 'ControlLeft']], ['prone', 'Lie down, crawl, dive at a run', ['KeyZ']],
  ['leanl', 'Lean left', ['KeyQ']], ['leanr', 'Lean right', ['KeyE']],
  ['fire', 'Fire', ['Mouse0']], ['aim', 'Aim', ['Mouse2']], ['reload', 'Reload, change bomb', ['KeyR']],
  ['swap', 'Change gun', ['Backquote', 'WheelUp', 'WheelDown']], ['slot1', 'First gun', ['Digit1']], ['slot2', 'Second gun', ['Digit2']],
  ['blade', 'Close weapon in hand', ['Digit7']], ['medhold', 'Med kit in hand', ['Digit5']],
  ['nade', 'Aim and throw grenade', ['KeyG']], ['nadeNext', 'Grenade in hand, change kind', ['Digit3']], ['plate', 'Armor plate', ['Digit4']], ['med', 'Use a med kit', ['KeyH']],
  ['gear', 'Place or use gear', ['KeyY']], ['gearNext', 'Gear in hand, change kind', ['Digit6']],
  ['use', 'Pick up, get in, revive, buy', ['KeyF']], ['bag', 'Bag: take and drop', ['Tab']], ['seat', 'Change seat', ['KeyX']], ['flare', 'Flares', ['KeyE', 'CapsLock']], ['strike', 'Air strike', ['KeyB']], ['goggles', 'Goggles on and off', ['KeyN']], ['melee', 'Swing your close weapon', ['KeyT']],
  ['view', 'First or third person', ['KeyV']], ['map', 'Big map', ['KeyM']], ['ping', 'Mark for your team (again to remove, hold for more)', ['Mouse1', 'KeyJ']],
];
export const usual = () => Object.fromEntries(ACTIONS.map(([id, , k]) => [id, [...k]]));
export function load(saved) { // what was saved over the usual keys
  const b = usual();
  for (const id in b) if (Array.isArray(saved?.[id])) b[id] = saved[id].filter(c => typeof c === 'string');
  const taken = new Set(Object.keys(b).filter(id => Array.isArray(saved?.[id])).flatMap(id => b[id])); // a key you chose is not also a newer usual one
  for (const id in b) if (!Array.isArray(saved?.[id])) b[id] = b[id].filter(c => !taken.has(c));
  // E is shared with leaning on purpose: nobody leans in a seat. Older saved keys had flares on Caps Lock only
  if (['', 'CapsLock'].includes(b.flare.join()) && !Object.keys(b).some(a => a !== 'leanr' && b[a].includes('KeyE'))) b.flare = ['KeyE', 'CapsLock'];
  return b;
}
export function bind(binds, id, code) { // a key does one thing: take it from whoever had it
  for (const a in binds) binds[a] = binds[a].filter(c => c !== code);
  binds[id] = [code];
}
const NAMED = { Backquote: '`', CapsLock: 'Caps Lock', Mouse0: 'Left mouse', Mouse1: 'Middle mouse', Mouse2: 'Right mouse', Mouse3: 'Mouse back', Mouse4: 'Mouse forward', WheelUp: 'Wheel up', WheelDown: 'Wheel down', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→' };
export const keyName = code => !code ? 'none' : NAMED[code] ?? code.replace(/^(Key|Digit)/, '').replace(/^(Shift|Control|Alt|Meta)(Left|Right)$/, '$2 $1').replace('Control', 'Ctrl');

// ---------- the page ----------
const $ = id => document.getElementById(id);
const store = (k, v) => localStorage.setItem(k, JSON.stringify(v)), read = k => { try { return JSON.parse(globalThis.localStorage?.getItem(k)); } catch { return null; } };
export const binds = load(read('drop-keys'));

// the list of keys: press one on the list, then the new key or mouse button. Esc leaves it as it was
export function editKeys(done) {
  let want = null;
  const box = $('binds'), fill = () => {
    box.innerHTML = '';
    for (const [id, name] of ACTIONS) {
      const b = box.appendChild(document.createElement('button'));
      b.innerHTML = `<span>${name}</span><b>${want === id ? 'Press a key…' : binds[id].map(keyName).join(', ') || 'none'}</b>`;
      b.onclick = () => { want = id; fill(); };
    }
  };
  const take = (e, code) => {
    if (!want) return false;
    e.preventDefault(); e.stopPropagation();
    if (code !== 'Escape') { bind(binds, want, code); store('drop-keys', binds); }
    want = null; fill();
    return true;
  };
  const key = e => take(e, e.code), wheel = e => take(e, e.deltaY < 0 ? 'WheelUp' : 'WheelDown');
  const mouse = e => { if (take(e, 'Mouse' + e.button) && e.button === 0) addEventListener('click', c => c.stopPropagation(), { capture: true, once: true }); };
  const hooks = [['keydown', key], ['mousedown', mouse], ['wheel', wheel]];
  for (const [ev, f] of hooks) addEventListener(ev, f, { capture: true, passive: false });
  $('resetkeys').onclick = () => { Object.assign(binds, usual()); localStorage.removeItem('drop-keys'); want = null; fill(); };
  $('closekeys').onclick = () => { for (const [ev, f] of hooks) removeEventListener(ev, f, { capture: true }); $('keys').hidden = true; done(); };
  fill(); $('keys').hidden = false;
}

// phone buttons: each can be anywhere, any size, more or less see-through. Places are parts of the screen
const PADS = { goggles: 'VISION', melee: 'MELEE',  fire: 'FIRE', aim: 'AIM', jump: 'JUMP', crouch: 'CROUCH', prone: 'PRONE', leanl: 'LEAN ◀', leanr: 'LEAN ▶', reload: 'RELOAD', swap: 'SWAP', throw: 'THROW', kind: 'NADE TYPE', plate: 'PLATE', med: 'MED', gear: 'GEAR', gearNext: 'GEAR TYPE', use: 'USE', bag: 'BAG', seat: 'SEAT', flare: 'FLARE', strike: 'STRIKE', pov: 'VIEW', ping: 'MARK', pause: 'II' };
let layout = {};
function place(id) {
  const p = layout[id];
  if (id === 'stick') { // the thumb area moves with it
    const r = 100 * (p?.s ?? 1);
    $('stickzone').style.cssText = p ? `left:calc(${p.x * 100}% - ${r}px);top:calc(${p.y * 100}% - ${r}px);width:${2 * r}px;height:${2 * r}px;bottom:auto` : '';
    return;
  }
  $(id).style.cssText = p ? `left:${p.x * 100}%;top:${p.y * 100}%;right:auto;bottom:auto;margin:0;translate:-50% -50%;scale:${p.s};opacity:${p.a}` : '';
}
const placeAll = () => ['stick', ...Object.keys(PADS)].forEach(place);
export function loadLayout() { layout = read('drop-layout') ?? {}; placeAll(); }
export const stickLook = () => layout.stick ? `scale:${layout.stick.s};opacity:${layout.stick.a};` : ''; // the ring under your thumb

export function editLayout(done) {
  const over = $('edit'), size = $('esize'), seen = $('eseen'), ring = $('stick'), was = {};
  let picked = null, drag = null;
  const el = id => id === 'stick' ? ring : $(id);
  const ghost = () => { // the stick is only on screen under a thumb: show where it lives
    const p = layout.stick;
    ring.style.cssText = `display:block;left:${(p?.x ?? 0.17) * 100}%;top:${(p?.y ?? 0.68) * 100}%;${stickLook()}`;
  };
  const put = id => { place(id); if (id === 'stick') ghost(); };
  const spot = id => { // its place now, written down the first time it is touched
    const r = el(id).getBoundingClientRect();
    return layout[id] ??= { x: (r.x + r.width / 2) / innerWidth, y: (r.y + r.height / 2) / innerHeight, s: 1, a: 1 };
  };
  const pick = id => {
    if (picked) el(picked).classList.remove('picked');
    picked = id;
    if (id) el(id).classList.add('picked');
    $('ename').textContent = id ? (PADS[id] ?? 'STICK') : 'Drag any button';
    size.disabled = seen.disabled = !id;
    size.value = layout[id]?.s ?? 1; seen.value = layout[id]?.a ?? 1;
  };
  for (const [id, label] of Object.entries(PADS)) { const b = $(id); was[id] = b.hidden; b.hidden = false; b.textContent = label; b._v = null; }
  const hudWas = $('hud').hidden;
  $('hud').hidden = false; over.hidden = false; document.body.classList.add('editing');
  ghost(); pick(null);
  over.onpointerdown = e => {
    if (e.target !== over) return; // the bar at the top
    const id = [...Object.keys(PADS).reverse(), 'stick'].find(k => { const r = el(k).getBoundingClientRect(); return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom; });
    pick(id ?? null);
    if (!id) return;
    const p = spot(id);
    drag = { p, id, dx: p.x * innerWidth - e.clientX, dy: p.y * innerHeight - e.clientY, pointer: e.pointerId };
    over.setPointerCapture(e.pointerId); put(id);
  };
  over.onpointermove = e => {
    if (e.pointerId !== drag?.pointer) return;
    drag.p.x = Math.min(0.98, Math.max(0.02, (e.clientX + drag.dx) / innerWidth)); drag.p.y = Math.min(0.96, Math.max(0.04, (e.clientY + drag.dy) / innerHeight));
    put(drag.id);
  };
  over.onpointerup = over.onpointercancel = () => { drag = null; };
  size.oninput = () => { spot(picked).s = +size.value; put(picked); };
  seen.oninput = () => { spot(picked).a = +seen.value; put(picked); };
  $('ereset').onclick = () => { layout = {}; placeAll(); ghost(); pick(null); };
  $('edone').onclick = () => {
    store('drop-layout', layout); pick(null);
    for (const id in was) $(id).hidden = was[id];
    ring.style.cssText = ''; $('hud').hidden = hudWas; over.hidden = true; document.body.classList.remove('editing');
    done();
  };
}
