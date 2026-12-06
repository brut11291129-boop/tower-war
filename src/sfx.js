// Game sounds (Web Audio): CC0 recordings (data/sounds.js) through a sampler with a shared room
// (reverb) and stereo width; the procedural synth plays the capture horn and stands in while the
// files load. The browser lets audio start only after a user gesture, so main.js calls
// unlockAudio() and loadSounds() on the first touch.
import { SOUNDS } from './data/sounds.js';

let ctx = null, out = null, syn = null, noiseBuf = null, room = null, mus = null;
const last = {};
const vol = { sfx: 0.8, music: 0.6 }; // set from the settings before the first touch, applied when the context starts

export function unlockAudio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    // many hits at once (a storm) must not clip: a soft limiter on the master
    const lim = ctx.createDynamicsCompressor();
    lim.threshold.value = -8; lim.knee.value = 6; lim.ratio.value = 8; lim.attack.value = 0.003; lim.release.value = 0.15;
    lim.connect(ctx.destination);
    out = ctx.createGain(); out.gain.value = vol.sfx; out.connect(lim);
    mus = ctx.createGain(); mus.gain.value = vol.music; mus.connect(lim); // music bus (music.js)
    syn = ctx.createGain(); syn.gain.value = 0.7; syn.connect(out); // the synth was tuned at master 0.55
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    room = ctx.createConvolver(); room.buffer = roomIR(1.6); room.connect(out);
  }
  if (ctx.state === 'suspended' && !document.hidden) ctx.resume();
}
export function setVolume(v) { vol.sfx = v; if (out) out.gain.value = v; }
export function setMusicVolume(v) { vol.music = v; if (mus) mus.gain.setTargetAtTime(v, ctx.currentTime, 0.05); }
// the app goes to the background: everything falls silent (the browser keeps playing otherwise)
export function suspendAudio(yes) { if (ctx) (yes ? ctx.suspend() : ctx.resume()).catch(() => {}); }
export const audioOut = () => (ctx ? { ctx, bus: mus } : null);
export function decodeFile(url) { return fetch(url).then(r => r.arrayBuffer()).then(ab => ctx.decodeAudioData(ab)); }

// a stone hall: 1.6 s of darkened, decaying stereo noise (different per ear, so it sounds wide)
function roomIR(sec) {
  const sr = ctx.sampleRate, n = Math.floor(sr * sec), pre = Math.floor(sr * 0.015);
  const b = ctx.createBuffer(2, n, sr);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c); let lp = 0;
    for (let i = pre; i < n; i++) {
      const t = (i - pre) / sr;
      lp += 0.35 * (Math.random() * 2 - 1 - lp);
      d[i] = lp * Math.exp(-6.9 * t / (sec - 0.015)) * 1.6;
    }
  }
  return b;
}

// ---- sampler. A clip is 'file' or 'file@start+len' (a slice in seconds, faded out at its end);
// a file without an audio extension is .ogg. Silence at the start is trimmed and every clip is levelled
// to its peak, so a layer's g is the loudness it plays at.
let base = 'assets/sfx/';
export function setSfxBase(b) { base = b; }
const files = new Map(), clips = new Map();
function loadFile(name) {
  if (!files.has(name)) {
    files.set(name, fetch(base + (/\.(ogg|wav|m4a|mp3)$/i.test(name) ? name : name + '.ogg'))
      .then(r => r.arrayBuffer()).then(ab => ctx.decodeAudioData(ab)));
  }
  return files.get(name);
}
export function loadClip(id) {
  if (!clips.has(id)) {
    clips.set(id, (async () => {
      const [, name, a, len] = id.match(/^([^@]+)(?:@([\d.]+)\+([\d.]+))?$/);
      const buf = await loadFile(name), sr = buf.sampleRate, ch = [];
      for (let c = 0; c < buf.numberOfChannels; c++) ch.push(buf.getChannelData(c));
      const i0 = Math.floor((+a || 0) * sr), i1 = len ? Math.min(buf.length, i0 + Math.floor(len * sr)) : buf.length;
      const amp = i => { let m = 0; for (const d of ch) m = Math.max(m, Math.abs(d[i])); return m; };
      let peak = 0;
      for (let i = i0; i < i1; i++) peak = Math.max(peak, amp(i));
      let first = i0;
      while (first < i1 && amp(first) < peak * 0.05) first++;
      const start = Math.max(i0, first - sr * 0.005) / sr;
      return { buf, peak: peak || 1, start, len: i1 / sr - start, slice: !!len };
    })());
  }
  return clips.get(id);
}
const pick = a => a[(Math.random() * a.length) | 0];
const rnd = (lo, hi) => lo + Math.random() * (hi - lo);

