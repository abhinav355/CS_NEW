import * as THREE from 'three';

const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = THREE.MathUtils.clamp;

function makeTex(draw) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

function grain(g, n) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = i % 3 ? `rgba(20,16,10,${rnd(0, .14)})` : `rgba(255,246,220,${rnd(0, .12)})`;
    g.fillRect(rnd(0, 256), rnd(0, 256), 2, 2);
  }
}

function blocks(mortar, rgb, rows, min) {
  return makeTex(g => {
    g.fillStyle = mortar;
    g.fillRect(0, 0, 256, 256);
    const h = 256 / rows;
    for (let r = 0; r < rows; r++)
      for (let x = r % 2 * -30, w; x < 256; x += w) {
        w = rnd(min, min + 50);
        const v = rnd(-14, 14);
        g.fillStyle = `rgb(${rgb.map(c => c + v | 0)})`;
        g.fillRect(x + 2, r * h + 2, w - 4, h - 4);
        g.fillStyle = 'rgba(255,255,255,.09)';
        g.fillRect(x + 2, r * h + 2, w - 4, 3);
        g.fillStyle = 'rgba(0,0,0,.14)';
        g.fillRect(x + 2, r * h + h - 6, w - 4, 4);
      }
    grain(g, 900);
  });
}

function blotch(base) {
  return makeTex(g => {
    g.fillStyle = base;
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 40; i++) {
      g.fillStyle = `rgba(120,95,60,${rnd(.04, .14)})`;
      g.beginPath();
      g.ellipse(rnd(0, 256), rnd(0, 256), rnd(8, 40), rnd(6, 24), rnd(0, 3), 0, 7);
      g.fill();
    }
    grain(g, 1400);
  });
}

const table = Float32Array.from({ length: 4096 }, Math.random);

function vnoise(u, v, f) {
  const x = u * f, y = v * f, i = x | 0, j = y | 0;
  let a = x - i, b = y - j;
  a *= a * (3 - 2 * a);
  b *= b * (3 - 2 * b);
  const r = (p, q) => table[((q % f) * 67 + p % f) % 4096];
  return (r(i, j) * (1 - a) + r(i + 1, j) * a) * (1 - b) + (r(i, j + 1) * (1 - a) + r(i + 1, j + 1) * a) * b;
}

const fbm = (u, v, f) => vnoise(u, v, f) * .53 + vnoise(u, v, f * 2) * .27 + vnoise(u, v, f * 4) * .13 + vnoise(u, v, f * 8) * .07;

function pbr(rgb, kind, roughness = .9, metalness = 0) {
  const S = 512, col = new ImageData(S, S), nor = new ImageData(S, S), hs = new Float32Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = x / S, v = y / S, n = fbm(u, v, 8), f = vnoise(u, v, 128), b = fbm(u, v, 3);
    let k = .68 + n * .6 + (f - .5) * .22, h = n * .5 + f * .3, c = rgb;
    const mix = (t, a) => c = c.map((q, i) => q + (t[i] - q) * Math.min(1, a));
    if (kind === 'concrete') {
      if (x % 256 < 4 || y % 256 < 4) { k *= .55; h = -.4; }
      else if (Math.hypot(x % 256 - 32, y % 256 - 32) < 7) { k *= .5; h = -.5; }
      if (vnoise(u, .5, 64) > .62) k *= 1 - .18 * b;
    } else if (kind === 'asphalt') {
      h = f * 1.1;
      if (vnoise(v, u, 256) > .78) k *= 1.45;
      if (Math.abs(fbm(v, u, 4) - .5) < .005) { k *= .45; h = -.3; }
    } else if (kind === 'metal') {
      const r = Math.sin(u * Math.PI * 32);
      h = r * .7;
      k *= .9 + r * .12;
      if (b > .56) mix([128, 68, 34], (b - .56) * 7);
    } else if (kind === 'brick') {
      if ((x + (y >> 6) % 2 * 64) % 128 < 6 || y % 64 < 6) { mix([175, 168, 150], .8); h = -.5; }
      else { h += .6; k *= .8 + table[(y >> 6) * 31 + ((x + (y >> 6) % 2 * 64) >> 7)] * .4; }
    } else if (kind === 'wood') {
      k = .66 + (Math.sin(v * 400 + n * 24 + (y / 96 | 0) * 7) * .5 + .5) * .24 + n * .35;
      if (y % 96 < 5) { k *= .4; h = -.5; }
    } else {
      h = f + n;
      if (b > .5) mix([124, 101, 70], (b - .52) * 9);
    }
    hs[y * S + x] = h;
    col.data.set([c[0] * k, c[1] * k, c[2] * k, 255], (y * S + x) * 4);
  }
  const at = (x, y) => hs[((y + S) % S) * S + (x + S) % S];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const dx = (at(x - 1, y) - at(x + 1, y)) * 2.4, dy = (at(x, y + 1) - at(x, y - 1)) * 2.4, l = Math.hypot(dx, dy, 1);
    nor.data.set([128 + dx / l * 127, 128 + dy / l * 127, 128 + 127 / l, 255], (y * S + x) * 4);
  }
  const tex = d => {
    const c = document.createElement('canvas');
    c.width = c.height = S;
    c.getContext('2d').putImageData(d, 0, 0);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 16;
    return t;
  };
  const map = tex(col);
  map.colorSpace = THREE.SRGBColorSpace;
  return { map, normalMap: tex(nor) };
}

