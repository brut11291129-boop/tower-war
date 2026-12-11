// Campaign levels. Coordinates are cell centres on the 9 x 16 playfield (core.js BOARD: x 0..9 left→right, z 0..16
// top→bottom, centre 4.5 / 8). Up to 16 towers; the first chapters use the middle (z 2..14).
// Tower: o = owner (p player, e / e2 / e3 enemies, n neutral), type war|elf|forge|fort (watchtower), lvl 1..3, u = units (number of the
// tower's own type, or an object like { war: 4, dwarf: 6 }). par = seconds for the time star.
import { CAMPAIGN } from './data/campaign.js';
import { START } from './data/tuning.js';
import { BOARD } from './core.js';

export const CHAPTERS = [
  { name: 'Глава 1. Первый поход', intro: 'Основы: свайп по дороге отправляет половину войск.' },
  { name: 'Глава 2. Укрепления', intro: 'Тапни свою башню и улучши её за юнитов из гарнизона.' },
  { name: 'Глава 3. Гномья кузница', intro: 'Кузница даёт гномов: 2 HP, держат удар.' },
  { name: 'Глава 4. Эльфы', intro: 'Эльфы стреляют на ходу по врагам рядом с дорогой.' },
  { name: 'Глава 5. Сторожевые башни', intro: 'Сторожевая башня раз в 2 с бьёт стрелой отряд в круге вокруг себя.' },
  { name: 'Глава 6. Три знамени', intro: 'Несколько врагов воюют и между собой.' },
];

