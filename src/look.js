// The look of the world (ART_BIBLE): day where the player sees, blue dusk elsewhere; hatched meadow,
// felt roads with a running stitch, the island slab on a blurred table. Tuning values live in LOOK.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BOARD } from './core.js';

export const LOOK = {
  meadow: 0x9db87a, stroke: 0x6c9150, strokeLight: 0xbdd291, earth: 0x8c6a4a, earthDark: 0x6a4e36,
  felt: 0xd8b46c, thread: 0x8a6a3a,
  // M14 roads with character: mossy felt of a forest path, grey felt of a pass, a plank bridge over a stream
  feltForest: 0xaeb064, feltPass: 0xb4ab9a, plank: 0x9a6b3c, rail: 0x6e4a28, water: 0x4f86b8, bank: 0x7a6040,
  snow: 0.72, // M17: how much of the meadow a long snowfall whitens (0..1)
  dry: 0.8, // M18: how far a drought burns the meadow to straw (0..1)
  table: 0x6e5440, tableVis: 0.4, // the table is half in dusk everywhere
  dusk: [0.12, 0.18, 0.42], duskChroma: 0.25,  // linear tint of the dusk grade, share of the original colour kept
  duskFog: 0.3, // the dusk flattens contrast towards a mid grey, so dark trees don't turn into black holes
  objVis: 0.4,  // towers, figures and roads are never darker than this much daylight: they carry the game
  visR: 2.2, visEdge: 0.65, squadR: 1.0, dawn: 1.4, // visibility radius (cells), soft edge, squad light, dawn seconds
  spill: 0x8a5a2e, spillR: 0.9, // window light on the ground around foreign towers in the dusk (not the player's gold)
  // island slab: sized to the level's towers plus a margin, between min and max half-sizes (cells); the max is the
  // phone-shaped (decision 73): 8.8 x 20 cells, so an upright phone is filled top to bottom (levels.js START.box)
  island: { hw: 4.4, hd: 10, minHw: 3.0, minHd: 4.4, margin: 1.6, r: 0.9, depth: 1.0 },
  rect: { x0: -7, z0: -11, w: 14, h: 22, px: 16 }, // world area covered by the visibility mask
  roadW: 0.42,
  bg: 0x1e2a48, // behind the table
  // M15: a night map: a deeper, darker dusk (the light radii come from TUNE.nightTower / nightSquad)
  night: { dusk: [0.035, 0.055, 0.17], duskChroma: 0.2, duskFog: 0.22, bg: 0x0a1022 },
};

const lin = hex => new THREE.Color(hex); // THREE.Color stores linear values from hex input
const I = LOOK.island;

// Shared uniforms: every stylized material points at the same objects, so one update reaches all.
export const U = {
  uVis: { value: null }, uVisRect: { value: new THREE.Vector4() },
  uDusk: { value: new THREE.Vector3(...LOOK.dusk) }, uDuskChroma: { value: LOOK.duskChroma }, uDuskFog: { value: LOOK.duskFog },
  uIsland: { value: new THREE.Vector3(I.hw, I.hd, I.r) },
  uStroke: { value: lin(LOOK.stroke) }, uStrokeLight: { value: lin(LOOK.strokeLight) },
  uThread: { value: lin(LOOK.thread) }, uEarthDark: { value: lin(LOOK.earthDark) }, uMeadow: { value: lin(LOOK.meadow) },
  uSpill: { value: lin(LOOK.spill) },
  uSnow: { value: 0 }, // M17: snow cover of the meadow, 0..1
  uDry: { value: 0 },  // M18: how much of the meadow the heat has burnt to straw, 0..1
};

