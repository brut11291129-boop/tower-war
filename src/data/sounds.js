// Recordings each game event plays (assets/sfx/, all CC0 — see ASSETS.md). Picked by the user on the
// listening board (.studioigor/captures/tuning/SFX*.json): send C2, fight B1, build C, upgrade A2,
// collapse C with the same hall, full M2, win fanfare 4. The capture horn stays synthesized (sfx.js).
// layer: { f: clips, one at random ('file@start+len' is a slice), g: loudness 0..1, r: [rate lo, hi],
//          d: delay s, pan: random pan ±, w: stereo width 0..1, wet: stone hall 0..1 }
const SWORD = ['sword_1', 'sword_2', 'sword_3'];
const HAMMER = ['hammer_1', 'hammer_2', 'hammer_3'];
const SAW = ['0.36+0.34', '0.76+0.34', '1.18+0.34', '1.56+0.34', '2.0+0.34', '2.44+0.32', '2.8+0.38', '3.28+0.34', '3.74+0.36', '4.2+0.32'].map(s => 'saw@' + s);
const DRUM = 'drum';
const UPG = { w: 0.3, wet: 0.3 };

export const SOUNDS = {
  // a squad leaves: sword swing, a gust of air and a low hum under it; a big squad is louder
  send: [
    { f: SWORD, g: 0.42, r: [0.95, 1.08], w: 0.5, wet: 0.3 },
    { f: ['whoosh_1', 'whoosh_2', 'whoosh_3'], g: 0.3, r: [0.9, 1.05], wet: 0.25 },
    { f: SWORD, g: 0.22, r: [0.6, 0.66], wet: 0.3 },
  ],
  // squads clash on a road (k 1) or trade blows at a gate (k 0.75–1): steel and wooden shields from all sides
  fight: [{ f: ['clash_1', 'clash_2', 'clash_3', 'shield_1', 'shield_2', 'shield_3'], g: 0.32, r: [0.9, 1.1], pan: 0.6, wet: 0.3 }],
  // the player's tower is full: a soft bell ding (a microwave's), lowered and widened (round 3, M2)
  full: [{ f: ['ding'], g: 0.28, r: [0.78, 0.78], w: 0.3, wet: 0.3 }],
  // a level is won: a short brass fanfare (round 3, fanfare 4)
  win: [{ f: ['fanfare_win'], g: 0.32, wet: 0.2 }],
  // scaffolding, one tick every 0.45 s: the saw every tick, the hammer every other one on top (pat: B both, S saw, H hammer)
  build: {
    pat: 'BS',
    H: [{ f: HAMMER, g: 0.35, r: [0.92, 1.08], pan: 0.3, wet: 0.2 }],
    S: [{ f: SAW, g: 0.22, r: [0.95, 1.05], pan: 0.3, wet: 0.2 }],
  },
  // a level is done: two hammer blows, then a heavy thud with an anvil ring and a low drum
  upgrade: [
    { f: ['hammer_1'], g: 0.35, ...UPG },
    { f: ['hammer_2'], g: 0.35, d: 0.16, ...UPG },
    { f: ['slam'], g: 0.6, d: 0.42, ...UPG },
    { f: ['anvil'], g: 0.3, d: 0.42, wet: 0.4 },
    { f: [DRUM], g: 0.3, d: 0.42, wet: 0.2 },
  ],
  // phase 7, picked on the music board (music-2, decision #52). A button: a turned book page (Kenney RPG Audio, CC0).
  // A lost level: horn and cello (ACE-Step S4_171); a finished chapter: a new fanfare (S3_161). Both stings carry
  // their own hall tail, so no room; g brings them to about the loudness of the win fanfare.
  ui: [{ f: ['page_1', 'page_2', 'page_3'], g: 0.3, r: [0.95, 1.08] }],
  lose: [{ f: ['lose'], g: 0.42 }],
  chapter: [{ f: ['chapter'], g: 0.42 }],
  // the scaffolding falls (M04): beams crack, stones pour down
  collapse: [
    { f: ['wood_break_1', 'wood_break_2'], g: 0.55, wet: 0.3 },
    { f: ['rubble_1', 'rubble_2'], g: 0.5, d: 0.12, wet: 0.3 },
  ],
  // phase 8, weather (board sfx-wx, decision #66). The cloud makes no sound. A bolt: an electric crack, then the
  // first 3 s of a thunder roll (Bigsoundbank 3183) wide in the hall
  bolt: [
    { f: ['bolt_crack'], g: 0.32, wet: 0.25 },
    { f: ['thunder'], g: 0.38, d: 0.06, w: 0.3, wet: 0.35 },
  ],
  // the volcano marks a tower: the ground cracks, with the same hit slowed and lower under it
  quake: [
    { f: ['quake'], g: 0.45, wet: 0.4 },
    { f: ['quake'], g: 0.3, r: [0.6, 0.6], wet: 0.4 },
  ],
  // a stone lands on a tower: a heavy stone blow and rock breaking beside it
  stone: [
    { f: ['stone_hit'], g: 0.45, wet: 0.3 },
    { f: ['rock_break_1', 'rock_break_2', 'rock_break_3'], g: 0.4, d: 0.03, pan: 0.3, wet: 0.3 },
  ],
  // the blood moon rises: a war horn far away (OGA War Horns, 3 s slice)
  moon: [{ f: ['horn_moon'], g: 0.3, r: [0.9, 0.9], w: 0.3, wet: 0.5 }],
  // beds (one layer, looped 40 s / 38 s): cicadas at a hot noon while the heat lasts (Bigsoundbank 1779),
  // wind whistling while the blizzard blows (Bigsoundbank 0155)
  heat: [{ f: ['heat'], g: 0.14, wet: 0.1 }],
  snow: [{ f: ['wind'], g: 0.16, w: 0.4, wet: 0.1 }],
};