const texs = {
  concrete: pbr([138, 137, 130], 'concrete'),
  asphalt: pbr([76, 78, 80], 'asphalt', .95),
  metal: pbr([96, 112, 122], 'metal', .55, .35),
  crate: pbr([108, 114, 80], 'wood', .8),
  brick: pbr([142, 84, 62], 'brick'),
  soil: pbr([86, 106, 52], 'soil', 1),
  hazard: {
    map: makeTex(g => {
      g.fillStyle = '#d8a81e';
      g.fillRect(0, 0, 256, 256);
      g.strokeStyle = '#1b1b1b';
      g.lineWidth = 36;
      for (let x = -256; x < 512; x += 90) {
        g.beginPath();
        g.moveTo(x, 0);
        g.lineTo(x + 256, 256);
        g.stroke();
      }
      grain(g, 900);
    })
  }
};
texs.hangar = { ...texs.metal, side: THREE.DoubleSide };

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x8b9fb3);
scene.fog = new THREE.Fog(0x8b9fb3, 60, 220);
const camera = new THREE.PerspectiveCamera(74, innerWidth / innerHeight, .05, 400);
camera.rotation.order = 'YXZ';
scene.add(camera);
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setSize(innerWidth, innerHeight);
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.06;
document.body.prepend(renderer.domElement);
scene.add(new THREE.HemisphereLight(0xbfd6ea, 0x9a8a68, .95));
const sun = new THREE.DirectionalLight(0xf6f2e8, 2.4);
sun.position.set(70, 110, -45);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.normalBias = .03;
Object.assign(sun.shadow.camera, { left: -102, right: 102, top: 102, bottom: -102, far: 320 });
scene.add(sun);
renderer.shadowMap.autoUpdate = false;
renderer.shadowMap.needsUpdate = true;

const walls = [], balls = [], mats = {};
const mat = k => mats[k] || (mats[k] = new THREE.MeshLambertMaterial(typeof k === 'string' ? texs[k] : { color: k }));

function put(geo, k, x, y, z) {
  const m = new THREE.Mesh(geo, mat(k));
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  scene.add(m);
  return m;
}

const pushWall = (x0, x1, z0, z1, y0, y1, ramp) => walls.push({ x0, x1, z0, z1, y0, y1, ramp });

function addWall(x0, z0, x1, z1, h = 5, y0 = 0, tex = 'concrete') {
  const w = x1 - x0, d = z1 - z0, geo = new THREE.BoxGeometry(w, h, d), uv = geo.attributes.uv,
    s = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let i = 0; i < 24; i++) uv.setXY(i, uv.getX(i) * s[i >> 2][0] / 3.2, uv.getY(i) * s[i >> 2][1] / 3.2);
  put(geo, tex, (x0 + x1) / 2, y0 + h / 2, (z0 + z1) / 2);
  pushWall(x0, x1, z0, z1, y0, y0 + h);
}

const addCrate = (x, z, s = 2.2, h = 1.1, y = 0) => addWall(x - s / 2, z - s / 2, x + s / 2, z + s / 2, h, y, 'crate');

function glow(w, h, d, c, x, y, z) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: c }));
  m.position.set(x, y, z);
  scene.add(m);
}

function stairs(x0, x1, low, high, y0, y1) {
  const n = Math.round((y1 - y0) / .4), d = (high - low) / n;
  for (let i = 0; i < n; i++) {
    const a = low + i * d;
    addWall(x0, Math.min(a, a + d), x1, Math.max(a, a + d), (i + 1) * .4, y0, 'metal');
  }
}

function doorWall(alongX, at, from, to, c, gap, h) {
  const seg = (a, b, sh, y) => alongX ? addWall(a, at, b, at + .5, sh, y) : addWall(at, a, at + .5, b, sh, y);
  seg(from, c - gap / 2, h, 0);
  seg(c + gap / 2, to, h, 0);
  seg(c - gap / 2, c + gap / 2, h - 2.6, 2.6);
}

