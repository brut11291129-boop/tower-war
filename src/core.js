// Game rules: pure state + functions, no rendering. Shared by the game, the AI and tools/test.mjs.
// Distances are in grid cells (playfield BOARD), time in seconds. Feel parameters: data/tuning.js.
import { TUNE } from './data/tuning.js';

// The playfield in cells: x 0..w left→right, z 0..h top→bottom; up to 16 towers about 3 cells apart.
// Tall for a phone held upright; a level's island and the camera fit its towers, so small levels sit closer.
export const BOARD = { w: 9, h: 16 };

export const TYPES = ['war', 'elf', 'dwarf'];
export const UNIT = { war: { atk: 1, hp: 1 }, elf: { atk: 1, hp: 1 }, dwarf: { atk: 1, hp: 2 } };
export const PRODUCES = { war: 'war', elf: 'elf', forge: 'dwarf', fort: 'war' };
export const TICK = { war: [1.5, 1, 0.5], elf: [2, 1.5, 1], forge: [2, 1.5, 1], fort: [1.5, 1, 0.5] };
export const CAP = [30, 40, 50];
export const UPGRADE_COST = [10, 20];
// Watchtower (fort): shoots squads of anyone else (a neutral one: everybody) passing within range.
// Once captured it shoots for its new owner and grows warriors. Its range grows with its level (TUNE.fortRange/fortStep).
export const FORT = { period: 2, dmg: 1 };
export const fortRange = (s, t) => TUNE.fortRange + TUNE.fortStep * (t.lvl - 1) + (t.owner === 'n' ? 0 : bonusOf(s, t.owner).range);
const DAMAGE_ORDER = ['dwarf', 'war', 'elf']; // tanks stand in front and take hits first
const EPS = 1e-9;
const MERGE_GAP = 0.35; // cells

export const emptyUnits = () => ({ war: 0, elf: 0, dwarf: 0 });
export const total = u => u.war + u.elf + u.dwarf;
export const cloneUnits = u => ({ war: u.war, elf: u.elf, dwarf: u.dwarf });
export const defaultBonus = () => ({ atk: { war: 1, elf: 1, dwarf: 1 }, towerHp: 1, range: 0, speed: 1, upgrade: 1 });

function toUnits(spec, type) {
  if (typeof spec === 'number') return { ...emptyUnits(), [PRODUCES[type]]: spec };
  return { ...emptyUnits(), ...spec };
}

export function createGame(level, opts = {}) {
  const towers = level.towers.map((t, i) => ({
    id: i, x: t.x, z: t.z, owner: t.o, type: t.type || 'war', lvl: t.lvl || 1,
    units: toUnits(t.u ?? 0, t.type || 'war'), acc: 0, carry: 0, shoot: 0, melt: 0, build: null,
  }));
  // M14: a road is [a, b] or [a, b, kind]: 'forest' (elves faster), 'pass' (only dwarves keep their pace),
  // 'bridge' (one squad at a time)
  const roads = level.roads.map(([a, b, kind], i) => ({
    id: i, a, b, kind: kind || null, len: Math.hypot(towers[a].x - towers[b].x, towers[a].z - towers[b].z),
  }));
  for (const t of towers) t.roads = roads.filter(r => r.a === t.id || r.b === t.id).map(r => r.id);
  const owners = [...new Set(towers.map(t => t.owner).filter(o => o !== 'n'))];
  const bonus = {};
  for (const o of [...owners, 'n']) bonus[o] = { ...defaultBonus(), ...(opts.bonus?.[o] || {}) };
  const s = {
    time: 0, towers, roads, squads: [], nextId: 1, events: [], result: null,
    player: 'p', owners, bonus, lost: 0, // lost: own towers taken by anyone (M10: the third star)
    night: !!level.night, // M15: fog of war for everybody
    weather: level.weather || null, // M17 'snow', M18 'drought', M20 'storm', or none
    // M19: a volcano at the edge of the field: `next` is when it rumbles and marks its targets, `mark` the stones in flight
    volcano: level.volcano ? { x: level.volcano.x, z: level.volcano.z, next: TUNE.volcanoEvery - TUNE.volcanoWarn, mark: null } : null,
    // M20: the thundercloud over a squad, when the next one gathers (hidden: the gap is random) and the last bolt (seen by all)
    cloud: null, boltNext: TUNE.stormEvery - TUNE.stormWarn, boltLast: 0,
    moon: !!level.moon, // M21: the blood moon rises for the last moonLen seconds of every moonEvery
    seed: [...String(level.id ?? 'map')].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7), // M19/M20: the field's dice
  };
  if (s.weather === 'storm') s.boltNext = boltGap(s) - TUNE.stormWarn;
  return s;
}
// M20: the gap before the next bolt: stormEvery × (1 ± stormJitter), thrown on the field's dice
const boltGap = s => TUNE.stormEvery * (1 + TUNE.stormJitter * (2 * roll(s) - 1));

