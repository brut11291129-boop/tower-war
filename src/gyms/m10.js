// Gym M10 «звёзды на виду» (?gym=M10): a small real fight against the 'easy' AI with the stars on screen. The time
// star counts down to par and burns out; the tower star cracks at the first own tower lost and burns out past
// TUNE.starLosses. The fight ends on the real result screen: stars one by one, each goal with its reason.
// Preset B: as before M10 — only a clock during the fight, no tower may be lost.
import { TUNE } from '../data/tuning.js';
import { parOf, starGoals, lossesOf } from '../core.js';
import { makeGym, NAMES } from './kit.js';

const GYM = {
  id: 'M10', name: 'Гим M10 · звёзды', ai: 'easy', par: 110,
  hint: 'Звёзды вверху: ★ за победу, ★ с песочными часами — успей до конца отсчёта, ★ с башней — потерять можно не больше одной своей башни. Возьми все красные башни и посмотри итог. Клавиша 2 — как было.',
  towers: [
    { x: 4.5, z: 12.6, o: 'p', u: 34 },        // A: home
    { x: 1.8, z: 9.8, o: 'p', u: 14 },         // B: the exposed flank, E strikes it
    { x: 7.2, z: 9.8, o: 'n', u: 8 },          // C
    { x: 4.5, z: 8, o: 'n', u: 12 },         // D: the centre
    { x: 1.8, z: 5.6, o: 'e', u: 10 },         // E
    { x: 7.2, z: 5.6, o: 'e', u: 8 },          // F
    { x: 4.5, z: 3.4, o: 'e', u: 10 },         // G: the red rear
  ],
  roads: [[0, 1], [0, 2], [0, 3], [1, 3], [2, 3], [1, 4], [3, 4], [3, 5], [2, 5], [4, 6], [5, 6]],
};
const fmt = sec => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;

export function start(ctx) {
  const log = [];
  const add = line => { log.push(line); if (log.length > 20) log.shift(); };
  let fastGone = false, lostSeen = 0;

  makeGym({
    id: 'M10', title: 'M10 · звёзды на виду', level: GYM, ai: true, ends: true,
    knobs: ['parScale', 'starLosses'],
    presets: {
      Digit1: { name: 'A — звёзды на виду', v: { starHud: 1, starLosses: 1 } },
      Digit2: { name: 'B — как было (без звёзд в бою, без потерь)', v: { starHud: 0, starLosses: 0 } },
    },
    frame(game) {
      const s = game.state;
      if (s.time < 0.1) { log.length = 0; fastGone = false; lostSeen = 0; } // restarted
      for (const ev of s.events) {
        if (ev.type === 'capture' && (ev.from === s.player || ev.to === s.player)) {
          add(`${fmt(s.time)}  ${NAMES[ev.tower]} ${ev.to === s.player ? 'взята' : 'потеряна'}`);
        }
      }
      if (!fastGone && s.time > parOf(GYM)) { fastGone = true; add(`${fmt(s.time)}  ★ за время сгорела`); }
      if (s.lost !== lostSeen) {
        lostSeen = s.lost;
        add(`${fmt(s.time)}  ★ за оборону: ${s.lost > lossesOf(GYM) ? 'сгорела' : 'треснула'} (${s.lost}/${lossesOf(GYM)})`);
      }
    },
    overlay: game => {
      const s = game.state, g = starGoals({ ...s, result: 'win' }, GYM), par = parOf(GYM);
      return [
        `par ${GYM.par} с × ${TUNE.parScale} = ${par} с, осталось ${Math.max(0, par - s.time).toFixed(0)} с`,
        `потеряно башен ${s.lost}, можно ${lossesOf(GYM)}`,
        `если победить сейчас: ${'★'.repeat(1 + g.fast + g.safe)}${'☆'.repeat(2 - g.fast - g.safe)}`,
        `звёзды в бою: ${TUNE.starHud ? 'да' : 'нет (пресет B)'}`,
        'журнал:', ...log.slice(-8).reverse().map(l => '  ' + l),
      ];
    },
    dump: () => ({ log }),
  }, ctx).restart();
}
