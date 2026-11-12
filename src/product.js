import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

/* The Badri patch as a product model. Units: 1 = about 5 mm; needles are drawn far larger than real. */
const $ = (id) => document.getElementById(id);
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const isNarrow = () => innerWidth < 900;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
const V = (x, y, z) => new THREE.Vector3(x, y, z);

/* ---------- renderer ---------- */
const host = $('stage');
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.92;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.setClearColor(0xF7F2EE, 1);
host.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(renderer), 0.04).texture;
scene.environmentIntensity = 0.85;
// warm studio backdrop (also what the glass parts refract)
scene.background = (() => {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 640;
  const g = c.getContext('2d');
  g.fillStyle = '#F6F0EC'; g.fillRect(0, 0, 1024, 640);
  const r = g.createRadialGradient(560, 330, 20, 560, 330, 620);
  r.addColorStop(0, '#FCEFEA'); r.addColorStop(0.55, '#F8EFEA'); r.addColorStop(1, '#F2EAE5');
  g.fillStyle = r; g.fillRect(0, 0, 1024, 640);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
})();
const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 400);

scene.add(new THREE.HemisphereLight(0xfff4ee, 0xe8cbbf, 0.45));
const fill = new THREE.DirectionalLight(0xffeee6, 0.45);
fill.position.set(4, 6, 12);
scene.add(fill);
const key = new THREE.DirectionalLight(0xfff1e6, 1.15);
key.position.set(-5, 16, 7);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
Object.assign(key.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: 1, far: 45 });
key.shadow.bias = -0.0004;
key.shadow.normalBias = 0.03;
key.shadow.radius = 9;
scene.add(key);
const rim = new THREE.DirectionalLight(0xffe4dc, 0.7);
rim.position.set(8, 4, -10);
scene.add(rim);

/* ---------- helpers ---------- */
function rrPath(p, w, d, r) {
  const x = -w / 2, y = -d / 2;
  r = Math.min(r, w / 2, d / 2);
  // starts mid-way along the back edge so the extrusion seam stays out of view
  p.moveTo(0, y + d);
  p.lineTo(x + r, y + d); p.absarc(x + r, y + d - r, r, Math.PI / 2, Math.PI, false);
  p.lineTo(x, y + r); p.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
  p.lineTo(x + w - r, y); p.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false);
  p.lineTo(x + w, y + d - r); p.absarc(x + w - r, y + d - r, r, 0, Math.PI / 2, false);
  p.lineTo(0, y + d);
  return p;
}
function loopPts(path) {
  const pts = [];
  for (const q of path.getPoints(12)) if (!pts.length || pts[pts.length - 1].distanceTo(q) > 1e-4) pts.push(q);
  if (pts.length > 1 && pts[0].distanceTo(pts[pts.length - 1]) < 1e-4) pts.pop();
  return pts;
}
function rrShape(w, d, r, hole) {
  const s = new THREE.Shape(loopPts(rrPath(new THREE.Path(), w, d, r)));
  if (hole) s.holes.push(new THREE.Path(loopPts(rrPath(new THREE.Path(), hole[0], hole[1], hole[2]))));
  return s;
}
// extruded slab lying flat: bottom at y = 0, top at y = depth + 2 * bevel
function slab(shape, depth, bevel = 0, seg = 4, curve = 32) {
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: seg, curveSegments: curve });
  g.rotateX(-Math.PI / 2);
  g.translate(0, bevel, 0);
  return g;
}
const creased = (g) => toCreasedNormals(g, Math.PI / 3.2);
function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return t;
}
function mesh(geo, mat, parent, x = 0, y = 0, z = 0, shadow = true) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = shadow; m.receiveShadow = true;
  parent.add(m);
  return m;
}
const phys = (o) => new THREE.MeshPhysicalMaterial(o);
function outline(pts, y, parent) {
  const g = new THREE.BufferGeometry().setFromPoints(pts.map((q) => V(q.x, y, -q.y)));
  const m = new THREE.LineBasicMaterial({ color: RED, transparent: true, opacity: 0, depthWrite: false });
  m.userData.baseTransparent = true;
  parent.add(new THREE.LineLoop(g, m));
  return m;
}

const RED = 0xC0182B;
const ROLE = {
  lac: { name: 'Lactate', color: 0xD3263A, css: '#C8102E' },
  pct: { name: 'PCT', color: 0x2F6BD8, css: '#2F6BD8' },
  il6: { name: 'IL-6', color: 0x8A4CD6, css: '#8A4CD6' },
  pre: { name: 'Presepsin', color: 0xE3A31B, css: '#D99413' },
  ref: { name: 'Reference', color: 0xA9A49D, css: '#8E8982' },
  ce: { name: 'Counter', color: 0x55585E, css: '#55585E' },
  dum: { name: 'Anchor', color: 0xF0E3D2, css: '#C9B8A3' },
};

/* ---------- model ---------- */
const model = new THREE.Group();
scene.add(model);
const parts = {};
function part(id, yA, yE) {
  const root = new THREE.Group();
  root.userData.part = id;
  model.add(root);
  parts[id] = { id, root, yA, yE, y: yA, fade: 1, glow: 0, ty: yA, tf: 1, tg: 0, appliedFade: 1 };
  return root;
}

/* reader cover: soft pillow shell with the Badri mark and a status light */
const COVER = { W: 7.2, bev: 0.52, depth: 0.28, dome: 0.3 };
COVER.H = COVER.depth + 2 * COVER.bev;
const coverTop = (x, z) => COVER.H + COVER.dome * (1 - (x / 3.6) ** 2) * (1 - (z / 3.6) ** 2);
const cover = part('cover', 1.32, 3.9);
const coverMat = phys({ color: 0xE4DDD7, roughness: 0.52, clearcoat: 0.35, clearcoatRoughness: 0.45, sheen: 1, sheenRoughness: 0.35, sheenColor: new THREE.Color(0xFFF6F0), iridescence: 0.12, iridescenceIOR: 1.3 });
{
  const { W, bev, depth, dome, H } = COVER;
  const g = slab(rrShape(W - 2 * bev, W - 2 * bev, 1.9), depth, bev, 12, 48);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    if (y > H * 0.45) {
      const u = Math.min(1, Math.abs(x) / (W / 2)), v = Math.min(1, Math.abs(z) / (W / 2));
      pos.setY(i, y + dome * (1 - u * u) * (1 - v * v) * ((y - H * 0.45) / (H * 0.55)));
    }
  }
  g.deleteAttribute('uv');
  mesh(creased(g), coverMat, cover);
  // underside lip that keys into the module
  mesh(slab(rrShape(W - 0.9, W - 0.9, 1.6), 0.12, 0), coverMat, cover, 0, -0.1, 0, false);
  // Badri mark: the logo drawn onto a decal that follows the top of the cover
  {
    const img = new Image();
    img.onload = () => {
      const tex = canvasTex(1024, 1024, (g, w, h) => { g.clearRect(0, 0, w, h); const r = Math.min(w / img.width, h / img.height) * 0.92; const dw = img.width * r, dh = img.height * r; g.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh); });
      const geo = new THREE.PlaneGeometry(1.7, 1.7, 24, 24);
      const pos = geo.attributes.position;
      for (let k = 0; k < pos.count; k++) { const x = pos.getX(k), y = pos.getY(k); pos.setZ(k, coverTop(x, -0.55 - y) - coverTop(0, -0.55)); }
      geo.rotateX(-Math.PI / 2); geo.computeVertexNormals();
      const m = new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.5, metalness: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
      m.userData.baseTransparent = true;
      const decal = mesh(geo, m, cover, 0, coverTop(0, -0.55) + 0.006, -0.55, false);
      decal.renderOrder = 1;
      parts.cover.appliedFade = -1;
    };
    img.src = 'assets/badri-mark.svg';
  }
  // status light
  const ledMat = new THREE.MeshBasicMaterial({ color: 0xff2a2a, toneMapped: false });
  const led = mesh(new THREE.CapsuleGeometry(0.055, 0.36, 6, 16), ledMat, cover, 0, coverTop(0, 1.95) - 0.035, 1.95, false);
  led.rotation.z = Math.PI / 2;
  parts.cover.led = ledMat;
}

