// Peer-to-peer tables. Public relays only introduce browsers to each other; after that players talk directly.
import { joinRoom, scale } from '../vendor/net.js';

const appId = 'vector-mj.github.io/game';
const LETTERS = 'abcdefghjkmnpqrstuvwxyz23456789';
export const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(10)), b => LETTERS[b % LETTERS.length]).join('');

// on: { join(userId), leave(userId), message(msg, userId), error(code) }. User ids are verified by the library.
export async function openTable(code, seats, on) {
  const room = joinRoom({ appId, maxUsers: seats }, 'table-' + code);
  const talk = room.makeAction('say');
  talk.onMessage((text, { userId }) => {
    let msg;
    try { msg = JSON.parse(text); } catch { return; }
    if (msg && typeof msg === 'object') on.message(msg, userId);
  });
  room.onUserJoin(({ userId }) => on.join(userId));
  room.onUserLeave(({ userId }) => on.leave(userId));
  room.onError(e => on.error(e.code));
  const { userId } = await room.getSelf();
  return {
    me: userId,
    send: (msg, to) => talk.send(JSON.stringify(msg), { target: to }).catch(() => {}), // gone already: leave() follows
    close: () => room.leave(),
  };
}

// The lobby holds everyone looking for a table and every host whose table is open to anyone.
export function openLobby(onTables = () => {}) {
  const room = joinRoom({ appId, use: [scale()] }, 'lobby');
  const ads = room.makeUserState('table');
  ads.onChange(() => onTables(Object.entries(ads.getAll())
    .filter(([user, ad]) => ad && typeof ad === 'object' && ads.getMeta(user)?.online !== false).map(([, ad]) => ad)));
  return { post: ad => ads.set(ad), close: () => room.leave() };
}
