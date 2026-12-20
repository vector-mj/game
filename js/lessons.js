// Lessons are real games with prepared cards: the table, the rules and the buttons are the ones you play with.
// test.mjs plays every lesson from start to end against the real rules, and checks what the text claims.
// A step is { text, and any of:
//   set(s)     start from a new position: change a freshly set up game. Without it, play goes on from the step before.
//   auto       [[seat, move or (state) => move], ...] what the others do before it's your turn
//   want       the move you have to make, and hint, shown after any other move. ok(move) accepts more than one.
//   rig(s, m)  change the hidden cards just before your move counts
//   lay        [[label, cards], ...] rows of cards to look at instead of a game. look: cards to point out. glow: a selector to point out
//   expect(s)  must be true when the text appears. Only the tests use it, and best: they check that the wanted move is as good as any, or the only good one (best: 'only'). }
import { POWER, rankOf, same, toWin } from './games/tricks.js';
import { cardsFor } from './games/gin.js';
import { safeLines } from './games/dots.js';
import { flips, places, colorOf } from './games/othello.js';
import { start as chessFrom, squareAt, NAMES as MEN } from './games/chess.js';
import { start as backgammonFrom, lay as put15, START, pips } from './games/backgammon.js';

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
    { text: 'Two to eight can play. With an even number from four up, every second player is on your team. With three, five or seven, everyone plays alone, and 5, 3 or 2 tricks win the round.', expect: s => [3, 5, 7].map(toWin).join() === '5,3,2' },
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
    { text: 'Up to four can play. Three get 10 cards each, four get 7, and an empty deck is refilled with the thrown cards. If you knock, you score the difference with everyone, unless somebody has as little as you.', expect: s => [3, 4].map(cardsFor).join() === '10,7' },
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