/* electronics module: anodised tray, circuit board, chips, battery, contacts */
const module = part('module', 0.42, 1.05);
const MOD = { W: 7.0, r: 1.9, wall: 0.28, H: 1.02 };
const BOARD = MOD.W - 2 * MOD.wall - 0.12;
const chips = {};
{
  const { W, r, wall, H } = MOD;
  const anod = phys({ color: 0x6B1C29, metalness: 0.7, roughness: 0.4, clearcoat: 0.25, clearcoatRoughness: 0.35, sheen: 0.4, sheenColor: new THREE.Color(0xC0606A) });
  const shell = slab(rrShape(W - 0.12, W - 0.12, r - 0.06, [W - 0.12 - 2 * wall, W - 0.12 - 2 * wall, r - 0.06 - wall]), H - 0.12, 0.06, 4, 48);
  shell.deleteAttribute('uv');
  mesh(creased(shell), anod, module);
  mesh(slab(rrShape(W - 0.3, W - 0.3, r - 0.15), 0.14, 0, 1, 48), anod, module, 0, 0.01, 0);

  // circuit board texture
  const S = 1024, B = BOARD;
  const P = (x, z) => [(x / B + 0.5) * S, (z / B + 0.5) * S];
  const boardTex = canvasTex(S, S, (g) => {
    g.fillStyle = '#141615'; g.fillRect(0, 0, S, S);
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    g.strokeStyle = 'rgba(201,154,63,0.55)'; g.lineCap = 'round'; g.lineJoin = 'round';
    for (let i = 0; i < 70; i++) {
      g.lineWidth = 1.5 + rnd() * 2.5;
      let x = rnd() * S, y = rnd() * S; g.beginPath(); g.moveTo(x, y);
      for (let k = 0; k < 3; k++) { if (rnd() < 0.5) x += (rnd() - 0.5) * 300; else y += (rnd() - 0.5) * 300; g.lineTo(x, y); }
      g.stroke();
      g.fillStyle = 'rgba(214,170,80,0.8)'; g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill();
    }
    // signal bus: contacts -> selector -> AFE -> TIA -> MCU
    g.strokeStyle = 'rgba(222,178,86,0.95)';
    for (let k = -2; k <= 2; k++) {
      g.lineWidth = 3; g.beginPath();
      const pts = [[-1.6, -1.55 + k * 0.06], [-0.2, -1.62 + k * 0.06], [1.1, -1.6 + k * 0.06], [1.55 + k * 0.08, -0.6], [1.55 + k * 0.08, 0.6]];
      pts.forEach(([x, z], i) => { const [a, b] = P(x, z); i ? g.lineTo(a, b) : g.moveTo(a, b); });
      g.stroke();
    }
    // pads under parts
    g.fillStyle = 'rgba(214,170,80,0.9)';
    for (let i = 0; i < 260; i++) { const x = rnd() * S, y = rnd() * S; g.fillRect(x, y, 6 + rnd() * 6, 4 + rnd() * 4); }
    g.fillStyle = 'rgba(237,230,219,0.5)'; g.font = '600 22px Inter, sans-serif';
    const [tx, ty] = P(-2.3, 2.55); g.fillText('BADRI · READER R1', tx, ty);
  });
  boardTex.repeat.set(1 / B, 1 / B); boardTex.offset.set(0.5, 0.5);
  const boardMat = new THREE.MeshStandardMaterial({ map: boardTex, roughness: 0.55, metalness: 0.15 });
  const edgeMat = new THREE.MeshStandardMaterial({ color: 0x2b2a22, roughness: 0.7 });
  mesh(slab(rrShape(B, B, r - wall - 0.05), 0.07, 0, 1, 48), [boardMat, edgeMat], module, 0, 0.16, 0);
  const top = 0.23;

  const chipMat = () => new THREE.MeshStandardMaterial({ color: 0x1c1c1e, roughness: 0.45, metalness: 0.2, emissive: RED, emissiveIntensity: 0 });
  const pin = new THREE.MeshStandardMaterial({ color: 0xD6AC57, metalness: 1, roughness: 0.25 });
  const pinGeo = new THREE.BoxGeometry(0.035, 0.03, 0.09);
  function chip(id, w, h, d, x, z, pins = 0) {
    const g = new THREE.Group(); g.position.set(x, top, z); module.add(g);
    const m = chipMat();
    mesh(new RoundedBoxGeometry(w, h, d, 2, 0.02), m, g, 0, h / 2, 0);
    for (let i = 0; i < pins; i++) {
      const px = -w / 2 + 0.08 + (i * (w - 0.16)) / Math.max(1, pins - 1);
      mesh(pinGeo, pin, g, px, 0.015, d / 2 + 0.03, false); mesh(pinGeo, pin, g, px, 0.015, -d / 2 - 0.03, false);
    }
    chips[id] = { g, mats: [m], w, h, d };
    return g;
  }
  chip('selector', 0.95, 0.13, 0.52, -1.6, -1.55, 8);
  chip('measurement', 0.72, 0.13, 0.72, -0.2, -1.62, 6);
  chip('conditioning', 0.6, 0.12, 0.46, 1.1, -1.6, 5);
  // controller module (XIAO-size board with shield)
  {
    const g = new THREE.Group(); g.position.set(1.55, top, 0.6); module.add(g);
    const sub = new THREE.MeshStandardMaterial({ color: 0x1d2a3a, roughness: 0.6, emissive: RED, emissiveIntensity: 0 });
    const shield = phys({ color: 0xcfd2d6, metalness: 1, roughness: 0.28, emissive: RED, emissiveIntensity: 0 });
    mesh(new RoundedBoxGeometry(1.45, 0.07, 1.75, 2, 0.02), sub, g, 0, 0.035, 0);
    mesh(new RoundedBoxGeometry(1.1, 0.17, 1.0, 2, 0.02), shield, g, 0, 0.15, -0.25);
    for (let i = 0; i < 7; i++) { mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.02, 12), pin, g, -0.6, 0.075, -0.75 + i * 0.25, false); mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.02, 12), pin, g, 0.6, 0.075, -0.75 + i * 0.25, false); }
    mesh(new THREE.BoxGeometry(0.45, 0.12, 0.3), new THREE.MeshStandardMaterial({ color: 0xbfc3c8, metalness: 1, roughness: 0.3 }), g, 0, 0.1, 0.78);
    chips.controller = { g, mats: [sub, shield], w: 1.45, h: 0.3, d: 1.75 };
  }
  // battery: pouch cell with gold tabs
  {
    const g = new THREE.Group(); g.position.set(-0.85, top, 1.15); module.add(g);
    const cell = phys({ color: 0xd9dcdf, metalness: 0.9, roughness: 0.2, clearcoat: 0.6, emissive: RED, emissiveIntensity: 0 });
    const tab = phys({ color: 0xD9AE5A, metalness: 1, roughness: 0.25, emissive: RED, emissiveIntensity: 0 });
    mesh(new RoundedBoxGeometry(2.4, 0.44, 1.22, 4, 0.14), cell, g, 0, 0.22, 0);
    mesh(new RoundedBoxGeometry(0.2, 0.46, 1.24, 2, 0.06), tab, g, -1.2, 0.23, 0);
    mesh(new RoundedBoxGeometry(0.2, 0.46, 1.24, 2, 0.06), tab, g, 1.2, 0.23, 0);
    chips.power = { g, mats: [cell, tab], w: 2.6, h: 0.46, d: 1.24 };
  }
  // small passives
  let seed = 3; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const passive = [new THREE.MeshStandardMaterial({ color: 0xB79A6A, roughness: 0.5 }), new THREE.MeshStandardMaterial({ color: 0x2a2a2c, roughness: 0.5 }), pin];
  const pg = new THREE.BoxGeometry(0.16, 0.08, 0.09);
  const busy = [[-1.6, -1.55, 0.7, 0.45], [-0.2, -1.62, 0.55, 0.55], [1.1, -1.6, 0.5, 0.42], [1.55, 0.6, 0.9, 1.05], [-0.85, 1.15, 1.45, 0.8]];
  for (let i = 0; i < 90; i++) {
    const x = (rnd() - 0.5) * (BOARD - 1.6), z = (rnd() - 0.5) * (BOARD - 1.6);
    if (busy.some(([bx, bz, hw, hd]) => Math.abs(x - bx) < hw && Math.abs(z - bz) < hd)) continue;
    const m = mesh(pg, passive[i % 3], module, x, top + 0.04, z, false);
    m.rotation.y = rnd() < 0.5 ? 0 : Math.PI / 2;
  }
  // spring contacts on the underside that meet the patch pads
  const pogo = phys({ color: 0xE0B65E, metalness: 1, roughness: 0.2 });
  const pogoGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.16, 14);
  for (let i = 0; i < 8; i++) mesh(pogoGeo, pogo, module, -1.75 + i * 0.5, -0.06, -1.55, false);
}
// path the signal follows, in module coordinates
const SIGNAL_PATH = [V(-1.75, -0.1, -1.55), V(-1.75, 0.45, -1.55), V(-1.6, 0.45, -1.55), V(-0.2, 0.45, -1.62), V(1.1, 0.45, -1.6), V(1.55, 0.45, -0.6), V(1.55, 0.6, 0.35)];
const SIGNAL_STOPS = [{ id: 'electrode', at: 0 }, { id: 'selector', at: 0.22 }, { id: 'measurement', at: 0.45 }, { id: 'conditioning', at: 0.64 }, { id: 'controller', at: 0.92 }, { id: 'dashboard', at: 1 }];

/* sensing array: translucent backing, gold traces, microneedles */
const array = part('array', 0.36, -1.3);
const arrayInner = new THREE.Group();
array.add(arrayInner);
const ARR = { W: 5.0, D: 3.8, T: 0.2 };
const LAYOUTS = {
  robust: { dx: 0.86, grid: [['lac', 'lac', 'ref', 'pct', 'pct'], ['dum', 'ce', null, 'ce', 'dum'], ['il6', 'il6', 'ref', 'pre', 'pre']] },
};
const ROWS_Z = [-0.75, 0.25, 1.2];
const PAD_Z = -1.5;
let layoutId = 'robust';
let needles = [];
const needleGroup = new THREE.Group();
arrayInner.add(needleGroup);
const subMat = phys({ color: 0xFCEBD2, roughness: 0.18, transmission: 0.92, thickness: 0.5, ior: 1.5, attenuationColor: new THREE.Color(0xE8AE68), attenuationDistance: 2.2, envMapIntensity: 1.3, specularIntensity: 1, clearcoat: 1, clearcoatRoughness: 0.08, emissive: 0x8a4c14, emissiveIntensity: 0.06 });
{
  const { W, D, T } = ARR;
  const g = slab(rrShape(W - 0.12, D - 0.12, 0.7), T - 0.12, 0.06, 5, 40); g.translate(0, -T / 2, 0);
  const m = mesh(creased(g), subMat, arrayInner); m.castShadow = true;
  parts.array.outline = outline(loopPts(rrPath(new THREE.Path(), W + 0.06, D + 0.06, 0.78)), 0, arrayInner);
}
const traceMats = [];
function needlePositions(id) {
  const L = LAYOUTS[id], out = [];
  L.grid.forEach((row, r) => row.forEach((role, c) => { if (role) out.push({ role, x: (c - (row.length - 1) / 2) * L.dx, z: ROWS_Z[r], r, c }); }));
  return out;
}
function traceTexture(id) {
  const { W, D } = ARR, S = 2048, H = Math.round(S * D / W);
  const P = (x, z) => [(x / W + 0.5) * S, (z / D + 0.5) * H];
  const list = needlePositions(id).filter((n) => n.role !== 'dum');
  const lanes = list.map((n) => ({ ...n, lx: n.x + 0.36 - n.r * 0.09 })).sort((a, b) => a.lx - b.lx);
  const goldDot = (g, a, b, r) => { const gr = g.createRadialGradient(a - r * 0.35, b - r * 0.35, r * 0.1, a, b, r); gr.addColorStop(0, '#FFF0C2'); gr.addColorStop(0.45, '#E8BC62'); gr.addColorStop(1, '#B07E2E'); g.fillStyle = gr; g.beginPath(); g.arc(a, b, r, 0, 7); g.fill(); };
  return canvasTex(S, H, (g) => {
    g.clearRect(0, 0, S, H);
    g.lineCap = 'round'; g.lineJoin = 'round';
    lanes.forEach((n, i) => {
      const padX = -W / 2 + 0.6 + (i * (W - 1.2)) / Math.max(1, lanes.length - 1);
      const [x0, y0] = P(n.x, n.z), [x1, y1] = P(n.lx, n.z - 0.28), [x2, y2] = P(n.lx, PAD_Z + 0.5), [x3, y3] = P(padX, PAD_Z);
      const path = new Path2D();
      path.moveTo(x0, y0); path.quadraticCurveTo(x1, y0, x1, y1); path.lineTo(x2, y2);
      path.bezierCurveTo(x2, (y2 + y3) / 2, x3, (y2 + y3) / 2 + 10, x3, y3);
      g.save(); g.shadowColor = 'rgba(255,190,90,0.9)'; g.shadowBlur = 18;
      g.strokeStyle = '#D9A548'; g.lineWidth = 8; g.stroke(path); g.restore();
      g.strokeStyle = 'rgba(255,238,190,0.95)'; g.lineWidth = 2.5; g.stroke(path);
      g.save(); g.translate(x3, y3); g.scale(1.45, 1); goldDot(g, 0, 0, 30); g.restore();
    });
    needlePositions(id).forEach((n) => {
      const [a, b] = P(n.x, n.z);
      g.save(); g.shadowColor = 'rgba(255,190,90,0.8)'; g.shadowBlur = 16;
      g.strokeStyle = n.role === 'dum' ? 'rgba(210,170,110,0.55)' : '#DDAA4E'; g.lineWidth = 7;
      g.beginPath(); g.arc(a, b, 58, 0, 7); g.stroke(); g.restore();
      g.fillStyle = 'rgba(255,236,200,0.35)'; g.beginPath(); g.arc(a, b, 50, 0, 7); g.fill();
    });
  });
}
const tracePlanes = [];
for (const side of [1, -1]) {
  const m = new THREE.MeshStandardMaterial({ transparent: true, metalness: 0.25, roughness: 0.3, depthWrite: false, emissive: 0xffffff, emissiveIntensity: 0.55 });
  m.userData.baseTransparent = true;
  traceMats.push(m);
  const geo = new THREE.PlaneGeometry(ARR.W, ARR.D);
  geo.rotateX(side > 0 ? -Math.PI / 2 : Math.PI / 2);
  const p = new THREE.Mesh(geo, m);
  p.position.y = side * (ARR.T / 2 + 0.035);
  p.renderOrder = 2;
  arrayInner.add(p); tracePlanes.push(p);
}
const NR = 0.13, NH = 0.85, TIP = 0.38;
const needleGeo = new THREE.ConeGeometry(NR, NH, 48, 1); needleGeo.rotateX(Math.PI); needleGeo.translate(0, -NH / 2, 0);
const tipGeo = new THREE.ConeGeometry(NR * TIP * 1.08, NH * TIP, 48, 1); tipGeo.rotateX(Math.PI); tipGeo.translate(0, -NH + NH * TIP / 2 - 0.004, 0);
const collarGeo = new THREE.TorusGeometry(0.2, 0.022, 10, 48); collarGeo.rotateX(Math.PI / 2);
const glowGeo = new THREE.RingGeometry(0.2, 0.27, 48); glowGeo.rotateX(Math.PI / 2);
function buildNeedles(id) {
  for (const n of needles) needleGroup.remove(n.g);
  needles = [];
  const gold = () => phys({ color: 0xD9AE5A, metalness: 1, roughness: 0.22, emissive: 0x000000 });
  for (const p of needlePositions(id)) {
    const g = new THREE.Group(); g.position.set(p.x, -ARR.T / 2 - 0.03, p.z); needleGroup.add(g);
    let body;
    if (p.role === 'dum') body = phys({ color: 0xF2E6D6, roughness: 0.35, transparent: true, opacity: 0.6, clearcoat: 1 });
    else if (p.role === 'ref') body = phys({ color: 0xCFD1D4, metalness: 1, roughness: 0.25 });
    else if (p.role === 'ce') body = phys({ color: 0x6a6d73, metalness: 1, roughness: 0.32 });
    else body = phys({ color: 0xE3E5E8, metalness: 1, roughness: 0.16 });
    if (body.transparent) body.userData.baseTransparent = true;
    const bm = mesh(needleGeo, body, g);
    bm.userData.role = p.role;
    const coat = new THREE.MeshPhysicalMaterial({ color: ROLE[p.role].color, metalness: 0.35, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.08, emissive: ROLE[p.role].color, emissiveIntensity: 0 });
    let tip = null;
    if (!['dum', 'ref', 'ce'].includes(p.role)) { tip = mesh(tipGeo, coat, g, 0, 0, 0, false); tip.userData.role = p.role; }
    const collar = mesh(collarGeo, gold(), g, 0, -0.01, 0, false);
    if (p.role === 'dum') collar.visible = false;
    const glowMat = new THREE.MeshBasicMaterial({ color: ROLE[p.role].color, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false });
    glowMat.userData.baseTransparent = true;
    const glow = mesh(glowGeo, glowMat, g, 0, -0.012, 0, false);
    needles.push({ ...p, g, body: bm, tip, coat, glowMat, hit: [bm, tip].filter(Boolean) });
  }
  const tex = traceTexture(id);
  traceMats[0].map = tex; traceMats[0].emissiveMap = tex; traceMats[0].needsUpdate = true;
  const t2 = tex.clone(); t2.needsUpdate = true; t2.repeat.set(1, -1); t2.offset.set(0, 1);
  traceMats[1].map = t2; traceMats[1].emissiveMap = t2; traceMats[1].needsUpdate = true;
  parts.array.appliedFade = -1;
}
buildNeedles(layoutId);