// M19/M20: the volcano and the storm throw the game's own seeded dice, so the same map plays out the same way
export function roll(s) {
  s.seed = (s.seed + 0x6D2B79F5) | 0;
  let t = Math.imul(s.seed ^ s.seed >>> 15, 1 | s.seed);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
}

// M17/M18: a snowy or a dry map comes in waves when its off-time > 0: on seconds of weather, then off seconds of clear
// sky, starting with the weather; off 0 = all the time. A storm (M20) never stops: its bolts keep their own rhythm.
const WAVES = { snow: ['snowOn', 'snowOff'], drought: ['heatOn', 'heatOff'] };
function waveOn(s, t) {
  const w = WAVES[s.weather];
  if (!w) return false;
  const on = TUNE[w[0]], off = TUNE[w[1]];
  return off <= 0 || t % (on + off) < on;
}
export const snowing = (s, t = s.time) => s.weather === 'snow' && waveOn(s, t);
export const parched = (s, t = s.time) => s.weather === 'drought' && waveOn(s, t);
// seconds until the snow or the heat starts or stops (Infinity when it never changes)
export function weatherLeft(s) {
  const w = WAVES[s.weather];
  if (!w || TUNE[w[1]] <= 0) return Infinity;
  const on = TUNE[w[0]], off = TUNE[w[1]], c = s.time % (on + off);
  return c < on ? on - c : on + off - c;
}
// M21: the blood moon is up for the last moonLen seconds of every moonEvery
export const bloodMoon = (s, t = s.time) => s.moon && t % TUNE.moonEvery >= TUNE.moonEvery - TUNE.moonLen;
// seconds until the blood moon rises or sets
export function moonLeft(s) {
  const c = s.time % TUNE.moonEvery, rise = TUNE.moonEvery - TUNE.moonLen;
  return c < rise ? rise - c : TUNE.moonEvery - c;
}
// M18 + M21: a kind's blow now: in a drought a dwarf hits ×heatDwarf; under the blood moon everybody ×moonAtk
export function atkMul(s, type) {
  let m = bloodMoon(s) ? TUNE.moonAtk : 1;
  if (type === 'dwarf' && parched(s)) m *= TUNE.heatDwarf;
  return m;
}
// M18 + M21: an elf volley's damage now: half in a drought, ×moonAtk under the blood moon
export const arrowMul = s => (parched(s) ? TUNE.heatElf : 1) * (bloodMoon(s) ? TUNE.moonAtk : 1);
// M07 + M17: how far a squad's elves shoot: the base reach and the hero's bonus, a quarter shorter in a blizzard
export const elfReach = (s, owner) => (TUNE.elfRange + bonusOf(s, owner).range) * (snowing(s) ? TUNE.snowElf : 1);

// M19/M20: takes n bodies off a group, the most numerous kind first (a stone or a bolt does not pick a kind)
export function cut(units, n) {
  for (; n > 0 && total(units); n--) {
    let k = 'war';
    for (const t of TYPES) if (units[t] > units[k]) k = t;
    units[k]--;
  }
}

