// Lessons are real games with prepared cards: the table, the rules and the buttons are the ones you play with.
// test.mjs plays every lesson from start to end against the real rules, and checks what the text claims.
// A step is { text, and any of:
//   set(s)     start from a new position: change a freshly set up game. Without it, play goes on from the step before.
//   auto       [[seat, move or (state) => move], ...] what the others do before it's your turn
//   want       the move you have to make, and hint, shown after any other move. ok(move) accepts more than one.
//   rig(s, m)  change the hidden cards just before your move counts
//   lay        [[label, cards], ...] rows of cards to look at instead of a game. look: cards to point out. glow: a selector to point out
//   expect(s)  must be true when the text appears. Only the tests use it. }
import { POWER, rankOf, same } from './games/tricks.js';
import { flips, places, colorOf } from './games/othello.js';

const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const NAMES = { A: 'Ace', J: 'Jack', Q: 'Queen', K: 'King' }, SUITS = { S: 'spades', H: 'hearts', C: 'clubs', D: 'diamonds' };
const c = t => 'SHCD'.indexOf(t.at(-1)) * 13 + RANKS.indexOf(t.slice(0, -1)); // 'KH' is the King of hearts
const cs = text => text ? text.split(' ').map(c) : [];
const without = (...used) => { const gone = new Set(used.flat()); return [...Array(52).keys()].filter(x => !gone.has(x)); };
const order = 'You can put your cards in your own order: drag a card left or right in your hand. ';
const touch = 'On a phone, tap a card to lift it and tap it again to play it. With a mouse, just click.';