/* adhesive base: soft squircle with a window for the needles */
const adhesive = part('adhesive', 0, -3.4);
const adhesiveMat = (() => {
  const N = 18;
  const dots = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#EBD5BF'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const cx = (x + 0.5 + (y % 2) * 0.5) * (w / N), cy = (y + 0.5) * (h / N);
      g.fillStyle = 'rgba(255,255,255,0.75)'; g.beginPath(); g.arc(cx + 1.2, cy + 1.2, 3.4, 0, 7); g.fill();
      g.fillStyle = 'rgba(140,90,60,0.5)'; g.beginPath(); g.arc(cx, cy, 3.2, 0, 7); g.fill();
    }
  });
  dots.wrapS = dots.wrapT = THREE.RepeatWrapping; dots.repeat.set(0.45, 0.45);
  return phys({ color: 0xFFF6EC, map: dots, roughness: 0.5, sheen: 0.5, sheenRoughness: 0.4, sheenColor: new THREE.Color(0xF6E2CC), transmission: 0.25, thickness: 0.5, attenuationColor: new THREE.Color(0xF0C9A0), attenuationDistance: 2.5, clearcoat: 0.35, clearcoatRoughness: 0.35 });
})();
{
  const s = new THREE.Shape(), N = 160, A = 5.2;
  for (let i = 0; i < N; i++) {
    const t = (i / N) * Math.PI * 2, c = Math.cos(t), sn = Math.sin(t);
    const k = A * (1 - 0.085 * (Math.cos(4 * t) + 1) / 2);
    const x = k * Math.sign(c) * Math.abs(c) ** 0.42, y = k * Math.sign(sn) * Math.abs(sn) ** 0.42;
    i ? s.lineTo(x, y) : s.moveTo(x, y);
  }
  s.holes.push(new THREE.Path(loopPts(rrPath(new THREE.Path(), 4.3, 3.3, 0.75))));
  mesh(creased(slab(s, 0.06, 0.13, 8, 40)), adhesiveMat, adhesive);
  parts.adhesive.outline = outline(s.getPoints().map((q) => q.clone().multiplyScalar(1 + 0.13 / A)), 0.16, adhesive);
}

/* skin cut-away: only shown in the 'into the skin' tour step */
const SKIN = { W: 12.4, back: -4.6, cut: 1.65, slab: 2.6, epi: -0.1, derm: -1.9, bottom: -3.0, tip: 0.36 - ARR.T / 2 - 0.03 - NH };
const skinG = new THREE.Group(); skinG.visible = false; model.add(skinG);
const skinMats = [];
let isfPts = null;
{
  const { W, back, cut, slab: SL, epi, derm, bottom, tip } = SKIN;
  const wall = cut - SL;
  let sd = 7; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  const skinMat = (o) => { const m = new THREE.MeshStandardMaterial({ roughness: 0.85, transparent: true, ...o }); m.userData.base = m.opacity; m.userData.baseTransparent = true; skinMats.push(m); return m; };
  const box = (y0, y1, z0, z1, m, ro = 0) => { const o = mesh(new THREE.BoxGeometry(W, y0 - y1, z1 - z0), m, skinG, 0, (y0 + y1) / 2, (z0 + z1) / 2, false); o.renderOrder = ro; return o; };
  const epiTex = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#E9B9A3'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${170 + rnd() * 60},${100 + rnd() * 40},${80 + rnd() * 30},${0.05 + rnd() * 0.06})`; g.beginPath(); g.arc(rnd() * w, rnd() * h, 2 + rnd() * 9, 0, 7); g.fill(); }
    for (let i = 0; i < 900; i++) { g.fillStyle = 'rgba(120,70,60,0.12)'; g.beginPath(); g.arc(rnd() * w, rnd() * h, 0.8 + rnd() * 1.2, 0, 7); g.fill(); }
  });
  epiTex.wrapS = epiTex.wrapT = THREE.RepeatWrapping; epiTex.repeat.set(3, 2);
  const fatTex = canvasTex(512, 256, (g, w, h) => {
    g.fillStyle = '#EACB86'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) { const r = 12 + rnd() * 22, x = rnd() * w, y = rnd() * h; const gr = g.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r); gr.addColorStop(0, '#FBE7AE'); gr.addColorStop(1, '#DFB66C'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
  });
  fatTex.wrapS = fatTex.wrapT = THREE.RepeatWrapping; fatTex.repeat.set(2, 1);
  box(0, epi, back, cut, skinMat({ color: 0xF1C7B2, map: epiTex, roughness: 0.7, opacity: 1 }), 1);
  box(epi, derm, back, wall, skinMat({ color: 0xE89E92, opacity: 1 }));
  box(epi, derm, wall, cut, skinMat({ color: 0xF2A397, opacity: 0.6, depthWrite: false }), 3);
  box(derm, bottom, back, cut, skinMat({ color: 0xF0D394, map: fatTex, roughness: 0.75, opacity: 1 }));
  // larger blood vessels, deeper than the needle tips
  const vm = skinMat({ color: 0xB8383C, roughness: 0.45, opacity: 1 });
  for (const [z, y, r, ph] of [[cut - 0.5, -1.4, 0.1, 0], [cut - 1.3, -1.6, 0.085, 2], [cut - 2.1, -1.35, 0.1, 4]]) {
    const pts = []; for (let x = -W / 2 + 0.3; x <= W / 2 - 0.3; x += 0.7) pts.push(V(x, y + 0.08 * Math.sin(x * 0.9 + ph), z + 0.22 * Math.sin(x * 0.35 + ph)));
    mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 90, r, 10), vm, skinG, 0, 0, 0, false);
    for (let i = 0; i < 4; i++) { const x0 = -5.2 + i * 3.1 + ph * 0.15, dir = i % 2 ? -1 : 1; const b = [V(x0, y, z), V(x0 + 0.6 * dir, y + 0.16, z + 0.12), V(x0 + 1.5 * dir, y + 0.3, z + 0.08)]; mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(b), 16, r * 0.45, 8), vm, skinG, 0, 0, 0, false); }
  }
  // interstitial fluid: drifting specks in the dermis
  const N = 700, pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { pos[i * 3] = (rnd() - 0.5) * (W - 0.6); pos[i * 3 + 1] = epi - 0.08 - rnd() * (epi - derm - 0.2); pos[i * 3 + 2] = wall + 0.1 + rnd() * (SL - 0.2); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const dot = canvasTex(32, 32, (c) => { const gr = c.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = gr; c.fillRect(0, 0, 32, 32); });
  const pm = new THREE.PointsMaterial({ color: 0x5FB8DA, size: 0.14, map: dot, transparent: true, depthWrite: false, opacity: 0.9 }); pm.userData.base = 0.9; skinMats.push(pm);
  isfPts = new THREE.Points(geo, pm); isfPts.renderOrder = 4; skinG.add(isfPts);
  // dashed line at the needle tips
  const lg = new THREE.BufferGeometry().setFromPoints([V(-W / 2, tip, cut + 0.01), V(W / 2, tip, cut + 0.01)]);
  const lm = new THREE.LineDashedMaterial({ color: 0x8E1B2A, dashSize: 0.22, gapSize: 0.14, transparent: true, opacity: 0.9, depthTest: false }); lm.userData.base = 0.9; skinMats.push(lm);
  const tipLine = new THREE.Line(lg, lm); tipLine.computeLineDistances(); tipLine.renderOrder = 10; skinG.add(tipLine);
}
// read-cycle beacon: marks the needle the selector is reading
const beaconMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthTest: false, depthWrite: false });
const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.17, 24, 16), beaconMat); beacon.renderOrder = 12; scene.add(beacon);
const haloMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthTest: false, depthWrite: false, side: THREE.DoubleSide });
const haloGeo = new THREE.RingGeometry(0.3, 0.42, 48); haloGeo.rotateX(-Math.PI / 2);
const halo2 = new THREE.Mesh(haloGeo, haloMat); halo2.renderOrder = 12; scene.add(halo2);
// the patch is sliced on the same plane as the skin block
renderer.localClippingEnabled = true;
const skinClip = new THREE.Plane(V(0, 0, -1), 1e3), skinClipLocal = new THREE.Plane(V(0, 0, -1), 1e3);
for (const m of [adhesiveMat, subMat, ...traceMats]) m.clippingPlanes = [skinClip];

/* ground shadow */
const ground = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.ShadowMaterial({ opacity: 0.07, color: 0x5a2a20 }));
ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
const blobTex = canvasTex(256, 256, (g) => { const r = g.createRadialGradient(128, 128, 10, 128, 128, 128); r.addColorStop(0, 'rgba(60,30,25,0.32)'); r.addColorStop(0.55, 'rgba(60,30,25,0.12)'); r.addColorStop(1, 'rgba(60,30,25,0)'); g.fillStyle = r; g.fillRect(0, 0, 256, 256); });
const blobMat = new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false });
const blob = new THREE.Mesh(new THREE.PlaneGeometry(15, 15), blobMat);
blob.rotation.x = -Math.PI / 2; scene.add(blob);

/* signal pulse + Bluetooth rings (module view) */
const pulseMat = new THREE.MeshBasicMaterial({ color: 0xff3b47, transparent: true, opacity: 0 });
const pulse = new THREE.Mesh(new THREE.SphereGeometry(0.12, 20, 14), pulseMat);
module.add(pulse);
const haloTex = canvasTex(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,90,90,0.9)'); r.addColorStop(1, 'rgba(255,90,90,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, transparent: true, opacity: 0, depthWrite: false }));
halo.scale.setScalar(0.9); pulse.add(halo);
const bleRings = [0, 1, 2].map(() => {
  const m = new THREE.MeshBasicMaterial({ color: RED, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false });
  const r = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.025, 8, 64), m); r.rotation.x = Math.PI / 2; r.position.set(1.55, 0.8, 0.6); module.add(r); return r;
});