// Hand-made maps; ids here are their own names, the campaign renumbers them by difficulty
export const HAND = [
  {
    id: '1-1', ch: 0, name: 'Застава у брода', ai: 'intro', par: 70,
    hint: 'Проведи пальцем от своей синей башни вдоль дороги: уйдёт половина войск.',
    // the star bar stays hidden until the player's first capture, then appears with this line (holism h)
    starsHint: 'Башня твоя! Вверху три звезды: ★ за победу, ★ успей до конца отсчёта, ★ не потеряй больше одной своей башни.',
    towers: [
      { x: 4.5, z: 12, o: 'p', u: 14 },
      { x: 4.5, z: 8, o: 'n', u: 3 },
      { x: 4.5, z: 4, o: 'e', u: 4 },
    ],
    roads: [[0, 1], [1, 2]],
  },
  {
    id: '1-2', ch: 0, name: 'Развилка', ai: 'intro', par: 75,
    hint: 'Каждый следующий свайп отправляет половину того, что осталось.',
    towers: [
      { x: 4.5, z: 12.5, o: 'p', u: 16 },
      { x: 1.5, z: 9.5, o: 'n', u: 3 },
      { x: 7.5, z: 9.5, o: 'n', u: 3 },
      { x: 4.5, z: 7, o: 'n', u: 8 },
      { x: 4.5, z: 3.5, o: 'e', u: 8 },
    ],
    roads: [[0, 1], [0, 2], [1, 3], [2, 3], [3, 4]],
  },
  {
    id: '1-3', ch: 0, name: 'Каменный мост', ai: 'easy', par: 115,
    hint: 'Центральная башня держит половину карты. Займи её раньше врага.',
    towers: [
      { x: 4.5, z: 12.5, o: 'p', u: 16 },
      { x: 1.5, z: 10, o: 'n', u: 3 },
      { x: 7.5, z: 10, o: 'n', u: 3 },
      { x: 4.5, z: 8, o: 'n', u: 10 },
      { x: 1.5, z: 6, o: 'n', u: 3 },
      { x: 7.5, z: 6, o: 'n', u: 3 },
      { x: 4.5, z: 3.5, o: 'e', u: 10 },
    ],
    roads: [[0, 1], [0, 2], [1, 3], [2, 3], [1, 4], [2, 5], [3, 4], [3, 5], [4, 6], [5, 6]],
  },
  {
    id: '1-4', ch: 0, name: 'Кольцо холмов', ai: 'easy', par: 120,
    hint: 'У врага две башни. Не распыляйся: бей туда, где он слабее.',
    towers: [
      { x: 4.5, z: 12.8, o: 'p', u: 20 },
      { x: 1.3, z: 10.6, o: 'n', u: 6 },
      { x: 1.3, z: 6.4, o: 'n', u: 8 },
      { x: 4.5, z: 3.2, o: 'e', u: 9 },
      { x: 7.7, z: 6.4, o: 'e', u: 5 },
      { x: 7.7, z: 10.6, o: 'n', u: 6 },
      { x: 4.5, z: 8, o: 'n', u: 15 },
    ],
    roads: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0], [0, 6], [6, 3]],
  },
  {
    id: '2-1', ch: 1, name: 'Укрепления', ai: 'intro', par: 90,
    hint: 'Тапни свою башню, затем стрелку: улучшение стоит юнитов, зато башня растёт быстрее.',
    towers: [
      { x: 4.5, z: 12.5, o: 'p', u: 20 },
      { x: 1.5, z: 9, o: 'n', u: 3 },
      { x: 7.5, z: 9, o: 'n', u: 3 },
      { x: 4.5, z: 7.5, o: 'n', u: 12 },
      { x: 1.5, z: 4, o: 'e', u: 5 },
      { x: 7.5, z: 4, o: 'e', u: 5 },
    ],
    roads: [[0, 1], [0, 2], [1, 3], [2, 3], [1, 4], [2, 5], [3, 4], [3, 5]],
  },
  {
    id: '2-2', ch: 1, name: 'Две передовые', ai: 'easy', par: 105,
    hint: 'Враг держит три башни. Улучшай тыл и не оставляй фронт пустым.',
    towers: [
      { x: 2, z: 12.5, o: 'p', u: 18 },
      { x: 7, z: 12.5, o: 'p', u: 18 },
      { x: 1, z: 9, o: 'n', u: 6 },
      { x: 4.5, z: 9.5, o: 'n', u: 8 },
      { x: 8, z: 9, o: 'n', u: 6 },
      { x: 1, z: 5.5, o: 'e', u: 7 },
      { x: 4.5, z: 5, o: 'e', u: 10 },
      { x: 8, z: 5.5, o: 'e', u: 7 },
    ],
    roads: [[0, 1], [0, 2], [0, 3], [1, 3], [1, 4], [2, 5], [3, 6], [4, 7], [5, 6], [6, 7]],
  },
  {
    id: '2-3a', ch: 1, name: 'Глубокий тыл', ai: 'easy', par: 105,
    hint: 'Тыл далеко от врага: улучшай его спокойно. Свайп из тыла пройдёт сквозь передовую.',
    // an hourglass: a safe rear far below, one bridge in the middle; the fight is for the bridge, the rear feeds it
    towers: [
      { x: 4.5, z: 14.5, o: 'p', u: 20 },          // 0 rear
      { x: 1.5, z: 12.5, o: 'n', u: 4 },           // 1
      { x: 7.5, z: 12.5, o: 'n', u: 4 },           // 2
      { x: 4.5, z: 10.5, o: 'p', u: 12 },          // 3 front
      { x: 4.5, z: 7.5, o: 'n', u: 12 },           // 4 the bridge
      { x: 4.5, z: 4.5, o: 'e', u: 10 },           // 5 enemy front
      { x: 1.5, z: 3, o: 'n', u: 14 },             // 6
      { x: 7.5, z: 3, o: 'n', u: 14 },             // 7
      { x: 4.5, z: 1.5, o: 'e', u: 8 },            // 8 enemy rear
    ],
    roads: [[0, 1], [0, 2], [0, 3], [1, 3], [2, 3], [3, 4], [4, 5], [4, 6], [4, 7], [5, 6], [5, 7], [6, 8], [7, 8], [5, 8]],
  },
  {
    id: '2-3b', ch: 1, name: 'Обход', ai: 'easy', par: 170,
    hint: 'Справа вверху богатая башня врага 2-го уровня. Возьмёшь её — враг потеряет и башню, и уровень.',
    // the enemy holds the middle; a long thin road along the right edge leads to its rich tower
    towers: [
      { x: 3, z: 13.5, o: 'p', u: 20 },            // 0 home
      { x: 1, z: 11, o: 'n', u: 4 },               // 1
      { x: 4.5, z: 10.5, o: 'p', u: 8 },           // 2
      { x: 3.5, z: 7.5, o: 'n', u: 10 },           // 3 the middle
      { x: 3.5, z: 4.5, o: 'e', u: 8 },            // 4 enemy front
      { x: 1, z: 5.5, o: 'n', u: 12 },             // 5
      { x: 7.8, z: 2, o: 'e', u: 10, lvl: 2 },     // 6 the rich tower
      { x: 7.8, z: 12, o: 'n', u: 3 },             // 7 flank, low
      { x: 8.2, z: 7.5, o: 'n', u: 3 },            // 8 flank, high
      { x: 1.8, z: 1.8, o: 'e', u: 6 },            // 9 enemy home
    ],
    roads: [[0, 1], [0, 2], [0, 7], [1, 2], [1, 5], [2, 3], [1, 3], [3, 4], [5, 4], [5, 9], [4, 9], [4, 6], [6, 9], [7, 8], [8, 6]],
  },
  {
    id: '2-4a', ch: 1, name: 'Цитадель', ai: 'easy', par: 165,
    hint: 'Цитадель 3-го уровня растёт быстрее всех. Улучши свои башни и ударь по ней из нескольких сразу.',
    towers: [
      { x: 4.5, z: 2.3, o: 'e', u: 20, lvl: 3 },   // 0 the citadel
      { x: 1.5, z: 4.5, o: 'e', u: 6 },            // 1
      { x: 7.5, z: 4.5, o: 'e', u: 6 },            // 2
      { x: 1.5, z: 8.3, o: 'n', u: 6 },            // 3
      { x: 4.5, z: 7.3, o: 'n', u: 12 },           // 4
      { x: 7.5, z: 8.3, o: 'n', u: 6 },            // 5
      { x: 4.5, z: 10.6, o: 'n', u: 5 },           // 6
      { x: 1.5, z: 12.5, o: 'p', u: 12 },          // 7
      { x: 4.5, z: 13.8, o: 'p', u: 16 },          // 8
      { x: 7.5, z: 12.5, o: 'p', u: 12 },          // 9
    ],
    roads: [[0, 1], [0, 2], [0, 4], [1, 3], [2, 5], [3, 4], [4, 5], [4, 6], [3, 7], [5, 9], [6, 7], [6, 8], [6, 9], [7, 8], [8, 9]],
  },
  {
    id: '2-4b', ch: 1, name: 'Круговая оборона', ai: 'easy', par: 150,
    hint: 'Враг сверху и снизу. Твоя башня в центре: улучши её первой, она кормит всё кольцо.',
    // the player in the middle of a ring, one enemy with two towers at both ends of the board
    towers: [
      { x: 4.5, z: 8, o: 'p', u: 22 },             // 0 centre
      { x: 1.5, z: 6.5, o: 'n', u: 5 },            // 1
      { x: 7.5, z: 6.5, o: 'n', u: 5 },            // 2
      { x: 1.5, z: 9.5, o: 'n', u: 5 },            // 3
      { x: 7.5, z: 9.5, o: 'n', u: 5 },            // 4
      { x: 4.5, z: 4.6, o: 'n', u: 8 },            // 5 north gate
      { x: 4.5, z: 11.4, o: 'n', u: 8 },           // 6 south gate
      { x: 4.5, z: 1.6, o: 'e', u: 18 },           // 7 enemy north
      { x: 4.5, z: 14.4, o: 'e', u: 18 },          // 8 enemy south
      { x: 7.5, z: 2.8, o: 'n', u: 6 },            // 9
      { x: 1.5, z: 13.2, o: 'n', u: 6 },           // 10
    ],
    roads: [[0, 1], [0, 2], [0, 3], [0, 4], [0, 5], [0, 6], [1, 5], [2, 5], [1, 3], [2, 4], [3, 6], [4, 6],
      [5, 7], [6, 8], [7, 9], [9, 2], [8, 10], [10, 3]],
  },
  {
    id: '3-1', ch: 2, name: 'Кузница в горах', ai: 'intro', par: 85,
    hint: 'Справа кузница под охраной гномов. Захвати её: гномы держат вдвое больше ударов.',
    towers: [
      { x: 4.5, z: 12.5, o: 'p', u: 18 },
      { x: 1.5, z: 10, o: 'n', u: 5 },
      { x: 7.5, z: 9.5, o: 'n', type: 'forge', u: { dwarf: 4 } },
      { x: 3, z: 7, o: 'n', u: 10 },
      { x: 1.5, z: 3.8, o: 'e', u: 10 },
      { x: 6.5, z: 4.5, o: 'e', u: 6 },
    ],
    roads: [[0, 1], [0, 2], [1, 3], [2, 3], [3, 4], [2, 5], [3, 5], [4, 5]],
  },
  {
    id: '3-2', ch: 2, name: 'Осада', ai: 'easy', par: 150,
    hint: 'Без гномов вражескую крепость не взять.',
    towers: [
      { x: 2, z: 12.5, o: 'p', u: 14 },
      { x: 7, z: 12.5, o: 'p', u: 12 },
      { x: 7.8, z: 9, o: 'n', type: 'forge', u: { dwarf: 8, war: 4 } },
      { x: 1.2, z: 9, o: 'n', u: 6 },
      { x: 4.5, z: 8.5, o: 'n', u: 12 },
      { x: 1.5, z: 4, o: 'e', u: 20, lvl: 2 },
      { x: 7, z: 4.5, o: 'e', u: 10 },
    ],
    roads: [[0, 1], [0, 3], [0, 4], [1, 4], [1, 2], [3, 5], [4, 5], [4, 6], [2, 6], [5, 6]],
  },
  {
    id: '4-1', ch: 3, name: 'Лесная застава', ai: 'intro', par: 110,
    hint: 'Эльфы стреляют по врагам в радиусе двух клеток, пока идут по дороге.',
    towers: [
      { x: 4.5, z: 12.5, o: 'p', u: 18 },
      { x: 1.5, z: 9.5, o: 'n', type: 'elf', u: { elf: 4 } },
      { x: 7.5, z: 9.5, o: 'n', u: 6 },
      { x: 4.5, z: 7, o: 'n', u: 12 },
      { x: 1.5, z: 4, o: 'e', u: 8 },
      { x: 7.5, z: 4.5, o: 'e', u: 6 },
    ],
    roads: [[0, 1], [0, 2], [1, 3], [2, 3], [3, 4], [3, 5], [4, 5]],
  },
  {
    id: '4-2', ch: 3, name: 'Все народы', ai: 'easy', par: 155,
    hint: 'Эльфы слева, кузница справа. Собери армию из всех народов.',
    towers: [
      { x: 1.5, z: 13, o: 'p', u: 12 },
      { x: 7.5, z: 13, o: 'p', u: 12 },
      { x: 1, z: 9.8, o: 'n', type: 'elf', u: { elf: 6 } },
      { x: 4.5, z: 10.5, o: 'n', u: 8 },
      { x: 8, z: 9.8, o: 'n', type: 'forge', u: { dwarf: 6, war: 6 } },
      { x: 4.5, z: 7, o: 'n', u: 15 },
      { x: 1.2, z: 4.2, o: 'e', u: 9 },
      { x: 7.8, z: 4.2, o: 'e', u: 9 },
      { x: 4.5, z: 3.2, o: 'e', u: 14 },
    ],
    roads: [[0, 2], [0, 3], [1, 3], [1, 4], [2, 5], [4, 5], [3, 5], [2, 6], [4, 7], [5, 8], [6, 8], [7, 8]],
  },
  {
    id: '5-1', ch: 4, name: 'Дозор на холме', ai: 'intro', par: 90,
    hint: 'В центре сторожевая башня: раз в 2 секунды она бьёт стрелой отряд в своём круге. Захвати её, и она будет стрелять за тебя.',
    towers: [
      { x: 4.5, z: 12.5, o: 'p', u: 18 },
      { x: 1.5, z: 10, o: 'n', u: 4 },
      { x: 7.5, z: 10, o: 'n', u: 4 },
      { x: 4.5, z: 8, o: 'n', type: 'fort', u: 8 },
      { x: 1.5, z: 5.5, o: 'n', u: 5 },
      { x: 7.5, z: 5.5, o: 'n', u: 5 },
      { x: 4.5, z: 3.5, o: 'e', u: 8 },
    ],
    roads: [[0, 1], [0, 2], [0, 3], [1, 3], [2, 3], [1, 4], [2, 5], [3, 6], [4, 6], [5, 6]],
  },
  {
    id: '5-2', ch: 4, name: 'Две вышки', ai: 'easy', par: 105,
    hint: 'Вышки по краям простреливают дороги. Чья вышка, тот и держит фланг.',
    towers: [
      { x: 2, z: 12.5, o: 'p', u: 16 },
      { x: 7, z: 12.5, o: 'p', u: 14 },
      { x: 1.5, z: 8.5, o: 'n', type: 'fort', u: 10 },
      { x: 4.5, z: 9.8, o: 'n', u: 8 },
      { x: 7.5, z: 8.5, o: 'n', type: 'fort', u: 10 },
      { x: 4.5, z: 6.5, o: 'n', u: 12 },
      { x: 1.5, z: 4, o: 'e', u: 16, lvl: 2 },
      { x: 7.5, z: 4, o: 'e', u: 14 },
    ],
    roads: [[0, 2], [0, 3], [1, 3], [1, 4], [2, 5], [3, 5], [4, 5], [2, 6], [4, 7], [5, 6], [5, 7], [6, 7]],
  },
  {
    id: '6-1', ch: 5, name: 'Чужая распря', ai: 'intro', par: 105,
    hint: 'Красные и фиолетовые воюют и друг с другом. Пусть ослабят друг друга, а ты бери то, что осталось без защиты.',
    towers: [
      { x: 4.5, z: 12.5, o: 'p', u: 18 },
      { x: 1.5, z: 10, o: 'n', u: 4 },
      { x: 7.5, z: 10, o: 'n', u: 4 },
      { x: 4.5, z: 8, o: 'n', u: 10 },
      { x: 1.5, z: 4.5, o: 'e', u: 8 },
      { x: 7.5, z: 4.5, o: 'e2', u: 8 },
      { x: 4.5, z: 4, o: 'n', u: 6 },
    ],
    roads: [[0, 1], [0, 2], [0, 3], [1, 3], [2, 3], [1, 4], [2, 5], [3, 6], [4, 6], [5, 6]],
  },
  {
    id: '6-2', ch: 5, name: 'Три знамени', ai: 'easy', par: 135,
    hint: 'Три врага и вышка в центре. Кто держит вышку, тот держит перекрёсток.',
    towers: [
      { x: 4.5, z: 13, o: 'p', u: 18 },
      { x: 1.5, z: 11, o: 'n', u: 5 },
      { x: 7.5, z: 11, o: 'n', u: 5 },
      { x: 4.5, z: 8.5, o: 'n', type: 'fort', u: 10 },
      { x: 1, z: 6.5, o: 'e', u: 10 },
      { x: 8, z: 6.5, o: 'e2', u: 10 },
      { x: 4.5, z: 3.3, o: 'e3', u: 12 },
      { x: 2.3, z: 4, o: 'n', u: 6 },
      { x: 6.7, z: 4, o: 'n', u: 6 },
    ],
    roads: [[0, 1], [0, 2], [0, 3], [1, 3], [2, 3], [1, 4], [2, 5], [3, 4], [3, 5], [3, 6], [4, 7], [7, 6], [5, 8], [8, 6]],
  },
];

