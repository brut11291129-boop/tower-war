// Music per screen (src/music.js), picked on the listening board music-2 (decision #52). file: a seamless loop in
// assets/music/; gain: its loudness under the music volume slider. bed: a second loop under it (same fades);
// swords: far-off fighting behind the forest every `every` seconds (sfx.js distantFight), also on the music slider.
export const MUSIC = {
  // menu, level list, chapter end: a quiet lute, harp and wooden flute (ACE-Step M5_101) under a forest morning
  // full of birds (Bigsoundbank 1906 «Birds Waking #4», CC0) and a fight somewhere far away
  menu: {
    file: 'assets/music/menu.ogg', gain: 0.5,
    bed: { file: 'assets/music/forest.ogg', gain: 0.8 },
    swords: { every: [6, 12], gain: 1, f: ['clash_1', 'clash_2', 'clash_3', 'sword_1', 'sword_2', 'sword_3', 'shield_1', 'shield_2', 'shield_3'] },
  },
  // the fight: staccato strings, taiko and a low brass pad at one even loudness (ACE-Step B6_154, its steady
  // second half), so it never swells over the squads
  battle: { file: 'assets/music/battle.ogg', gain: 0.6 },
};