/* molecules drifting to the selected needle (array view) */
const molecules = Array.from({ length: 26 }, () => {
  const m = new THREE.Mesh(new THREE.SphereGeometry(0.055, 14, 10), new THREE.MeshStandardMaterial({ color: RED, emissive: RED, emissiveIntensity: 0.4, transparent: true, opacity: 0, roughness: 0.4 }));
  m.userData = { t: Math.random(), s: V(0, 0, 0), speed: 0.18 + Math.random() * 0.2 };
  arrayInner.add(m); return m;
});

/* ---------- content ---------- */
const PART_INFO = {
  cover: { n: '01', name: 'Reader cover', line: 'Protects the reusable reader.', kind: 'Reusable' },
  module: { n: '02', name: 'Electronics module', line: 'Measures the signals and sends the data.', kind: 'Reusable' },
  array: { n: '03', name: 'Sensing array', line: 'Reads the fluid just under the skin.', kind: 'Disposable' },
  adhesive: { n: '04', name: 'Adhesive base', line: 'Holds the patch in place.', kind: 'Disposable' },
};
const BIO = {
  lac: { n: '01', tag: 'Initial target', kind: 'Enzyme sensor', line: 'A sign of metabolic stress, and part of the hour-1 sepsis bundle.', how: 'An enzyme coating (lactate oxidase) reacts with lactate. The needle turns that reaction into a small current: more lactate, more current.', tech: 'Enzymatic amperometry. Lactate oxidase held in a hydrogel / PEDOT:PSS matrix oxidises L-lactate to pyruvate, producing H₂O₂. At +0.4 to +0.7 V vs Ag/AgCl the H₂O₂ is oxidised at a platinum or carbon electrode, and the Faradaic current is proportional to lactate.', ch: 'WE1 → selector S1' },
  pct: { n: '02', tag: 'Under investigation', kind: 'Antibody sensor', line: 'Procalcitonin rises with bacterial infection, within 2–4 h.', how: 'Antibodies on the needle catch PCT. A second, tagged antibody binds on top and gives a current peak the reader can measure.', tech: 'Nanostructured affinity immunosensing on carbon-nanotube-enhanced gold electrodes. A sandwich immunoassay with a redox tag (methylene blue or ferrocene) gives a voltammetric peak current on target capture.', ch: 'WE2 → selector S2' },
  il6: { n: '03', tag: 'Under investigation', kind: 'Antibody sensor', line: 'An early inflammation messenger; peaks within 2 h.', how: 'Same antibody sandwich as PCT: capture, tag, current peak.', tech: 'Nanostructured affinity immunosensing for pg/mL levels: carbon nanotubes, gold nanoparticles or PEDOT:PSS raise the surface area, and a redox-tagged sandwich assay gives distinct voltammetric peaks.', ch: 'WE3 → selector S3' },
  pre: { n: '04', tag: 'Under investigation', kind: 'Binder sensor', line: 'Released when immune cells meet bacteria; rises within 2–3 h.', how: 'Engineered binders (affimers) on a carbon electrode catch presepsin. Binding changes how much charge the surface holds, and the reader measures that change.', tech: 'Competitive or direct immunosensing with anti-presepsin Fab fragments or engineered affimers on carbon-ink electrodes, read by capacitance–voltage or electrochemical impedance scanning.', ch: 'WE4 → selector S4' },
};
const READS = [
  ['Patch · needles', 'Lactate · IL-6 · Presepsin · PCT', 'Lactate first; the three proteins are under investigation.'],
  ['Reader · light', 'Heart rate · Oxygen · Breathing · Temperature · Bilirubin', 'Bilirubin is the liver item of SOFA.'],
  ['At home after discharge', '+ CRP', 'Rises over 1–2 days, so it suits tracking recovery or relapse.'],
  ['Stays in the lab', 'NLR · PLR · CK-MB', 'Not in skin fluid, or only shows damage once sepsis is there.'],
];
const groupOf = (id) => (BIO[id] ? 'bio' : SUPPORT[id] ? 'sup' : 'reads');
const SUPPORT = {
  ref: { name: 'Reference electrode', line: 'Gives a steady voltage that the sensing needles are measured against.', mat: 'Silver / silver chloride (Ag/AgCl).', count: '2 shared needles, wired straight to the potentiostat RE terminal.' },
  ce: { name: 'Counter electrode', line: 'Completes the electrical loop so the measuring current can flow.', mat: 'Platinum or carbon.', count: '2 shared needles, wired straight to the potentiostat CE terminal.' },
  dum: { name: 'Anchor needle', line: 'Plain needles that steady the patch and spread the pressing force evenly.', mat: 'Unfunctionalised polymer, not wired.', count: '2 per patch.' },
};
const COMP = {
  selector: { n: '01', name: 'Channel selector', line: 'Connects one sensing needle at a time to the measurement circuit.', part: 'TI TMUX1108 8-channel analog multiplexer', tech: 'MCU pins D2, D3 and D4 set address bits A0–A2; D5 drives EN (active low). S1–S4 are lactate, PCT, IL-6 and presepsin, S5–S7 are spares and S8 is a baseline. After each switch the firmware waits 30 ms so switching transients settle before reading.' },
  measurement: { n: '02', name: 'Measurement circuit', line: 'Holds the chosen needle at the right voltage and measures the tiny current it makes.', part: 'TI LMP91000 potentiostat, or an equivalent circuit', tech: 'Single-channel potentiostat with WE, RE and CE terminals. WE comes from the selector output; RE goes to the two shared Ag/AgCl needles and CE to the two shared platinum/carbon needles.' },
  conditioning: { n: '03', name: 'Signal conditioning', line: 'Turns nanoamp currents into a clean voltage and filters out drift and movement noise.', part: 'Precision transimpedance amplifier + digital filtering', tech: 'Transimpedance amplification converts nanoampere sensing currents to voltage, then zero-phase digital filtering suppresses baseline drift and motion artefacts.' },
  controller: { n: '04', name: 'Controller + Bluetooth', line: 'Reads the signal, applies calibration and sends results to the clinician dashboard.', part: 'Seeed Studio XIAO nRF52840', tech: 'Ultra-low-power MCU handling local ADC conversion, calibration factor matching and Bluetooth Low Energy streaming.' },
  power: { n: '05', name: 'Power', line: 'A small cell keeps the reusable reader running between patches.', part: 'Coin cell or rechargeable battery (to be chosen)', tech: 'Sealed with the electronics inside a splash-proof, low-profile housing.' },
};
function mockCard() {
  const X = (i) => 14 + i * 42, Y = (v) => 40 - (v - 1.4) / 1.1 * 30;
  return `<div class="mock" role="img" aria-label="Mock clinician dashboard card for Fatima: quick score 1 of 3, lactate 2.3, sepsis alert">
    <div class="mrow"><span class="mk">Patient</span><span class="mclock">10:05</span></div>
    <div class="mwho"><b>Fatima, 34</b><span class="mloc">ER · bed 3</span></div>
    <div class="mcc">Chills since last night; gave birth two months ago</div>
    <div class="mnums"><div><span class="mk">Quick score</span><span class="mbig">1<small>/ 3</small></span></div><div><span class="mk">Lactate · patch</span><span class="mbig hot">2.3<small>mmol/L</small></span></div></div>
    <svg class="mspark" viewBox="0 0 240 48" aria-hidden="true">
      <line x1="8" x2="232" y1="${Y(2)}" y2="${Y(2)}" stroke="#E07A62" stroke-width="1" stroke-dasharray="3 3" opacity=".7"/>
      <text x="8" y="${Y(2) - 4}" font-size="8.5" fill="#E07A62">alert line · 2.0</text>
      <polyline points="${LAC_LINE.map((v, i) => `${X(i)},${Y(v)}`).join(' ')}" fill="none" stroke="#ADA8B1" stroke-width="1.4"/>
      ${LAC_LINE.map((v, i) => `<circle cx="${X(i)}" cy="${Y(v)}" r="${v >= 2 ? 4 : 3}" fill="${v >= 2 ? '#E07A62' : '#ECE5DA'}"/>`).join('')}
      <text x="${X(0)}" y="47" font-size="8" fill="#ADA8B1">09:40</text><text x="${X(5)}" y="47" font-size="8" fill="#ADA8B1" text-anchor="end">10:05</text>
    </svg>
    <div class="mstat"><div class="mstatus a"><i></i>Patch on · next re-score 10:15</div><div class="mstatus b" data-level="alert"><i></i>Sepsis alert · ward nurse notified</div></div>
  </div>`;
}
const CHAIN = [['electrode', 'Electrode'], ['selector', 'Selector'], ['measurement', 'Measurement'], ['conditioning', 'Conditioning'], ['controller', 'Controller'], ['dashboard', 'Dashboard']];
const PATCH = {
  backing: { n: '01', name: 'Flexible backing', line: 'A flexible circuit layer carries the needle array and routes each needle to the reader.', tech: 'The functionalised microneedle array is mounted on a flexible PCB backing with sputter-coated gold/platinum traces.' },
  adhesive: { n: '02', name: 'Adhesive base', line: 'Holds the disposable patch against the skin. The window in the middle lets the needles through.', tech: 'The final adhesive materials and layer arrangement remain to be specified.' },
  connection: { n: '03', name: 'Reader connection', line: 'Gold pads along one edge meet spring contacts under the reader when it clicks on.', tech: 'Each working electrode has its own selector input; reference and counter needles go straight to the potentiostat.' },
};

/* ---------- state ---------- */
const S = {
  mode: 'scroll', sub: null, p: 0,
  yaw: -0.62, pitch: 0, dragYaw: 0, dragPitch: 0, auto: 0,
  cam: V(0, 9, 22), tgt: V(0, 0.6, 0), shift: 0.18, vshift: 0, zoom: 1,
  flip: 0, arrScale: 1, modScale: 1, coverLift: 0, place: 0,
  signal: -1, rings: -1, skinF: 0, clipZ: 12, cycle: -1, cycleT: 0, cycleN: 0, dash: false,
};
const T = { cam: V(), tgt: V(), shift: 0, vshift: 0, flip: 0, arrScale: 1, modScale: 1, yaw: 0, place: 0 };
let lastInteract = 0;

/* ---------- DOM ---------- */
const scrolly = $('prototype');
const detail = $('detail');
const labelsEl = $('labels');
const leader = $('leader');
const hotspots = $('hotspots');
const tagLines = $('tagLines').querySelector('path');
const heroCopy = $('heroCopy');
const labelEls = {};
for (const id of Object.keys(PART_INFO)) {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'plabel'; b.dataset.part = id;
  b.innerHTML = `<span class="n">${PART_INFO[id].n}</span><span class="t"><b>${PART_INFO[id].name} <i class="kind ${PART_INFO[id].kind.toLowerCase()}">${PART_INFO[id].kind}</i></b><small>${PART_INFO[id].line}</small><em>Look inside →</em></span>`;
  b.addEventListener('click', () => openDetail(id));
  b.addEventListener('pointerenter', () => { hoverPart = id; });
  b.addEventListener('pointerleave', () => { hoverPart = null; });
  labelsEl.appendChild(b); labelEls[id] = b;
}
let hoverPart = null;
const LABEL_ANCHOR = { cover: V(3.3, 0.95, 0.9), module: V(3.35, 0.55, 0.9), array: V(2.35, 0.0, 0.8), adhesive: V(4.4, 0.25, 1.2) };

/* ---------- detail views ---------- */
let spots = [];
function clearSpots() { hotspots.innerHTML = ''; spots = []; }
function addSpot(n, getPos, onClick, cls = '') {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'spot ' + cls; b.textContent = n;
  b.addEventListener('click', (e) => { e.stopPropagation(); onClick(); });
  hotspots.appendChild(b);
  const s = { el: b, getPos }; spots.push(s); return s;
}
function addTag(text, getPos, cls = '') {
  const el = document.createElement('span'); el.className = 'tag ' + cls; el.textContent = text;
  hotspots.appendChild(el);
  const s = { el, getPos, tag: true }; spots.push(s); return s;
}
const worldOf = (obj, local) => obj.localToWorld(local.clone());