const COMMON = /* glsl */`
varying vec3 vWPos;
varying vec2 vRUv;
uniform sampler2D uVis; uniform vec4 uVisRect; uniform vec3 uDusk; uniform float uDuskChroma, uDuskFog, uSnow, uDry;
uniform vec3 uIsland, uStroke, uStrokeLight, uThread, uEarthDark, uMeadow, uSpill;
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash12(i), hash12(i + vec2(1, 0)), f.x), mix(hash12(i + vec2(0, 1)), hash12(i + vec2(1, 1)), f.x), f.y); }
vec2 visAt(vec3 w){ return texture2D(uVis, (w.xz - uVisRect.xy) * uVisRect.zw).rg; } // r: seen, g: lamp spill
vec3 duskOf(vec3 c){ float l = mix(dot(c, vec3(.2126, .7152, .0722)), .5, uDuskFog); return mix(vec3(l), c, uDuskChroma) * uDusk; }
float islandSd(vec2 p){ vec2 q = abs(p) - uIsland.xy + uIsland.z; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - uIsland.z; }
`;

// Colour tweaks per surface, injected after <color_fragment> (they change diffuseColor).
const SURF = {
  // meadow: felt nap, soft patches and short parallel hatch strokes in clumps (book-miniature grass)
  ground: /* glsl */`{
    vec2 p = vWPos.xz;
    diffuseColor.rgb *= .93 + .14 * (vnoise(p * 9.) * .6 + vnoise(p * 23.) * .4);
    diffuseColor.rgb *= .9 + .18 * vnoise(p * .55 + 3.1);
    vec2 q = mat2(.94, -.34, .34, .94) * p * 4.6;
    vec2 id = floor(q);
    float r = hash12(id);
    vec2 f = fract(q) - .5 + (vec2(hash12(id + 17.), hash12(id + 31.)) - .5) * .4;
    float across = f.x + f.y * .28, aw = fwidth(across) * .8;
    float s = (1. - smoothstep(.055, .055 + aw, abs(across))) * (1. - smoothstep(.24, .31, abs(f.y)));
    float clump = vnoise(id * .45 + 5.) * .75 + r * .45;
    s *= step(.62, clump);
    diffuseColor.rgb = mix(diffuseColor.rgb, r > .9 ? uStrokeLight : uStroke, s * .8);
    float e = islandSd(p);                                   // darker, denser grass at the rim
    diffuseColor.rgb *= mix(1., .82, smoothstep(-.35, 0., e));
    float sn = vnoise(p * 1.3 + 7.) * .75 + vnoise(p * 7.) * .25;  // M17: snow lies in patches that spread as it falls
    sn = smoothstep(1. - uSnow, 1.12 - uSnow, sn) * step(.001, uSnow);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.9, .93, .98) * (.94 + .06 * vnoise(p * 19.)), sn * .9);
    float dr = vnoise(p * 1.1 + 21.) * .7 + vnoise(p * 5.3) * .3;   // M18: the heat burns the grass to straw in patches;
    dr = smoothstep(1. - uDry, 1.15 - uDry, dr) * step(.001, uDry);    // the hatch strokes stay, only browner
    diffuseColor.rgb *= mix(vec3(1.), vec3(1.75, .92, .7) * (.92 + .16 * vnoise(p * 13.)), dr);
  }`,
  // earth side of the slab: grassy lip on top, layered soil below
  earth: /* glsl */`{
    float y = vWPos.y;
    vec2 p = vec2(vWPos.x + vWPos.z, y);
    float band = vnoise(vec2(p.x * .6, y * 7.)) ;
    diffuseColor.rgb = mix(diffuseColor.rgb, uEarthDark, smoothstep(.35, .75, band) * .55 + smoothstep(-.3, -.8, y) * .25);
    diffuseColor.rgb *= .92 + .16 * vnoise(p * 14.);
    float lip = smoothstep(-.11 - .04 * vnoise(vec2(p.x * 5., 0.)), -.07, y);
    diffuseColor.rgb = mix(diffuseColor.rgb, uMeadow * .8, lip);
  }`,
  // felt ribbon: nap, rolled darker edges, running stitch near both edges (vRUv: x across 0..1, y along in cells)
  felt: /* glsl */`{
    diffuseColor.rgb *= .9 + .18 * (vnoise(vWPos.xz * 31.) * .5 + vnoise(vWPos.xz * 12.) * .5);
    float e = min(vRUv.x, 1. - vRUv.x);
    diffuseColor.rgb *= mix(.74, 1., smoothstep(0., .12, e));
    float aw = fwidth(e);
    float st = (1. - smoothstep(.04, .04 + aw, abs(e - .17))) * step(.42, fract(vRUv.y * 8.5));
    diffuseColor.rgb = mix(diffuseColor.rgb, uThread, st * .9);
  }`,
  // the table: blurred wood, darker in the island's shadow
  table: /* glsl */`{
    vec2 p = vWPos.xz;
    diffuseColor.rgb *= .85 + .3 * vnoise(vec2(p.x * .35, p.y * 4.)) ;
    diffuseColor.rgb *= mix(.45, 1., smoothstep(-.2, 2.2, islandSd(p)));
  }`,
};

