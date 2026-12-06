// Gym M21 «кровавая луна» (?gym=M21): a night map where the blood moon rises for the last moonLen seconds of every
// moonEvery: everybody's blow ×moonAtk, towers and squads alike. The badge warns 5 s ahead. Preset B: every 30 s.
import { TUNE } from '../data/tuning.js';
import { bloodMoon, moonLeft, atkMul } from '../core.js';
import { makeGym } from './kit.js';

const GYM = {
  id: 'M21', name: 'Гим M21 · кровавая луна', ai: 'normal', par: 999, night: true, moon: true,
  hint: '🌕 Ночь с кровавой луной: раз в минуту на 15 с все бьют в полтора раза сильнее. Табличка внизу предупредит за 5 с. Под луной штурм дешевле — копи отряд и бей, когда она взойдёт. 2 — луна чаще.',
  towers: [
    { x: 2.4, z: 13.4, o: 'p', u: 22 },                   // A
    { x: 6.6, z: 13.4, o: 'p', u: 14 },                   // B
    { x: 1.4, z: 9.6, o: 'n', u: 6 },                     // C
    { x: 4.5, z: 9.0, o: 'n', u: 14 },                    // D
    { x: 7.6, z: 9.6, o: 'n', u: 8 },                     // E
    { x: 2.2, z: 5.2, o: 'e', u: 12 },                    // F
    { x: 6.8, z: 5.2, o: 'e', u: 12 },                    // G
    { x: 4.5, z: 2.2, o: 'e', lvl: 2, u: 20 },            // H
  ],
  roads: [[0, 1], [0, 2], [0, 3], [1, 3], [1, 4], [2, 5], [3, 5], [3, 6], [4, 6], [5, 7], [6, 7], [2, 3], [3, 4]],
};
const f2 = v => String(+v.toFixed(2)).replace('.', ',');

export function start(ctx) {
  const gym = makeGym({
    id: 'M21', title: 'M21 · кровавая луна', level: GYM, ai: true,
    knobs: ['moonEvery', 'moonLen', 'moonAtk'],
    presets: {
      Digit1: { name: 'A — раз в 60 с на 15 с', v: { moonEvery: 60, moonLen: 15, moonAtk: 1.5 } },
      Digit2: { name: 'B — раз в 30 с на 15 с', v: { moonEvery: 30, moonLen: 15, moonAtk: 1.5 } },
    },
    overlay: game => {
      const s = game.state, up = bloodMoon(s);
      return [
        `${up ? 'кровавая луна' : 'обычная ночь'}: ${up ? 'зайдёт' : 'взойдёт'} через ${moonLeft(s).toFixed(1)} с`,
        `удар сейчас: ×${f2(atkMul(s, 'war'))} (под луной ×${f2(TUNE.moonAtk)})`,
      ];
    },
  }, ctx);
  gym.restart();
}