function chipBtns(list, current, onPick, cls = 'chips') {
  return `<div class="${cls}" role="tablist">${list.map(([id, label]) => `<button type="button" role="tab" data-id="${id}" aria-selected="${id === current}">${label}</button>`).join('')}</div>`;
}
function wire(root, sel, fn) { root.querySelectorAll(sel + ' button[data-id]').forEach((b) => b.addEventListener('click', () => fn(b.dataset.id))); }
function needleSvg(color) {
  return `<svg viewBox="0 0 370 170" class="needle-svg" aria-hidden="true">
    <defs><linearGradient id="gGold" x1="0" x2="1"><stop offset="0" stop-color="#9c7130"/><stop offset=".45" stop-color="#f2d38e"/><stop offset="1" stop-color="#a77a35"/></linearGradient>
    <linearGradient id="gCoat" x1="0" x2="1"><stop offset="0" stop-color="${color}" stop-opacity=".75"/><stop offset=".5" stop-color="${color}"/><stop offset="1" stop-color="${color}" stop-opacity=".8"/></linearGradient></defs>
    <ellipse cx="110" cy="150" rx="70" ry="10" fill="url(#gGold)" opacity=".55"/>
    <path d="M70 150 L110 18 L150 150 Z" fill="url(#gGold)"/>
    <path d="M90 84 L110 18 L130 84 Z" fill="url(#gCoat)"/>
    ${[0, 1, 2, 3, 4].map((i) => `<circle cx="${40 + i * 9}" cy="${40 + (i % 2) * 16}" r="${3 + (i % 3)}" fill="${color}" opacity=".5"/>`).join('')}
    <path d="M124 52 C 170 40, 190 40, 214 40" stroke="#6f6363" fill="none" stroke-width="1.2"/><circle cx="124" cy="52" r="3" fill="#2b2525"/>
    <text x="220" y="44" font-size="14" fill="#2b2525">Sensing coating</text>
    <path d="M136 112 C 170 104, 190 104, 214 104" stroke="#6f6363" fill="none" stroke-width="1.2"/><circle cx="136" cy="112" r="3" fill="#2b2525"/>
    <text x="220" y="108" font-size="14" fill="#2b2525">Electrode</text>
  </svg>`;
}

/* read cycle: the selector steps through the eight sensor needles */
const CYC_ORDER = ['lac', 'pct', 'il6', 'pre'];
const cycleNeedles = () => needles.filter((nd) => BIO[nd.role]).sort((a, b) => CYC_ORDER.indexOf(a.role) - CYC_ORDER.indexOf(b.role) || a.x - b.x);
const SIG = {
  lac: 'M2 30 C 18 30, 26 9, 56 8 S 104 11, 118 10',
  pct: 'M2 30 L 30 30 C 40 30, 44 5, 54 5 C 64 5, 68 30, 80 30 L 118 30',
  il6: 'M2 30 L 36 30 C 46 30, 50 6, 60 6 C 70 6, 74 30, 86 30 L 118 30',
  pre: 'M2 28 L 46 28 C 56 28, 54 9, 66 9 L 118 9',
};
function cycleCard() {
  const list = cycleNeedles(), i = clamp(S.cycle, 0, list.length - 1), nd = list[i];
  if (!nd) return '';
  const bits = [4, 2, 1].map((b) => (i & b ? 1 : 0)), nth = list.filter((x) => x.role === nd.role).indexOf(nd) + 1;
  return `<div class="cyc" aria-live="polite"><span class="ch">S${i + 1}</span><span class="nm">${ROLE[nd.role].name} · needle ${nth}</span>
    <span class="bits">${['A2', 'A1', 'A0'].map((n, k) => `<span class="bit" data-on="${bits[k]}"><small>${n}</small>${bits[k]}</span>`).join('')}</span>
    <svg class="cysig" viewBox="0 0 120 36" aria-hidden="true"><path d="${SIG[nd.role]}" fill="none" stroke="${ROLE[nd.role].css}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></div>`;
}
const LAC_LINE = [1.6, 1.7, 1.75, 1.85, 2.1, 2.3];
function lacLine() {
  const n = clamp(S.cycleN + 1, 1, LAC_LINE.length), shown = LAC_LINE.slice(0, n);
  const X = (i) => 28 + i * 50, Y = (v) => 80 - (v - 1.4) / 1.1 * 66;
  const over = shown[shown.length - 1] >= 2;
  return `<svg viewBox="0 0 300 96" class="lacsvg" aria-hidden="true">
    <line x1="16" x2="290" y1="${Y(2)}" y2="${Y(2)}" stroke="#C0182B" stroke-width="1.2" stroke-dasharray="4 4"/>
    <text x="290" y="${Y(2) - 6}" font-size="10.5" fill="#8E1B2A" text-anchor="end">the line · lactate 2.0</text>
    <polyline points="${shown.map((v, i) => `${X(i)},${Y(v)}`).join(' ')}" fill="none" stroke="#4a4242" stroke-width="1.4"/>
    ${shown.map((v, i) => `<circle cx="${X(i)}" cy="${Y(v)}" r="${v >= 2 ? 5.5 : 4.5}" fill="${v >= 2 ? '#C0182B' : '#2b2525'}"/>`).join('')}
    ${LAC_LINE.map((v, i) => `<text x="${X(i)}" y="94" font-size="9.5" fill="#6f6363" text-anchor="middle">${i * 5} min</text>`).join('')}
  </svg><p class="alertline ${over ? 'on' : ''}">${over ? 'Over the line: the next re-score raises a sepsis alert.' : 'Below the line: keep watching.'}</p>`;
}
function startCycle() { S.cycle = 0; S.cycleT = 0; S.cycleN = 0; renderDetail(); }
function stopCycle() { if (S.cycle < 0) return; S.cycle = -1; if (VIEWS[S.mode]) renderDetail(); }

const VIEWS = {
  array: {
    title: 'Small needles. <br>A deeper view.', sub: 'Select a sensing channel to see its proposed role.',
    init() { S.sub = S.sub && (BIO[S.sub] || SUPPORT[S.sub] || S.sub === 'reads') ? S.sub : 'lac'; S.group = groupOf(S.sub); },
    controls() {
      const bio = S.group === 'bio', reads = S.group === 'reads';
      return `<div class="ctlrow">${chipBtns([['bio', 'Biomarkers'], ['sup', 'Supporting electrodes'], ['reads', 'What it reads']], S.group, null, 'seg2 grp')}</div>
        ${reads ? '' : chipBtns(bio ? [['lac', 'Lactate'], ['pct', 'PCT'], ['il6', 'IL-6'], ['pre', 'Presepsin']] : [['ref', 'Reference'], ['ce', 'Counter'], ['dum', 'Anchor']], S.sub, null, 'chips roles')}
        <p class="fine">14 needles: 2 per biomarker, 2 reference, 2 counter, 2 anchors · drawn far larger than real</p>`;
    },
    bind(root) {
      wire(root, '.grp', (g) => { S.group = g; select(g === 'bio' ? 'lac' : g === 'sup' ? 'ref' : 'reads'); });
      wire(root, '.roles', (r) => select(r));
    },
    panel() {
      const id = S.sub;
      if (id === 'reads') return `<p class="kick">What Badri reads</p><h3>The right signals, from the right place.</h3>
        <div class="rgrid">${READS.map(([k, h, p]) => `<div class="rc"><p class="kick">${k}</p><h4>${h}</h4><p>${p}</p></div>`).join('')}</div>`;
      if (BIO[id]) {
        const b = BIO[id], c = ROLE[id].css;
        return `<p class="kick"><span>${b.n}</span> / Biomarker</p>
          <h3>${ROLE[id].name} <i class="pill" style="--c:${c}">${b.tag}</i></h3><p class="lede">${b.line}</p>
          <h4>How the needle senses it</h4><p>${b.how}</p>${needleSvg(c)}
          <details><summary>Technical details</summary><p>${b.tech}</p><p class="mono">${b.ch} · second needle for error checks and drift correction</p></details>`;
      }
      const s = SUPPORT[id];
      return `<p class="kick">Supporting electrode</p><h3>${s.name}</h3><p class="lede">${s.line}</p>
        <h4>Proposed material</h4><p>${s.mat}</p><h4>On the patch</h4><p>${s.count}</p>`;
    },
    spots() {
      const seen = new Set();
      for (const n of needles) {
        if (!BIO[n.role] || seen.has(n.role)) continue;
        seen.add(n.role);
        addSpot(BIO[n.role].n, () => worldOf(n.g, V(0, -1.2, 0)), () => { S.group = 'bio'; select(n.role); }, 'r-' + n.role);
      }
    },
  },
  module: {
    title: 'From sensing <br>to signal.', sub: 'Select a component to see its proposed role.',
    init() { if (!COMP[S.sub]) S.sub = 'selector'; },
    controls() {
      return `${chipBtns(Object.entries(COMP).map(([k, v]) => [k, v.name.replace('Measurement circuit', 'Measurement').replace('Signal conditioning', 'Conditioning')]), S.sub, null, 'chips comps')}
        <div class="chain"><ol>${CHAIN.map(([k, l]) => `<li data-k="${k}" class="${k === S.sub ? 'on' : ''}">${l}</li>`).join('')}</ol><button type="button" class="btn red sm" id="follow">Follow the signal ▶</button></div>`;
    },
    bind(root) { wire(root, '.comps', (c) => select(c)); root.querySelector('#follow').addEventListener('click', followSignal); },
    panel() {
      const c = COMP[S.sub]; if (!c) return VIEWS.module.chainPanel();
      const i = CHAIN.findIndex(([k]) => k === S.sub);
      return `<p class="kick"><span>${c.n}</span> / Selected component</p><h3>${c.name}</h3><p class="lede">${c.line}</p><hr>
        <h4>Proposed component</h4><p>${c.part}</p>
        ${i < 0 ? '' : `<div class="flow"><span>${CHAIN[i - 1] ? CHAIN[i - 1][1] : ''}</span><b>→</b><span class="on">${CHAIN[i][1]}</span><b>→</b><span>${CHAIN[i + 1] ? CHAIN[i + 1][1] : ''}</span></div>`}
        <details><summary>Technical details</summary><p>${c.tech}</p></details>`;
    },
    chainPanel() {
      if (S.sub === 'dashboard') return `<p class="kick">Signal flow</p><h3>Dashboard</h3><p class="lede">Readings stream over Bluetooth Low Energy to the clinician dashboard, where Badri re-scores the patient.</p>
        ${mockCard()}<p class="fine">What the nurse sees: a mock card with Fatima's numbers from the simulation, not real data.</p>`;
      return `<p class="kick">Signal flow</p><h3>Electrode</h3><p class="lede">The selected needle produces a tiny current as it senses its biomarker.</p><hr><p class="fine">Illustrative signal flow.</p>`;
    },
    spots() { for (const [k, c] of Object.entries(COMP)) addSpot(c.n, () => worldOf(chips[k].g, V(0, chips[k].h + 0.35, 0)), () => select(k)); },
  },
  cover: {
    title: 'Inside the <br>wearable.', sub: 'The housing and the parts beneath it.',
    init() { if (!['housing', 'inside'].includes(S.sub)) S.sub = 'housing'; },
    controls() { return chipBtns([['housing', 'Housing'], ['inside', 'Inside the reader']], S.sub, null, 'seg2 cov'); },
    bind(root) { wire(root, '.cov', (c) => select(c)); },
    panel() {
      return `<p class="kick"><span>01</span> / Reader housing</p><h3>Reader cover</h3>
        <p class="lede">A low-profile, splash-proof shell for the measurement electronics, controller and power source. It is reusable: only the patch underneath is thrown away.</p><hr>
        <h4>Explore beneath the cover</h4><p>See the parts that measure, process and send the sensor signals.</p>
        <button type="button" class="btn line" id="toModule">Reveal electronics ↓</button>`;
    },
    bindPanel(root) { root.querySelector('#toModule').addEventListener('click', () => openDetail('module')); },
    spots() { addSpot('01', () => worldOf(parts.cover.root, V(1.6, COVER.H + 0.2, 0.4)), () => select('housing')); addSpot('02', () => worldOf(chips.controller.g, V(0, 0.4, 0)), () => openDetail('module')); },
  },
  adhesive: {
    title: 'Where the patch <br>meets the skin.', sub: 'How the disposable patch is supported and positioned.',
    init() { if (!PATCH[S.sub]) S.sub = 'adhesive'; },
    controls() { return `${chipBtns(Object.entries(PATCH).map(([k, v]) => [k, v.name]), S.sub, null, 'chips pat')}<button type="button" class="btn line sm" id="place">Show placement ▶</button><p class="fine">Illustrative assembly</p>`; },
    bind(root) { wire(root, '.pat', (c) => select(c)); root.querySelector('#place').addEventListener('click', () => { pauseTour(); S.placeAnim = 0; }); },
    panel() {
      const c = PATCH[S.sub];
      return `<p class="kick"><span>${c.n}</span> / Selected component</p><h3>${c.name}</h3><p class="lede">${c.line}</p><hr>
        <h4>Proposed construction</h4><p>${c.tech}</p>`;
    },
    spots() {
      addSpot('01', () => worldOf(parts.array.root, V(-1.6, 0.3, -0.6)), () => select('backing'));
      addSpot('02', () => worldOf(parts.adhesive.root, V(-4.2, 0.35, 2.4)), () => select('adhesive'));
      addSpot('03', () => worldOf(parts.array.root, V(1.6, 0.3, PAD_Z)), () => select('connection'));
    },
  },
  skin: {
    title: 'Into <br>the skin.', sub: 'Where the needle tips stop.',
    init() { S.sub = null; },
    controls() { return '<p class="fine">Cut-away through the front row of needles · drawn far larger than real</p>'; },
    bind() {},
    panel() {
      if (S.cycle >= 0) return `<p class="kick">One reading</p><h3>One needle at a time.</h3>
        <p class="lede">The selector connects one sensor needle at a time: a short settling pause, then a reading.</p>
        <div id="cycCard">${cycleCard()}</div>
        <h4>Adding up</h4><p>One dot per lactate reading, five minutes apart. With one quick-score point already, lactate 2 crosses the line.</p>
        <div id="lacLine">${lacLine()}</div>`;
      if (S.dash) return `<p class="kick">To the dashboard</p><h3>When does it flag?</h3>
        <p class="lede">Readings go to the clinician dashboard over Bluetooth. Every 15 minutes Badri re-scores the patient from the quick score and the lactate.</p>
        <div class="rc"><p class="kick">Quick score · 0 to 3</p><p>One point each for fast breathing, low blood pressure and new confusion.</p></div>
        <div class="rc"><p class="kick">Sepsis alert when</p><ul class="rules"><li>the quick score reaches 2, or</li><li>lactate is 2 or more with one quick-score point, or</li><li>lactate is 4 or more on its own.</li></ul></div>
        <h4>Then the alarm climbs</h4><p>If nobody answers within 5 minutes, Badri pages the next person, while the first-hour clock runs.</p>
        <ol class="ladder"><li>Ward nurse</li><li>ER doctor</li><li>Responsible physician</li><li>ICU team</li></ol>
        <p class="fine">Demo thresholds, to be set with clinicians · the quick score is qSOFA (Sepsis-3).</p>`;
      return `<p class="kick">Into the skin</p><h3>Just beneath the surface.</h3>
        <p class="lede">Each needle is about 0.7 mm long. It passes through the epidermis and stops in the dermis, in the interstitial fluid that surrounds the cells.</p><hr>
        <h4>Fluid, not blood</h4><p>The larger blood vessels sit deeper than the tips. Badri reads the markers once they have crossed from the blood into the skin fluid, and the tips stay clear of the vessels.</p>
        <p class="fine">Illustrative cut-away · depth is a design target; anatomy varies.</p>`;
    },
    spots() {
      const { W, cut, epi, derm, bottom, tip } = SKIN, x = W / 2 + 0.1;
      const tag = (text, y, cls) => addTag(text, () => worldOf(skinG, V(x, y, cut)), cls);
      tag('Epidermis', epi / 2); tag('Needle tips · 0.7 mm', tip, 'tip'); tag('Dermis · interstitial fluid', -1.05); tag('Larger blood vessels', -1.5); tag('Fat', (derm + bottom) / 2);
    },
  },
};

