// M18/M20/M21: the weather in the air, a screen layer over the 3D field like the blizzard (blizzard.js). Heat: warm
// glare from the sun's corner and dust motes that drift up; storm: slanted rain, a dark veil, lightning bolts and their
// flash; blood moon: a red moon in the corner and a crimson edge. The colour grade of each is in post.js (GRADE).
export const SKY = {
  motes: 70, glare: 0.34,                    // heat: dust motes on a 400 x 720 field, glare at the top-left corner
  drops: 260, rainVeil: 0.2, dropLen: [14, 26], dropSpeed: [900, 1300], slant: 0.22, // storm rain
  flash: 0.55, boltLife: 0.28,               // lightning: white flash at its start, seconds the bolt is drawn
  moonR: 22, vignette: 0.38,                 // blood moon: disc radius px, crimson edge
};
const rand = (a, b) => a + Math.random() * (b - a);

export class Sky {
  constructor(under) {
    const c = this.cv = document.createElement('canvas');
    c.className = 'sky'; c.style.display = 'none';
    under.after(c);
    this.ctx = c.getContext('2d');
    this.w = this.h = 0; this.dpr = 1; this.time = 0;
    this.motes = []; this.drops = []; this.bolts = []; this.fl = 0;
  }

  resize(w, h) {
    if (w === this.w && h === this.h) return;
    this.dpr = Math.min(devicePixelRatio, 2); this.w = w; this.h = h;
    this.cv.width = Math.round(w * this.dpr); this.cv.height = Math.round(h * this.dpr);
    const k = Math.min(2, w * h / (400 * 720));
    this.motes = Array.from({ length: Math.round(SKY.motes * k) }, () => ({ x: rand(0, w), y: rand(0, h), r: rand(0.8, 2.2), v: rand(8, 22), ph: rand(0, 6.28) }));
    this.drops = Array.from({ length: Math.round(SKY.drops * k) }, () => ({ x: rand(-40, w + 40), y: rand(-40, h), l: rand(...SKY.dropLen), v: rand(...SKY.dropSpeed) }));
  }

  reset() { this.bolts = []; this.fl = 0; this.cv.style.display = 'none'; }

  // a lightning bolt from (ax, ay) down to (bx, by), screen px: a jagged main stroke and a couple of forks
  bolt(ax, ay, bx, by) {
    const path = (x0, y0, x1, y1, n, jit) => {
      const p = [[x0, y0]];
      for (let i = 1; i < n; i++) { const k = i / n; p.push([x0 + (x1 - x0) * k + rand(-jit, jit), y0 + (y1 - y0) * k + rand(-jit, jit) * 0.4]); }
      p.push([x1, y1]); return p;
    };
    const main = path(ax, ay, bx, by, 9, 16), forks = [];
    for (const i of [3, 5]) {
      const [x, y] = main[i];
      forks.push(path(x, y, x + rand(-50, 50), y + rand(30, 70), 4, 9));
    }
    this.bolts.push({ main, forks, t: 0 });
    this.fl = 1;
  }

  // k: { heat, rain, moon } 0..1 (already eased by the view)
  step(dt, k) {
    const shown = this.w > 0 && (k.heat > 0.01 || k.rain > 0.01 || k.moon > 0.01 || this.bolts.length || this.fl > 0.01);
    this.cv.style.display = shown ? 'block' : 'none';
    if (!shown) return;
    this.time += dt;
    const { w, h } = this, c = this.ctx;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); c.clearRect(0, 0, w, h);

    if (k.heat > 0.01) { // glare from the top-left corner, where the sun stands, and dust floating up
      const g = c.createRadialGradient(0, 0, 0, 0, 0, Math.hypot(w, h) * 0.75);
      g.addColorStop(0, `rgba(255,236,170,${SKY.glare * k.heat})`); g.addColorStop(1, 'rgba(255,214,140,0)');
      c.fillStyle = g; c.fillRect(0, 0, w, h);
      c.fillStyle = '#fff1c8';
      for (const m of this.motes) {
        m.y -= m.v * dt; m.x += Math.sin(this.time * 0.8 + m.ph) * 6 * dt + 4 * dt;
        if (m.y < -4) { m.y = h + 4; m.x = rand(0, w); }
        if (m.x > w + 4) m.x -= w + 8;
        c.globalAlpha = k.heat * (0.25 + 0.25 * Math.sin(this.time * 2 + m.ph));
        c.beginPath(); c.arc(m.x, m.y, m.r, 0, 6.3); c.fill();
      }
      c.globalAlpha = 1;
    }

