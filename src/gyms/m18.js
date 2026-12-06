// Gym M18 «засуха» (?gym=M18): your forge A (dwarves) and elf tower B against warriors and elves. In the heat the
// dwarves hit ×heatDwarf, the elves' volleys do ×heatElf; in the cool between heat waves all is as usual.
// S switches the drought on and off (the scene starts over); preset B: the heat never lets up.
import { TUNE } from '../data/tuning.js';
import { parched, weatherLeft, atkMul, arrowMul } from '../core.js';
import { makeGym } from './kit.js';

const GYM = {
  id: 'M18', name: 'Гим M18 · засуха', ai: 'easy', par: 999, weather: 'drought',
  hint: '☀ Зной: гномы бьют в полтора раза сильнее, стрелы эльфов вдвое слабее. Между волнами зноя — прохлада, всё как обычно. Ударь гномами из A в зной и сравни с прохладой. S — засуха вкл/выкл, 2 — зной без перерыва.',
  towers: [
    { x: 2.2, z: 13.4, o: 'p', type: 'forge', u: 14 },     // A dwarves
    { x: 6.8, z: 13.4, o: 'p', type: 'elf', u: 14 },       // B elves
    { x: 4.5, z: 11.6, o: 'p', u: 12 },                    // C warriors
    { x: 1.8, z: 8.8, o: 'n', u: 8 },                      // D
    { x: 4.5, z: 8.2, o: 'n', u: 12 },                     // E
    { x: 7.2, z: 8.8, o: 'n', u: 8 },                      // F
    { x: 2.4, z: 4.6, o: 'e', u: 14 },                     // G
    { x: 6.6, z: 4.6, o: 'e', type: 'elf', u: 12 },        // H
    { x: 4.5, z: 2.2, o: 'e', lvl: 2, u: 20 },             // I
  ],
  roads: [[0, 2], [1, 2], [0, 3], [2, 4], [1, 5], [3, 4], [4, 5], [3, 6], [4, 6], [4, 7], [5, 7], [6, 8], [7, 8]],
};
const f2 = v => String(+v.toFixed(2)).replace('.', ',');

export function start(ctx) {
  const base = { heatDwarf: 1.5, heatElf: 0.5, heatOn: 20 };
  const gym = makeGym({
    id: 'M18', title: 'M18 · засуха', level: GYM, ai: true,
    knobs: ['heatDwarf', 'heatElf', 'heatOn', 'heatOff'],
    presets: {
      Digit1: { name: 'A — зной волнами 20 / 20 с', v: { ...base, heatOff: 20 } },
      Digit2: { name: 'B — зной всё время', v: { ...base, heatOff: 0 } },
    },
    overlay: game => {
      const s = game.state, left = weatherLeft(s);
      return [
        !s.weather ? 'погода: ясно (S — включить засуху)'
          : `погода: ${parched(s) ? 'зной' : 'прохлада'}${left < Infinity ? `, смена через ${Math.ceil(left)} с` : ', всё время'}`,
        `удар сейчас: ⚔ ×${f2(atkMul(s, 'war'))} · ⛨ ×${f2(atkMul(s, 'dwarf'))} · ➶ залп ×${f2(arrowMul(s))}`,
        `в зной: гном ×${f2(TUNE.heatDwarf)} · стрелы ×${f2(TUNE.heatElf)}`,
      ];
    },
  }, ctx);
  addEventListener('keydown', e => {
    if (e.code !== 'KeyS' || e.repeat) return;
    GYM.weather = GYM.weather ? null : 'drought';
    gym.restart(); gym.toast(GYM.weather ? '☀ Засуха включена' : '🌤 Засуха выключена');
  });
  gym.restart();
}
