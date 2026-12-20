// How to play each game: short steps, with practice questions in between. test.mjs checks every example and answer against the real rules.
// A step is { text, cards?, rows?, board?, note? }, and a question also has { q, why, hint } and one thing to answer with:
//   tap: cards to tap, choices: buttons, or a board with a * on it. Every answer marked * has to be found.
// cards: 'KH* 4H | XX'   * marks the winner, | leaves a gap, XX is face down. {target:7} is that setting, or its usual value.
// board: X black, O white, + a free point beside the stones, x and o territory, ! a point you can't play on
const pack = { text: 'The cards come in four suits: spades, hearts, clubs and diamonds. Each suit has the numbers 2 to 10, a Jack (J), a Queen (Q), a King (K) and an Ace (A).', cards: 'AS KH QC JD' };
const touch = 'Cards you can’t play right now are darker. On a phone, tap a card to lift it, then tap it again to play it. With a mouse, just click.';
const putDown = 'Tap the cards you want to put down, and tap again to take one back. Then press the button that says what you claim.';

// Court Piece and the no-trump games share most steps.
const trick = ({ king, trump, order, says, strongest, trick, off, offText, offNote, wins, partner, tip }) => [
  { text: 'Four players make two teams. Your partner sits across from you and has a blue dot. Your opponents have a red square. Everyone plays one card, and the strongest card wins all four. That’s called a trick. The first team to win seven tricks wins the round.' },
  pack,
  { text: says, cards: order, order: true },
  { q: 'strongest', text: 'Your turn. Which of these cards is the strongest?', ...strongest },
  { text: 'One player puts down a card, then play goes round to the right. If you have a card of the suit that was played first, you must play that suit.', cards: trick, note: 'Hearts were played first. The marked card wins.' },
  { q: 'legal', text: 'A diamond was played first. Tap every card you’re allowed to play.', cards: '9D', tap: 'AS 4D* KH QD*', why: 'You have diamonds, so you must play one of them.', hint: 'Look for the same suit as the 9.' },
  { text: 'Who starts? Cards are dealt face up until someone gets an Ace. That player is the king.' + king, cards: '9C 4D QS AD*' },
  ...(trump ? [{ q: 'trump', text: 'You’re the king and you see these five cards. Which suit is the best trump?', cards: 'KS JS 8S 4H 9D', choices: ['Hearts', 'Spades*', 'Diamonds'], why: 'You have three spades, and strong ones. Choose the suit you have most of.', hint: 'Which suit do you have most of?' }] : []),
  { text: offText, cards: off, trump: trump?.suit, note: offNote },
  { q: 'wins', text: trump ? 'Diamonds were played first, and spades are trump. Tap the card that wins.' : 'Diamonds were played first. Tap the card that wins.', trump: trump?.suit, ...wins },
  { q: 'partner', text: 'Hearts were played first. The marked card is your partner’s, and you play last. Which card do you play?', ...partner, why: 'Your partner already wins this trick for your team. Keep the stronger card for later.', hint: 'Your team is already winning. Don’t waste a strong card.' },
  { text: 'Whoever wins a trick starts the next one. Winning the round is worth 1 point. Win it 7–0 and it’s worth 2, or 3 if you beat the king’s team.' },
  { text: 'If the king’s team wins, the king stays. If not, the next player becomes king. The first team to reach the target ({target:7}) wins the match.' },
  { text: 'The score card shows both teams by name: how many of the seven tricks each team has won this round, and its points in the match.' },
  { text: tip },
  { text: touch },
];
const leads = ' The king plays the first card. Everyone gets 13 cards.';
const noTrump = { king: leads, offText: 'If you don’t have the suit, you can play any card you like, but it can’t win.', offNote: 'Hearts were played first, so the spade can’t win.' };
const habits = strong => `Good habits: start with ${strong}, because nobody can beat it. Throw away your weakest cards when you can’t win. Remember which strong cards are already gone.`;