function buildBase() {
  for (const [a, b, c, d] of [[-72, -72, 72, -70], [-72, 70, 72, 72], [-72, -70, -70, 70], [70, -70, 72, 70]]) addWall(a, b, c, d, 13, -4);
  const holes = [[-32, -27, -26, -18, -18], [-32, -27, 18, 26, 18], [27, 32, -26, -18, -18], [27, 32, 18, 26, 18], [-12, -8, 3, 10, 3]];
  const xs = [-70, -32, -27, -12, -8, 27, 32, 70], zs = [-70, -26, -18, 3, 10, 18, 26, 70];
  for (let i = 0; i < 7; i++) for (let j = 0; j < 7; j++) {
    const a = xs[i], b = xs[i + 1], c = zs[j], d = zs[j + 1];
    if (!holes.some(h => a >= h[0] && b <= h[1] && c >= h[2] && d <= h[3])) addWall(a, c, b, d, .4, -.4, 'asphalt');
  }
  for (const [a, b, c, d, low] of holes) {
    addWall(a - .3, c, a, d, .9, 0, 'hazard');
    addWall(b, c, b + .3, d, .9, 0, 'hazard');
    const z = low === c ? c - .3 : d;
    addWall(a, z, b, z + .3, .9, 0, 'hazard');
    stairs(a, b, low, low === c ? d : c, -4, 0);
  }
  addWall(-70, -70, 70, 70, .4, -4.4);
  for (const [a, c, b, d] of [[-70, -70, -32, 70], [32, -70, 70, 70], [-32, -70, -27, -26], [-32, 26, -27, 70], [27, -70, 32, -26], [27, 26, 32, 70],
    [-27, -70, -12, -2.5], [-27, 2.5, -12, 70], [12, -70, 27, -2.5], [12, 2.5, 27, 70], [-12, -70, 12, -24], [-12, 24, 12, 70]]) addWall(a, c, b, d, 3.6, -4);
  addWall(-2.5, -1, 2.5, 1, 1, -4, 'metal');
  for (const x of [-1.5, 0, 1.5]) glow(1, .6, .08, 0x3fd0ff, x, -2.6, 0);
  glow(3, 1.6, .1, 0x2f9fd0, 7, -2, 9.95);
  glow(3, 1.6, .1, 0x2f9fd0, -7, -2, -9.95);
  for (const x of [-29.5, 29.5]) glow(.3, .08, 34, 0xfff2cc, x, -.45, 0);
  for (const x of [-19.5, 19.5]) glow(15, .08, .3, 0xfff2cc, x, -.45, 0);
  for (const [x, z] of [[8, -6], [-6, -7], [-30.5, 6], [30.5, -8], [9, 6]]) addCrate(x, z, 1.6, 1.1, -4);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x0 = Math.min(12 * sx, 24 * sx), x1 = x0 + 12, z0 = Math.min(10 * sz, 24 * sz), z1 = z0 + 14;
    const outer = sx > 0 ? 23.5 : -24;
    addWall(outer, z0, outer + .5, z1, 5.6);
    doorWall(false, sx > 0 ? 12 : -12.5, z0, z1, 17 * sz, 3, 5.6);
    for (const z of [z0, z1 - .5]) doorWall(true, z, x0 + .5, x1 - .5, 18 * sx, 3, 5.6);
    addWall(x0, z0, x1, z1, .4, 5.6, 'metal');
    stairs(sx > 0 ? 24 : -26.5, sx > 0 ? 26.5 : -24, 22 * sz, 10 * sz, 0, 6);
    addCrate(15 * sx, 13 * sz, 1.8, 1.1, 6);
    addCrate(21 * sx, 21 * sz, 1.6, 1.4, 6);
    addCrate(21 * sx, 13 * sz, 1.6);
    glow(.1, .9, 9, 0x8fc8e8, 24.02 * sx, 3.6, 17 * sz);
    for (const z of [10, 24]) put(new THREE.CylinderGeometry(.55, .65, 6.3, 14), 'concrete', 12 * sx, 3.15, z * sz);
    put(new THREE.CylinderGeometry(1.1, 1.1, 1.8, 18), 'metal', 14.5 * sx, 6.9, 22 * sz);
    put(new THREE.ConeGeometry(1.25, .6, 18), 0x39444c, 14.5 * sx, 8.1, 22 * sz);
    pushWall(14.5 * sx - 1, 14.5 * sx + 1, 22 * sz - 1, 22 * sz + 1, 6, 7.8);
  }
  for (const s of [-1, 1]) {
    addWall(-12, 17 * s - 1.5, 12, 17 * s + 1.5, .4, 5.6, 'metal');
    addWall(18 * s - 1.5, -10, 18 * s + 1.5, 10, .4, 5.6, 'metal');
    for (const e of [-1.5, 1.35]) {
      for (const [a, b] of e * s < 0 ? [[-12, -1.5], [1.5, 12]] : [[-12, 12]]) addWall(a, 17 * s + e, b, 17 * s + e + .15, 1, 6, 'hazard');
      addWall(18 * s + e, -10, 18 * s + e + .15, 10, 1, 6, 'hazard');
    }
  }
  addWall(-1.5, -15.5, 1.5, 15.5, .4, 5.6, 'metal');
  for (const e of [-1.5, 1.35]) addWall(e, -15.5, e + .15, 15.5, 1, 6, 'hazard');
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    addWall(18 * sx - 1.5, Math.min(24 * sz, 34 * sz), 18 * sx + 1.5, Math.max(24 * sz, 34 * sz), .4, 5.6, 'metal');
    stairs(18 * sx - 1.5, 18 * sx + 1.5, 46 * sz, 34 * sz, 0, 6);
    put(new THREE.CylinderGeometry(.25, .3, 5.6, 10), 'concrete', 18 * sx, 2.8, 29 * sz);
    pushWall(18 * sx - .25, 18 * sx + .25, 29 * sz - .25, 29 * sz + .25, 0, 5.6);
  }
  for (const z of [-7, 6.5]) doorWall(true, z, -7, 7, 0, 4, 3);
  for (const x of [-7, 6.5]) doorWall(false, x, -6.5, 6.5, 0, 4, 3);
  addWall(-7, -7, 7, 7, .4, 3, 'metal');
  addCrate(8.2, 4, 2, 1.4);
  addCrate(2, 2, 1.6);
  for (const [a, c, b, d] of [[-6, -22, -3.5, -16], [3.5, 14, 6, 20], [35, -4, 37.5, 4], [-39, -9, -36.5, -1], [33, 11, 40, 13.5], [-41, 11, -38.5, 18]]) addWall(a, c, b, d, 2.6, 0, 'metal');
  addCar(3, -25);
  addCar(-5, 27);
  addCar(39, -30);
  for (const [x, z] of [[0, -31], [-36, -30], [36, 32], [-20, 34], [18, -35], [11, 34], [-10, -36]]) addCrate(x, z, 2, 1.2);
  for (const [x, z, c] of [[0, -12, 0xa84a2c], [0, -5, 0x3e6b4f]]) addBall(x, .4, z, .4, c);
}

function addCar(x, z) {
  const paint = [0x4b5a3c, 0x8c2f2a, 0x2f4f73, 0xb8b4a8][Math.abs(Math.round(x + z)) % 4];
  const side = (pts, w, c) => put(new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(a => new THREE.Vector2(...a))), { depth: w, bevelSize: .1, bevelThickness: .12, bevelSegments: 3 }).rotateY(-Math.PI / 2), c, x + w / 2, 0, z);
  side([[-2.2, .5], [-2.15, .95], [-1.2, 1.14], [1.95, 1.2], [2.2, 1.02], [2.18, .5]], 1.75, paint);
  side([[-1.15, 1.14], [-.55, 1.78], [1.05, 1.8], [1.6, 1.18]], 1.6, 0x1d2b33);
  side([[-.62, 1.76], [-.4, 1.9], [.95, 1.91], [1.15, 1.77]], 1.66, paint);
  for (const a of [-.98, .98]) for (const b of [-1.4, 1.45]) {
    put(new THREE.TorusGeometry(.31, .15, 8, 18).rotateY(Math.PI / 2), 0x141414, x + a, .46, z + b);
    put(new THREE.CylinderGeometry(.2, .2, .26, 12).rotateZ(Math.PI / 2), 0xaab0b5, x + a, .46, z + b);
  }
  for (const a of [-.6, .6]) { glow(.32, .16, .06, 0xfff3c4, x + a, .85, z - 2.31); glow(.3, .14, .06, 0xd8342a, x + a, .95, z + 2.33); }
  pushWall(x - 1, x + 1, z - 2.2, z + 2.2, 0, 1.15);
  pushWall(x - .95, x + .95, z - 1.2, z + 1.2, 1.15, 1.9);
}

function addBall(x, y, z, r, c) {
  balls.push({ m: put(new THREE.SphereGeometry(r, 16, 12), c, x, y, z), v: new THREE.Vector3(), r });
}

