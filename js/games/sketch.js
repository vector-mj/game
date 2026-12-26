// Draw and Guess for 2 to 12 people: one draws a secret word, the others type what they think it is. The faster, the more points.
// Nobody is ever "to move": turn stays -1, and the table moves on by itself with { t: 'next' } whenever something is due.
// The drawing isn't part of what view() returns. It's kept in `ink` and sent along in small pieces, because it grows all the time.
import { shuffle } from './tricks.js';

export const WORDS = { // other names that count as well come after a slash
  easy: `Apple, Banana, Cherry, Carrot, Pizza, Egg, Ice cream, Cake, Bread, Cheese, Fish, Cat, Dog, Mouse, Rabbit, Elephant, Giraffe, Snake, Spider, Bee, Butterfly, Snail, Turtle/Tortoise, Duck, Bird, Owl,
    Penguin, Whale, Horse, Cow, Pig, Sheep, Lion, Monkey, Frog, Crab, Sun, Moon, Star, Cloud, Rain, Rainbow, Snowman, Tree, Flower, Leaf, Mushroom, Cactus, Mountain, Island, Beach, Fire, House/Home, Door,
    Window, Chair, Table, Bed, Lamp, Clock, Key, Book, Pencil, Scissors, Cup/Mug, Bottle, Spoon, Fork, Knife, Umbrella, Glasses, Hat, Shoe, Sock, Shirt/T-shirt, Trousers/Pants, Dress, Ring, Crown, Heart, Eye,
    Ear, Nose, Hand, Foot, Tooth, Ball, Balloon, Kite, Drum, Guitar, Car, Bus, Train, Bicycle/Bike, Boat, Aeroplane/Airplane/Plane, Rocket, Bridge, Castle, Tent, Ladder, Hammer, Candle, Present/Gift,
    Envelope/Letter, Flag, Robot, Ghost, Baby, King, Pirate, Television/TV, Telephone/Phone, Computer, Camera`,
  hard: `Astronaut, Dentist, Firefighter/Fireman, Magician, Mermaid, Vampire, Scarecrow, Lighthouse, Windmill, Volcano, Waterfall, Desert, Pyramid, Igloo, Skyscraper, Tree house, Haunted house, Traffic jam,
    Traffic light, Petrol station/Gas station, Airport, Hospital, School, Library, Museum, Zoo, Circus, Playground, Supermarket, Swimming pool, Birthday party/Birthday, Wedding, Picnic, Camping, Fishing, Skiing,
    Surfing, Skateboard, Ice skating, Basketball, Tennis, Bowling, Boxing, Juggling, Dancing, Sleeping, Crying, Sneezing, Snoring, Toothache, Nightmare, Shadow, Gravity, Earthquake, Tornado, Lightning,
    Avalanche, Time machine, Treasure map, Message in a bottle, Paper plane/Paper aeroplane/Paper airplane, Sandcastle, Campfire, Fireworks, Parachute, Hot air balloon, Helicopter, Submarine, Cable car,
    Roller coaster, Ferris wheel/Big wheel, Washing machine, Vacuum cleaner/Vacuum, Toothbrush, Alarm clock, Light bulb, Magnet, Microscope, Telescope, Compass, Anchor, Wheelbarrow, Lawn mower,
    Shopping trolley/Shopping cart, Escalator, Lift/Elevator, Chimney, Fireplace, Bathtub/Bath, Hairdresser, Moustache/Mustache, Tattoo, Backpack, Suitcase, Passport, Binoculars, Headphones, Keyboard,
    Accordion, Saxophone, Trumpet, Violin, Orchestra, Octopus, Jellyfish, Seahorse, Hedgehog, Kangaroo, Chameleon, Peacock, Flamingo, Squirrel, Dinosaur, Dragon, Unicorn, Pancake, Popcorn, Spaghetti, Sushi,
    Barbecue/BBQ, Pineapple, Watermelon, Thief/Burglar/Robber, Detective`,
};
for (const k in WORDS) WORDS[k] = WORDS[k].split(',').map(w => w.trim());
const nameOf = word => word.split('/')[0];
const plain = text => text.toLowerCase().normalize('NFD').replace(/^\s*(a|an|the)\s+/, '').replace(/[^a-z0-9]/g, ''); // "The ice-cream" is icecream
function apart(a, b) { // how many letters to add, drop, change or swap
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] !== b[j - 1]));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[a.length][b.length];
}
export function judge(text, word) { // 'right', 'near' or 'wrong'
  const said = plain(text), names = word.split('/').map(plain);
  if (names.some(n => said === n || said === n + 's')) return 'right';
  return names.some(n => apart(said, n) <= (n.length > 7 ? 2 : n.length > 3 ? 1 : 0)) ? 'near' : 'wrong';
}