// Makes a Lambert/Standard material follow the look: dusk outside the visibility mask (emissive light
// stays), plus an optional surface pattern from SURF. fixedVis: a constant visibility instead of the mask;
// minVis: a floor for the mask (game objects stay readable in the dusk).
export function stylize(mat, surf = '', fixedVis = -1, minVis = 0) {
  const mask = fixedVis >= 0 ? `vec2(${fixedVis.toFixed(3)}, 0.)`
    : minVis > 0 ? `max(visAt(vWPos), vec2(${minVis.toFixed(3)}, 0.))` : 'visAt(vWPos)';
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;\nvarying vec2 vRUv;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        { vec4 wp = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            wp = instanceMatrix * wp;
          #endif
          vWPos = (modelMatrix * wp).xyz; vRUv = uv; }`);
    let fs = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + COMMON);
    if (surf) fs = fs.replace('#include <color_fragment>', '#include <color_fragment>\n' + SURF[surf]);
    sh.fragmentShader = fs.replace('#include <opaque_fragment>', `{
        vec2 vm = ${mask};
        vec3 lit = outgoingLight - totalEmissiveRadiance;
        vec3 dusk = duskOf(lit) + uSpill * diffuseColor.rgb * vm.g * smoothstep(.45, 0., vWPos.y); // pools on the ground only
        outgoingLight = mix(dusk, lit, vm.x) + totalEmissiveRadiance;
      }
      #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => `tw-look-${surf}${fixedVis}/${minVis}`;
  return mat;
}

const roundRect = (hw, hd, r) => {
  const s = new THREE.Shape();
  s.moveTo(-hw + r, -hd);
  s.lineTo(hw - r, -hd); s.quadraticCurveTo(hw, -hd, hw, -hd + r);
  s.lineTo(hw, hd - r); s.quadraticCurveTo(hw, hd, hw - r, hd);
  s.lineTo(-hw + r, hd); s.quadraticCurveTo(-hw, hd, -hw, hd - r);
  s.lineTo(-hw, -hd + r); s.quadraticCurveTo(-hw, -hd, -hw + r, -hd);
  return s;
};

// Island half-sizes for a level: the towers' extent around the board centre plus a margin.
export function islandFor(towers) {
  const ext = (k, c) => Math.max(...towers.map(t => Math.abs(t[k] - c)));
  return {
    hw: Math.min(I.hw, Math.max(I.minHw, ext('x', BOARD.w / 2) + I.margin)),
    hd: Math.min(I.hd, Math.max(I.minHd, ext('z', BOARD.h / 2) + I.margin)),
  };
}

const slabTop = stylize(new THREE.MeshLambertMaterial({ color: LOOK.meadow }), 'ground');
const slabSide = stylize(new THREE.MeshLambertMaterial({ color: LOOK.earth }), 'earth');
const tableMat = stylize(new THREE.MeshLambertMaterial({ color: LOOK.table }), 'table', LOOK.tableVis);