function buildOutlands() {
  const cyl = (a, b, h, k, x, y, z, n = 16) => put(new THREE.CylinderGeometry(a, b, h, n), k, x, y, z);
  const solid = (x, z, w, d, h) => pushWall(x - w / 2, x + w / 2, z - d / 2, z + d / 2, 0, h);
  for (const [x, z, w, d] of [[0, -60, 130, 18], [0, 60, 130, 18], [-57, 0, 24, 96], [57, 0, 24, 96]]) put(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), 'soil', x, .012, z);
  for (const [x, z] of [[-58, -25], [-58, 35], [58, 25], [58, -35]]) {
    put(new THREE.CylinderGeometry(7, 7, 20, 28, 1, true, Math.PI / 2, Math.PI).rotateX(Math.PI / 2), 'hangar', x, 0, z);
    for (const a of [-6.8, 6.8]) addWall(x + a - .3, z - 10, x + a + .3, z + 10, 3, 0, 'brick');
    for (let i = -10; i <= 10; i += 5) put(new THREE.TorusGeometry(7.05, .14, 6, 28, Math.PI), 0x30383e, x, 0, z + i);
    addCrate(x - 3, z - 4, 2.2, 1.2);
    addCrate(x + 3.5, z + 5, 1.8, 1.1);
    glow(.3, .1, 16, 0xfff0c8, x, 6.7, z);
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = 62 * sx, z = 62 * sz;
    addWall(x - 3, z - 3, x + 3, z + 3, .4, 3.6, 'crate');
    stairs(x - 1.2, x + 1.2, z - sz * 10, z - sz * 3, 0, 4);
    for (const a of [-2.7, 2.7]) for (const b of [-2.7, 2.7]) { cyl(.16, .22, 7, 0x4a4f46, x + a, 3.5, z + b, 8); solid(x + a, z + b, .4, .4, 3.6); }
    put(new THREE.ConeGeometry(4.6, 1.8, 8), 'metal', x, 7.8, z);
  }
  for (const x of [-30, -21, 21, 30]) {
    cyl(3.2, 3.2, 6, 'metal', x, 3, 60, 28);
    put(new THREE.SphereGeometry(3.2, 24, 10, 0, 7, 0, Math.PI / 2), 0x8a949a, x, 6, 60).scale.y = .4;
    solid(x, 60, 5.4, 5.4, 6);
  }
  cyl(9, 9, .04, 0x34383b, 0, .02, 58, 40);
  put(new THREE.TorusGeometry(7.5, .18, 4, 48).rotateX(Math.PI / 2), 0xd8a81e, 0, .06, 58);
  put(new THREE.CapsuleGeometry(1.3, 2.8, 8, 18).rotateX(Math.PI / 2), 0x3f4a3a, 0, 2, 58);
  put(new THREE.SphereGeometry(1.1, 18, 12), 0x1c2c36, 0, 2.1, 55.9);
  cyl(.22, .5, 5, 0x3f4a3a, 0, 2.3, 62.5, 10).rotation.x = Math.PI / 2;
  cyl(.2, .2, .8, 0x222222, 0, 3.5, 58);
  for (let i = 0; i < 4; i++) put(new THREE.BoxGeometry(11, .06, .35), 0x191919, 0, 3.95, 58).rotation.y = i * Math.PI / 4;
  for (const a of [-1.2, 1.2]) { cyl(.1, .1, 4.4, 0x222222, a, .3, 58, 8).rotation.x = Math.PI / 2; cyl(.07, .07, 1.4, 0x222222, a, .9, 58, 6); }
  solid(0, 58, 3, 6, 3.4);
  cyl(.5, .8, 9, 'concrete', 0, 4.5, -60);
  solid(0, -60, 1.5, 1.5, 9);
  put(new THREE.SphereGeometry(4, 28, 12, 0, 7, 0, .9), 'hangar', 0, 12.8, -60).rotation.x = Math.PI * .8;
  const sh = new THREE.Shape([[-.45, 0], [.45, 0], [.2, .35], [.14, 1], [-.14, 1], [-.2, .35]].map(a => new THREE.Vector2(...a)));
  const barrier = new THREE.ExtrudeGeometry(sh, { depth: 3, bevelEnabled: false }).translate(0, 0, -1.5);
  for (const [x, z] of [[-48, -8], [-48, 2], [48, -2], [48, 10], [-12, -50], [12, -50], [-14, 48], [14, 48], [-50, -52], [50, 52]]) { put(barrier.clone(), 'concrete', x, 0, z); solid(x, z, .8, 3, 1); }
  for (const [x, z] of [[-47, 18], [47, -16], [-36, 56], [38, 56], [-20, -58], [22, -56], [52, 0], [-52, 6]])
    for (const [a, b] of [[0, 0], [1.2, .2], [.5, 1.1]]) { cyl(.55, .55, 1.3, 0x7d3427, x + a, .65, z + b); cyl(.58, .58, .08, 0x2a1d18, x + a, 1, z + b); solid(x + a, z + b, 1, 1, 1.3); }
  addCar(-55, 0);
  addCar(55, -6);
  addCar(-35, -55);
  addCar(36, -58);
  for (const x of [-48, 48]) for (let z = -60; z <= 60; z += 30) { cyl(.1, .14, 6, 0x22282c, x, 3, z, 8); glow(.7, .18, .4, 0xffe9b0, x, 6, z); solid(x, z, .3, .3, 6); }
  for (const x of [-46, 46]) {
    for (const y of [4.6, 5.2]) cyl(.25, .25, 100, 0x8a6a3a, x, y, 0, 10).rotation.x = Math.PI / 2;
    for (let z = -50; z <= 50; z += 12.5) { cyl(.12, .12, 4.4, 0x30383e, x, 2.2, z, 6); solid(x, z, .3, .3, 4.4); }
  }
  const coil = new THREE.TorusGeometry(.55, .035, 4, 10);
  for (let i = -70; i <= 70; i += 2.8) for (const e of [-71, 71]) { put(coil.clone(), 0x9aa0a6, i, 9.5, e); put(coil.clone(), 0x9aa0a6, e, 9.5, i).rotation.y = Math.PI / 2; }
  const rough = (g, a) => {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const X = p.getX(i), Y = p.getY(i), Z = p.getZ(i), k = 1 + a * Math.sin(X * 7 + Y * 13 + Z * 11);
      p.setXYZ(i, X * k, Y, Z * k);
    }
    g.computeVertexNormals();
    return g;
  };
  const tree = (x, z, q) => {
    cyl(.18, .38, 3.2 * q, 0x5a4030, x, 1.6 * q, z, 9);
    if (Math.round(x + z) % 2) for (let i = 0; i < 6; i++) put(rough(new THREE.ConeGeometry((2.3 - i * .32) * q, 1.7 * q, 14, 3), .22), [0x2c4a2a, 0x375a30, 0x416634][i % 3], x, (2.1 + i * .8) * q, z);
    else for (let i = 0; i < 7; i++) {
      const a = i * 2.4, r = i ? 1.3 * q : 0;
      put(rough(new THREE.IcosahedronGeometry(1.25 * q, 2), .18), [0x45702f, 0x5a8438, 0x36602a][i % 3], x + Math.cos(a) * r, (3.8 + (i % 3) * .55) * q, z + Math.sin(a) * r);
    }
    solid(x, z, .7, .7, 5);
  };
  for (let i = -52; i <= 52; i += 13) { tree(i, -67, 1); tree(i + 5, 67, .85); tree(-67.5, i, .9); tree(67.5, i + 4, 1); }
  for (let i = 0; i < 26; i++) {
    const a = i / 26 * 6.283;
    put(new THREE.IcosahedronGeometry(22 + i % 5 * 5, 2), i % 2 ? 0x56604a : 0x646a58, Math.cos(a) * 135, -6, Math.sin(a) * 135).scale.y = .55;
  }
}

