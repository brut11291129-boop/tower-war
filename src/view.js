// 3D view of a running game: builds the board from the state and mirrors it every frame.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeUnit, makeTower, makeArrow, makeInstanced, M, COLORS } from './models.js';
import { LOOK, U, makeStage, islandFor, makeRoad, VisMask, stylize } from './look.js';
import { Post } from './post.js';
import { Blizzard } from './blizzard.js';
import { Sky } from './sky.js';
import { WXLOOK, makeVolcano, makeCloud, makeMark, fireMat, sparkMat, stoneGeo, stoneMat } from './weatherfx.js';
import { total, squadPos, upgradeCost, PRODUCES, CAP, bonusOf, fortRange, BOARD, sees, snowing, parched, bloodMoon, moonLeft, weatherLeft, bridgeIn, elfReach } from './core.js';
import { TUNE } from './data/tuning.js';
import { mulberry } from './ai.js';
import { SFX } from './sfx.js';

const CX = BOARD.w / 2, CZ = BOARD.h / 2; // the board centre is the world origin
export const W = (x, z, y = 0) => new THREE.Vector3(x - CX, y, z - CZ);
const ICON = { war: '⚔', elf: '➶', dwarf: '⛨' };
const FORM = [[0, 0], [-0.21, -0.2], [0.21, -0.2], [-0.11, -0.41], [0.11, -0.41]];
const CAM = { elev: 55, fov: 30 };
// [kit name, count on the biggest island, share placed alone (not in a grove), fir groves only / round only / any]
const PROPS = [['SM_TreeRound', 12, 0.05, false], ['SM_TreeRound2', 10, 0.05, false], ['SM_TreeFir', 10, 0.05, true],
  ['SM_Bush', 10, 0.4], ['SM_Rock', 8, 0.6]];
const PUNCH = { tower: 0.18, size: 0.12, badge: 0.22 }; // send feedback: seconds, scale, badge seconds
const puffGeo = new THREE.IcosahedronGeometry(0.06, 1);
const TMPC = new THREE.Color();
const ease = x => 1 - (1 - x) * (1 - x);
// M17: the blizzard's ground drift («позёмка»): soft snow sprites that skim the island along the wind and lift in a
// gust; the snow in the air is the screen layer in blizzard.js
const DRIFT = { n: 700, size: 0.09, lift: 0.32, calm: 0.35, gust: 4.2 };
let snowMat = null;
const flakeMat = () => {
  if (snowMat) return snowMat;
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const g = c.getContext('2d'), gr = g.createRadialGradient(16, 16, 2, 16, 16, 15);
  gr.addColorStop(0, '#ffffffff'); gr.addColorStop(0.5, '#ffffffaa'); gr.addColorStop(1, '#ffffff00');
  g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
  return snowMat = new THREE.PointsMaterial({ map: new THREE.CanvasTexture(c), size: DRIFT.size, transparent: true, opacity: 0, depthWrite: false });
};

