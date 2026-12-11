// Gym M20 «гроза» (?gym=M20): every stormEvery seconds a thundercloud gathers over a squad on the move (2 or more in
// it) and follows it; stormWarn seconds later the bolt kills stormHit of it. A squad that gets home in time is safe.
// S switches the storm on and off (the scene starts over); preset B: the bolt picks the biggest squad.
import { TUNE } from '../data/tuning.js';
import { total } from '../core.js';
import { makeGym } from './kit.js';

const GYM = {
  id: 'M20', name: 'Гим M20 · гроза', ai: 'normal', par: 999, weather: 'storm',
  hint: '⛈ Гроза: раз в 15 с туча встаёт над отрядом в пути и идёт за ним. Через 2 с молния забирает половину отряда. Успел дойти до башни — цел. Посылай короткими путями, дели большие отряды. S — гроза вкл/выкл, 2 — молния бьёт самый большой отряд, A — враг читает небо или нет.',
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

export function start(ctx) {
  const base = { stormEvery: 15, stormWarn: 2, stormHit: 0.5 };
  const gym = makeGym({
    id: 'M20', title: 'M20 · гроза', level: GYM, ai: true,
    knobs: ['stormEvery', 'stormJitter', 'stormWarn', 'stormHit', 'stormBig', 'aiStorm'],
    presets: {
      Digit1: { name: 'A — случайный отряд', v: { ...base, stormBig: 0 } },
      Digit2: { name: 'B — самый большой отряд', v: { ...base, stormBig: 1 } },
    },
    // who the bolts have taken since the scene started
    frame: game => {
      const b = game.bolts || (game.bolts = { mine: 0, foe: 0 });
      for (const e of game.state.events) if (e.type === 'bolt' && e.owner) b[e.owner === game.state.player ? 'mine' : 'foe'] += e.killed;
    },
    overlay: game => {
      const s = game.state, c = s.cloud, b = game.bolts || { mine: 0, foe: 0 };
      if (!s.weather) return ['погода: ясно (S — включить грозу)'];
      const q = c && c.squad !== null && s.squads.find(o => o.id === c.squad);
      return [
        c ? `туча над ${q ? `отрядом ${total(q.units)} (${q.owner === s.player ? 'твой' : 'враг'})` : 'дорогой'} · молния через ${(c.at - s.time).toFixed(1)} с`
          : `туча через ${(s.boltNext - s.time).toFixed(1)} с`,
        `молния: −${Math.round(TUNE.stormHit * 100)} % отряда, ${TUNE.stormBig ? 'самый большой' : 'случайный'} из отрядов от 2`,
        `в пути: твоих ${s.squads.filter(o => o.owner === s.player).length}, врага ${s.squads.filter(o => o.owner !== s.player).length}`,
        `ИИ читает небо: ${TUNE.aiStorm ? 'да — бьёт между молниями' : 'нет — шлёт под тучу'} (A)`,
        `молнии забрали: у тебя ${b.mine}, у врага ${b.foe}`,
      ];
    },
  }, ctx);
  addEventListener('keydown', e => {
    if (e.repeat) return;
    if (e.code === 'KeyA') { // the AI reads the sky or not: compare how often the enemy walks into a bolt
      TUNE.aiStorm = TUNE.aiStorm ? 0 : 1; gym.refresh();
      gym.restart(); gym.toast(TUNE.aiStorm ? 'ИИ читает небо' : 'ИИ не смотрит на небо');
      return;
    }
    if (e.code !== 'KeyS') return;
    GYM.weather = GYM.weather ? null : 'storm';
    gym.restart(); gym.toast(GYM.weather ? '⛈ Гроза включена' : '☀ Гроза выключена');
  });
  gym.restart();
}