// ---------- Court Piece and the no-trump games: one lesson. It's written with Ace high, and `as` swaps in the card of the same strength ----------
const HIGH = ['A', 'K', 'Q', 'J', '10', '9', '8', '7', '6', '5', '4', '3', '2'];
function tricks(game) {
  const ladder = [...RANKS].sort((a, b) => POWER[game](RANKS.indexOf(b) + 1) - POWER[game](RANKS.indexOf(a) + 1));
  const rank = r => ladder[HIGH.indexOf(r)], word = r => NAMES[rank(r)] ?? rank(r), as = t => c(rank(t.slice(0, -1)) + t.at(-1)), all = text => text.split(' ').map(as);
  const name = t => `${word(t.slice(0, -1))} of ${SUITS[t.at(-1)]}`, play = t => ({ t: 'play', card: as(t) }), court = game === 'courtpiece';
  const deal = ['KS JS 8S 4H 9D 5S AH 2H QD 10D 7D 6D 3D', '7H 9H 8H 8D 2D 4C 6H AS 10S 7S KC 9C 6C', '3H KH AD 5D 3C QH QS 9S 4S JC 8C 5C 2C', '5H 10H 4D KD AC JH 6S 3S 2S JD QC 10C 7C'].map(all);
  const start = s => Object.assign(s, { caller: 0, turn: 0, phase: 'play', drawn: [], hands: deal.map(h => [...h]), stock: [] });
  const strong = { courtpiece: 'The Ace is the strongest, then King, Queen, Jack, 10 and so on', notrump: 'The King is the strongest, then Queen, Jack, 10 and so on. The Ace is the weakest', notrumpace: 'The Ace is the strongest, then King, Queen, Jack, 10 and so on',
    lownotrump: 'Low cards win: 2 is the strongest, then 3, 4 and so on. The Ace is the weakest', lownotrumpace: 'Low cards win: the Ace is the strongest, then 2, 3, 4 and so on. The King is the weakest' }[game];
  return { players: 4, steps: [
    { text: 'You play in teams of two. Oscar sits across from you and is your partner, with a blue dot. Emma and Nora are your opponents, with a red square.', glow: '.seat',
      set: s => Object.assign(s, { caller: 0, drawn: cs('9C 4D QS 7H AD').map((card, i) => ({ seat: i % 4, card })), stock: without(cs('9C 4D QS 7H AD')) }) },
    { text: `Every match starts like this: cards are dealt face up until someone gets an Ace. You got it, so you’re the king. ${court ? 'The king chooses the trump suit and starts.' : 'The king plays the first card.'}`, look: 'AD', expect: s => s.caller === 0 && s.drawn.at(-1).seat === 0 },
    { text: `These are the cards of one suit, strongest first. ${strong}.${court ? '' : ' There is no trump in this game.'}`, ladder: true, lay: [['Strongest', ladder.slice(0, 5).map(r => r + 'S').join(' ')], ['Weakest', ladder.slice(-5).map(r => r + 'S').join(' ')]] },
    ...(court ? [{ text: 'The king sees five cards and picks one suit as trump. Trumps beat every other suit. Choose the suit you have most of: tap its coin.', want: { t: 'trump', suit: 0 }, hint: 'Count your cards. You have three spades and only one of each other suit.',
      set: s => { start(s); s.phase = 'trump'; s.stock = deal.flatMap(h => h.slice(5)); s.hands = deal.map(h => h.slice(0, 5)); } }] : []),
    { ...(court ? {} : { set: start }), text: `Now everyone has 13 cards and you start. All four play one card, and the strongest card of the first suit wins. That’s called a trick. Play your ${name('AH')}.`, want: play('AH'), hint: `Find your strongest heart, the ${word('A')}.`, expect: s => s.hands[0].length === 13 },
    { auto: [[1, play('7H')], [2, play('3H')], [3, play('5H')]], text: `Nobody could beat it, so your team won the trick. The score card shows it: 1 of 7. The winner starts the next trick. Play the ${name('4H')}.`, glow: '.score', want: play('4H'), hint: 'Play your other small heart this time.', expect: s => s.taken[0] === 1 && s.turn === 0 },
    { auto: [[1, play('9H')], [2, play('KH')], [3, play('10H')], [2, play('AD')], [3, play('4D')]], expect: s => s.taken[0] === 2 && s.trick.length === 2, want: play('3D'),
      text: `Oscar won that one for your team, then started diamonds. You have diamonds, so you must play one: the dark cards aren’t allowed. Oscar is already winning, so give your weakest, the ${word('3')}.`, hint: `Your partner already wins this trick. Save your strong diamonds and play the ${word('3')}.` },
    { auto: [[1, play('8D')], [2, play('5D')], [3, play('KD')]], expect: s => s.taken[0] === 3 && s.trick.length === 2, want: play('6D'),
      text: `3 of 7! Now Nora plays the ${name('KD')}. You can’t beat it, so don’t waste a good card. Play your weakest diamond.`, hint: `You lose this trick anyway. Your weakest diamond is the ${word('6')}.` },
    court ? { auto: [[1, play('2D')], [3, play('AC')]], expect: s => s.taken[1] === 1 && s.trick.length === 1, want: play('5S'), text: 'Nora won and starts clubs with the Ace. You have no clubs, so you may play anything. A trump beats even an Ace. Play your smallest spade.', hint: 'Spades are trump. The smallest one is enough, so keep the big ones.' }
      : { auto: [[1, play('2D')], [3, play('AC')]], expect: s => s.taken[1] === 1 && s.trick.length === 1, want: play('2H'), text: `Nora won and starts clubs. You have no clubs, so you may play anything, but another suit can never win. Throw away your weakest card, the ${name('2H')}.`, hint: `You can’t win this one. Get rid of the ${name('2H')}.` },
    { auto: [[1, play('4C')], [2, play('3C')]], expect: s => s.taken[court ? 0 : 1] === (court ? 4 : 2), text: court ? 'Your little trump beat the Ace. 4 of 7! When your partner is already winning, don’t use a trump.' : 'Nora wins this one. That’s fine: you lost only your worst card.', glow: '.score' },
    { text: `Near the end of the round, your team has 6 tricks. One more wins it. Nobody can beat the ${name('AH')}, so play it.`, want: play('AH'), hint: `The ${name('AH')} is sure to win.`, expect: s => s.taken[0] === 6,
      set: s => Object.assign(start(s), { hands: ['AH 5D 4D 2C', '7H 8D 4C 6H', '3H 9C 8C 5C', '5H QC 10C 7C'].map(all), trump: court ? 0 : null, taken: [6, 3], piles: [Array(24).fill(null), Array(12).fill(null)] }) },
    { auto: [[1, play('7H')], [2, play('3H')], [3, play('5H')]], expect: s => s.result?.team === 0 && s.result.points === 1 && s.score[0] === 1, glow: '.score',
      text: 'Seven tricks: your team wins the round and gets 1 point! Winning 7 to 0 gives 2 points, or 3 if you beat the king’s team.' },
    { text: 'If the king’s team wins, the same player stays king. If not, the next player becomes king. The first team with {target} points wins the match.' },
    { text: order + touch },
  ] };
}