const ORDER = ['cover', 'module', 'array', 'adhesive'];
function select(id, fromTour) { if (!fromTour) pauseTour(); S.sub = id; S.signal = -1; renderDetail(); }
function renderDetail() {
  const v = VIEWS[S.mode]; if (!v) return;
  $('dTitle').innerHTML = v.title; $('dSub').textContent = v.sub;
  const ctl = $('dCtl'); ctl.innerHTML = v.controls(); v.bind(ctl);
  const pan = $('dPanel'); pan.innerHTML = v.panel();
  const nx = ORDER[(ORDER.indexOf(S.mode) + 1) % ORDER.length];
  pan.insertAdjacentHTML('beforeend', `<button type="button" class="nextpart" id="nextPart">Next: ${PART_INFO[nx].name} →</button>`);
  pan.querySelector('#nextPart').addEventListener('click', () => { pauseTour(); openDetail(nx); });
  if (v.bindPanel) v.bindPanel(pan);
  clearSpots(); v.spots();
  spots.forEach((s, i) => s.el.classList.toggle('on', s.el.textContent === (BIO[S.sub] || COMP[S.sub] || PATCH[S.sub] || {}).n));
}
function openDetail(id) {
  if (S.mode === 'scroll') {
    const top = scrolly.offsetTop + scrolly.offsetHeight - innerHeight;
    if (Math.abs(scrollY - top) > 2) scrollTo({ top, behavior: 'instant' });
  }
  S.mode = id; S.sub = null; S.dragYaw = 0; S.dragPitch = 0; S.signal = -1; S.placeAnim = -1; S.cycle = -1; S.dash = false;
  VIEWS[id].init();
  document.documentElement.classList.add('in-detail');
  detail.hidden = false;
  renderDetail();
  history.replaceState(null, '', '#' + id);
}
function closeDetail() {
  S.mode = 'scroll'; S.dragYaw = 0; S.dragPitch = 0; S.signal = -1; S.cycle = -1; S.dash = false;
  document.documentElement.classList.remove('in-detail');
  detail.hidden = true; clearSpots();
  history.replaceState(null, '', '#prototype');
}
$('back').addEventListener('click', () => { pauseTour(); closeDetail(); });
addEventListener('keydown', (e) => { if (e.key !== 'Escape') return; if (TR.on) endTour(); if (S.mode !== 'scroll') closeDetail(); });
function followSignal(e) { if (e) pauseTour(); S.signal = 0; S.rings = -1; }

/* assembled / exploded toggles */
document.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => {
  const top = b.dataset.go === 'exploded' ? scrolly.offsetTop + scrolly.offsetHeight - innerHeight : scrolly.offsetTop;
  scrollTo({ top, behavior: reduceMotion ? 'instant' : 'smooth' });
}));


/* ---------- guided tour ---------- */
const TOUR = [
  { p: 0, dur: 3, t: 'Meet Badri', c: 'A disposable microneedle patch and a clinician dashboard that keep reading between blood tests.' },
  { p: 1, dur: 3, t: 'Four layers', c: 'You keep the reader cover and electronics. The sensing array and adhesive base are thrown away after use.' },
  { mode: 'cover', sub: 'housing', dur: 2.5, t: 'Reader cover', c: 'A low-profile, splash-proof shell you reuse with every new patch.' },
  { mode: 'cover', sub: 'inside', dur: 2.5, t: 'Under the cover', c: 'Lift it off and the electronics module sits underneath.' },
  { mode: 'module', sub: 'selector', signal: true, dur: 5, t: 'From sensing to signal', c: 'Follow one reading from a needle, through the selector and measurement circuit, out over Bluetooth.' },
  { mode: 'module', sub: 'power', dur: 2.5, t: 'Power', c: 'A small cell runs the reader between patches.' },
  { mode: 'array', sub: 'lac', dur: 3.5, t: 'Lactate', c: 'The first target. An enzyme coating turns lactate into a tiny current.' },
  { mode: 'array', sub: 'pct', dur: 3, t: 'PCT', c: 'Antibodies catch procalcitonin, which rises with bacterial infection.' },
  { mode: 'array', sub: 'il6', dur: 3, t: 'IL-6', c: 'An early inflammation messenger, caught the same way.' },
  { mode: 'array', sub: 'pre', dur: 3, t: 'Presepsin', c: 'Engineered binders catch it; binding changes the surface charge.' },
  { mode: 'adhesive', sub: 'adhesive', place: true, dur: 3.5, t: 'Where it meets the skin', c: 'The array sits in the adhesive window, needles through to the skin.' },
  { mode: 'adhesive', sub: 'connection', dur: 2.5, t: 'Reader connection', c: 'Gold pads meet spring contacts under the reader when it clicks on.' },
  { mode: 'skin', dur: 5, t: 'Into the skin', c: 'The tips stop in the dermis, in the fluid around the cells, above the larger blood vessels.' },
  { mode: 'skin', cycle: true, dur: 8.5, t: 'One reading', c: 'The selector connects one needle at a time, settles for a moment, then the reader takes its measurement.' },
  { mode: 'skin', dash: true, dur: 8, t: 'To the dashboard', c: 'Every 15 minutes the readings go over Bluetooth and Badri re-scores. Over the line, it alerts the nurse, then the ER doctor, then the ICU, until someone acts.' },
  { p: 0, dur: 4, t: "That's Badri", c: 'Fatima came in two months after giving birth, with chills and fast breathing. This time, Badri is watching.', end: true },
];
const tourEl = $('tour');
const TR = { on: false, playing: false, i: 0, t: 0, from: 0 };
const dheadEl = document.querySelector('.dhead'), dSideEl = $('dSide');
const LBL_H = 50;
let labelsTop = 0;
/* on phones the model sits in the band between the text above and the panel or tour card below */
function narrowBand() {
  const hr = host.getBoundingClientRect(), y = (v) => v - hr.top;
  let top, bottom = H;
  const tourTop = tourEl.hidden ? H : y(tourEl.getBoundingClientRect().top);
  if (S.mode === 'scroll') {
    const e = smooth(0.16, 0.62, S.p);
    const copyOn = heroCopy.offsetParent !== null && heroCopy.style.visibility !== 'hidden';
    const cb = copyOn ? Math.min(y(heroCopy.getBoundingClientRect().bottom), H - 120) : 64;
    labelsTop = Math.min(tourTop, H - 16) - 4 * LBL_H;
    top = lerp(cb, 64, e); bottom = lerp(Math.min(H, tourTop), labelsTop, e);
  } else {
    top = y(dheadEl.getBoundingClientRect().bottom);
    bottom = Math.min(tourTop, dSideEl.offsetParent !== null ? y(dSideEl.getBoundingClientRect().top) : H);
  }
  return { top, bottom: Math.max(bottom, top + 120) };
}
const segs = $('tourSegs');
segs.innerHTML = TOUR.map(() => '<i><b></b></i>').join('');
function scrollFor(p) { return scrolly.offsetTop + (scrolly.offsetHeight - innerHeight) * p; }
function enterStep(i) {
  TR.i = i; TR.t = 0;
  const st = TOUR[i];
  S.cycle = -1; S.dash = false;
  $('tourT').textContent = st.t; $('tourC').textContent = st.c;
  $('tourEnd').hidden = !st.end;
  [...segs.children].forEach((el, k) => el.classList.toggle('done', k < i));
  if (st.mode) {
    if (S.mode !== st.mode) openDetail(st.mode);
    if (st.mode === 'array') S.group = groupOf(st.sub);
    select(st.sub, true);
    if (st.signal) followSignal();
    if (st.place) S.placeAnim = 0;
    if (st.cycle) startCycle();
    if (st.dash) { S.dash = true; renderDetail(); }
  } else {
    if (S.mode !== 'scroll') closeDetail();
    TR.from = scrollY;
  }
}
function startTour() {
  TR.on = true; TR.playing = true;
  document.documentElement.classList.add('touring');
  tourEl.hidden = false; setPlayBtn();
  if (S.mode === 'scroll' && S.p > 0.05) scrollTo({ top: scrollFor(0), behavior: 'instant' });
  enterStep(0);
}
function endTour() {
  TR.on = false; TR.playing = false; tourEl.hidden = true;
  document.documentElement.classList.remove('touring');
  stopCycle(); S.dash = false;
  if (S.mode === 'skin') openDetail('adhesive');
}
function pauseTour() { if (TR.playing) { TR.playing = false; setPlayBtn(); } }
function setPlayBtn() { const b = $('tourPlay'); b.textContent = TR.playing ? 'Pause' : 'Play'; b.setAttribute('aria-pressed', String(TR.playing)); }
function tourTick(dt) {
  if (!TR.on) return;
  const st = TOUR[TR.i];
  if (TR.playing) TR.t += dt;
  const f = clamp(TR.t / st.dur, 0, 1);
  segs.children[TR.i].querySelector('b').style.width = (f * 100) + '%';
  if (!st.mode && S.mode === 'scroll' && TR.playing) {
    const k = smooth(0, Math.min(3, st.dur * 0.75), TR.t);
    scrollTo({ top: lerp(TR.from, scrollFor(st.p), k), behavior: 'instant' });
  }
  if (TR.playing && TR.t >= st.dur) { if (TR.i < TOUR.length - 1) enterStep(TR.i + 1); else { pauseTour(); } }
}
document.querySelectorAll('[data-tour]').forEach((b) => b.addEventListener('click', startTour));
$('tourPlay').addEventListener('click', () => { if (!TR.playing && TR.i === TOUR.length - 1 && TR.t >= TOUR[TR.i].dur) { enterStep(0); } TR.playing = !TR.playing; setPlayBtn(); });
$('tourNext').addEventListener('click', () => { if (TR.i < TOUR.length - 1) enterStep(TR.i + 1); });
$('tourPrev').addEventListener('click', () => { if (TR.i > 0) enterStep(TR.i - 1); });
$('tourExit').addEventListener('click', endTour);
addEventListener('wheel', () => { if (TR.on && S.mode === 'scroll') pauseTour(); }, { passive: true });
addEventListener('touchmove', () => { if (TR.on && S.mode === 'scroll') pauseTour(); }, { passive: true });
addEventListener('keydown', (e) => { if (!TR.on) return; if (e.key === 'ArrowRight') $('tourNext').click(); else if (e.key === 'ArrowLeft') $('tourPrev').click(); else if (e.key === ' ' && e.target === document.body) { e.preventDefault(); $('tourPlay').click(); } });