export class View {
  constructor(field, labels) {
    this.field = field; this.labels = labels;
    const r = this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(devicePixelRatio, 2));
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.0;
    r.outputColorSpace = THREE.SRGBColorSpace;
    field.prepend(r.domElement);
    this.sky = new Sky(r.domElement); // M18/M20/M21: heat, rain and lightning, the blood moon
    this.bliz = new Blizzard(r.domElement); // M17
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x1e2a48);
    this.camera = new THREE.PerspectiveCamera(CAM.fov, 1, 1, 120);
    // cool sky fill + one low warm sun (~35°) from the left and a little from the front, so the slab's earth side is lit
    this.hemi = new THREE.HemisphereLight(0xcfdcf5, 0x8c7a58, 1.25);
    this.scene.add(this.hemi);
    const sun = this.sun = new THREE.DirectionalLight(0xffe2b8, 3.0);
    sun.position.set(-0.7, 0.574, 0.42).multiplyScalar(16);
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 2, far: 40 }); // the 9 x 16 island
    sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.02; sun.shadow.radius = 3; sun.shadow.intensity = 0.62;
    this.scene.add(sun);
    this.setStage(LOOK.island.hw, LOOK.island.hd);
    this.vis = new VisMask();
    this.post = new Post(r, this.scene, this.camera);
    this.world = new THREE.Group(); this.scene.add(this.world);
    this.tmp = new THREE.Vector3();
    this.wx = document.createElement('div'); this.wx.className = 'wx hidden'; field.appendChild(this.wx); // M17: the weather badge
    new ResizeObserver(() => this.fit()).observe(field);
  }

  clear() {
    this.scene.remove(this.world);
    this.world.traverse(o => { if (o.userData.own) o.geometry.dispose(); }); // kit geometry is shared, keep it
    this.world = new THREE.Group(); this.scene.add(this.world);
    this.labels.innerHTML = '';
  }

  // The island slab sized hw × hd (half-sizes, cells); replaces the previous one.
  setStage(hw, hd) {
    if (this.stage) {
      this.scene.remove(this.stage);
      this.stage.traverse(o => { if (o.userData.own) o.geometry.dispose(); });
    }
    this.stage = makeStage(hw, hd); this.isl = { hw, hd };
    this.scene.add(this.stage);
  }

  load(state, level) {
    this.clear();
    this.state = state;
    this.towers = []; this.squads = new Map(); this.fx = []; this.roadHi = [];
    const N = state.night ? { ...LOOK, ...LOOK.night } : LOOK; // M15: the night deepens the dusk
    U.uDusk.value.set(...N.dusk); U.uDuskChroma.value = N.duskChroma; U.uDuskFog.value = N.duskFog;
    this.scene.background.set(N.bg);
    this.base = { dusk: N.dusk, bg: new THREE.Color(N.bg) }; // M21: the blood moon reddens these and gives them back
    const vo = state.volcano; // M19: the island takes the volcano in, and nothing grows on its slopes
    const { hw, hd } = islandFor(vo ? [...state.towers, { x: vo.x, z: vo.z }] : state.towers);
    this.setStage(hw, hd);
    state.roads.forEach((road, k) => {
      const { group, hi } = makeRoad(W(state.towers[road.a].x, state.towers[road.a].z), W(state.towers[road.b].x, state.towers[road.b].z), k, road.kind, bridgeIn(road));
      this.add(group); this.roadHi.push(hi);
    });
    // props away from towers and roads, inside the island, as instanced meshes: trees stand in groves
    // (mostly along the rim, so foliage frames the map), bushes and rocks partly on their own
    const rnd = mulberry(level.id.split('').reduce((a, c) => a * 31 + c.charCodeAt(0), 7));
    // a point against a road: distance along it from a, and across it
    const rel = (r, x, z) => {
      const a = state.towers[r.a], b = state.towers[r.b], ux = (b.x - a.x) / r.len, uz = (b.z - a.z) / r.len;
      return { along: (x - a.x) * ux + (z - a.z) * uz, across: Math.abs((x - a.x) * uz - (z - a.z) * ux) };
    };
    const nearRoad = (x, z, d = 0.55, skip = null) => state.roads.some(r => {
      if (r === skip) return false;
      const { along, across } = rel(r, x, z);
      return Math.hypot(along - Math.max(0, Math.min(r.len, along)), across) < d;
    });
    const wet = (x, z) => state.roads.some(r => { // M14: the stream under a bridge
      if (r.kind !== 'bridge') return false;
      const { along, across } = rel(r, x, z);
      return Math.abs(along - r.len / 2) < r.len / 2 - bridgeIn(r) + 0.1 && across < 1.3;
    });
    const slope = (x, z) => vo && Math.hypot(vo.x - x, vo.z - z) < 1.6;
    const free = (x, z) => Math.abs(x - CX) <= hw - 0.35 && Math.abs(z - CZ) <= hd - 0.35
      && !state.towers.some(t => Math.hypot(t.x - x, t.z - z) < 1.0) && !nearRoad(x, z) && !wet(x, z) && !slope(x, z);
    const placed = [];
    // M14: a forest path runs between firs, a pass between rocks, a little apart from the felt
    const along = { SM_TreeFir: [], SM_Rock: [] };
    for (const r of state.roads) {
      if (r.kind !== 'forest' && r.kind !== 'pass') continue;
      const a = state.towers[r.a], b = state.towers[r.b], ux = (b.x - a.x) / r.len, uz = (b.z - a.z) / r.len, forest = r.kind === 'forest';
      for (let d = 0.75; d < r.len - 0.75; d += (forest ? 0.4 : 0.34) * (0.8 + rnd() * 0.4)) {
        for (const side of [-1, 1]) {
          if (rnd() < (forest ? 0.1 : 0.25)) continue;
          const off = side * ((forest ? 0.5 : 0.4) + rnd() * 0.14), x = a.x + ux * d - uz * off, z = a.z + uz * d + ux * off;
          if (state.towers.some(t => Math.hypot(t.x - x, t.z - z) < 0.75) || nearRoad(x, z, 0.36, r) || wet(x, z) || slope(x, z)
            || Math.abs(x - CX) > hw - 0.2 || Math.abs(z - CZ) > hd - 0.2) continue;
          placed.push([x, z]);
          const sc = forest ? 0.5 + rnd() * 0.18 : 0.45 + rnd() * 0.35, tall = forest ? 1 + rnd() * 0.3 : 0.6 + rnd() * 0.4;
          along[forest ? 'SM_TreeFir' : 'SM_Rock'].push(new THREE.Matrix4().compose(W(x, z),
            new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * 6.28), new THREE.Vector3(sc, sc * tall, sc)));
        }
      }
    }
    for (const [name, mats] of Object.entries(along)) if (mats.length) this.add(makeInstanced(name, mats));
    const I = LOOK.island, area = (hw * hd) / (I.hw * I.hd);
    const anywhere = () => [CX + (rnd() * 2 - 1) * hw, CZ + (rnd() * 2 - 1) * hd];
    const groves = [];
    for (let i = 0; i < 400 && groves.length < Math.round(3 + 4 * area); i++) {
      const [x, z] = anywhere(), rim = Math.min(hw - Math.abs(x - CX), hd - Math.abs(z - CZ));
      if (!free(x, z) || (rim > 1.5 && rnd() < 0.7)) continue;
      groves.push({ x, z, fir: groves.length % 3 === 1 });
    }
    for (const [name, want, alone, fir] of PROPS) {
      const mats = [], pool = groves.filter(g => fir === undefined || g.fir === fir);
      for (let i = 0; i < 400 && mats.length < Math.round(want * (0.5 + 0.5 * area)); i++) {
        let x, z;
        if (!pool.length || rnd() < alone) [x, z] = anywhere();
        else {
          const g = pool[Math.floor(rnd() * pool.length)], a = rnd() * 6.28, r = Math.sqrt(rnd()) * 1.15;
          x = g.x + Math.cos(a) * r; z = g.z + Math.sin(a) * r;
        }
        if (!free(x, z) || placed.some(p => Math.hypot(p[0] - x, p[1] - z) < 0.38)) continue;
        placed.push([x, z]);
        const s = 0.8 + rnd() * 0.35;
        mats.push(new THREE.Matrix4().compose(W(x, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * 6.28), new THREE.Vector3(s, s, s)));
      }
      if (mats.length) this.add(makeInstanced(name, mats));
    }
    for (const t of state.towers) {
      const el = document.createElement('div'); el.className = 'lb';
      this.labels.appendChild(el);
      const lit = t.owner === state.player ? 1 : 0;
      const ring = t.type === 'fort' ? this.add(rangeRing(t)) : null;
      if (ring) ring.scale.setScalar(fortRange(state, t) / 2);
      this.towers.push({ sig: '', mesh: null, el, smoke: 0, html: '', light: lit, ring });
    }
    // M17: a snowy map is a blizzard: the screen layer drives the snow on a slant, the drift skims the island, the
    // meadow whitens while it blows and thaws after
    this.snow = null; U.uSnow.value = 0; this.wxText = null;
    this.bliz.reset(state.weather === 'snow' && snowing(state));
    if (state.weather === 'snow') {
      const pos = new Float32Array(DRIFT.n * 3), ph = new Float32Array(DRIFT.n);
      for (let i = 0; i < DRIFT.n; i++) {
        pos.set([(rnd() * 2 - 1) * hw, 0.03, (rnd() * 2 - 1) * hd], i * 3);
        ph[i] = rnd() * 6.28;
      }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const pts = this.add(new THREE.Points(geo, flakeMat()));
      pts.userData.own = true; pts.frustumCulled = false; pts.renderOrder = 5;
      this.snow = { pts, ph };
      U.uSnow.value = snowing(state) ? LOOK.snow * (TUNE.snowOff > 0 ? 0.5 : 1) : 0; // it has been snowing before the fight
    }
    // M18: the heat has been burning before the fight; M20: the storm is on from the first second; M21: the moon is down
    U.uDry.value = parched(state) ? LOOK.dry * (TUNE.heatOff > 0 ? 0.5 : 1) : 0;
    this.wk = { heat: parched(state) ? 1 : 0, rain: state.weather === 'storm' ? 1 : 0, moon: 0 };
    this.moonUp = bloodMoon(state);
    this.sky.reset(); this.cloud = null; this.stones = []; this.marks = new Map();
    this.vol = null;
    if (vo) {
      const g = this.add(makeVolcano());
      g.position.copy(W(vo.x, vo.z));
      g.rotation.y = 0.4;
      const rocks = [0.3, 1.9, 3.4, 4.9].map((a, i) => new THREE.Matrix4().compose(W(vo.x + Math.cos(a) * 1.35, vo.z + Math.sin(a) * 1.2),
        new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), a * 2), new THREE.Vector3(1, 1, 1).multiplyScalar(0.55 + 0.12 * i)));
      this.add(makeInstanced('SM_Rock', rocks));
      g.updateMatrixWorld(true);
      this.vol = { g, crater: g.localToWorld(g.userData.crater.clone()), smoke: 0, flash: 0, mark: null, reach: null, reachR: -1 };
    }
    this.fit();
  }

  add(o) { this.world.add(o); return o; }

  fit() {
    const w = this.field.clientWidth, h = this.field.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.post.setSize(w, h);
    this.bliz.resize(w, h); this.sky.resize(w, h);
    const cam = this.camera;
    cam.aspect = w / h; cam.updateProjectionMatrix();
    const e = CAM.elev * Math.PI / 180, dir = new THREE.Vector3(0, Math.sin(e), Math.cos(e)), target = new THREE.Vector3(0, -0.2, 0.15);
    const { hw, hd } = this.isl, D = LOOK.island.depth, fx = hw + 0.05, fz = hd + 0.05, bx = hw - 0.75, bz = 0.75 - hd;
    const corners = [[-fx, 0, -fz], [fx, 0, -fz], [-fx, 0, fz], [fx, 0, fz], [-fx, -D, fz], [fx, -D, fz], [-bx, 2.4, bz], [bx, 2.4, bz]]
      .map(a => new THREE.Vector3(...a));
    for (let d = 10; d < 120; d += 0.25) {
      cam.position.copy(target).addScaledVector(dir, d); cam.lookAt(target); cam.updateMatrixWorld();
      if (corners.every(c => { const p = c.clone().project(cam); return Math.abs(p.x) <= 0.96 && Math.abs(p.y) <= 0.96; })) break;
    }
    const a = this.screen(W(CX, CZ)), b = this.screen(W(CX + 1, CZ));
    this.cellPx = Math.abs(b.x - a.x);
  }

  screen(v) {
    this.tmp.copy(v).project(this.camera);
    return { x: (this.tmp.x * 0.5 + 0.5) * this.field.clientWidth, y: (-this.tmp.y * 0.5 + 0.5) * this.field.clientHeight };
  }
  towerScreen(id) { const t = this.state.towers[id]; return this.screen(W(t.x, t.z, 0.4)); }
  towerAt(px, py) {
    let best = -1, bd = this.cellPx * 0.9;
    this.state.towers.forEach((t, i) => { const p = this.towerScreen(i), d = Math.hypot(p.x - px, p.y - py); if (d < bd) { bd = d; best = i; } });
    return best;
  }
  // roads: a road id, a list of road ids (a route), or null
  highlight(roads) {
    const set = new Set(roads == null ? [] : [].concat(roads));
    this.roadHi.forEach((m, i) => { m.visible = set.has(i); });
  }

  place(el, v) { const p = this.screen(v); el.style.left = p.x + 'px'; el.style.top = p.y + 'px'; }

  sync(s, dt, time) {
    const lights = [];
    const stormed = new Set(s.squads.filter(q => q.storm !== undefined && s.towers[q.to].owner !== q.owner).map(q => q.to));
    // M15: what the player sees on a night map (everything by day)
    const lit = (x, z) => sees(s, s.player, x, z), night = s.night;
    // towers
    s.towers.forEach((t, i) => {
      const v = this.towers[i];
      // M15: a foreign tower in the dark shows its colour but not its garrison, nor its level: it stands at the
      // height of level 1, without scaffolding, until it is lit (the dusk at the start shows everything)
      const dark = night && t.owner !== s.player && !lit(t.x, t.z), lvl = dark ? 1 : t.lvl;
      const sig = t.owner + t.type + lvl;
      if (sig !== v.sig) {
        if (v.mesh) this.world.remove(v.mesh);
        v.mesh = this.add(makeTower(t.type, t.owner, lvl));
        v.mesh.position.copy(W(t.x, t.z));
        v.mesh.rotation.y = ((i * 2.399) % 0.7) - 0.35; // a little variety, the door still faces the camera
        v.mesh.updateMatrixWorld(true);
        v.sig = sig;
      }
      const own = PRODUCES[t.type], parts = ['war', 'elf', 'dwarf'].filter(k => t.units[k]);
      let html = `${total(t.units)}`;
      if (parts.length > 1 || (parts.length === 1 && parts[0] !== own)) html = parts.map(k => `${t.units[k]}<i>${ICON[k]}</i>`).join(' ');
      if (t.lvl > 1) html += `<small>${'•'.repeat(t.lvl)}</small>`;
      const canUp = t.owner === s.player && t.lvl < 3 && !t.build && total(t.units) >= upgradeCost(s, t);
      if (canUp) html += '<b class="upi">▲</b>';
      if (t.build) html += '<b class="bld">⚒</b>';
      const mk = s.volcano?.mark, doom = mk && mk.towers.includes(i); // M19: the stone's countdown by the number
      if (doom) html += `<b class="dn">${Math.max(1, Math.ceil(mk.at - s.time))}</b>`;
      if (dark) html = '?';
      if (html !== v.html) { v.el.innerHTML = html; v.html = html; }
      // a full tower's badge turns gold and pulses (growth has stopped: time to strike); above the cap it melts;
      // a stormed tower's badge goes red and shakes while its number runs down
      const n = total(t.units), cap = CAP[t.lvl - 1];
      const cls = dark ? 'lb fog ' + t.owner
        : 'lb ' + t.owner + (t.owner === 'n' ? '' : n > cap ? ' full over' : n === cap ? ' full' : '') + (stormed.has(i) ? ' storm' : '') + (t.build ? ' build' : '') + (doom ? ' doom' : '');
      if (v.el.className !== cls) v.el.className = cls;
      if (t.build) v.el.style.setProperty('--k', (1 - t.build.left / t.build.time).toFixed(3)); // M04: progress bar under the badge
      this.place(v.el, W(t.x, t.z, v.mesh.userData.top + 0.12));
      for (const c of v.mesh.userData.chimneys) { // forge smoke
        v.smoke += dt;
        if (v.smoke > 0.5) { v.smoke = 0; this.puff(v.mesh.localToWorld(c.clone()), 0xd8d2c4, 2.2, true); }
      }
      if (v.punch !== undefined) { // push after a send: swell and settle
        v.punch += dt;
        const k = Math.min(1, v.punch / PUNCH.tower), a = PUNCH.size * Math.sin(Math.PI * k) * (1 - 0.4 * k);
        v.mesh.scale.set(1 + a * 0.6, 1 + a, 1 + a * 0.6);
        if (k >= 1) { v.punch = undefined; v.mesh.scale.set(1, 1, 1); }
      }
      // M04: scaffolding while the tower is raised a level; the hammer knocks and dust falls at its foot
      const raising = t.build && !dark;
      if (raising && !v.scaf) { v.scaf = this.add(makeScaffold(v.mesh)); v.scaf.position.copy(W(t.x, t.z)); v.hammer = 0; }
      else if (!raising && v.scaf) { this.world.remove(v.scaf); v.scaf.geometry.dispose(); v.scaf = null; }
      if (raising && (v.hammer += dt) > 0.45) {
        v.hammer = 0;
        this.puff(W(t.x + (Math.random() - 0.5) * 0.7, t.z + 0.4, 0.12), 0xd9c9a3, 0.4, false);
        if (t.owner === s.player) SFX.hammer();
      }
      // a watchtower's ring follows its range: it widens as the tower is raised and shrinks back on capture
      if (v.ring) {
        const sc = v.ring.scale.x, goal = fortRange(s, dark ? { ...t, lvl } : t) / 2;
        v.ring.scale.setScalar(sc + (goal - sc) * Math.min(1, dt * 4));
      }
      // light of the player's towers; a captured tower brings the dawn
      const goal = t.owner === s.player ? 1 : 0;
      v.light += Math.max(-dt / LOOK.dawn, Math.min(dt / LOOK.dawn, goal - v.light));
      const p = W(t.x, t.z);
      lights.push({ x: p.x, z: p.z, r: (night ? TUNE.nightTower : LOOK.visR) * (0.3 + 0.7 * ease(v.light)), a: Math.min(1, v.light * 1.6) });
      if (v.light < 1) lights.push({ x: p.x, z: p.z, r: LOOK.spillR, a: (1 - v.light) * (t.owner === 'n' ? 0.4 : 0.8), g: true });
    });

    // squads
    const alive = new Set();
    for (const q of s.squads) {
      alive.add(q.id);
      let v = this.squads.get(q.id);
      if (!v) {
        v = { group: this.add(new THREE.Group()), sig: '', figs: [], el: document.createElement('div') };
        v.el.className = 'lb s ' + q.owner; this.labels.appendChild(v.el);
        this.squads.set(q.id, v);
      }
      const plan = figurePlan(q.units), sig = plan.join(',');
      if (sig !== v.sig) {
        v.figs.forEach(f => v.group.remove(f));
        v.figs = plan.map((type, k) => { const f = makeUnit(type, q.owner); f.position.set(FORM[k][0], 0, FORM[k][1]); v.group.add(f); return f; });
        v.sig = sig;
      }
      const p = figurePos(s, q), A = s.towers[q.from], B = s.towers[q.to], storming = q.storm !== undefined;
      // M15: a foreign squad in the dark is not on the board for the player
      const hidden = night && q.owner !== s.player && !lit(p.x, p.z);
      v.group.visible = !hidden; v.el.style.display = hidden ? 'none' : '';
      if (hidden) continue;
      // M14: on a bridge the figures walk on the planks; at its entry they stand and wait their turn
      const road = s.roads[q.road], plank = road.kind === 'bridge' ? Math.max(0, Math.min(1, (Math.min(q.s, road.len - q.s) - bridgeIn(road) + 0.08) / 0.08)) : 0;
      v.group.position.copy(W(p.x, p.z, 0.055 * plank));
      v.group.rotation.y = Math.atan2(B.x - A.x, B.z - A.z);
      const heavy = q.units.dwarf > 0, still = q.wait; // M06: dwarves set a slower, heavier step and kick up dust
      v.figs.forEach((f, k) => { // walking bob; at the gate the figures hack away faster
        const b = f.userData.body, ph = time * (storming ? 22 : heavy ? 6.5 : 10) + k * 1.7 + q.id;
        b.position.y = f.userData.baseY + (still ? 0 : Math.abs(Math.sin(ph)) * (storming ? 0.07 : heavy ? 0.075 : 0.04));
        b.rotation.z = still ? Math.sin(time * 2 + k) * 0.03 : Math.sin(ph) * (heavy ? 0.1 : 0.07);
        b.rotation.x = storming ? Math.max(0, Math.sin(ph)) * 0.35 : 0;
      });
      if (heavy && !storming && !still && (v.dust = (v.dust || 0) + dt) > 0.2) { // M17: in the snow they plough it up
        v.dust = 0;
        for (let i = 0; i < 2; i++) this.puff(W(p.x + (Math.random() - 0.5) * 0.4, p.z + (Math.random() - 0.5) * 0.4, 0.05), snowing(s) ? 0xf2f5fb : 0xcdbb94, 0.4, false);
      }
      // PT-06 «нужно заметнее»: a squad with dwarves or elves shows what it is made of, the icons big and bold
      const mix = heavy || q.units.elf > 0;
      const n = mix ? ['war', 'elf', 'dwarf'].filter(k => q.units[k]).map(k => `${q.units[k]}<i>${ICON[k]}</i>`).join(' ') : String(total(q.units));
      if (v.n !== n) { v.el.innerHTML = n; v.n = n; v.el.classList.toggle('heavy', heavy); v.el.classList.toggle('mix', mix); }
      // M07: a squad with elves carries its reach on the ground, a stitched circle in its colour
      if (q.units.elf && !v.reach) v.group.add(v.reach = reachRing(q.owner));
      if (!q.units.elf && v.reach) { v.group.remove(v.reach); v.reach = null; }
      if (v.reach) v.reach.scale.setScalar(elfReach(s, q.owner) / 2); // M17: it shrinks in a blizzard
      const gate = storming && B.owner !== q.owner, tv = this.towers[q.to];
      v.el.classList.toggle('gate', gate);
      if (gate) {
        // at the gate the squad's number stands beside the tower's, on the side it came from: both run down side by side
        const side = A.x > B.x + 0.05 ? 1 : -1, c = this.screen(W(B.x, B.z, tv.mesh.userData.top + 0.12));
        v.el.style.left = c.x + side * ((tv.el.offsetWidth + v.el.offsetWidth) / 2 + 4) + 'px';
        v.el.style.top = c.y - (tv.el.offsetHeight - v.el.offsetHeight) / 2 + 'px';
      } else this.place(v.el, W(p.x, p.z, 0.9));
      if (q.owner === s.player) lights.push({ x: v.group.position.x, z: v.group.position.z, r: night ? TUNE.nightSquad : LOOK.squadR, a: 1 });
    }
    // M15: the dusk at the start of a night map lights everything, then fades in the last second and a half
    if (night && s.time < TUNE.nightFall) lights.push({ all: true, a: Math.min(1, (TUNE.nightFall - s.time) / 1.5) });
    for (const [id, v] of this.squads) if (!alive.has(id)) {
      this.world.remove(v.group); v.el.remove(); this.squads.delete(id);
    }
    this.vis.draw(lights);
    this.weather(s, dt, time);

    // events → effects
    for (const ev of s.events) {
      if (night && !this.shows(s, ev, lit)) continue; // M15: what happens in the dark stays there
      if (ev.type === 'send') this.sent(s, ev);
      else if (ev.type === 'arrow' && ev.fort !== undefined) this.arrow(W(ev.from.x, ev.from.z, this.towers[ev.fort].mesh.userData.top - 0.5), W(ev.to.x, ev.to.z, 0.3));
      else if (ev.type === 'arrow') this.volley(s, ev);
      else if (ev.type === 'fight') { for (let i = 0; i < 6; i++) this.puff(W(ev.pos.x, ev.pos.z, 0.25), 0xefe2c2, 0.5, false); SFX.fight(); }
      else if (ev.type === 'hit') { // one exchange at a stormed gate: dust where the lines meet, the badge flinches
        const sq = s.squads.find(q => q.id === ev.squad), t = s.towers[ev.tower];
        if (sq) {
          const a = s.towers[sq.from], d = Math.hypot(a.x - t.x, a.z - t.z) || 1, g = GATE * 0.55;
          this.puff(W(t.x + (a.x - t.x) / d * g, t.z + (a.z - t.z) / d * g, 0.2), 0xefe2c2, 0.35, false);
        }
        this.towers[ev.tower].el.animate([{ scale: 1 }, { scale: 0.86 }, { scale: 1 }], { duration: 110, easing: 'ease-out' });
        SFX.hit();
      }
      else if (ev.type === 'pass') { // M05: a squad walks on through an own tower; a relay (preset B) is a send from it
        const t = s.towers[ev.tower];
        for (let i = 0; i < 3; i++) this.puff(W(t.x, t.z + 0.35, 0.06), 0xd9c9a3, 0.35, false);
        if (ev.took) this.sent(s, ev);
      }
      else if (ev.type === 'capture') { this.ring(s.towers[ev.tower], COLORS[ev.to] ?? 0xefe6d2); SFX.capture(ev.to === s.player); }
      else if (ev.type === 'upgrade') { this.ring(s.towers[ev.tower], 0xffc15a); this.towers[ev.tower].punch = 0; SFX.upgrade(); }
      else if (ev.type === 'build') {
        const t = s.towers[ev.tower];
        for (let i = 0; i < 5; i++) this.puff(W(t.x, t.z + 0.35, 0.1), 0xd9c9a3, 0.45, false);
        if (t.owner === s.player) SFX.hammer();
      } else if (ev.type === 'buildLost') { // the scaffolding falls: planks fly, the units paid are gone
        const t = s.towers[ev.tower];
        for (let i = 0; i < 12; i++) this.puff(W(t.x + (Math.random() - 0.5) * 0.8, t.z + (Math.random() - 0.5) * 0.8, 0.4 + Math.random()), 0x9a6b3c, 0.7, false);
        SFX.collapse();
      }
      else if (ev.type === 'full' && s.towers[ev.tower].owner === s.player) {
        this.ring(s.towers[ev.tower], 0xffc83d);
        SFX.full();
      } else if (ev.type === 'melt') {
        const t = s.towers[ev.tower];
        this.puff(W(t.x + (Math.random() - 0.5) * 0.5, t.z + 0.3, 0.2), 0xb9b0a0, 0.5, true);
      }
      else if (ev.type === 'rumble') this.rumble();
      else if (ev.type === 'stone') this.stoneHit(s, ev);
      else if (ev.type === 'erupt' && this.vol) this.vol.flash = 1;
      else if (ev.type === 'bolt') this.boltHit(s, ev);
    }

    // effects update
    for (const f of this.fx) {
      f.t += dt;
      const k = f.t / f.life;
      if (f.kind === 'arrow') {
        f.obj.visible = f.t >= 0; // a volley's arrows leave one after another
        if (f.t < 0) continue;
        const tv = f.target && this.squads.get(f.target); // elves' arrows land where the target squad is now
        if (tv) f.b.set(tv.group.position.x + f.off, 0.3, tv.group.position.z - f.off);
        const p = Math.min(k, 1), q = Math.min(k + 0.03, 1);
        const pos = f.a.clone().lerp(f.b, p); pos.y += Math.sin(p * Math.PI) * 0.6;
        const nx = f.a.clone().lerp(f.b, q); nx.y += Math.sin(q * Math.PI) * 0.6;
        f.obj.position.copy(pos); if (p < 1) f.obj.lookAt(nx);
      } else if (f.kind === 'puff') {
        f.obj.position.addScaledVector(f.vel, dt);
        if (f.rise) f.obj.scale.setScalar(f.size * (1 + k * 1.8)); else f.obj.scale.setScalar(f.size * Math.max(0.01, 1 - k));
      } else if (f.kind === 'ring') {
        f.obj.scale.setScalar(f.size * (0.6 + k * 1.2)); f.obj.material.opacity = 0.9 * (1 - k);
      }
      if (k >= 1) { this.world.remove(f.obj); f.dead = true; if (f.hit) this.impact(s, f.hit, f.b); }
    }
    this.fx = this.fx.filter(f => !f.dead);
  }

  // M17: the blizzard comes and goes softly (the snow in 1.5 s, the white cover over ~10 s, the thaw ~6 s); the
  // badge under the field says what the weather does and, when it comes in waves, how long it lasts
  // M18–M21: the heat, the storm and the blood moon come and go the same way; one badge line per weather and the volcano
  weather(s, dt, time) {
    const f = v => String(+v.toFixed(2)).replace('.', ','), sec = v => Math.max(1, Math.ceil(v)), lines = [];
    const on = snowing(s), hot = parched(s), moon = bloodMoon(s), vo = s.volcano, L = WXLOOK;
    if (s.weather === 'snow') {
      const left = weatherLeft(s);
      lines.push(['snow', on ? `❄ Метель · гномы ⛨ ×${f(TUNE.snowDwarf)} · стрелы ➶ ×${f(TUNE.snowElf)}` + (left < Infinity ? ` · ${Math.ceil(left)} с` : '')
        : `☀ Ясно · метель через ${Math.ceil(left)} с`, on]);
    } else if (s.weather === 'drought') {
      const left = weatherLeft(s);
      lines.push(['heat', hot ? `☀ Зной · гномы ⛨ удар ×${f(TUNE.heatDwarf)} · стрелы ➶ ×${f(TUNE.heatElf)}` + (left < Infinity ? ` · ${Math.ceil(left)} с` : '')
        : `🌤 Прохлада · зной через ${Math.ceil(left)} с`, hot]);
    } else if (s.weather === 'storm') {
      const c = s.cloud;
      lines.push(['storm', c ? `⚡ Туча над отрядом · молния через ${sec(c.at - s.time)} с` : `⛈ Гроза · туча через ${sec(s.boltNext - s.time)} с`, true, !!c]);
    }
    let moonPre = 0; // the last 5 s before the blood moon: the badge pulses and the red begins to show
    if (s.moon) {
      const left = moonLeft(s);
      if (!moon && left <= 5) moonPre = 1 - left / 5;
      lines.push(['moon', moon ? `🌕 Кровавая луна · удар ×${f(TUNE.moonAtk)} · ${Math.ceil(left)} с` : `🌑 Кровавая луна через ${Math.ceil(left)} с`, moon, moonPre > 0]);
    }
    if (vo) {
      const left = vo.mark ? vo.mark.at - s.time : vo.next + TUNE.volcanoWarn - s.time;
      lines.push(['volc', vo.mark ? `🌋 Извержение! Камни через ${sec(left)} с` : `🌋 Вулкан · извержение через ${sec(left)} с`, !!vo.mark, !!vo.mark]);
    }
    // the war horn as the blood moon rises; the cicadas and the wind while the heat or the blizzard lasts (not on pause)
    if (moon && !this.moonUp) SFX.moon();
    this.moonUp = moon;
    SFX.beds(hot && dt > 0, on && dt > 0);
    const html = lines.map(([k, t, o, w]) => `<div class="${k}${o ? ' on' : ''}${w ? ' warn' : ''}">${t}</div>`).join('');
    if (html !== this.wxText) { this.wxText = html; this.wx.innerHTML = html; this.wx.classList.toggle('hidden', !html); }

    // light, grade and the screen layer follow the weather softly (1.5 s); the heat burns the meadow over ~6 s
    const wk = this.wk, near = (k, goal, t) => k + Math.max(-dt / t, Math.min(dt / t, goal - k));
    wk.heat = near(wk.heat, hot ? 1 : 0, 1.5);
    wk.rain = near(wk.rain, s.weather === 'storm' ? 1 : 0, 1.5);
    wk.moon = near(wk.moon, moon ? 1 : moonPre * 0.3, 1.5);
    U.uDry.value = near(U.uDry.value, hot ? LOOK.dry : 0, hot ? 8 : 6);
    this.sun.color.set(0xffe2b8).lerp(TMPC.set(L.heatSun), wk.heat * 0.7).lerp(TMPC.set(L.moonSun), wk.moon * 0.4);
    this.sun.intensity = 3 * (1 + L.heatSunUp * wk.heat) * (1 - L.rainDim * wk.rain);
    this.hemi.color.set(0xcfdcf5).lerp(TMPC.set(L.heatSky), wk.heat * 0.6).lerp(TMPC.set(L.rainSky), wk.rain * 0.6);
    this.hemi.intensity = 1.25 * (1 - L.rainSkyDim * wk.rain);
    if (s.moon) {
      const d = this.base.dusk, m = L.moonDusk, k = wk.moon;
      U.uDusk.value.set(d[0] + (m[0] - d[0]) * k, d[1] + (m[1] - d[1]) * k, d[2] + (m[2] - d[2]) * k);
      this.scene.background.copy(this.base.bg).lerp(TMPC.set(L.moonBg), k);
    }
    this.post.weather(time, wk.heat, wk.rain, wk.moon);
    this.sky.step(dt, wk);
    this.volcanoFx(s, dt, time);
    this.cloudFx(s, dt);
    this.bliz.step(dt, on, s.night);
    const sn = this.snow;
    if (!sn) return;
    const rate = dt / (on ? 10 : 6), { k, g } = this.bliz;
    U.uSnow.value += Math.max(-rate, Math.min(rate, (on ? LOOK.snow : 0) - U.uSnow.value));
    sn.pts.material.opacity = k * (0.2 + 0.7 * g) * (s.night ? 0.55 : 1);
    sn.pts.visible = k > 0.01;
    if (!sn.pts.visible || !dt) return;
    // the drift runs with the wind (screen right and a little down), skims low when calm and lifts in a gust
    const a = sn.pts.geometry.attributes.position, p = a.array, { hw, hd } = this.isl;
    for (let i = 0; i < sn.ph.length; i++) {
      const x = i * 3, j = 0.6 + (i % 5) * 0.15;
      p[x] += (DRIFT.calm + DRIFT.gust * g) * j * dt;
      p[x + 2] += (DRIFT.calm + DRIFT.gust * g) * 0.3 * j * dt;
      p[x + 1] = 0.03 + DRIFT.lift * g * j * (0.5 + 0.5 * Math.sin(time * 4 + sn.ph[i]));
      if (p[x] > hw) p[x] -= 2 * hw;
      if (p[x + 2] > hd) p[x + 2] -= 2 * hd;
    }
    a.needsUpdate = true;
  }

  // M19: the crater glows and smokes, harder while a mark stands; the marked towers get a red ring that tightens;
  // the stones leave the crater so that they land when the mark runs out, trailing fire and smoke
  volcanoFx(s, dt, time) {
    const v = this.vol, L = WXLOOK;
    if (v) {
      const mk = s.volcano.mark, { lava, light } = v.g.userData;
      v.flash = Math.max(0, v.flash - dt / 0.8);
      if (v.reachR !== TUNE.volcanoReach) { // the knob moved: stitch the circle anew
        if (v.reach) { this.world.remove(v.reach); v.reach.geometry.dispose(); }
        v.reach = this.add(volcanoRing(s.volcano, v.reachR = TUNE.volcanoReach, this.isl));
      }
      const k = (mk ? 0.85 + 0.25 * Math.sin(time * 13) : 0.55 + 0.1 * Math.sin(time * 1.7)) + v.flash * 0.9;
      lava.color.setRGB(L.lava[0] * k, L.lava[1] * k, L.lava[2] * k);
      light.intensity = 2.5 * k;
      if ((v.smoke += dt) > (mk ? 0.12 : 0.45)) {
        v.smoke = 0;
        this.puff(v.crater.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.25, 0, (Math.random() - 0.5) * 0.25)), L.smoke, mk ? 2.2 : 3, true, mk ? 3 : 2.4);
      }
      const doomed = new Set(mk ? mk.towers : []);
      for (const [id, m] of this.marks) if (!doomed.has(id)) { this.world.remove(m); m.geometry.dispose(); this.marks.delete(id); }
      for (const id of doomed) {
        let m = this.marks.get(id);
        if (!m) { m = this.add(makeMark()); m.position.copy(W(s.towers[id].x, s.towers[id].z, 0.05)); this.marks.set(id, m); }
        const p = Math.min(1, 1 - (mk.at - s.time) / Math.max(0.1, TUNE.volcanoWarn));
        m.scale.setScalar(1.35 - 0.4 * p);
        m.material.opacity = 0.55 + 0.4 * Math.abs(Math.sin(time * (6 + 10 * p)));
      }
      if (mk && mk.at - s.time <= L.fly && v.mark !== mk) {
        v.mark = mk; v.flash = 1;
        for (const id of mk.towers) {
          const t = s.towers[id];
          this.stones.push({ obj: this.add(new THREE.Mesh(stoneGeo, stoneMat)), a: v.crater.clone(), b: W(t.x, t.z, this.towers[id].mesh.userData.top * 0.7), t0: s.time, at: mk.at, trail: 0 });
        }
        for (let i = 0; i < 8; i++) this.puff(v.crater.clone(), 0, 0.6, false, 1.3, i % 2 ? sparkMat : fireMat);
        this.shake(2, 300);
      }
    }
    for (const st of this.stones) {
      const k = Math.min(1, (s.time - st.t0) / Math.max(0.05, st.at - st.t0));
      st.obj.position.copy(st.a).lerp(st.b, k); st.obj.position.y += Math.sin(k * Math.PI) * Math.max(2.2, st.a.distanceTo(st.b) * 0.4); // a far stone flies higher
      st.obj.rotation.x += dt * 9; st.obj.rotation.z += dt * 7;
      if ((st.trail += dt) > 0.03) {
        st.trail = 0;
        this.puff(st.obj.position.clone(), L.smoke, 0.7, true, 1.3);
        this.puff(st.obj.position.clone(), 0, 0.25, false, 0.8, fireMat);
      }
      if (k >= 1) { this.world.remove(st.obj); st.dead = true; }
    }
    this.stones = this.stones.filter(st => !st.dead);
  }

  // M20: the thundercloud gathers over its squad and follows it; it darkens and grows as the bolt nears, flickers
  // inside in the last moments, its shadow on the meadow deepens; after the bolt it melts away
  cloudFx(s, dt) {
    const c = s.cloud, L = WXLOOK;
    if (c && !this.cloud) {
      const g = this.add(makeCloud());
      this.add(g.userData.shadow);
      g.position.copy(W(c.x, c.z, L.cloudY));
      this.cloud = { g, k: 0 };
    }
    const cl = this.cloud;
    if (!cl) return;
    const { mat, shadow } = cl.g.userData;
    cl.k = Math.max(0, Math.min(1, cl.k + (c ? dt / 0.5 : -dt / 0.7)));
    if (c) cl.g.position.lerp(W(c.x, c.z, L.cloudY), Math.min(1, dt * 6));
    shadow.position.set(cl.g.position.x, 0.025, cl.g.position.z);
    const p = c ? Math.max(0, Math.min(1, 1 - (c.at - s.time) / Math.max(0.1, TUNE.stormWarn))) : 1;
    mat.color.set(L.cloudLight).lerp(TMPC.set(L.cloudDark), p);
    mat.opacity = 0.93 * cl.k;
    const fl = c && p > 0.55 && Math.random() < 0.12;
    mat.emissive.setRGB(fl ? 0.5 : 0, fl ? 0.55 : 0, fl ? 0.7 : 0);
    shadow.material.opacity = (0.15 + L.cloudShadow * p) * cl.k;
    shadow.scale.setScalar(0.85 + 0.3 * p);
    cl.g.scale.setScalar(0.85 + 0.3 * p);
    cl.g.rotation.y += dt * 0.3;
    if (!c && cl.k <= 0) { this.world.remove(cl.g); this.world.remove(shadow); shadow.geometry.dispose(); this.cloud = null; }
  }

  // M15: on a night map, which events the player sees. A capture is seen by all (the tower changes colour), but
  // fights, arrows, sends, raising a level and melting garrisons of a foreign tower in the dark are hidden.
  shows(s, ev, lit) {
    const at = id => s.towers[id].owner === s.player || lit(s.towers[id].x, s.towers[id].z);
    if (ev.type === 'arrow') return lit(ev.to.x, ev.to.z) || lit(ev.from.x, ev.from.z);
    if (ev.type === 'fight') return lit(ev.pos.x, ev.pos.z);
    if (['hit', 'pass', 'melt', 'send', 'build', 'upgrade', 'buildLost'].includes(ev.type)) return at(ev.tower);
    return true;
  }

  // A squad leaves a tower: the tower gives a short push, dust at the gate towards the road, the badge
  // clicks, and the player's sends make a felt whoosh.
  sent(s, ev) {
    const v = this.towers[ev.tower], t = s.towers[ev.tower], sq = s.squads.find(q => q.id === ev.squad);
    v.punch = 0;
    if (sq) {
      const B = s.towers[sq.to], d = Math.hypot(B.x - t.x, B.z - t.z) || 1, dx = (B.x - t.x) / d, dz = (B.z - t.z) / d;
      for (let i = 0; i < 4; i++) this.puff(W(t.x + dx * 0.4, t.z + dz * 0.4, 0.06), 0xd9c9a3, 0.4, false);
    }
    v.el.animate([{ scale: 1 }, { scale: 1.22 }, { scale: 1 }], { duration: PUNCH.badge * 1000, easing: 'ease-out' });
    if (sq && sq.owner === s.player) SFX.send(total(sq.units));
  }

  arrow(a, b, o = {}) {
    const obj = this.add(makeArrow());
    this.fx.push({ kind: 'arrow', obj, a, b, t: -(o.delay || 0), life: 0.45, target: o.target, off: o.off || 0, hit: o.hit });
  }
  // M07: an elf volley is a fan of arrows (one per ~3 elves, up to 5) that follow the target squad;
  // the first to land shows the hit
  volley(s, ev) {
    const n = Math.min(5, Math.max(1, Math.ceil(ev.elves / 3)));
    for (let i = 0; i < n; i++) {
      const a = W(ev.from.x + (Math.random() - 0.5) * 0.3, ev.from.z + (Math.random() - 0.5) * 0.3, 0.45);
      this.arrow(a, W(ev.to.x, ev.to.z, 0.3), { delay: i * 0.06, target: ev.target, off: (Math.random() - 0.5) * 0.3, hit: i ? null : ev });
    }
  }
  // where a volley lands: a burst of dust, the target's badge flinches, the loss floats up («−4»)
  impact(s, ev, at) {
    for (let i = 0; i < 5; i++) this.puff(at.clone().setY(0.25), 0xefe2c2, 0.4, false);
    const v = ev.target ? this.squads.get(ev.target) : this.towers[ev.tower];
    v?.el.animate([{ scale: 1 }, { scale: 0.8 }, { scale: 1 }], { duration: 140, easing: 'ease-out' });
    this.loss(s, ev.killed, ev.owner, at, 1.1);
  }
  // the loss floats up over a point («−4»): the player's in gold, the enemy's in red
  loss(s, killed, owner, at, y, big) {
    if (!killed) return;
    const el = document.createElement('div');
    el.className = 'dmg' + (owner === s.player ? '' : ' foe') + (big ? ' big' : '');
    el.textContent = '−' + killed;
    this.labels.appendChild(el); this.place(el, at.clone().setY(y));
    setTimeout(() => el.remove(), big ? 1300 : 900);
  }
  // mat: a material of its own (the glowing fire and sparks) instead of the stylized colour
  puff(pos, color, life, rise, size = 1, mat = null) {
    const obj = this.add(new THREE.Mesh(puffGeo, mat || M(color)));
    obj.position.copy(pos); obj.scale.setScalar(size);
    const vel = rise ? new THREE.Vector3(0.12, 0.45, 0.05) : new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.8 + 0.3, Math.random() - 0.5).multiplyScalar(1.6);
    this.fx.push({ kind: 'puff', obj, vel, rise, t: 0, life, size });
  }
  ring(t, color, size = 1) {
    const obj = this.add(new THREE.Mesh(new THREE.RingGeometry(0.55, 0.7, 40), new THREE.MeshBasicMaterial({ color, transparent: true, side: THREE.DoubleSide, depthWrite: false })));
    obj.userData.own = true;
    obj.rotation.x = -Math.PI / 2; obj.position.copy(W(t.x, t.z, 0.06));
    this.fx.push({ kind: 'ring', obj, t: 0, life: 0.7, size });
  }
  // the whole field jolts: an eruption, a stone, a bolt
  shake(px = 4, ms = 300) {
    this.field.animate([{ translate: '0 0' }, { translate: `${-px}px ${px / 2}px` }, { translate: `${px * 0.7}px ${-px / 2}px` }, { translate: `${-px * 0.4}px 0` }, { translate: '0 0' }], { duration: ms, easing: 'ease-out' });
  }

  // M19: the mark is set: the crater flares, thick smoke, the ground trembles
  rumble() {
    const v = this.vol;
    if (!v) return;
    v.flash = 1;
    for (let i = 0; i < 6; i++) this.puff(v.crater.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.3, 0.05, (Math.random() - 0.5) * 0.3)), WXLOOK.smoke, 2.4, true, 3.2);
    this.shake(2, 500);
    SFX.quake();
  }
  // M19: a stone lands on a tower: a burst of fire and sparks, dark dust, the tower squashes, «−N»
  stoneHit(s, ev) {
    const t = s.towers[ev.tower], at = W(t.x, t.z, 0.4);
    for (let i = 0; i < 10; i++) this.puff(at.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.5, Math.random() * 0.5, (Math.random() - 0.5) * 0.5)), 0, 0.5, false, 1.2, i % 2 ? sparkMat : fireMat);
    for (let i = 0; i < 8; i++) this.puff(W(t.x + (Math.random() - 0.5) * 0.9, t.z + (Math.random() - 0.5) * 0.9, 0.15), 0x4a403a, 0.9, false, 1.8);
    this.ring(t, 0xff6a2a, 1.3);
    this.towers[ev.tower].punch = 0;
    this.towers[ev.tower].el.animate([{ scale: 1 }, { scale: 0.7 }, { scale: 1.15 }, { scale: 1 }], { duration: 380, easing: 'ease-out' });
    this.loss(s, ev.killed, ev.owner, at, 1.4, true);
    this.shake(5, 350);
    SFX.stone();
  }
  // M20: the bolt: a jagged white stroke from the cloud to the ground, a flash over the field, «−N» on the squad
  boltHit(s, ev) {
    const top = this.screen(W(ev.x, ev.z, WXLOOK.cloudY - 0.15)), bot = this.screen(W(ev.x, ev.z, 0.15));
    this.sky.bolt(top.x, top.y, bot.x, bot.y);
    const at = W(ev.x, ev.z, 0.1);
    for (let i = 0; i < 8; i++) this.puff(at.clone(), 0, 0.35, false, 0.9, sparkMat);
    for (let i = 0; i < 6; i++) this.puff(W(ev.x + (Math.random() - 0.5) * 0.6, ev.z + (Math.random() - 0.5) * 0.6, 0.08), 0x3a3530, 0.6, false, 1.4);
    this.ring({ x: ev.x, z: ev.z }, 0xcfe0ff, 1.1);
    this.squads.get(ev.squad)?.el.animate([{ scale: 1 }, { scale: 0.7 }, { scale: 1 }], { duration: 260, easing: 'ease-out' });
    this.loss(s, ev.killed, ev.owner, at, 1.0, true);
    this.shake(3, 260);
    SFX.bolt();
  }

  render() { this.post.render(); }
}