// M15: on a night map an owner sees only near its own towers and its own squads on the move; in the first
// TUNE.nightFall seconds the dusk still shows the whole map. A day map is seen everywhere.
export function sees(s, owner, x, z) {
  if (!s.night || s.time < TUNE.nightFall) return true;
  for (const t of s.towers) if (t.owner === owner && Math.hypot(t.x - x, t.z - z) <= TUNE.nightTower) return true;
  for (const q of s.squads) if (q.owner === owner) {
    const p = squadPos(s, q);
    if (Math.hypot(p.x - x, p.z - z) <= TUNE.nightSquad) return true;
  }
  return false;
}

export const otherEnd = (road, towerId) => road.a === towerId ? road.b : road.a;
export const bonusOf = (s, owner) => s.bonus[owner] || (s.bonus[owner] = defaultBonus());

// Takes n units out of `units`: foreign types first, then the tower's own type.
export function takeUnits(units, n, ownType) {
  const out = emptyUnits();
  const order = TYPES.filter(t => t !== ownType).concat(ownType);
  for (const t of order) {
    const k = Math.min(units[t], n);
    units[t] -= k; out[t] += k; n -= k;
    if (!n) break;
  }
  return out;
}

export function canSend(s, towerId, owner) {
  const t = s.towers[towerId];
  return !s.result && t.owner === owner && total(t.units) >= 2;
}

const sendCount = t => Math.max(1, Math.floor(total(t.units) * TUNE.sendShare + 1e-9));
// the units one swipe from this tower would take (M14: the route depends on who walks it)
export const sendUnits = (s, towerId) => { const t = s.towers[towerId]; return takeUnits(cloneUnits(t.units), sendCount(t), PRODUCES[t.type]); };

export function send(s, towerId, roadId, owner) {
  if (!canSend(s, towerId, owner)) return null;
  const t = s.towers[towerId], road = s.roads[roadId];
  if (!t.roads.includes(roadId)) return null;
  const units = takeUnits(t.units, sendCount(t), PRODUCES[t.type]);
  const sq = { id: s.nextId++, owner, road: roadId, from: towerId, to: otherEnd(road, towerId), s: 0, units, carry: 0, shoot: TUNE.elfPeriod };
  s.squads.push(sq);
  s.events.push({ type: 'send', squad: sq.id, tower: towerId });
  return sq;
}

// Fastest way from tower `from` to tower `to` for these units (M14: by time, so elves take the forest path and
// dwarves the pass; on plain roads that is the shortest way). Units may pass only through towers of their own
// owner; the target itself can be anyone's. Returns road ids, or null.
export function route(s, from, to, owner, units = sendUnits(s, from)) {
  if (from === to) return null;
  const dist = new Map([[from, 0]]), prev = new Map(), done = new Set();
  for (;;) {
    let cur = -1, cd = Infinity;
    for (const [id, d] of dist) if (!done.has(id) && d < cd) { cd = d; cur = id; }
    if (cur < 0) return null;
    if (cur === to) break;
    done.add(cur);
    if (cur !== from && s.towers[cur].owner !== owner) continue; // can't walk through foreign towers
    for (const r of s.towers[cur].roads) {
      const o = otherEnd(s.roads[r], cur), d = cd + travelTime(s, r, owner, units);
      if (d < (dist.get(o) ?? Infinity)) { dist.set(o, d); prev.set(o, r); }
    }
  }
  const path = [];
  for (let id = to; id !== from; id = otherEnd(s.roads[prev.get(id)], id)) path.unshift(prev.get(id));
  return path;
}

// Swipe to any tower: half the units go along the route, passing through own towers.
export function sendTo(s, towerId, targetId, owner) {
  const path = route(s, towerId, targetId, owner);
  if (!path) return null;
  const sq = send(s, towerId, path[0], owner);
  if (sq) sq.path = path.slice(1);
  return sq;
}

export function upgradeCost(s, tower) {
  if (tower.lvl >= 3) return Infinity;
  return Math.ceil(UPGRADE_COST[tower.lvl - 1] * bonusOf(s, tower.owner).upgrade - EPS);
}

