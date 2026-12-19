/* Painted textures for the sunflower. Everything is drawn on canvases at start-up, so there are no image files to load.
   Each function returns three.js textures; tweak the colours and counts here to change the look. */
import * as THREE from 'three';

export const rnd = (a, b) => a + Math.random() * (b - a);
export const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
let ANISO = 8;
export function setAnisotropy(n) { ANISO = n; }

function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function toTex(c, { color = true, repeat = false } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = ANISO;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
/* soft blotches: the uneven colour every real petal and leaf has */
function blotches(g, w, h, n, rMin, rMax, colorFn, blur) {
  g.save(); if (blur) g.filter = `blur(${blur}px)`;
  for (let i = 0; i < n; i++) {
    g.fillStyle = colorFn();
    g.beginPath(); g.ellipse(Math.random() * w, Math.random() * h, rnd(rMin, rMax), rnd(rMin, rMax) * rnd(1, 3), rnd(0, Math.PI), 0, Math.PI * 2); g.fill();
  }
  g.restore();
}
function specks(g, w, h, n, color, size = 1) {
  g.fillStyle = color;
  for (let i = 0; i < n; i++) g.fillRect(Math.random() * w, Math.random() * h, size, size * rnd(1, 3));
}

/* ---------- ray petal ----------
   The canvas is the petal laid flat: base at the bottom, tip at the top, u across its width.
   A real ray floret is narrow where it joins the head (the claw), widest a little below the middle and runs to an
   acute tip that is sometimes notched. The alpha map cuts that outline, so the geometry under it can stay a strip;
   petalProfile() is the same outline for the geometry, so its ridges follow the veins. */
export function petalProfile(v) {
  const rise = Math.pow(Math.sin(Math.min(1, v / .4) * Math.PI / 2), 1.2);
  let a = .22 + .78 * rise;
  if (v > .45) a *= Math.pow(Math.cos((v - .45) / .55 * Math.PI / 2), .62);
  return a;
}
export function petalTextures(size = 512) {
  const w = size, h = size * 2, STEPS = 96;
  const prof = [];
  let jit = 0;
  const width = rnd(.9, 1);
  for (let i = 0; i <= STEPS; i++) {
    const v = i / STEPS;
    jit = jit * .85 + (Math.random() - .5) * .01;
    prof.push(Math.max(0, Math.min(1, petalProfile(v) * width * .96 + jit * Math.min(1, v * 4))));
  }
  prof[STEPS] = 0;
  const ux = (u, i) => w / 2 + (u - .5) * prof[i] * w;
  const vy = (i) => h * (1 - i / STEPS);
  const notch = Math.random() < .4;

  /* alpha: the outline, slightly softened so the edge antialiases under alphaTest */
  const [ca, ga] = canvas(w, h);
  ga.fillStyle = '#000'; ga.fillRect(0, 0, w, h);
  ga.filter = `blur(${Math.max(.5, w / 512)}px)`;
  ga.fillStyle = '#fff'; ga.beginPath();
  for (let i = 0; i <= STEPS; i++) ga.lineTo(ux(0, i), vy(i));
  for (let i = STEPS; i >= 0; i--) ga.lineTo(ux(1, i), vy(i));
  ga.closePath(); ga.fill();
  if (notch) { ga.fillStyle = '#000'; ga.beginPath(); const cx = w / 2 + rnd(-.05, .05) * w; ga.moveTo(cx - w * .05, 0); ga.lineTo(cx, h * rnd(.015, .035)); ga.lineTo(cx + w * .05, 0); ga.fill(); }
  ga.filter = 'none';

  /* colour: rusty orange at the claw, saturated gold over the blade, a touch lighter and cooler toward the tip */
  const [cc, gc] = canvas(w, h);
  const hue = rnd(-6, 4);
  const gr = gc.createLinearGradient(0, h, 0, 0);
  gr.addColorStop(0, '#6a3000'); gr.addColorStop(.04, '#b06400'); gr.addColorStop(.12, '#f0a800');
  gr.addColorStop(.3, '#ffc000'); gr.addColorStop(.7, '#ffc600'); gr.addColorStop(1, '#ffd014');
  gc.fillStyle = gr; gc.fillRect(0, 0, w, h);
  gc.filter = `hue-rotate(${hue}deg)`; gc.drawImage(cc, 0, 0); gc.filter = 'none';
  blotches(gc, w, h, 70, w * .04, w * .16, () => Math.random() < .5 ? `rgba(240,160,0,${rnd(.04, .1)})` : `rgba(255,230,40,${rnd(.04, .1)})`, w * .03);
  /* the veins run the whole length, crowding together at the claw and the tip; darker where the tissue is thicker */
  const VEINS = 30 + (Math.random() * 8 | 0);
  for (let k = 0; k < VEINS; k++) {
    const u = (k + .5) / VEINS, major = k % 3 === 1;
    gc.strokeStyle = major ? `rgba(210,130,0,${rnd(.16, .26)})` : `rgba(220,140,0,${rnd(.06, .12)})`;
    gc.lineWidth = major ? w * .007 : w * .004;
    gc.beginPath();
    let wob = 0;
    for (let i = 1; i <= STEPS - 3; i++) { wob = wob * .9 + (Math.random() - .5) * .004; gc.lineTo(ux(u + wob, i), vy(i)); }
    gc.stroke();
  }
  /* the inter-vein tissue is thinner and catches more light */
  for (let k = 0; k < VEINS; k++) {
    const u = (k + 1) / VEINS;
    gc.strokeStyle = `rgba(255,235,80,${rnd(.05, .12)})`; gc.lineWidth = w * .006;
    gc.beginPath(); for (let i = 4; i <= STEPS - 6; i++) gc.lineTo(ux(u, i), vy(i)); gc.stroke();
  }
  /* the base sits in the shade of the florets; some tips are sun-worn and go papery brown at the very point */
  const base = gc.createLinearGradient(0, h, 0, h * .8);
  base.addColorStop(0, 'rgba(50,14,0,.75)'); base.addColorStop(.35, 'rgba(70,24,0,.3)'); base.addColorStop(1, 'rgba(70,24,0,0)');
  gc.fillStyle = base; gc.fillRect(0, 0, w, h);
  if (Math.random() < .35) { const tip = gc.createLinearGradient(0, 0, 0, h * .07); tip.addColorStop(0, `rgba(140,70,0,${rnd(.3, .6)})`); tip.addColorStop(1, 'rgba(140,70,0,0)'); gc.fillStyle = tip; gc.fillRect(0, 0, w, h); }
  /* edges a shade deeper: the margin rolls and is seen through two layers */
  gc.save(); gc.globalCompositeOperation = 'source-atop'; gc.lineWidth = w * .03; gc.strokeStyle = 'rgba(230,150,0,.18)'; gc.filter = `blur(${w * .01}px)`;
  gc.beginPath(); for (let i = 0; i <= STEPS; i++) gc.lineTo(ux(0, i), vy(i)); gc.stroke();
  gc.beginPath(); for (let i = 0; i <= STEPS; i++) gc.lineTo(ux(1, i), vy(i)); gc.stroke();
  gc.restore();
  specks(gc, w, h, 400, 'rgba(255,200,30,.25)', 1.2);
  gc.save(); gc.translate(0, h * .8); specks(gc, w, h * .2, 220, 'rgba(100,40,0,.25)', 1.2); gc.restore();

  /* bump: deep grooves along the major veins, shallow ones along the minor, a fine cell grain everywhere */
  const [cb, gb] = canvas(w, h);
  gb.fillStyle = '#808080'; gb.fillRect(0, 0, w, h);
  gb.filter = `blur(${Math.max(1, w / 200)}px)`;
  for (let k = 0; k < VEINS; k++) {
    const u = (k + .5) / VEINS, major = k % 3 === 1;
    gb.strokeStyle = major ? 'rgba(0,0,0,.6)' : 'rgba(0,0,0,.3)'; gb.lineWidth = w * (major ? .012 : .008);
    gb.beginPath(); for (let i = 1; i <= STEPS - 3; i++) gb.lineTo(ux(u, i), vy(i)); gb.stroke();
    gb.strokeStyle = 'rgba(255,255,255,.3)'; gb.lineWidth = w * .014;
    gb.beginPath(); for (let i = 1; i <= STEPS - 3; i++) gb.lineTo(ux(u + .5 / VEINS, i), vy(i)); gb.stroke();
  }
  gb.filter = 'none';
  specks(gb, w, h, 3000, 'rgba(255,255,255,.1)', 1);
  specks(gb, w, h, 2000, 'rgba(0,0,0,.08)', 1);

  return { map: toTex(cc), bumpMap: toTex(cb, { color: false }), alphaMap: toTex(ca, { color: false }) };
}

/* ---------- seed head ----------
   Thousands of disc florets in Vogel's spiral (uv = 0.5 + position / (2R)). From the middle out: a small olive
   centre of tight young buds, then dark purple-brown buds, each with the pointed tip of its chaff scale, then a
   band of florets about to open (their yellow corolla points just showing), then the open florets at the rim,
   which flower.js also builds in 3D. The bump map shapes each bud; the colour carries the shade between them. */
function star(g, x, y, r, rot, n = 5, inner = .45) {
  g.beginPath();
  for (let k = 0; k < n * 2; k++) { const a = rot + k / (n * 2) * Math.PI * 2, rr = k % 2 ? r * inner : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  g.closePath();
}
export function discTextures(size = 1024, N = 3200) {
  const c = size / 2, Rp = c * .99, px = size / 1024;
  const [cm, gm] = canvas(size, size), [cb, gb] = canvas(size, size);
  gm.fillStyle = '#0c0402'; gm.fillRect(0, 0, size, size);
  gb.fillStyle = '#000'; gb.fillRect(0, 0, size, size);
  const cell = Rp / Math.sqrt(N) * 1.78;
  const lerp = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
  const rgb = (a, k = 1) => `rgb(${a.map(x => Math.max(0, Math.min(255, x * k)) | 0).join(',')})`;
  /* body colour by radius: olive -> brown -> purple-brown -> rusty at the rim */
  const stops = [[0, [104, 100, 34]], [.1, [96, 86, 30]], [.2, [70, 44, 18]], [.3, [56, 24, 16]], [.62, [50, 20, 14]], [.76, [74, 32, 12]], [1, [110, 52, 12]]];
  const body = (f) => { for (let k = 1; k < stops.length; k++) if (f <= stops[k][0]) return lerp(stops[k - 1][1], stops[k][1], (f - stops[k - 1][0]) / (stops[k][0] - stops[k - 1][0])); return stops[stops.length - 1][1]; };
  for (let i = 0; i < N; i++) {
    const f = Math.sqrt((i + .5) / N), r = Rp * f, th = i * GOLDEN_ANGLE;
    const x = c + Math.cos(th) * r, y = c - Math.sin(th) * r;
    const s = cell * (f < .15 ? .88 : .82 + .3 * f), k0 = rnd(.75, 1.2), purple = rnd(-12, 12);
    const col = body(f).map((v, j) => v * k0 + (j === 2 ? purple : j === 1 ? -purple * .3 : 0) * (f > .25));
    /* the bud under its chaff scale: a four-sided point in the spiral lattice, lit from the upper left, with a
       dark gap around it. Facets: [radial in, tangential +, radial out, tangential -]. */
    gm.save(); gm.translate(x, y); gm.rotate(-th);
    const a = s * .6, b = s * .52, lit = Math.cos(th + .8), tipOut = f > .12 && f < .8;
    const fac = [[-a, 0, 0, -b], [0, -b, a, 0], [a, 0, 0, b], [0, b, -a, 0]];
    const shade = [1 + .2 * lit, 1 + .2 * Math.sin(th + .8), 1 - .2 * lit, 1 - .2 * Math.sin(th + .8)];
    fac.forEach(([x1, y1, x2, y2], k) => {
      gm.fillStyle = rgb(col, shade[k] * (k === 2 && tipOut ? 1.1 : 1));
      gm.beginPath(); gm.moveTo(tipOut ? s * .12 : 0, 0); gm.lineTo(x1, y1); gm.lineTo(x2, y2); gm.closePath(); gm.fill();
    });
    let g = gm.createRadialGradient(0, 0, 0, 0, 0, s * .62);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(.55, 'rgba(0,0,0,.05)'); g.addColorStop(1, 'rgba(0,0,0,.4)');
    gm.fillStyle = g; gm.beginPath(); gm.moveTo(-a, 0); gm.lineTo(0, -b); gm.lineTo(a, 0); gm.lineTo(0, b); gm.fill();
    /* a glint on the glossy tip of the purple scales, paler tips on the young ones near the middle */
    if (tipOut) {
      gm.fillStyle = f < .3 ? 'rgba(200,190,110,.35)' : `rgba(255,220,200,${rnd(.08, .2)})`;
      gm.beginPath(); gm.arc(s * .12 - s * .06 * lit, -s * .05, s * .06, 0, Math.PI * 2); gm.fill();
    }
    /* florets about to open show a small yellow-green star of closed corolla lobes */
    if ((f > .6 && f < .8 && Math.random() < (f - .6) * 5) || (f < .12 && Math.random() < .3)) {
      gm.fillStyle = f < .12 ? `rgba(170,170,60,.5)` : `rgba(${rnd(190, 230) | 0},${rnd(140, 175) | 0},30,${rnd(.4, .75)})`;
      star(gm, s * .05, 0, s * rnd(.14, .22), rnd(0, 6), 5, .55); gm.fill();
    }
    /* the open band under the 3D florets: orange corollas on dark tubes */
    if (f >= .84) {
      gm.fillStyle = `rgb(${rnd(170, 215) | 0},${rnd(100, 140) | 0},${rnd(5, 25) | 0})`; star(gm, 0, 0, s * .36, rnd(0, 6), 5, .5); gm.fill();
      gm.fillStyle = '#2a1004'; gm.beginPath(); gm.arc(0, 0, s * .14, 0, Math.PI * 2); gm.fill();
    }
    gm.restore();
    gb.save(); gb.translate(x, y); gb.rotate(-th);
    g = gb.createRadialGradient(s * .1, 0, 0, 0, 0, s * .6);
    g.addColorStop(0, '#fff'); g.addColorStop(.5, '#8a8a8a'); g.addColorStop(1, '#000');
    gb.fillStyle = g; gb.beginPath(); gb.moveTo(-s * .56, 0); gb.lineTo(0, -s * .47); gb.lineTo(s * .56, 0); gb.lineTo(0, s * .47); gb.fill();
    gb.restore();
  }
  /* shade: the standing florets at the rim darken the buds just inside them, and the very centre is a little sunken */
  let sh = gm.createRadialGradient(c, c, Rp * .55, c, c, Rp * .82);
  sh.addColorStop(0, 'rgba(0,0,0,0)'); sh.addColorStop(.8, 'rgba(10,2,0,.35)'); sh.addColorStop(1, 'rgba(10,2,0,0)');
  gm.fillStyle = sh; gm.fillRect(0, 0, size, size);
  sh = gm.createRadialGradient(c, c, 0, c, c, Rp * .2);
  sh.addColorStop(0, 'rgba(20,16,0,.3)'); sh.addColorStop(1, 'rgba(20,16,0,0)');
  gm.fillStyle = sh; gm.fillRect(0, 0, size, size);
  /* pollen shed on the outer florets */
  for (let i = 0; i < N * .12; i++) {
    const f = Math.sqrt(rnd(.5, 1)), th = rnd(0, Math.PI * 2), r = Rp * f;
    gm.fillStyle = `rgba(255,${rnd(180, 220) | 0},${rnd(20, 60) | 0},${rnd(.3, .8) * Math.min(1, (f - .7) * 5)})`;
    gm.beginPath(); gm.arc(c + Math.cos(th) * r, c + Math.sin(th) * r, rnd(.5, 1.3) * px, 0, Math.PI * 2); gm.fill();
  }
  return { map: toTex(cm), bumpMap: toTex(cb, { color: false }) };
}

/* ---------- green parts ---------- */
export function bractTexture(size = 256) {
  const w = size, h = size * 2, [c, g] = canvas(w, h);
  const gr = g.createLinearGradient(0, h, 0, 0);
  gr.addColorStop(0, '#24380a'); gr.addColorStop(.55, '#3e6216'); gr.addColorStop(1, '#6a8a26');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
  blotches(g, w, h, 30, w * .05, w * .2, () => `rgba(${Math.random() < .5 ? '20,40,5' : '120,160,60'},.12)`, w * .04);
  g.strokeStyle = 'rgba(15,30,4,.6)'; g.lineWidth = w * .02; g.beginPath(); g.moveTo(w / 2, h); g.lineTo(w / 2, 0); g.stroke();
  for (let k = 1; k < 8; k++) { g.strokeStyle = 'rgba(20,40,6,.25)'; g.lineWidth = w * .006; g.beginPath(); g.moveTo(w * k / 8, h); g.quadraticCurveTo(w * (k / 8 + (k / 8 - .5) * .2), h * .5, w / 2, h * .02); g.stroke(); }
  /* a pale fringe of hairs on the margin, and a dry brown point */
  const edge = g.createLinearGradient(0, 0, w, 0);
  edge.addColorStop(0, 'rgba(200,215,150,.45)'); edge.addColorStop(.12, 'rgba(200,215,150,0)'); edge.addColorStop(.88, 'rgba(200,215,150,0)'); edge.addColorStop(1, 'rgba(200,215,150,.45)');
  g.fillStyle = edge; g.fillRect(0, 0, w, h);
  const tip = g.createLinearGradient(0, 0, 0, h * .12); tip.addColorStop(0, 'rgba(90,70,20,.6)'); tip.addColorStop(1, 'rgba(90,70,20,0)'); g.fillStyle = tip; g.fillRect(0, 0, w, h);
  specks(g, w, h, 1500, 'rgba(225,235,190,.16)', 1);
  return toTex(c);
}
export function hairBump(size = 256) {
  const [c, g] = canvas(size, size);
  g.fillStyle = '#808080'; g.fillRect(0, 0, size, size);
  for (let i = 0; i < size * 10; i++) {
    const x = Math.random() * size, y = Math.random() * size, a = rnd(-.4, .4), l = rnd(1.5, 4) * size / 256;
    g.strokeStyle = `rgba(255,255,255,${rnd(.15, .45)})`; g.lineWidth = 1;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.sin(a) * l, y - Math.cos(a) * l); g.stroke();
  }
  specks(g, size, size, size * 4, 'rgba(0,0,0,.25)', 1);
  return toTex(c, { color: false, repeat: true });
}
export function stemTexture(size = 256) {
  const w = size, h = size * 2, [c, g] = canvas(w, h);
  g.fillStyle = '#44701c'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(${Math.random() < .5 ? '25,55,8' : '140,175,80'},${rnd(.05, .14)})`; g.fillRect(rnd(0, w), 0, rnd(1, 5), h); }
  blotches(g, w, h, 30, w * .05, w * .2, () => `rgba(${Math.random() < .3 ? '110,60,30' : '30,60,10'},.08)`, w * .05);
  specks(g, w, h, 2400, 'rgba(230,240,200,.18)', 1);
  return toTex(c, { repeat: true });
}
/* A big coarse sunflower leaf, laid along u (petiole at u = 0, tip at u = 1) with v across. The geometry carries the
   outline; the alpha map saws teeth into its margin, the bump map raises the veins and puckers the blade between them. */
export function leafTexture(size = 512) {
  const w = size, h = size / 2, [c, g] = canvas(w, h), [cb, gb] = canvas(w, h), [ca, ga] = canvas(w, h);
  const gr = g.createLinearGradient(0, 0, w, 0);
  gr.addColorStop(0, '#2a5210'); gr.addColorStop(.5, '#335f14'); gr.addColorStop(1, '#3b6a18');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
  blotches(g, w, h, 70, w * .02, w * .07, () => `rgba(${Math.random() < .5 ? '15,35,5' : '120,150,50'},${rnd(.06, .14)})`, w * .015);
  gb.fillStyle = '#808080'; gb.fillRect(0, 0, w, h);
  /* puckered blade: soft domes between the veins */
  for (let i = 0; i < 900; i++) { const x = rnd(0, w), y = rnd(0, h), r = rnd(3, 9) * w / 512; const b = gb.createRadialGradient(x, y, 0, x, y, r); b.addColorStop(0, 'rgba(255,255,255,.22)'); b.addColorStop(1, 'rgba(255,255,255,0)'); gb.fillStyle = b; gb.fillRect(x - r, y - r, r * 2, r * 2); }
  const vein = (x0, y0, cx, cy, x1, y1, lw, col, bump) => {
    g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(cx, cy, x1, y1); g.stroke();
    gb.strokeStyle = bump; gb.lineWidth = lw * 1.6; gb.beginPath(); gb.moveTo(x0, y0); gb.quadraticCurveTo(cx, cy, x1, y1); gb.stroke();
  };
  vein(0, h / 2, w / 2, h / 2 + rnd(-4, 4), w, h / 2, w * .01, 'rgba(160,190,100,.45)', 'rgba(255,255,255,.9)');
  /* three main veins from the base (a sunflower leaf is triple-veined), then pinnate side veins */
  for (const s of [-1, 1]) vein(w * .14, h / 2, w * .3, h / 2 + s * h * .38, w * .62, h / 2 + s * h * .42, w * .005, 'rgba(150,185,95,.3)', 'rgba(255,255,255,.7)');
  for (let x = w * .2; x < w * .92; x += w * rnd(.06, .08)) for (const s of [-1, 1]) {
    const x1 = x + w * .17, y1 = h / 2 + s * h * .49;
    vein(x, h / 2, x + w * .07, h / 2 + s * h * .26, x1, y1, w * .0035, 'rgba(140,180,90,.18)', 'rgba(255,255,255,.5)');
    for (let t = .25; t < .95; t += .17) { const px = x + w * .17 * t, py = h / 2 + s * h * .49 * t * t; vein(px, py, px + w * .02, py + s * h * .03, px + w * .05, py + s * h * .06 - s * h * .04, w * .0018, 'rgba(140,180,90,.08)', 'rgba(255,255,255,.3)'); }
  }
  specks(g, w, h, 3000, 'rgba(15,40,5,.14)', 1.4);
  specks(g, w, h, 1200, 'rgba(210,225,170,.12)', 1);
  /* yellowing and a few insect nibbles make it look grown, not made */
  blotches(g, w, h, 6, w * .01, w * .03, () => `rgba(150,140,40,${rnd(.1, .25)})`, w * .01);
  /* alpha: the margin, coarsely toothed, teeth leaning toward the tip */
  ga.fillStyle = '#fff'; ga.fillRect(0, 0, w, h); ga.fillStyle = '#000';
  for (const edge of [0, h]) {
    const sgn = edge ? -1 : 1;
    ga.beginPath(); ga.moveTo(w * .15, edge);
    for (let x = w * .15; x < w; ) {
      const p = w * rnd(.035, .055), d = h * rnd(.03, .06) * Math.min(1, (w - x) / (w * .2) + .2);
      ga.quadraticCurveTo(x + p * .55, edge + sgn * d * 1.1, x + p * .85, edge + sgn * d); ga.lineTo(x + p, edge + sgn * d * .1); x += p;
    }
    ga.lineTo(w, edge); ga.closePath(); ga.fill();
  }
  return { map: toTex(c), bumpMap: toTex(cb, { color: false }), alphaMap: toTex(ca, { color: false }) };
}