/* ---------- pointer: drag to rotate, click a part ---------- */
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
let drag = null;
const cv = renderer.domElement;
cv.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, moved: 0, id: e.pointerId }; pauseTour(); });
addEventListener('pointermove', (e) => {
  if (drag && e.pointerId === drag.id) {
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag.moved += Math.abs(dx) + Math.abs(dy); drag.x = e.clientX; drag.y = e.clientY;
    if (drag.moved > 4 && (S.mode !== 'scroll' || e.pointerType === 'mouse')) {
      S.dragYaw += dx * 0.008; lastInteract = performance.now();
      if (S.mode !== 'scroll') S.dragPitch = clamp(S.dragPitch + dy * 0.005, -0.35, 0.45);
    }
  } else if (e.target === cv && e.pointerType === 'mouse') {
    const hit = pick(e);
    cv.style.cursor = hit ? 'pointer' : 'grab';
    if (S.mode === 'scroll') hoverPart = hit ? hit.part : (hoverPart && labelEls[hoverPart].matches(':hover') ? hoverPart : null);
  }
});
addEventListener('pointerup', (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  const click = drag.moved < 6; drag = null;
  if (!click || e.target !== cv) return;
  const hit = pick(e); if (!hit) return;
  if (S.mode === 'scroll') { if (S.p > 0.25) openDetail(hit.part); else document.querySelector('[data-go="exploded"]').click(); }
  else if (S.mode === 'array' && hit.role) { S.group = groupOf(hit.role); select(hit.role); }
  else if (S.mode === 'module' && hit.chip) select(hit.chip);
  else if (S.mode === 'cover' && hit.part === 'module') openDetail('module');
});
function pick(e) {
  const r = cv.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const vis = Object.values(parts).filter((p) => p.root.visible && p.fade > 0.5).map((p) => p.root);
  const hits = ray.intersectObjects(vis, true);
  for (const h of hits) {
    let o = h.object, role = o.userData.role, chip = null;
    while (o && !o.userData.part) { for (const [k, c] of Object.entries(chips)) if (c.g === o) chip = k; o = o.parent; }
    if (o) return { part: o.userData.part, role, chip };
  }
  return null;
}

/* ---------- layout ---------- */
let W = 1, H = 1;
function resize() {
  W = host.clientWidth; H = host.clientHeight;
  renderer.setSize(W, H, false);
  camera.aspect = W / H; camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

/* pose targets for each mode */
function targets() {
  const n = isNarrow(), asp = Math.max(0.5, W / H);
  const fit = (d) => d * Math.max(1, (n ? 1.05 : 1.55) / asp);
  for (const p of Object.values(parts)) { p.tf = 1; p.tg = 0; }
  T.flip = 0; T.arrScale = 1; T.modScale = 1; T.place = 0;
  let yaw = -0.62, pitch = 0;
  if (S.mode === 'scroll') {
    const e = smooth(0.16, 0.62, S.p);
    for (const p of Object.values(parts)) p.ty = lerp(p.yA, p.yE, e);
    const d = lerp(fit(n ? 44 : 35), fit(n ? 56 : 43), e);
    const el = lerp(0.6, 0.36, e);
    T.tgt.set(0, lerp(0.9, 0.4, e), 0);
    T.cam.set(0, T.tgt.y + Math.sin(el) * d, Math.cos(el) * d);
    T.shift = n ? 0 : lerp(0.2, 0, e);
    T.vshift = 0;
    yaw = -0.62 + S.auto * (1 - e);
    if (hoverPart && e > 0.5) parts[hoverPart].tg = 1;
  } else {
    for (const p of Object.values(parts)) { p.ty = p.yE; p.tf = 0; }
    T.shift = n ? 0 : -0.16;
    // the model owns the left column below the heading: nudge it down and back a little on short windows
    const room = n ? 1 : clamp(1 + (900 - H) / 900, 1, 1.3);
    T.vshift = n ? 0 : TR.on ? 0.04 : 0.08;
    const lift = 0;
    if (S.mode === 'array') {
      parts.array.tf = 1; parts.array.ty = 0; T.flip = 1; T.arrScale = 1.55; yaw = -0.4; pitch = 0.08;
      const d = fit(n ? 33 : 30); T.tgt.set(0, lift * 0.8 + 1.1, 0); T.cam.set(0, T.tgt.y + d * 0.62, d * 0.78);
    } else if (S.mode === 'module') {
      parts.module.tf = 1; parts.module.ty = 0; yaw = -0.35;
      const d = fit(n ? 38 : 34); T.tgt.set(0, 0.6 + lift, 0); T.cam.set(0, T.tgt.y + d * 0.7, d * 0.72);
    } else if (S.mode === 'cover') {
      parts.module.tf = 1; parts.module.ty = 0; parts.cover.tf = 1;
      parts.cover.ty = S.sub === 'inside' ? 4.2 : 2.3; yaw = -0.5;
      const d = fit(n ? 40 : 33); T.tgt.set(0, 1.6 + lift, 0); T.cam.set(0, T.tgt.y + d * 0.5, d * 0.86);
    } else if (S.mode === 'adhesive') {
      parts.adhesive.tf = 1; parts.adhesive.ty = 0; parts.array.tf = 1;
      const pl = S.placeAnim >= 0 ? (S.placeAnim < 1 ? smooth(0, 1, S.placeAnim) : S.placeAnim < 2 ? 1 : 1 - smooth(2, 3, S.placeAnim)) : 0;
      parts.array.ty = lerp(1.9, parts.array.yA, pl); yaw = -0.5;
      if (S.sub === 'adhesive') parts.adhesive.tg = 1; else parts.array.tg = 1;
      const d = fit(n ? 40 : 34); T.tgt.set(0, 0.4 + lift, 0); T.cam.set(0, T.tgt.y + d * 0.62, d * 0.78);
    } else if (S.mode === 'skin') {
      parts.array.tf = 1; parts.array.ty = parts.array.yA; parts.adhesive.tf = 1; parts.adhesive.ty = parts.adhesive.yA; yaw = -0.42; pitch = 0.03;
      if (S.cycle >= 0) { const d = fit(n ? 25 : 19); T.tgt.set(0, -0.05 + lift, 0.8); T.cam.set(0, T.tgt.y + d * 0.28, T.tgt.z + d * 0.96); }
      else { const d = fit(n ? 54 : 44); T.tgt.set(0, -1.1 + lift, -0.3); T.cam.set(0, T.tgt.y + d * 0.25, T.tgt.z + d * 0.97); }
    }
  }
  if (n) {
    const b = narrowBand();
    T.vshift = clamp(((b.top + b.bottom) / 2 - H / 2) / H, -0.3, 0.45);
    const room = clamp(380 / (b.bottom - b.top), 1, 2.6);
    T.cam.sub(T.tgt).multiplyScalar(room).add(T.tgt);
  } else if (S.mode !== 'scroll') {
    // fill the left column; back off a little on short windows and while the tour bar is showing
    const near = TR.on ? 0.88 : 0.8;
    const room = clamp(near + (900 - H) / 900 * 0.4, near, near * 1.3);
    T.cam.sub(T.tgt).multiplyScalar(room).add(T.tgt);
  }
  T.yaw = yaw + S.dragYaw; T.pitch = pitch + S.dragPitch;
}

/* ---------- overlays ---------- */
const tmp = new THREE.Vector3();
function toScreen(v) { tmp.copy(v).project(camera); return { x: (tmp.x + 1) / 2 * W, y: (1 - tmp.y) / 2 * H, ok: tmp.z < 1 }; }
function updateOverlays() {
  const n = isNarrow();
  if (S.mode === 'scroll') {
    const show = smooth(0.5, 0.64, S.p);
    labelsEl.style.opacity = show; labelsEl.style.pointerEvents = show > 0.5 ? 'auto' : 'none';
    leader.style.opacity = n ? 0 : show;
    const colX = W - Math.min(430, W * 0.28);
    let path = '', prevY = -1e9;
    const order = ['cover', 'module', 'array', 'adhesive'];
    order.forEach((id) => {
      const a = toScreen(worldOf(parts[id].root, LABEL_ANCHOR[id]));
      const el = labelEls[id];
      el.classList.toggle('hot', hoverPart === id);
      if (n) {
        el.style.transform = `translate(18px, ${labelsTop + order.indexOf(id) * LBL_H}px)`;
      } else {
        const y = Math.max(a.y - 26, prevY + 92); prevY = y;
        el.style.transform = `translate(${colX}px, ${y}px)`;
        path += `M${a.x},${a.y} C${a.x + 40},${a.y} ${colX - 60},${y + 26} ${colX - 12},${y + 26} `;
        path += `M${a.x + 3.5},${a.y} a3.5,3.5 0 1,0 -7,0 a3.5,3.5 0 1,0 7,0 `;
      }
    });
    leader.querySelector('path').setAttribute('d', path);
    heroCopy.style.opacity = 1 - smooth(0.06, 0.2, S.p);
    heroCopy.style.transform = `translateY(${-40 * smooth(0.06, 0.2, S.p)}px)`;
    heroCopy.style.visibility = S.p > 0.22 ? 'hidden' : 'visible';
    document.querySelectorAll('[data-go]').forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.go === 'exploded') === (S.p > 0.5))));
    $('scrollHint').style.opacity = 1 - smooth(0.02, 0.1, S.p);
  }
  let tagPath = '', prevTagY = -1e9, tagX = null;
  for (const s of spots) {
    const a = toScreen(s.getPos());
    if (s.tag) {
      if (tagX === null) tagX = n ? Math.min(a.x + 40, W - 190) : a.x + 64;
      const y = Math.max(a.y - 15, prevTagY + 34); prevTagY = y;
      s.el.style.transform = `translate(${tagX}px, ${y}px)`;
      tagPath += `M${a.x},${a.y} H${a.x + 18} L${tagX - 8},${y + 15} M${a.x + 3},${a.y} a3,3 0 1,0 -6,0 a3,3 0 1,0 6,0 `;
    } else {
      s.el.style.transform = `translate(${a.x - 17}px, ${a.y - 17}px)`;
    }
    s.el.style.display = a.ok && !(s.tag && S.cycle >= 0) ? '' : 'none';
  }
  tagLines.setAttribute('d', S.cycle >= 0 ? '' : tagPath);
}