export const gives = (s, text) => s.phase === 'draw' && s.word.split('/').map(plain).some(n => // the chat must not give the word away
  (n.length > 4 && plain(text).includes(n)) || text.split(/[^\p{L}\p{N}\p{M}]+/u).some(w => [n, n + 's'].includes(plain(w))));

const CHOOSE = 15, LOOK = 7, GONE = 10; // seconds to pick a word, to see how it ended, and for someone who lost the connection to come back
const unused = {};
function three({ words }, rng) { // no word comes back before its list runs out
  const from = words === 'mixed' ? ['easy', 'easy', 'hard'] : [words, words, words];
  return from.map(k => { if (!unused[k]?.length) unused[k] = shuffle([...WORDS[k]], rng); return unused[k].pop(); });
}
export const pages = s => s.rules.rounds * s.players; // how many drawings there will be
function turnPage(s, rng) {
  do s.page++; while (s.page < pages(s) && !s.here[s.page % s.players]);
  if (s.page >= pages(s)) return Object.assign(s, { phase: 'over', turn: 0, result: { winners: s.score.flatMap((n, i) => n === Math.max(...s.score) ? [i] : []) } });
  const ends = Date.now() + CHOOSE * 1000;
  return Object.assign(s, { round: s.round + 1, phase: 'pick', drawer: s.page % s.players, words: three(s.rules, rng), word: null, ink: [], dots: 0, got: [], gained: Array(s.players).fill(0), said: [], open: [], hints: [], ends, full: ends });
}
export function setup(game, rng = Math.random, players = 4, rules) {
  return turnPage({ game, players, rules: { rounds: 2, seconds: 80, words: 'mixed', hints: 'on', ...rules }, score: Array(players).fill(0), here: Array(players).fill(true), page: -1, round: 0, turn: -1, count: 0, result: null }, rng);
}
export const due = s => Math.min(s.ends, s.hints[0]?.at ?? Infinity);

function begin(s, word, rng) {
  const ms = s.rules.seconds * 1000, ends = Date.now() + ms, letters = [...nameOf(word)].flatMap((c, i) => /[a-z]/i.test(c) ? [i] : []), n = s.rules.hints === 'on' ? letters.length / 3 | 0 : 0;
  return Object.assign(s, { phase: 'draw', word, ends, full: ends, hints: shuffle(letters, rng).slice(0, n).map((letter, i) => ({ letter, at: ends - ms * (.5 - .4 * i / n) })) }); // from halfway on
}
const guessers = s => s.here.flatMap((here, i) => i !== s.drawer && (here || s.got.includes(i)) ? [i] : []);
function finish(s) { // whoever drew gets the average of what the others got
  const all = guessers(s), mean = Math.round(all.reduce((sum, i) => sum + s.gained[i], 0) / Math.max(1, all.length));
  s.gained[s.drawer] = mean;
  s.score[s.drawer] += mean;
  return Object.assign(s, { phase: 'show', hints: [], ends: Date.now() + LOOK * 1000 });
}
const done = s => s.phase === 'draw' && s.got.length > 0 && guessers(s).every(i => s.got.includes(i)) ? finish(s) : s;

