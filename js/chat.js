// The chat box of an online table. The host passes every message on (main.js); nothing is kept once you leave.
const EMOJI = '😀 😂 🤣 😊 😍 😘 😎 🤩 😉 😜 🤔 🤨 😐 🙄 😏 😬 😅 😢 😭 😱 😡 🤯 😴 🥳 🤗 🤫 😇 🤡 👻 💀 👍 👎 👏 🙌 🙏 💪 🤝 👋 ✌️ 🤞 👀 🧠 ❤️ 💔 🔥 ⭐ 🎉 🏆 🎲 ♠️ ♥️ ♟️ 🍀 💰 ⏰ ☕'.split(' ');
export const tidyText = text => typeof text === 'string' ? [...text.slice(0, 1000).replace(/\s+/g, ' ').trim()].slice(0, 200).join('') : '';
export function mayTalk(times, most, now = Date.now()) { // at most this many messages in ten seconds
  while (times[0] <= now - 10000) times.shift();
  return times.length < most && !!times.push(now);
}

export function chatBox(send, covered) { // covered(): a sheet is open, so the chat has to go on top of it
  const $ = id => document.getElementById(id), box = $('chat'), said = $('said'), form = $('write'), input = form.elements[0], opener = $('chatter'), heard = $('heard');
  const ways = new Set(), times = [];
  let unread = 0, timer = 0;
  const mark = () => {
    opener.dataset.unread = unread || '';
    opener.ariaLabel = unread ? `Chat, ${unread} new` : 'Chat';
    for (const b of ways) if (b.isConnected) b.textContent = unread ? `Chat (${unread} new)` : 'Chat'; else ways.delete(b);
  };
  const show = () => { covered() ? box.showModal() : box.show(); said.scrollTop = said.scrollHeight; };
  const open = () => {
    if (box.open) return box.close();
    unread = 0;
    heard.textContent = '';
    mark();
    show();
    if (matchMedia('(pointer: fine)').matches) input.focus(); // on a phone the keyboard would cover what was said
  };
  opener.onclick = open;
  $('hush').onclick = () => box.close();
  box.onclick = e => { if (e.target === box) box.close(); }; // beside it, when it's on top of a sheet
  box.onkeydown = e => { if (e.key === 'Escape') { e.preventDefault(); box.close(); } };
  $('faces').onclick = e => { $('emoji').hidden = !$('emoji').hidden; e.currentTarget.ariaExpanded = !$('emoji').hidden; said.scrollTop = said.scrollHeight; };
  $('emoji').append(...EMOJI.map(face => Object.assign(document.createElement('button'), { type: 'button', textContent: face, onclick() {
    if (input.value.length + face.length <= input.maxLength) input.setRangeText(face, input.selectionStart, input.selectionEnd, 'end');
  } })));
  form.onsubmit = e => {
    e.preventDefault();
    const text = tidyText(input.value);
    if (!text) return;
    if (!mayTalk(times, 6)) {
      input.setCustomValidity('That was fast. Wait a few seconds, then send it.');
      input.reportValidity();
      return input.setCustomValidity('');
    }
    input.value = '';
    send(text);
  };
  const fit = () => box.style.setProperty('--room', `${visualViewport.height}px`); // what the keyboard leaves
  visualViewport?.addEventListener('resize', fit);
  return {
    way() { const b = Object.assign(document.createElement('button'), { type: 'button', onclick: open }); ways.add(b); queueMicrotask(mark); return b; },
    over(change) { // a sheet opens or closes: stay on top and keep the cursor
      const was = box.open, at = was && box.contains(document.activeElement) && document.activeElement;
      if (was) box.close();
      change();
      if (was) { show(); if (at) at.focus(); }
    },
    reset(on) {
      box.close();
      said.replaceChildren();
      input.value = heard.textContent = '';
      unread = 0;
      opener.hidden = !on;
      mark();
    },
    add(name, text, mine) {
      const li = document.createElement('li'), who = document.createElement('b'), what = document.createElement('span');
      who.textContent = name;
      what.textContent = text; // as text, so nobody can send HTML
      what.dir = 'auto';
      li.className = mine ? 'mine' : '';
      li.append(who, what);
      said.append(li);
      while (said.children.length > 100) said.firstChild.remove();
      said.scrollTop = said.scrollHeight;
      if (box.open || mine) return;
      unread++;
      mark();
      heard.textContent = `${name}: ${text}`;
      clearTimeout(timer);
      timer = setTimeout(() => { heard.textContent = ''; }, 5000);
    },
  };
}