// M04: seconds of scaffolding before a tower of level `lvl` becomes lvl + 1 (0 = at once)
export const buildTime = lvl => lvl === 1 ? TUNE.build2 : TUNE.build3;

// Pays the units now; the tower then stands in scaffolding (no growth) and only after buildTime rises a
// level. Captured before that, the payment is lost.
export function upgrade(s, towerId, owner) {
  const t = s.towers[towerId];
  if (s.result || t.owner !== owner || t.build) return false;
  const cost = upgradeCost(s, t);
  if (total(t.units) < cost) return false;
  takeUnits(t.units, cost, PRODUCES[t.type]);
  const time = buildTime(t.lvl);
  if (time > 0) {
    t.build = { left: time, time, cost };
    s.events.push({ type: 'build', tower: towerId });
  } else {
    t.lvl++;
    s.events.push({ type: 'upgrade', tower: towerId });
  }
  return true;
}

// Damage to a group of units; fractional damage carries over. Returns the new carry.
export function applyDamage(units, dmg, carry, hpMul = 1) {
  let pool = dmg + carry;
  for (const t of DAMAGE_ORDER) {
    if (!units[t]) continue;
    const hp = UNIT[t].hp * hpMul;
    const k = Math.min(units[t], Math.floor(pool / hp + EPS));
    units[t] -= k; pool -= k * hp;
    if (units[t]) return Math.max(0, pool);
  }
  return 0; // everybody died: leftover damage is lost
}

const frontAtk = (u, bonus, mul) => { for (const t of DAMAGE_ORDER) if (u[t]) return UNIT[t].atk * bonus.atk[t] * (mul ? mul(t) : 1); return 0; };

// One exchange: the front unit of each side strikes the other side's front unit at the same moment
// (dwarves stand in front, elves at the back); damage short of a kill carries over. So 1-HP units trade
// one for one and a dwarf (2 HP) stands for two. Sides: { units, carry, hpMul, bonus, mul? } (mutated);
// mul(kind): the weather's blow multiplier (M18 drought, M21 blood moon), see atkMul.
export function exchange(A, B) {
  const dA = frontAtk(A.units, A.bonus, A.mul), dB = frontAtk(B.units, B.bonus, B.mul);
  B.carry = applyDamage(B.units, dA, B.carry, B.hpMul);
  A.carry = applyDamage(A.units, dB, A.carry, A.hpMul);
}

// Fight to the end at once (squads meeting on a road, the AI's forecasts, a storm with assault 0).
export function battle(A, B) {
  for (let i = 0; i < 100000 && total(A.units) && total(B.units); i++) exchange(A, B);
}

export function squadPos(s, sq) {
  const r = s.roads[sq.road], A = s.towers[sq.from], B = s.towers[sq.to];
  const k = Math.min(1, sq.s / r.len);
  return { x: A.x + (B.x - A.x) * k, z: A.z + (B.z - A.z) * k };
}
// position along the road measured from road.a
const roadU = (s, sq) => s.roads[sq.road].a === sq.from ? sq.s : s.roads[sq.road].len - sq.s;

// Pace of one kind of unit on a road, × TUNE.speed. M06: dwarves are slow. M14: on a forest path elves are faster,
// on a pass everyone but the dwarves is slower. M17: in the snow dwarves are slower still.
export function pace(s, type, roadId) {
  const kind = roadId == null ? null : s.roads[roadId].kind;
  let v = type === 'dwarf' ? TUNE.dwarfSpeed : 1;
  if (kind === 'forest' && type === 'elf') v *= TUNE.forestElf;
  if (kind === 'pass' && type !== 'dwarf') v *= TUNE.passSlow;
  if (type === 'dwarf' && snowing(s)) v *= TUNE.snowDwarf;
  return v;
}

// A squad walks at the pace of its slowest kind (M06: with any dwarf in it, at the dwarves' pace)
export function squadSpeed(s, owner, units, roadId = null) {
  let v = Infinity;
  for (const k of TYPES) if (units?.[k]) v = Math.min(v, pace(s, k, roadId));
  if (v === Infinity) v = pace(s, 'war', roadId);
  return TUNE.speed * bonusOf(s, owner).speed * v;
}