/* ---------- frame ---------- */
function applyFade(p) {
  if (Math.abs(p.appliedFade - p.fade) < 0.004) return;
  p.appliedFade = p.fade;
  p.root.visible = p.fade > (S.mode === 'scroll' ? 0.01 : 0.12);
  p.root.traverse((o) => {
    if (!o.material) return;
    for (const m of [].concat(o.material)) {
      if (m.userData.base === undefined) m.userData.base = m.opacity;
      const want = p.fade < 0.999 || !!m.userData.baseTransparent;
      if (m.transparent !== want) { m.transparent = want; m.needsUpdate = true; }
      if (!(m === p.glowMat)) m.opacity = m.userData.base * p.fade;
      if (!m.userData.baseTransparent) m.depthWrite = p.fade > 0.6;
    }
  });
}
function setGlow(mats, v) { for (const m of mats) if (m.emissive) { m.emissive.setHex(RED); m.emissiveIntensity = v; } }
const curve = new THREE.CatmullRomCurve3(SIGNAL_PATH, false, 'catmullrom', 0.1);
let last = performance.now(), visible = true;
new IntersectionObserver(([en]) => { visible = en.isIntersecting; }).observe(host);
function frame(now) {
  requestAnimationFrame(frame);
  const real = Math.min(0.5, (now - last) / 1000), dt = Math.min(0.05, real); last = now;
  if (!visible && S.mode === 'scroll') return;
  const k = reduceMotion ? 1 : 1 - Math.exp(-dt * 5.5);
  const kSlow = reduceMotion ? 1 : 1 - Math.exp(-dt * 3.2);
  if (S.mode === 'scroll') {
    const r = scrolly.getBoundingClientRect();
    S.p = clamp(-r.top / Math.max(1, r.height - innerHeight), 0, 1);
    if (!reduceMotion && now - lastInteract > 2500) S.auto += dt * 0.18 * (1 - smooth(0.1, 0.3, S.p));
    S.auto = ((S.auto + Math.PI) % (Math.PI * 2)) - Math.PI;
  }
  if (S.placeAnim >= 0) { S.placeAnim += dt * 1.1; if (S.placeAnim > 3.2) S.placeAnim = -1; }
  tourTick(real);
  targets();
  S.cam.lerp(T.cam, kSlow); S.tgt.lerp(T.tgt, kSlow);
  S.shift = lerp(S.shift, T.shift, kSlow); S.vshift = lerp(S.vshift, T.vshift, kSlow);
  S.yaw = lerp(S.yaw, T.yaw, k); S.pitch = lerp(S.pitch, T.pitch, k);
  S.flip = lerp(S.flip, T.flip, kSlow); S.arrScale = lerp(S.arrScale, T.arrScale, kSlow); S.modScale = lerp(S.modScale, T.modScale, kSlow);
  for (const p of Object.values(parts)) {
    p.y = lerp(p.y, p.ty, S.mode === 'scroll' ? 1 - Math.exp(-dt * 9) : kSlow);
    p.fade = lerp(p.fade, p.tf, k); if (Math.abs(p.fade - p.tf) < 0.005) p.fade = p.tf;
    p.glow = lerp(p.glow, p.tg, k);
    p.root.position.y = p.y; applyFade(p);
  }
  model.rotation.set(S.pitch, S.yaw, 0);
  S.skinF = lerp(S.skinF, S.mode === 'skin' ? 1 : 0, k); if (S.skinF < 0.01) S.skinF = 0;
  S.clipZ = lerp(S.clipZ, S.mode === 'skin' ? SKIN.cut : 12, kSlow);
  model.updateMatrixWorld();
  skinClipLocal.constant = S.clipZ; skinClip.copy(skinClipLocal).applyMatrix4(model.matrixWorld);
  skinG.visible = S.skinF > 0;
  if (skinG.visible) {
    for (const m of skinMats) m.opacity = m.userData.base * S.skinF;
    if (!reduceMotion) {
      const A = isfPts.geometry.attributes.position.array, tt = now * 0.0004;
      for (let i = 0; i < A.length; i += 3) { A[i] += Math.sin(tt + i) * 0.003; A[i + 1] += Math.cos(tt * 1.3 + i * 0.7) * 0.0012; if (A[i + 1] > SKIN.epi - 0.08) A[i + 1] = SKIN.derm + 0.15; if (A[i + 1] < SKIN.derm + 0.12) A[i + 1] = SKIN.epi - 0.1; }
      isfPts.geometry.attributes.position.needsUpdate = true;
    }
  }
  arrayInner.rotation.x = S.flip * Math.PI;
  parts.array.root.scale.setScalar(S.arrScale);
  parts.module.root.scale.setScalar(S.modScale);

  const t = now / 1000;
  parts.cover.led.color.setRGB(0.75 + Math.sin(t * 2.2) * 0.25, 0.06, 0.07);
  // part hover glow
  coverMat.emissive.setHex(RED); coverMat.emissiveIntensity = parts.cover.glow * 0.06;
  parts.adhesive.outline.opacity = parts.adhesive.glow * parts.adhesive.fade;
  parts.array.outline.opacity = parts.array.glow * parts.array.fade;
  subMat.emissiveIntensity = 0.12 + parts.array.glow * 0.1;

  // module: component highlight + signal
  const pulseOn = (Math.sin(t * 4) + 1) / 2;
  for (const [id, c] of Object.entries(chips)) setGlow(c.mats, S.mode === 'module' && S.sub === id ? 0.25 + pulseOn * 0.35 : (S.mode === 'scroll' && hoverPart === 'module' ? 0.06 : 0));
  if (S.signal >= 0) {
    S.signal += dt / 3;
    const s = Math.min(1, S.signal);
    pulse.position.copy(curve.getPointAt(Math.min(1, s / 0.92)));
    pulseMat.opacity = s < 0.95 ? 1 : 0; halo.material.opacity = pulseMat.opacity;
    const stop = [...SIGNAL_STOPS].reverse().find((x) => s >= x.at);
    if (stop && stop.id !== S.sub) { S.sub = stop.id; const keep = S.signal; renderDetail(); S.signal = keep; }
    if (s >= 0.92 && S.rings < 0) S.rings = 0;
    if (S.signal > 1.25) S.signal = -1;
  } else { pulseMat.opacity = 0; halo.material.opacity = 0; }
  if (S.rings >= 0) {
    S.rings += dt;
    bleRings.forEach((r, i) => { const a = (S.rings - i * 0.3); const v = a > 0 && a < 1.4 ? a / 1.4 : -1; r.material.opacity = v < 0 ? 0 : (1 - v) * 0.8; r.scale.setScalar(0.5 + Math.max(0, v) * 2.4); r.position.y = 0.8 + Math.max(0, v) * 0.6; });
    if (S.rings > 2.2) { S.rings = -1; bleRings.forEach((r) => (r.material.opacity = 0)); }
  }

  // read cycle: step to the next sensor needle
  if (S.cycle >= 0) {
    S.cycleT += dt;
    if (S.cycleT >= 1.0) { S.cycleT = 0; S.cycle = (S.cycle + 1) % cycleNeedles().length; S.cycleN++; const c = $('cycCard'); if (c) c.innerHTML = cycleCard(); const l = $('lacLine'); if (l) l.innerHTML = lacLine(); }
  }
  const cycNd = S.cycle >= 0 ? cycleNeedles()[S.cycle] : null;
  if (cycNd) {
    const c = ROLE[cycNd.role].color, ph = clamp(S.cycleT / 0.35, 0, 1);
    beaconMat.color.setHex(c); haloMat.color.setHex(c);
    beacon.position.copy(worldOf(cycNd.g, V(0, -NH, 0))); beacon.scale.setScalar(0.7 + ph * 0.5 + pulseOn * 0.15);
    beaconMat.opacity = 0.55 + pulseOn * 0.35;
    halo2.position.copy(worldOf(cycNd.g, V(0, -NH, 0))); halo2.position.y = model.position.y + 0.02; halo2.scale.setScalar(0.8 + ph * 0.9); haloMat.opacity = (1 - ph) * 0.9;
  } else { beaconMat.opacity = 0; haloMat.opacity = 0; }
  // array: needle highlight + molecules
  const inArray = S.mode === 'array';
  for (const nd of needles) {
    const on = (inArray && (nd.role === S.sub || (S.sub === 'reads' && !!BIO[nd.role]))) || nd === cycNd;
    const cyc = nd === cycNd;
    nd.glowMat.opacity = on ? 0.55 + pulseOn * 0.4 : 0;
    nd.coat.emissiveIntensity = on ? (cyc ? 1.4 : 0.35) + pulseOn * 0.4 : 0.02;
    nd.g.scale.setScalar(lerp(nd.g.scale.x, on ? (cyc ? 1.3 : 1.12) : 1, k));
  }
  const targetsN = needles.filter((nd) => (nd.role === S.sub || S.sub === 'reads') && BIO[nd.role]);
  molecules.forEach((m, i) => {
    const md = m.userData;
    if (!inArray || !targetsN.length || parts.array.fade < 0.9) { m.material.opacity = 0; return; }
    const nd = targetsN[i % targetsN.length];
    md.t += dt * md.speed;
    if (md.t >= 1 || md.for !== nd) { md.t = md.for !== nd ? Math.random() : 0; md.for = nd; md.s.set(nd.x + (Math.random() - 0.5) * 2.4, -ARR.T / 2 - 0.5 - Math.random() * 0.9, nd.z + (Math.random() - 0.5) * 1.6); m.material.color.setHex(ROLE[nd.role].color); m.material.emissive.setHex(ROLE[nd.role].color); }
    const end = V(nd.x, -ARR.T / 2 - 0.75, nd.z);
    m.position.lerpVectors(md.s, end, md.t * md.t * (3 - 2 * md.t));
    m.material.opacity = Math.sin(md.t * Math.PI) * 0.9;
  });

  // ground follows the lowest visible part
  const low = S.mode === 'scroll' ? parts.adhesive.y : S.mode === 'array' ? -1.9 * S.arrScale * 0.5 - 0.6 : S.mode === 'skin' ? SKIN.bottom : 0;
  ground.position.y = low - 0.02; blob.position.y = low - 0.01;
  blobMat.opacity = S.mode === 'array' ? 0.35 : S.mode === 'skin' ? 0 : 1;

  camera.position.copy(S.cam); camera.lookAt(S.tgt);
  camera.setViewOffset(W, H, -S.shift * W, -S.vshift * H, W, H);
  updateOverlays();
  renderer.render(scene, camera);
}
requestAnimationFrame(frame);

function openReads() { openDetail('array'); S.group = 'reads'; select('reads'); }
document.querySelectorAll('a[href="#reads"]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); openReads(); }));
if (location.hash === '#reads') setTimeout(openReads, 50);
else if (location.hash && location.hash !== '#skin' && VIEWS[location.hash.slice(1)]) setTimeout(() => openDetail(location.hash.slice(1)), 50);