function buildYards() {
  for (const [k, c] of [['red', 0xd9624c], ['blue', 0x5c94d6], ['sand', 0xe0b552], ['green', 0x86ab6a]]) texs[k] = { ...texs.metal, color: c };
  const box = (x, z, alongX, k, y = 0) => {
    const w = alongX ? 6 : 2.5, d = alongX ? 2.5 : 6;
    addWall(x - w / 2, z - d / 2, x + w / 2, z + d / 2, 2.6, y, k);
    for (let i = -2.7; i <= 2.7; i += .9) for (const e of [-1.27, 1.27]) put(new THREE.BoxGeometry(alongX ? .14 : .06, 2.3, alongX ? .06 : .14), k, x + (alongX ? i : e), y + 1.3, z + (alongX ? e : i));
  };
  const sandbags = (x, z, alongX) => {
    const bag = new THREE.CapsuleGeometry(.24, .5, 3, 8).rotateZ(Math.PI / 2);
    if (!alongX) bag.rotateY(Math.PI / 2);
    for (let r = 0; r < 3; r++) for (let i = 0; i < 4 - r % 2; i++) {
      const o = -1.4 + i * .95 + r % 2 * .47;
      put(bag.clone(), 0x9b8a62, x + (alongX ? o : 0), .2 + r * .32, z + (alongX ? 0 : o));
    }
    pushWall(x - (alongX ? 2 : .3), x + (alongX ? 2 : .3), z - (alongX ? .3 : 2), z + (alongX ? .3 : 2), 0, .95);
  };
  const sign = (text, color, w, h) => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = Math.round(512 * h / w);
    const g = c.getContext('2d');
    g.fillStyle = color;
    g.font = 'bold ' + c.height * .85 + 'px Impact,sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, 256, c.height / 2);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    scene.add(m);
    return m;
  };
  for (const [s, name, main, alt, paint] of [[1, 'A', 'red', 'sand', '#ff6a4d'], [-1, 'B', 'blue', 'green', '#59b4ff']]) {
    for (const [x, z, ax, k, two] of [[-8, 40, true, main, 1], [8, 44, false, alt], [28, 34, false, main], [-30, 46, true, alt, 1], [40, 42, true, main, 1], [-42, 34, false, alt], [27, 50, true, alt]]) {
      box(x, z * s, ax, k);
      if (two) box(x, z * s, ax, alt, 2.6);
    }
    for (const [x, z, ax] of [[5, 24, true], [-5, 24, true], [36, 20, false], [-36, 20, false], [50, 10, true], [-50, 10, true], [0, 46, true]]) sandbags(x, z * s, ax);
    for (const x of [-7, 7]) { put(new THREE.CylinderGeometry(.6, .75, 6, 14), 'concrete', x, 3, 30 * s); pushWall(x - .6, x + .6, 30 * s - .6, 30 * s + .6, 0, 6); }
    addWall(-8, 30 * s - .5, 8, 30 * s + .5, 1.4, 4.6, main);
    for (const e of [-.52, .52]) {
      const m = sign(name + ' YARD', '#ffffff', 8, 1.2);
      m.position.set(0, 5.3, 30 * s + e);
      m.rotation.y = e > 0 ? 0 : Math.PI;
    }
    const floor = sign(name, paint, 9, 9);
    floor.position.set(0, .05, 37 * s);
    floor.rotation.set(-Math.PI / 2, 0, s > 0 ? Math.PI : 0);
  }
}

