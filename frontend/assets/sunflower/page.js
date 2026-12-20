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

/* Fast first load: the page (sky, text, buttons) paints and becomes usable first. Only after the browser
   has finished loading and has a quiet moment do we build the flower, compile its shaders off the main path,
   draw one frame, and then fade it in ("ready"). Until then nothing here blocks the page. */
const pageLoaded = document.readyState === 'complete' ? Promise.resolve() : new Promise((r) => addEventListener('load', r, { once: true }));
const idle = () => new Promise((r) => ('requestIdleCallback' in window ? requestIdleCallback(() => r(), { timeout: 1200 }) : setTimeout(r, 200)));
const painted = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

pageLoaded.then(painted).then(idle).then(() => {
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

  let px = 0, py = 0, shown = false, born = -1;
  SF.onFrame = (cur, dt, T) => {
    if (born < 0) born = T;
    const intro = REDUCED ? 1 : Math.min(1, (T - born) / 1.6), rise = 1 - Math.pow(1 - intro, 3);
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
    flower.setOpen(cur.open * (.55 + .45 * rise), T, { bloom: !REDUCED, flutter: sway });
    flower.updateStem(Math.min(-Hw / 2 - 1.2, flower.head.position.y - 7 * sc), { T, sway: sway });
    light.follow(flower, camera);

    renderer.render(scene, camera);
    if (!shown) { shown = true; SF.ready && SF.ready(); }
  };
}