// ---------- the other card games ----------
const gin = {
  players: 2, rules: { knock: 10 }, steps: [
    { text: 'Two players get ten cards each. You collect cards that belong together, called sets. There are two kinds: three or four of the same number, or three or more in a row in one suit.', lay: [['Same number', '7S 7H 7C'], ['In a row, same suit', '4D 5D 6D']], sets: true },
    { text: 'Here is your hand, with your set of 7s first. The first turn is special: you can take the card on the pile, or pass. The 6 of diamonds goes with your 4 and 5. Take it.', want: { t: 'draw', from: 'pile' }, hint: 'The 6 of diamonds makes 4, 5, 6 in a row. Take it.',
      set: s => { const hands = ['7S 7H 7C 4D 5D 9C 9H KC 3C 2S', 'KS KD KH 3H 4C 8D JS 5H 6S AC'].map(cs), top = cs('9S'); Object.assign(s, { hands, pile: cs('6D'), stock: [...without(...hands, cs('6D'), top), ...top], phase: 'upcard', turn: 0, dealer: 1 }); } },
    { text: 'After taking a card, you throw one away. Cards outside a set cost points: numbers cost what they show, an Ace 1, and Jack, Queen and King 10. So throw away the King.', want: { t: 'discard', card: c('KC') }, hint: 'The King costs the most, and it fits nothing you have.', expect: s => s.hands[0].length === 11 },
    { auto: [[1, { t: 'draw', from: 'stock' }], [1, { t: 'discard', card: c('9S') }]], text: 'Emma took a hidden card from the deck and threw away the 9 of spades. You can take from the deck or the pile. You already have two 9s, so tap the 9.', want: { t: 'draw', from: 'pile' }, hint: 'Take the 9 from the pile. It makes a third set.', expect: s => s.pile.at(-1) === c('9S') },
    { text: 'Three sets! Only the 3 and the 2 are left over. When your leftovers cost {knock} or less, you may knock to end the hand. Press “Knock with 2”. It throws away the 3 for you.', want: { t: 'knock', card: c('3C') }, hint: 'You could go on, but your hand is great. Press “Knock with 2”.', expect: s => s.hands[0].length === 11 },
    { text: 'Both hands are shown. Emma’s leftovers cost 37 and yours cost 2, so you score the difference: 35 points.', glow: '.score', expect: s => s.result.points === 35 && s.result.shown[0].points === 2 && s.result.shown[1].points === 37 && s.score[0] === 35 },
    { text: 'No leftovers at all is called gin, and gives 25 extra points. But be careful: if you knock and the other player has the same or less, they get the difference plus 25.' },
    { text: 'After a knock, the other player may add leftovers to your sets. The game does that, and finds your best sets. If only two cards are left in the deck, nobody scores. First to {target} points wins.' },
    { text: 'You can put your cards in your own order, for example to build your sets: drag a card left or right in your hand. Drag it up to the table to throw it away.' },
  ],
};

const put = (text, rank) => ({ t: 'put', cards: cs(text), rank });
const bluff = {
  players: 3, rules: { most: 4 }, steps: [
    { text: 'Get rid of all your cards first. You put them face down and say what they are, and you’re allowed to lie! The game uses only the cards from 6 up to Ace.',
      set: s => Object.assign(s, { hands: ['8S 8D JH KS QD 6C', 'KH 8H 10C 9S 7S', '6D 7H AD JC 10D 9D'].map(cs), turn: 0 }) },
    { text: 'You start, with the truth. Tap both of your 8s, then press 8 to say “two 8s”.', want: put('8S 8D', 8), hint: 'Pick only the two 8s, then press the 8 button.' },
    { auto: [[1, put('8H', 8)], [2, put('6D 7H', 8)]], want: { t: 'doubt' }, hint: 'Count the 8s: two from you, one from Emma, two from Oscar. That’s five, and there are only four.',
      text: 'Everyone has to say the same number. Emma said one 8 and Oscar says two 8s. But there are only four 8s, and you played two. Press Don’t believe.', expect: s => s.put.seat === 2 && s.put.count === 2 },
    { text: 'You caught Oscar, so Oscar takes the whole stack. You were right, so you start again. Now you lie: tap the Jack and the King, and press K to say “two Kings”.', want: put('JH KS', 13), hint: 'Pick the Jack and the King, then press K.', expect: s => s.hands[2].length === 9 && s.turn === 0 },
    { auto: [[1, { t: 'believe' }], [2, put('AD', 1)]], want: { t: 'believe' }, hint: 'It could be a lie, but try Believe this time.', expect: s => s.last.seat === 2 && s.hands[1].length === 6,
      text: 'Emma pressed Believe, but you lied, so Emma had to take your cards. Emma was wrong, so the next player started: Oscar says one Ace. Press Believe.' },
    { text: 'It was true, so those cards leave the game and you start again. If it had been a lie, you would have taken them. Put down your Queen and say “one Queen”.', want: put('QD', 12), hint: 'Tap the Queen, then press Q.', expect: s => s.out.length === 1 && s.turn === 0 },
    { auto: [[1, put('KH', 12)], [2, put('JC', 12)]], want: put('6C', 12), hint: 'Tap your 6, then press “Say one Queen”.', expect: s => s.hands[0].length === 1,
      text: 'Both say they have a Queen too. Your last card is a 6, so you have to lie: put it down as a Queen. If nobody catches you, you win.' },
    { auto: [[1, put('10C', 12)]], text: 'Emma went on without checking, so you win the round! When someone plays their last cards, only pressing Don’t believe on a lie can stop them.', glow: '.score', expect: s => s.result?.winner === 0 && s.score[0] === 1 },
    { text: 'To win the match, win {target} rounds. Good habits: lie with one card at a time, and count the cards you hold. With six or more players there are two packs, so eight of each number.' },
    { text: order + 'Tap a card to pick it, and tap it again to put it back.' },
  ],
};