function buildInteriorDetails() {
  const B = (w, h, d, c, x, y, z) => put(new THREE.BoxGeometry(w, h, d), c, x, y, z);
  const C = (r, h, c, x, y, z) => put(new THREE.CylinderGeometry(r, r, h, 10), c, x, y, z);
  const block = (x, z, w, d, y0, y1) => pushWall(x - w / 2, x + w / 2, z - d / 2, z + d / 2, y0, y1);
  const label = (text, x, y, z, ry) => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 96;
    const g = c.getContext('2d');
    g.fillStyle = '#e8b923';
    g.fillRect(0, 0, 512, 96);
    g.fillStyle = '#111';
    g.font = 'bold 62px Impact,sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, 256, 52);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(3, .56), new THREE.MeshBasicMaterial({ map: t }));
    m.position.set(x, y, z);
    m.rotation.y = ry;
    scene.add(m);
  };
  for (const z of [-10.5, 10]) { addWall(-12, z, -2, z + .5, 3.6, -4); addWall(2, z, 12, z + .5, 3.6, -4); addWall(-2, z, 2, z + .5, .8, -1.2); }
  label('BARRACKS', 0, -.85, -9.96, 0);
  label('SERVER HALL', 0, -.85, 9.96, Math.PI);
  label('COMMAND >', -31.95, -1.8, 0, Math.PI / 2);
  label('< COMMAND', 31.95, -1.8, 0, -Math.PI / 2);
  for (const x of [-10, 10]) for (const z of [-21, -17, -13]) {
    for (const y of [-3.45, -2.35]) { B(2.2, .14, 1.1, 0x4a5058, x, y, z); B(2.1, .14, 1, 0x556b4a, x, y + .14, z); B(.45, .14, .8, 0xd8d2c0, x + Math.sign(x) * .75, y + .27, z); }
    for (const a of [-1.05, 1.05]) for (const b of [-.5, .5]) C(.05, 2, 0x2b3036, x + a, -3, z + b);
    block(x, z, 2.2, 1.1, -4, -2.1);
  }
  for (let x = -5.5; x <= 5.5; x += 1) { B(.92, 2.2, .6, 0x52687a, x, -2.9, -23.65); B(.05, .3, .05, 0xd0d0d0, x + .25, -2.7, -23.3); }
  block(0, -23.65, 12, .7, -4, -1.8);
  for (const [x, z] of [[0, -17], [0, 22]]) {
    B(3, .1, 1.2, 0x7a5a3a, x, -3.05, z);
    for (const a of [-1.4, 1.4]) B(.1, .9, 1, 0x333333, x + a, -3.55, z);
    block(x, z, 3, 1.2, -4, -3);
    for (const a of [-.8, 0, .8]) { C(.07, .16, 0xd8d2c0, x + a, -2.92, z + .3); B(.6, .42, .05, 0x151515, x + a, -2.72, z - .2); glow(.52, .34, .02, 0x49c7ff, x + a, -2.72, z - .16); }
    for (const a of [-.9, .9]) { C(.28, .1, 0x2b3036, x + a, -3.45, z + 1.2); C(.05, .55, 0x555555, x + a, -3.73, z + 1.2); }
  }
  for (const x of [-6, 6]) for (const z of [13, 16, 19]) {
    B(1, 2.5, 2.2, 0x1c2126, x, -2.75, z);
    block(x, z, 1, 2.2, -4, -1.5);
    for (let i = 0; i < 14; i++) glow(.03, .05, .14, i % 4 ? 0x3dff8a : 0xffb020, x - Math.sign(x) * .52, -3.7 + i * .14, z - .8 + (i * 7 % 9) * .2);
  }
  const rib = new THREE.TorusGeometry(2.42, .11, 6, 24, Math.PI).scale(1, 1.4, 1);
  for (const x of [-29.5, 29.5]) {
    for (const z of [-16, -12, -8, -4, 4, 8, 12, 16]) put(rib.clone(), 0x6b7278, x, -4, z);
    for (const [a, c] of [[-2.25, 0xa8472f], [2.25, 0x3d7a8c]]) C(.14, 34, c, x + a, -1.1, 0).rotation.x = Math.PI / 2;
    for (const a of [-1.9, 1.9]) B(.14, .02, 34, 0xd8a81e, x + a, -3.98, 0);
  }
  for (const s of [-1, 1]) for (const x of [15, 18, 21, 24]) put(rib.clone().rotateY(Math.PI / 2), 0x6b7278, x * s, -4, 0);
  texs.tent = { ...texs.hangar, color: 0x9aa870 };
  for (const x of [-53, 53]) for (const z of [-50, 50]) {
    put(new THREE.CylinderGeometry(2.2, 2.2, 4.5, 20, 1, true, Math.PI / 2, Math.PI).rotateX(Math.PI / 2), 'tent', x, 0, z);
    for (const a of [-2, 2]) block(x + a, z, .4, 4.5, 0, 1.3);
    B(.9, .3, 2, 0x556b4a, x - .9, .3, z);
    B(1.8, .1, .9, 0x7a5a3a, x, .8, z - 4);
    C(.09, .75, 0x333333, x, .4, z - 4);
    C(.07, .15, 0xd8d2c0, x + .4, .92, z - 4);
    for (const b of [-4.9, -3.1]) B(1.8, .12, .35, 0x6a4a30, x, .45, z + b);
    C(.42, .8, 0x3a2a22, x + 3, .4, z - 3);
    glow(.45, .12, .45, 0xff8a2a, x + 3, .83, z - 3);
    block(x + 3, z - 3, .8, .8, 0, .85);
    block(x, z - 4, 1.8, .9, 0, .85);
  }
  const tufts = new THREE.InstancedMesh(new THREE.ConeGeometry(.05, .5, 3).translate(0, .23, 0), new THREE.MeshLambertMaterial(), 9000);
  const o = new THREE.Object3D(), col = new THREE.Color();
  let n = 0;
  while (n < 9000) {
    const x = rnd(-69, 69), z = rnd(-69, 69);
    if (!(Math.abs(z) > 52 || (Math.abs(x) > 46 && Math.abs(z) < 48)) || Math.hypot(x, z - 58) < 10 || (Math.abs(Math.abs(x) - 58) < 7 && Math.abs(Math.abs(z) - 30) < 16)) continue;
    for (let i = 0; i < 6; i++, n++) {
      o.position.set(x + rnd(-.3, .3), 0, z + rnd(-.3, .3));
      o.rotation.set(rnd(-.4, .4), rnd(0, 6), rnd(-.4, .4));
      o.scale.setScalar(rnd(.5, 1.3));
      o.updateMatrix();
      tufts.setMatrixAt(n, o.matrix);
      tufts.setColorAt(n, col.setHSL(rnd(.19, .3), .45, rnd(.2, .38)));
    }
  }
  scene.add(tufts);
}

function mergeStatics() {
  const groups = new Map();
  for (const m of [...scene.children]) if (m.isMesh && m.castShadow && !balls.some(b => b.m === m)) {
    m.updateMatrix();
    const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    g.applyMatrix4(m.matrix);
    const key = m.material.uuid + (m.position.x > 0) + (m.position.z > 0);
    if (!groups.has(key)) groups.set(key, { material: m.material, list: [] });
    groups.get(key).list.push(g);
    scene.remove(m);
  }
  for (const { material, list } of groups.values()) {
    const out = new THREE.BufferGeometry();
    for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2]]) {
      const arr = new Float32Array(list.reduce((n, g) => n + g.attributes[name].array.length, 0));
      let o = 0;
      for (const g of list) { arr.set(g.attributes[name].array, o); o += g.attributes[name].array.length; }
      out.setAttribute(name, new THREE.BufferAttribute(arr, size));
    }
    const m = new THREE.Mesh(out, material);
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
  }
}

