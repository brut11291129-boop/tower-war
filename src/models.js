// Models from the Blender kit (assets/models/kit.glb, built by art/build_kit.py) and small primitives
// for effects. Kit conventions: 1 unit = 1 cell, front = +z, M_Palette (atlas), M_Team (recoloured per
// owner here), M_Glow (window light, per owner); towers carry a "top" empty, forges "chimney" empties.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { stylize, LOOK } from './look.js';

export const COLORS = { p: 0x3a6fd8, e: 0xc8463a, e2: 0x8a4f7d, e3: 0xd98a2b, n: 0xb8b0a0 };
// Window light: warm #FFC15A only for the player; enemies burn a dimmer ember, neutrals a pale candle.
const GLOW = { p: [0xffc15a, 3.2], n: [0xe6d6b0, 0.9], enemy: [0xff7a5c, 2.2] };
const TOWER = { war: 'SM_War_', elf: 'SM_Elf_', forge: 'SM_Forge_', fort: 'SM_Fort_' };
const UNIT = { war: 'SK_Warrior', elf: 'SK_Elf', dwarf: 'SK_Dwarf' };

let KIT = null, palette = null, paletteObj = null; // props vs game objects (objects keep a floor of daylight)
const teamMats = {}, glowMats = {}, plain = new Map();
const obj = mat => stylize(mat, '', -1, LOOK.objVis);

export async function loadKit(url = 'assets/models/kit.glb') {
  const gltf = await new GLTFLoader().loadAsync(url);
  gltf.scene.updateMatrixWorld(true);
  KIT = new Map(gltf.scene.children.map(o => [o.name, o]));
  let map = null;
  gltf.scene.traverse(o => { if (o.isMesh && o.material.name === 'M_Palette') map = o.material.map; });
  Object.assign(map, { magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter, generateMipmaps: false });
  palette = stylize(new THREE.MeshLambertMaterial({ map }));
  paletteObj = obj(new THREE.MeshLambertMaterial({ map }));
}

const teamMat = o => teamMats[o] || (teamMats[o] = obj(new THREE.MeshLambertMaterial({ color: COLORS[o] ?? COLORS.n })));
function glowMat(o) {
  if (glowMats[o]) return glowMats[o];
  const [c, k] = GLOW[o] || GLOW.enemy;
  return (glowMats[o] = obj(new THREE.MeshLambertMaterial({ color: c, emissive: c, emissiveIntensity: k })));
}
const matFor = (name, owner, prop = false) =>
  name === 'M_Team' ? teamMat(owner) : name === 'M_Glow' ? glowMat(owner) : prop ? palette : paletteObj;

// A copy of a kit object at the origin with the owner's materials.
function kitCopy(name, owner) {
  const src = KIT.get(name);
  if (!src) throw new Error('kit has no ' + name);
  const o = src.clone(true);
  o.position.set(0, 0, 0);
  o.traverse(m => {
    if (!m.isMesh) return;
    m.material = matFor(m.material.name, owner);
    m.castShadow = true; m.receiveShadow = true;
  });
  return o;
}

// Tower of a type (war | elf | forge | fort) for an owner and level. userData.top = label height,
// userData.chimneys = smoke points (local).
export function makeTower(type, owner, lvl) {
  const o = kitCopy(TOWER[type] + lvl, owner);
  const g = new THREE.Group(); g.add(o);
  g.userData.top = o.children.find(c => c.name.startsWith('top'))?.position.y ?? 1.5;
  g.userData.chimneys = o.children.filter(c => c.name.startsWith('chimney')).map(c => c.position.clone());
  return g;
}

// One soldier figurine on its base. userData.body bobs while walking.
export function makeUnit(type, owner) {
  const g = new THREE.Group(), body = kitCopy(UNIT[type], owner);
  g.add(body);
  g.userData.body = body; g.userData.baseY = 0;
  return g;
}

export const makeArrow = () => kitCopy('SM_Arrow', 'n');

// Many copies of a prop as instanced meshes (one draw call per material). mats = Matrix4[].
export function makeInstanced(name, mats) {
  const src = KIT.get(name), g = new THREE.Group();
  const inv = src.matrixWorld.clone().invert();
  src.traverse(m => {
    if (!m.isMesh) return;
    const geo = m.geometry.clone().applyMatrix4(inv.clone().multiply(m.matrixWorld));
    const im = new THREE.InstancedMesh(geo, matFor(m.material.name, 'n', true), mats.length);
    mats.forEach((M, i) => im.setMatrixAt(i, M));
    im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false; im.userData.own = true;
    g.add(im);
  });
  return g;
}

// Plain stylized material for effects (smoke, dust).
export function M(color) {
  if (!plain.has(color)) plain.set(color, stylize(new THREE.MeshLambertMaterial({ color })));
  return plain.get(color);
}