const sevens = text => text.split(' ').map(r => r === '-' ? null : RANKS.indexOf(r) + (r === 'A' ? 0 : 13) + 156); // the seven cards have numbers of their own
const seven = {
  players: 2, rules: { most: 4 }, steps: [
    { text: 'The coin shows the main symbol of this round: hearts. In turn, you put cards face down and say they’re all hearts. You’re allowed to lie, but being wrong is dangerous.',
      set: s => Object.assign(s, { suit: 1, hands: ['5H QH 9C 4S KD', 'JH 3C 8D 10S 2C'].map(cs), seven: sevens('2 3 4 A 5 6 7'), turn: 0 }) },
    { text: 'Start with the truth. Tap your two hearts, the 5 and the Queen, then press “Say two hearts”.', want: put('5H QH'), hint: 'Pick only the two hearts this time.' },
    { auto: [[1, { t: 'accept' }], [1, put('JH 3C')]], want: { t: 'doubt' }, hint: 'Accept would let it pass. Try calling the bluff.', expect: s => s.put.seat === 1,
      text: 'Emma accepted, so it was Emma’s turn to put cards down. Emma says two hearts. Is it true? You can Accept, or call the bluff to turn them over. Call the bluff.' },
    { auto: [[1, { t: 'pick', at: 0 }]], text: 'One was a club: a lie! Whoever is wrong must pick one of seven cards. Six are safe numbers, and one is the Ace, the bullet. Emma was lucky. Safe cards don’t go back.', expect: s => s.last.honest === undefined && s.last.hit === false && s.seven.filter(Boolean).length === 6 },
    { text: 'New cards and a new symbol: diamonds. You have only one. Try a lie: put down the 2 of diamonds and the 8 of spades together.', want: put('2D 8S'), hint: 'Pick the 2 of diamonds and the 8 of spades.',
      set: s => Object.assign(s, { suit: 3, hands: ['2D 8S JC KH 6S', '5D 9D 10C 3S 7H'].map(cs), seven: sevens('- 3 4 A 5 6 7'), turn: 0 }) },
    { auto: [[1, { t: 'doubt' }]], want: { t: 'pick', at: 4 }, ok: m => m.t === 'pick', hint: 'Tap one of the six cards.', text: 'Emma called your bluff, and you lied. Now you must pick. Six cards are left, so the Ace is 1 in 6. Tap one of them.', expect: s => s.phase === 'pick' && s.turn === 0,
      rig: (s, m) => { const ace = s.seven.findIndex(x => x && rankOf(x) === 1); [s.seven[ace], s.seven[m.at]] = [s.seven[m.at], s.seven[ace]]; } },
    { text: 'Bang, the Ace! The score card counts it. Draw {aces} Aces and you’re out of the match. After an Ace, all seven cards are mixed again.', glow: '.score', expect: s => s.last.hit && s.score[0] === -1 },
    { text: 'One more rule. Emma just put down the last card in Emma’s hand. If you accept, Emma got rid of everything and you must pick. So call the bluff.', want: { t: 'doubt' }, hint: 'Accepting someone’s last cards means you must pick. Call the bluff.', auto: [[1, put('KC')]], expect: s => !s.hands[1].length,
      set: s => Object.assign(s, { suit: 1, hands: ['4C 9S 3H', 'KC'].map(cs), seven: sevens('2 3 4 A 5 6 7'), turn: 1 }) },
    { auto: [[1, { t: 'pick', at: 3 }]], text: 'A lie again, and this time Emma drew the Ace. The last player left wins. If you call a bluff and the cards were true, you are the one who picks.', glow: '.score', expect: s => s.last.hit && s.score[1] === -1 },
    { text: order + 'Good habits: tell the truth when you can, and be careful when someone puts down many cards at once.' },
  ],
};