// The island slab (top at y = 0, thick earth side) and the table under it, for half-sizes hw × hd.
export function makeStage(hw, hd) {
  U.uIsland.value.set(hw, hd, I.r);
  const g = new THREE.Group();
  const bt = 0.07;
  const geo = new THREE.ExtrudeGeometry(roundRect(hw - bt, hd - bt, I.r - bt), {
    depth: I.depth, bevelEnabled: true, bevelThickness: bt, bevelSize: bt, bevelSegments: 3, curveSegments: 10,
  });
  geo.rotateX(-Math.PI / 2).translate(0, -(I.depth + bt), 0);
  const slab = new THREE.Mesh(geo, [slabTop, slabSide]);
  slab.receiveShadow = true; slab.castShadow = true;
  g.add(slab);
  const table = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), tableMat);
  table.rotation.x = -Math.PI / 2; table.position.y = -I.depth - 2 * bt - 0.01; table.receiveShadow = true;
  g.add(table);
  g.traverse(o => { if (o.isMesh) o.userData.own = true; });
  return g;
}

const feltOf = c => stylize(new THREE.MeshLambertMaterial({ color: c }), 'felt', -1, LOOK.objVis);
const FELT = { plain: feltOf(LOOK.felt), forest: feltOf(LOOK.feltForest), pass: feltOf(LOOK.feltPass), bridge: feltOf(LOOK.felt) };
const feltUnder = stylize(new THREE.MeshLambertMaterial({ color: 0x7a5a34 }), '', -1, LOOK.objVis);
const hiMat = new THREE.MeshBasicMaterial({ color: 0xffc15a, transparent: true, opacity: 0.85, depthWrite: false });
const objMat = c => stylize(new THREE.MeshLambertMaterial({ color: c }), '', -1, LOOK.objVis);
const BR = { plank: objMat(LOOK.plank), rail: objMat(LOOK.rail), water: objMat(LOOK.water), bank: objMat(LOOK.bank) };

// M14: a plank bridge over a stream between `inset` cells from each end of a road of length len (local frame:
// the road runs along z). The stream crosses under it, wider than the road, so the bridge reads at a glance.
function addBridge(group, len, inset) {
  const P = Math.max(0.4, len - 2 * inset), half = P / 2, w = LOOK.roadW + 0.16, n = Math.max(3, Math.round(P / 0.13));
  const planks = [], rails = [];
  for (let i = 0; i < n; i++) {
    const z = -half + (i + 0.5) * P / n;
    planks.push(new THREE.BoxGeometry(w, 0.035, P / n - 0.025).translate(0, 0.04 + (i % 2) * 0.004, z));
  }
  for (const x of [-w / 2 - 0.02, w / 2 + 0.02]) {
    rails.push(new THREE.BoxGeometry(0.035, 0.035, P + 0.06).translate(x, 0.14, 0));
    for (let i = 0, m = Math.max(2, Math.round(P / 0.42)); i <= m; i++) rails.push(new THREE.BoxGeometry(0.045, 0.15, 0.045).translate(x, 0.075, -half + i * P / m));
  }
  const mesh = (geo, mat, cast) => { const o = new THREE.Mesh(geo, mat); o.castShadow = cast; o.receiveShadow = true; o.userData.own = true; group.add(o); return o; };
  mesh(mergeGeometries(planks), BR.plank, true);
  mesh(mergeGeometries(rails), BR.rail, true);
  const al = Math.max(0.2, half - 0.22); // the stream runs across the road, a little narrower than the bridge is long
  mesh(new THREE.ShapeGeometry(roundRect(1.1, al + 0.09, Math.min(al, 0.3)), 8).rotateX(-Math.PI / 2).translate(0, 0.006, 0), BR.bank, false);
  mesh(new THREE.ShapeGeometry(roundRect(1.0, al, Math.min(al, 0.26)), 8).rotateX(-Math.PI / 2).translate(0, 0.01, 0), BR.water, false);
}

