// Feel parameters. Gyms change them live from a panel, so the code reads TUNE on every use and never
// copies a value at start. RANGE: [min, max, step] for the gym's sliders.
export const TUNE = {
  sendShare: 0.5,  // M01: share of the garrison one swipe sends (rounded down, at least 1)
  speed: 1,         // M01: squad speed, cells per second (2026-12-11 user: 2 → 1, «юниты идут слишком быстро»)
  swipeStart: 0.35, // M01: finger travel (cells) before a press becomes a swipe
  swipeAngle: 50,   // M01: max angle (°) between the swipe and a road when no tower is under the finger
  growth: 1,        // M02: growth speed multiplier over the TICK table in core.js (2 = twice as fast)
  melt: 1,          // M02: units per second a garrison above its cap loses back to the cap (0 = never)
  assault: 8,       // M03: exchanges per second when a squad storms a foreign tower (0 = the whole fight at once)
  build2: 2,        // M04: seconds a tower stands in scaffolding on its way to level 2 (0 = at once); PT-04 «слишком долго» at 3
  build3: 3,        // M04: the same on the way to level 3; was 5
  relay: 0,         // M05: share of an own tower's garrison a passing squad takes along (0 = passes untouched; gym preset B 0.5)
  dwarfSpeed: 0.7,  // M06: speed of a squad with any dwarf in it, × speed (the slow tank; gym preset B 1 = as before)
  elfDmg: 0.2,      // M07: damage per elf in one volley (PT-07: 0.4 → 0.2)
  elfRange: 3,      // M07: cells: an elf squad shoots enemy squads this close, the target's centre (PT-07: 2 → 3)
  elfPeriod: 1,     // M07: seconds between volleys; the first one flies as soon as an enemy comes in range
  elfTowers: 0,     // M07: 1 = arrows also hit enemy towers (gym preset B, as before M07); 0 = towers stand behind walls
  fortRange: 2,     // watchtower range at level 1, cells
  fortStep: 1,      // + range per tower level: 2 / 3 / 4 (user's pick, preset B; preset A 0.5: 2 / 2.5 / 3)
  parScale: 1,      // M10 (2026-12-11: every par re-measured at speed 1 on the cut campaign — levelgen.mjs pars): × every level's par time (the time star): below 1 stricter, above 1 softer
  starLosses: 1,    // M10: own towers the player may lose and still get the third star on a map of up to 9 towers
                    // (before M10: 0); +1 from 10 towers, +1 from 14 (core.js lossesOf, holism check: 3 on 16 towers)
  starHud: 1,       // M10: 1 = the stars are on screen during the fight; 0 = only on the result screen (gym preset B)
  nightTower: 2.6,  // M15: night maps: cells around its own towers an owner sees (the light of the windows)
  nightSquad: 1.4,  // M15: cells around its own squads on the move an owner sees (torches)
  nightFall: 3,     // M15: seconds of dusk at the start of a night map: the whole map is seen, then the dark falls
  forestElf: 1.6,   // M14: a forest path: elves' pace × this (a squad walks at the pace of its slowest kind)
  passSlow: 0.55,   // M14: a mountain pass: warriors' and elves' pace × this; dwarves keep theirs, so there they are the fastest
  bridgeOne: 1,     // M14: 1 = a bridge takes one squad at a time, the next waits at its entry; 0 = an ordinary road
  snowDwarf: 0.5,   // M17: snowfall: dwarves' pace × this (the user: «гномы будут идти в 2 раза медленнее»)
  snowElf: 0.75,    // M17: blizzard: elves' arrow reach × this (the user: «у эльфов на 25% понижается радиус атаки»)
  snowOn: 20,       // M17: seconds of a blizzard when it comes in waves
  snowOff: 20,      // M17: seconds of clear sky between blizzards (0 = it blows all the time, gym preset A); PT-13: «Волнами 20 / 20 с»
  heatDwarf: 1.5,   // M18: drought: a dwarf's blow × this (the user's pick «Жара: народы»)
  heatElf: 0.5,     // M18: drought: elves' volley damage × this
  heatOn: 20,       // M18: seconds of heat when it comes in waves, like the blizzard
  heatOff: 20,      // M18: seconds of cool between heat waves (0 = it burns all the time)
  volcanoEvery: 30, // M19: seconds between eruptions (the first stone lands at this time)
  volcanoWarn: 3,   // M19: seconds the red mark stands on a tower before the stone lands (the user's pick «С меткой за 3 с»)
  volcanoReach: 0,  // M19: cells from the crater the stones reach; 0 — any tower on the map (the user: «по всей карте»)
  volcanoStones: 2, // M19: at most this many stones per eruption (1..this, the dice decide)
  volcanoLeft: 1,   // M19: the garrison a stone leaves (the user: «опуская её до 1 единицы»)
  stormEvery: 7.5,  // M20: mean seconds between lightning strikes (2026-12-11 user: 15 → «от 6 до 9 секунд»)
  stormJitter: 0.2, // M20: each gap is stormEvery × (1 ± this) = 6..9 s, the dice decide (the user: «немножко случайностью»)
  stormWarn: 1,     // M20: seconds the cloud darkens over a squad before the bolt (2026-12-11 user: 2 → 1, «ускорь в 2 раза»)
  stormHit: 0.5,    // M20: share of the squad a bolt kills (rounded up)
  stormBig: 0,      // M20: 1 = the bolt picks the biggest squad on the move (gym preset B); 0 = a random one
  aiStorm: 1,       // M20: 1 = the normal and hard AIs read the sky: strike between the bolts, count a squad under the cloud as halved
  moonEvery: 60,    // M21: seconds in a blood-moon cycle; the moon rises for the last moonLen of each
  moonLen: 15,      // M21: seconds the blood moon lasts
  moonAtk: 1.5,     // M21: everybody's blow × this under the blood moon
};

