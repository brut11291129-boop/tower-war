// Gym M05 «сквозной марш» (?gym=M05): the finger ends over a far tower and the squad walks the shortest way
// through own towers without stopping; no way through own towers — «нет пути», nothing leaves.
// G is closed behind H and I at the start; the red wedge F strikes the hub C every 15 s, so a squad
// walking through C may meet the wave. Preset B «эстафета»: a squad takes a share of every own tower it passes.
import { TUNE } from '../data/tuning.js';
import { total, route, otherEnd, sendTo, squadSpeed } from '../core.js';
import { W } from '../view.js';
import { makeGym, NAMES } from './kit.js';

const GYM = {
  id: 'M05', name: 'Гим M05 · дальний удар', ai: 'easy', par: 999,
  hint: 'Веди палец из A прямо на H — отряд пройдёт через D, не останавливаясь. Палец на G — «нет пути»: сначала возьми I. Красные из F бьют по C каждые 15 с.',
  towers: [
    { x: 1.6, z: 12.6, o: 'p', u: 30 },          // A: rear left
    { x: 7.4, z: 12.6, o: 'p', u: 30 },          // B: rear right
    { x: 4.5, z: 10.4, o: 'p', u: 20 },           // C: the hub, red waves strike it
    { x: 1.5, z: 8, o: 'p', u: 14 },           // D: left front
    { x: 7.5, z: 8, o: 'p', u: 14 },           // E: right front
    { x: 4.5, z: 7.4, o: 'e', u: 16 },           // F: red wedge in the middle, sends the waves
    { x: 4.5, z: 3.8, o: 'e', lvl: 2, u: 30 },   // G: red main tower, closed at the start
    { x: 1.7, z: 4.8, o: 'e', u: 10 },           // H: red, reached through D
    { x: 7.3, z: 4.8, o: 'n', u: 8 },            // I: neutral, opens the way to G
  ],
  roads: [[0, 2], [1, 2], [0, 3], [1, 4], [2, 3], [2, 4], [2, 5], [3, 5], [4, 5], [3, 7], [4, 8], [7, 6], [8, 6], [5, 6]],
};
const WAVE = { first: 12, every: 15, from: 5, to: 2 };

export function start(ctx) {
  const log = [];
  let wave = WAVE.first, gym = null, last = '—';
  const add = line => { log.push(line); if (log.length > 30) log.shift(); };
  // a squad's whole way: towers it walks through and the road length
  const way = (s, sq) => {
    const roads = [sq.road, ...(sq.path || [])], ids = [sq.from];
    for (const r of roads) ids.push(otherEnd(s.roads[r], ids[ids.length - 1]));
    return { ids, len: roads.reduce((a, r) => a + s.roads[r].len, 0) };
  };
  const reachable = (s, id) => s.towers.some(o => o.owner === s.player && o.id !== id && route(s, o.id, id, s.player));

  gym = makeGym({
    id: 'M05', title: 'M05 · дальний удар', level: GYM,
    knobs: ['speed', 'relay', 'swipeAngle'],
    presets: {
      Digit1: { name: 'A — сквозной марш', v: { relay: 0 } },
      Digit2: { name: 'B — эстафета', v: { relay: 0.5 } },
    },
    frame(game) {
      const s = game.state;
      if (s.time < 0.1) { log.length = 0; wave = WAVE.first; last = '—'; } // the scene restarted
      if (s.time >= wave) { // the red wave: F strikes C while C is the player's
        wave = s.time + WAVE.every;
        const F = s.towers[WAVE.from], C = s.towers[WAVE.to];
        if (F.owner === 'e' && C.owner === s.player && sendTo(s, WAVE.from, WAVE.to, 'e')) gym.toast('Красные идут на C!');
      }
      for (const ev of s.events) {
        if (ev.type === 'send') {
          const sq = s.squads.find(q => q.id === ev.squad);
          if (!sq || sq.owner !== s.player) continue;
          const w = way(s, sq);
          last = `${w.ids.map(i => NAMES[i]).join(' → ')}: ${total(sq.units)} юн., ${w.len.toFixed(1)} кл, ${(w.len / squadSpeed(s, sq.owner, sq.units)).toFixed(1)} с`;
          add(last);
        } else if (ev.type === 'pass') {
          const sq = s.squads.find(q => q.id === ev.squad);
          if (sq?.owner === s.player) add(`  прошёл ${NAMES[ev.tower]}` + (ev.took ? ` (+${ev.took} → ${total(sq.units)})` : ''));
        } else if (ev.type === 'nopath') add(`${NAMES[ev.from]} → ${NAMES[ev.tower]}: нет пути`);
        else if (ev.type === 'capture') add(`${NAMES[ev.tower]} взята: ${ev.from} → ${ev.to}`);
      }
    },
    overlay: game => {
      const s = game.state, closed = s.towers.filter(t => t.owner !== s.player && !reachable(s, t.id)).map(t => NAMES[t.id]);
      return [
        TUNE.relay > 0 ? `эстафета: ${Math.round(TUNE.relay * 100)} % из своих башен по пути` : 'сквозной марш: свои башни не трогает',
        `последний: ${last}`,
        `нет пути к: ${closed.join(', ') || '—'}`,
        `волна красных на C через ${Math.max(0, wave - s.time).toFixed(0)} с`,
        'журнал:', ...log.slice(-7).reverse().map(l => '  ' + l),
      ];
    },
    tags: s => s.towers.map(t => ({
      at: () => W(t.x, t.z + 0.8, 0.1),
      text: () => t.owner !== s.player && !reachable(s, t.id) ? 'нет пути' : '',
    })),
    dump: () => ({ log }),
  }, ctx);
  gym.restart();
}
