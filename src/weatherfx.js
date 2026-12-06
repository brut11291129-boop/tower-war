// M19 volcano and M20 thundercloud: the 3D pieces of the new weather (the screen layer is sky.js, the grade post.js).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LOOK, stylize } from './look.js';

export const WXLOOK = {
  // light per weather (lerped from the day's sun 0xffe2b8 and sky 0xcfdcf5)
  heatSun: 0xffc27a, heatSky: 0xf3e0bc, heatSunUp: 0.15,      // heat: a warmer, a little stronger sun
  rainSky: 0x9aa6ba, rainDim: 0.42, rainSkyDim: 0.3,          // storm: the sun loses this share, the sky that
  moonSun: 0xffb09c, moonDusk: [0.11, 0.025, 0.045], moonBg: 0x220a10, // blood moon: the dusk turns crimson
  rock: 0x6e5a4a, ash: 0x3b3230, lava: [2.6, 0.75, 0.12],    // the volcano: earthy foot, dark ash top, glowing lava
  smoke: 0x5e5652, stone: [2.8, 1.0, 0.22], fire: [2.4, 0.9, 0.2], spark: [3, 1.6, 0.5],
  cloudY: 2.1, cloudLight: 0xb9c0cb, cloudDark: 0x434955, cloudShadow: 0.42, bolt: [2.2, 2.6, 3.2],
  fly: 1.0, // seconds a volcanic stone flies (it lands when the mark runs out)
};

const glow = rgb => new THREE.MeshBasicMaterial({ color: new THREE.Color(...rgb) }); // above the bloom threshold
export const fireMat = glow(WXLOOK.fire), sparkMat = glow(WXLOOK.spark), boltMat = glow(WXLOOK.bolt);
export const stoneGeo = new THREE.IcosahedronGeometry(0.17, 0), stoneMat = glow(WXLOOK.stone);

// A smoking cone with a glowing crater and three lava runs down its sides; about 2.6 cells across, 1.5 high.
// userData: lava (material to pulse), crater (local point the smoke and stones leave from), light.
export function makeVolcano() {
  const g = new THREE.Group();
  // profile bottom-up (so the lathe's normals face out): the foot, the slope, the rim, down into the crater
  const prof = [[1.3, 0], [1.24, 0.05], [1.08, 0.28], [0.86, 0.68], [0.62, 1.12], [0.44, 1.44], [0.36, 1.5], [0.3, 1.36], [0, 1.32]];
  const geo = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 9);
  const pos = geo.attributes.position, col = [], a = new THREE.Color(WXLOOK.rock), b = new THREE.Color(WXLOOK.ash), c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) { c.copy(a).lerp(b, Math.min(1, pos.getY(i) / 1.3)); col.push(c.r, c.g, c.b); }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const cone = new THREE.Mesh(geo, stylize(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), '', -1, LOOK.objVis));
  cone.castShadow = true; cone.receiveShadow = true; cone.userData.own = true;
  g.add(cone);
  const lava = glow(WXLOOK.lava);
  const pool = new THREE.Mesh(new THREE.CircleGeometry(0.31, 12), lava);
  pool.rotation.x = -Math.PI / 2; pool.position.y = 1.37; pool.userData.own = true;
  g.add(pool);
  const runs = [];
  for (const az of [0.5, 2.6, 4.4]) { // a run from the rim down the slope, just above the faceted surface
    const p1 = new THREE.Vector3(Math.cos(az) * 0.47, 1.42, Math.sin(az) * 0.47), p2 = new THREE.Vector3(Math.cos(az) * 1.05, 0.42, Math.sin(az) * 1.05);
    const len = p1.distanceTo(p2), r = new THREE.BoxGeometry(0.07, len, 0.035);
    r.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), p1.clone().sub(p2).normalize()));
    r.translate((p1.x + p2.x) / 2, (p1.y + p2.y) / 2, (p1.z + p2.z) / 2);
    runs.push(r);
  }
  const run = new THREE.Mesh(mergeGeometries(runs), lava); run.userData.own = true;
  g.add(run);
  const light = new THREE.PointLight(0xff7a2a, 2.5, 3.5, 1.6); light.position.y = 1.7;
  g.add(light);
  g.userData = { lava, crater: new THREE.Vector3(0, 1.45, 0), light };
  return g;
}

// A thundercloud: a clump of soft grey balls and its round shadow on the meadow (the shadow is a separate mesh,
// so it stays on the ground while the cloud floats). userData: mat, shadow.
const cloudGeo = new THREE.IcosahedronGeometry(1, 1);
const BALLS = [[0, 0, 0, 0.42], [0.38, -0.05, 0.08, 0.32], [-0.36, -0.04, -0.05, 0.34], [0.16, 0.18, -0.12, 0.3], [-0.14, 0.16, 0.14, 0.28], [0.6, -0.1, -0.1, 0.22], [-0.6, -0.1, 0.1, 0.22]];
export function makeCloud() {
  const mat = new THREE.MeshLambertMaterial({ color: WXLOOK.cloudLight, transparent: true, opacity: 0, flatShading: true, emissive: 0x000000 });
  const g = new THREE.Group();
  for (const [x, y, z, r] of BALLS) { const m = new THREE.Mesh(cloudGeo, mat); m.position.set(x, y, z); m.scale.set(r, r * 0.8, r); g.add(m); }
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.72, 28), new THREE.MeshBasicMaterial({ color: 0x0b0f1a, transparent: true, opacity: 0, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.userData.own = true; shadow.renderOrder = 4;
  g.userData = { mat, shadow };
  return g;
}

// The red target ring a volcano mark puts round a tower (it tightens as the stone comes).
export function makeMark() {
  const m = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.8, 40), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 0.28, 0.12), transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.userData.own = true; m.renderOrder = 4;
  return m;
}