export function travelTime(s, roadId, owner, units) {
  return s.roads[roadId].len / squadSpeed(s, owner, units, roadId);
}

// M14: a bridge takes one squad at a time. Its planks span the middle of the road (BRIDGE.span cells, at least
// BRIDGE.min from each tower): a squad comes up to the entry and waits there while another squad is on the planks
// (one storming the far gate is off them).
const BRIDGE = { span: 1.7, min: 0.45 };
export const bridgeIn = road => Math.max(BRIDGE.min, (road.len - BRIDGE.span) / 2);
const onPlanks = (s, q) => {
  const r = s.roads[q.road], e = bridgeIn(r);
  return q.storm === undefined && q.s > e + EPS && q.s < r.len - e;
};

export function step(s, dt) {
  if (s.result) return;
  s.time += dt;
  const mul = k => atkMul(s, k); // M18/M21: the weather's blow in every fight of this step

  // 1. growth up to the cap; a garrison pushed above it by reinforcements melts back (no hoarding)
  for (const t of s.towers) {
    if (t.owner === 'n') continue;
    if (t.build && (t.build.left -= dt) <= 0) { // M04: the scaffolding comes down, the tower is a level higher
      t.build = null; t.lvl++; t.acc = 0;
      s.events.push({ type: 'upgrade', tower: t.id });
    }
    const cap = CAP[t.lvl - 1];
    if (total(t.units) > cap) {
      t.acc = 0;
      t.melt += dt * TUNE.melt;
      while (t.melt >= 1 && total(t.units) > cap) {
        t.melt -= 1;
        takeUnits(t.units, 1, PRODUCES[t.type]);
        s.events.push({ type: 'melt', tower: t.id });
      }
      continue;
    }
    t.melt = 0;
    if (t.build) { t.acc = 0; continue; } // in scaffolding: no growth
    const p = TICK[t.type][t.lvl - 1] / TUNE.growth;
    t.acc += dt;
    while (t.acc >= p) {
      t.acc -= p;
      if (total(t.units) < cap) {
        t.units[PRODUCES[t.type]]++;
        if (total(t.units) === cap) s.events.push({ type: 'full', tower: t.id });
      }
    }
  }

  // 2. movement (M14: at a bridge's entry a squad waits while another one is on the planks)
  for (const sq of s.squads) {
    const next = sq.s + squadSpeed(s, sq.owner, sq.units, sq.road) * dt, r = s.roads[sq.road], e = r.kind === 'bridge' ? bridgeIn(r) : 0;
    sq.wait = !!TUNE.bridgeOne && r.kind === 'bridge' && sq.s <= e + EPS && next > e
      && s.squads.some(o => o !== sq && o.road === sq.road && total(o.units) && onPlanks(s, o));
    sq.s = sq.wait ? e : next;
  }
  // squads of one owner walking the same way side by side become one (so the label shows the real size);
  // a fast squad that catches up with dwarves joins them and walks at their pace
  for (let i = 0; i < s.squads.length; i++) {
    const p = s.squads[i];
    for (let j = i + 1; j < s.squads.length; j++) {
      const q = s.squads[j];
      if (!total(q.units) || q.owner !== p.owner || q.road !== p.road || q.from !== p.from || Math.abs(q.s - p.s) > MERGE_GAP
        || String(q.path || []) !== String(p.path || [])) continue;
      for (const k of TYPES) p.units[k] += q.units[k];
      p.s = Math.min(p.s, q.s); p.carry = Math.max(p.carry, q.carry); p.shoot = Math.max(p.shoot, q.shoot);
      q.units = emptyUnits();
    }
  }
  s.squads = s.squads.filter(q => total(q.units));

  // 3. M07 «стрелки дорог»: elves shoot the nearest enemy squad in range, on the move or at a gate; a ready squad
  //    looses its volley as soon as one comes (so a squad meeting a wave strikes first). Arrows do not pierce tower
  //    walls: towers are taken at the gate (TUNE.elfTowers 1 = as before M07). Arrows hit the front: dwarves first.
  for (const sq of s.squads) {
    if (!sq.units.elf) continue;
    sq.shoot = Math.min(sq.shoot + dt, TUNE.elfPeriod);
    if (sq.shoot < TUNE.elfPeriod) continue;
    const b = bonusOf(s, sq.owner), p = squadPos(s, sq), range = elfReach(s, sq.owner);
    let best = null, bd = Infinity;
    for (const o of s.squads) {
      if (o.owner === sq.owner || !total(o.units)) continue;
      const q = squadPos(s, o), d = Math.hypot(q.x - p.x, q.z - p.z);
      if (d <= range && d < bd) { bd = d; best = { sq: o, pos: q }; }
    }
    if (!best && TUNE.elfTowers) for (const t of s.towers) {
      if (t.owner === sq.owner || t.owner === 'n' || !total(t.units)) continue;
      const d = Math.hypot(t.x - p.x, t.z - p.z);
      if (d <= range && d < bd) { bd = d; best = { tower: t, pos: { x: t.x, z: t.z } }; }
    }
    if (!best) continue;
    sq.shoot = 0;
    const dmg = sq.units.elf * TUNE.elfDmg * b.atk.elf * arrowMul(s), before = total((best.sq || best.tower).units);
    if (best.sq) best.sq.carry = applyDamage(best.sq.units, dmg, best.sq.carry, 1);
    else best.tower.carry = applyDamage(best.tower.units, dmg, best.tower.carry, bonusOf(s, best.tower.owner).towerHp);
    s.events.push({
      type: 'arrow', from: p, to: best.pos, owner: sq.owner, squad: sq.id, elves: sq.units.elf,
      target: best.sq?.id, tower: best.tower?.id, killed: before - total((best.sq || best.tower).units),
    });
  }

  // 3b. watchtowers shoot the nearest foreign squad in range (a ready tower fires as soon as one comes)
  for (const t of s.towers) {
    if (t.type !== 'fort') continue;
    t.shoot = Math.min(t.shoot + dt, FORT.period);
    if (t.shoot < FORT.period) continue;
    const range = fortRange(s, t);
    let best = null, bd = Infinity;
    for (const q of s.squads) {
      if (q.owner === t.owner || !total(q.units)) continue;
      const p = squadPos(s, q), d = Math.hypot(p.x - t.x, p.z - t.z);
      if (d <= range && d < bd) { bd = d; best = { q, p }; }
    }
    if (!best) continue;
    t.shoot = 0;
    best.q.carry = applyDamage(best.q.units, FORT.dmg * (bloodMoon(s) ? TUNE.moonAtk : 1), best.q.carry, 1);
    s.events.push({ type: 'arrow', from: { x: t.x, z: t.z }, to: best.p, owner: t.owner, fort: t.id });
  }

  // 4. squads of different owners meet on a road
  for (let i = 0; i < s.squads.length; i++) {
    const p = s.squads[i];
    if (!total(p.units)) continue;
    for (let j = i + 1; j < s.squads.length; j++) {
      const q = s.squads[j];
      if (q.road !== p.road || q.owner === p.owner || q.from === p.from || !total(q.units)) continue;
      const fwd = s.roads[p.road].a === p.from ? p : q, back = fwd === p ? q : p;
      if (roadU(s, fwd) + EPS < roadU(s, back)) continue;
      const A = { units: p.units, carry: p.carry, hpMul: 1, bonus: bonusOf(s, p.owner), mul };
      const B = { units: q.units, carry: q.carry, hpMul: 1, bonus: bonusOf(s, q.owner), mul };
      battle(A, B);
      p.carry = A.carry; q.carry = B.carry;
      s.events.push({ type: 'fight', pos: squadPos(s, total(p.units) ? p : q) });
      if (!total(p.units)) break;
    }
  }

  // 5. arrivals. Into an own tower: at once. At a foreign tower the squad storms the gate: TUNE.assault
  // exchanges per second (0: the whole fight at once), so the garrison's number runs down in front of
  // everyone while the tower keeps growing and its owner can still send help in time.
  for (const sq of s.squads) {
    if (!total(sq.units) || sq.s < s.roads[sq.road].len) continue;
    const t = s.towers[sq.to];
    if (t.owner === sq.owner && sq.path?.length) { // passing through an own tower: next road
      let took = 0;
      if (TUNE.relay > 0 && (took = Math.floor(total(t.units) * TUNE.relay + EPS))) { // M05 preset B: a relay takes a share along
        const u = takeUnits(t.units, took, PRODUCES[t.type]);
        for (const k of TYPES) sq.units[k] += u[k];
      }
      s.events.push({ type: 'pass', tower: t.id, squad: sq.id, took });
      sq.s -= s.roads[sq.road].len;
      sq.from = sq.to; sq.road = sq.path.shift(); sq.to = otherEnd(s.roads[sq.road], sq.from);
      if (s.roads[sq.road].kind === 'bridge') sq.s = Math.min(sq.s, bridgeIn(s.roads[sq.road])); // M14: it still queues at the entry
      delete sq.storm;
      continue;
    }
    if (t.owner === sq.owner) {
      for (const k of TYPES) t.units[k] += sq.units[k];
      sq.units = emptyUnits();
      continue;
    }
    sq.s = s.roads[sq.road].len; // stands at the gate
    if (sq.storm === undefined) { // the first exchange happens on contact
      sq.storm = 1;
      s.events.push({ type: 'fight', pos: { x: t.x, z: t.z }, tower: t.id });
    } else sq.storm += dt * TUNE.assault;
    const A = { units: sq.units, carry: sq.carry, hpMul: 1, bonus: bonusOf(s, sq.owner), mul };
    const D = { units: t.units, carry: t.carry, hpMul: bonusOf(s, t.owner).towerHp, bonus: bonusOf(s, t.owner), mul };
    if (TUNE.assault <= 0) battle(A, D);
    else for (; sq.storm >= 1 && total(A.units) && total(D.units); sq.storm--) {
      exchange(A, D);
      s.events.push({ type: 'hit', tower: t.id, squad: sq.id });
    }
    sq.carry = A.carry; t.carry = D.carry;
    if (!total(t.units) && total(sq.units)) {
      const prev = t.owner;
      if (t.build) s.events.push({ type: 'buildLost', tower: t.id, cost: t.build.cost, owner: prev }); // M04: the units paid are gone
      t.owner = sq.owner; t.units = cloneUnits(sq.units); t.acc = 0; t.carry = 0; t.lvl = 1; t.build = null; // a captured tower starts over at level 1
      sq.units = emptyUnits();
      if (prev === s.player) s.lost++;
      s.events.push({ type: 'capture', tower: t.id, from: prev, to: sq.owner });
    }
  }

  // 5b. the field itself strikes: M19 the volcano at the towers, M20 the lightning at the squads
  volcano(s);
  storm(s);

  // 6. cleanup + result
  s.squads = s.squads.filter(q => total(q.units));
  const alive = new Set();
  for (const t of s.towers) if (t.owner !== 'n') alive.add(t.owner);
  for (const q of s.squads) alive.add(q.owner);
  if (!alive.has(s.player)) s.result = 'lose';
  else if (alive.size === 1) s.result = 'win';
  if (s.result) s.events.push({ type: 'end', result: s.result });
}

