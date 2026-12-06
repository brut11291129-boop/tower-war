// Gym M04 «улучшение: стройка с риском» (?gym=M04): a tap and ▲ pay the units at once, then the tower
// stands in scaffolding for build2 / build3 seconds without growing; captured before that, the payment is lost.
// The red main tower F strikes the front tower C every 15 s, so the player learns when building is safe.
import { TUNE } from '../data/tuning.js';
import { total, sendTo } from '../core.js';
import { W } from '../view.js';
import { makeGym, NAMES } from './kit.js';

const GYM = {
  id: 'M04', name: 'Гим M04 · стройка', ai: 'easy', par: 999,
  hint: 'Тапни A и нажми ▲ — башня 2 с в лесах и не растёт. C на передовой: красные бьют по ней каждые 15 с — строй её сразу после волны, а не перед ней.',
  towers: [
    { x: 2.0, z: 12.6, o: 'p', u: 24 },                        // A: safe rear, level 1 → 2 (10 units, build2 s)
    { x: 7.0, z: 12.6, o: 'p', lvl: 2, u: 36 },                // B: safe rear, level 2 → 3 (20 units, build3 s)
    { x: 4.5, z: 9.4, o: 'p', u: 22 },                         // C: the front; red waves strike it
    { x: 1.3, z: 8.6, o: 'n', u: 12 },                         // D, E: neutrals to spend the rest on
    { x: 7.7, z: 8.6, o: 'n', u: 12 },
    { x: 4.5, z: 4.4, o: 'e', lvl: 2, u: 30 },                 // F: red main tower, sends the waves
    { x: 1.6, z: 5.4, o: 'e', u: 10 },                         // G
    { x: 7.4, z: 5.4, o: 'e', u: 10 },                         // H
  ],
  roads: [[0, 2], [1, 2], [0, 3], [1, 4], [2, 3], [2, 4], [2, 5], [3, 6], [4, 7], [5, 6], [5, 7]],
};
const WAVE = { first: 12, every: 15, from: 5, to: 2 };

export function start(ctx) {
  const log = [], started = new Map();
  let wave = WAVE.first, gym = null;
  const add = line => { log.push(line); if (log.length > 30) log.shift(); };
  gym = makeGym({
    id: 'M04', title: 'M04 · стройка', level: GYM,
    knobs: ['build2', 'build3'],
    presets: {
      Digit1: { name: 'A — стройка 2/3 с', v: { build2: 2, build3: 3 } },
      Digit2: { name: 'B — сразу', v: { build2: 0, build3: 0 } },
    },
    frame(game) {
      const s = game.state;
      if (s.time < 0.1) { started.clear(); log.length = 0; wave = WAVE.first; } // the scene restarted
      // the red wave: F strikes C while C is the player's
      if (s.time >= wave) {
        wave = s.time + WAVE.every;
        const F = s.towers[WAVE.from], C = s.towers[WAVE.to];
        if (F.owner === 'e' && C.owner === s.player && sendTo(s, WAVE.from, WAVE.to, 'e')) gym.toast('Красные идут на C!');
      }
      for (const ev of s.events) {
        const t = s.towers[ev.tower], name = NAMES[ev.tower];
        if (ev.type === 'build') started.set(ev.tower, s.time);
        else if (ev.type === 'upgrade') {
          const t0 = started.get(ev.tower);
          add(`${name}: ур. ${t.lvl} готов` + (t0 !== undefined ? ` за ${(s.time - t0).toFixed(1)} с` : ' сразу'));
          started.delete(ev.tower);
        } else if (ev.type === 'buildLost') {
          add(`${name}: стройка сорвана — взята, −${ev.cost}`);
          started.delete(ev.tower);
        }
      }
    },
    overlay: game => {
      const s = game.state, now = s.towers.filter(t => t.build)
        .map(t => `  ${NAMES[t.id]}: до ур. ${t.lvl + 1} ещё ${t.build.left.toFixed(1)} с, в башне ${total(t.units)}`);
      return [
        TUNE.build2 > 0 || TUNE.build3 > 0 ? `стройка ${TUNE.build2} / ${TUNE.build3} с` : 'улучшение сразу',
        `волна красных на C через ${Math.max(0, wave - s.time).toFixed(0)} с`,
        'строится:', ...(now.length ? now : ['  —']),
        'журнал:', ...log.slice(-5).reverse().map(l => '  ' + l),
      ];
    },
    tags: s => s.towers.map(t => ({
      at: () => W(t.x, t.z + 0.8, 0.1),
      text: () => {
        if (t.build) return `⚒ ${t.build.left.toFixed(1)} с`;
        if (t.id === WAVE.to && t.owner === s.player) return `волна через ${Math.max(0, wave - s.time).toFixed(0)} с`;
        return '';
      },
    })),
    dump: () => ({ log }),
  }, ctx);
  gym.restart();
}