// ---------- chess ----------
const fen = text => s => chessFrom(s, text);
const mv = t => ({ t: 'move', from: squareAt(t), to: squareAt(t.slice(2)), ...(t[4] && { promo: MEN.findIndex(n => n === { q: 'queen', n: 'knight' }[t[4]]) }) });
const mate = s => s.result?.winner === 0 && s.result.why === 'mate';
const chessRules = { level: 'easy', white: 'host' };
const chess = {
  players: 2, rules: chessRules, steps: [
    { text: 'You’re white, and white starts. You each move one piece in turn, and whoever traps the other king wins. Tap the pawn in front of your king, then tap two squares ahead. You can also drag it.', set: () => {}, want: mv('e2e4'), hint: 'Your king is the tall one with the cross, on e1. Move the pawn in front of it from e2 to e4.' },
    { text: 'A rook moves in straight lines, as far as the way is free. If it lands on an enemy piece, that piece is captured. Take the pawn with your rook.', want: mv('d2d5'), hint: 'Tap the rook, then the black pawn with the red ring.', set: fen('4k3/8/8/3p4/8/8/3R4/4K3 w - -') },
    { text: 'A bishop moves diagonally, so it always stays on squares of one colour. Take the knight with your bishop.', want: mv('d3g6'), hint: 'Follow the diagonal from your bishop up to the right.', set: fen('4k3/8/6n1/8/8/3B4/8/4K3 w - -') },
    { text: 'The queen does both: straight lines and diagonals. That makes it the strongest piece. Take the rook.', want: mv('d1a4'), hint: 'The black rook is on a diagonal, up to the left.', set: fen('4k3/8/8/8/r7/8/8/3QK3 w - -') },
    { text: 'A knight moves two squares one way and one to the side. It’s the only piece that can jump over others. Jump out and take the pawn.', want: mv('d3e5'), hint: 'From the knight: two squares up, one to the right.', set: fen('4k3/8/8/4p3/2PPP3/2PN4/2PPP3/4K3 w - -') },
    { text: 'Pawns walk straight ahead, one square, or two from where they start. But they capture diagonally! They never go back. Take the black pawn.', want: mv('e4d5'), hint: 'Walking straight on is allowed, but capture this time: diagonally to the left.', set: fen('4k3/8/8/3p4/4P3/8/8/4K3 w - -') },
    { text: 'What are pieces worth? A pawn 1, a knight or bishop 3, a rook 5, the queen 9. Here your queen can take two things, but the pawn is protected by another pawn. Take the one that’s free.', want: mv('d1h5'), best: 'only', hint: 'If you take the pawn, you lose your queen for it. Nobody protects the knight.', set: fen('4k3/4p3/3p4/7n/8/8/8/3QK3 w - -') },
    { text: 'Check! The rook attacks your king, and you must do something about it now: move away, put a piece in between, or capture the attacker. Here you can capture it.', want: mv('c2e4'), hint: 'That saves your king too, but you can do better: take the rook with your bishop.', set: fen('4k3/8/8/8/4r3/8/2B5/4K3 w - -'), expect: s => s.check, best: true },
    { text: 'When a king is in check and nothing helps, it’s checkmate, and the game is over. The black king is locked in by its own pawns. Find the move that wins at once.', want: mv('d1d8'), hint: 'Go all the way to the last row with your rook.', set: fen('6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - -'), best: 'only' },
    { text: 'Checkmate, you win! The rook covers the whole last row, and the king’s own pawns block the way out. You never actually capture a king.', expect: mate },
    { text: 'Once a game, your king may castle: it goes two squares towards a rook, and the rook jumps over it. That brings the king to safety. Tap your king, then g1.', want: mv('e1g1'), hint: 'Move the king two squares to the right, next to the rook in the corner.', set: fen('r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq -') },
    { text: 'You may castle only if that king and rook haven’t moved, nothing stands between them, and the king isn’t in check and doesn’t cross or reach an attacked square.', expect: s => s.last.castled && s.board.cells[61] === 4 },
    { text: 'A pawn that reaches the last row turns into a better piece, nearly always a queen. Walk yours to the end.', want: mv('d7d8q'), hint: 'Move the pawn to d8. Tapping the square makes a queen.', set: fen('8/3P4/8/8/7k/8/8/4K3 w - -') },
    { auto: [[1, mv('f7f5')]], text: 'A strange rule, called en passant. Black’s pawn just jumped two squares and landed beside yours. Right now, and only now, you may take it as if it had moved one. Go diagonally behind it.', want: mv('e5f6'), hint: 'Move your pawn to f6, the square it jumped over.', set: fen('4k3/5p2/8/4P3/8/8/8/4K3 b - -'), expect: s => s.board.pass === squareAt('f6') },
    { text: 'Careful when you’re winning! If the other side can’t move but isn’t in check, that’s stalemate: only a draw. Queen to c7 would do that here. Find checkmate instead.', want: mv('c1c8'), best: 'only', hint: 'The king must be attacked when it has nowhere to go. Use the last row.', set: fen('k7/8/1K6/8/8/8/8/2Q5 w - -') },
    { text: 'Checkmate. It’s also a draw when the same position comes up three times, after fifty moves each without a capture or pawn move, or when too few pieces are left to win.', expect: mate },
    { text: 'A good start: put a pawn or two in the middle, bring out your knights and bishops, and castle early. Before every move, ask yourself what the other player wants to do next.' },
  ],
};
const chessMore = {
  players: 2, rules: chessRules, steps: [
    { text: 'The fork: one piece attacks two at once, and only one can be saved. Knights are the best at it. Find the jump that attacks the king and the queen.', want: mv('e4f6'), best: 'only', hint: 'Look for a square from which the knight reaches both g8 and d7.', set: fen('6k1/3q1p1p/6p1/8/4N3/8/5PPP/6K1 w - -') },
    { auto: [[1, mv('g8g7')]], text: 'The king has to move, so the queen is yours.', want: mv('f6d7'), best: true, hint: 'Take the queen with your knight.', expect: s => !s.check },
    { text: 'The pin: your bishop looks at the knight, and right behind it stands the king. So the knight may not move at all. A pinned piece is easy prey: attack it again, with something cheap.', want: mv('d4d5'), best: true, hint: 'Push your pawn towards the knight.', set: fen('4k3/1p3ppp/2n5/1B6/3P4/8/5PPP/6K1 w - -') },
    { auto: [[1, mv('e8e7')]], text: 'The king stepped out of the pin, but too late: it’s your move, and the pawn takes a whole knight.', want: mv('d5c6'), best: true, hint: 'Take the knight with the pawn.' },
    { text: 'The skewer is a pin the other way round: the valuable piece stands in front. Attack the king along a line, and when it steps aside, you take what was behind it.', want: mv('a1d1'), best: 'only', hint: 'King and queen stand on the same line. Put your rook on it.', set: fen('3q4/8/8/3k4/8/8/6K1/R7 w - -') },
    { auto: [[1, mv('d5e6')]], text: 'The king had to leave the line. Collect the queen.', want: mv('d1d8'), best: true, hint: 'Go up the line with your rook.' },
    { text: 'Discovered check: one piece steps away and opens the line for another. Your rook will give check as soon as the knight moves, so the knight is free to attack anything it likes.', want: mv('e5c6'), best: 'only', hint: 'Choose the knight move that attacks the queen on d8.', set: fen('3qk3/pp3ppp/8/4N3/8/8/5PPP/4R1K1 w - -') },
    { auto: [[1, mv('e8f8')]], text: 'Black had to answer the check from the rook, so nothing could save the queen.', want: mv('c6d8'), best: true, hint: 'Take the queen.' },
    { text: 'Count before you trade. Two of your pieces aim at e8, and only the queen protects the rook there. So you win that fight. Start with the cheaper piece, because the first one gets taken.', want: mv('e1e8'), best: true, hint: 'That works too, but it costs your queen. Take the rook on e8 with your own rook.', set: fen('3qr1k1/5ppp/8/8/Q7/8/5PPP/4R1K1 w - -') },
    { auto: [[1, mv('d8e8')]], text: 'The queen took back, and now nobody is left to guard the last row.', want: mv('a4e8'), best: 'only', hint: 'Take back with the queen: it’s checkmate.' },
    { text: 'Remove the guard. Your queen and bishop aim at h7, and only the knight on f6 protects it. So take the protector.', want: mv('g5f6'), best: true, hint: 'Take the knight on f6 with your bishop.', set: fen('r4rk1/ppp2ppp/5n2/6B1/8/3Q4/PPB2PPP/6K1 w - -') },
    { auto: [[1, mv('g7f6')]], text: 'Black took back, and h7 has lost its guard. Your bishop backs up the queen. Finish it.', want: mv('d3h7'), best: 'only', hint: 'Queen takes the pawn on h7.' },
    { text: 'The smothered mate: a king locked in by its own pieces, and a knight that jumps over them. It starts with a sacrifice that looks crazy. Check the king on g8!', want: mv('b3g8'), best: 'only', hint: 'Queen to g8. The knight protects it, so the king can’t take.', set: fen('5r1k/6pp/7N/8/8/1Q6/6PP/6K1 w - -') },
    { auto: [[1, mv('f8g8')]], text: 'The rook had to take, and now the king has no free square left at all. Let the knight do it.', want: mv('h6f7'), best: 'only', hint: 'Knight to f7.' },
    { text: 'The double check, from a famous game: Réti against Tartakower, Vienna 1910. Lure the king to a square where two pieces can attack it at the same time. Give up your queen!', want: mv('d3d8'), best: 'only', hint: 'Queen to d8, with check. The king must take it.', set: fen('rnb1kb1r/pp3ppp/2p5/4q3/4n3/3Q4/PPPB1PPP/2KR1BNR w kq -') },
    { auto: [[1, mv('e8d8')]], text: 'Now move the bishop so that it gives check, and opens the line for the rook too. Against two checks at once, capturing or blocking is useless: the king must run.', want: mv('d2g5'), best: 'only', hint: 'Bishop to g5.' },
    { auto: [[1, mv('d8c7')]], text: 'It ran to c7. One more move ends it.', want: mv('g5d8'), best: 'only', hint: 'Bishop to d8: the rook protects it, and every way out is covered.' },
    { text: 'Checkmate, after giving up the queen. So in every position, look first at checks, then captures, then threats, even those that seem silly. That’s how strong players find these.', expect: mate },
    { text: 'Now some strategy. No black pawn can ever attack d5 any more: they’ve all gone past it. Such a square is an outpost, and a knight there is worth almost as much as a rook.', want: mv('c3d5'), best: true, hint: 'Jump to d5 with your knight.', set: fen('r1bq1rk1/pp3ppp/2np4/2p1p3/4P3/2NP4/PPP2PPP/R1BQ1RK1 w - -') },
    { text: 'Rooks need open lines, where no pawns are in the way. Best of all is the seventh row: from there a rook attacks the pawns that never moved, and locks in the king.', want: mv('d1d7'), best: true, hint: 'Go up the open line to d7.', set: fen('2r3k1/p4pp1/1p5p/8/8/1P5P/P4PP1/3R2K1 w - -') },
    { text: 'Endgames are won by the king. When two kings face each other with one square between, whoever must move has to give way. That’s the opposition. Take it: it’s the only move that wins.', want: mv('d5e5'), best: 'only', hint: 'Step right in front of the black king, with one square between you.', set: fen('8/4k3/8/3K4/4P3/8/8/8 w - -') },
    { auto: [[1, mv('e7d7')]], text: 'Black had to step aside. So pass on the other side, and your king clears the way for the pawn.', want: mv('e5f6'), best: 'only', hint: 'The black king went left, so go forward on the right: f6.' },
    { text: 'The breakthrough: three pawns against three, and the black king is too far away. Give up two pawns and the third one runs through. Start in the middle.', want: mv('b5b6'), best: 'only', hint: 'Push the middle pawn.', set: fen('8/ppp5/8/PPP5/8/6k1/8/6K1 w - -') },
    { auto: [[1, mv('a7b6')]], text: 'Black took towards the middle. Now offer the other one, so that the last black pawn has to leave its line too.', want: mv('c5c6'), best: 'only', hint: 'Push the pawn on the c line.' },
    { auto: [[1, mv('b7c6')]], text: 'Nobody can stop your last pawn any more. Run!', want: mv('a5a6'), best: 'only', hint: 'Push the pawn on the edge.' },
    { text: 'The most important rook ending. Your king stands in front of its own pawn, and outside it will be checked for ever. So build a bridge: first bring your rook to the fourth row.', want: mv('f1f4'), best: true, hint: 'Rook to f4. You’ll see soon why the fourth row matters.', set: fen('6K1/4k1P1/8/8/8/8/7r/5R2 w - -') },
    { auto: [[1, mv('h2h1')]], text: 'Drive the black king one line further away.', want: mv('f4e4'), best: true, hint: 'Give check from e4.' },
    { auto: [[1, mv('e7d7')]], text: 'Now your king can come out.', want: mv('g8f7'), best: true, hint: 'King to f7.', },
    { auto: [[1, mv('h1f1')]], text: 'The checks begin. Walk down towards your rook, and stay close to the pawn.', want: mv('f7g6'), best: true, hint: 'King to g6.' },
    { auto: [[1, mv('f1g1')]], text: 'Check again. Keep walking down.', want: mv('g6f6'), ok: m => m.from === 22 && m.to === 21, best: true, hint: 'King to f6.' },
    { auto: [[1, mv('g1f1')]], text: 'And once more, next to the fourth row.', want: mv('f6g5'), best: true, hint: 'King to g5.' },
    { auto: [[1, mv('f1g1')]], text: 'Here is the bridge: your rook steps in between, protected by the king. No more checks, and the pawn becomes a queen. This is called the Lucena position.', want: mv('e4g4'), best: 'only', hint: 'Block the check with your rook on g4.' },
    { auto: [[1, mv('e4e3')]], text: 'And the defence. Keep your rook on the third row while the pawn is further up, so the king can’t come closer. Black just pushed it, so there’s no shelter left. Go to the far end and check from behind!', want: mv('a3a8'), ok: m => m.from === 40 && [0, 8].includes(m.to), hint: 'Move your rook all the way up, as far as you can from the king.', set: fen('8/8/8/8/3kp3/R7/7r/4K3 b - -') },
    { auto: [[1, mv('d4d3')]], text: 'Black threatens checkmate, but you’re first. Keep checking from behind: the king has nowhere to hide, so it’s a draw. This is called the Philidor position.', want: mv('a8d8'), ok: m => m.to % 8 === 3, best: true, hint: 'Give check on the d line.' },
    { text: 'How to get better: solve a few puzzles a day, play slowly, and after a game find the one move where it turned. The computer on Hard is a tough partner for that.' },
  ],
};

