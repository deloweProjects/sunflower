/* The home page's flower. The page's scroll engine (inline in index.html) eases window.SF.cur between the
   [data-pose] keyframes; this file turns that pose into the 3D flower and draws it every frame.
   Pose units: x, y from -1 to 1 across the viewport, s = flower width as a fraction of min(width, height),
   angles in degrees, open 0..1, o = opacity. */
import * as THREE from 'three';
import { createSunflower } from './flower.js';
import { createLighting, setupRenderer } from './lighting.js';

const SF = window.SF, stage = document.getElementById('stage');
const LOW = Math.min(innerWidth, innerHeight) < 700 || (navigator.hardwareConcurrency || 8) <= 4;
const DARK = matchMedia('(prefers-color-scheme:dark)');
const REDUCED = matchMedia('(prefers-reduced-motion:reduce)').matches;
const D2R = Math.PI / 180;

/* Load as fast as possible without holding up the page: this module and its files are preloaded from the
   page's <head>, and the flower is built as soon as the headline has been painted (not after every image
   and font has arrived). The headline's move is a compositor transition, so building here doesn't stall it.
   Once the first frame is drawn, SF.ready() lets the page fade the flower in. */
const painted = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

painted().then(() => {
  let renderer = null;
  try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' }); } catch (e) { /* no WebGL */ }
  if (renderer && SF) start(renderer);
  else if (SF && SF.fallback) SF.fallback();
});

async function start(renderer) {
  setupRenderer(renderer, { low: LOW });
  renderer.setClearColor(0x000000, 0);
  stage.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, .1, 100);
  camera.position.set(0, 0, 12);
  const light = createLighting(renderer, scene, { low: LOW });
  const flower = createSunflower({ low: LOW, renderer });
  scene.add(flower.root);

  let W = 0, H = 0;
  function resize() {
    W = stage.clientWidth; H = stage.clientHeight;
    renderer.setSize(W, H, false);
    camera.aspect = W / H; camera.updateProjectionMatrix();
  }
  resize(); addEventListener('resize', resize);
  const base = renderer.toneMappingExposure;
  function exposure() { renderer.toneMappingExposure = DARK.matches ? base * .78 : base; }
  exposure(); DARK.addEventListener && DARK.addEventListener('change', exposure);

  // compile every shader before the first visible frame, so the fade-in never stutters
  try { if (renderer.compileAsync) await renderer.compileAsync(scene, camera); } catch (e) { /* compiles on first render instead */ }

  /* the entrance: the flower is drawn closed while still invisible, and when the page fades it in (#stage.gl)
     it rises a touch and its petals open over ~2.4 s */
  /* Keeping it smooth:
     - when the flower is just idling (no scroll, intro done) it is drawn at ~30 fps instead of 60; the sway is
       slow enough that nobody can tell, and it halves the GPU work most of the time
     - if frames still come in slow, the drawing resolution steps down (and back up when there's headroom)
     - nothing is drawn while the flower is faded out */
  const maxPR = renderer.getPixelRatio(), minPR = Math.min(maxPR, 1);
  let pr = maxPR, slow = 0, fast = 0, skip = false, lastPose = '';
  function adapt(dt) {
    if (dt > .026) { slow++; fast = 0; } else if (dt < .018) { fast++; slow = 0; }
    if (slow > 40 && pr > minPR) { pr = Math.max(minPR, pr - .15); renderer.setPixelRatio(pr); resize(); slow = 0; }
    if (fast > 240 && pr < maxPR) { pr = Math.min(maxPR, pr + .1); renderer.setPixelRatio(pr); resize(); fast = 0; }
  }

  let px = 0, py = 0, shown = false, born = -1;
  SF.onFrame = (cur, dt, T) => {
    if (shown && cur.o < .02) return;
    const pose = cur.x.toFixed(3) + cur.y.toFixed(3) + cur.s.toFixed(3) + cur.rx.toFixed(1) + cur.ry.toFixed(1) + cur.rz.toFixed(1) + (SF.px || 0).toFixed(2) + (SF.py || 0).toFixed(2);
    const idling = shown && born >= 0 && T - born > 3 && pose === lastPose;
    lastPose = pose;
    if (idling && (skip = !skip)) return;
    if (shown) adapt(dt);
    if (born < 0 && stage.classList.contains('gl')) { born = T; flower.restartBloom(); }
    const intro = REDUCED ? 1 : born < 0 ? 0 : Math.min(1, (T - born) / 2.4), rise = 1 - Math.pow(1 - intro, 3);
    const Hw = 2 * camera.position.z * Math.tan(camera.fov * D2R / 2), Ww = Hw * camera.aspect;
    const pxw = H / Hw, sc = cur.s * Math.min(W, H) / (flower.DIAMETER * pxw);
    const sway = REDUCED ? 0 : 1, k = 1 - Math.exp(-dt * 3);
    px += (SF.px - px) * k; py += (SF.py - py) * k;

    flower.setPose({
      x: cur.x * Ww / 2, y: cur.y * Hw / 2 + Math.sin(T * .7) * .03 * sc * sway - (1 - rise) * .6 * sc, scale: sc * (.92 + .08 * rise),
      rx: cur.rx * D2R + py * .3 + Math.sin(T * .55) * .02 * sway,
      ry: cur.ry * D2R + px * .45 + Math.sin(T * .4) * .03 * sway,
      rz: -cur.rz * D2R + Math.sin(T * .45) * .02 * sway,
    });
    flower.setOpen(born < 0 ? 0 : cur.open, T, { bloom: !REDUCED, flutter: sway });
    flower.updateStem(Math.min(-Hw / 2 - 1.2, flower.head.position.y - 7 * sc), { T, sway: sway });
    light.follow(flower, camera);

    renderer.render(scene, camera);
    if (!shown) { shown = true; SF.ready && SF.ready(); }
  };
}
