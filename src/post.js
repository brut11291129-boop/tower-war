// Post-processing (ART_BIBLE): bloom only on fire, ACES, tilt-shift on the top and bottom, soft vignette.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

export const POST = {
  bloom: 0.6, bloomRadius: 0.55, bloomThreshold: 0.85, // threshold in linear light: only windows and fire pass
  tilt: 3.5, tiltBand: 0.2, tiltFocus: 0.52,          // blur px at the edge, sharp band half-height, band centre (uv.y)
  tiltBandTall: 0.43,                                  // an upright phone: the island fills the height, only the rim blurs
  vignette: 0.38,
};

// Separable gaussian whose radius grows away from a horizontal sharp band; the second pass adds the vignette.
const TiltShader = {
  uniforms: {
    tDiffuse: { value: null }, uStep: { value: new THREE.Vector2() }, uAmount: { value: POST.tilt },
    uBand: { value: POST.tiltBand }, uFocus: { value: POST.tiltFocus }, uVignette: { value: 0 },
  },
  vertexShader: /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse; uniform vec2 uStep; uniform float uAmount, uBand, uFocus, uVignette;
    varying vec2 vUv;
    void main(){
      float k = uAmount * smoothstep(uBand, .5, abs(vUv.y - uFocus));
      vec2 d = uStep * k;
      vec4 c = texture2D(tDiffuse, vUv) * .2270270;
      c += (texture2D(tDiffuse, vUv + d) + texture2D(tDiffuse, vUv - d)) * .1945946;
      c += (texture2D(tDiffuse, vUv + 2. * d) + texture2D(tDiffuse, vUv - 2. * d)) * .1216216;
      c += (texture2D(tDiffuse, vUv + 3. * d) + texture2D(tDiffuse, vUv - 3. * d)) * .0540541;
      c += (texture2D(tDiffuse, vUv + 4. * d) + texture2D(tDiffuse, vUv - 4. * d)) * .0162162;
      vec2 v = vUv - .5; v.x *= .8;
      c.rgb *= mix(1., smoothstep(.85, .2, length(v)), uVignette);
      gl_FragColor = c;
    }`,
};

// M18/M20/M21: the weather's grade on the finished frame. Heat: a warm cast and a haze that ripples upwards;
// storm: a cold, greyer, darker picture; blood moon: a crimson cast. Off (skipped) when there is no such weather.
export const GRADE = { haze: 0.0016, warm: [1.07, 1.0, 0.86], gloom: 0.4, gloomDark: 0.22, blood: [1.1, 0.86, 0.84] };
const WeatherShader = {
  uniforms: {
    tDiffuse: { value: null }, uTime: { value: 0 }, uHeat: { value: 0 }, uGloom: { value: 0 }, uBlood: { value: 0 },
    uHaze: { value: GRADE.haze }, uWarm: { value: new THREE.Vector3(...GRADE.warm) }, uBloodTint: { value: new THREE.Vector3(...GRADE.blood) },
    uGloomK: { value: new THREE.Vector2(GRADE.gloom, GRADE.gloomDark) },
  },
  vertexShader: TiltShader.vertexShader,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse; uniform float uTime, uHeat, uGloom, uBlood, uHaze; uniform vec3 uWarm, uBloodTint; uniform vec2 uGloomK;
    varying vec2 vUv;
    void main(){
      float w = sin(vUv.y * 95. - uTime * 6.5) * .6 + sin(vUv.y * 41. - uTime * 3.7 + vUv.x * 8.) * .4;
      vec4 c = texture2D(tDiffuse, vUv + vec2(w * uHaze * uHeat, 0.));
      c.rgb *= mix(vec3(1.), uWarm, uHeat);
      float l = dot(c.rgb, vec3(.2126, .7152, .0722));
      c.rgb = mix(c.rgb, vec3(l) * vec3(.86, .92, 1.05), uGloomK.x * uGloom) * (1. - uGloomK.y * uGloom);
      c.rgb *= mix(vec3(1.), uBloodTint, uBlood);
      gl_FragColor = c;
    }`,
};

export class Post {
  constructor(renderer, scene, camera) {
    this.renderer = renderer;
    const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
    const c = this.composer = new EffectComposer(renderer, rt);
    c.addPass(new RenderPass(scene, camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), POST.bloom, POST.bloomRadius, POST.bloomThreshold);
    c.addPass(this.bloom);
    c.addPass(new OutputPass());
    this.wx = new ShaderPass(WeatherShader); this.wx.enabled = false;
    c.addPass(this.wx);
    this.tiltH = new ShaderPass(TiltShader); this.tiltV = new ShaderPass(TiltShader);
    this.tiltV.uniforms.uVignette.value = POST.vignette;
    c.addPass(this.tiltH); c.addPass(this.tiltV);
  }
  setSize(w, h) {
    const pr = this.renderer.getPixelRatio();
    this.composer.setPixelRatio(pr);
    this.composer.setSize(w, h);
    const W = w * pr, H = h * pr;
    this.tiltH.uniforms.uStep.value.set(1 / W, 0);
    this.tiltV.uniforms.uStep.value.set(0, 1 / H);
    const band = w / h < 0.75 ? POST.tiltBandTall : POST.tiltBand;
    this.tiltH.uniforms.uBand.value = this.tiltV.uniforms.uBand.value = band;
  }
  // heat, gloom, blood: 0..1 each; the pass is skipped while all are near zero
  weather(time, heat, gloom, blood) {
    const u = this.wx.uniforms;
    u.uTime.value = time; u.uHeat.value = heat; u.uGloom.value = gloom; u.uBlood.value = blood;
    this.wx.enabled = heat + gloom + blood > 0.005;
  }
  render() { this.composer.render(); }
}
