// M17: the blizzard («метель», the user: «снег идёт сильными рывками по диагонали»). A screen layer over the 3D
// field: the wind drives the snow on a slant and comes in jerks. In a gust the flakes stretch into long diagonal
// streaks, white curtains sweep across and a veil whitens the field; between gusts it still snows sideways.
// Purely a look: the dwarves' ×0.5 stays constant (TUNE.snowDwarf), so the fight is as readable as before.
export const BLIZ = {
  n: 800,                      // flakes on a 400 x 720 field, more on a bigger one
  calm: 0.32, gust: 1.3,       // wind along x, field heights per second: between gusts / added at the top of a gust
  fall: 0.3, gustFall: 0.6,    // fall, field heights per second / added in a gust
  wait: [1.2, 2.8], rise: 0.18, hold: [0.6, 1.5], fade: 0.9, // gust timing, s: quiet / jerk up / blow / die down
  blur: [0.01, 0.028],         // streak length = speed x blur: flakes between gusts, slashes in a gust
  veil: 0.3, curtain: 0.5,     // the white veil and the curtains at the top of a gust
};
// three depths: far flakes are thin, faint and slow, near ones thick and fast
const LAYERS = [{ z: 0.45, w: 1.1, a: 0.5, share: 0.5 }, { z: 0.75, w: 1.8, a: 0.75, share: 0.35 }, { z: 1.1, w: 2.8, a: 0.95, share: 0.15 }];
const rand = (a, b) => a + Math.random() * (b - a);

export class Blizzard {
  constructor(under) {
    const c = this.cv = document.createElement('canvas');
    c.className = 'blizzard'; c.style.display = 'none';
    under.after(c); // above the 3D field, under the tower labels and the hint
    this.ctx = c.getContext('2d');
    this.w = this.h = 0; this.dpr = 1; this.fl = []; this.cur = []; this.time = 0;
    this.k = 0; // how much it snows, 0..1: the blizzard comes and goes in 1.5 s
    this.g = 0; // the gust now, 0..1
    this.gs = { phase: 0, left: 1, dur: 1, peak: 1 }; // phases: 0 quiet, 1 jerk up, 2 blow, 3 die down
  }

  resize(w, h) {
    if (w === this.w && h === this.h) return;
    this.dpr = Math.min(devicePixelRatio, 2); this.w = w; this.h = h;
    this.cv.width = Math.round(w * this.dpr); this.cv.height = Math.round(h * this.dpr);
    const n = Math.round(BLIZ.n * Math.min(2, w * h / (400 * 720)));
    this.fl = [];
    // j: the flake's speed, v: its own fall, so the streaks are not parallel like rain
    LAYERS.forEach((l, L) => { for (let i = 0; i < n * l.share; i++) this.fl.push({ x: rand(-40, w + 40), y: rand(-40, h + 40), L, j: rand(0.8, 1.2), v: rand(0.7, 1.3), ph: rand(0, 6.28) }); });
    this.cur = [0, 1, 2].map(i => ({ x: rand(0, w), y: (i + 0.5) * h / 3, r: rand(0.35, 0.55) }));
  }

  reset(on) { this.k = on ? 1 : 0; this.g = 0; Object.assign(this.gs, { phase: 0, left: 0.8, dur: 0.8 }); this.cv.style.display = 'none'; }

  // the wind: quiet, then a sharp jerk up, a fluttering blow, a slower die-down
  wind(dt) {
    const s = this.gs;
    if ((s.left -= dt) <= 0) {
      s.phase = (s.phase + 1) % 4;
      s.dur = s.left = [rand(...BLIZ.wait), BLIZ.rise, rand(...BLIZ.hold), BLIZ.fade][s.phase];
      if (s.phase === 1) s.peak = rand(0.7, 1);
    }
    const f = 1 - Math.max(0, s.left) / s.dur, t = this.time;
    const env = [0, Math.sqrt(f), 0.86 + 0.14 * Math.sin(t * 17) * Math.sin(t * 5.3), (1 - f) * (1 - f)][s.phase];
    this.g = s.peak * env;
  }

  step(dt, on, night) {
    this.k += Math.max(-dt / 1.5, Math.min(dt / 1.5, (on ? 1 : 0) - this.k));
    const shown = this.k > 0.01 && this.w > 0;
    this.cv.style.display = shown ? 'block' : 'none';
    if (!shown || !dt) return;
    this.time += dt; this.wind(dt);
    const { w, h, g } = this, vx = h * (BLIZ.calm + BLIZ.gust * g), vy = h * (BLIZ.fall + BLIZ.gustFall * g), sway = (1 - g) * h * 0.06;
    for (const f of this.fl) {
      const z = LAYERS[f.L].z * f.j;
      f.x += (vx * z + Math.sin(this.time * 2.2 + f.ph) * sway) * dt; f.y += vy * z * f.v * dt;
      if (f.x > w + 40) f.x -= w + 80;
      if (f.y > h + 40) { f.y -= h + 80; f.x = rand(-40, w + 40); }
    }
    const c = this.ctx, a = this.k * (night ? 0.6 : 1), ang = Math.atan2(vy, vx);
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); c.clearRect(0, 0, w, h);
    // the veil and the curtains: white sheets of snow that sweep across with the gust
    if (g > 0.02) { c.fillStyle = `rgba(234,240,250,${BLIZ.veil * g * a})`; c.fillRect(0, 0, w, h); }
    for (const q of this.cur) {
      const R = q.r * h;
      q.x += vx * 1.2 * dt; q.y += vy * 0.6 * dt;
      if (q.x - R * 2.6 > w) { q.x = -R * 2.6; q.y = rand(0, h); }
      if (q.y - R > h) q.y = -R;
      if (g < 0.03) continue;
      c.save(); c.translate(q.x, q.y); c.rotate(ang); c.scale(2.6, 0.5);
      const gr = c.createRadialGradient(0, 0, 0, 0, 0, R);
      gr.addColorStop(0, `rgba(240,245,252,${BLIZ.curtain * g * a})`); gr.addColorStop(1, 'rgba(240,245,252,0)');
      c.fillStyle = gr; c.beginPath(); c.arc(0, 0, R, 0, 6.3); c.fill(); c.restore();
    }
    // the flakes: one stroke per depth; the streak points back along the wind, so a gust draws long slashes
    c.lineCap = 'round'; c.strokeStyle = night ? '#dbe4f5' : '#ffffff';
    const blur = BLIZ.blur[0] + (BLIZ.blur[1] - BLIZ.blur[0]) * g;
    LAYERS.forEach((l, L) => {
      const dx = vx * l.z * blur + 0.4, dy = vy * l.z * blur + 0.4;
      c.lineWidth = l.w; c.globalAlpha = l.a * a; c.beginPath();
      for (const f of this.fl) if (f.L === L) { c.moveTo(f.x, f.y); c.lineTo(f.x - dx * f.j, f.y - dy * f.j * f.v); }
      c.stroke();
    });
    c.globalAlpha = 1;
  }
}
