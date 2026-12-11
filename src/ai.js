// Computer opponent. Every think period it scores four kinds of moves (attack, defend, upgrade,
// feed the front) and plays the best one. Predictions use the real battle rules from core.js.
import {
  PRODUCES, TICK, CAP, total, cloneUnits, emptyUnits, takeUnits, battle, bonusOf,
  send, upgrade, upgradeCost, otherEnd, travelTime, squadSpeed, TYPES, sees, squadPos, atkMul, cut, route,
} from './core.js';
import { TUNE } from './data/tuning.js';

// seconds until squad q reaches the end of its road (M06: dwarves slow it down)
const eta = (s, q) => (s.roads[q.road].len - q.s) / squadSpeed(s, q.owner, q.units, q.road);

export const DIFFICULTY = {
  // training levels, where the player meets something new: slow, cautious, rarely attacks
  // (a high margin would make it stronger: it would strike only with crushing force)
  intro: { think: 2.6, noise: 0.45, margin: 1.0, skip: 0.35, combine: false, aggro: 0.25, defend: false },
  easy: { think: 1.6, noise: 0.35, margin: 1.25, skip: 0.25, combine: false, aggro: 0.5 },
  normal: { think: 1.0, noise: 0.15, margin: 1.12, skip: 0.08, combine: true, aggro: 1, sky: true },
  // acting faster made the AI weaker in duels (it struck with barely enough), so hard differs by accuracy
  hard: { think: 1.0, noise: 0.05, margin: 1.12, skip: 0, combine: true, aggro: 1.2, sky: true },
};

// M20: the storm as the normal and hard AIs read it (d.sky, TUNE.aiStorm). The next cloud gathers at a known moment
// over one of the squads then on the roads (2 or more in it, at random) and strikes stormWarn later; a squad that is
// home by then is safe. A strike that would fail if the bolt took half of it waits for a safe window (right after a
// cloud has gathered over someone else); a squad already under the cloud counts as halved, the player's and its own.
const skyOn = (s, ai) => s.weather === 'storm' && ai.d.sky && TUNE.aiStorm > 0;
// u in `parts` equal squads, one of them struck
const hurt = (u, parts = 1) => { const o = cloneUnits(u); cut(o, Math.ceil(total(o) / parts * TUNE.stormHit - 1e-9)); return o; };
const doomedSquad = (s, q) => !!s.cloud && s.cloud.squad === q.id && eta(s, q) > s.cloud.at - s.time - 1e-9;
const unitsOf = (s, ai, q) => (skyOn(s, ai) && doomedSquad(s, q) ? hurt(q.units) : q.units);
// chance that a strike of u in `parts` squads, sent now and on the road for `time` seconds, gets a bolt
function boltOdds(s, u, time, parts = 1) {
  if (total(u) / parts < 2) return 0;
  const W = TUNE.stormWarn, E = TUNE.stormEvery;
  // the AI sees what the player sees: the last bolt, not the hidden dice; it expects the next cloud a mean gap later
  let g = Math.max(s.time, (s.cloud ? s.cloud.at : s.boltLast) + E - W), miss = 1;
  for (let i = 0; i < 8 && g + W < s.time + time; i++, g += E) { // every cloud that gathers while it walks
    const rivals = s.squads.filter(q => total(q.units) >= 2 && eta(s, q) > g - s.time);
    const p = TUNE.stormBig ? (rivals.every(q => total(q.units) <= total(u) / parts) ? 1 : 0) : parts / (rivals.length + parts);
    miss *= 1 - p;
  }
  return 1 - miss;
}

