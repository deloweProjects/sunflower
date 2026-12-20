/* The sunflower model. createSunflower() builds it and returns handles to pose it, open and close the petals,
   and bend the stem. It knows nothing about the page: see page.js for the home page and ../../flower-lab.html to
   inspect it on its own.

   Local units: the seed head has radius R; the open flower is about DIAMETER across. The face points +z. */
import * as THREE from 'three';
import { rnd, GOLDEN_ANGLE, setAnisotropy, petalTextures, petalProfile, discTextures, bractTexture, hairBump, stemTexture, leafTexture } from './textures.js';

const TAU = Math.PI * 2, V3 = THREE.Vector3;

export const LOOK = {
  R: .72,                      // seed head radius
  petals: [21, 21],            // outer and inner ring
  petalLength: [1.0, .9],
  petalWidth: [.31, .29],      // the geometry strip; the alpha map cuts the real outline inside it
  petalOpen: [-.2, .02],       // hinge angle when open (negative = leaning back)
  petalClosed: 1.5,            // hinge angle when closed over the face
  translucency: .4,            // how much the back light glows through the petals
  discFlorets: 3200,           // painted cells in the disc texture
};
export const DIAMETER = 2 * (LOOK.R * .92 + LOOK.petalLength[0] * .96);

/* Light coming through a thin surface. The light direction (view space, toward the light) and colour are shared
   uniforms, set every frame by lighting.js. Faces turned away from the light pick up its colour, tinted by the
   surface; looking toward the light through them adds a forward-scatter glow. */
export const TRANSLUCENT = { dir: { value: new V3(0, 0, -1) }, color: { value: new THREE.Color(1, .8, .45) } };
function translucent(mat, k) {
  const prev = mat.onBeforeCompile.bind(mat), key = mat.customProgramCacheKey.bind(mat);
  mat.onBeforeCompile = (sh, r) => {
    prev(sh, r);
    sh.uniforms.uTDir = TRANSLUCENT.dir; sh.uniforms.uTCol = TRANSLUCENT.color; sh.uniforms.uTK = { value: k };
    sh.fragmentShader = 'uniform vec3 uTDir;\nuniform vec3 uTCol;\nuniform float uTK;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', `
      {
        float back = max(0.0, dot(-normal, uTDir));
        float fwd = pow(max(0.0, dot(normalize(vViewPosition), -uTDir)), 3.0);
        outgoingLight += diffuseColor.rgb * uTCol * (back * 0.5 + back * fwd * 1.1) * uTK;
      }
      #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => key() + 'translucent' + k;
  return mat;
}

/* Fine hairs: a pale halo where the surface turns away from the eye, as on a hairy stem against the light. */
function fuzzy(mat, col, k) {
  const prev = mat.onBeforeCompile.bind(mat), key = mat.customProgramCacheKey.bind(mat);
  mat.onBeforeCompile = (sh, r) => {
    prev(sh, r);
    sh.uniforms.uFuzz = { value: new THREE.Color(col).multiplyScalar(k) };
    sh.fragmentShader = 'uniform vec3 uFuzz;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', `
      outgoingLight += uFuzz * pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 3.0);
      #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => key() + 'fuzzy' + k;
  return mat;
}

/* Images listed in textures/manifest.json replace the painted colour maps once they load; anything not listed keeps
   the painted texture. The painted outlines (alpha) and bumps stay, so an image only has to be the surface. */
const TEX_DIR = new URL('./textures/', import.meta.url);
function loadImageTextures(groups, renderer) {
  fetch(new URL('manifest.json', TEX_DIR), { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).catch(() => null).then(m => {
    if (!m) return;
    const loader = new THREE.TextureLoader(), aniso = renderer ? Math.min(8, renderer.capabilities.getMaxAnisotropy()) : 4;
    for (const [part, mats] of Object.entries(groups)) {
      const spec = m[part];
      if (!spec) continue;
      const file = typeof spec === 'string' ? spec : spec.file, rep = spec.repeat || (part === 'stem' ? [1, 1] : null);
      loader.load(new URL(file, TEX_DIR).href, (t) => {
        t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso;
        if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); }
        for (const mat of mats) {
          mat.map = t;
          if (part === 'disc') { mat.bumpMap = t; mat.bumpScale = spec.bump ?? 2; }
          mat.needsUpdate = true;
        }
      });
    }
  });
}

