// Gym M01 «свайп отправляет половину» (?gym=M01). Locked (PT-01); kept for retuning. No AI.
import { TUNE } from '../data/tuning.js';
import { total, travelTime, otherEnd } from '../core.js';
import { W } from '../view.js';
import { makeGym, NAMES } from './kit.js';

const GYM = {
  id: 'M01', name: 'Гим M01 · свайп отправляет половину', ai: 'easy', par: 999,
  hint: 'Свайпни от большой синей башни трижды подряд: каждый раз уходит половина того, что осталось.',
  towers: [
    { x: 4.5, z: 12.6, o: 'p', type: 'war', lvl: 3, u: 40 }, // A: the big one, for 40 → 20, 10, 5
    { x: 1.6, z: 10.6, o: 'p', u: 12 },                       // B
    { x: 7.4, z: 10.6, o: 'p', u: 12 },                       // C
    { x: 1.4, z: 7.4, o: 'n', u: 3 },                        // D
    { x: 4.5, z: 8.6, o: 'n', u: 6 },                        // E
    { x: 7.6, z: 7.4, o: 'n', u: 10 },                       // F
    { x: 4.5, z: 5.4, o: 'n', u: 15 },                       // G
    { x: 4.5, z: 2.8, o: 'e', lvl: 2, u: 20 },               // H: the enemy, so the scene is not won at start
  ],
  roads: [[0, 1], [0, 2], [0, 4], [1, 3], [1, 4], [2, 4], [2, 5], [3, 6], [4, 6], [5, 6], [6, 7], [3, 7], [5, 7]],
};

export function start(ctx) {
  const { field } = ctx, TW = window.TW, sends = [];
  let snap = null, gestureT0 = 0, upAt = 0, pending = null;
  // exact garrison before/after a swipe: the capture listener runs before main.js's handler, the bubble one after
  field.addEventListener('pointerdown', () => { gestureT0 = performance.now(); }, true);
  field.addEventListener('pointerup', () => { snap = TW.game?.state.towers.map(t => total(t.units)); upAt = performance.now(); }, true);
  field.addEventListener('pointerup', () => {
    const s = TW.game?.state; if (!s || !snap) return;
    const from = s.towers.findIndex((t, i) => total(t.units) < snap[i]);
    if (from < 0) return;
    const sq = s.squads[s.squads.length - 1];
    let to = sq ? sq.to : -1;
    if (sq?.path) for (const r of sq.path) to = otherEnd(s.roads[r], to);
    pending = { t: +s.time.toFixed(2), from: NAMES[from], to: NAMES[to] ?? '?', before: snap[from], sent: snap[from] - total(s.towers[from].units), gestureMs: Math.round(upAt - gestureT0) };
  });

  makeGym({
    id: 'M01', title: 'M01 · свайп', level: GYM,
    knobs: ['sendShare', 'speed', 'swipeStart', 'swipeAngle'],
    presets: {
      Digit1: { name: 'A — как в спеке', v: { sendShare: 0.5, speed: 2, swipeStart: 0.35, swipeAngle: 50 } },
      Digit2: { name: 'B — быстрее и чутче', v: { sendShare: 0.5, speed: 2.6, swipeStart: 0.22, swipeAngle: 60 } },
    },
    frame(game) {
      const s = game.state;
      for (const ev of s.events) if (ev.type === 'send' && pending && s.towers[ev.tower].owner === s.player) {
        pending.frameMs = Math.round(performance.now() - upAt); // release → first frame that draws the squad
        sends.push(pending); if (sends.length > 50) sends.shift();
        pending = null;
      }
    },
    overlay: () => [
      `доля ${Math.round(TUNE.sendShare * 100)}%  скорость ${TUNE.speed}  порог ${TUNE.swipeStart}  угол ${TUNE.swipeAngle}°`,
      'отправки: откуда→куда ушло/было · жест · отклик',
      ...sends.slice(-6).reverse().map(x => `  ${x.from}→${x.to}: ${x.sent}/${x.before}  ${x.gestureMs} мс  ${x.frameMs} мс`),
    ],
    tags: s => s.roads.map(r => {
      const a = s.towers[r.a], b = s.towers[r.b];
      return { text: () => travelTime(s, r.id, s.player).toFixed(1) + ' с', at: () => W((a.x + b.x) / 2, (a.z + b.z) / 2, 0.1) };
    }),
    dump: () => ({ log: sends.slice(-20) }),
  }, ctx).restart();
  TW.gym.sends = sends;
}