// A felt road between two world points, trimmed under the towers. Returns { group, hi } (hi = highlight).
// M14: kind 'forest' / 'pass' tint the felt (trees and rocks along it come from the view), 'bridge' adds the bridge.
export function makeRoad(A, B, k = 0, kind = null, bridgeIn = 0.45) {
  const d = B.clone().sub(A), len = d.length(), trim = 0.32, L = Math.max(0.05, len - 2 * trim);
  const mid = A.clone().add(B).multiplyScalar(0.5), rot = Math.atan2(d.x, d.z);
  const group = new THREE.Group();
  group.position.set(mid.x, 0, mid.z); group.rotation.y = rot;
  const ribbon = (w, mat, y, uv) => {
    const geo = new THREE.PlaneGeometry(w, L, 1, Math.max(1, Math.round(L * 2))).rotateX(-Math.PI / 2);
    if (uv) { const a = geo.attributes.uv; for (let i = 0; i < a.count; i++) a.setY(i, a.getY(i) * L); }
    const m = new THREE.Mesh(geo, mat); m.position.y = y; m.receiveShadow = true; m.userData.own = true;
    group.add(m); return m;
  };
  ribbon(LOOK.roadW + 0.05, feltUnder, 0.012 + k * 0.0004);
  ribbon(LOOK.roadW, FELT[kind] || FELT.plain, 0.026 + k * 0.0004, true);
  const hi = ribbon(0.13, hiMat, 0.03 + k * 0.0004); hi.visible = false; hi.renderOrder = 2;
  if (kind === 'bridge') addBridge(group, len, bridgeIn);
  return { group, hi };
}

// Visibility mask: a small canvas; red where the player sees, green where foreign windows light the ground.
// Lights are { x, z (world), r, a, g } (g: a lamp spill instead of sight), or { all, a }: sight everywhere.
export class VisMask {
  constructor() {
    const R = LOOK.rect;
    this.c = document.createElement('canvas');
    this.c.width = R.w * R.px; this.c.height = R.h * R.px;
    this.g = this.c.getContext('2d');
    this.tex = new THREE.CanvasTexture(this.c);
    Object.assign(this.tex, { flipY: false, generateMipmaps: false, minFilter: THREE.LinearFilter, colorSpace: THREE.NoColorSpace });
    U.uVis.value = this.tex;
    U.uVisRect.value.set(R.x0, R.z0, 1 / R.w, 1 / R.h);
    this.draw([]);
  }
  draw(lights) {
    const g = this.g, R = LOOK.rect, s = R.px;
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = '#000'; g.fillRect(0, 0, this.c.width, this.c.height);
    g.globalCompositeOperation = 'lighter';
    for (const L of lights) {
      if (L.all) { g.fillStyle = `rgba(255,0,0,${L.a})`; g.fillRect(0, 0, this.c.width, this.c.height); continue; } // M15: the dusk
      if (L.a <= 0.002 || L.r <= 0.01) continue;
      const cx = (L.x - R.x0) * s, cy = (L.z - R.z0) * s;
      const r0 = Math.max(0, L.r - LOOK.visEdge) * s, r1 = (L.r + LOOK.visEdge) * s;
      const gr = g.createRadialGradient(cx, cy, r0, cx, cy, r1);
      const rgb = L.g ? '0,255,0' : '255,0,0';
      for (const [t, v] of [[0, 1], [0.25, 0.84], [0.5, 0.5], [0.75, 0.16], [1, 0]]) gr.addColorStop(t, `rgba(${rgb},${v * L.a})`);
      g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, r1, 0, Math.PI * 2); g.fill();
    }
    this.tex.needsUpdate = true;
  }
}