// ---------- backgammon ----------
const go1 = (from, to) => ({ t: 'move', from, to }), done = { t: 'done' }, roll = { t: 'roll' }, rolls = (...dice) => s => { s.next = [dice]; return roll; };
const board = (mine, theirs, dice, more) => s => Object.assign(backgammonFrom(s, [mine, theirs].map(x => x ? put15(...x) : START()), dice), more);
const asked = (mine, theirs, more) => s => Object.assign(backgammonFrom(s, [put15(...mine), put15(...theirs)], null, 1), { phase: 'answer', turn: 0 }, more); // Emma just doubled
const past = s => s.men[0].findLastIndex(n => n) + s.men[1].findLastIndex(n => n) < 25; // nobody can hit any more
const backgammon = {
  players: 2, rules: { level: 'easy', target: 3, cube: 'on' }, steps: [
    { text: 'You’re white. Your checkers travel from high numbers to low: from point 24 all the way round to your home, points 1 to 6, and then off the board. Emma’s go the other way. First to take all 15 off wins.', set: board(null, null, [3, 1]) },
    { text: 'You rolled 3 and 1. Each die is a move of its own. Start with the 3: tap a checker on point 8, then tap point 5. You can also drag it.', want: go1(8, 5), hint: 'Your checkers are the white ones. Move one from point 8 to point 5.' },
    { text: 'Now the 1: move a checker from 6 to 5. Two or more of your checkers on a point make it yours. They’re safe there, and Emma can’t land on it.', want: go1(6, 5), hint: 'Move one checker from point 6 to point 5.' },
    { text: 'Both dice are used. You can still take your moves back with Undo. But this is a great start, so press Done.', want: done, hint: 'Press Done.' },
    { auto: [[1, rolls(6, 2)], [1, go1(24, 18)], [1, go1(13, 11)], [1, done]], text: 'Emma left some checkers on their own. A single checker is called a blot, and it can be hit. Your turn: roll the dice.', want: roll, rig: s => { s.next = [[6, 1]]; }, hint: 'Press “Roll the dice”, or tap the board.' },
    { text: '6 and 1! Emma has a blot on your point 7. Land on it with a checker from 13.', want: go1(13, 7), hint: 'That’s 6 steps: from point 13 to point 7.', expect: s => s.men[1][18] === 1 },
    { text: 'Hit! Her checker goes to the bar in the middle, and has to start all over. Now your own checker is alone there. Cover it with the 1, from 8.', want: go1(8, 7), hint: 'Move a checker from point 8 to point 7.', expect: s => s.men[1][25] === 1 },
    { text: 'Press Done. Emma has to bring that checker back in through your home before she may move anything else.', want: done, hint: 'Press Done.' },
    { auto: [[1, rolls(6, 5)], [-1, { t: 'next' }]], text: 'She rolled 6 and 5, but points 6 and 5 are yours. So there was no way in, and she missed her turn. That’s why points in your home are so valuable.', expect: s => s.turn === 0 && s.men[1][25] === 1 },
    { text: 'This time you were hit. Your checker comes back in on Emma’s side: a 6 means point 19, a 3 means point 22. She holds 19. So tap your checker on the bar, then point 22.', want: go1(25, 22), hint: 'Tap the white checker on the bar in the middle, then point 22 at the top.', set: board([[25, 1], [24, 1], [13, 5], [8, 3], [6, 5]], null, [6, 3]) },
    { text: 'One checker may use both dice, if it can land in between. 6 and 5 are just enough to bring one from 24 to safety on 13. Tap it, then tap 13.', want: go1(24, 13), hint: 'Do it in one go: tap a checker on 24, then 13.', set: board(null, null, [6, 5]) },
    { text: 'A double! The same number twice counts four times, so you have four 3s. Start by moving a checker from 8 to 5.', want: go1(8, 5), hint: 'Move one checker from point 8 to point 5.', set: board(null, null, [3, 3]) },
    { text: 'And a second one, so that the point is yours.', want: go1(8, 5), hint: 'Again from point 8 to point 5.' },
    { text: 'Two 3s left. Make another point in your home: move two checkers from 6 to 3, one after the other.', want: go1(6, 3), hint: 'Move a checker from point 6 to point 3.' },
    { text: 'One more.', want: go1(6, 3), hint: 'Again from point 6 to point 3.' },
    { text: 'The end of the race. All your checkers are home, so now you may take them off: that’s bearing off. A 6 takes one off point 6. Tap it, then the tray on the right.', want: go1(6, 0), hint: 'Tap a checker on point 6, then the dark tray at the bottom right.', set: board([[6, 2], [5, 3], [4, 3], [3, 3], [2, 2], [1, 2]], [[6, 5], [5, 4], [4, 3], [3, 3]], [6, 3]) },
    { text: 'And the 3 takes one off point 3. You may also move inside your home, but taking one off is faster.', want: go1(3, 0), hint: 'Tap a checker on point 3, then the tray.' },
    { text: 'A bit later, you rolled 6 and 4. The 4 takes one off point 4.', want: go1(4, 0), hint: 'Tap a checker on point 4, then the tray.', set: board([[4, 3], [3, 2], [2, 2]], [[6, 3], [5, 3], [4, 3], [3, 3]], [6, 4]) },
    { text: 'You have nothing on point 6 or 5. If a number is too high for all your checkers, it takes off the one furthest back. So the 6 takes another one off point 4.', want: go1(4, 0), hint: 'Tap a checker on point 4, then the tray.' },
    { text: 'Only two left, and you rolled 5 and 2. Take the first one off.', want: go1(2, 0), hint: 'Start with the checker on point 2.', set: board([[2, 1], [1, 1]], [[6, 5], [5, 4], [4, 3], [3, 3]], [5, 2]) },
    { text: 'And the last one!', want: go1(1, 0), hint: 'Tap the checker on point 1, then the tray.' },
    { text: 'You won! Emma hadn’t taken off a single checker, so it’s a gammon and counts double. With one still on the bar or in your home, it would even count three times.', expect: s => s.result.winner === 0 && s.result.times === 2 && s.score[0] === 2 },
    { text: 'Before you roll, you may offer to double: then the game counts for twice the points. You have fewer steps to go, so you’re ahead. Press Double.', want: { t: 'double' }, best: 'double', hint: 'Press “Double to 2”.', set: board([[10, 2], [8, 3], [6, 4], [5, 3], [4, 2], [1, 1]], [[13, 2], [9, 2], [8, 3], [6, 4], [5, 2], [4, 1], [3, 1]], null) },
    { auto: [[1, { t: 'take' }]], text: 'Emma could have given up 1 point, but she plays on for 2. The cube shows it. It’s on her side now, so only she may double the next time.', expect: s => s.cube.value === 2 && s.cube.owner === 1 },
    { text: 'Now Emma doubles, and you’re far behind. Say yes only if you can still win at least one game in four. Here you can’t, so give up the point.', want: { t: 'drop' }, best: 'drop', hint: 'Press “Give up 1 point”. Playing on would cost you 2 nearly every time.', set: asked([[13, 3], [10, 2], [8, 3], [6, 4], [5, 2], [4, 1]], [[9, 1], [7, 2], [6, 4], [5, 4], [4, 2], [3, 2]]) },
    { text: 'That cost 1 point instead of 2. The first to {target} points wins the match. When someone needs only one more, one game is played without doubling.', expect: s => s.result.points === 1 && s.score[1] === 1 },
  ],
};
const backgammonMore = {
  players: 2, rules: { level: 'easy', target: 7, cube: 'on' }, steps: [
    { text: 'Good players fight for points in their home, because each one blocks and traps. With 4 and 2 you can make your point 4 right away. Start with the checker on 8.', want: go1(8, 4), best: true, hint: 'From 8 to 4. The other one will come from 6.', set: board(null, null, [4, 2]) },
    { text: 'And the second one, from 6.', want: go1(6, 4), best: 'only', hint: 'From 6 to 4.' },
    { text: 'Even better is hitting and making a point at the same time. Emma has a blot on your point 5. Put two checkers on it, first the one from 8.', want: go1(8, 5), best: 'only', hint: 'From 8 to 5, hitting her checker.', set: board(null, [[24, 1], [20, 1], [13, 4], [9, 1], [8, 3], [6, 5]], [3, 1]) },
    { text: 'Now the one from 6. She’s on the bar, and you have one more point that she can’t enter on.', want: go1(6, 5), best: 'only', hint: 'From 6 to 5.' },
    { text: 'Points in a row make a wall, called a prime. Nobody can jump over six in a row! You hold 4 to 8, so point 9 completes it, and Emma’s last two checkers are locked in. First the one from 13.', want: go1(13, 9), best: true, hint: 'From 13 to 9.', set: board([[13, 1], [10, 1], [8, 3], [7, 2], [6, 2], [5, 2], [4, 2], [2, 2]], [[24, 1], [22, 1], [13, 4], [8, 3], [6, 4], [5, 2]], [4, 1]) },
    { text: 'And the one from 10.', want: go1(10, 9), best: true, hint: 'From 10 to 9.' },
    { text: 'You need a safe place on Emma’s side too: a point there is called an anchor. With one, she can never lock you in, and you can always come in from the bar. Make one on 20: first from 24.', want: go1(24, 20), best: 'only', hint: 'From 24 to 20.', set: board([[24, 1], [23, 1], [13, 4], [8, 3], [6, 4], [4, 2]], [[24, 1], [13, 3], [8, 4], [6, 4], [4, 2], [3, 1]], [4, 3]) },
    { text: 'And from 23.', want: go1(23, 20), best: 'only', hint: 'From 23 to 20.' },
    { text: 'How risky is a blot? There are 36 possible rolls. From 1 to 6 steps away, 11 to 17 of them hit, because one die can do it. From 7 steps or more it takes both dice: 6 rolls at most.' },
    { text: 'You can’t bring both checkers home from 11. Leaving one on 7 would be 6 steps from Emma’s on point 1. On 11 it’s 10 steps away, and only 3 rolls hit. So bring one all the way to 6.', want: go1(11, 6), best: true, hint: 'Use both dice for one checker: tap 11, then 6.',
      set: board([[11, 2], [8, 2], [6, 4], [5, 3], [4, 2], [3, 2]], [[24, 2], [13, 3], [8, 3], [6, 4], [4, 3]], [4, 1]) },
    { text: 'You’re ahead in the race: 95 steps to go against 112. Then avoid a fight and run past her. These two are the last that she can still hit. Bring both to safety, first with the 6.', want: go1(13, 7), best: true, hint: 'From 13 to 7. The other one follows with the 5.', set: board([[13, 2], [8, 2], [6, 4], [5, 3], [4, 2], [3, 2]], [[14, 2], [9, 2], [8, 3], [6, 4], [5, 2], [4, 2]], [6, 5]) },
    { text: 'And the other one with the 5. Now it’s only a race, and you’re ahead.', want: go1(13, 8), best: 'only', hint: 'From 13 to 8.' },
    { text: 'If you’re behind, do the opposite: stay back and wait for a chance to hit. Emma waits like that here, on your point 1. So clear your points from the back, and never leave one checker alone. First from 8.', want: go1(8, 3), best: 'only', hint: 'Use the 5: from 8 to 3.', set: board([[8, 2], [7, 2], [6, 3], [5, 3], [4, 3], [3, 2]], [[24, 2], [6, 4], [5, 3], [4, 3], [3, 3]], [5, 3]) },
    { text: 'And the other one from 8 as well.', want: go1(8, 5), best: 'only', hint: 'From 8 to 5.' },
    { text: 'Now the doubling cube. If you say no to four doubles, you lose 4 points. If you say yes and win just one of the four, you win 2 and lose 6: also 4. So one win in four is enough to say yes.' },
    { text: 'Emma doubles. She’s ahead in the race, but your anchor on 20 is safe, and you win about one game in three from here. What do you say?', want: { t: 'take' }, best: 'take', hint: 'One win in three is more than one in four, so take it.', set: asked([[20, 2], [13, 4], [8, 3], [6, 4], [5, 2]], [[16, 1], [13, 4], [8, 3], [6, 5], [4, 2]]) },
    { text: 'In a pure race, just count the steps. If you’re about a tenth ahead, double. If you’re behind by no more than an eighth, take. You have 104 steps to go and Emma 116, so what do you do?', want: { t: 'double' }, best: 'double', hint: 'You’re 12 steps ahead. That’s more than a tenth of 104.', expect: s => past(s) && pips(s.men[0]) === 104 && pips(s.men[1]) === 116,
      set: board([[12, 2], [9, 2], [8, 2], [6, 4], [5, 3], [4, 1], [3, 1]], [[12, 3], [10, 1], [9, 1], [8, 3], [6, 4], [5, 1], [4, 2]], null) },
    { text: 'Your last roll: Emma takes her last checker off next turn. 19 of the 36 rolls take off both of yours. That’s more than half, so playing for twice the points pays off. Double!', want: { t: 'double' }, hint: 'You win 19 times and lose 17 times. Make it count double.', set: board([[5, 1], [2, 1]], [[1, 1]], null) },
    { text: 'You can also be too good to double. Emma is on the bar with two checkers, and you’ll probably win a gammon, worth 2 points. If you double, she gives up and you get only 1. So just roll.', want: roll, best: 'roll', hint: 'Don’t double. Roll the dice.', rig: s => { s.next = [[6, 2]]; },
      set: board([[8, 2], [7, 2], [6, 3], [5, 3], [4, 3], [3, 2]], [[25, 2], [24, 2], [13, 4], [8, 3], [6, 4]], null) },
    { text: 'The end of a match: Emma needs 1 more point and you need 3, and the game without doubling is over. If you lose this one, the match is gone anyway. So double at your first chance, in every game.', want: { t: 'double' }, best: 'double', hint: 'There’s nothing to lose. Double.', set: board([[24, 2], [13, 4], [8, 3], [6, 4], [4, 2]], null, null, { score: [4, 6], crawford: 'after' }) },
    { text: 'Before every move, ask: can I hit? Can I make a point? What can she hit? And who’s ahead in the race? Play against the computer on Hard to practise: it learned from thousands of games against itself.' },
  ],
};