// one source → gain (slices fade out) → panner → dry out, plus a send into the room
function voice(c, when, rate, gain, pan, wet) {
  const s = ctx.createBufferSource(), g = ctx.createGain(), p = ctx.createStereoPanner();
  s.buffer = c.buf; s.playbackRate.value = rate;
  const dur = c.len / rate;
  g.gain.setValueAtTime(gain, when);
  if (c.slice) { const f = Math.min(0.25, dur * 0.4); g.gain.setValueAtTime(gain, when + dur - f); g.gain.linearRampToValueAtTime(0, when + dur); }
  p.pan.value = Math.max(-1, Math.min(1, pan));
  s.connect(g).connect(p).connect(out);
  if (wet > 0) { const w = ctx.createGain(); w.gain.value = wet; p.connect(w).connect(room); }
  if (c.slice) s.start(when, c.start, c.len); else s.start(when, c.start);
}
// layer: { f: clips (one at random), g: peak 0..1, r: [rate lo, hi], d: delay s, pan: random pan ±,
//          w: stereo width 0..1 (a second voice in the other ear 12–18 ms later), wet: room 0..1 }
export async function playLayer(L, at = 0, k = 1) {
  if (!awake() || !L.f.length) return;
  const when = ctx.currentTime + at + (L.d || 0);
  const c = await loadClip(pick(L.f));
  const r = L.r ? rnd(L.r[0], L.r[1]) : 1, g = (L.g / c.peak) * k, pan = L.pan ? rnd(-L.pan, L.pan) : 0;
  const t = Math.max(when, ctx.currentTime);
  if (!L.w) { voice(c, t, r, g, pan, L.wet || 0); return; }
  voice(c, t, r, g * 0.75, pan - L.w, L.wet || 0);
  voice(c, t + rnd(0.012, 0.018), r * 1.012, g * 0.75, pan + L.w, L.wet || 0);
}

// ---- weather beds (M17 blizzard wind, M18 heat cicadas, M21 the blood moon): one long recording fades in while
// the weather is on and out when it ends, from a random spot in the file; it loops if the weather outlasts it.
// layer as above (g, r, w, wet); only the first rate of r is used.
const beds = {};
export async function bed(key, L, on, fade = 1.5) {
  if (!ctx) return;
  const b = beds[key], now = ctx.currentTime;
  if (!on) {
    if (!b) return;
    delete beds[key];
    if (b.g) { b.g.gain.cancelScheduledValues(now); b.g.gain.setValueAtTime(b.g.gain.value, now); b.g.gain.linearRampToValueAtTime(0, now + fade); b.s.stop(now + fade + 0.05); }
    return;
  }
  if (b || !awake() || !L.f.length) return;
  const slot = beds[key] = {};
  const c = await loadClip(pick(L.f));
  if (beds[key] !== slot || !awake()) { if (beds[key] === slot) delete beds[key]; return; }
  const t = ctx.currentTime, s = ctx.createBufferSource(), g = ctx.createGain(), w = L.w || 0;
  s.buffer = c.buf; s.loop = true; s.loopStart = c.start; s.loopEnd = c.start + c.len;
  s.playbackRate.value = L.r ? L.r[0] : 1;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(L.g / c.peak, t + fade);
  s.connect(g);
  const l = ctx.createStereoPanner(); l.pan.value = -w; g.connect(l).connect(out);
  if (w) { const d = ctx.createDelay(0.05), r = ctx.createStereoPanner(); d.delayTime.value = 0.015; r.pan.value = w; g.connect(d).connect(r).connect(out); }
  if (L.wet) { const x = ctx.createGain(); x.gain.value = L.wet; g.connect(x).connect(room); }
  s.start(t, c.start + Math.random() * Math.max(0, c.len - 25));
  slot.s = s; slot.g = g;
}
export const bedOn = key => !!beds[key];

