// Tables on one Wi-Fi or hotspot, with no internet: the phone running the app passes every message on.
// Same shape as openTable in net.js.
export function openTable(code, seats, on) {
  const ws = new WebSocket(`ws://${location.host}/room/table-${code}`), peers = new Set();
  ws.onclose = () => { peers.forEach(p => on.leave(p)); peers.clear(); };
  return new Promise(done => {
    ws.onmessage = ({ data }) => {
      const cut = data.indexOf('\n'), user = cut < 0 ? data.slice(1) : data.slice(0, cut);
      if (cut < 0) { // = you, + joined, - left
        if (data[0] === '=') done({ me: user, send: (msg, to) => ws.readyState === 1 && ws.send(`${to ?? ''}\n${JSON.stringify(msg)}`), close: () => { ws.onclose = null; ws.close(); } });
        if (data[0] === '+') { peers.add(user); on.join(user); }
        if (data[0] === '-') { peers.delete(user); on.leave(user); }
        return;
      }
      let msg;
      try { msg = JSON.parse(data.slice(cut + 1)); } catch { return; }
      if (msg && typeof msg === 'object') on.message(msg, user);
    };
  });
}