// Lines on a page of 3 x 3 boxes: h is a flat one and v an upright one, with the column and the row of the dot where it starts.
const rule = t => t[0] === 'h' ? +t[2] * 3 + +t[1] : 12 + t[2] * 4 + +t[1], line = t => draw(rule(t));
const ruled = text => s => text.split(' ').forEach((t, i) => { s.lines[rule(t)] = i % 2 + 1; });
const CHAINS = 'h00 h10 h20 h01 h11 h21 h02 h12 h03 h13 h23 v31 v32'; // the top row is open from end to end, and so is the way through the other six
const dots = {
  players: 2, rules: { size: 3, level: 'easy', first: 'host' }, steps: [
    { text: 'You take turns drawing one line between two dots that are next to each other. Your lines are blue and Emma’s are red. Draw your first one anywhere.', set: () => {}, want: line('h10'), ok: m => m.t === 'place', hint: 'Tap between two dots.' },
    { text: 'Some moves later, the box in the middle has three sides. Whoever draws the fourth side gets the box. Draw its bottom side.', set: ruled('h11 v11 v21 v12 v22 h00 v30'), want: line('h12'), hint: 'Tap the bottom side of the middle box.', best: true },
    { text: 'It’s yours, with your blue cross in it. And closing a box means you draw again! Now the box below has three sides too. Close it.', want: line('h13'), hint: 'Draw the bottom side of the box below the middle.', best: true, expect: s => s.boxes[4] === 1 && s.turn === 0 },
    { text: 'Two boxes in one turn, and you still draw again. So be careful with the third side of a box: draw it, and the next player closes that box.', glow: '.score', expect: s => s.score[0] === 2 && s.turn === 0 },
    { text: 'Here only one line is safe. Any other would put a third side on some box and give it away. The safe one belongs to the middle box. Find it.', set: ruled('h00 h10 h21 h12 h03 h13 h23 v10 v30 v01 v31 v02 v32'), want: line('v11'), hint: 'Draw the left side of the middle box.', best: true, expect: s => safeLines(3, s.lines).length === 1 },
    { text: 'In the end every line gives something away. Boxes that fall one after another are a chain. Here the top row is a chain of 3, and the rest is a chain of 6. Open the short one for Emma.', set: ruled(CHAINS), want: line('v30'), ok: m => ['v00', 'v10', 'v20', 'v30'].some(t => rule(t) === m.at), hint: 'Draw any upright line in the top row.', best: true, expect: s => !safeLines(3, s.lines).length },
    { text: 'Now turn it round: Emma had to open the top row for you. Take all 3, and you must open the chain of 6 for her. There’s something better. First close the box on the right.', set: ruled(CHAINS + ' v30'), want: line('v20'), hint: 'Draw the left side of the top right box.', best: true },
    { text: 'Now the best trick in this game: leave the last two! Don’t close a box. Draw the far end of the row instead, the left side of the top left box.', want: line('v00'), hint: 'Draw the upright line at the left end of the top row.', best: true },
    { auto: [[1, line('v10')], [1, line('v01')]], text: 'Emma closed both with one line, but then she had to draw again and open the long chain. You get all 6 and win 7 to 2, not 3 to 6. Close the first one.', want: line('v11'), hint: 'In the middle row, draw the right side of the left box.', best: true, expect: s => s.turn === 0 && s.score.join() === '1,2' },
    { text: 'Most boxes wins. Up to eight can play, each with their own symbol, on pages from 3 × 3 to 20 × 20. With two players, try to make the other one open the first long chain. That usually decides the game.' },
  ],
};

const LESSONS = { gin, bluff, seven, evil7, holdem, go, othello, tictactoe, dots, chess, 'chess+': chessMore, backgammon, 'backgammon+': backgammonMore };
export const hasMore = id => `${id}+` in LESSONS; // a second lesson, with advanced techniques
const fill = (text, rules) => text.replace(/\{(\w+)\}/g, (_, key) => rules[key]);
// rules: the settings of the table. The lesson uses them too, except where it needs its own.
export function lessonFor(id, rules, more) {
  const lesson = more ? LESSONS[id + '+'] : POWER[id] ? tricks(id) : LESSONS[id === 'bluff' && rules.style === 'seven' ? 'seven' : id], all = { ...rules, ...lesson.rules, players: lesson.players };
  return { rules: all, steps: lesson.steps.map(s => ({ ...s, text: fill(s.text, all), hint: s.hint && fill(s.hint, all), lay: s.lay?.map(([label, cards]) => [label, cs(cards)]), look: s.look && cs(s.look) })) };
}

export const isRight = (step, m) => step.ok ? step.ok(m) : same(step.want, m) && ['at', 'rank', 'promo'].every(k => step.want[k] === m[k])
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