const LESSONS = {
  courtpiece: trick({ trump: { suit: 0 }, king: ' The king looks at five cards and chooses one suit as trump, the strongest suit. Then everyone gets 13 cards and the king starts.',
    order: 'AS KS QS JS | 3S 2S', says: 'In each suit, the Ace is the strongest. Then come King, Queen, Jack, 10 and so on, down to 2.',
    strongest: { tap: '5S KS AS* 2S', why: 'The Ace beats everything else in its suit.', hint: 'It isn’t a number.' },
    trick: '9H KH* 4H JH', off: 'AH 5H 3S* 9H', offText: 'If you don’t have the suit, you can play any card. A trump beats every card of the other suits.', offNote: 'Hearts were played first. Spades are trump, so even a 3 wins.',
    wins: { tap: '9D KD 2S* 5D', why: 'The 2 of spades is a trump, so it beats even the King of diamonds.', hint: 'Is there a trump?' },
    partner: { cards: '9H AH* 5H', tap: '4H* QH' },
    tip: 'Good habits: start with an Ace, before others run out of that suit. Use a small trump to win a trick you’d lose. Don’t use a trump when your partner is already winning.' }),
  notrump: trick({ ...noTrump, order: 'KS QS JS 10S | 2S AS', says: 'High cards win. The King is the strongest, then Queen, Jack, 10 and so on, down to 2. The Ace is the weakest of all. There is no trump.',
    strongest: { tap: '5S KS* AS 2S', why: 'The King is on top here. The Ace is the weakest.', hint: 'In this game the Ace is weak.' }, trick: '9H AH KH* 4H', off: 'QH* 5H KS 9H',
    wins: { tap: '8D AS JD* AD', why: 'The Jack beats the 8, and the Ace is the weakest. The spade doesn’t count.', hint: 'Only diamonds count, and the Ace is weak.' }, partner: { cards: '9H KH* 5H', tap: '4H* QH' }, tip: habits('a King') }),
  notrumpace: trick({ ...noTrump, order: 'AS KS QS JS | 3S 2S', says: 'High cards win. The Ace is the strongest, then King, Queen, Jack, 10 and so on, down to 2. There is no trump.',
    strongest: { tap: '5S KS AS* 2S', why: 'The Ace beats everything else in its suit.', hint: 'It isn’t a number.' }, trick: '9H AH* KH 4H', off: 'QH* 5H AS 9H',
    wins: { tap: '8D AS JD AD*', why: 'The Ace of diamonds is the strongest diamond. The spade doesn’t count.', hint: 'Only diamonds count.' }, partner: { cards: '9H AH* 5H', tap: '4H* QH' }, tip: habits('an Ace') }),
  lownotrump: trick({ ...noTrump, order: '2S 3S 4S 5S | KS AS', says: 'Everything is upside down: low cards win. 2 is the strongest, then 3, 4 and so on. The King is weak, and the Ace is the weakest of all. There is no trump.',
    strongest: { tap: '5S KS AS 2S*', why: 'The 2 is on top in this game.', hint: 'Low cards win here.' }, trick: '9H 2H* KH 4H', off: '5H* QH 2S 9H',
    wins: { tap: '8D* AS JD AD', why: 'The 8 is the lowest diamond here, and the Ace is the weakest. The spade doesn’t count.', hint: 'Only diamonds count. Low wins, but the Ace is weak.' }, partner: { cards: '9H 2H* 5H', tap: '4H QH*' }, tip: habits('a 2') }),
  lownotrumpace: trick({ ...noTrump, order: 'AS 2S 3S 4S | QS KS', says: 'Low cards win. The Ace is the strongest, then 2, 3, 4 and so on. The King is the weakest of all. There is no trump.',
    strongest: { tap: '5S KS AS* 2S', why: 'The Ace is on top, then the 2.', hint: 'Low cards win here, and one card is even better than a 2.' }, trick: '9H 2H AH* 4H', off: '5H* QH AS 9H',
    wins: { tap: '8D AS JD AD*', why: 'The Ace of diamonds is the strongest diamond. The spade doesn’t count.', hint: 'Only diamonds count.' }, partner: { cards: '9H AH* 5H', tap: '4H QH*' }, tip: habits('an Ace') }),

  gin: [
    { text: 'Two players get ten cards each. Collect cards that belong together, called melds, and get rid of the cards that don’t fit.' },
    pack,
    { text: 'There are two kinds of meld: three or four cards of the same number, or three or more in a row in the same suit. An Ace comes before 2, never after King.', cards: '7S 7H 7C | 4D 5D 6D', meld: true },
    { q: 'meld', text: 'Which card makes a meld with these two?', cards: '7S 8S', tap: '9C KS 9S* 5S', why: '7, 8 and 9 of spades are three in a row in the same suit.', hint: 'It has to be next in line, and in the same suit.' },
    { text: 'On your turn, take one card: the hidden one from the deck, or the one you can see on the pile. Then throw one card away. A card you took from the pile can’t go straight back.', cards: 'XX | QC' },
    { text: 'The first turn is different. One card lies on the pile, and you can take it or pass. If you both pass, play goes on from the deck.' },
    { text: 'Cards that aren’t in a meld are leftovers, and they cost points. Numbers cost what they show, an Ace costs 1, and Jack, Queen and King cost 10 each.', cards: 'KC 2H', note: 'These two cost 12 points.', cost: 12 },
    { q: 'cost', text: 'What do the leftovers in this hand cost?', cards: '4S 4H 4D | KC 3H AC', choices: ['26', '17', '14*'], why: 'The three 4s are a meld and cost nothing. The King is 10, the 3 is 3 and the Ace is 1.', hint: 'The three 4s are a meld. Count only the others.' },
    { q: 'throw', text: 'Time to throw a card away. Which one is best?', tap: '7S 7H 7C 4D 5D KC*', why: 'The King costs the most and fits nothing. The 4 and 5 could still become a run with a 3 or a 6.', hint: 'Keep the cards that belong together. Which of the others costs the most?' },
    { text: 'When your leftovers cost no more than the limit ({knock:10}), you can end the hand by knocking. Both hands are shown, and the other player can add leftovers to your melds. Then you score the difference.' },
    { text: 'No leftovers at all is called gin. You score the other player’s leftovers plus 25. But if you knock and the other player has the same or less, they score the difference plus 25.' },
    { q: 'undercut', text: 'You knock with leftovers worth 6. The other player’s are worth only 4. Who scores?', choices: ['You', 'The other player*'], why: 'They have less than you, so they get the difference of 2, plus 25.', hint: 'Who has fewer points left?' },
    { text: 'If only two cards are left in the deck, the hand ends and nobody scores. Keep playing hands until someone reaches the target ({target:100}).' },
    { text: 'The game finds your best melds for you. When you can knock, a button appears that shows what your leftovers cost. ' + touch },
  ],

  bluff: [
    { text: 'Be the first to get rid of all your cards. You put them face down and say what they are, and you’re allowed to lie.' },
    { text: 'The game uses only 6, 7, 8, 9, 10, Jack (J), Queen (Q), King (K) and Ace (A). There are four of each. With six or more players there are two packs, so eight of each.', cards: '6S 10D JC QH KS AD' },
    { text: 'The first player puts one or more cards face down and says what they are, like “two Kings”. It may or may not be true.', cards: 'XX XX', note: '“Two Kings.”' },
    { text: 'The next player has three choices. Put down more cards and say they’re Kings too, or press Believe or Don’t believe. Both of those turn the last cards over.' },
    { text: 'You press Believe. If it was true, the whole stack leaves the game. If it was a lie, you must take the stack.', cards: 'KS KD', note: 'True. Good thing you believed.' },
    { text: 'You press Don’t believe. If it was a lie, the liar takes the stack. If it was true, you take it.', cards: 'KS 8C', note: 'A lie. The 8 isn’t a King.' },
    { q: 'stack', move: 'doubt', text: 'Emma says “two Kings”. You press Don’t believe, and these cards turn over. Who takes the stack?', cards: 'KH 9C', choices: ['Emma*', 'You'], why: 'The 9 isn’t a King. You caught Emma.', hint: 'Are both cards Kings?' },
    { q: 'stack', move: 'believe', text: 'This time you press Believe, and the same cards turn over. Who takes the stack?', cards: 'KH 9C', choices: ['Emma', 'You*'], why: 'It was a lie and you believed it, so the stack is yours.', hint: 'You said it was true. Was it?' },
    { text: 'If you were right, you start the next stack and choose what to call. If you were wrong, the next player starts.' },
    { q: 'claim', claimed: 3, text: 'Oscar says “three Kings”. This is your hand. What do you press?', cards: 'KS KH 9C 6D', choices: ['Believe', 'Don’t believe*'], why: 'There are only four Kings and you hold two, so Oscar can’t have three.', hint: 'How many Kings are there? How many do you have?' },
    { text: 'Watch out when someone plays their last cards. Only catching a lie stops them. If the cards were true, or nobody presses Don’t believe, they win the round.' },
    { q: 'last', text: 'Emma says “one Queen” and has no cards left. You’re sure it’s a lie. What do you press?', choices: ['Say one Queen', 'Believe', 'Don’t believe*'], why: 'Only that stops Emma. Anything else gives Emma the round.', hint: 'You have to catch the lie right now.' },
    { text: 'Win enough rounds ({target:3}) to win the match. Good habits: tell the truth when you can, lie with one card at a time, and count the cards you hold.' },
    { text: putDown },
  ],
  seven: [
    { text: 'Everyone gets a few cards and puts them face down, true or not. Whoever is wrong has to pick from seven cards, and one of them is the Ace. Stay in longer than everyone else.' },
    pack,
    { text: 'One suit is the main symbol of the round. A coin on the table shows it. On your turn, put one or more cards face down and say they’re all that symbol. You’re allowed to lie.', cards: 'XX XX', note: '“Two hearts.”' },
    { q: 'true', suit: 1, text: 'The main symbol is hearts. Tap every card you could put down without lying.', tap: '5H* 9C QH* KD', why: 'Both are hearts. Any other card would be a lie.', hint: 'That isn’t a heart.' },
    { text: 'The next player presses Accept or Call the bluff. After Accept, it’s their turn to put cards down. Call the bluff turns the last cards over.', cards: '5H 9C', note: 'A lie. The 9 is a club.' },
    { text: 'Someone was wrong, and that player must pick a card. If it was a lie, the liar picks. If every card was true, the player who called the bluff picks.' },
    { q: 'picker', suit: 1, move: 'doubt', text: 'The main symbol is hearts. You call Emma’s bluff and these cards turn over. Who must pick?', cards: '5H JH', choices: ['Emma', 'You*'], why: 'Both cards are hearts. Emma told the truth, so you were wrong.', hint: 'Did Emma lie?' },
    { text: 'You pick one of seven face-down cards. Six are numbers and safe. One is the Ace, the bullet, and it costs you a point.', cards: 'AS | 2H 3H 4H 5H 6H 7H', seven: true },
    { text: 'Safe cards don’t go back, so every pick is more dangerous than the last. When the Ace comes out, all seven are mixed again.' },
    { q: 'odds', gone: 3, text: 'Three safe cards are already gone. What’s the chance of the Ace now?', cards: 'XX XX XX XX', choices: ['1 in 7', '1 in 4*', '1 in 3'], why: 'Four cards are left and one of them is the Ace.', hint: 'Count the cards that are left.' },
    { text: 'After a pick, everyone gets new cards and a new main symbol. The player who picked starts.' },
    { q: 'picker', suit: 1, move: 'accept', last: true, text: 'Emma puts down the last cards in Emma’s hand. You press Accept. Who must pick?', choices: ['You*', 'Emma', 'Nobody'], why: 'Getting rid of every card without being caught is a win for Emma, so you must pick.', hint: 'Emma got rid of every card and you let it happen.' },
    { text: 'Draw too many Aces ({aces:3}) and you’re out. The last player left wins. Good habits: tell the truth when you can, and be careful when someone puts down many cards at once.' },
    { text: putDown },
  ],

  evil7: [
    { text: 'Be the first to get rid of all your cards. The others get penalty points for the cards they still hold.' },
    pack,
    { text: 'On your turn, play one card that has the same suit or the same number as the card on the pile. Play goes round to the right.', cards: '9H | 9C 4H', note: 'Both of these fit on the 9 of hearts.' },
    { q: 'fits', text: 'This card is on the pile. Tap every card you can play.', cards: '9H', tap: '9C* KS 4H* QH*', why: 'The 9 has the same number. The 4 and the Queen are hearts too.', hint: 'It needs the same suit or the same number.' },
    { text: 'Nothing fits? Draw a card. If it fits, you can play it. If not, it’s the next player’s turn.' },
    { text: 'The evil 7: the next player must draw two cards, unless they play a 7 as well. Then the player after that draws four, and so on.', cards: '7C' },
    { q: 'fits', owe: 2, text: 'The player before you played this 7. Tap every card you can play.', cards: '7C', tap: 'JS 4C 7D* 2C', why: 'Only another 7 saves you. Now the next player must draw four.', hint: 'Only one kind of card stops a 7.' },
    { text: 'An 8 gives you another go, and the next card must fit on it. If you have nothing that fits, you draw a card and your turn ends. So an 8 can’t be your last card.', cards: '8S' },
    { q: 'eight', text: 'You have two cards left, and this card is on the pile. Which one do you play first?', cards: '3S', tap: '5S 8S*', why: 'Play the 8, go again with the 5, and you’re out of cards.', hint: 'Then you’d be left with an 8, and it can’t be your last card.' },
    { text: '10 turns play the other way round. After an Ace, the next player misses a turn. With two players, an Ace means you go again.', cards: '10H AC' },
    { text: 'Play a 2, and a player you choose takes a random card from your hand. A Jack goes on almost anything, and you choose the next suit.', cards: '2S JD' },
    { q: 'fits', text: 'Can you play anything on this 9? Tap it.', cards: '9H', tap: '4C KD JS*', why: 'A Jack goes on anything except a 7 you have to answer. Then choose the suit you have most of.', hint: 'It has another suit and another number.' },
    { text: 'When someone runs out of cards, the others count what they hold. A Jack costs 20, an Ace 11, a King 4, a Queen 3, and other cards cost their number. If the last card was a Jack, it all counts double.' },
    { q: 'costly', text: 'Which of these is the worst to be left with?', tap: 'KS AH 9C JD*', why: 'A Jack costs 20 points. Jacks are useful, but don’t keep them too long.', hint: 'One of the others costs more.' },
    { text: 'Points are bad. When someone reaches the limit ({target:100}), the match ends and the player with the fewest points wins.' },
    { text: 'You draw by tapping the deck or the Draw button. ' + touch },
  ],

  holdem: [
    { text: 'Win chips by having the best five cards, or by making everyone else give up. The chips in the middle are called the pot.' },
    { ...pack, text: pack.text + ' Ace is the highest. All suits are equal.' },
    { text: 'You get two cards that only you can see. Five more are shared by everyone. Your hand is the best five of those seven.', cards: 'AS KD | KH 7C 2D 9S 4H', note: 'You have a pair of Kings.' },
    { text: 'These are the hands, best first:', rows: [['Straight flush', '9S 8S 7S 6S 5S'], ['Four of a kind', 'QS QH QC QD 3H'], ['Full house', '8S 8H 8C KD KS'], ['Flush', 'AH JH 8H 6H 2H'], ['Straight', '10S 9D 8H 7C 6S'],
      ['Three of a kind', '5S 5H 5C KD 2S'], ['Two pair', 'JS JD 4H 4C AS'], ['Pair', '10H 10C KS 7D 3S'], ['High card', 'AD JS 8C 6H 2D']], note: 'A straight is five in a row. A flush is five of one suit.' },
    { q: 'hand', text: 'The first two cards are yours and the rest are shared. What do you have?', cards: '4H 9H | 2H JH KH 9C 3S', choices: ['Pair', 'Straight', 'Flush*'], why: 'Five of the seven cards are hearts. That beats the pair of 9s.', hint: 'Something better is there. Look at the suits.' },
    { q: 'best', text: 'The top five cards are shared. Who has the better hand?', cards: '9S 9D 4H KC 2S', rows: [['You', 'AH KD'], ['Emma', '9C 5H']], choices: ['You', 'Emma*'], why: 'Emma has three 9s. You have two pair, Kings and 9s.', hint: 'Count the 9s.' },
    { q: 'best', text: 'If both have the same kind of hand, the higher cards decide. Who wins here?', cards: 'AD 9S 8H 4C 2D', rows: [['You', 'AS KD'], ['Oscar', 'AH 7C']], choices: ['You*', 'Oscar'], why: 'You both have a pair of Aces, but your King is higher than Oscar’s best extra card. If everything is equal, you share the pot.', hint: 'You both have a pair of Aces. Who has the higher card beside it?' },
    { text: 'Before each hand, two players must put in a few chips, called the small blind and the big blind. The white dealer button moves round the table, so everyone takes a turn at it.' },
    { text: 'On your turn you can Fold (give up this hand), Check (stay in for free, if nobody has bet), Call (pay as much as the others) or Raise (bet more, so the others must pay more to stay in).' },
    { q: 'free', text: 'Your cards are bad, but nobody has bet yet. What’s the smart choice?', choices: ['Fold', 'Check*'], why: 'Checking costs nothing, and the next shared card may help you.', hint: 'Why give up when staying in is free?' },
    { text: 'You bet four times: after your two cards, after the first three shared cards, after the fourth and after the fifth. Then everyone still in shows their cards, and the best hand wins the pot.' },
    { text: 'You can bet everything you have. That’s called all in. From each player you can win only as much as you put in yourself. The rest goes to a side pot for the others.' },
    { text: 'If you lose your last chips, you’re out. The last player with chips wins. The blinds can grow during the match, so don’t wait forever.' },
    { text: 'Good habits: most hands aren’t worth playing. Play pairs and two high cards, and fold the rest when someone bets. If someone bets a lot, they often have a strong hand.', cards: 'QS QD | AH KC' },
    { text: 'The table tells you what you have so far. To raise, drag the slider to choose how much, then press the Raise button.' },
  ],

  go: [
    { text: 'Two players take turns placing a stone where two lines cross. Black goes first. Stones never move. Surround more of the board than the other player.', board: ['.....', '.X.O.', '.....', '..X..', '.....'] },
    { text: 'The free points right next to a stone are its breathing spaces. This stone has four. At the edge a stone has three, and in the corner only two.', board: ['.....', '..+..', '.+O+.', '..+..', '.....'] },
    { text: 'Fill them all and the stone is captured and taken off the board. White has one space left here. If Black plays there, the stone is gone.', board: ['.....', '..X..', '.XO+.', '..X..', '.....'], captures: 1 },
    { q: 'place', color: 1, captures: 1, text: 'You’re Black. Tap the point that captures the white stone.', board: ['.....', 'X....', 'O*...', 'X....', '.....'], then: ['.....', 'X....', '.X...', 'X....', '.....'], why: 'It’s at the edge, so three stones are enough.', hint: 'Where can the white stone still breathe?' },
    { text: 'Stones that touch along a line share their breathing spaces. They live together or they’re captured together. Diagonal doesn’t count.', board: ['.....', '.++..', '+XX+.', '.++..', '.....'] },
    { q: 'place', color: 1, captures: 2, text: 'You’re Black. Capture both white stones.', board: ['.....', '.XX..', 'XOO*.', '.XX..', '.....'], then: ['.....', '.XX..', 'X..X.', '.XX..', '.....'], why: 'That was their last shared breathing space.', hint: 'Find the last free point beside the two stones.' },
    { q: 'place', color: 1, captures: 0, room: 3, text: 'You’re Black, and your stone has one breathing space left. Save it.', board: ['.....', '..O..', '.OX*.', '..O..', '.....'], then: ['.....', '..O..', '.OXX.', '..O..', '.....'], why: 'Now the two stones share three breathing spaces.', hint: 'Give your stone more room to breathe.' },
    { text: 'You can’t play where your stone would have no breathing space, unless that captures something.', board: ['.....', '..X..', '.X!X.', '..X..', '.....'], note: 'White can’t play on the cross.' },
    { text: 'You can’t bring back an earlier position of the board. Black has just captured a white stone on the cross. White could capture back for ever, so White must play somewhere else first.', board: ['.XO..', 'X!XO.', '.XO..', '.....', '.....'], ko: 7 },
    { text: 'The most important idea: two eyes. An eye is a free point inside your group. This black group has two. White can’t fill both at once, so it can never be captured.', board: ['!X!XO', 'XXXXO', 'OOOOO', '.....', '.....'], note: 'White can’t play on either cross.' },
    { q: 'place', color: 2, captures: 3, text: 'This black group is surrounded and has only one eye. You’re White. Tap the point that captures it.', board: ['*XO..', 'XXO..', 'OO...', '.....', '.....'], then: ['O.O..', '..O..', 'OO...', '.....', '.....'], why: 'That was its last breathing space. One eye isn’t enough.', hint: 'Find the group’s last breathing space.' },
    { text: 'Empty points that only you surround are your territory. At the end you count your stones and your territory.', board: ['xxxXOoo', 'xxxXOoo', 'xxxXOoo', 'xxxXOoo', 'xxxXOoo', 'xxxXOoo', 'xxxXOoo'], note: 'Black has 28 points, White has 21.', area: [28, 21] },
    { q: 'more', text: 'The game is over. Who has more of the board?', board: ['.XO..', '.XO..', '.XO..', '.XO..', '.XO..'], choices: ['Black', 'White*'], why: 'White has 5 stones and 10 points of territory. Black has 5 and 5.', hint: 'Count the stones and the empty points beside them.' },
    { text: 'Nothing useful left to do? Pass. When both players pass, tap any stones that can’t escape being captured. They come off the board. If you both agree, the game is over. White gets bonus points, called komi, for going second.' },
    { text: 'Good habits: start near the corners, then the sides, then the middle, because corners are the easiest to surround. Keep your stones connected, and look for stones with one breathing space left.' },
    { text: 'On a phone, tap a point, then press Place stone. With a mouse, just click. If you’re new, start with the small 9 × 9 board and the Easy computer.' },
  ],
};
// rules: the table's settings, or nothing when they aren't known yet
export const lessonFor = (id, rules) => LESSONS[id === 'bluff' && rules?.style === 'seven' ? 'seven' : id]
  .map(step => ({ ...step, text: step.text.replace(/\{(\w+):(\w+)\}/g, (_, key, usual) => rules?.[key] === undefined ? `usually ${usual}` : `here ${rules[key]}`) }));

const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
// 'KH* | XX' becomes [{ card: 25, label: 'K', suit: 1, win: true }, { gap: true }, { card: null }]
export const parse = text => text.split(' ').map(t => {
  if (t === '|') return { gap: true };
  if (t === 'XX') return { card: null };
  const [, label, letter, win] = /^(\w+)([SHCD])(\*?)$/.exec(t), suit = 'SHCD'.indexOf(letter);
  return { card: suit * 13 + RANKS.indexOf(label), label, suit, win: !!win };
});
