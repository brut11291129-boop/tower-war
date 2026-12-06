// Gym M15 «ночь» (?gym=M15): a night map with a live enemy. Everyone sees only near own towers and own squads
// on the move; a foreign tower in the dark shows its colour and «?». The overlay shows both sides of the fog:
// which of your squads the enemy sees, and what it remembers of your towers. Preset B: day (light everywhere).
import { TUNE } from '../data/tuning.js';
import { total, sees, squadPos } from '../core.js';
import { makeGym, NAMES } from './kit.js';

const GYM = {
  id: 'M15', name: 'Гим M15 · ночь', ai: 'normal', par: 999, night: true,
  hint: '🌙 Ночь. Видно только у твоих башен и отрядов. Пошли 2–3 бойца к C или D: увидишь их число. Подкрадись к врагу: он заметит отряд, только когда тот войдёт в свет его башни. Клавиша 2 — день, сравнить.',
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
  const gym = makeGym({
    id: 'M15', title: 'M15 · ночь', level: GYM, ai: true,
    knobs: ['nightTower', 'nightSquad', 'nightFall'],
    presets: {
      Digit1: { name: 'A — ночь', v: { nightTower: 2.6, nightSquad: 1.4, nightFall: 3 } },
      Digit2: { name: 'B — день (свет везде)', v: { nightTower: 99, nightSquad: 99, nightFall: 0 } },
    },
    overlay: game => {
      const s = game.state, ai = game.ais[0], foe = ai?.owner || 'e';
      const seenBy = (o, list) => list.filter(q => { const p = squadPos(s, q); return sees(s, o, p.x, p.z); }).length;
      const mine = s.squads.filter(q => q.owner === s.player), theirs = s.squads.filter(q => q.owner !== s.player);
      const lines = [
        `свет башни ${TUNE.nightTower} кл · факелы ${TUNE.nightSquad} кл · сумерки ${TUNE.nightFall} с`,
        s.time < TUNE.nightFall ? `сумерки: ещё ${(TUNE.nightFall - s.time).toFixed(1)} с видно всё` : 'ночь',
        `ты видишь вражеских отрядов: ${seenBy(s.player, theirs)} из ${theirs.length}`,
        `враг видит твоих отрядов: ${seenBy(foe, mine)} из ${mine.length}`,
        'что враг помнит о твоих башнях:',
      ];
      s.towers.forEach((t, i) => {
        if (t.owner !== s.player) return;
        const m = ai?.mem?.get(i);
        lines.push(`  ${NAMES[i]}: на деле ${total(t.units)}, ` + (!m ? 'ещё не видел' : sees(s, foe, t.x, t.z) ? 'видит сейчас' : `видел ${(s.time - m.time).toFixed(0)} с назад: ${total(m.units)}`));
      });
      return lines;
    },
  }, ctx);
  gym.restart();
}
