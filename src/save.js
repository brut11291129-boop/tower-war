// Saved progress in localStorage. v — the schema version: the first saves (before the slice) had no v and
// only { stars }; parseSave turns any old or damaged save into the current shape without losing stars.
// v3: the 50-maps-a-chapter campaign renumbered the hand-made maps; moved = { old id: new id } carries their stars.
export const SAVE_KEY = 'towerwar.v1';
export const SAVE_VERSION = 3;
export const DEFAULT_SETTINGS = { music: 0.6, sfx: 0.8 }; // volumes 0..1

export function parseSave(raw, moved = {}) {
  let d;
  try { d = JSON.parse(raw || '{}'); } catch { d = {}; }
  if (!d || typeof d !== 'object' || Array.isArray(d)) d = {};
  const stars = {}, old = !(d.v >= 3);
  for (const [id, n] of Object.entries(d.stars || {})) if (Number.isInteger(n) && n >= 1 && n <= 3) stars[old && moved[id] ? moved[id] : id] = n;
  const settings = { ...DEFAULT_SETTINGS };
  for (const k in settings) {
    const v = d.settings?.[k];
    if (typeof v === 'number' && v >= 0 && v <= 1) settings[k] = v;
  }
  return { v: SAVE_VERSION, stars, settings };
}

export const saveText = save => JSON.stringify({ v: SAVE_VERSION, stars: save.stars, settings: save.settings });
