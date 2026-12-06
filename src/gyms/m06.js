// Gym M06 «медленный танк» (?gym=M06): dwarves (2 HP, in front) walk at TUNE.dwarfSpeed of the speed and a
// squad with any dwarf in it walks at their pace. Fortress F (neutral, 24, does not grow) is a dwarves' job;
// the red waves from D strike C every 16 s and only the fast warriors from A come in time; dwarves sent into A
// as guests leave first and slow A's next squad. Preset B: dwarves walk like everyone (as before M06).
import { TUNE } from '../data/tuning.js';
import { total, sendTo, squadSpeed, otherEnd } from '../core.js';
import { W } from '../view.js';
import { makeGym, NAMES } from './kit.js';

const GYM = {
  id: 'M06', name: 'Гим M06 · медленный танк', ai: 'easy', par: 999,
  hint: 'Гномы держат два удара, но шагают медленнее. Крепость F (24) — гномами из B. Волна из D бьёт по C: воины из A успеют, гномы из B опоздают. Клавиша 2 — гномы «как было».',
  towers: [
    { x: 2.2, z: 12.8, o: 'p', u: 24 },                          // A: warriors, close to C
    { x: 7.8, z: 13.2, o: 'p', type: 'forge', u: { dwarf: 26 } }, // B: the forge, far from C
    { x: 4.0, z: 10, o: 'p', u: 6 },                            // C: the hub the waves strike
    { x: 1.6, z: 6.6, o: 'e', lvl: 2, u: 18 },                   // D: red, sends the waves
    { x: 4.5, z: 3.6, o: 'e', lvl: 2, u: 20 },                   // E: red main tower
    { x: 7.4, z: 7, o: 'n', lvl: 2, u: 24 },                   // F: neutral fortress, does not grow
  ],
  roads: [[0, 2], [1, 2], [0, 3], [2, 3], [2, 5], [1, 5], [3, 4], [5, 4]],
};
const WAVE = { first: 10, every: 16, from: 3, to: 2, extra: 8 }; // the wave is C's garrison + extra: C falls without help
const ICONS = u => [['war', '⚔'], ['dwarf', '⛨'], ['elf', '➶']].filter(([k]) => u[k]).map(([k, i]) => u[k] + i).join(' ');

export function start(ctx) {
  const log = [], walking = new Map(); // squad id → { t0, left }
  let wave = WAVE.first, waveId = 0, gym = null, last = '—';
  const add = line => { log.push(line); if (log.length > 30) log.shift(); };
  const way = (s, sq) => [sq.road, ...(sq.path || [])].reduce((a, r) => a + s.roads[r].len, 0) - sq.s;
  const end = (s, sq) => { let id = sq.to; for (const r of sq.path || []) id = otherEnd(s.roads[r], id); return id; };

  gym = makeGym({
    id: 'M06', title: 'M06 · медленный танк', level: GYM,
    knobs: ['dwarfSpeed', 'speed'],
    presets: {
      Digit1: { name: 'A — медленный танк', v: { dwarfSpeed: 0.7 } },
      Digit2: { name: 'B — как было', v: { dwarfSpeed: 1 } },
    },
    frame(game) {
      const s = game.state;
      if (s.time < 0.1) { log.length = 0; walking.clear(); wave = WAVE.first; waveId = 0; last = '—'; } // the scene restarted
      if (s.time >= wave) { // the red wave: D strikes C while C is the player's
        wave = s.time + WAVE.every;
        const C = s.towers[WAVE.to];
        if (s.towers[WAVE.from].owner === 'e' && C.owner === s.player) {
          const sq = sendTo(s, WAVE.from, WAVE.to, 'e');
          if (sq) {
            sq.units = { war: total(C.units) + WAVE.extra, elf: 0, dwarf: 0 };
            waveId = sq.id;
            gym.toast(`Волна ${total(sq.units)} на C! У ворот через ${(way(s, sq) / squadSpeed(s, 'e', sq.units)).toFixed(1)} с`);
            add(`волна D → C: ${total(sq.units)}⚔`);
          }
        }
      }
      for (const ev of s.events) {
        if (ev.type === 'send') {
          const sq = s.squads.find(q => q.id === ev.squad);
          if (!sq || sq.owner !== s.player) continue;
          const len = way(s, sq), v = squadSpeed(s, sq.owner, sq.units);
          last = `${NAMES[sq.from]} → ${NAMES[end(s, sq)]}: ${ICONS(sq.units)} · ${len.toFixed(1)} кл · ${(len / v).toFixed(1)} с` + (sq.units.dwarf ? ' (шагом гномов)' : '');
          add(last);
          walking.set(sq.id, { t0: s.time, left: len, name: NAMES[end(s, sq)] });
        } else if (ev.type === 'capture') {
          add(`${NAMES[ev.tower]} взята: ${ev.from} → ${ev.to}` + (ev.tower === WAVE.to && ev.to === 'e' ? ' — C пала' : ''));
        }
      }
      // arrivals: a squad reached its target (or fell on the way)
      for (const [id, w] of walking) {
        const q = s.squads.find(x => x.id === id);
        if (q && q.storm === undefined && (q.path?.length || q.s < s.roads[q.road].len - 1e-6)) { w.left = way(s, q); continue; }
        add(`  у ${w.name} через ${(s.time - w.t0).toFixed(1)} с` + (!q && w.left > 0.3 ? ' — погиб в пути' : ''));
        walking.delete(id);
      }
      if (waveId && !s.squads.some(q => q.id === waveId)) { // the wave is over
        if (s.towers[WAVE.to].owner === s.player) { add('C удержана'); gym.toast('C удержана!'); }
        waveId = 0;
      }
    },
    overlay: game => {
      const s = game.state, wv = s.squads.find(q => q.id === waveId);
      return [
        `шаг: воины ${TUNE.speed.toFixed(1)} кл/с, гномы ${(TUNE.speed * TUNE.dwarfSpeed).toFixed(1)} кл/с (×${TUNE.dwarfSpeed})`,
        `последний: ${last}`,
        wv ? `волна у ворот C через ${Math.max(0, way(s, wv) / squadSpeed(s, 'e', wv.units)).toFixed(1)} с` : `волна из D на C через ${Math.max(0, wave - s.time).toFixed(0)} с`,
        'журнал:', ...log.slice(-8).reverse().map(l => '  ' + l),
      ];
    },
    // each road: how long warriors / dwarves walk it
    tags: s => s.roads.map(r => {
      const a = s.towers[r.a], b = s.towers[r.b];
      return {
        at: () => W((a.x + b.x) / 2, (a.z + b.z) / 2, 0.1),
        text: () => `⚔${(r.len / TUNE.speed).toFixed(1)} ⛨${(r.len / (TUNE.speed * TUNE.dwarfSpeed)).toFixed(1)}`,
      };
    }),
    dump: () => ({ log }),
  }, ctx);
  gym.restart();
}
