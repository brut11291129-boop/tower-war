// Gym M02 «рост гарнизона по тику и лимит» (?gym=M02): towers of every level and type filling up,
// one tower already above its cap (it melts), reaction time from «full» to the next send. No AI.
import { TUNE } from '../data/tuning.js';
import { total, TICK, CAP } from '../core.js';
import { W } from '../view.js';
import { makeGym, NAMES } from './kit.js';

const GYM = {
  id: 'M02', name: 'Гим M02 · рост и лимит', ai: 'easy', par: 999,
  hint: 'Значок стал золотым и пульсирует — башня полна и больше не растёт: пора бить. Слей войска в одну башню — лишнее растает.',
  towers: [
    { x: 2.0, z: 12.4, o: 'p', u: 26 },                       // A: level 1, full in ~6 s
    { x: 7.0, z: 12.4, o: 'p', lvl: 2, u: 12 },               // B: level 2, slow to fill
    { x: 4.5, z: 10.4, o: 'p', lvl: 3, u: 70 },                // C: level 3 above its cap of 50 — melts
    { x: 1.4, z: 8.4, o: 'p', type: 'elf', u: 4 },            // D: elves, slower ticks
    { x: 7.6, z: 8.4, o: 'p', type: 'forge', u: 4 },          // E: dwarves, slower ticks
    { x: 4.5, z: 7.2, o: 'n', u: 8 },                         // F
    { x: 2.0, z: 4.4, o: 'n', u: 14 },                        // G
    { x: 7.0, z: 4, o: 'e', u: 12 },                        // H: the enemy grows too
  ],
  roads: [[0, 2], [1, 2], [0, 3], [1, 4], [2, 3], [2, 4], [2, 5], [3, 5], [4, 5], [3, 6], [5, 6], [5, 7], [4, 7], [6, 7]],
};

export function start(ctx) {
  const fullAt = new Map(), reactions = [];
  let biggest = 0;
  makeGym({
    id: 'M02', title: 'M02 · рост и лимит', level: GYM,
    knobs: ['growth', 'melt'],
    presets: {
      Digit1: { name: 'A — как в спеке', v: { growth: 1, melt: 1 } },
      Digit2: { name: 'B — мягкое таяние', v: { growth: 1, melt: 0.4 } },
    },
    frame(game) {
      const s = game.state;
      for (const ev of s.events) {
        const t = s.towers[ev.tower];
        if (ev.type === 'full' && t.owner === s.player) fullAt.set(ev.tower, s.time);
        else if (ev.type === 'send' && fullAt.has(ev.tower)) {
          reactions.push({ tower: NAMES[ev.tower], s: +(s.time - fullAt.get(ev.tower)).toFixed(1) });
          if (reactions.length > 30) reactions.shift();
          fullAt.delete(ev.tower);
        } else if (ev.type === 'capture') fullAt.delete(ev.tower);
      }
      for (const t of s.towers) if (t.owner === s.player) biggest = Math.max(biggest, total(t.units));
    },
    overlay: game => {
      const s = game.state, waiting = [...fullAt].map(([id, at]) => `${NAMES[id]} ${(s.time - at).toFixed(0)} с`);
      return [
        `рост ×${TUNE.growth}  таяние ${TUNE.melt} юн/с  самый большой гарнизон ${biggest}`,
        `полные и ждут: ${waiting.join(', ') || '—'}`,
        'полна → отправка (реакция):',
        ...reactions.slice(-5).reverse().map(r => `  ${r.tower}: ${r.s} с`),
      ];
    },
    tags: s => s.towers.map(t => ({
      at: () => W(t.x, t.z + 0.8, 0.1),
      text: () => {
        if (t.owner === 'n') return '';
        const cap = CAP[t.lvl - 1], n = total(t.units);
        if (n > cap) return TUNE.melt > 0 ? `${n}/${cap} −1 за ${((1 - t.melt) / TUNE.melt).toFixed(1)} с` : `${n}/${cap} не тает`;
        if (n === cap) return `полна ${cap}`;
        return `${n}/${cap} +1 за ${Math.max(0, TICK[t.type][t.lvl - 1] / TUNE.growth - t.acc).toFixed(1)} с`;
      },
    })),
    dump: () => ({ reactions, biggest }),
  }, ctx).restart();
}