// ---- a fight somewhere far behind the menu forest (music.js, data/music.js swords): 2–5 blows from one spot,
// muffled by distance and heard mostly through a big dark hall. It plays on the music bus, under the music slider.
let farBus = null, farHall = null;
export async function distantFight(spec) {
  if (!awake() || !spec.f.length) return;
  if (!farBus) {
    farBus = ctx.createGain(); farBus.connect(mus);
    const sr = ctx.sampleRate, n = Math.floor(sr * 2.8), pre = Math.floor(sr * 0.04), ir = ctx.createBuffer(2, n, sr);
    for (let c = 0; c < 2; c++) { // 2.8 s of decaying noise that grows darker in its tail
      const d = ir.getChannelData(c); let lp = 0;
      for (let i = pre; i < n; i++) { const t = (i - pre) / sr; lp += (0.5 - 0.35 * t / 2.8) * (Math.random() * 2 - 1 - lp); d[i] = lp * Math.exp(-6.9 * t / 2.8) * 1.4; }
    }
    farHall = ctx.createConvolver(); farHall.buffer = ir; farHall.connect(farBus);
  }
  farBus.gain.value = spec.gain ?? 1;
  const far = Math.random(), pan = rnd(-0.75, 0.75), n = 2 + ((Math.random() * 4) | 0);
  let t = ctx.currentTime + 0.05;
  for (let i = 0; i < n; i++) {
    const c = await loadClip(pick(spec.f));
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), p = ctx.createStereoPanner(), w = ctx.createGain();
    s.buffer = c.buf; s.playbackRate.value = rnd(0.82, 1.02);
    f.type = 'lowpass'; f.frequency.value = 2600 - 1300 * far; f.Q.value = 0.5;
    g.gain.value = (0.16 - 0.07 * far) * rnd(0.7, 1) / c.peak;
    p.pan.value = Math.max(-1, Math.min(1, pan + rnd(-0.12, 0.12)));
    w.gain.value = 0.9 + 0.6 * far; // farther = more hall, less direct sound
    s.connect(f).connect(g).connect(p);
    p.connect(farBus); p.connect(w).connect(farHall);
    s.start(Math.max(t, ctx.currentTime), c.start);
    t += rnd(0.22, 0.55);
  }
}

// quiet: the bot battle behind the title menu makes no sound (menu, result and chapter sounds still play)
let quiet = false;
export function setQuiet(q) { quiet = q; }
const awake = () => ctx && ctx.state === 'running';
const ready = () => awake() && !quiet;
// at most one sound of a kind per `gap` seconds (fights fire every combat round)
const throttle = (k, gap) => { const t = ctx.currentTime; if (last[k] && t - last[k] < gap) return true; last[k] = t; return false; };

// ---- the game's recordings: loaded on the first touch; until an event's clips are in, it uses the synth
const loaded = new Set();
let loading = false;
export function loadSounds() {
  if (!ctx || loading) return;
  loading = true;
  const ids = Object.values(SOUNDS).flatMap(v => (Array.isArray(v) ? v : [...v.H, ...v.S]).flatMap(L => L.f));
  for (const id of new Set(ids)) loadClip(id).then(() => loaded.add(id), () => {});
}
const has = Ls => Ls.every(L => L.f.every(id => loaded.has(id)));
function bank(Ls, k = 1) { if (!has(Ls)) return false; for (const L of Ls) playLayer(L, 0, k); return true; }
let tick = 0; // scaffolding rhythm position (SOUNDS.build.pat)

function envGain(t, attack, decay, peak) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  g.connect(syn);
  return g;
}
function tone(type, f0, f1, t, attack, decay, peak, filter = 0) {
  const o = ctx.createOscillator(), g = envGain(t, attack, decay, peak);
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(f1, t + attack + decay);
  if (filter) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = filter; o.connect(f).connect(g); } else o.connect(g);
  o.start(t); o.stop(t + attack + decay + 0.02);
}
function noise(t, attack, decay, peak, type, f0, f1, q = 1) {
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = envGain(t, attack, decay, peak);
  s.buffer = noiseBuf; f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + attack + decay);
  s.connect(f).connect(g);
  s.start(t, Math.random() * 0.5); s.stop(t + attack + decay + 0.02);
}

