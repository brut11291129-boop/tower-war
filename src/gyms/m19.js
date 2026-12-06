// Gym M19 «вулкан» (?gym=M19): a volcano at the island's left edge. Every volcanoEvery seconds it marks 1–2 towers
// anywhere on the map for volcanoWarn seconds, then the stones drop their garrisons to volcanoLeft. Your A and B can
// be hit as well as the enemy's H. The reach knob above 0 brings back a circle round the crater, to compare.
// Preset B: an eruption every 15 s, to see it often.
import { TUNE } from '../data/tuning.js';
import { total, inReach } from '../core.js';
import { makeGym, NAMES } from './kit.js';
import { W } from '../view.js';

const GYM = {
  id: 'M19', name: 'Гим M19 · вулкан', ai: 'easy', par: 999, volcano: { x: 1.1, z: 8.4 },
  hint: '🌋 Вулкан у края поля. Раз в 30 с красная метка встаёт на 1–2 любые башни на карте — твои или врага. Через 3 с камень оставляет в ней одного бойца. Уровень и хозяин остаются, отряды на дорогах целы. Увидел метку на своей — уводи войска, на чужой — бей по ней после камня. 2 — извержения чаще.',
  towers: [
    { x: 2.4, z: 13.4, o: 'p', u: 16 },                    // A
    { x: 6.6, z: 13.4, o: 'p', type: 'forge', u: 12 },     // B
    { x: 3.6, z: 10.4, o: 'n', u: 8 },                     // C
    { x: 6.4, z: 9.2, o: 'n', u: 12 },                     // D
    { x: 3.6, z: 6.2, o: 'n', u: 10 },                     // E
    { x: 6.8, z: 4.4, o: 'e', u: 14 },                     // F
    { x: 2.8, z: 4.6, o: 'e', u: 12 },                     // G
    { x: 4.6, z: 2.0, o: 'e', lvl: 2, u: 20 },             // H
  ],
  roads: [[0, 1], [0, 2], [1, 3], [2, 3], [2, 4], [3, 4], [3, 5], [4, 6], [4, 5], [5, 7], [6, 7]],
};

export function start(ctx) {
  const base = { volcanoWarn: 3, volcanoReach: 0, volcanoLeft: 1 };
  const gym = makeGym({
    id: 'M19', title: 'M19 · вулкан', level: GYM, ai: true,
    knobs: ['volcanoEvery', 'volcanoWarn', 'volcanoReach', 'volcanoStones', 'volcanoLeft'],
    presets: {
      Digit1: { name: 'A — раз в 30 с, до 2 камней', v: { ...base, volcanoEvery: 30, volcanoStones: 2 } },
      Digit2: { name: 'B — раз в 15 с, до 2 камней', v: { ...base, volcanoEvery: 15, volcanoStones: 2 } },
    },
    overlay: game => {
      const s = game.state, v = s.volcano, mk = v.mark;
      const near = s.towers.filter(t => inReach(v, t));
      return [
        mk ? `метка: ${mk.towers.map(i => NAMES[i]).join(', ') || 'некуда бить'} · камни через ${(mk.at - s.time).toFixed(1)} с`
          : `извержение через ${(v.next + TUNE.volcanoWarn - s.time).toFixed(1)} с (метка за ${TUNE.volcanoWarn} с)`,
        TUNE.volcanoReach ? `в зоне ${TUNE.volcanoReach} кл: ${near.map(t => `${NAMES[t.id]} ${total(t.units)}`).join(' · ') || 'никого'}`
          : 'бьёт по всей карте',
        `камень оставляет ${TUNE.volcanoLeft}; бьёт только башни, где больше`,
      ];
    },
    tags: s => s.towers.map(t => ({
      text: () => TUNE.volcanoReach && inReach(s.volcano, t) ? '🌋 в зоне' : '',
      at: () => W(t.x, t.z + 0.75, 0.1),
    })),
  }, ctx);
  gym.restart();
}