export function mulberry(a) {
  return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

export function createAI(owner, difficulty = 'normal', seed = 1) {
  const d = DIFFICULTY[difficulty] || DIFFICULTY.normal;
  const rng = mulberry(seed);
  return { owner, d, rng, timer: d.think * (0.5 + rng()) };
}

export function aiStep(s, ai, dt) {
  if (s.result) return;
  ai.timer -= dt;
  if (ai.timer > 0) return;
  ai.timer = ai.d.think * (0.7 + 0.6 * ai.rng());
  if (ai.rng() < ai.d.skip) return;
  const moves = [];
  collect(fogView(s, ai), ai, moves);
  moves.sort((a, b) => b.score - a.score);
  if (!moves.length || moves[0].score < 2) return;
  for (const [kind, tower, road] of moves[0].acts) {
    if (kind === 'send') send(s, tower, road, ai.owner);
    else upgrade(s, tower, ai.owner);
  }
}

// M15: on a night map the AI plays by the player's rules. Towers and squads in its light are as they are; a tower
// in the dark is what it was when last seen, grown by the time since (an experienced player's guess); a tower
// that changed hands in the dark is guessed at 2 survivors. Squads in the dark are not there for it.
function fogView(s, ai) {
  if (!s.night) return s;
  const mem = ai.mem || (ai.mem = new Map());
  const towers = s.towers.map(t => {
    if (t.owner === ai.owner || sees(s, ai.owner, t.x, t.z)) {
      mem.set(t.id, { owner: t.owner, lvl: t.lvl, acc: t.acc, units: cloneUnits(t.units), time: s.time });
      return t;
    }
    const m = mem.get(t.id);
    if (!m) return t; // never seen: only when the dusk lasts 0 s, then the AI starts from the truth like the map preview
    const units = m.owner === t.owner ? grown({ ...t, lvl: m.lvl, acc: m.acc, units: m.units, build: null }, s.time - m.time)
      : { ...emptyUnits(), [PRODUCES[t.type]]: 2 };
    return { ...t, units };
  });
  const squads = s.squads.filter(q => {
    if (q.owner === ai.owner) return true;
    const p = squadPos(s, q);
    return sees(s, ai.owner, p.x, p.z);
  });
  return { ...s, towers, squads };
}

// growth of a tower during `time` seconds (not past its cap); a tower in scaffolding (M04) waits, then grows a level higher
function grown(t, time) {
  const u = cloneUnits(t.units);
  if (t.owner === 'n') return u;
  let lvl = t.lvl, acc = t.acc;
  if (t.build) {
    if (time <= t.build.left) return u;
    time -= t.build.left; lvl++; acc = 0;
  }
  const n = Math.floor((acc + time) / (TICK[t.type][lvl - 1] / TUNE.growth));
  u[PRODUCES[t.type]] += Math.max(0, Math.min(n, CAP[lvl - 1] - total(t.units)));
  return u;
}

// seconds a storm of tower t takes (its garrison goes through the gate at TUNE.assault exchanges a second)
const stormTime = t => TUNE.assault > 0 ? total(t.units) / TUNE.assault : 0;

// would `units` (owner) beat tower t arriving after `time`? returns survivors count
function predict(s, ai, units, owner, t, time, noisy) {
  const def = grown(t, time + stormTime(t)); // the tower keeps growing while it is stormed
  // anybody else heading there (its owner reinforcing, or a rival racing us) counts as defence
  for (const q of s.squads) if (q.to === t.id && q.owner !== owner) { const u = unitsOf(s, ai, q); for (const k of TYPES) def[k] += u[k]; }
  let m = ai.d.margin;
  if (noisy) m *= 1 + ai.d.noise * (ai.rng() * 2 - 1);
  for (const k of TYPES) def[k] = Math.ceil(def[k] * m);
  const mul = k => atkMul(s, k); // M18/M21: the weather as it is now
  const A = { units: cloneUnits(units), carry: 0, hpMul: 1, bonus: bonusOf(s, owner), mul };
  const D = { units: def, carry: t.carry, hpMul: bonusOf(s, t.owner).towerHp,bonus: bonusOf(s, t.owner), mul };
  battle(A, D);
  return total(D.units) ? 0 : total(A.units);
}

function halfOf(t, swipes = 1) {
  const u = cloneUnits(t.units), out = emptyUnits();
  for (let i = 0; i < swipes; i++) {
    const n = total(u) < 2 ? 0 : Math.max(1, Math.floor(total(u) * TUNE.sendShare + 1e-9)); // as send() in core
    if (!n) break;
    const g = takeUnits(u, n, PRODUCES[t.type]);
    for (const k of TYPES) out[k] += g[k];
  }
  return out;
}
// price of sending u: grows with size but never outweighs a capture (else huge stacks freeze)
const cost = u => Math.min(total(u), 30) * 0.15;
const roadBetween = (s, a, b) => s.towers[a].roads.find(r => otherEnd(s.roads[r], a) === b);

// penalty if, after sending `u` out of `src`, an enemy tower that has a way to src (a neighbour, or one marching through
// its own towers — a rush from afar) could take it with half its garrison. The last tower costs the game, so more.
function exposure(s, ai, src, u, target) {
  const rest = cloneUnits(src.units);
  for (const k of TYPES) rest[k] -= u[k];
  const after = { ...src, units: rest };
  const last = s.towers.filter(t => t.owner === ai.owner).length === 1;
  let pen = 0;
  for (const o of s.towers) {
    if (o.id === target || o.owner === ai.owner || o.owner === 'n' || total(o.units) < 2) continue;
    const u2 = halfOf(o, 2), path = route(s, o.id, src.id, o.owner, u2);
    if (!path) continue;
    const time = path.reduce((a, r) => a + travelTime(s, r, o.owner, u2), 0);
    if (predict(s, { ...ai, d: { ...ai.d, margin: 1 } }, u2, o.owner, after, time, false) > 0) pen = Math.max(pen, last ? 20 : 9);
  }
  return pen;
}

function collect(s, ai, moves) {
  const me = ai.owner;
  const mine = s.towers.filter(t => t.owner === me);
  // distance (in hops) from each tower to the nearest tower that is not mine
  const front = new Map();
  let queue = s.towers.filter(t => t.owner !== me).map(t => t.id);
  queue.forEach(id => front.set(id, 0));
  while (queue.length) {
    const next = [];
    for (const id of queue) for (const r of s.towers[id].roads) {
      const o = otherEnd(s.roads[r], id);
      if (!front.has(o)) { front.set(o, front.get(id) + 1); next.push(o); }
    }
    queue = next;
  }
  const threat = id => s.squads.filter(q => q.to === id && q.owner !== me);
  // may t send u out and still hold against everybody marching at it? (a trickle of 1-unit squads must not freeze
  // a tower: that let a rush leave its own towers empty with no punishment)
  const holds = (t, u) => {
    const th = threat(t.id);
    if (!th.length) return true;
    const inc = emptyUnits(), rest = cloneUnits(t.units); let soon = Infinity;
    for (const q of th) { const v = unitsOf(s, ai, q); for (const k of TYPES) inc[k] += v[k]; soon = Math.min(soon, eta(s, q)); }
    for (const k of TYPES) rest[k] -= u[k];
    return predict(s, { ...ai, d: { ...ai.d, margin: 1 } }, inc, th[0].owner, { ...t, units: grown({ ...t, units: rest }, soon) }, 0, false) === 0;
  };

  // attacks: every non-own neighbour of my towers
  const targets = new Set();
  for (const t of mine) for (const r of t.roads) {
    const o = otherEnd(s.roads[r], t.id);
    if (s.towers[o].owner !== me) targets.add(o);
  }
  for (const tid of targets) {
    const t = s.towers[tid];
    const sources = mine.filter(m => roadBetween(s, m.id, tid) !== undefined && total(m.units) >= 2 && holds(m, halfOf(m)));
    if (!sources.length) continue;
    // my squads already on their way there count toward the attack
    const pending = emptyUnits(); let pendT = 0;
    for (const q of s.squads) if (q.to === tid && q.owner === me) {
      const u = unitsOf(s, ai, q);
      for (const k of TYPES) pending[k] += u[k];
      pendT = Math.max(pendT, eta(s, q));
    }
    if (total(pending) && predict(s, ai, pending, me, t, pendT, false) > 0) continue;
    const plus = u => { const o = cloneUnits(u); for (const k of TYPES) o[k] += pending[k]; return o; };
    let value = 10;
    if (t.owner === 'n') value += 3 + Math.max(0, 6 - total(t.units)) * 0.5;
    else value += 2 * ai.d.aggro - (ai.d.aggro < 1 && t.owner === s.player ? (1 - ai.d.aggro) * 5 : 0);
    if (t.type === 'forge') value += 8; else if (t.type === 'elf') value += 5; else if (t.type === 'fort') value += 4;
    if (t.build && t.owner !== 'n') value += 3 * Math.min(1, ai.d.aggro); // M04: taking it now burns the units paid for the level
    // M20: the price of the bolt for a strike of u in `parts` squads that walks `time`: one that would still win after
    // it costs the bodies it may lose; one that would fail costs twice its value times the chance, so it waits
    // A road longer than the shortest gap between bolts never fits between two of them: waiting gains nothing, so it goes
    // (2026-12-11, bolts every 6..9 s: the bots waited for a window that never came and froze the map)
    const sky = (u, time, parts = 1) => {
      if (!skyOn(s, ai)) return 0;
      const walk = time + stormTime(t), p = boltOdds(s, u, walk, parts);
      if (!p || walk + TUNE.stormWarn >= TUNE.stormEvery * (1 - TUNE.stormJitter)) return 0;
      return predict(s, ai, plus(hurt(u, parts)), me, t, time, false) > 0 ? p * Math.ceil(total(u) / parts * TUNE.stormHit) * 0.15 : p * value * 2;
    };
    // a full tower may strike with three swipes: it does not grow anyway (M02), so waiting gains nothing.
    // Only the stronger AIs think of it.
    for (const src of sources) for (const swipes of [1, 2, 3]) {
      if (swipes === 2 && total(src.units) < 8) continue;
      if (swipes === 3 && (!ai.d.combine || total(src.units) < CAP[src.lvl - 1])) continue;
      const u = halfOf(src, swipes), r = roadBetween(s, src.id, tid), time = travelTime(s, r, me, u);
      if (swipes > 1 && !holds(src, u)) continue;
      const left = predict(s, ai, plus(u), me, t, time, true);
      if (left > 0) moves.push({ score: value - cost(u) - swipes - exposure(s, ai, src, u, tid) - sky(u, time, swipes), acts: Array(swipes).fill(['send', src.id, r]) });
    }
    if (ai.d.combine && sources.length > 1) {
      const u = emptyUnits(); let time = 0;
      const swipesOf = src => total(src.units) >= CAP[src.lvl - 1] && holds(src, halfOf(src, 2)) ? 2 : 1; // full towers give more
      for (const src of sources) { const h = halfOf(src, swipesOf(src)); for (const k of TYPES) u[k] += h[k]; time = Math.max(time, travelTime(s, roadBetween(s, src.id, tid), me, h)); }
      const risk = sources.reduce((x, src) => x + exposure(s, ai, src, halfOf(src, swipesOf(src)), tid), 0);
      const parts = sources.reduce((x, src) => x + swipesOf(src), 0);
      if (predict(s, ai, plus(u), me, t, time, true) > 0) moves.push({ score: value - cost(u) - 1.5 - risk - sky(u, time, parts), acts: sources.flatMap(src => Array(swipesOf(src)).fill(['send', src.id, roadBetween(s, src.id, tid)])) });
    }
  }

  // M19: a tower the volcano has marked gets its garrison out to an own neighbour before the stone lands
  const doomed = new Set(s.volcano?.mark?.towers || []);
  for (const t of mine) {
    if (!doomed.has(t.id) || total(t.units) < 4) continue;
    const r = t.roads.find(r => s.towers[otherEnd(s.roads[r], t.id)].owner === me && !doomed.has(otherEnd(s.roads[r], t.id)));
    if (r !== undefined) moves.push({ score: 13, acts: Array(3).fill(['send', t.id, r]) });
  }

  for (const t of mine) {
    // defence: an incoming enemy squad would take this tower → pull help from a neighbour
    const th = threat(t.id);
    if (th.length && ai.d.defend !== false) {
      const inc = emptyUnits(); let soon = Infinity, late = 0;
      for (const q of th) { const u = unitsOf(s, ai, q); for (const k of TYPES) inc[k] += u[k]; soon = Math.min(soon, eta(s, q)); late = Math.max(late, eta(s, q)); }
      const fakeTower = { ...t, units: grown(t, soon) };
      if (predict(s, { ...ai, d: { ...ai.d, margin: 1 } }, inc, th[0].owner, fakeTower, 0, false) > 0) {
        for (const r of t.roads) {
          const o = s.towers[otherEnd(s.roads[r], t.id)];
          if (o.owner === me && total(o.units) >= 4 && holds(o, halfOf(o))) {
            const back = roadBetween(s, o.id, t.id);
            // help that comes before the gate falls counts in full; a trickle falls only with its last squad
            if (travelTime(s, back, me, halfOf(o)) < Math.max(soon + stormTime(t) + 1, late)) moves.push({ score: 14 + total(t.units) * 0.1, acts: [['send', o.id, back]] });
          }
        }
      }
    }
    if (th.length) continue;
    // upgrade: safe towers invest in levels
    const cost = upgradeCost(s, t);
    if (t.lvl < 3 && !t.build && total(t.units) >= cost) {
      const dist = front.get(t.id) || 0;
      const enemyNear = t.roads.map(r => s.towers[otherEnd(s.roads[r], t.id)]).filter(o => o.owner !== me && o.owner !== 'n');
      const strongest = Math.max(0, ...enemyNear.map(o => total(o.units)));
      if (dist >= 2 && total(t.units) >= cost + 2) moves.push({ score: 7, acts: [['up', t.id]] });
      else if (total(t.units) >= CAP[t.lvl - 1] - 1 && total(t.units) - cost >= strongest / 2) moves.push({ score: 6, acts: [['up', t.id]] });
      else if (total(t.units) - cost >= strongest / 2 + 4) moves.push({ score: 5, acts: [['up', t.id]] });
    }
    // feed the front: full rear towers push units toward the closest front tower
    const dist = front.get(t.id) || 0;
    if (dist >= 2 && total(t.units) >= CAP[t.lvl - 1] * 0.6) {
      let best = null;
      for (const r of t.roads) {
        const o = otherEnd(s.roads[r], t.id), ot = s.towers[o];
        // above the cap a tower melts what it gets (M02): stock up to 1.5 caps for a strike, no more
        if (total(ot.units) >= CAP[ot.lvl - 1] * 1.5) continue;
        if (!best || front.get(o) < front.get(best.o)) best = { o, r };
      }
      if (best) moves.push({ score: 4, acts: [['send', t.id, best.r]] });
    }
  }
}
