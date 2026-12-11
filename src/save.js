// Saved progress in localStorage. v — the schema version: the first saves (before the slice) had no v and
// only { stars }; parseSave turns any old or damaged save into the current shape without losing stars.
// v3: the 50-maps-a-chapter campaign renumbered the hand-made maps; moved = { old id: new id } carries their stars.
// v4: the chapters were cut to 15–35 maps (decision 74); MOVED_V4 carries the stars of the maps that stayed.
import { MOVED_V4 } from './data/moved.js';

export const SAVE_KEY = 'towerwar.v1';
export const SAVE_VERSION = 4;
export const DEFAULT_SETTINGS = { music: 0.6, sfx: 0.8 }; // volumes 0..1

export function parseSave(raw, moved = {}) {
  let d;
  try { d = JSON.parse(raw || '{}'); } catch { d = {}; }
  if (!d || typeof d !== 'object' || Array.isArray(d)) d = {};
  const stars = {}, v = Number.isInteger(d.v) ? d.v : 0;
  for (const [id, n] of Object.entries(d.stars || {})) {
    if (!Number.isInteger(n) || n < 1 || n > 3) continue;
    const to = v < 3 ? moved[id] || id : v < 4 ? MOVED_V4[id] : id; // a v3 map that was cut takes its stars with it
    if (to) stars[to] = n;
  }
  const settings = { ...DEFAULT_SETTINGS };
  for (const k in settings) {
    const s = d.settings?.[k];
    if (typeof s === 'number' && s >= 0 && s <= 1) settings[k] = s;
  }
  return { v: SAVE_VERSION, stars, settings };
}

export const saveText = save => JSON.stringify({ v: SAVE_VERSION, stars: save.stars, settings: save.settings });