buildBase();
buildOutlands();
buildYards();
buildInteriorDetails();
stairs(7, 9.5, -8, -2.2, 0, 3.4);
mergeStatics();
scene.add(new THREE.Mesh(new THREE.SphereGeometry(330, 24, 16), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  vertexShader: 'varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: 'varying vec3 p;void main(){gl_FragColor=vec4(mix(vec3(.55,.62,.7),vec3(.22,.36,.56),pow(max(p.y,0.),.6)),1.);}'
})));

const height = (w, x, z) => w.ramp ? w.ramp.h0 + (w.ramp.h1 - w.ramp.h0) * clamp(((w.ramp.ax === 'x' ? x : z) - w.ramp.a0) / (w.ramp.a1 - w.ramp.a0), 0, 1) : w.y1;
const over = (w, x, z, r) => x + r > w.x0 && x - r < w.x1 && z + r > w.z0 && z - r < w.z1;
const hitsWall = (x, z, y, h, step = .55) => walls.some(w => over(w, x, z, .4) && height(w, x, z) > y + step && w.y0 < y + h);

function floorAt(x, z, y) {
  let g = -4;
  for (const w of walls) if (over(w, x, z, .3)) {
    const t = height(w, x, z);
    if (t <= y + .55 && t > g) g = t;
  }
  return g;
}

const limb = (parent, w, h, d, c, x, y, z) => {
  const m = new THREE.Mesh(new THREE.CapsuleGeometry(w, h, 3, 8), mat(c));
  m.position.set(x, y, z);
  parent.add(m);
  if (d) m.rotation.x = d;
  return m;
};

const legs = new THREE.Group();
scene.add(legs);
const hips = [-.14, .14].map(x => {
  const p = new THREE.Group();
  p.position.set(x, .88, 0);
  legs.add(p);
  limb(p, .1, .6, 0, 0x2f3540, 0, -.4, 0);
  limb(p, .09, .14, Math.PI / 2, 0x1b1e22, 0, -.8, -.07);
  return p;
});
const arms = [-.32, .32].map(x => {
  const p = new THREE.Group();
  p.position.set(x, -.36, -.3);
  camera.add(p);
  limb(p, .055, .3, 1.35, 0x3d4450, 0, 0, -.08);
  limb(p, .045, .08, 1.45, 0xb08d64, 0, .04, -.38);
  return p;
});

const dust = [];
for (let i = 0; i < 24; i++) {
  const m = new THREE.Mesh(new THREE.CircleGeometry(.14, 8), new THREE.MeshBasicMaterial({ color: 0x9aa0a6, transparent: true, opacity: 0, depthWrite: false }));
  scene.add(m);
  dust.push({ m, life: 0 });
}

function puff(n) {
  for (const d of dust) {
    if (!n) break;
    if (d.life > 0) continue;
    n--;
    d.life = .7;
    d.m.position.set(me.pos.x + rnd(-.4, .4), me.pos.y + rnd(.05, .3), me.pos.z + rnd(-.4, .4));
  }
}

let audio, noise;

function hiss(freq, vol, dur) {
  if (!audio) return;
  const t = audio.currentTime, s = audio.createBufferSource(), f = audio.createBiquadFilter(), g = audio.createGain();
  s.buffer = noise;
  f.type = 'lowpass';
  f.frequency.value = freq;
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(.001, t + dur);
  s.connect(f).connect(g).connect(audio.destination);
  s.start(t);
  s.stop(t + dur);
}

const me = { pos: new THREE.Vector3(0, 0, -38), vel: new THREE.Vector3(), vy: 0, floor: true, eye: 1.62, bob: 0, slide: 0, coyote: 0, buffer: 0 };
let yaw = Math.PI, pitch = 0, playing = false, dip = 0, sens = .0022;
const keys = {};
const menu = document.getElementById('menu');

menu.onclick = () => {
  playing = true;
  menu.style.display = 'none';
  try {
    if (!audio) {
      audio = new AudioContext();
      noise = audio.createBuffer(1, audio.sampleRate / 2, audio.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = rnd(-1, 1);
    }
    const p = renderer.domElement.requestPointerLock();
    if (p) p.catch(() => {});
  } catch (e) {}
};

function pause() {
  playing = false;
  menu.style.display = 'grid';
  for (const k in keys) keys[k] = false;
}

document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement) pause(); });
addEventListener('blur', pause);
addEventListener('keydown', e => { keys[e.code] = true; if (e.code === 'Space') e.preventDefault(); if (e.code === 'Escape') pause(); });
addEventListener('keyup', e => keys[e.code] = false);
addEventListener('mousemove', e => {
  if (!playing || !(document.pointerLockElement || e.buttons)) return;
  yaw -= e.movementX * sens;
  pitch = clamp(pitch - e.movementY * sens, -1.5, 1.5);
});
addEventListener('keydown', e => {
  if (e.repeat) return;
  if (e.code === 'Space') me.buffer = .13;
  if (e.code === 'BracketLeft') sens = Math.max(.0008, sens * .85);
  if (e.code === 'BracketRight') sens = Math.min(.006, sens * 1.18);
  if (e.code === 'KeyR') { me.pos.set(0, 0, -38); me.vel.set(0, 0, 0); me.vy = 0; yaw = Math.PI; pitch = 0; }
});