// M04: wooden scaffolding around a tower being raised a level: four poles, two rings of planks, braces.
const scafMat = stylize(new THREE.MeshLambertMaterial({ color: 0x9a6b3c }), '', -1, LOOK.objVis);
function makeScaffold(mesh) {
  const size = new THREE.Box3().setFromObject(mesh).getSize(new THREE.Vector3());
  const r = Math.min(0.62, Math.max(size.x, size.z) / 2 + 0.05), h = size.y * 0.85, parts = [];
  const box = (w, bh, d, x, y, z, rz = 0, ry = 0) => {
    const g = new THREE.BoxGeometry(w, bh, d); g.rotateZ(rz); g.rotateY(ry); g.translate(x, y, z); parts.push(g);
  };
  for (const [x, z] of [[-r, -r], [r, -r], [-r, r], [r, r]]) box(0.06, h, 0.06, x, h / 2, z);
  for (const y of [h * 0.38, h * 0.76]) {
    box(2 * r + 0.1, 0.05, 0.08, 0, y, r); box(2 * r + 0.1, 0.05, 0.08, 0, y, -r);
    box(0.08, 0.05, 2 * r + 0.1, r, y, 0); box(0.08, 0.05, 2 * r + 0.1, -r, y, 0);
  }
  const a = Math.atan2(h * 0.38, 2 * r), l = Math.hypot(2 * r, h * 0.38);
  box(l, 0.04, 0.04, 0, h * 0.19, r + 0.03, a); box(l, 0.04, 0.04, 0, h * 0.57, r + 0.03, -a);
  box(l, 0.04, 0.04, r + 0.03, h * 0.19, 0, a, Math.PI / 2); box(l, 0.04, 0.04, -r - 0.03, h * 0.57, 0, -a, Math.PI / 2);
  const m = new THREE.Mesh(mergeGeometries(parts), scafMat);
  m.castShadow = true; m.userData.own = true;
  return m;
}