const card = (t, suit) => ({ t: 'play', card: c(t), ...(suit !== undefined && { suit }) });
const evil7 = {
  players: 3, rules: {}, steps: [
    { text: 'Get rid of all your cards first. Play a card with the same suit or the same number as the one on the pile. Your 4 of hearts and your 9 both fit. Play the 9 of clubs.', want: card('9C'), hint: 'That one fits too, but play the 9 of clubs this time.',
      set: s => { const hands = ['9C 4H KS 8S 5D 7S JC', '7C QS 6H 10D 3C 6D', '9D 7D 10S AS 2H 4C'].map(cs); Object.assign(s, { hands, pile: cs('9H'), suit: 1, turn: 0, stock: without(...hands, cs('9H')) }); } },
    { auto: [[1, card('7C')], [2, card('7D')]], want: card('7S'), hint: 'Only a 7 can save you. Don’t draw.', expect: s => s.owe === 4,
      text: 'The evil 7! After a 7, the next player draws two cards, unless they play a 7 too. Emma and Oscar both played one, so now it’s four cards. Pass it on: play your 7.' },
    { auto: [[1, { t: 'draw' }], [2, card('10S')], [1, card('QS')]], want: card('8S'), hint: 'Play the 8 first. It gives you another go.', expect: s => s.hands[1].length === 10 && s.dir === -1 && s.turn === 0,
      text: 'Emma had no 7 and drew six! Then Oscar’s 10 turned play the other way round: Emma, then you. Now play your 8. After an 8 you go again.' },
    { text: 'Go again: the next card must fit on the 8. Play the King of spades. If nothing fits, you draw a card and your turn ends, so an 8 can’t be your last card.', want: card('KS'), hint: 'The King of spades has the same suit.', expect: s => s.again && s.turn === 0 },
    { auto: [[2, card('AS')]], want: card('JC', 1), hint: 'Tap the Jack, then the heart.', expect: s => s.turn === 0,
      text: 'Oscar’s Ace made Emma miss a turn. Nothing you have matches it, but a Jack goes on almost anything, and you choose the next suit. Tap the Jack, then ♥.' },
    { auto: [[2, card('2H')], [2, { t: 'give', to: 0 }], [1, card('6H')]], want: card('4H'), hint: 'Play your heart.', expect: s => s.hands[0].length === 3 && s.turn === 0,
      text: 'Oscar played a 2. After a 2 you choose a player, who takes a random card from your hand. Oscar chose you! Now it’s your turn. Play your 4 of hearts.' },
    { text: 'Later in the round. You have one card left, but it doesn’t fit. When nothing fits, draw a card: tap the deck or press Draw a card.', want: { t: 'draw' }, hint: 'Draw a card.',
      set: s => { const hands = ['QD', '9D JD 4S', '5D AH 9H 2C'].map(cs); Object.assign(s, { hands, pile: cs('3S'), suit: 0, turn: 0, stock: [...without(...hands, cs('3S 3D')), ...cs('3D')] }); } },
    { text: 'Lucky: the 3 of diamonds fits, because the number is the same. If it fits, you can play it right away. If not, the next player goes.', want: card('3D'), hint: 'Play the 3 you just drew.', expect: s => s.hands[0].length === 2 && s.turn === 0 },
    { auto: [[1, card('9D')], [2, card('5D')]], text: 'The others played diamonds, and your last card is a diamond. Play it and win the round.', want: card('QD'), hint: 'Play your Queen.', expect: s => s.hands[0].length === 1 && s.turn === 0 },
    { text: 'You’re out of cards! The others get penalty points: a Jack costs 20, an Ace 11, a King 4, a Queen 3, and the rest cost their number. If the last card was a Jack, it counts double.', glow: '.score', expect: s => s.result?.winner === 0 && s.score[1] === 24 && s.score[2] === 22 },
    { text: 'Points are bad. When someone reaches {target}, the match ends and the player with the fewest points wins. ' + order },
  ],
};