    if (k.rain > 0.01) { // a dark veil and the rain on a slant
      c.fillStyle = `rgba(16,22,38,${SKY.rainVeil * k.rain})`; c.fillRect(0, 0, w, h);
      c.strokeStyle = '#c9d6ea'; c.lineWidth = 1.2; c.globalAlpha = 0.45 * k.rain; c.beginPath();
      for (const d of this.drops) {
        d.y += d.v * dt; d.x -= d.v * SKY.slant * dt;
        if (d.y > h + 30) { d.y = rand(-60, -10); d.x = rand(0, w + 120); }
        if (d.x < -40) d.x += w + 80;
        c.moveTo(d.x, d.y); c.lineTo(d.x + d.l * SKY.slant, d.y - d.l);
      }
      c.stroke(); c.globalAlpha = 1;
    }

    if (this.fl > 0.01) { // the flash of a strike lights the whole field for a moment
      c.fillStyle = `rgba(236,242,255,${SKY.flash * this.fl * this.fl})`; c.fillRect(0, 0, w, h);
      this.fl = Math.max(0, this.fl - dt / 0.3);
    }
    for (const b of this.bolts) {
      b.t += dt;
      const a = b.t < 0.06 ? 1 : b.t < 0.1 ? 0.35 : b.t < 0.16 ? 1 : Math.max(0, 1 - (b.t - 0.16) / (SKY.boltLife - 0.16)); // it flickers
      const line = (p, wd) => { c.beginPath(); p.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.lineWidth = wd; c.stroke(); };
      c.lineJoin = 'round'; c.lineCap = 'round';
      c.shadowColor = '#9fc2ff'; c.shadowBlur = 18; c.strokeStyle = `rgba(190,215,255,${0.7 * a})`;
      line(b.main, 6); b.forks.forEach(f => line(f, 3));
      c.shadowBlur = 0; c.strokeStyle = `rgba(255,255,255,${a})`;
      line(b.main, 2.2); b.forks.forEach(f => line(f, 1.2));
    }
    this.bolts = this.bolts.filter(b => b.t < SKY.boltLife);

    if (k.moon > 0.01) { // the crimson edge and the red moon in the top-right corner, rising a little as it comes
      const g = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.hypot(w, h) * 0.6);
      g.addColorStop(0, 'rgba(120,0,10,0)'); g.addColorStop(1, `rgba(150,8,18,${SKY.vignette * k.moon})`);
      c.fillStyle = g; c.fillRect(0, 0, w, h);
      const R = SKY.moonR, x = w - R - 26, y = R + 30 + (1 - k.moon) * 30, pulse = 1 + 0.04 * Math.sin(this.time * 2.4);
      c.globalAlpha = k.moon;
      c.shadowColor = '#ff3a24'; c.shadowBlur = 34 * pulse;
      const d = c.createRadialGradient(x - R * 0.35, y - R * 0.35, R * 0.1, x, y, R);
      d.addColorStop(0, '#ffc2a8'); d.addColorStop(0.55, '#e2462e'); d.addColorStop(1, '#8e1410');
      c.fillStyle = d; c.beginPath(); c.arc(x, y, R * pulse, 0, 6.3); c.fill();
      c.shadowBlur = 0; c.fillStyle = 'rgba(110,10,8,0.35)';
      for (const [dx, dy, r] of [[-6, 4, 5], [7, -5, 3.5], [4, 9, 2.6]]) { c.beginPath(); c.arc(x + dx, y + dy, r, 0, 6.3); c.fill(); }
      c.globalAlpha = 1;
    }
  }
}