// Watchtower range: a stitched circle on the meadow (radius 2 at scale 1).
const ringMat = stylize(new THREE.MeshLambertMaterial({ color: 0xefe6d2, transparent: true, opacity: 0.75, depthWrite: false }), '', -1, LOOK.objVis);
function rangeRing(t) {
  const n = 56, parts = [];
  for (let i = 0; i < n; i++) parts.push(new THREE.RingGeometry(1.95, 2.0, 2, 1, (i / n) * Math.PI * 2, (Math.PI * 2 / n) * 0.55));
  const m = new THREE.Mesh(mergeGeometries(parts), ringMat); m.userData.own = true;
  m.rotation.x = -Math.PI / 2; m.position.copy(W(t.x, t.z, 0.02));
  return m;
}

// M19: how far the volcano's stones reach: a faint stitched circle of ash red on the meadow, only the stitches that
// fall on the island (isl: its half-sizes)
const reachVolMat = new THREE.MeshBasicMaterial({ color: 0xb4482a, transparent: true, opacity: 0.45, depthWrite: false });
function volcanoRing(vo, r, isl) {
  const n = Math.round(r * 18), parts = [], c = W(vo.x, vo.z);
  for (let i = 0; i < n; i++) {
    const a = (i + 0.25) / n * Math.PI * 2, x = c.x + Math.cos(a) * r, z = c.z - Math.sin(a) * r;
    if (Math.abs(x) > isl.hw - 0.15 || Math.abs(z) > isl.hd - 0.15) continue;
    parts.push(new THREE.RingGeometry(r - 0.035, r + 0.015, 2, 1, (i / n) * Math.PI * 2, (Math.PI * 2 / n) * 0.5));
  }
  const m = new THREE.Mesh(parts.length ? mergeGeometries(parts) : new THREE.BufferGeometry(), reachVolMat); m.userData.own = true;
  m.rotation.x = -Math.PI / 2; m.position.copy(c).setY(0.02);
  return m;
}

