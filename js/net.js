// Peer-to-peer tables. Public relays introduce browsers to each other; after that players talk directly,
// or through the same relays, encrypted, when a network or VPN blocks direct connections (relay.js).
import { joinRoom, scale } from '../vendor/net.js';
import { RELAYS, RelayConnection } from './relay.js';

const appId = 'vector-mj.github.io/game';
const LETTERS = 'abcdefghjkmnpqrstuvwxyz23456789';
export const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(10)), b => LETTERS[b % LETTERS.length]).join('');

const relayConfig = { urls: RELAYS };
const direct = { appId, relayConfig }, relayed = { ...direct, rtcPolyfill: RelayConnection };
const PATIENCE = 6000; // how long a direct connection gets before the relayed one is used

// on: { join(userId), leave(userId), message(msg, userId), error(code) }. User ids are verified by the library.
// Everyone sits in two rooms with the same people: one with direct connections, one through the relays.
// Each person is reached by one of them, and by the other when that one breaks. Then join() comes again, as messages may be lost.
// The relayed room stays open even when nobody needs it, a small message per pair every 20 s.
export async function openTable(code, seats, on) {
  const routes = new Map(), here = [new Set(), new Set()], talks = [], timers = new Set(); // routes: user -> 0 direct, 1 relayed
  let closed = false;
  const take = (user, i) => { if (!closed && !routes.has(user) && here[i].has(user)) { routes.set(user, i); on.join(user); } };
  const enter = (config, name, i) => {
    const room = joinRoom({ ...config, maxUsers: seats }, name), talk = talks[i] = room.makeAction('say');
    talk.onMessage((text, { userId }) => {
      let msg;
      try { msg = JSON.parse(text); } catch { return; }
      if (closed || !msg || typeof msg !== 'object') return;
      here[i].add(userId);
      take(userId, i);
      on.message(msg, userId);
    });
    room.onUserJoin(({ userId }) => {
      here[i].add(userId);
      if (!i) return take(userId, 0);
      const t = setTimeout(() => { timers.delete(t); take(userId, 1); }, PATIENCE);
      timers.add(t);
    });
    room.onUserLeave(({ userId }) => {
      here[i].delete(userId);
      if (closed || routes.get(userId) !== i) return;
      routes.delete(userId);
      take(userId, 1 - i);
      if (!routes.has(userId)) on.leave(userId);
    });
    room.onError(e => {
      if (e.code === 'peer-connect-failed' ? i && !routes.size : e.code === 'room-full' || !i) on.error(e.code); // a blocked direct connection is no trouble by itself
    });
    return room;
  };
  const rooms = [enter(direct, 'table-' + code, 0)];
  const { userId } = await rooms[0].getSelf(); // first, so that both rooms use the same identity
  rooms.push(enter(relayed, 'relayed-' + code, 1));
  return {
    me: userId,
    send: (msg, to) => {
      const text = JSON.stringify(msg);
      for (const user of to ? [to] : routes.keys()) if (routes.has(user)) talks[routes.get(user)].send(text, { target: user }).catch(() => {}); // gone already: leave() follows
    },
    close: () => { closed = true; timers.forEach(clearTimeout); rooms.forEach(r => r.leave()); },
  };
}

// The lobby holds everyone looking for a table and every host whose table is open to anyone.
export function openLobby(onTables = () => {}) {
  const rooms = [[direct, 'lobby'], [relayed, 'lobby-relayed']].map(([config, name]) => joinRoom({ ...config, use: [scale()] }, name));
  const ads = rooms.map(r => r.makeUserState('table'));
  const listed = s => Object.entries(s.getAll()).filter(([user, ad]) => ad && typeof ad === 'object' && s.getMeta(user)?.online !== false).map(([, ad]) => [ad.code, ad]);
  ads.forEach(s => s.onChange(() => onTables([...new Map(ads.flatMap(listed)).values()])));
  return { post: ad => ads.forEach(s => s.set(ad)), close: () => rooms.forEach(r => r.leave()) };
}
