// Scene «поле 9 × 16» (?gym=field): the tall board with 16 towers, a real fight against the 'easy' AI with the
// stars on. Point-symmetric: the player at the bottom, red at the top; a forge, an elf tower and a watchtower on
// each half, a contested pair in the middle. Checks: does a big map read on a phone, do marches feel too long, fps.
import { TUNE } from '../data/tuning.js';
import { total, fortRange } from '../core.js';
import { makeGym, NAMES } from './kit.js';

const T = [
  { x: 1.3, z: 1.2, o: 'n', u: 8 },                    // A
  { x: 4.5, z: 1.2, o: 'e', lvl: 2, u: 22 },           // B: red main tower
  { x: 7.7, z: 1.2, o: 'n', u: 8 },                    // C
  { x: 2.9, z: 3.9, o: 'n', type: 'elf', u: 8 },       // D: red-side elves
  { x: 6.1, z: 3.9, o: 'n', u: 6 },                    // E
  { x: 1.3, z: 6.6, o: 'n', type: 'fort', u: 10 },     // F: watchtower on the left
  { x: 4.5, z: 6.6, o: 'n', u: 14 },                   // G: the contested centre, red side
  { x: 7.7, z: 6.6, o: 'n', type: 'forge', u: 8 },     // H: red-side forge
  { x: 1.3, z: 9.4, o: 'n', type: 'forge', u: 8 },     // I: blue-side forge
  { x: 4.5, z: 9.4, o: 'n', u: 14 },                   // J: the contested centre, blue side
  { x: 7.7, z: 9.4, o: 'n', type: 'fort', u: 10 },     // K: watchtower on the right
  { x: 2.9, z: 12.1, o: 'n', u: 6 },                   // L
  { x: 6.1, z: 12.1, o: 'n', type: 'elf', u: 8 },      // M: blue-side elves
  { x: 1.3, z: 14.8, o: 'n', u: 8 },                   // N
  { x: 4.5, z: 14.8, o: 'p', lvl: 2, u: 26 },          // O: the player's main tower
  { x: 7.7, z: 14.8, o: 'n', u: 8 },                   // P
];
// roads: neighbours closer than 3.4 cells (rows 2.7–2.8 apart, diagonals ~3.2, same row 3.2)
const ROADS = [];
T.forEach((a, i) => T.forEach((b, j) => { if (j > i && Math.hypot(a.x - b.x, a.z - b.z) < 3.4) ROADS.push([i, j]); }));

// par: the 'normal' bot's median against 'easy' here, 30 runs (wins 30/30, 214 / 231 / 245 s; it loses 4+ towers)
export const FIELD = { id: 'field', name: 'Поле 9×16', ai: 'easy', par: 230, towers: T, roads: ROADS };

export function start(ctx) {
  makeGym({
    id: 'field', title: 'Поле 9×16 · 16 башен', level: FIELD, ai: true, ends: true,
    knobs: ['fortRange', 'fortStep', 'speed', 'parScale'],
    presets: { // the watchtower's range by level: capture F or K, raise it and watch the ring widen
      Digit1: { name: 'A — вышка 2 / 2,5 / 3 клетки', v: { fortRange: 2, fortStep: 0.5 } },
      Digit2: { name: 'B — вышка 2 / 3 / 4 клетки', v: { fortRange: 2, fortStep: 1 } },
    },
    overlay: game => {
      const s = game.state, by = o => s.towers.filter(t => t.owner === o).length;
      const len = ROADS.reduce((a, [i, j]) => a + Math.hypot(T[i].x - T[j].x, T[i].z - T[j].z), 0) / ROADS.length;
      return [
        `башен ${s.towers.length}: синих ${by('p')}, красных ${by('e')}, ничьих ${by('n')}`,
        `дорог ${ROADS.length}, средняя ${len.toFixed(1)} кл = ${(len / TUNE.speed).toFixed(1)} с пути`,
        `отрядов в поле ${s.squads.length}, войск: синих ${s.towers.filter(t => t.owner === 'p').reduce((a, t) => a + total(t.units), 0)}, красных ${s.towers.filter(t => t.owner === 'e').reduce((a, t) => a + total(t.units), 0)}`,
        `вышки: ${s.towers.filter(t => t.type === 'fort').map(t => `${NAMES[t.id]} ур.${t.lvl} радиус ${fortRange(s, t)}`).join(', ')}`,
        `потеряно башен ${s.lost}`,
      ];
    },
    tags: () => [],
    dump: () => ({ towers: T.map((t, i) => NAMES[i] + ' ' + t.o + ' ' + (t.type || 'war')) }),
  }, ctx).restart();
}