const holdem = {
  players: 4, rules: { chips: 1000, blind: 20, rise: 0 }, steps: [
    { text: 'You win chips by having the best five cards, or by making everyone else give up. First, everyone gets two hidden cards. Yours are strong: an Ace and a King.',
      set: s => { const hands = ['AS KD', '8C 3S', '10H 6C', 'QH QD'].map(cs), shared = cs('KH 7C 2D 9S 4H'); Object.assign(s, { hands, stock: [...shared, ...without(...hands, shared)] }); } },
    { text: 'Oscar and Nora had to pay a few chips before the cards came: the small and the big blind. The white dealer button moves every hand, so everybody pays in turn.', glow: '.score', expect: s => s.put[2] === 10 && s.put[3] === 20 && s.dealer === 1 },
    { text: 'To stay in, pay as much as the others: that’s a call. Fold means giving up this hand, and raise means paying more, so the others must too. Press Call 20.', want: { t: 'call' }, hint: 'Good idea for later, but press Call 20 this time.', expect: s => s.turn === 0 },
    { auto: [[1, { t: 'fold' }], [2, { t: 'call' }], [3, { t: 'check' }], [2, { t: 'check' }], [3, { t: 'check' }]], want: { t: 'raise', to: 60 }, ok: m => m.t === 'raise' && m.to <= 200, hint: 'Your hand is good, so make the others pay. Choose a bet of up to 200 and press Bet.', expect: s => s.board.length === 3 && s.turn === 0,
      text: 'Emma folded. Now three shared cards: everyone can use them. With the King you have a pair! Nobody has bet, so you could check for free. But bet: choose how much with the slider.' },
    { auto: [[2, { t: 'fold' }], [3, { t: 'call' }], [3, { t: 'raise', to: 100 }]], want: { t: 'call' }, hint: 'You have a good pair. Press Call 100.', expect: s => s.board.length === 4 && s.turn === 0,
      text: 'Oscar gave up and Nora paid. The fourth shared card is a 9, which doesn’t help you. Now Nora bets 100. Your pair of Kings is still good, so call.' },
    { auto: [[3, { t: 'check' }]], want: { t: 'check' }, hint: 'Press Check to see who wins.', expect: s => s.board.length === 5 && s.turn === 0, text: 'The fifth and last shared card. Nora checks: no bet. Check too, and both of you show your cards.' },
    { text: 'Your best five cards have a pair of Kings. Nora has a pair of Queens, so you win the pot! If both hands are equal, you share it. Suits never matter.', expect: s => s.result.won[0] > 0 && !s.result.won[3] },
    { text: 'Which hand beats which? Best of all: five in a row in one suit. Then four of the same. Then a full house, which is three and two.', lay: [['Straight flush', '9S 8S 7S 6S 5S'], ['Four of a kind', 'QS QH QC QD 3H'], ['Full house', '8D 8H 8C KD KS']], hands: true },
    { text: 'Next: a flush is five of one suit, in any order. A straight is five in a row in different suits. Then three of the same.', lay: [['Flush', 'AH JH 8H 6H 2H'], ['Straight', '10S 9D 8C 7C 6S'], ['Three of a kind', '5S 5H 5C KD 2S']], hands: true },
    { text: 'The weakest: two pair, one pair, and if you have nothing at all, your highest card. The table always tells you what you have.', lay: [['Two pair', 'JS JD 4H 4C AS'], ['Pair', '10H 10C KS 7D 3S'], ['High card', 'AD JC 8C 6H 2D']], hands: true },
    { text: 'A new hand: 7 and 2 are the worst cards you can get. Most hands aren’t worth playing. Fold, and it costs you nothing.', want: { t: 'fold' }, hint: 'Don’t pay for bad cards. Press Fold.',
      set: s => { const hands = ['7C 2D', 'AC 9H', 'KS JS', '8D 8C'].map(cs); Object.assign(s, { hands, stock: without(...hands) }); } },
    { text: 'You can also bet everything: all in. From each player you can win only as much as you put in yourself. The rest becomes a side pot for the others.', expect: s => s.folded[0] },
    { text: 'Lose your last chips and you’re out. The last player with chips wins. The blinds can grow during the match. If someone bets a lot, they often have a strong hand, or they’re bluffing!' },
  ],
};

