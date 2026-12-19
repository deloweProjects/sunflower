/* Light for the sunflower: an outdoor sky for reflections and soft fill, a low warm sun from the front-left that
   casts the shadows, and a golden back light that shines through the petals. Shared by the home page and the lab. */
import * as THREE from 'three';
import { TRANSLUCENT } from './flower.js';

export const LIGHT = {
  sunDir: new THREE.Vector3(-4, 5, 7).normalize(),
  sun: [0xfff8ec, 2.2],
  backDir: new THREE.Vector3(3, 4, -7).normalize(),
  back: [0xffe7b0, 2.2],
  sky: [0xf6f6ff, 0x3a3418, .55],
  envIntensity: .55,
  translucentColor: new THREE.Color(1, .9, .6),
};

/* the sky the flower reflects: warm overhead, bright near the horizon, dark earth below, with a sun disc */
function skyScene() {
  const s = new THREE.Scene();
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { sun: { value: LIGHT.sunDir } },
    vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `varying vec3 d; uniform vec3 sun;
      void main(){
        float h = d.y;
        vec3 top = vec3(.62,.74,.95), hor = vec3(1.,.9,.7), gnd = vec3(.22,.17,.08);
        vec3 c = h > 0. ? mix(hor, top, pow(h, .6)) : mix(hor * .6, gnd, pow(-h, .4));
        float s = max(0., dot(d, sun));
        c += vec3(1., .92, .75) * (pow(s, 900.) * 40. + pow(s, 12.) * .6);
        gl_FragColor = vec4(c, 1.);
      }`,
  });
  s.add(new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), mat));
  return s;
}

export function createLighting(renderer, scene, { low = false } = {}) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(skyScene(), .02).texture;
  scene.environmentIntensity = LIGHT.envIntensity;
  pmrem.dispose();

  const hemi = new THREE.HemisphereLight(...LIGHT.sky);
  const sun = new THREE.DirectionalLight(...LIGHT.sun);
  sun.castShadow = true;
  const ms = low ? 1024 : 2048;
  sun.shadow.mapSize.set(ms, ms);
  sun.shadow.bias = -.0004; sun.shadow.normalBias = .015; sun.shadow.radius = 5; sun.shadow.blurSamples = 16;
  const back = new THREE.DirectionalLight(...LIGHT.back);
  scene.add(hemi, sun, back, back.target);
  TRANSLUCENT.color.value.copy(LIGHT.translucentColor);
  const tmp = new THREE.Vector3();

  return {
    hemi, sun, back,
    /* keep the shadow camera wrapped around the flower so shadows stay sharp at any size */
    follow(flower, camera) {
      const h = flower.head, sc = Math.max(.2, h.scale.x);
      sun.position.copy(h.position).addScaledVector(LIGHT.sunDir, 10 * Math.max(1, sc));
      sun.target = h;
      const c = sun.shadow.camera, e = 2.2 * sc;
      c.left = -e; c.right = e; c.top = e; c.bottom = -e; c.near = .1; c.far = 20 * Math.max(1, sc); c.updateProjectionMatrix();
      back.position.copy(h.position).addScaledVector(LIGHT.backDir, 10); back.target.position.copy(h.position);
      /* translucency wants the back light's direction in view space */
      camera.updateMatrixWorld();
      TRANSLUCENT.dir.value.copy(tmp.copy(LIGHT.backDir)).transformDirection(camera.matrixWorldInverse);
    },
  };
}

export function setupRenderer(renderer, { low = false } = {}) {
  renderer.setPixelRatio(Math.min(devicePixelRatio, low ? 1.6 : 1.8));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  /* Neutral keeps the petals' gold where ACES bleaches bright yellow toward cream */
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
}