// How every campaign map starts (levels.js prepare, decision 73): the field stretched over the board, one tower a
// side with `units` warriors, neutrals × neutralMul (at least neutralMin), the bigShare biggest of them big[0]..big[1] HP
export const START = { units: 20, neutralMul: 2.5, neutralMin: 6, bigShare: 0.35, big: [15, 20], box: { x: [1.35, 7.65], z: [-0.4, 16.4] } };

// title screen: bots fight on one of these maps behind the menu, a new map after a result or after maxTime seconds
export const ATTRACT = { maps: ['1-4', '2-2', '4-2', '6-2'], ai: 'normal', maxTime: 100, next: 3 };

export const RANGE = {
  sendShare: [0.25, 1, 0.05],
  speed: [0.5, 4, 0.1],
  swipeStart: [0.1, 1, 0.05],
  swipeAngle: [20, 80, 1],
  growth: [0.5, 2, 0.05],
  melt: [0, 3, 0.1],
  assault: [0, 20, 1],
  build2: [0, 10, 0.5],
  build3: [0, 12, 0.5],
  relay: [0, 1, 0.05],
  dwarfSpeed: [0.4, 1, 0.05],
  elfDmg: [0, 1, 0.05],
  elfRange: [1, 3.5, 0.25],
  elfPeriod: [0.5, 2, 0.1],
  elfTowers: [0, 1, 1],
  fortRange: [1, 3.5, 0.25],
  fortStep: [0, 1.5, 0.25],
  parScale: [0.5, 2, 0.05],
  starLosses: [0, 3, 1],
  starHud: [0, 1, 1],
  nightTower: [1.5, 4.5, 0.1],
  nightSquad: [0.5, 3, 0.1],
  nightFall: [0, 8, 0.5],
  forestElf: [1, 2.5, 0.05],
  passSlow: [0.3, 1, 0.05],
  bridgeOne: [0, 1, 1],
  snowDwarf: [0.25, 1, 0.05],
  snowElf: [0.5, 1, 0.05],
  snowOn: [5, 60, 5],
  snowOff: [0, 60, 5],
  heatDwarf: [1, 2.5, 0.05],
  heatElf: [0.1, 1, 0.05],
  heatOn: [5, 60, 5],
  heatOff: [0, 60, 5],
  volcanoEvery: [10, 90, 5],
  volcanoWarn: [0, 6, 0.5],
  volcanoReach: [0, 9, 0.5],
  volcanoStones: [1, 4, 1],
  volcanoLeft: [0, 5, 1],
  stormEvery: [5, 40, 1],
  stormJitter: [0, 0.9, 0.05],
  stormWarn: [0, 5, 0.5],
  stormHit: [0.1, 1, 0.05],
  stormBig: [0, 1, 1],
  aiStorm: [0, 1, 1],
  moonEvery: [20, 120, 5],
  moonLen: [5, 40, 1],
  moonAtk: [1, 2.5, 0.05],
};
