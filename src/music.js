// Background music: one track at a time (data/music.js), crossfading when the screen changes; a track may bring a
// second loop under it (the forest under the menu) and far-off sword fights. It goes quieter under the pause and
// the result screen. Before the first touch there is no audio context: main.js calls playMusic(musicWanted())
// right after unlockAudio().
import { audioOut, decodeFile, distantFight } from './sfx.js';
import { MUSIC } from './data/music.js';

const FADE = 1.5;
const bufs = new Map();
let cur = null, want = null, duck = 1, swordTimer = 0; // cur = { name, srcs, g }

const load = file => {
  if (!bufs.has(file)) bufs.set(file, decodeFile(file).catch(e => { bufs.delete(file); throw e; }));
  return bufs.get(file);
};
const rnd = ([a, b]) => a + Math.random() * (b - a);

function swords(spec) {
  clearTimeout(swordTimer);
  if (!spec) return;
  const next = () => { distantFight(spec); swordTimer = setTimeout(next, rnd(spec.every) * 1000); };
  swordTimer = setTimeout(next, rnd(spec.every) * 500); // the first fight comes sooner
}

export async function playMusic(name) {
  want = name;
  const a = audioOut();
  if (!a || cur?.name === name) return;
  const t = a.ctx.currentTime;
  if (cur) {
    const { srcs, g } = cur;
    g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + FADE);
    for (const s of srcs) s.stop(t + FADE + 0.05);
    cur = null;
  }
  swords(null);
  const M = MUSIC[name];
  if (!M) return;
  const layers = [M, M.bed].filter(Boolean);
  let got;
  try { got = await Promise.all(layers.map(L => load(L.file))); } catch { return; }
  if (want !== name || cur) return; // the screen changed while the files loaded
  const T = a.ctx.currentTime, g = a.ctx.createGain();
  g.gain.setValueAtTime(0, T); g.gain.linearRampToValueAtTime(duck, T + FADE);
  g.connect(a.bus);
  // the bed starts somewhere inside its loop, so the menu never opens on the same birdsong
  const srcs = layers.map((L, i) => {
    const s = a.ctx.createBufferSource(), lg = a.ctx.createGain();
    s.buffer = got[i]; s.loop = true; lg.gain.value = L.gain ?? 1;
    s.connect(lg).connect(g);
    s.start(T, L === M ? 0 : Math.random() * got[i].duration);
    return s;
  });
  cur = { name, srcs, g };
  swords(M.swords);
}

export function duckMusic(on) {
  duck = on ? 0.35 : 1;
  const a = audioOut();
  if (a && cur) cur.g.gain.setTargetAtTime(duck, a.ctx.currentTime, 0.25);
}
export const musicWanted = () => want;