// M07: an elf squad's reach (radius 2 at scale 1), a stitched circle tinted with the owner's colour
const reachMats = {};
const reachGeo = mergeGeometries(Array.from({ length: 48 }, (_, i) => new THREE.RingGeometry(1.96, 2.0, 2, 1, (i / 48) * Math.PI * 2, (Math.PI * 2 / 48) * 0.5)));
function reachRing(owner) {
  const mat = reachMats[owner] || (reachMats[owner] = new THREE.MeshBasicMaterial({
    color: new THREE.Color(COLORS[owner] ?? 0xefe6d2).lerp(new THREE.Color(0xfff3d9), 0.45), transparent: true, opacity: 0.55, depthWrite: false,
  }));
  const m = new THREE.Mesh(reachGeo, mat); // shared geometry: not marked own, never disposed
  m.rotation.x = -Math.PI / 2; m.position.y = 0.03;
  return m;
}

// Where a squad's figures stand: on its road, but never inside a foreign tower — they stop at its gate
// and storm it from there.
const GATE = 0.62; // cells from the tower's centre
function figurePos(s, q) {
  const p = squadPos(s, q), B = s.towers[q.to];
  if (B.owner === q.owner) return p;
  const A = s.towers[q.from], len = s.roads[q.road].len, k = Math.max(0, 1 - GATE / len);
  return Math.min(1, q.s / len) <= k ? p : { x: A.x + (B.x - A.x) * k, z: A.z + (B.z - A.z) * k };
}

// Which figures stand for a squad: 1–2 units are shown as they are, bigger squads as 3–5 figures,
// every present unit type gets at least one, dwarves walk in front.
export function figurePlan(u) {
  const n = total(u), k = n <= 2 ? n : n <= 5 ? 3 : n <= 9 ? 4 : 5;
  const types = ['dwarf', 'war', 'elf'].filter(t => u[t]);
  const plan = types.slice(0, k);
  while (plan.length < k) {
    let best = types[0], bs = -1;
    for (const t of types) { const sc = u[t] / (plan.filter(x => x === t).length + 1); if (sc > bs) { bs = sc; best = t; } }
    plan.push(best);
  }
  const order = { dwarf: 0, war: 1, elf: 2 };
  return plan.sort((a, b) => order[a] - order[b]);
}
