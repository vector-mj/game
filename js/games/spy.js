// Spy: everyone gets the same secret word, except the spies. They all talk until the time is up, then vote at the same time,
// and the spies also guess the word. turn is -1 while people talk, then the first seat that still has to vote.
import { shuffle } from './tricks.js';

export const WORDS = {
  Places: ['Airport', 'Beach', 'Castle', 'Cinema', 'Circus', 'Desert', 'Farm', 'Gym', 'Hospital', 'Hotel', 'Island', 'Library', 'Museum', 'Prison', 'Restaurant', 'School', 'Space station', 'Stadium', 'Supermarket', 'Zoo'],
  'Food and drink': ['Apple', 'Bread', 'Burger', 'Cheese', 'Chocolate', 'Coffee', 'Egg', 'Honey', 'Ice cream', 'Lemon', 'Milk', 'Pancake', 'Pizza', 'Popcorn', 'Salt', 'Soup', 'Sushi', 'Watermelon'],
  Animals: ['Bat', 'Bear', 'Bee', 'Camel', 'Cat', 'Crocodile', 'Dolphin', 'Elephant', 'Giraffe', 'Horse', 'Kangaroo', 'Octopus', 'Owl', 'Penguin', 'Shark', 'Snail', 'Spider', 'Wolf'],
  People: ['Actor', 'Astronaut', 'Baker', 'Dentist', 'Doctor', 'Firefighter', 'Judge', 'King', 'Magician', 'Neighbour', 'Photographer', 'Pilot', 'Pirate', 'Police officer', 'Teacher', 'Tourist', 'Twins', 'Waiter'],
  Things: ['Bicycle', 'Book', 'Camera', 'Candle', 'Clock', 'Guitar', 'Key', 'Ladder', 'Mirror', 'Money', 'Passport', 'Piano', 'Pillow', 'Robot', 'Scissors', 'Shoe', 'Telephone', 'Toothbrush', 'Train', 'Umbrella'],
  'Events and weather': ['Birthday', 'Camping', 'Concert', 'Earthquake', 'Election', 'Exam', 'Football match', 'Holiday', 'Job interview', 'Rainbow', 'Snow', 'Storm', 'Traffic jam', 'Wedding'],
  Ideas: ['Childhood', 'Courage', 'Dream', 'Fear', 'Freedom', 'Friendship', 'Future', 'Gravity', 'Jealousy', 'Love', 'Luck', 'Memory', 'Music', 'Peace', 'Secret', 'Silence', 'Sleep', 'Time'],
};
const ALL = Object.values(WORDS).flat();
export const mostSpies = players => (players - 1) / 2 | 0; // always fewer than the others, so the others can outvote them
let unused = [];

export function setup(game, rng = Math.random, players = 5, rules) {
  const all = { spies: 1, minutes: 5, ...rules };
  if (!unused.length) unused = shuffle([...ALL], rng); // no word comes back before the list runs out
  return {
    game, players, rules: all, round: 1, phase: 'talk', turn: -1, ends: Date.now() + all.minutes * 60000, word: unused.pop(),
    spies: shuffle([...Array(players).keys()], rng).slice(0, all.spies), voted: Array(players).fill(false), votes: [], guesses: [], result: null,
  };
}

export function legal(s, seat, m) {
  if (m?.t === 'next') return s.phase === 'talk' && (seat === -1 || seat === 0); // time is up, or the host calls the vote
  return m?.t === 'vote' && s.phase === 'vote' && s.voted[seat] === false
    && Array.isArray(m.seats) && m.seats.length <= s.rules.spies && new Set(m.seats).size === m.seats.length
    && m.seats.every(x => Number.isInteger(x) && x >= 0 && x < s.players && x !== seat)
    && (m.word === undefined || ALL.includes(m.word));
}

export function apply(s, seat, m) {
  if (!legal(s, seat, m)) throw Error('illegal move');
  if (m.t === 'next') return Object.assign(s, { phase: 'vote', turn: 0 });
  s.voted[seat] = true;
  s.votes.push(...m.seats);
  if (m.word && s.spies.includes(seat)) s.guesses.push([seat, m.word]);
  s.turn = s.voted.indexOf(false);
  return s.turn < 0 ? count(s) : s;
}

// The spies are found when each of them has more votes than everyone who isn't one. A spy who guessed the word wins even then.
function count(s) {
  const tally = s.voted.map((_, i) => s.votes.filter(x => x === i).length), isSpy = (_, i) => s.spies.includes(i);
  const found = Math.min(...tally.filter(isSpy)) > Math.max(...tally.filter((_, i) => !isSpy(_, i)));
  const winner = found && !s.guesses.some(([, word]) => word === s.word) ? 'players' : 'spies';
  return Object.assign(s, { phase: 'over', turn: 0, result: { winner, found, tally, spies: s.spies, guesses: s.guesses } });
}

// Only names what a player may know: who the spies are, the votes and the guesses stay with the host until the end.
export function view(s, seat) {
  const { players, rules, round, phase, turn, voted, result } = s, spy = s.spies.includes(seat);
  return { players, rules, round, phase, turn, voted, result, spy, word: spy && !result ? null : s.word, left: Math.max(0, s.ends - Date.now()) };
}

export const bot = () => ({ t: 'vote', seats: [] }); // a blank vote, for someone who left
