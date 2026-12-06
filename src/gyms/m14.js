// Gym M14 «дороги с характером» + M17 «метель» (?gym=M14): one map with every road kind and a live enemy.
// Your elf tower C has a forest path to D, your forge B a pass to F, and a bridge leads from C to the middle E.
// S switches the blizzard on and off (the scene starts over); preset B makes it come in waves.
import { TUNE } from '../data/tuning.js';
import { total, squadSpeed, snowing, weatherLeft, elfReach } from '../core.js';
import { makeGym } from './kit.js';
import { W } from '../view.js';

const GYM = {
  id: 'M14', name: 'Гим M14 · дороги и метель', ai: 'easy', par: 999, weather: 'snow',
  hint: '🌲 Лесная тропа: эльфы бегут быстрее. ⛰ Перевал: воины и эльфы вязнут, гномы идут быстрее всех. 🌉 Мост: по одному отряду, следующий ждёт у досок. ❄ Метель: гномы вдвое медленнее, эльфы стреляют на четверть ближе. S — метель вкл/выкл, 2 — метель волнами, O — время по каждой дороге.',
  towers: [
    { x: 2.0, z: 13.6, o: 'p', u: 18 },                     // A warriors
    { x: 7.0, z: 13.6, o: 'p', type: 'forge', u: 12 },      // B dwarves
    { x: 4.5, z: 12.2, o: 'p', type: 'elf', u: 14 },        // C elves
    { x: 1.6, z: 9.4, o: 'n', u: 8 },                       // D
    { x: 4.5, z: 8.6, o: 'n', u: 12 },                      // E
    { x: 7.4, z: 9.4, o: 'n', u: 8 },                       // F
    { x: 2.0, z: 5.0, o: 'e', u: 12 },                      // G
    { x: 7.0, z: 5.0, o: 'e', type: 'forge', u: 10 },       // H
    { x: 4.5, z: 2.4, o: 'e', lvl: 2, u: 20 },              // I
  ],
  roads: [[0, 2], [1, 2], [0, 3, 'forest'], [2, 3, 'forest'], [2, 4, 'bridge'], [1, 5, 'pass'], [2, 5], [3, 4], [4, 5],
    [3, 6, 'forest'], [4, 6], [4, 7], [5, 7, 'pass'], [6, 8], [7, 8]],
};
const KIND = { forest: '🌲 лес', pass: '⛰ перевал', bridge: '🌉 мост' };
const ONE = { war: { war: 1, elf: 0, dwarf: 0 }, elf: { war: 0, elf: 1, dwarf: 0 }, dwarf: { war: 0, elf: 0, dwarf: 1 } };
const f2 = v => String(+v.toFixed(2)).replace('.', ',');

export function start(ctx) {
  const base = { forestElf: 1.6, passSlow: 0.55, bridgeOne: 1, snowDwarf: 0.5, snowElf: 0.75, snowOn: 20 };
  const gym = makeGym({
    id: 'M14', title: 'M14 · дороги · M17 · метель', level: GYM, ai: true,
    knobs: ['forestElf', 'passSlow', 'bridgeOne', 'snowDwarf', 'snowElf', 'snowOn', 'snowOff'],
    presets: {
      Digit1: { name: 'A — метель всё время', v: { ...base, snowOff: 0 } },
      Digit2: { name: 'B — метель волнами 20 / 20 с', v: { ...base, snowOff: 20 } },
    },
    overlay: game => {
      const s = game.state, pace = r => ['war', 'elf', 'dwarf'].map(k => `${{ war: '⚔', elf: '➶', dwarf: '⛨' }[k]}${f2(squadSpeed(s, s.player, ONE[k], r))}`).join(' ');
      const left = weatherLeft(s);
      return [
        `лес: эльфы ×${f2(TUNE.forestElf)} · перевал: ⚔➶ ×${f2(TUNE.passSlow)} · мост: ${TUNE.bridgeOne ? 'по одному' : 'как дорога'}`,
        !s.weather ? 'погода: ясно (S — включить метель)'
          : `погода: ${snowing(s) ? `метель, гномы ×${f2(TUNE.snowDwarf)}` : 'ясно'}${left < Infinity ? `, смена через ${Math.ceil(left)} с` : ', всё время'}`,
        `стрелы эльфов: ${f2(elfReach(s, s.player))} кл`,
        `шаг, кл/с: обычная ${pace(null)}`,
        `  🌲 ${pace(2)}   ⛰ ${pace(5)}`,
        `у моста ждут: ${s.squads.filter(q => q.wait).map(q => `${total(q.units)} (${q.owner === s.player ? 'твои' : 'враг'})`).join(', ') || 'никто'}`,
        'метки на дорогах: время пути воина / эльфа / гнома, с',
      ];
    },
    // the time a lone warrior / elf / dwarf needs for each road with a character, at the road's middle
    tags: s => s.roads.filter(r => r.kind).map(r => {
      const a = s.towers[r.a], b = s.towers[r.b];
      return {
        text: () => `${KIND[r.kind]} ` + ['war', 'elf', 'dwarf'].map(k => f2(r.len / squadSpeed(s, s.player, ONE[k], r.id))).join(' / '),
        at: () => W((a.x + b.x) / 2, (a.z + b.z) / 2, 0.15),
      };
    }),
  }, ctx);
  addEventListener('keydown', e => {
    if (e.code !== 'KeyS' || e.repeat) return;
    GYM.weather = GYM.weather ? null : 'snow';
    gym.restart(); gym.toast(GYM.weather ? '❄ Метель включена' : '☀ Метель выключена');
  });
  gym.restart();
}