// ---------- the boards ----------
const stones = rows => [...rows.join('')].map(ch => ({ X: 1, O: 2 })[ch] ?? 0); // X black, O white
const goAt = (x, y) => ({ t: 'place', at: y * 9 + x });
const goBoard = rows => s => { s.cells = stones([...rows, ...Array(9 - rows.length).fill('.........')]); s.history = [s.cells.join('')]; };
const go = {
  players: 2, rules: { size: 9, komi: 7.5, black: 'host', handicap: 0, level: 'easy' }, steps: [
    { text: 'You’re black, and black starts. You take turns placing stones where the lines cross. Stones never move. You want to surround more of the board than Emma. Place a stone anywhere.', set: () => {}, want: goAt(4, 4), ok: m => m.t === 'place', hint: 'Tap any crossing on the board.' },
    { text: 'The free points next to a stone, along the lines, are its breathing spaces. This white stone has only one left. Take it away!', want: goAt(5, 4), hint: 'Find the free point right beside the white stone.', set: goBoard(['.........', '.........', '......O..', '....X....', '...XO....', '....X....', '..O......']) },
    { text: 'Captured! It comes off the board, and the score card counts it. A stone at the edge has only three breathing spaces, and one in a corner only two.', glow: '.score', expect: s => s.caught[0] === 1 },
    { text: 'Stones that touch along a line share their breathing spaces, so they live or die together. Capture both white stones.', want: goAt(6, 4), hint: 'One free point is left beside the two stones.', set: goBoard(['.........', '.........', '..O......', '....XX...', '...XOO...', '....XX...', '.......O.']) },
    { text: 'Two at once. Now you’re in danger: your stone has one breathing space left. Save it by giving it more room.', want: goAt(5, 4), hint: 'Play right beside your own stone, where it can still breathe.', set: goBoard(['.........', '......X..', '.........', '....O....', '...OX....', '....O....', '..X......']) },
    { text: 'Saved: your two stones now share three breathing spaces. You may not play where your stone can’t breathe at all, unless that captures something.', expect: s => s.cells[41] === 1 && !s.cells[42] },
    { text: 'The most important idea. Your group in the corner is surrounded, with three free points inside. Play the middle one to split them into two.', want: { t: 'place', at: 1 }, hint: 'The middle point at the very edge, between the other two.', set: goBoard(['...XO....', 'XXXXO....', 'OOOOO....']) },
    { text: 'Now the group has two holes, called eyes. White would have to fill both at once, which is impossible, so your group can never be captured. Two eyes live, one eye dies.', eyes: [0, 2], expect: s => s.cells[1] === 1 && !s.cells[0] && !s.cells[2] },
    { text: 'You can capture one white stone here. Do it.', want: goAt(3, 4), hint: 'Play inside the white shape, next to the surrounded white stone.', set: goBoard(['.........', '.........', '.........', '..XO.....', '.XO.O....', '..XO.....']) },
    { text: 'White could take your stone straight back, and you again, for ever. So that isn’t allowed: White must first play somewhere else. This is called ko.', expect: s => s.banned.includes(4 * 9 + 2) && s.caught[0] === 1 },
    { text: 'The end of a game. Each side has walled off its part of the board, and there’s nothing useful left to do. So press Pass.', want: { t: 'pass' }, hint: 'Playing inside your own area doesn’t help. Press Pass.', set: goBoard(Array(9).fill('....XO...')) },
    { auto: [[1, { t: 'pass' }]], text: 'Emma passed too, so the game ends. Small stones show who owns each free point. If some stones could never escape, tap them first: they count as captured. Press Agree.', want: { t: 'agree' }, hint: 'Nothing here is dead, so press Agree.', expect: s => s.phase === 'count' && !s.dead.length && s.turn === 0 },
    { auto: [[1, { t: 'agree' }]], text: 'Your stones and area make 45. White has 36, plus 7.5 bonus points for going second. You win by 1.5!', expect: s => s.result?.winner === 0 && s.result.by === 1.5 && s.owners.filter(x => x === 1).length === 45 },
    { text: 'Good habits: start near the corners, then the sides, then the middle. Keep your stones connected. If you’re new, play on the small 9 × 9 board with the computer on Easy.' },
  ],
};

const oth = rows => s => { s.cells = stones(rows); };
const most = s => places(s.cells, colorOf(s, s.turn)).reduce((a, b) => flips(s.cells, b, colorOf(s, s.turn)).length > flips(s.cells, a, colorOf(s, s.turn)).length ? b : a);
const othello = {
  players: 2, rules: { level: 'easy', black: 'host' }, steps: [
    { text: 'You’re black and you start. Your new disc must trap white discs in a straight line between itself and another black disc. The dots show where you can go. Tap one.', set: () => {}, want: { t: 'place', at: 19 }, ok: m => m.t === 'place', hint: 'Tap one of the dots.' },
    { auto: [[1, s => ({ t: 'place', at: most(s) })]], text: 'The trapped disc flipped and became yours. Then Emma did the same to you. The player with the most discs at the end wins.', glow: '.score', expect: s => s.turn === 0 && s.cells.filter(Boolean).length === 6 },
    { text: 'One disc can trap in several directions at once: along rows, columns and diagonals. Here one dot flips five discs. Can you find it?', want: { t: 'place', at: 27 }, hint: 'Look for the dot where white lines meet from three sides, each ending in a black disc.',
      set: oth(['...X....', '...O....', '...O....', '.XO.OOX.', '...O....', '........', '.OX.....', '....XO..']), best: 5 },
    { text: 'Five discs, in three directions. But more discs early on isn’t always better, because Emma can flip them all back.', expect: s => s.flipped.length === 5 },
    { text: 'A disc in a corner can never be flipped again. That makes corners the best squares on the board. Take this one.', want: { t: 'place', at: 0 }, hint: 'Go for the corner.', set: oth(['.OOX....', '........', '..XO....', '..OXO...', '...OX...', '........', '........', '........']) },
    { text: 'That corner is yours for good. So don’t play right next to an empty corner: it often gives the corner to the other player.', expect: s => s.cells[0] === 1 && s.flipped.length === 2 },
    { text: 'Sometimes a player can’t trap anything. Play here and see what happens to Emma.', want: { t: 'place', at: 3 }, hint: 'Tap the dot in the top row.', set: oth(['XOO.....', '........', '........', '........', '........', 'XOO.....', '........', '........']), ok: m => m.at === 3 },
    { text: 'Emma has no move, so Emma misses a turn and you go again. When nobody can move, the game ends and the most discs wins. Finish it.', want: { t: 'place', at: 43 }, hint: 'Tap the last dot.', expect: s => s.skipped && s.turn === 0 },
    { text: 'No moves left for anyone. You have every disc, so you win! Good habits: go for the corners, stay out of the squares beside them, and don’t hurry to collect discs.', glow: '.score', expect: s => s.result?.winner === 0 && !s.cells.includes(2) },
  ],
};