// M19: the volcano's stones reach this tower: anywhere on the map while volcanoReach is 0 (the user's pick), else
// within volcanoReach cells of the crater
export const inReach = (v, t) => !TUNE.volcanoReach || Math.hypot(t.x - v.x, t.z - v.z) <= TUNE.volcanoReach;
// M19: the volcano rumbles every volcanoEvery seconds: 1..volcanoStones towers in reach (with more than volcanoLeft
// in them) get a red mark, and volcanoWarn seconds later the stones land: the garrison drops to volcanoLeft; the
// level, the owner and the scaffolding stay. Squads on the roads and at the gates are not hit.
function volcano(s) {
  const v = s.volcano;
  if (!v) return;
  if (!v.mark && s.time >= v.next) {
    const near = s.towers.filter(t => inReach(v, t) && total(t.units) > TUNE.volcanoLeft);
    const n = Math.min(near.length, 1 + Math.floor(roll(s) * TUNE.volcanoStones)), towers = [];
    for (let i = 0; i < n; i++) towers.push(near.splice(Math.floor(roll(s) * near.length), 1)[0].id);
    v.mark = { at: s.time + TUNE.volcanoWarn, towers };
    s.events.push({ type: 'rumble', towers, at: v.mark.at });
  }
  if (v.mark && s.time >= v.mark.at) {
    for (const id of v.mark.towers) {
      const t = s.towers[id], before = total(t.units);
      cut(t.units, before - TUNE.volcanoLeft); t.carry = 0;
      s.events.push({ type: 'stone', tower: id, killed: before - total(t.units), owner: t.owner });
    }
    s.events.push({ type: 'erupt', towers: v.mark.towers });
    v.next = v.mark.at + TUNE.volcanoEvery - TUNE.volcanoWarn; v.mark = null;
  }
}

