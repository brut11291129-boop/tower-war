// Gym M03 «бой: штурм потоком» (?gym=M03): squads storm a foreign tower through its gate at TUNE.assault
// exchanges a second; the garrison's number runs down, help that comes in time saves the tower.
// The red main tower F sends a wave at C every 14 s, so defending is tried too. No AI otherwise.
import { TUNE } from '../data/tuning.js';
import { total, sendTo } from '../core.js';
import { W } from '../view.js';
import { makeGym, NAMES } from './kit.js';

const GYM = {
  id: 'M03', name: 'Гим M03 · штурм', ai: 'easy', par: 999,
  hint: 'Смахни A на D: 20 входят в 15 по одному — число бежит вниз. Красные бьют по C — успей подкрепить её из A или B, пока ворота держатся.',
  towers: [
    { x: 2.0, z: 12.6, o: 'p', lvl: 3, u: 40 },                // A: 40 → a swipe sends 20
    { x: 7.0, z: 12.6, o: 'p', type: 'forge', u: 16 },         // B: dwarves — a swipe sends 8 (16 HP)
    { x: 4.5, z: 9.8, o: 'p', u: 10 },                         // C: the front; red waves storm it
    { x: 1.2, z: 9, o: 'n', u: 15 },                         // D: 20 into 15 → 5
    { x: 7.8, z: 9, o: 'n', u: 12 },                         // E: 8 dwarves into 12 → 2 dwarves
    { x: 4.5, z: 4.2, o: 'e', lvl: 3, u: 30 },                 // F: red main tower, sends the waves
    { x: 1.6, z: 5.4, o: 'e', type: 'elf', u: 10 },            // G
    { x: 7.4, z: 5.4, o: 'e', type: 'forge', u: 8 },           // H
  ],
  roads: [[0, 2], [1, 2], [0, 3], [1, 4], [2, 3], [2, 4], [2, 5], [3, 6], [4, 7], [5, 6], [5, 7]],
};
const WAVE = { first: 10, every: 14, from: 5, to: 2 }; // the first one after A→D has played out

export function start(ctx) {
  const storms = new Map(), log = [];
  let lastSq = new Map(), lastTw = [], wave = WAVE.first, gym = null;
  gym = makeGym({
    id: 'M03', title: 'M03 · штурм', level: GYM,
    knobs: ['assault'],
    presets: {
      Digit1: { name: 'A — поток 8/с', v: { assault: 8 } },
      Digit2: { name: 'B — мгновенно', v: { assault: 0 } },
    },
    frame(game) {
      const s = game.state;
      if (s.time < 0.1) { storms.clear(); lastSq = new Map(); wave = WAVE.first; } // the scene restarted
      // the red wave: F strikes C while C is the player's
      if (s.time >= wave) {
        wave = s.time + WAVE.every;
        const F = s.towers[WAVE.from], C = s.towers[WAVE.to];
        if (F.owner === 'e' && C.owner === s.player && sendTo(s, WAVE.from, WAVE.to, 'e')) gym.toast('Красные идут на C!');
      }
      // storms: numbers just before contact, then the outcome when the squad is gone
      for (const q of s.squads) if (q.storm !== undefined && !storms.has(q.id)) {
        storms.set(q.id, { tower: q.to, owner: q.owner, att: lastSq.get(q.id)?.n ?? total(q.units), def: lastTw[q.to] ?? total(s.towers[q.to].units), t0: s.time });
      }
      const fought = (tower, owner, att, def, secs) => {
        const t = s.towers[tower], won = t.owner === owner;
        log.push(`${NAMES[tower]}: ${att} в ${def} → ${won ? 'взята, осталось ' + total(t.units) : 'отбита, в башне ' + total(t.units)} · ${secs.toFixed(1)} с`);
        if (log.length > 30) log.shift();
      };
      for (const [id, st] of storms) {
        if (s.squads.some(q => q.id === id)) continue;
        fought(st.tower, st.owner, st.att, st.def, s.time - st.t0);
        storms.delete(id);
      }
      // an instant fight (assault 0) ends in the frame the squad arrives: it just vanishes at a foreign tower
      for (const [id, q] of lastSq) {
        if (storms.has(id) || s.squads.some(x => x.id === id) || !q.foreign || !q.near) continue;
        fought(q.to, q.owner, q.n, lastTw[q.to], 0);
      }
      lastSq = new Map(s.squads.map(q => [q.id, {
        n: total(q.units), to: q.to, owner: q.owner,
        foreign: s.towers[q.to].owner !== q.owner, near: q.s > s.roads[q.road].len - 0.5 && !q.path?.length,
      }]));
      lastTw = s.towers.map(t => total(t.units));
    },
    overlay: game => {
      const s = game.state, now = [];
      for (const q of s.squads) if (q.storm !== undefined) {
        const t = s.towers[q.to];
        now.push(`  ${NAMES[q.to]}: у ворот ${total(q.units)}, в башне ${total(t.units)}`);
      }
      return [
        TUNE.assault > 0 ? `штурм ${TUNE.assault} обменов/с` : 'бой мгновенный',
        `волна красных на C через ${Math.max(0, wave - s.time).toFixed(0)} с`,
        'идёт штурм:', ...(now.length ? now : ['  —']),
        'бои (последние):', ...log.slice(-5).reverse().map(l => '  ' + l),
      ];
    },
    tags: s => s.towers.map(t => ({
      at: () => W(t.x, t.z + 0.8, 0.1),
      text: () => {
        const q = s.squads.find(x => x.storm !== undefined && x.to === t.id && x.owner !== t.owner);
        if (!q) return '';
        return TUNE.assault > 0 ? `${total(q.units)} у ворот · ~${(total(t.units) / TUNE.assault).toFixed(1)} с` : '';
      },
    })),
    dump: () => ({ log }),
  }, ctx);
  gym.restart();
}