function move(dt) {
  const iz = !!keys.KeyW - !!keys.KeyS, ix = !!keys.KeyD - !!keys.KeyA, p = me.pos, v = me.vel;
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw), sprint = (keys.ShiftLeft || keys.ShiftRight) && iz > 0;
  if (keys.KeyC && sprint && me.floor && me.slide <= -.6) { me.slide = .7; v.multiplyScalar(1.3); hiss(180, .25, .6); }
  me.slide -= dt;
  const sliding = me.slide > 0 && keys.KeyC, speed = keys.KeyC ? 2 : sprint ? 7.9 : 5.4, n = Math.hypot(iz, ix) || 1;
  if (sliding) { v.multiplyScalar(Math.exp(-1.3 * dt)); puff(1); }
  else {
    const k = 1 - Math.exp(-(me.floor ? 14 : 4) * dt);
    v.x += ((fx * iz - fz * ix) / n * speed - v.x) * k;
    v.z += ((fz * iz + fx * ix) / n * speed - v.z) * k;
  }
  me.coyote = me.floor ? .12 : me.coyote - dt;
  me.buffer -= dt;
  if (me.buffer > 0 && me.coyote > 0) { me.vy = 5.9; me.floor = false; me.coyote = me.buffer = 0; hiss(520, .1, .12); }
  const st = me.floor ? .55 : .1;
  if (!hitsWall(p.x + v.x * dt, p.z, p.y, 1.7, st)) p.x += v.x * dt; else v.x = 0;
  if (!hitsWall(p.x, p.z + v.z * dt, p.y, 1.7, st)) p.z += v.z * dt; else v.z = 0;
  me.vy -= 15 * dt;
  const ground = floorAt(p.x, p.z, p.y);
  p.y += me.vy * dt;
  if (p.y <= ground || (me.floor && me.vy < 0 && p.y - ground < .5)) {
    if (me.vy < -4) { dip = Math.min(.25, -me.vy * .02); hiss(240, .25, .12); puff(8); }
    p.y = ground;
    me.vy = 0;
    me.floor = true;
  } else me.floor = false;
  me.eye += ((sliding ? .8 : keys.KeyC ? 1.15 : 1.62) - me.eye) * Math.min(1, dt * 14);
  const sp = Math.hypot(v.x, v.z);
  if (me.floor && !sliding && sp > .5) {
    const was = Math.sin(me.bob);
    me.bob += dt * sp * 1.6;
    if (was * Math.sin(me.bob) < 0) { hiss(rnd(300, 450), .1, .07); if (sp > 6) puff(1); }
  }
}

function stepBalls(dt) {
  for (const b of balls) {
    const q = b.m.position, dx = q.x - me.pos.x, dz = q.z - me.pos.z, d = Math.hypot(dx, dz);
    if (d < b.r + .45 && Math.abs(q.y - me.pos.y) < 1.2) {
      const k = 3 + Math.hypot(me.vel.x, me.vel.z);
      b.v.set(dx / (d || 1) * k, 2.5, dz / (d || 1) * k);
      hiss(340, .3, .08);
    }
    b.v.y -= 15 * dt;
    for (const a of ['x', 'z']) {
      const nx = a === 'x' ? q.x + b.v.x * dt : q.x, nz = a === 'z' ? q.z + b.v.z * dt : q.z;
      if (hitsWall(nx, nz, q.y - b.r, b.r * 2)) b.v[a] *= -.5; else q[a] += b.v[a] * dt;
    }
    const g = floorAt(q.x, q.z, q.y) + b.r;
    q.y += b.v.y * dt;
    if (q.y <= g) { q.y = g; b.v.y = b.v.y < -2 ? -b.v.y * .5 : 0; b.v.x *= .97; b.v.z *= .97; }
    b.m.rotation.x += b.v.z * dt / b.r;
    b.m.rotation.z -= b.v.x * dt / b.r;
  }
}

function stepDust(dt) {
  for (const d of dust) {
    d.life -= dt;
    d.m.material.opacity = Math.max(0, d.life);
    d.m.position.y += dt * .4;
    d.m.scale.setScalar(2 - d.life);
    d.m.quaternion.copy(camera.quaternion);
  }
}

let ratio = Math.min(devicePixelRatio, 2), frames = 0, span = 0;

function tune(t) {
  frames++;
  span += t;
  if (span < 1) return;
  const rate = frames / span;
  if (rate < 40 && ratio > 1.25) { ratio = Math.max(1.25, ratio - .25); renderer.setPixelRatio(ratio); }
  if (rate > 55 && ratio < Math.min(devicePixelRatio, 2)) { ratio = Math.min(Math.min(devicePixelRatio, 2), ratio + .25); renderer.setPixelRatio(ratio); }
  frames = span = 0;
}

const clock = new THREE.Clock();

renderer.setAnimationLoop(() => {
  const raw = clock.getDelta(), dt = Math.min(raw, .05);
  tune(raw);
  if (playing) { move(dt); stepBalls(dt); }
  stepDust(dt);
  dip *= Math.exp(-8 * dt);
  const sp = Math.hypot(me.vel.x, me.vel.z), swing = me.floor ? Math.min(1, sp / 6) : 0, s = Math.sin(me.bob) * swing;
  camera.position.set(me.pos.x, me.pos.y + me.eye + Math.abs(s) * .045 - dip + Math.sin(performance.now() * .0018) * .012, me.pos.z);
  camera.rotation.set(pitch, yaw, (!!keys.KeyA - !!keys.KeyD) * .012);
  camera.fov += (74 + clamp((sp - 5.4) * 2.5, 0, 9) - camera.fov) * Math.min(1, dt * 7);
  camera.updateProjectionMatrix();
  legs.position.set(me.pos.x + Math.sin(yaw) * .22, me.pos.y, me.pos.z + Math.cos(yaw) * .22);
  legs.rotation.y = yaw;
  legs.scale.y = me.eye / 1.62;
  hips.forEach((h, i) => h.rotation.x = me.slide > 0 && keys.KeyC ? 1.1 : s * (i ? -.7 : .7));
  arms.forEach((a, i) => { a.rotation.x = s * (i ? .25 : -.25); });
  document.getElementById('lvl').textContent = me.pos.y < -1 ? 'UNDERGROUND BASE' : me.pos.y > 4 ? 'ROOFTOPS' : 'SURFACE';
  renderer.render(scene, camera);
});

addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });

window.bs = {
  renderer, scene, camera, me, walls, balls, floorAt, hitsWall,
  start: () => menu.onclick(),
  key: (c, d) => { keys[c] = d; },
  tick: (dt) => { move(dt); stepBalls(dt); stepDust(dt); },
  playing: () => playing
};