const draw = at => ({ t: 'place', at });
const tictactoe = {
  players: 2, rules: { size: 3, row: 'auto', level: 'easy', first: 'host', rounds: 5 }, steps: [
    { text: 'Everyone has a mark of their own. You draw blue crosses and Emma draws red circles. Three of yours in a straight line wins the round. Start in the middle: most lines go through it.', set: () => {}, want: draw(4), hint: 'Tap the square in the middle.' },
    { auto: [[1, draw(0)]], text: 'Lines go across, down or diagonally. Now draw in the top right corner. Then you have two in a line, and one more would win.', want: draw(2), hint: 'Tap the top right corner.' },
    { auto: [[1, draw(6)]], text: 'Emma saw it and blocked you in the bottom left corner. But look: now Emma has two on the left side. Block that line, or you lose!', want: draw(3), hint: 'Emma needs the middle of the left side. Draw there first.', expect: s => s.cells[0] === 2 && s.cells[6] === 2 && !s.cells[3] },
    { auto: [[1, draw(5)]], text: 'Your block made two in a line again, so Emma blocked too. Only the middle column is still open for you. Draw at the top of it.', want: draw(1), hint: 'Tap the top middle square.' },
    { auto: [[1, draw(7)]], text: 'Blocked again, and now Emma has two along the bottom. One square is left. Take it.', want: draw(8), hint: 'Tap the last free square.', expect: s => s.cells[6] === 2 && s.cells[7] === 2 && s.cells.filter(x => !x).length === 1 },
    { text: 'Nobody got three in a line, so this round is a draw. With two good players that happens a lot. A round also ends early when every line is blocked.', expect: s => s.result?.winner === null },
    { text: 'So how do you win? With two threats at once. Emma is about to win in the bottom left corner. Block it, and see what else that does for you.', want: draw(6), hint: 'Draw in the bottom left corner.', set: s => { s.cells = [1, 0, 2, 0, 2, 0, 0, 0, 1]; s.round = 2; } },
    { auto: [[1, draw(3)]], text: 'You had two lines at once: the left side and the bottom. Emma could block only one of them. Win the round!', want: draw(7), hint: 'Finish the bottom line, in the middle.', expect: s => s.cells[6] === 1 && s.cells[8] === 1 && !s.cells[7] },
    { text: 'Three in a line! The score card counts your round. Then a new page starts, and the next player begins. Whoever wins the most of the {rounds} rounds wins the match.', glow: '.score', expect: s => s.result?.winner === 0 && s.score[0] === 1 && s.round === 2 && s.phase === 'handover' },
    { text: 'Up to eight can play, on bigger boards too. You may then need four or five in a row: the score card tells you. Good habits: take the middle, block in time, and build two lines at once.' },
  ],
};

const LESSONS = { gin, bluff, seven, evil7, holdem, go, othello, tictactoe };
const fill = (text, rules) => text.replace(/\{(\w+)\}/g, (_, key) => rules[key]);
// rules: the settings of the table. The lesson uses them too, except where it needs its own.
export function lessonFor(id, rules) {
  const lesson = POWER[id] ? tricks(id) : LESSONS[id === 'bluff' && rules.style === 'seven' ? 'seven' : id], all = { ...rules, ...lesson.rules, players: lesson.players };
  return { rules: all, steps: lesson.steps.map(s => ({ ...s, text: fill(s.text, all), hint: s.hint && fill(s.hint, all), lay: s.lay?.map(([label, cards]) => [label, cs(cards)]), look: s.look && cs(s.look) })) };
}

export const isRight = (step, m) => step.ok ? step.ok(m) : same(step.want, m) && step.want.at === m.at && step.want.rank === m.rank
  && (step.want.cards ?? []).length === (m.cards ?? []).length && (step.want.cards ?? []).every(x => m.cards.includes(x));
const first = () => 0; // lessons leave nothing to chance
export const others = (engine, s, [seat, move]) => engine.apply(s, seat, typeof move === 'function' ? move(s) : move, first);
export function yours(engine, s, step, m = step.want) {
  step.rig?.(s, m);
  return engine.apply(s, 0, m, first);
}
// The game as it stands at the start of a step, before the others move.
export function position(engine, id, { steps, rules }, at) {
  let from = at;
  while (from && !steps[from].set) from--;
  const { players, ...rest } = rules, s = engine.setup(id, first, players, rest);
  s.round = from + 1; // another round than before, so the table is laid again
  steps[from].set?.(s);
  for (const step of steps.slice(from, at)) {
    step.auto?.forEach(a => others(engine, s, a));
    if (step.want) yours(engine, s, step);
  }
  return s;
}