// The campaign (decision 55; 15–35 maps a chapter since decision 74), each a bit harder than the one before. tools/levelgen.mjs builds it
// into data/campaign.js from shapes plus the hand-made maps above (a chapter's first hand-made map stays its first).
export const LEVELS = (CAMPAIGN.length ? CAMPAIGN : HAND).map(prepare);

// 2026-12-11 (decision 73, the user): every map is played the same way —
// 1. it is stretched over the whole 9 x 16 board, so the field fills a phone held upright (a volcano keeps its
//    column, the towers stay 2 cells clear of it);
// 2. an equal start: each side keeps one tower (the player its biggest, every foe the one farthest from the player
//    by road), warriors, level 1, START.units; the other towers they had stand neutral;
// 3. strong neutrals: × START.neutralMul (at least START.neutralMin), and the START.bigShare biggest of them hold
//    START.big[0]..[1] — a wall to grow and upgrade for, not to rush through.
function prepare(L) {
  let seed = [...L.id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 11);
  const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  // garrison strength in HP: a dwarf stands for two (core.js UNIT)
  const sum = u => (typeof u === 'number' ? u : Object.entries(u).reduce((a, [k, n]) => a + n * (k === 'dwarf' ? 2 : 1), 0));
  const times = (u, k) => (typeof u === 'number' ? Math.round(u * k) : Object.fromEntries(Object.entries(u).map(([t, n]) => [t, Math.round(n * k)])));
  const towers = L.towers.map(t => ({ ...t, base: sum(t.u ?? 0) }));

  // 1. stretch
  const B = START.box, vo = L.volcano && { ...L.volcano, x: Math.min(B.x[1] - 0.15, Math.max(B.x[0] + 0.15, L.volcano.x)) }; // on the narrower island
  let [x0, x1] = B.x;
  if (vo) { if (vo.x < BOARD.w / 2) x0 = Math.max(x0, vo.x + 2.1); else x1 = Math.min(x1, vo.x - 2.1); }
  const span = (k, a, b) => {
    const lo = Math.min(...towers.map(t => t[k])), hi = Math.max(...towers.map(t => t[k]));
    for (const t of towers) t[k] = +(hi - lo < 0.5 ? (a + b) / 2 : a + (t[k] - lo) * (b - a) / (hi - lo)).toFixed(2);
  };
  span('x', x0, x1); span('z', B.z[0], B.z[1]);

  // 2. equal start
  const len = ([a, b]) => Math.hypot(towers[a].x - towers[b].x, towers[a].z - towers[b].z);
  const dist = from => {
    const d = towers.map(() => Infinity), done = new Set(); d[from] = 0;
    for (;;) {
      let c = -1; for (let i = 0; i < d.length; i++) if (!done.has(i) && d[i] < Infinity && (c < 0 || d[i] < d[c])) c = i;
      if (c < 0) return d;
      done.add(c);
      for (const r of L.roads) if (r[0] === c || r[1] === c) { const o = r[0] === c ? r[1] : r[0]; d[o] = Math.min(d[o], d[c] + len(r)); }
    }
  };
  const ids = o => towers.map((t, i) => i).filter(i => towers[i].o === o);
  const me = ids('p').sort((a, b) => towers[b].base - towers[a].base)[0], dp = dist(me);
  const keep = new Set([me]);
  for (const o of new Set(towers.map(t => t.o))) {
    if (o === 'p' || o === 'n') continue;
    const war = t => !t.type || t.type === 'war';
    keep.add(ids(o).sort((a, b) => (war(towers[b]) - war(towers[a])) || (dp[b] - dp[a]))[0]);
  }
  for (const [i, t] of towers.entries()) {
    if (keep.has(i)) { t.u = START.units; t.lvl = 1; delete t.type; } else if (t.o !== 'n') t.o = 'n';
  }

  // 3. neutrals
  const ns = towers.filter(t => t.o === 'n');
  const big = new Set([...ns].sort((a, b) => b.base - a.base || rnd() - 0.5).slice(0, Math.max(1, Math.round(ns.length * START.bigShare))));
  for (const t of ns) {
    const want = big.has(t) ? START.big[0] + Math.round(rnd() * (START.big[1] - START.big[0])) : Math.max(START.neutralMin, Math.round(t.base * START.neutralMul));
    t.u = times(t.u || 1, want / Math.max(1, t.base || 1));
    if (sum(t.u) < want) t.u = typeof t.u === 'number' ? want : { ...t.u, [Object.keys(t.u)[0]]: t.u[Object.keys(t.u)[0]] + want - sum(t.u) };
  }
  return { ...L, ...(vo ? { volcano: vo } : {}), towers: towers.map(t => { const o = { ...t }; delete o.base; return o; }) };
}