// every event: the recordings if loaded, else the old synth sound
export const SFX = {
  // a squad leaves; bigger squads sound heavier
  send(n = 5) {
    if (!ready() || throttle('send', 0.04)) return;
    const k = Math.min(1, n / 25);
    if (bank(SOUNDS.send, 0.8 + 0.2 * k)) return;
    const t = ctx.currentTime;
    noise(t, 0.012, 0.17 + 0.08 * k, 0.22 + 0.18 * k, 'bandpass', 1300, 380, 1.3);
    tone('sine', 170 - 50 * k, 70, t, 0.004, 0.13 + 0.05 * k, 0.45 + 0.2 * k);
  },
  // squads clash on a road
  fight() {
    if (!ready() || throttle('fight', 0.09) || bank(SOUNDS.fight)) return;
    const t = ctx.currentTime, f = 480 + Math.random() * 160;
    tone('triangle', f, f * 0.6, t, 0.002, 0.06, 0.16);
    noise(t, 0.001, 0.035, 0.08, 'highpass', 2500, 1800);
  },
  // one exchange at a stormed gate (several a second, so a little quieter and each one different)
  hit() {
    if (!ready() || throttle('hit', 0.07) || bank(SOUNDS.fight, 0.75 + Math.random() * 0.25)) return;
    const t = ctx.currentTime, f = 300 + Math.random() * 120;
    tone('triangle', f, f * 0.7, t, 0.002, 0.045, 0.1, 1800);
    noise(t, 0.001, 0.025, 0.04, 'bandpass', 1600, 900, 1.5);
  },
  // a tower changes hands: two horn notes, up for the player, down for a loss
  capture(mine) {
    if (!ready() || throttle('capture', 0.2)) return;
    const t = ctx.currentTime, [a, b] = mine ? [392, 523.25] : [329.6, 246.9];
    tone('sawtooth', a, a, t, 0.02, 0.16, 0.16, 1500);
    tone('sawtooth', b, b, t + 0.14, 0.02, 0.32, 0.18, 1500);
  },
  // the player's tower is full (growth stopped)
  full() {
    if (!ready() || throttle('full', 0.3) || bank(SOUNDS.full)) return;
    const t = ctx.currentTime;
    tone('triangle', 260, 200, t, 0.003, 0.09, 0.22, 1200);
    tone('triangle', 330, 250, t + 0.09, 0.003, 0.11, 0.2, 1200);
  },
  // one tick of work on the scaffolding (M04), every 0.45 s: saw and hammer in SOUNDS.build.pat rhythm
  hammer() {
    if (!ready() || throttle('hammer', 0.12)) return;
    const B = SOUNDS.build, k = 0.85 + Math.random() * 0.15;
    if (has(B.H) && has(B.S)) {
      const c = B.pat[tick++ % B.pat.length];
      if (c !== 'S') bank(B.H, k);
      if (c !== 'H') bank(B.S, k);
      return;
    }
    const t = ctx.currentTime, f = 1250 + Math.random() * 200;
    tone('triangle', f, f * 0.92, t, 0.001, 0.05, 0.07);
    tone('triangle', 210, 160, t, 0.002, 0.07, 0.14, 900);
  },
  // the scaffolding falls with the tower (M04: the units paid are lost)
  collapse() {
    if (!ready() || throttle('collapse', 0.3) || bank(SOUNDS.collapse)) return;
    const t = ctx.currentTime;
    noise(t, 0.01, 0.55, 0.3, 'lowpass', 1400, 160, 0.8);
    tone('sine', 120, 55, t, 0.005, 0.4, 0.3);
  },
  // the level is won (the result screen opens); recordings only
  win() {
    if (awake()) bank(SOUNDS.win);
  },
  // a menu, pause or result button; the level is lost; a chapter is finished — recordings only
  ui() { if (awake() && !throttle('ui', 0.06)) bank(SOUNDS.ui); },
  lose() { if (awake()) bank(SOUNDS.lose); },
  chapter() { if (awake()) bank(SOUNDS.chapter); },
  // weather (phase 8): a bolt strikes a squad (until the files are in: the old blow and clash)
  bolt() {
    if (!ready() || throttle('bolt', 0.3) || bank(SOUNDS.bolt)) return;
    SFX.hit(); SFX.fight();
  },
  // the volcano sets its mark; a stone lands on a tower (until loaded: the scaffolding collapse)
  quake() { if (ready() && !throttle('quake', 1)) bank(SOUNDS.quake); },
  stone() {
    if (!ready() || throttle('stone', 0.3) || bank(SOUNDS.stone)) return;
    SFX.collapse();
  },
  // the blood moon rises
  moon() { if (ready() && !throttle('moon', 5)) bank(SOUNDS.moon); },
  // every frame: the heat and blizzard beds follow the weather; off on pause, after the level and in the menu battle
  beds(heat, snow) {
    const on = ready();
    bed('heat', SOUNDS.heat[0], on && heat);
    bed('snow', SOUNDS.snow[0], on && snow);
  },
  // a tower grows a level
  upgrade() {
    if (!ready() || bank(SOUNDS.upgrade)) return;
    const t = ctx.currentTime;
    tone('sine', 784, 784, t, 0.005, 0.5, 0.2);
    tone('sine', 1174.7, 1174.7, t + 0.07, 0.005, 0.55, 0.14);
  },
};