export function createSunflower({ low = false, renderer } = {}) {
  if (renderer) setAnisotropy(Math.min(8, renderer.capabilities.getMaxAnisotropy()));
  const R = LOOK.R;
  const root = new THREE.Group();
  const head = new THREE.Group(), tilt = new THREE.Group(), spin = new THREE.Group();
  tilt.rotation.order = 'YXZ';
  head.add(tilt); tilt.add(spin); root.add(head);
  const shade = (m) => { m.castShadow = true; m.receiveShadow = true; return m; };

  /* ---------- petals ---------- */
  const texSets = Array.from({ length: low ? 3 : 4 }, () => petalTextures(low ? 256 : 512));
  const petalMats = texSets.map((t) => translucent(new THREE.MeshPhysicalMaterial({
    map: t.map, bumpMap: t.bumpMap, bumpScale: 1.6, alphaMap: t.alphaMap, alphaTest: .5, alphaToCoverage: true, premultipliedAlpha: true,
    side: THREE.DoubleSide, roughness: .5, specularIntensity: .6, sheen: .25, sheenRoughness: .5, sheenColor: new THREE.Color(0xffc800),
  }), LOOK.translucency));

  /* A strip whose ridges follow the petal outline (petalProfile): a few long pleats along the veins, a crease down
     the middle, margins that roll forward or back, the blade drooping away from the head and some tips curling
     under, then a sideways bend and a twist. */
  const PSEG = low ? [12, 20] : [18, 30];
  function petalGeo(L, W, o) {
    const g = new THREE.PlaneGeometry(1, 1, PSEG[0], PSEG[1]), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) * 2, v = p.getY(i) + .5, pr = Math.max(.2, petalProfile(v)), s = u / pr;
      const hw = W * .5, half = hw * pr, mid = Math.pow(Math.sin(Math.PI * Math.min(1, v * 1.05)), .6);
      let x = u * hw;
      const y = v * L;
      let z = o.cup * s * s * half * (1 - .4 * v)
        - o.fold * Math.abs(s) * half * .35 * mid
        + o.pleat * L * .011 * Math.cos(s * Math.PI * o.ridges + o.ph) * mid
        - o.curl * Math.pow(v, 2.4) * L * .42
        - o.under * Math.pow(Math.max(0, v - .72) / .28, 2) * L * .16
        + o.wave * L * Math.sin(v * 9 + o.ph) * s * s;
      x += o.bend * v * v * L * .14;
      const a = o.twist * v, cx = x * Math.cos(a) - z * Math.sin(a), cz = x * Math.sin(a) + z * Math.cos(a);
      p.setXYZ(i, cx, y, cz);
    }
    g.computeVertexNormals();
    return g;
  }
  const petals = [];
  LOOK.petals.forEach((n0, layer) => {
    const n = low ? Math.round(n0 * .8) : n0, L = LOOK.petalLength[layer], W = LOOK.petalWidth[layer];
    for (let i = 0; i < n; i++) {
      const pivot = new THREE.Group(), hinge = new THREE.Group();
      const geo = petalGeo(L * rnd(.86, 1.08), W * rnd(.88, 1.12), {
        cup: rnd(-.25, .55), fold: rnd(0, .8), pleat: rnd(.6, 1.4), ridges: rnd(2.5, 4.5), curl: rnd(.1, .75),
        under: Math.random() < .3 ? rnd(.4, 1) : 0, twist: rnd(-.5, .5), bend: rnd(-.7, .7), wave: rnd(.004, .02), ph: rnd(0, 6),
      });
      const m = shade(new THREE.Mesh(geo, petalMats[(Math.random() * petalMats.length) | 0]));
      pivot.rotation.z = (i + layer * .5 + rnd(-.18, .18)) / n * TAU;
      pivot.position.z = layer ? .012 : -.035;
      hinge.position.y = R * (layer ? .9 : .94);
      m.rotation.y = rnd(-.3, .3);
      hinge.add(m); pivot.add(hinge); spin.add(pivot);
      petals.push({ hinge, open: LOOK.petalOpen[layer] + rnd(-.2, .2), closed: LOOK.petalClosed + layer * .12, ph: rnd(0, 7), delay: layer * .25 + rnd(0, .3) });
    }
  });

  /* ---------- phyllaries: hairy green bracts cupping the head from behind ---------- */
  const fuzz = hairBump(low ? 128 : 256);
  const bractMat = new THREE.MeshPhysicalMaterial({ map: bractTexture(low ? 128 : 256), bumpMap: fuzz, bumpScale: 2.5, side: THREE.DoubleSide, roughness: .75, sheen: .6, sheenRoughness: .7, sheenColor: new THREE.Color(0xc8d8a0) });
  /* a sunflower phyllary: broad and cupped at the base, then drawn out into a long narrow point that bends back */
  function bractGeo(len, droop) {
    const g = new THREE.PlaneGeometry(1, 1, 6, 16), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) * 2, v = p.getY(i) + .5;
      const hw = .2 * Math.pow(Math.sin(Math.PI * Math.min(1, .35 + .65 * v)), .4) * Math.pow(1 - v, 1.3) + .004;
      p.setXYZ(i, u * hw, v * len, .3 * u * u * hw - droop * v * v);
    }
    g.computeVertexNormals(); return g;
  }
  const bgs = [bractGeo(.95, .16), bractGeo(.7, .2), bractGeo(.5, .2)];
  [[21, R * .9, -.07, -.32, .27, 0], [18, R * .84, -.15, -.75, .5, 1], [14, R * .72, -.26, -1.1, .25, 2]].forEach(([n, r0, z, tl, offs, k]) => {
    for (let i = 0; i < n; i++) {
      const pivot = new THREE.Group(), hinge = new THREE.Group(), m = shade(new THREE.Mesh(bgs[k], bractMat));
      pivot.rotation.z = (i + offs) / n * TAU + rnd(-.05, .05); pivot.position.z = z;
      hinge.position.y = r0; hinge.rotation.x = tl + rnd(-.12, .12); m.scale.setScalar(rnd(.85, 1.15)); m.rotation.y = rnd(-.3, .3); m.rotation.z = rnd(-.15, .15);
      hinge.add(m); pivot.add(hinge); spin.add(pivot);
    }
  });
  const back = shade(new THREE.Mesh(new THREE.SphereGeometry(R, 48, 16, 0, TAU, 0, Math.PI / 2),
    fuzzy(new THREE.MeshPhysicalMaterial({ map: bractMat.map, bumpMap: fuzz, bumpScale: 2.5, roughness: .8, sheen: 1, sheenColor: new THREE.Color(0xc8d8a0) }), 0xe4ecc8, .25)));
  back.rotation.x = -Math.PI / 2; back.scale.set(1, .45, 1); back.position.z = -.01; spin.add(back);

  /* ---------- the seed head: a gently domed disc carrying the painted florets ---------- */
  const dome = (f) => .12 * (1 - f * f) + .02;
  const RINGS = 40, SEGS = 160, dPos = [], dUv = [], dIdx = [];
  for (let i = 0; i <= RINGS; i++) for (let j = 0; j <= SEGS; j++) {
    const f = i / RINGS, a = j / SEGS * TAU, x = Math.cos(a) * R * f, y = Math.sin(a) * R * f;
    dPos.push(x, y, dome(f)); dUv.push(.5 + x / (2 * R), .5 + y / (2 * R));
    if (i < RINGS && j < SEGS) { const k = i * (SEGS + 1) + j, k2 = k + SEGS + 1; dIdx.push(k, k2, k + 1, k + 1, k2, k2 + 1); }
  }
  const discGeo = new THREE.BufferGeometry();
  discGeo.setAttribute('position', new THREE.Float32BufferAttribute(dPos, 3));
  discGeo.setAttribute('uv', new THREE.Float32BufferAttribute(dUv, 2));
  discGeo.setIndex(dIdx); discGeo.computeVertexNormals();
  const dt = discTextures(low ? 1024 : 1536, low ? 2400 : LOOK.discFlorets);
  const disc = new THREE.Mesh(discGeo, new THREE.MeshStandardMaterial({ map: dt.map, bumpMap: dt.bumpMap, bumpScale: 3, roughness: .82 }));
  disc.receiveShadow = true; disc.castShadow = true; spin.add(disc);

  /* The open florets at the rim stand up off the disc: a short tube, a five-pointed golden corolla on top, the dark
     anther column rising out of it and the pollen-dusted style at its tip. Instanced, four draw calls. */
  const N = low ? 2400 : LOOK.discFlorets, start = Math.floor(N * .72);
  const fl = [], cell = R / Math.sqrt(N) * 1.7;
  for (let i = start; i < N; i++) {
    const f = Math.sqrt((i + .5) / N), th = i * GOLDEN_ANGLE;
    if (Math.random() > Math.min(1, (f - .72) * 6) * (low ? .7 : 1)) continue;
    fl.push([Math.cos(th) * R * f, Math.sin(th) * R * f, dome(f), th, f]);
  }
  /* corolla: a flared cup whose rim alternates between five lobe tips and five notches */
  const corGeo = new THREE.CylinderGeometry(1, .3, .5, 10, 1, true);
  { const p = corGeo.attributes.position;
    for (let i = 0; i < p.count; i++) if (p.getY(i) > 0 && (i % 11) % 2) { p.setX(i, p.getX(i) * .45); p.setZ(i, p.getZ(i) * .45); p.setY(i, p.getY(i) - .12); }
    corGeo.rotateX(Math.PI / 2); corGeo.translate(0, 0, .25); corGeo.computeVertexNormals(); }
  const tubeGeo = new THREE.CylinderGeometry(.28, .34, 1, 6, 1, true); tubeGeo.rotateX(Math.PI / 2); tubeGeo.translate(0, 0, .5);
  const antGeo = new THREE.CylinderGeometry(.13, .15, 1, 6, 1); antGeo.rotateX(Math.PI / 2); antGeo.translate(0, 0, .5);
  const polGeo = new THREE.IcosahedronGeometry(1, 0);
  const mk = (geo, mat) => shade(new THREE.InstancedMesh(geo, mat, fl.length));
  const tubeMesh = mk(tubeGeo, new THREE.MeshStandardMaterial({ color: 0x5a3a0c, roughness: .7 }));
  const corMesh = mk(corGeo, new THREE.MeshStandardMaterial({ roughness: .55, side: THREE.DoubleSide }));
  const antMesh = mk(antGeo, new THREE.MeshStandardMaterial({ color: 0x1c0c04, roughness: .35 }));
  const polMesh = mk(polGeo, new THREE.MeshStandardMaterial({ roughness: .95 }));
  const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), sv = new V3(), pv = new V3(), cc = new THREE.Color(), up = new V3();
  fl.forEach(([x, y, z, th, f], i) => {
    const s = cell * rnd(.85, 1.1), hgt = s * rnd(.5, 1) * (.6 + (f - .72) * 2.2), lean = .2 + (f - .72) * 1.6 + rnd(-.1, .1);
    q.setFromAxisAngle(up.set(-Math.sin(th), Math.cos(th), 0), lean);
    const twist = new THREE.Quaternion().setFromAxisAngle(new V3(0, 0, 1), rnd(0, TAU)); q.multiply(twist);
    pv.set(x, y, z); up.set(0, 0, 1).applyQuaternion(q);
    tubeMesh.setMatrixAt(i, mtx.compose(pv, q, sv.set(s, s, hgt)));
    const top = pv.clone().addScaledVector(up, hgt), cs = s * rnd(.75, .95);
    corMesh.setMatrixAt(i, mtx.compose(top, q, sv.set(cs, cs, cs)));
    corMesh.setColorAt(i, cc.setHSL(rnd(.09, .125), rnd(.9, 1), rnd(.42, .54)));
    const ah = s * rnd(.6, 1.2) * (f > .86 ? 1 : .5);
    antMesh.setMatrixAt(i, mtx.compose(top, q, sv.set(s, s, ah)));
    const k = s * rnd(.2, .3) * (f > .86 ? 1 : .6);
    polMesh.setMatrixAt(i, mtx.compose(top.clone().addScaledVector(up, ah), q, sv.set(k, k, k * 1.4)));
    polMesh.setColorAt(i, cc.setHSL(rnd(.11, .135), 1, rnd(.42, .55)));
  });
  spin.add(tubeMesh, corMesh, antMesh, polMesh);

  /* ---------- stem: a tapered tube along a curve, rebuilt in place so the neck bends with the head ---------- */
  const SEG = 48, RAD = 16;
  const sPos = new Float32Array((SEG + 1) * (RAD + 1) * 3), sUv = new Float32Array((SEG + 1) * (RAD + 1) * 2), sIdx = [];
  for (let i = 0; i <= SEG; i++) for (let j = 0; j <= RAD; j++) {
    const k = i * (RAD + 1) + j; sUv[k * 2] = j / RAD; sUv[k * 2 + 1] = i / SEG * 6;
    if (i < SEG && j < RAD) { const a = k, b = k + RAD + 1; sIdx.push(a, b, a + 1, b, b + 1, a + 1); }
  }
  const stemGeo = new THREE.BufferGeometry();
  stemGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
  stemGeo.setAttribute('uv', new THREE.BufferAttribute(sUv, 2));
  stemGeo.setIndex(sIdx);
  const stem = new THREE.Mesh(stemGeo, fuzzy(new THREE.MeshPhysicalMaterial({ map: stemTexture(low ? 128 : 256), bumpMap: fuzz, bumpScale: 3, roughness: .75, sheen: 1, sheenRoughness: .6, sheenColor: new THREE.Color(0xdde8c0) }), 0xe4ecc8, .35));
  stem.receiveShadow = true; stem.castShadow = true; stem.frustumCulled = false; root.add(stem);

  /* ---------- leaves: heart-shaped, serrated, on a short stalk ---------- */
  function leafGeo() {
    const g = new THREE.PlaneGeometry(1, 1, low ? 20 : 30, low ? 8 : 12), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) + .5, v = p.getY(i) * 2;
      let hw;
      if (u < .14) hw = .025;
      else { const t = (u - .14) / .86; hw = .6 * Math.pow(Math.sin(Math.PI * Math.min(1, .3 + .7 * t)), .7) * (1 - .3 * t); }
      p.setXYZ(i, u * 2, v * hw, -.75 * u * u * u - .2 * u + .25 * Math.abs(v) * hw * 2 + .04 * Math.sin(u * 9 + v * 3) + .02 * Math.sin(u * 23 + v * 5) * Math.abs(v) - .05 * Math.pow(Math.abs(v), 3));
    }
    g.computeVertexNormals(); return g;
  }
  const lt = leafTexture(low ? 256 : 512);
  const leafMat = translucent(fuzzy(new THREE.MeshPhysicalMaterial({ map: lt.map, bumpMap: lt.bumpMap, bumpScale: 2.5, alphaMap: lt.alphaMap, alphaTest: .5, alphaToCoverage: true, premultipliedAlpha: true, side: THREE.DoubleSide, roughness: .7, sheen: .6, sheenRoughness: .8, sheenColor: new THREE.Color(0xb8c890) }), 0xd8e4b8, .15), .5);
  const lg = leafGeo(), leaves = [shade(new THREE.Mesh(lg, leafMat)), shade(new THREE.Mesh(lg, leafMat))];
  root.add(...leaves);

  /* ---------- AI-made or photographed textures (see textures/README.md) ---------- */
  loadImageTextures({ petal: petalMats, disc: [disc.material], bract: [bractMat, back.material], stem: [stem.material], leaf: [leafMat] }, renderer);

  /* ---------- per-frame ---------- */
  let t0 = performance.now(); const wq = new THREE.Quaternion(), n = new V3(), tmp = new V3();
  const P0 = new V3(), P1 = new V3(), P2 = new V3(), P3 = new V3(), curve = new THREE.CubicBezierCurve3(P0, P1, P2, P3);

  return {
    root, head, tilt, spin, stem, leaves, petals, R, DIAMETER,
    /* pose: world position, uniform scale, angles in radians (rx tips the face up/down, ry turns it, rz rolls it) */
    setPose({ x = 0, y = 0, z = 0, scale = 1, rx = 0, ry = 0, rz = 0 }) {
      head.position.set(x, y, z); head.scale.setScalar(scale);
      tilt.rotation.set(rx, ry, 0); spin.rotation.z = rz;
    },
    /* open: 0 closed .. 1 open. The petals unfold over the first seconds after load (bloom: false skips that). */
    /* start the staggered opening of the petals over again from now (e.g. when the flower first becomes visible) */
    restartBloom() { t0 = performance.now(); },
    setOpen(open, T = 0, { bloom = true, flutter = 1 } = {}) {
      const age = bloom ? (performance.now() - t0) / 1000 : 99;
      for (const p of petals) {
        let b = Math.min(1, Math.max(0, (age - .2 - p.delay) / 2.4)); b = 1 - Math.pow(1 - b, 3);
        const o = b * open;
        p.hinge.rotation.x = p.closed + (p.open - p.closed) * o + Math.sin(T * 1.2 + p.ph) * .016 * o * flutter;
      }
    },
    /* the stem leaves the back of the head and runs down to (groundX, groundY, groundZ) in world units */
    updateStem(groundY, { groundX, groundZ = -1.2, T = 0, sway = 1 } = {}) {
      const sc = head.scale.x;
      spin.getWorldQuaternion(wq); n.set(0, 0, 1).applyQuaternion(wq);
      P0.copy(head.position).addScaledVector(n, -.22 * sc);
      P1.copy(P0).addScaledVector(n, -1.3 * sc); P1.y -= .5 * sc;
      P3.set(groundX ?? head.position.x * .8 + .35 * sc, groundY, groundZ);
      P2.set(P3.x - .2 * sc, P3.y + Math.max(2.2 * sc, (P1.y - P3.y) * .55), groundZ * .5);
      const fr = curve.computeFrenetFrames(SEG, false);
      for (let i = 0; i <= SEG; i++) {
        const t = i / SEG; curve.getPointAt(t, tmp);
        const r = (.07 + .045 * t + .03 * Math.max(0, 1 - t * 12)) * sc, N_ = fr.normals[i], B_ = fr.binormals[i];
        for (let j = 0; j <= RAD; j++) {
          const a = j / RAD * TAU, c = Math.cos(a) * r, s = Math.sin(a) * r, o = (i * (RAD + 1) + j) * 3;
          sPos[o] = tmp.x + N_.x * c + B_.x * s; sPos[o + 1] = tmp.y + N_.y * c + B_.y * s; sPos[o + 2] = tmp.z + N_.z * c + B_.z * s;
        }
      }
      stemGeo.attributes.position.needsUpdate = true; stemGeo.computeVertexNormals();
      const [a, b] = leaves;
      curve.getPointAt(.5, a.position); a.scale.setScalar(sc * 1.3);
      a.rotation.set(.3, .55 + Math.sin(T * .7) * .04 * sway, -.5 + Math.sin(T * .9) * .03 * sway);
      curve.getPointAt(.76, b.position); b.scale.setScalar(sc * 1.2);
      b.rotation.set(-.25, Math.PI - .5 + Math.sin(T * .8 + 1) * .04 * sway, -.45 + Math.sin(T + 2) * .03 * sway);
    },
  };
}