// M20: about every stormEvery seconds (± stormJitter, nobody knows when exactly) a thundercloud gathers over a random squad on the move with at least 2 in it (preset B:
// the biggest one) and follows it; stormWarn seconds later the bolt kills stormHit of it, rounded up. A squad that got
// home or was wiped out meanwhile leaves the bolt to the ground; with nobody on the roads it strikes a road anyway.
function storm(s) {
  if (s.weather !== 'storm') return;
  if (!s.cloud && s.time >= s.boltNext) {
    const live = s.squads.filter(q => total(q.units) >= 2);
    let q = null, p;
    if (live.length) q = TUNE.stormBig ? live.reduce((a, b) => total(b.units) > total(a.units) ? b : a) : live[Math.floor(roll(s) * live.length)];
    if (q) p = squadPos(s, q);
    else {
      const r = s.roads[Math.floor(roll(s) * s.roads.length)], a = s.towers[r.a], b = s.towers[r.b], k = 0.25 + roll(s) * 0.5;
      p = { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k };
    }
    s.cloud = { squad: q ? q.id : null, x: p.x, z: p.z, at: s.time + TUNE.stormWarn };
    s.events.push({ type: 'cloud', squad: s.cloud.squad });
  }
  const c = s.cloud;
  if (!c) return;
  const q = c.squad !== null && s.squads.find(o => o.id === c.squad && total(o.units));
  if (q) Object.assign(c, squadPos(s, q));
  if (s.time < c.at) return;
  let killed = 0;
  if (q) {
    const before = total(q.units);
    cut(q.units, Math.ceil(before * TUNE.stormHit - EPS));
    killed = before - total(q.units);
  }
  s.events.push({ type: 'bolt', x: c.x, z: c.z, killed, squad: q ? q.id : null, owner: q ? q.owner : null });
  s.boltLast = c.at; s.cloud = null;
  s.boltNext = c.at + boltGap(s) - TUNE.stormWarn;
}

// M10: the three stars of a level, each a goal the player sees during the fight.
export const parOf = level => Math.round(level.par * TUNE.parScale);
// Own towers the player may lose and keep the third star: grows with the map (up to 9 towers 1, 10–13 2, 14–16 3).
export const lossesOf = level => { const n = level.towers?.length || 0; return TUNE.starLosses + (n >= 10) + (n >= 14); };
export function starGoals(s, level) {
  return { win: s.result === 'win', fast: s.time <= parOf(level), safe: s.lost <= lossesOf(level) };
}
// 1 star for the win, +1 under the level's par time, +1 for at most lossesOf(level) own towers lost.
export function starsFor(s, level) {
  const g = starGoals(s, level);
  return g.win ? 1 + g.fast + g.safe : 0;
}