export function legal(s, seat, m) {
  if (m?.t === 'next') return s.turn === -1 && seat === -1;
  if (m?.t === 'pick') return s.phase === 'pick' && seat === s.drawer && [0, 1, 2].includes(m.word);
  return m?.t === 'guess' && s.phase === 'draw' && Number.isInteger(seat) && seat >= 0 && seat !== s.drawer && !s.got.includes(seat) && typeof m.text === 'string' && m.text.length <= 40 && plain(m.text) !== '';
}
export function apply(s, seat, m, rng = Math.random) {
  if (!legal(s, seat, m)) throw Error('illegal move');
  if (m.t === 'pick') return begin(s, s.words[m.word], rng);
  if (m.t === 'next') {
    const late = Date.now() >= s.ends - 50;
    if (s.phase === 'show') return turnPage(s, rng);
    if (s.phase === 'pick') return s.here[s.drawer] ? begin(s, s.words[rng() * 3 | 0], rng) : turnPage(s, rng);
    if (late) return finish(s);
    if (s.hints.length && s.hints[0].at <= Date.now() + 50) s.open.push(s.hints.shift().letter);
    return s;
  }
  const is = judge(m.text, s.word), points = is === 'right' ? 5 + Math.max(0, Math.round(5 * (s.full - Date.now()) / s.rules.seconds / 1000)) + (s.got.length ? 0 : 2) : 0;
  s.said.push({ id: ++s.count, seat, is, text: m.text.trim().replace(/\s+/g, ' '), points });
  if (is !== 'right') return s;
  s.got.push(seat);
  s.gained[seat] = points;
  s.score[seat] += points;
  return done(s);
}
export function here(s, list) { // who is connected now
  const was = s.here[s.drawer], is = list[s.drawer];
  s.here = list;
  if ((s.phase === 'pick' || s.phase === 'draw') && was !== is) s.ends = is ? s.full : Math.min(s.full, Date.now() + GONE * 1000);
  return done(s);
}

// Only names what a player may know. The right word goes to nobody who hasn't guessed it, and an almost right one only to whoever may see it.
export function view(s, seat) {
  const { players, rules, round, phase, turn, drawer, score, got, gained, page, result } = s, knows = seat === drawer || got.includes(seat) || phase === 'show' || phase === 'over';
  return {
    players, rules, round, phase, turn, drawer, score, got, gained, page, result, here: s.here, left: Math.max(0, s.ends - Date.now()),
    words: phase === 'pick' && seat === drawer ? s.words.map(nameOf) : null, word: s.word && knows ? nameOf(s.word) : null,
    hint: s.word && [...nameOf(s.word)].map((c, i) => knows || s.open.includes(i) || !/[a-z]/i.test(c) ? c : null),
    said: s.said.slice(-30).map(({ id, seat: by, is, text, points }) => ({ id, seat: by, is, points, text: is === 'wrong' || by === seat || (knows && is === 'near') ? text : null })),
  };
}

// ---------- the drawing ----------
// Pieces of it: ['s', colour, size, x, y, ...] starts a line, ['m', x, y, ...] goes on with it, ['u'] takes the last one back, ['c'] wipes the page.
export const COLORS = ['#26262c', '#8d8d96', '#7a4a21', '#f0c49a', '#d0281f', '#ee7d12', '#f4c41c', '#1b8443', '#82c341', '#1f4fb0', '#4fb3e8', '#7a35b0', '#ef7fb3'];
export const COLOR_NAMES = ['Black', 'Grey', 'Brown', 'Beige', 'Red', 'Orange', 'Yellow', 'Green', 'Light green', 'Blue', 'Light blue', 'Purple', 'Pink'];
export const RUBBER = COLORS.length, SIZES = [5, 13, 34], PAGE = [1024, 1097];
const MOST = 60000; // numbers in one drawing
export const readable = (ops, most) => Array.isArray(ops) && ops.length <= most && ops.every(op => {
  if (!Array.isArray(op) || op.length > 500) return false;
  const [kind, ...n] = op, spots = kind === 's' ? n.slice(2) : n;
  if (kind === 'u' || kind === 'c') return !n.length;
  return (kind === 'm' || (kind === 's' && Number.isInteger(n[0]) && n[0] >= 0 && n[0] <= RUBBER && [0, 1, 2].includes(n[1])))
    && spots.length > 1 && spots.length % 2 === 0 && spots.every((x, i) => Number.isInteger(x) && x >= 0 && x <= PAGE[i % 2]);
});
export function draw(s, seat, round, ops) { // host only: false when it's refused
  const size = Array.isArray(ops) && ops.length * 2 + ops.flat().length;
  if (s.phase !== 'draw' || seat !== s.drawer || round !== s.round || !readable(ops, 80) || s.dots + size > MOST) return false;
  s.dots += size;
  s.ink.push(...ops);
  return true;
}
