// Scena 3D studia: pulpity, do 10 postaci, drabiny finału i podium. Rysowana pod interfejsem TV.
import * as THREE from 'three';
import { buildCharacter as buildPostac } from '/postac.js';
import { resolveLook } from '/look.js';
import { buildStudio } from '/studio.js';
import { createFx } from '/fx.js';
import { EffectComposer } from '/vendor/three-addons/postprocessing/EffectComposer.js';
import { RenderPass } from '/vendor/three-addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from '/vendor/three-addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from '/vendor/three-addons/postprocessing/OutputPass.js';

const TAU = Math.PI * 2;
const STEP_H = 0.3;           // odstęp szczebli drabiny w finale
const RUNG_Z = 0.52;          // szczeble stoją przed postacią: wspina się za drabiną, twarzą do widzów
const RAIL_X = 0.66;          // połowa szerokości drabiny
const SLOTS = [0, -2.9, 2.9]; // drabiny finalistów (lider na środku)
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = u => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };
const lerp = (a, b, k) => a + (b - a) * k;
const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

/* ---------- materiały ---------- */
const gradient = (() => {
  const d = new Uint8Array([90, 170, 255]);
  const t = new THREE.DataTexture(d, 3, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true;
  return t;
})();
const matCache = new Map();
function toon(color, extra = {}) {
  const key = color + JSON.stringify(extra);
  if (!matCache.has(key)) matCache.set(key, new THREE.MeshToonMaterial({ color, gradientMap: gradient, ...extra }));
  return matCache.get(key);
}
const glow = (color, intensity = 1.6) => new THREE.MeshStandardMaterial({ color: '#000', emissive: color, emissiveIntensity: intensity });

/* ---------- geometrie wielokrotnego użytku ---------- */
const G = {
  cap: r => new THREE.SphereGeometry(r, 28, 14, 0, TAU, 0, Math.PI * 0.5),
  cyl: (rt, rb, h, s = 28) => new THREE.CylinderGeometry(rt, rb, h, s),
  box: (x, y, z) => new THREE.BoxGeometry(x, y, z),
  torus: (r, t, arc = TAU) => new THREE.TorusGeometry(r, t, 10, 28, arc)
};
function mesh(geo, mat, x = 0, y = 0, z = 0, parent) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z); m.castShadow = true;
  if (parent) parent.add(m);
  return m;
}

/* ---------- postać (postac.js) ---------- */
const LIGHT = 0.4;  // skala świateł (patrz ekspozycja w createStage)
const CS = 0.82;   // skala postaci z kreatora względem sceny
// Buduje postać z kreatora: materiały zamienia na rysunkowe (jak reszta studia),
// pulpit z postac.js usuwa (scena ma własny), a do pozowania wystawia stawy – także biodra,
// żeby postać mogła chodzić, skakać i wspinać się po drabinie.
function buildCharacter(look) {
  const cfg = resolveLook(look);
  const built = buildPostac(THREE, cfg);
  built.root.remove(built.podium);
  built.root.traverse(o => {
    if (!o.isMesh) return;
    const m = o.material;
    if (m.emissiveIntensity > 0 && m.emissive && m.emissive.getHex()) return;
    o.material = toon('#' + m.color.getHexString(), m.side === THREE.DoubleSide ? { side: THREE.DoubleSide } : {});
    m.dispose();
  });
  const root = new THREE.Group(); root.add(built.root); built.root.scale.setScalar(CS);
  const get = n => built.root.getObjectByName(n);
  const body = get('Body');
  const legs = [-1, 1].map(s => {
    const hip = new THREE.Group(); hip.position.set(0.17 * s, 0.58, 0); body.add(hip);
    for (const o of [...body.children]) {
      if ((o.name === 'Leg' || o.name === 'Shoe') && Math.sign(o.position.x) === s) { o.position.x -= 0.17 * s; o.position.y -= 0.58; hip.add(o); }
    }
    return hip;
  });
  const mouth = get('Mouth');
  const pupils = [];
  built.root.traverse(o => { if (o.name === 'Pupil') pupils.push({ o, x: o.position.x, y: o.position.y }); });
  const tall = (cfg.hat !== 'brak' && cfg.hat !== 'sluchawki') || cfg.hair === 'afro' ? 2.45 : 2.2;
  return {
    root, body, head: get('Head'), face: get('Face'), mouth, mouthRotX: mouth.rotation.x, legs, tall,
    arms: [get('ArmR'), get('ArmL')], elbows: [get('ElbowR'), get('ElbowL')],
    eyes: [get('EyeR'), get('EyeL')], pupils, cheer: cfg.cheer
  };
}
function disposeCharacter(ch) {
  ch.root.traverse(o => { if (o.isMesh) o.geometry.dispose(); });
}

/* ---------- pulpit ---------- */
function labelTexture(w = 256, h = 128) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return { cv, t };
}
const POD_H = 0.74, POD_W = 1.14, POD_Z = 0.64;   // wysokość, szerokość i odsunięcie pulpitu od postaci
// Tekstura panelu z przodu pulpitu: pionowy gradient i delikatne linie jak w ekranie LED.
let panelTex = null;
function getPanelTex() {
  if (panelTex) return panelTex;
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 128;
  const c = cv.getContext('2d'), gr = c.createLinearGradient(0, 0, 0, 128);
  gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.55, '#9a9a9a'); gr.addColorStop(1, '#3a3a3a');
  c.fillStyle = gr; c.fillRect(0, 0, 64, 128);
  c.fillStyle = 'rgba(0,0,0,0.28)'; for (let y = 0; y < 128; y += 4) c.fillRect(0, y, 64, 1.5);
  panelTex = new THREE.CanvasTexture(cv); panelTex.colorSpace = THREE.SRGBColorSpace;
  return panelTex;
}
let floorGlowTex = null;
function getGlowTex() {
  if (floorGlowTex) return floorGlowTex;
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const c = cv.getContext('2d'), gr = c.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.4, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = gr; c.fillRect(0, 0, 128, 128);
  floorGlowTex = new THREE.CanvasTexture(cv);
  return floorGlowTex;
}
// Przekrój pulpitu z przodu: trapez (u góry szerszy) z zaokrąglonymi górnymi rogami.
function trapShape(wt, wb, h, r) {
  const s = new THREE.Shape();
  s.moveTo(-wb / 2, 0); s.lineTo(wb / 2, 0);
  s.lineTo(wt / 2 - r * 0.25, h - r); s.quadraticCurveTo(wt / 2, h, wt / 2 - r, h);
  s.lineTo(-wt / 2 + r, h); s.quadraticCurveTo(-wt / 2, h, -wt / 2 + r * 0.25, h - r);
  s.closePath();
  return s;
}
function roundRect(w, d, r) {
  const s = new THREE.Shape(), x = w / 2, y = d / 2;
  s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.quadraticCurveTo(x, -y, x, -y + r); s.lineTo(x, y - r); s.quadraticCurveTo(x, y, x - r, y);
  s.lineTo(-x + r, y); s.quadraticCurveTo(-x, y, -x, y - r); s.lineTo(-x, -y + r); s.quadraticCurveTo(-x, -y, -x + r, -y);
  return s;
}
const podGeo = {};
function podiumGeos() {
  if (podGeo.body) return podGeo;
  const h = POD_H, wb = POD_W * 0.84;
  podGeo.body = new THREE.ExtrudeGeometry(trapShape(POD_W, wb, h, 0.06), { depth: 0.56, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.022, bevelSegments: 3, curveSegments: 6 });
  podGeo.body.translate(0, 0, -0.28);
  podGeo.panel = new THREE.ShapeGeometry(trapShape(POD_W - 0.12, wb - 0.1, h - 0.14, 0.04));
  podGeo.panel.translate(0, 0.06, 0);
  podGeo.top = new THREE.ExtrudeGeometry(roundRect(POD_W + 0.16, 0.76, 0.1), { depth: 0.05, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 2, curveSegments: 8 });
  podGeo.top.rotateX(-Math.PI / 2);
  podGeo.side = new THREE.BoxGeometry(0.03, Math.hypot(h - 0.04, (POD_W - wb) / 2), 0.03);
  podGeo.sideAng = Math.atan2((POD_W - wb) / 2, h - 0.04);
  podGeo.base = new THREE.ExtrudeGeometry(roundRect(wb + 0.12, 0.7, 0.08), { depth: 0.05, bevelEnabled: false, curveSegments: 6 });
  podGeo.base.rotateX(-Math.PI / 2);
  return podGeo;
}
function buildPodium(color) {
  const g = new THREE.Group(), h = POD_H, G2 = podiumGeos(), wb = POD_W * 0.84;
  const shell = mesh(G2.body, new THREE.MeshStandardMaterial({ color: '#1a2c4e', roughness: 0.45, metalness: 0.35 }), 0, 0, 0, g);
  shell.receiveShadow = true;
  const baseM = mesh(G2.base, new THREE.MeshStandardMaterial({ color: '#0c1830', roughness: 0.3, metalness: 0.6 }), 0, 0, 0.02, g); baseM.receiveShadow = true;
  const top = mesh(G2.top, new THREE.MeshStandardMaterial({ color: '#22375e', roughness: 0.25, metalness: 0.55 }), 0, h, 0.02, g); top.receiveShadow = true;
  const panelMat = new THREE.MeshStandardMaterial({ color: '#0b0f18', emissive: color, emissiveIntensity: 0.32, emissiveMap: getPanelTex(), roughness: 0.2, metalness: 0.2 });
  const panel = new THREE.Mesh(G2.panel, panelMat); panel.position.z = 0.307; g.add(panel);
  const stripMat = new THREE.MeshBasicMaterial({ color: color });
  mesh(G.box(POD_W + 0.18, 0.03, 0.03), stripMat, 0, h + 0.005, 0.4, g).castShadow = false;
  mesh(G.box(wb + 0.1, 0.03, 0.03), stripMat, 0, 0.055, 0.36, g).castShadow = false;
  for (const sx of [-1, 1]) {
    const sd = mesh(G2.side, stripMat, sx * (POD_W + wb) / 4 + sx * 0.012, h / 2, 0.31, g);
    sd.rotation.z = -sx * G2.sideAng; sd.castShadow = false;
  }
  // przycisk: metalowa obudowa, świecący pierścień i czerwona kopułka
  mesh(G.cyl(0.17, 0.19, 0.06, 32), new THREE.MeshStandardMaterial({ color: '#1b1f27', roughness: 0.3, metalness: 0.8 }), 0.3, h + 0.1, 0.1, g);
  const ringMat = new THREE.MeshBasicMaterial({ color: color });
  const ring = mesh(G.torus(0.155, 0.016), ringMat, 0.3, h + 0.132, 0.1, g); ring.rotation.x = Math.PI / 2; ring.castShadow = false;
  const btnMat = new THREE.MeshStandardMaterial({ color: '#d01420', emissive: '#ff2a32', emissiveIntensity: 0.25, roughness: 0.18, metalness: 0.05 });
  const btn = mesh(G.cap(0.13), btnMat, 0.3, h + 0.12, 0.1, g);
  // poświata na podłodze w kolorze gracza
  const glowMat = new THREE.MeshBasicMaterial({ map: getGlowTex(), color: color, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false });
  const glowP = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.7), glowMat); glowP.rotation.x = -Math.PI / 2; glowP.position.set(0, 0.025, 0.05); g.add(glowP);
  return { g, panelMat, stripMat, btn, btnMat, ringMat, glowMat };
}

/* ---------- drabina finału ---------- */
const numTex = new Map();
function numberTexture(n) {
  if (!numTex.has(n)) {
    const { cv, t } = labelTexture(64, 64), c = cv.getContext('2d');
    c.fillStyle = '#ffffff'; c.font = 'bold 44px Fredoka, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(String(n), 32, 35); t.needsUpdate = true; numTex.set(n, t);
  }
  return numTex.get(n);
}
// Postać stoi za drabiną: szczeble i poręcze są przed nią, a na samej górze czeka podest z gwiazdą.
function buildLadder(color, rungs) {
  const g = new THREE.Group(), top = rungs * STEP_H, railH = top + 0.55;
  mesh(G.cyl(0.85, 0.92, 0.06, 40), toon('#16243a'), 0, 0.03, 0.15, g).receiveShadow = true;
  const ring = mesh(G.torus(0.88, 0.025, TAU), glow(color, 1.2), 0, 0.065, 0.15, g); ring.rotation.x = Math.PI / 2;
  const railMat = toon('#9fb2d4');
  for (const sx of [-1, 1]) {
    mesh(G.box(0.08, railH, 0.09), railMat, sx * RAIL_X, railH / 2, RUNG_Z, g);
    mesh(G.cyl(0.07, 0.07, 0.05, 16), toon('#ffd12a'), sx * RAIL_X, railH + 0.02, RUNG_Z, g);
  }
  const steps = [];
  const rungGeo = G.cyl(0.04, 0.04, RAIL_X * 2, 12);
  for (let j = 1; j < rungs; j++) {
    const m = new THREE.MeshStandardMaterial({ color: '#2a3a58', emissive: color, emissiveIntensity: 0.06, roughness: 0.4 });
    const r = mesh(rungGeo, m, 0, j * STEP_H, RUNG_Z, g); r.rotation.z = Math.PI / 2; steps.push(m);
    const num = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.24), new THREE.MeshBasicMaterial({ map: numberTexture(j), transparent: true, opacity: 0.55, depthWrite: false }));
    num.position.set(-RAIL_X - 0.2, j * STEP_H, RUNG_Z); g.add(num);
  }
  // podest na szczycie (to on jest ostatnim szczeblem)
  const deckMat = new THREE.MeshStandardMaterial({ color: '#1a2a44', emissive: '#ffd12a', emissiveIntensity: 0.08, roughness: 0.4 });
  mesh(G.box(1.6, 0.1, 1.05), deckMat, 0, top - 0.05, 0.02, g).receiveShadow = true;
  steps.push(deckMat);
  mesh(G.box(1.64, 0.035, 0.035), glow('#ffd12a', 1.3), 0, top, 0.56, g);
  const back = toon('#3a4a66');
  mesh(G.box(1.6, 0.05, 0.05), back, 0, top + 0.5, -0.48, g);
  for (const sx of [-1, 1]) mesh(G.box(0.05, 0.5, 0.05), back, sx * 0.78, top + 0.25, -0.48, g);
  const star = mesh(new THREE.OctahedronGeometry(0.16), glow('#ffd12a', 1.8), 0, top + 0.78, -0.48, g);
  star.userData.spin = true;
  return { g, steps, star, top };
}

/* ---------- Tortownica: tort, celownik i krem na twarzy ---------- */
// Tort w foremce: biszkopt, warstwa kremu, bita śmietana dookoła i wisienka. Wierzch (krem) to lokalne +y.
function buildCake() {
  const g = new THREE.Group();
  const tin = mesh(G.cyl(0.36, 0.3, 0.1, 24), new THREE.MeshStandardMaterial({ color: '#c9ced8', metalness: 0.6, roughness: 0.35 }), 0, -0.05, 0, g);
  tin.castShadow = true;
  mesh(G.cyl(0.33, 0.33, 0.14, 28), toon('#e3a85f'), 0, 0.07, 0, g);
  mesh(G.cyl(0.335, 0.335, 0.03, 28), toon('#ff8fb8'), 0, 0.06, 0, g);
  mesh(G.cyl(0.34, 0.34, 0.06, 28), toon('#fffaf0'), 0, 0.17, 0, g);
  const dollop = new THREE.SphereGeometry(0.075, 12, 8);
  for (let k = 0; k < 10; k++) { const a = k / 10 * TAU; mesh(dollop, toon('#fffaf0'), Math.cos(a) * 0.27, 0.215, Math.sin(a) * 0.27, g).scale.set(1, 0.8, 1); }
  mesh(new THREE.SphereGeometry(0.16, 16, 10), toon('#fffaf0'), 0, 0.2, 0, g).scale.set(1, 0.45, 1);
  mesh(new THREE.SphereGeometry(0.075, 14, 10), new THREE.MeshStandardMaterial({ color: '#d40f2a', roughness: 0.15, emissive: '#5a0010' }), 0, 0.29, 0, g);
  const stem = mesh(G.cyl(0.008, 0.008, 0.12, 6), toon('#3d7a2a'), 0.03, 0.37, 0, g); stem.rotation.z = -0.4;
  return g;
}
// Celownik: zawsze na wierzchu i zawsze zwrócony do kamery.
function buildCrosshair() {
  const g = new THREE.Group(), spin = new THREE.Group(); g.add(spin);
  const mat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide });
  const dark = new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.45, depthTest: false, depthWrite: false, side: THREE.DoubleSide });
  const add = (geo, m, x, y, rz, parent, order) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, 0); o.rotation.z = rz; o.renderOrder = order; parent.add(o); return o; };
  add(new THREE.RingGeometry(0.47, 0.6, 56), dark, 0, 0, 0, spin, 998);
  add(new THREE.RingGeometry(0.5, 0.565, 56, 1, 0.12, Math.PI / 2 - 0.24), mat, 0, 0, 0, spin, 999);
  add(new THREE.RingGeometry(0.5, 0.565, 56, 1, Math.PI / 2 + 0.12, Math.PI / 2 - 0.24), mat, 0, 0, 0, spin, 999);
  add(new THREE.RingGeometry(0.5, 0.565, 56, 1, Math.PI + 0.12, Math.PI / 2 - 0.24), mat, 0, 0, 0, spin, 999);
  add(new THREE.RingGeometry(0.5, 0.565, 56, 1, Math.PI * 1.5 + 0.12, Math.PI / 2 - 0.24), mat, 0, 0, 0, spin, 999);
  for (let k = 0; k < 4; k++) {
    const a = k * Math.PI / 2;
    add(new THREE.PlaneGeometry(0.1, 0.32), dark, Math.cos(a) * 0.5, Math.sin(a) * 0.5, a + Math.PI / 2, g, 998);
    add(new THREE.PlaneGeometry(0.05, 0.28), mat, Math.cos(a) * 0.5, Math.sin(a) * 0.5, a + Math.PI / 2, g, 999);
  }
  add(new THREE.RingGeometry(0.15, 0.185, 32), mat, 0, 0, 0, g, 999);
  add(new THREE.CircleGeometry(0.035, 16), mat, 0, 0, 0, g, 999);
  g.visible = false;
  return { g, spin, mat, dark };
}
// Krem na twarzy: plamy na przedzie głowy i kilka zacieków. Przy ścieraniu znikają po kolei.
const CREAM_SPOTS = [[0, 0.12, 0.2], [-0.36, 0.28, 0.17], [0.38, 0.3, 0.16], [-0.28, -0.18, 0.18], [0.3, -0.12, 0.19],
  [0.02, -0.38, 0.17], [-0.55, -0.02, 0.13], [0.56, 0.06, 0.13], [0.12, 0.5, 0.15], [-0.14, -0.02, 0.15], [0.2, 0.18, 0.12]];
function buildCreamMask(ch) {
  const g = new THREE.Group(), f = ch.face, blobs = [];
  const sx = f.scale.x * 0.6, sy = f.scale.y * 0.6, sz = f.scale.z * 0.6, n = new THREE.Vector3();
  const ball = new THREE.SphereGeometry(1, 14, 10), drip = new THREE.CapsuleGeometry(0.045, 0.16, 4, 8);
  CREAM_SPOTS.forEach(([dx, dy, r], k) => {
    const dz = Math.sqrt(Math.max(0.05, 1 - dx * dx - dy * dy));
    const b = new THREE.Group();
    b.position.set(f.position.x + dx * sx * 1.02, f.position.y + dy * sy * 1.02, f.position.z + dz * sz * 1.02);
    n.set(dx / sx, dy / sy, dz / sz).normalize();
    b.lookAt(b.position.clone().add(n));
    const m = mesh(ball, toon(k % 4 === 3 ? '#ff9fc2' : '#fffaf0'), 0, 0, 0, b); m.scale.set(r * 1.3, r * 1.15, r * 0.5); m.castShadow = false;
    if (dy < 0 && k % 2 === 0) { const d = mesh(drip, toon('#fffaf0'), 0, -r * 0.9, r * 0.15, b); d.castShadow = false; }
    b.scale.setScalar(0); g.add(b); blobs.push(b);
  });
  ch.head.add(g);
  return { g, blobs, cur: 0, pop: 0 };
}

/* ---------- podium końcowe i trybuny dla kibiców ---------- */
const FINISH_X = [0, -1.65, 1.65], FINISH_H = [1.1, 0.75, 0.5];
function buildFinish() {
  const g = new THREE.Group();
  const cols = ['#ffd12a', '#c9d2dc', '#d9894a'];
  FINISH_H.forEach((hh, k) => {
    mesh(G.box(1.45, hh, 1.2), toon('#16243a'), FINISH_X[k], hh / 2, 0, g).receiveShadow = true;
    mesh(G.box(1.47, 0.08, 1.22), glow(cols[k], 1), FINISH_X[k], hh, 0, g);
    const { cv, t } = labelTexture(); const ctx = cv.getContext('2d');
    ctx.fillStyle = cols[k]; ctx.font = 'bold 100px Fredoka, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(k + 1), 128, 68); t.needsUpdate = true;
    const p = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.45), new THREE.MeshBasicMaterial({ map: t, transparent: true }));
    p.position.set(FINISH_X[k], Math.min(hh / 2, hh - 0.25), 0.61); g.add(p);
  });
  return g;
}
// Dwa stopnie trybuny: przód niski, tył wyższy. Na każdym stopniu mieszczą się dwie osoby.
const TIER = [{ y: 0.22, z: 0.25 }, { y: 0.66, z: -0.85 }];
function buildBleacher() {
  const g = new THREE.Group();
  TIER.forEach(t => {
    mesh(G.box(2.5, t.y, 1.05), toon('#13284a'), 0, t.y / 2, t.z, g).receiveShadow = true;
    mesh(G.box(2.52, 0.03, 0.03), glow('#3fd0ff', 1), 0, t.y, t.z + 0.53, g);
  });
  return g;
}

/* ---------- pozy ---------- */
// l* – ręka/noga po lewej stronie ekranu (ArmR postaci), r* – po prawej (ArmL); *e – łokieć; lg/rg – biodra.
const BASE = { x: 0, y: 0, lean: 0, rotY: 0, sq: 1, hx: 0, hy: 0, hz: 0, lx: -0.95, lz: -0.12, le: -0.5, rx: -0.95, rz: 0.12, re: -0.5, lg: 0, rg: 0, lgz: 0, rgz: 0, smile: 0.6, talk: 0 };
// Cieszynka wybrana w kreatorze -> poza na scenie.
const CHEER = { rece: 'happy', piesc: 'fist', taniec: 'dance', oklaski: 'clap', obrot: 'spin', machanie: 'wave' };
const CHEERS = new Set(['happy', 'fist', 'dance', 'clap', 'spin', 'wave']);
function pose(mood, t, ph, ctx) {
  const p = { ...BASE };
  if (ctx !== 'desk') { p.lx = p.rx = -0.15; p.le = p.re = -0.15; p.lz = -0.1; p.rz = 0.1; }
  const s = Math.sin, up = (k = 0) => { p.lx = p.rx = -2.8 + k; p.lz = -0.35; p.rz = 0.35; p.le = p.re = 0; };
  p.y = 0.012 * s(2 * t + ph); p.hy = 0.16 * s(0.5 * t + ph); p.hz = 0.05 * s(0.7 * t + ph); p.hx = 0.03 * s(0.9 * t + ph);
  switch (mood) {
    case 'think':
      p.hz = 0.22 + 0.04 * s(t * 1.5 + ph); p.hx = -0.12; p.rx = -0.6; p.rz = -0.3; p.re = -2.2; p.smile = 0.05; break;
    case 'answered':
      p.hx = 0.06 * s(4 * t + ph); p.smile = 0.8; break;
    case 'buzz':          // trzyma rękę na przycisku i odpowiada
      p.lean = 0.1; p.rx = -1.32; p.re = -0.12; p.rz = 0.05; p.hx = -0.08; p.smile = 0.9; p.talk = 1; break;
    case 'happy':
      up(0.2 * s(10 * t)); p.y = 0.16 * Math.abs(s(7 * t + ph)); p.lg = -0.25 * Math.abs(s(7 * t + ph)); p.rg = p.lg; p.hx = -0.2; p.smile = 1; break;
    case 'fist':
      p.rx = -2.5 + 0.35 * s(12 * t); p.rz = 0.25; p.re = -1.4 + 0.3 * s(12 * t); p.y = 0.06 * Math.abs(s(12 * t)); p.hx = -0.2; p.smile = 1; break;
    case 'spin': {
      const u = (t * 0.55 + ph) % 1, k = Math.min(1, u / 0.5);
      up(); p.rotY = u < 0.5 ? TAU * k * k * (3 - 2 * k) : 0; p.y = u < 0.5 ? 0.3 * s(Math.PI * k) : 0; p.lg = p.rg = u < 0.5 ? -0.3 * s(Math.PI * k) : 0; p.smile = 1; break;
    }
    case 'sad':
      p.y = -0.04; p.hx = 0.45; p.hy = 0.05 * s(0.4 * t + ph); p.lean = 0.1; p.sq = 0.97; if (ctx === 'desk') { p.lx = p.rx = -0.6; p.le = p.re = -0.3; } p.smile = -1; break;
    case 'robbed':
      p.x = 0.035 * s(40 * t); p.hx = 0.1; p.hz = 0.12 * s(9 * t); p.lx = p.rx = -0.6; p.lz = -0.9; p.rz = 0.9; p.le = p.re = -0.9; p.smile = -1; p.talk = 0.6; break;
    case 'thief':
      p.y = 0.03 * Math.abs(s(10 * t)); p.hx = -0.2; p.lx = p.rx = -1.3; p.le = p.re = -0.9; p.lz = 0.35 + 0.12 * s(12 * t); p.rz = -0.35 - 0.12 * s(12 * t); p.smile = 1; break;
    case 'dance':
      up(0.4 * s(6 * t)); p.rx = -2.8 - 0.4 * s(6 * t); p.rotY = 0.5 * s(3 * t); p.y = 0.14 * Math.abs(s(6 * t)); p.hz = 0.2 * s(6 * t);
      p.lg = -0.45 * Math.max(0, s(6 * t)); p.rg = -0.45 * Math.max(0, -s(6 * t)); p.smile = 1; break;
    case 'clap': {
      const k = 0.28 + 0.2 * s(16 * t + ph);
      p.lx = p.rx = -1.25; p.le = p.re = -0.75; p.lz = k; p.rz = -k; p.smile = 0.9; p.y = 0.02 * Math.abs(s(8 * t)); break;
    }
    case 'wave':
      p.rx = -0.2; p.rz = 2.2 + 0.35 * s(9 * t + ph); p.re = 0; p.smile = 1; p.hz = 0.1 * s(3 * t); break;
    case 'aim':           // trzyma tort nad ramieniem, drugą ręką celuje
      p.rx = -2.6; p.rz = 0.35; p.re = -1.3; p.lx = -1.5; p.le = -0.05; p.lz = 0.05; p.lean = 0.05; p.hx = 0.06; p.hy = 0; p.smile = 1;
      p.y = 0.015 * s(5 * t); break;
    case 'cower':         // zasłania twarz i zerka zza rąk
      p.lx = p.rx = -2.0; p.le = p.re = -1.2; p.lz = 0.42; p.rz = -0.42; p.y = -0.03; p.sq = 0.95; p.hx = 0.12;
      p.x = 0.02 * s(17 * t + ph); p.smile = -0.4; break;
    case 'wipe': {        // ściera krem z twarzy
      const w = s(9 * t + ph);
      p.lx = -2.3 - 0.18 * w; p.rx = -2.3 + 0.18 * w; p.le = -0.5 + 0.2 * w; p.re = -0.5 - 0.2 * w; p.lz = 0.36 + 0.1 * s(9 * t + ph + 1); p.rz = -0.36 - 0.1 * s(9 * t + ph + 2);
      p.hy = 0.22 * s(5 * t + ph); p.hx = 0.08; p.smile = -0.6; p.talk = 0.3; break;
    }
    case 'laugh': {       // zaśmiewa się: trzyma się za brzuch i klepie w pulpit
      const b = Math.abs(s(14 * t + ph));
      p.y = 0.03 * b; p.lean = -0.08 + 0.05 * b; p.hx = -0.3; p.smile = 1; p.talk = 1;
      p.lx = -0.55; p.le = -1.5; p.lz = 0.45; p.rx = -1.2 + 0.3 * b; p.re = -0.3; p.rz = 0.15; break;
    }
  }
  if (ctx === 'ladder') {
    // na drabinie lewa ręka zawsze trzyma szczebel; prawa trzyma, chyba że postać się cieszy, macha albo myśli
    p.lx = -1.85; p.le = -0.55; p.lz = -0.06; p.rotY = 0; p.x = 0; p.lg = p.rg = 0; p.y = Math.min(p.y, 0.03);
    if (CHEERS.has(mood) && mood !== 'wave') { p.rx = -2.6 + 0.35 * s(12 * t); p.rz = 0.3; p.re = -1.2 + 0.3 * s(12 * t); p.hx = -0.25; }
    else if (mood !== 'wave' && mood !== 'think') { p.rx = -1.85; p.re = -0.55; p.rz = 0.06; }
  }
  return p;
}
// Wspinaczka: ręce na zmianę łapią wyższy szczebel, nogi na zmianę wchodzą wyżej.
function climbPose(p, seg, fast) {
  const c = seg * Math.PI, k = Math.cos(c), lift = Math.abs(Math.sin(c));
  p.lx = -2.05 - 0.55 * k; p.rx = -2.05 + 0.55 * k; p.le = -0.3 - 0.35 * (1 - k) / 2; p.re = -0.3 - 0.35 * (1 + k) / 2;
  p.lz = -0.06; p.rz = 0.06; p.lg = -0.75 * Math.max(0, -k) * lift - 0.05; p.rg = -0.75 * Math.max(0, k) * lift - 0.05;
  p.lean = 0.1; p.hx = -0.18; p.hy = 0.12 * Math.sin(c * 0.5); p.smile = fast ? 1 : 0.55; p.talk = fast ? 0.3 : 0; p.rotY = 0; p.x = 0; p.y = 0;
}
// Ześlizgnięcie o szczebel w dół: wymachiwanie rękami, a po wylądowaniu znów chwyt.
function slipPose(p, u, t) {
  if (u < 0.78) {
    p.lx = -2.9 + 0.35 * Math.sin(t * 26); p.rx = -2.9 - 0.35 * Math.sin(t * 26); p.lz = -0.55; p.rz = 0.55; p.le = p.re = -0.2;
    p.lgz = -0.25; p.rgz = 0.25; p.lg = -0.2; p.rg = 0.1; p.hx = -0.25; p.hz = 0.15 * Math.sin(t * 18);
  } else { p.lx = p.rx = -1.85; p.le = p.re = -0.55; p.hx = 0.3; p.sq = 1 - 0.12 * Math.sin(Math.PI * (u - 0.78) / 0.22); }
  p.smile = -1; p.talk = 0.8; p.rotY = 0; p.x = 0; p.y = 0;
}

/* ---------- jednorazowe gesty nakładane na pozę ---------- */
const FX = {
  press: { d: 0.6, hit: 0.42, f(p, u) {     // prawa ręka uderza w przycisk na pulpicie
    if (u < 0.36) { const k = smooth(u / 0.36); p.rx = lerp(p.rx, -2.15, k); p.re = lerp(p.re, -1.3, k); p.rz = 0.05; }
    else { const k = smooth((u - 0.36) / 0.1); p.rx = lerp(-2.15, -1.32, k); p.re = lerp(-1.3, -0.12, k); p.rz = 0.05; p.lean = 0.06 * k; p.hx = 0.1 * k; }
  } },
  slam: { d: 0.8, hit: 0.36, f(p, u) {      // wciśnięcie buzzera: duży zamach, podskok, uderzenie
    if (u < 0.3) { const k = smooth(u / 0.3); p.rx = lerp(p.rx, -2.95, k); p.re = lerp(p.re, -0.2, k); p.rz = 0.25; p.y = 0.12 * k; p.lean = -0.08 * k; p.lg = p.rg = -0.2 * k; }
    else { const k = smooth((u - 0.3) / 0.08); p.rx = lerp(-2.95, -1.32, k); p.re = lerp(-0.2, -0.12, k); p.rz = 0.05; p.y = lerp(0.12, -0.03, k); p.lean = lerp(-0.08, 0.14, k); p.sq = 1 - 0.08 * k; p.smile = 1; p.talk = 0.5; }
  } },
  jump: { d: 0.8, f(p, u) {                 // dobra odpowiedź: przysiad i podskok
    if (u < 0.2) { const k = smooth(u / 0.2); p.sq = 1 - 0.14 * k; p.y = -0.03 * k; p.lg = p.rg = -0.25 * k; }
    else { const v = (u - 0.2) / 0.8; p.y = 0.45 * Math.sin(Math.PI * v); p.sq = v < 0.85 ? 1 + 0.08 * Math.sin(Math.PI * v / 0.85) : 1 - 0.12 * Math.sin(Math.PI * (v - 0.85) / 0.15); p.lg = p.rg = -0.3 * Math.sin(Math.PI * v); }
    p.smile = 1;
  } },
  shake: { d: 1.1, f(p, u) {                // zła odpowiedź: kręci głową
    p.hy = 0.5 * Math.sin(u * TAU * 2.5) * (1 - u); p.hx = 0.18; p.smile = -1; p.sq = 1 - 0.04 * Math.sin(Math.PI * u);
  } },
  // drobne gesty w czasie czekania, żeby postacie nie stały jak posągi
  nod: { d: 1.0, f(p, u) { p.hx = lerp(p.hx, 0.22 * Math.abs(Math.sin(u * TAU * 1.5)), Math.sin(Math.PI * u)); p.smile = Math.max(p.smile, 0.7); } },
  scratch: { d: 1.8, f(p, u) {              // drapie się po głowie
    const e = smooth(u / 0.2) * smooth((1 - u) / 0.2);
    p.lx = lerp(p.lx, -2.75, e); p.le = lerp(p.le, -1.75 + 0.18 * Math.sin(u * 40), e); p.lz = lerp(p.lz, -0.45, e); p.hz = lerp(p.hz, -0.18, e); p.hx = lerp(p.hx, 0.05, e);
  } },
  look: { d: 2.2, f(p, u) {                 // rozgląda się po studiu
    const e = Math.sin(Math.PI * u); p.hy = lerp(p.hy, 0.7 * Math.sin(u * TAU), e); p.hx = lerp(p.hx, -0.08, e);
  } },
  stretch: { d: 1.6, f(p, u) {              // przeciąga się
    const e = smooth(u / 0.3) * smooth((1 - u) / 0.3);
    p.lx = lerp(p.lx, -2.9, e); p.rx = lerp(p.rx, -2.9, e); p.lz = lerp(p.lz, -0.25, e); p.rz = lerp(p.rz, 0.25, e); p.le = lerp(p.le, -0.1, e); p.re = lerp(p.re, -0.1, e);
    p.sq = lerp(p.sq, 1.05, e); p.hx = lerp(p.hx, -0.25, e); p.smile = lerp(p.smile, -0.2, e); p.talk = 0.4 * e;
  } },
  bounce: { d: 1.2, f(p, u) {               // podryguje w rytm muzyki
    const e = Math.sin(Math.PI * u); p.y += 0.05 * Math.abs(Math.sin(u * TAU * 2)) * e; p.hz = lerp(p.hz, 0.12 * Math.sin(u * TAU * 2), e); p.smile = Math.max(p.smile, 0.8);
  } },
  land: { d: 0.45, f(p, u) {                // lądowanie po wejściu na scenę
    p.sq = 1 - 0.25 * Math.sin(Math.PI * u) * (1 - 0.4 * u); p.y = 0; p.lg = p.rg = -0.3 * Math.sin(Math.PI * u); p.smile = 1;
  } }
};

/* ---------- etykiety (też dla trybu bez 3D) ---------- */
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export function labelHtml(p, S) {
  const ph = S.phase, t = S.round && S.round.type, fin = S.finalists || [];
  let st = '', cls = '';
  const inFinal = fin.length && (t === 'final' || ph === 'finalists');
  if (ph === 'reveal' || ph === 'aim') {
    if (inFinal && fin.includes(p.id)) { const g = p.gain; st = p.id === S.winner ? 'NA SZCZYCIE!' : g > 0 ? `+${g} ${g > 1 ? 'szczeble' : 'szczebel'}${p.id === S.fastest ? ' · najszybszy!' : ''}` : g < 0 ? '−1 szczebel' : ''; cls = g > 0 || p.id === S.winner ? 'g' : g < 0 ? 'r' : ''; }
    else if (!inFinal) {
      const g = p.gain;
      st = g > 0 ? '+' + g : g < 0 ? '−' + (-g) : (S.question && p.ans !== null && p.ans !== S.question.c ? '✗' : '');
      if (t === 'bet' && typeof p.bet === 'number') st += ` (stawka ${p.bet})`;
      cls = g > 0 ? 'g' : g < 0 || st === '✗' ? 'r' : '';
      if (ph === 'aim' && p.id === S.thrower) { st += ' · celuje!'; cls = 'y'; }
      if (ph === 'reveal' && p.id === S.target) st += ' · tort!';
    }
  } else if (ph === 'q') {
    if (inFinal && !fin.includes(p.id)) st = '';
    else if (p.cream > 0 && !p.answered) { st = 'ściera krem…'; cls = 'y'; }
    else if (t === 'buzz') { st = S.holder === p.id ? 'BUZZ!' : S.out.includes(p.id) ? '✗ −250' : ''; cls = 'r'; }
    else if (S.out.includes(p.id)) { st = t === 'thief' && p.gain < 0 ? `✗ ${p.gain}`.replace('-', '−') : '✗ pudło'; cls = 'r'; }
    else { st = p.answered ? '✓ gotowe' : 'myśli…'; cls = p.answered ? 'y' : ''; }
  } else if (ph === 'bet') { st = p.bet ? '✓ postawione' : 'obstawia…'; cls = p.bet ? 'y' : ''; }
  else if (ph === 'steal') { if (p.id === S.thief) { st = 'wybiera ofiarę…'; cls = 'y'; } }
  else if (ph === 'finalists' && !fin.includes(p.id)) { st = p.picked ? '✓ typ oddany' : 'typuje…'; cls = p.picked ? 'y' : ''; }
  else if (ph === 'end') {
    const r = S.ranking.indexOf(p.id);
    st = p.id === S.winner ? 'ZWYCIĘZCA' : S.fans.includes(p.id) ? 'najlepszy kibic!' : r >= 0 ? `${r + 1}. miejsce` : ''; cls = p.id === S.winner || S.fans.includes(p.id) ? 'y' : '';
  }
  const big = inFinal && fin.includes(p.id) ? `${p.step}/${S.ladder}` : p.score;
  return `<div class="pn" style="--c:${p.color}">${esc(p.name)}</div><div class="ps">${big}</div><div class="pst ${cls}">${esc(st)}</div>`;
}

/* ---------- scena ---------- */
export function createStage(canvas, labelsEl, hooks = {}) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  } catch (e) { return null; }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  // Światła są przyciemnione, a ekspozycja podniesiona: zwykłe powierzchnie zostają poniżej progu poświaty, świecą tylko neony.
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05 / LIGHT;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#050f1f');
  scene.fog = new THREE.Fog('#050f1f', 22, 48);
  const camera = new THREE.PerspectiveCamera(38, 16 / 9, 0.1, 100);
  camera.position.set(0, 3, 14);

  // światła
  scene.add(new THREE.HemisphereLight('#c8dcff', '#1a1f3a', 1.25 * LIGHT));
  const key = new THREE.DirectionalLight('#ffffff', 2.2 * LIGHT);
  key.position.set(3, 9, 9); key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -10, right: 10, top: 9, bottom: -2, near: 1, far: 30 });
  scene.add(key);
  const front = new THREE.DirectionalLight('#ffe9d6', 0.7 * LIGHT); front.position.set(0, 3, 12); scene.add(front);
  // reflektor nad graczem, który właśnie gra (buzzer, złodziej, zwycięzca)
  const spot = new THREE.SpotLight('#fff3d6', 0, 14, 0.32, 0.5, 1.2);
  spot.position.set(0, 8, 3); scene.add(spot); scene.add(spot.target);
  const spotBeam = new THREE.Mesh(new THREE.ConeGeometry(1.1, 8, 32, 1, true),
    new THREE.MeshBasicMaterial({ color: '#fff3d6', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  spotBeam.geometry.translate(0, -4, 0); scene.add(spotBeam);
  let spotOn = 0; const spotAt = new THREE.Vector3();

  // studio (podłoga, scena, ściana, neony, światła boczne) i efekty cząsteczkowe
  const studio = buildStudio(scene, LIGHT);
  const fx = createFx(scene);
  // cienie kontaktowe pod postaciami
  const blobTex = (() => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 64;
    const c = cv.getContext('2d'), gr = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(0,0,0,0.7)'); gr.addColorStop(0.6, 'rgba(0,0,0,0.3)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = gr; c.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(cv);
  })();
  const blobGeo = new THREE.PlaneGeometry(1.2, 0.9).rotateX(-Math.PI / 2);

  // poświata neonów (bloom); na słabym sprzęcie wyłącza się sama, ?gfx=lo / ?gfx=hi wymusza tryb
  const gfx = new URLSearchParams(location.search).get('gfx');
  let composer = null, bloom = null;
  if (gfx !== 'lo') {
    try {
      const rt = new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType, samples: 4 });
      composer = new EffectComposer(renderer, rt);
      composer.addPass(new RenderPass(scene, camera));
      bloom = new UnrealBloomPass(new THREE.Vector2(16, 16), 0.5, 0.35, 0.9);
      composer.addPass(bloom);
      composer.addPass(new OutputPass());
    } catch (e) { composer = null; }
  }
  const perf = { from: 0, n: 0, sum: 0, done: gfx === 'hi' || !composer };

  // finał, podium i trybuny
  const towers = [];
  const towerGroup = new THREE.Group(); scene.add(towerGroup);
  const finish = buildFinish(); finish.visible = false; scene.add(finish);
  const bleachers = [buildBleacher(), buildBleacher()];
  bleachers.forEach(b => { b.visible = false; scene.add(b); });

  const V3 = () => new THREE.Vector3();
  // Tortownica: jeden tort w ręce/w locie, celownik i bryzgi kremu
  const cake = buildCake(); cake.visible = false; scene.add(cake);
  const cross = buildCrosshair(); scene.add(cross.g);
  const SPL = 110;
  const splGeo = new THREE.BufferGeometry();
  const splPos = new Float32Array(SPL * 3), splVel = new Float32Array(SPL * 3), splCol = new Float32Array(SPL * 3);
  for (let k = 0; k < SPL; k++) { const c = new THREE.Color(k % 5 === 0 ? '#ff9fc2' : k % 3 ? '#fffaf0' : '#f3dfc0'); splCol.set([c.r, c.g, c.b], k * 3); }
  splGeo.setAttribute('position', new THREE.BufferAttribute(splPos, 3));
  splGeo.setAttribute('color', new THREE.BufferAttribute(splCol, 3));
  const splash = new THREE.Points(splGeo, new THREE.PointsMaterial({ size: 0.16, color: new THREE.Color(0.5, 0.5, 0.5), vertexColors: true, transparent: true }));
  splash.visible = false; splash.frustumCulled = false; scene.add(splash);
  // błysk przy trafieniu: biały krąg rozchodzący się od twarzy
  const flash = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.5, 40), new THREE.MeshBasicMaterial({ color: new THREE.Color('#fffaf0').multiplyScalar(0.6), transparent: true, depthWrite: false, side: THREE.DoubleSide }));
  flash.visible = false; scene.add(flash);
  // Przebieg rzutu w sekundach od wybrania celu: celownik się zaciska, zamach, lot, trafienie.
  const CK = { LOCK: 0.6, REL: 1.15, STICK: 0.45 };
  const ck = { mode: null, t0: 0, thrower: null, target: null, fd: 0.7, p0: V3(), p1: V3(), hitDone: true, relDone: true,
    crossPos: V3(), crossOn: 0, wander: null, wanderAt: 0, fall: null, shakeUntil: 0 };
  const hitAt = () => ck.t0 + (CK.REL + ck.fd) * 1000;

  const actors = new Map();   // id gracza -> postać, pulpit, etykieta
  let srvOff = 0; const offSamples = [];   // zegar serwera (najlepszy z ostatnich pomiarów) względem tej przeglądarki (celownik w Tortownicy)
  let party = false, wasParty = false;
  let layout = 'studio', hudFrac = 0.5, S = null, prevS = null, ladderN = 10, camReady = false;
  const camGoal = { pos: new THREE.Vector3(0, 3, 14), q: new THREE.Quaternion() };

  function makeActor(p) {
    const now = performance.now();
    const a = { id: p.id, lookKey: null, changed: 0, joined: now, ph: Math.random() * TAU, cur: { ...BASE }, fx: null,
      pos: V3(), goal: V3(), rotY: 0, goalRot: 0, scale: 1, goalScale: 1, ctx: 'desk', tower: -1, lad: null, first: true, drop: 0, lookX: null };
    a.group = new THREE.Group(); scene.add(a.group);
    a.podium = buildPodium(p.color); a.podium.g.visible = false; a.podY = -1; a.deskOn = false; scene.add(a.podium.g);
    a.label = document.createElement('div'); a.label.className = 'plate'; labelsEl.appendChild(a.label);
    a.blob = new THREE.Mesh(blobGeo, new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, opacity: 0.55 }));
    a.blob.renderOrder = 1; scene.add(a.blob);
    a.gaze = { x: 0, y: 0, tx: 0, ty: 0, next: 0 }; a.fidgetAt = now + 3000 + Math.random() * 7000; a.rungSeen = 0;
    return a;
  }
  function setLook(a, look) {
    const key = JSON.stringify(look || {});
    if (a.lookKey === key) return;
    if (a.ch) { a.group.remove(a.ch.root); disposeCharacter(a.ch); a.changed = performance.now(); startFx(a, 'jump'); }
    a.ch = buildCharacter(look); a.lookKey = key; a.group.add(a.ch.root);
    a.cream = buildCreamMask(a.ch);
  }
  function startFx(a, type, delay = 0) { a.fx = { type, t0: performance.now() + delay }; }

  /* ---------- rozmieszczenie ---------- */
  // Punkty, które kamera musi zmieścić w wolnym miejscu pod interfejsem.
  let pts = [];
  const addBox = (x0, x1, y0, y1, z0, z1, m) => {
    for (const x of [x0, x1]) for (const y of [y0, y1]) for (const z of [z0, z1]) { const v = new THREE.Vector3(x, y, z); if (m) v.applyMatrix4(m); pts.push(v); }
  };
  const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpS = new THREE.Vector3();
  const goalMatrix = a => tmpM.compose(a.goal, tmpQ.setFromAxisAngle(new THREE.Vector3(0, 1, 0), a.goalRot), tmpS.setScalar(a.goalScale));

  function placeStudio(players) {
    const n = players.length, gap = n > 7 ? 1.36 : n > 4 ? 1.5 : 1.62;
    players.forEach((p, k) => {
      const a = actors.get(p.id), x = (k - (n - 1) / 2) * gap;
      a.goal.set(x, 0, -(x * x) / 30); a.goalRot = -x / 16; a.goalScale = 1; a.ctx = 'desk'; a.tower = -1; a.lad = null;
      a.lab = { obj: a.podium.g, y: POD_H * 0.5, z: 0.33, half: POD_W / 2, anchor: 'center' };
      addBox(-0.62, 0.62, 0, a.ch ? a.ch.tall : 2.3, -0.45, POD_Z + 0.36, goalMatrix(a));
    });
    addBox(-2.7, 2.7, 0, 2.3, 0, 0);   // przy 1–3 graczach postacie nie robią się olbrzymie
    return { pitch: 0.13, bottom: 14 };
  }
  function placeFans(fans, sideX) {
    const side = [[], []];
    fans.forEach((id, k) => side[k % 2].push(id));
    side.forEach((ids, s) => {
      const dir = s ? 1 : -1, b = bleachers[s];
      b.visible = ids.length > 0; b.position.set(dir * sideX, 0, 0);
      ids.forEach((id, i) => {
        const a = actors.get(id); if (!a) return;
        const tier = TIER[i < 2 ? 0 : 1], inTier = i < 2 ? Math.min(2, ids.length) : ids.length - 2;
        // pierwszy na stopniu siada bliżej środka sceny, drugi dalej
        const lx = inTier === 1 ? 0 : (i % 2 ? 0.58 : -0.58);
        a.goal.set(dir * (sideX + lx), tier.y, tier.z);
        a.goalRot = -dir * 0.35; a.goalScale = 0.78; a.ctx = 'free'; a.tower = -1; a.lad = null;
        // tylny stopień: tabliczka wyżej, żeby nie wchodziła na tabliczki z przodu
        a.lab = { obj: a.group, y: i < 2 ? 2.45 : 2.85, z: 0, half: 0.55, anchor: 'bottom', small: true };
        addBox(-0.6, 0.6, 0, 2.7, -0.4, 0.4, goalMatrix(a));
      });
    });
  }
  function placeFinal(players, fin) {
    const fans = players.filter(p => !fin.includes(p.id)).map(p => p.id);
    fin.forEach((id, k) => {
      const a = actors.get(id), tw = towers[k]; if (!a || !tw) return;
      a.goal.set(SLOTS[k], 0, 0); a.goalRot = 0; a.goalScale = 1; a.ctx = 'ladder'; a.tower = k;
      if (!a.lad) a.lad = { shown: 0, target: 0, from: 0, to: 0, start: 0, dur: 0, fresh: true, kind: 'up', per: 0.6 };
      a.lab = { obj: tw.g, y: 0, z: 0.95, half: 0.78, anchor: 'top' };
      const head = Math.max(a.lad.shown, a.lad.target) * STEP_H + (a.ch ? a.ch.tall : 2.3) + 0.15;
      addBox(SLOTS[k] - 1.0, SLOTS[k] + 1.0, 0, Math.max(tw.top + 0.95, head), -0.5, 0.95);
    });
    placeFans(fans, 5.05);
    return { pitch: 0.05, bottom: 150 };
  }
  function placeEnd(players, ranking) {
    ranking.slice(0, 3).forEach((id, k) => {
      const a = actors.get(id); if (!a) return;
      a.goal.set(FINISH_X[k], FINISH_H[k], 0); a.goalRot = 0; a.goalScale = 1; a.ctx = 'free'; a.tower = -1; a.lad = null;
      a.lab = { obj: a.group, y: -0.1, z: 0.62, half: 0.62, anchor: 'top' };
      addBox(-0.75, 0.75, -FINISH_H[k], a.ch ? a.ch.tall : 2.3, -0.6, 0.6, goalMatrix(a));
    });
    placeFans(ranking.slice(3), 3.95);
    return { pitch: 0.1, bottom: 120 };
  }
  // Ustawia kamerę (stały kąt) tak, by wszystkie punkty zmieściły się w wolnym miejscu pod interfejsem.
  function fit(pitch, bottomPx) {
    const H = canvas.clientHeight || window.innerHeight;
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-pitch, 0, 0, 'YXZ'));
    const r = new THREE.Vector3(1, 0, 0).applyQuaternion(q), u = new THREE.Vector3(0, 1, 0).applyQuaternion(q), f = new THREE.Vector3(0, 0, -1).applyQuaternion(q);
    const ty = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)), tx = ty * camera.aspect;
    const x0 = -0.94, x1 = 0.94, y0 = -1 + 2 * bottomPx / H;
    const y1 = Math.max(y0 + 0.35, 1 - 2 * hudFrac - 0.04);
    let L = Infinity, R = -Infinity, Lv = Infinity, Rv = -Infinity;
    for (const p of pts) {
      const P = p.dot(r), U = p.dot(u), Q = p.dot(f);
      L = Math.min(L, P - x0 * tx * Q); R = Math.max(R, P - x1 * tx * Q);
      Lv = Math.min(Lv, U - y0 * ty * Q); Rv = Math.max(Rv, U - y1 * ty * Q);
    }
    const cz = Math.min((L - R) / ((x1 - x0) * tx), (Lv - Rv) / ((y1 - y0) * ty));
    const cx = (L + x0 * tx * cz + R + x1 * tx * cz) / 2, cy = (Lv + y0 * ty * cz + Rv + y1 * ty * cz) / 2;
    camGoal.pos.copy(r).multiplyScalar(cx).addScaledVector(u, cy).addScaledVector(f, cz);
    camGoal.q.copy(q);
  }

  /* ---------- nastroje ---------- */
  function moodFor(p, S, now, a) {
    const ph = S.phase, t = S.round && S.round.type, fin = S.finalists || [];
    const inFinal = fin.length && (t === 'final' || ph === 'finalists');
    if (ph === 'lobby' || (ph === 'end' && now - a.changed < 2400)) return now - a.changed < 2400 ? 'happy' : now - a.joined < 3200 ? 'wave' : 'idle';
    if (ph === 'end') {
      if (p.id === S.winner) return 'dance';
      if (S.fans.includes(p.id)) return 'happy';
      return 'clap';
    }
    if (ph === 'intro') return inFinal && !fin.includes(p.id) ? 'clap' : 'wave';
    if (ph === 'finalists') return fin.includes(p.id) ? 'wave' : p.picked ? 'clap' : 'think';
    if (inFinal && !fin.includes(p.id)) return ph === 'reveal' ? 'clap' : 'idle';
    if (ph === 'bet') return p.bet ? 'answered' : 'think';
    if (ph === 'steal') return p.id === S.thief ? 'thief' : 'idle';
    if (ph === 'q') {
      if (t === 'buzz') return S.holder === p.id ? 'buzz' : S.out.includes(p.id) ? 'sad' : 'idle';
      if (S.out.includes(p.id)) return 'sad';
      return p.answered ? 'answered' : 'think';
    }
    if (ph === 'reveal') {
      if (p.id === S.winner) return 'dance';
      if (S.victim === p.id) return 'robbed';
      if (S.thief === p.id) return 'thief';
      if (p.gain > 0) return 'happy';
      if (p.gain < 0) return 'sad';
      if (S.question && p.ans !== null && p.ans !== S.question.c) return 'sad';
      return 'idle';
    }
    return 'idle';
  }
  function deskColor(p, S, now) {
    const ph = S.phase;
    if (ph === 'q' && S.holder === p.id) return Math.floor(now / 120) % 2 ? '#ff2a32' : '#ffffff';
    if (ph === 'reveal' || ph === 'aim') { if (p.gain > 0) return '#22c065'; if (p.gain < 0 || (S.question && p.ans !== null && p.ans !== S.question.c)) return '#ff2a32'; }
    if ((ph === 'q' && p.answered) || (ph === 'bet' && p.bet)) return '#ffd12a';
    if (ph === 'q' && S.out.includes(p.id)) return '#3a0a10';
    return p.color;
  }
  // Na kogo patrzą pozostali: na tego, kto wcisnął buzzer, złodzieja albo zwycięzcę.
  function focusId(S) {
    if (!S) return null;
    if (S.phase === 'aim' && S.thrower) return S.thrower;
    if (S.phase === 'reveal' && S.target && ck.mode === 'throw') return performance.now() < hitAt() ? S.thrower : S.target;
    if (S.phase === 'q' && S.holder) return S.holder;
    if (S.phase === 'steal' && S.thief) return S.thief;
    if (S.phase === 'reveal' && S.victim) return S.victim;
    if ((S.phase === 'reveal' || S.phase === 'end') && S.winner) return S.winner;
    return null;
  }

  /* ---------- aktualizacja stanu ---------- */
  function update(state, hud) {
    prevS = S; S = state; hudFrac = hud;
    if (S.serverNow) { offSamples.push(S.serverNow - Date.now()); if (offSamples.length > 30) offSamples.shift(); srvOff = Math.max(...offSamples); }
    const players = S.players, now = performance.now();
    ladderN = S.ladder || 10;
    const seen = new Set();
    for (const p of players) {
      seen.add(p.id);
      let a = actors.get(p.id);
      if (!a) { a = makeActor(p); actors.set(p.id, a); }
      setLook(a, p.look);
      a.podium.panelMat.emissive.set(p.color);
      events(a, a.p, p);
      a.p = p;
    }
    cakeState(now);
    for (const a of actors.values()) if (seen.has(a.id)) refreshLabel(a, now);
    for (const [id, a] of actors) if (!seen.has(id)) { scene.remove(a.group); scene.remove(a.podium.g); scene.remove(a.blob); a.label.remove(); actors.delete(id); }

    const t = S.round && S.round.type, fin = S.finalists || [];
    if (S.phase === 'end' && S.ranking.length) layout = 'end';
    else if (fin.length && (S.phase === 'finalists' || t === 'final')) layout = 'final';
    else layout = 'studio';

    finish.visible = layout === 'end';
    party = layout === 'end' || (layout === 'final' && !!S.winner);
    fx.confetti(party);
    fx.fireworks(party, layout === 'end' ? { x0: -7, x1: 7, y0: 4.5, y1: 7, z: -7 } : { x0: -7, x1: 7, y0: 5, y1: 8, z: -6 });
    studio.setTheme(S.phase === 'lobby' ? 'lobby' : layout === 'end' ? 'end' : t || 'fast');
    if (party && !wasParty) studio.flash('#ffd12a', 1400);
    wasParty = party;
    towerGroup.visible = layout === 'final';
    bleachers.forEach(b => { b.visible = false; });
    pts = [];
    if (layout === 'final') syncTowers(fin, players);
    const cam = layout === 'studio' ? placeStudio(players) : layout === 'final' ? placeFinal(players, fin) : placeEnd(players, S.ranking);
    fit(cam.pitch, cam.bottom);
    if (!camReady) { camera.position.copy(camGoal.pos); camera.quaternion.copy(camGoal.q); camReady = true; }

    for (const a of actors.values()) {
      a.deskOn = layout === 'studio';
      if (a.deskOn) {   // pulpit wyjeżdża z podłogi w miejscu gracza
        const off = new THREE.Vector3(0, 0, POD_Z).applyAxisAngle(new THREE.Vector3(0, 1, 0), a.goalRot);
        if (!a.podium.g.visible || a.podY < -0.5) { a.podium.g.position.set(a.goal.x + off.x, a.podY, a.goal.z + off.z); }
        a.podX = a.goal.x + off.x; a.podZ = a.goal.z + off.z; a.podium.g.rotation.y = a.goalRot;
      }
      if (a.p.id === S.winner && layout === 'final' && a.lad) a.lad.win = true;
      a.label.classList.toggle('small', !!(a.lab && a.lab.small));
      a.label.classList.toggle('hide', !!(a.lab && a.lab.small) && layout === 'final' && S.phase !== 'finalists' && S.phase !== 'reveal');
      a.label.classList.toggle('off', !a.p.connected);
      if (a.ctx === 'ladder') ladderTarget(a, a.p, now);
    }
  }
  // Zmiany stanu gracza -> jednorazowe gesty.
  const btnPos = (a, out) => { a.podium.btn.updateWorldMatrix(true, false); return a.podium.btn.getWorldPosition(out).add(new THREE.Vector3(0, 0.08, 0)); };
  const headPos = a => facePoint(a, V3(), 0).add(new THREE.Vector3(0, 0.55 * a.scale, 0));
  function events(a, prev, p) {
    if (!prev || !prevS || !S) return;
    const desk = layout === 'studio';
    if (desk && ((S.phase === 'q' && p.answered && !prev.answered) || (S.phase === 'bet' && p.bet && !prev.bet))) {
      startFx(a, 'press');
      fx.at(250, () => fx.ring(btnPos(a, V3()), '#ffd12a', { r0: 0.1, r1: 0.7, dur: 400, face: true, a: 0.8 }));
    }
    if (desk && S.phase === 'q' && S.holder === p.id && prevS.holder !== p.id) {
      startFx(a, 'slam');
      fx.at(280, () => { fx.shock(btnPos(a, V3()), p.color); studio.flash(p.color, 650); });
    }
    const shown = (S.phase === 'reveal' && prevS.phase !== 'reveal' && prevS.phase !== 'aim') || (S.phase === 'aim' && prevS.phase !== 'aim');
    if (desk && shown) {
      const wrong = p.gain < 0 || (S.question && p.ans !== null && p.ans !== S.question.c && S.round.type !== 'thief');
      if (p.gain > 0 && S.victim !== p.id) { startFx(a, 'jump', 250); fx.at(420, () => fx.sparkle(headPos(a), S.thief === p.id ? '#ffd12a' : '#4dff8a')); }
      else if (wrong && S.victim !== p.id) { startFx(a, 'shake', 250); fx.at(300, () => fx.puff(headPos(a))); }
    }
    // Złodziej: monety lecą od okradanego do złodzieja
    if (desk && S.phase === 'reveal' && S.victim === p.id && S.thief && (prevS.phase !== 'reveal' || prevS.victim !== S.victim)) {
      const th = actors.get(S.thief);
      if (th && th.ch && a.ch) fx.at(300, () => { fx.coins(headPos(a), headPos(th)); studio.flash('#a35cff', 800); });
    }
    if (S.phase === 'reveal' && S.round && S.round.type === 'buzz' && prevS.phase === 'q' && prevS.holder === p.id && p.gain > 0) studio.flash('#22c065', 900);
  }
  function refreshLabel(a, now) {
    let p = a.p;
    if (S.phase === 'reveal' && S.target === p.id && ck.mode === 'throw' && now < hitAt()) p = { ...p, score: p.score + S.cake, gain: p.gain + S.cake };
    const html = labelHtml(p, S);
    if (html !== a.html) { a.label.innerHTML = html; a.html = html; }
  }
  // Tortownica: celowanie trwa, dopóki rzucający wybiera cel; potem jeden rzut z pełną animacją.
  function cakeState(now) {
    if (S.phase === 'aim' && S.thrower) {
      if (ck.mode !== 'aim' || ck.thrower !== S.thrower) {
        ck.mode = 'aim'; ck.thrower = S.thrower; ck.target = null; ck.wander = null; ck.wanderAt = 0; ck.hitDone = ck.relDone = true;
        const th = actors.get(S.thrower); if (th) facePoint(th, ck.crossPos, 0.3);
      }
    } else if (S.phase === 'reveal' && S.target && S.thrower) {
      if (ck.mode !== 'throw' || ck.target !== S.target) {
        const live = prevS && prevS.phase === 'aim';
        ck.mode = 'throw'; ck.thrower = S.thrower; ck.target = S.target;
        ck.t0 = live ? now : now - 20000; ck.hitDone = ck.relDone = !live; ck.fall = null;
        const th = actors.get(S.thrower), tg = actors.get(S.target);
        ck.fd = th && tg ? clamp(0.5 + th.pos.distanceTo(tg.pos) * 0.05, 0.55, 1.0) : 0.7;
      }
    } else if (ck.mode) { ck.mode = null; ck.fall = null; }
  }
  // Środek twarzy postaci w świecie (front: jak daleko przed twarz).
  function facePoint(a, out, front = 0.55) {
    if (!a.ch) return out.copy(a.group.position).add(new THREE.Vector3(0, 1.9, 0));
    a.ch.head.updateWorldMatrix(true, false);
    return a.ch.head.localToWorld(out.set(0, 0.52, front));
  }
  const handPoint = (a, out) => { a.ch.elbows[1].updateWorldMatrix(true, false); return a.ch.elbows[1].localToWorld(out.set(0, -0.55, 0.05)); };
  const UP = new THREE.Vector3(0, 1, 0), tv1 = V3(), tv2 = V3(), tq = new THREE.Quaternion();
  // Poza rzucającego i trafionego w trakcie rzutu – nakładana wprost, bez wygładzania (ruch ma być ostry).
  function throwOverlay(a, o, now) {
    if (ck.mode !== 'throw' || !S) return;
    const T = (now - ck.t0) / 1000, rel = CK.REL, h = T - rel - ck.fd;
    if (a.id === ck.thrower && T < rel + 0.45) {
      const wind = clamp((T - (rel - 0.5)) / 0.42, 0, 1), fwd = clamp((T - (rel - 0.08)) / 0.18, 0, 1), back = clamp((T - rel - 0.15) / 0.3, 0, 1);
      const P = { ...o };
      Object.assign(P, { rx: -2.6, rz: 0.35, re: -1.3, lx: -1.5, le: -0.05, lz: 0.05, lean: 0.05, smile: 1 });
      P.rx = lerp(lerp(-2.6, -3.15, smooth(wind)), -1.35, smooth(fwd)); P.re = lerp(lerp(-1.3, -2.05, smooth(wind)), -0.05, smooth(fwd));
      P.lean = lerp(lerp(0.05, -0.14, smooth(wind)), 0.2, smooth(fwd)); P.lx = lerp(lerp(-1.5, -1.0, wind), -0.4, fwd);
      P.y = 0.06 * Math.sin(Math.PI * fwd); P.talk = fwd > 0 ? 1 : 0;
      const w = 1 - smooth(back);
      for (const k in P) o[k] = lerp(o[k], P[k], w);
    }
    if (a.id === ck.target && h >= 0 && h < 0.8) {
      const k = Math.exp(-h * 5), w = Math.min(1, (0.8 - h) / 0.3);
      const P = { ...o, hx: -0.7 * k, lean: -0.24 * k, sq: 1 - 0.12 * k, x: 0.05 * Math.sin(h * 50) * k, lx: -1.1, rx: -1.1, lz: -1.3, rz: 1.3, le: -0.2, re: -0.2, smile: -1, talk: 0.7, hz: 0.25 * Math.sin(h * 30) * k };
      for (const key in P) o[key] = lerp(o[key], P[key], w);
    }
  }
  function cakeMood(a, mood, now) {
    if (!S || layout !== 'studio') return mood;
    const p = a.p;
    if (S.phase === 'aim') return a.id === S.thrower ? 'aim' : 'cower';
    if (ck.mode === 'throw' && S.phase === 'reveal') {
      const T = (now - ck.t0) / 1000, h = T - CK.REL - ck.fd;
      if (a.id === ck.thrower && T < CK.REL) return 'aim';
      if (a.id === ck.target) return h < 0 ? 'cower' : 'wipe';   // także gdy ktoś trafił sam siebie
      if (a.id === ck.thrower) return h < 3 ? 'laugh' : mood;
      return h > 0 && h < 3.2 ? 'laugh' : mood;
    }
    if (p.cream > 0 && (S.phase === 'q' || S.phase === 'bet')) return 'wipe';
    return mood;
  }
  // Celownik, tort w ręce, lot, trafienie, spadająca foremka i bryzgi.
  function cakeFrame(now, dt, t) {
    const th = ck.thrower && actors.get(ck.thrower), tg = ck.target && actors.get(ck.target);
    const kf = r => 1 - Math.exp(-dt * r);
    let crossWant = 0, cakeIn = null;
    if (ck.mode === 'aim' && th && th.ch) {
      // celownik przeskakuje po kolei po wszystkich graczach (także po rzucającym) w rytmie z serwera;
      // rzucający wciska czerwony przycisk, gdy celownik jest na tym, w kogo chce trafić
      const A = S.aim, st = Date.now() + srvOff;
      let ph = 1;
      if (A && A.order.length) {
        const n = Math.max(0, Math.floor((st - A.t0) / A.step));
        const id = A.order[(A.start + n) % A.order.length];
        if (id !== ck.wander) { ck.wander = id; hooks.onAimStep && hooks.onAimStep(); }
        ph = clamp((st - A.t0 - n * A.step) / 110, 0, 1);   // chwila po przeskoku
      }
      const wa = ck.wander && actors.get(ck.wander);
      if (wa) facePoint(wa, tv1, 0.3); else tv1.copy(ck.crossPos);
      tv1.x += 0.02 * Math.sin(t * 7.3); tv1.y += 0.02 * Math.sin(t * 8.1);
      ck.crossPos.lerp(tv1, kf(30));
      crossWant = 1;
      cross.mat.color.set(ck.wander === ck.thrower ? '#ffd12a' : '#ffffff').multiplyScalar(0.55);   // na sobie: żółty, ostrzegawczy
      cross.g.scale.setScalar(1.05 + 0.35 * (1 - smooth(ph)));
      cross.spin.rotation.z = t * 0.9;
      cakeIn = 'hand';
    } else if (ck.mode === 'throw' && th && tg && th.ch && tg.ch) {
      const T = (now - ck.t0) / 1000, h = T - CK.REL - ck.fd;
      // zaciśnięcie celownika na celu: szybki dojazd, zmniejszenie, czerwień i mruganie
      facePoint(tg, tv1, 0.3);
      const lk = clamp(T / CK.LOCK, 0, 1);
      ck.crossPos.lerp(tv1, kf(lk < 1 ? 14 : 30));
      const sc = h < 0 ? lerp(1.5, 0.78, smooth(lk)) + 0.12 * Math.sin(Math.PI * clamp((T - CK.LOCK) / 0.25, 0, 1)) : 0.78 + h * 3;
      cross.g.scale.setScalar(sc);
      cross.spin.rotation.z = lk < 1 ? T * 9 : CK.LOCK * 9 + Math.PI / 4;
      cross.mat.color.set(T > CK.LOCK * 0.6 ? ((T * 8 | 0) % 2 || T > CK.LOCK ? '#ff2a32' : '#ffffff') : '#ffffff').multiplyScalar(0.55);
      crossWant = h < 0 ? 1 : Math.max(0, 1 - h * 4);
      if (T < CK.REL) cakeIn = 'hand';
      else if (h < 0) cakeIn = 'fly';
      else cakeIn = 'hit';
      if (!ck.relDone && T >= CK.REL) { ck.relDone = true; handPoint(th, ck.p0); facePoint(tg, ck.p1, 0.62); hooks.onThrow && hooks.onThrow(); }
      if (!ck.hitDone && h >= 0) { ck.hitDone = true; splatAt(tg, now); }
      if (h > CK.STICK && ck.fall && !ck.fall.on) ck.fall.on = true;
    }
    // celownik: zawsze przodem do kamery
    cross.g.visible = crossWant > 0.01;
    if (cross.g.visible) {
      cross.g.position.copy(ck.crossPos); cross.g.quaternion.copy(camera.quaternion);
      cross.mat.opacity = 0.95 * crossWant; cross.dark.opacity = 0.45 * crossWant;
    }
    // tort
    cake.visible = !!cakeIn;
    if (cakeIn === 'hand' && th && th.ch) {
      handPoint(th, cake.position);
      tv2.copy(ck.crossPos).sub(cake.position).normalize();
      cake.quaternion.setFromUnitVectors(UP, tv2.lerp(UP, 0.35).normalize());
      cake.scale.setScalar(CS * th.scale);
    } else if (cakeIn === 'fly') {
      const T = (now - ck.t0) / 1000, s = clamp((T - CK.REL) / ck.fd, 0, 1);
      const d = ck.p0.distanceTo(ck.p1), hgt = 0.5 + d * 0.07;
      cake.position.lerpVectors(ck.p0, ck.p1, s); cake.position.y += hgt * 4 * s * (1 - s);
      // wierzch tortu leci przodem, foremka lekko się kołysze
      tv2.subVectors(ck.p1, ck.p0); tv2.y += hgt * 4 * (1 - 2 * s); tv2.normalize();
      cake.quaternion.setFromUnitVectors(UP, tv2);
      cake.rotateY(s * Math.PI * 2.2); cake.rotateX(0.15 * Math.sin(s * 9));
      cake.scale.setScalar(CS * (1 + 0.12 * Math.sin(Math.PI * s)));
    } else if (cakeIn === 'hit' && tg && tg.ch) {
      const F = ck.fall;
      if (F && F.on) {
        // foremka odkleja się od twarzy i spada na pulpit
        F.vy -= 9.8 * dt; F.p.addScaledVector(F.v, dt); F.p.y += F.vy * dt;
        if (F.p.y < F.floor) { F.p.y = F.floor; F.vy = Math.abs(F.vy) > 1.2 ? -F.vy * 0.3 : 0; F.v.multiplyScalar(0.5); }
        F.rot = Math.min(Math.PI, F.rot + dt * 7);
        cake.position.copy(F.p);
        cake.quaternion.setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2 + F.rot * 0.5);
        cake.visible = now - F.t0 < 2600;
      } else {
        facePoint(tg, cake.position, 0.66);
        tg.ch.head.getWorldQuaternion(tq);
        cake.quaternion.copy(tq).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2));
        if (!F) ck.fall = { on: false, p: cake.position.clone(), v: new THREE.Vector3(0, 0, 0.5), vy: 0.6, rot: 0, t0: now, floor: tg.deskOn ? POD_H + 0.12 : 0.05 };
        else F.p.copy(cake.position), F.t0 = now;
      }
    }
    // bryzgi
    if (splash.visible) {
      const age = (now - splash.userData.t0) / 1000;
      if (age > 1.3) splash.visible = false;
      else {
        for (let k = 0; k < SPL; k++) {
          splVel[k * 3 + 1] -= 9.8 * dt;
          splPos[k * 3] += splVel[k * 3] * dt; splPos[k * 3 + 1] += splVel[k * 3 + 1] * dt; splPos[k * 3 + 2] += splVel[k * 3 + 2] * dt;
        }
        splGeo.attributes.position.needsUpdate = true;
        splash.material.opacity = 1 - Math.max(0, age - 0.8) / 0.5;
      }
    }
    if (flash.visible) {
      const u = (now - flash.userData.t0) / 380;
      if (u >= 1) flash.visible = false;
      else { flash.quaternion.copy(camera.quaternion); flash.scale.setScalar(0.6 + 2.6 * smooth(u)); flash.material.opacity = 0.9 * (1 - u); }
    }
    // potrząśnięcie kamerą przy trafieniu
    if (now < ck.shakeUntil) {
      const k = (ck.shakeUntil - now) / 320;
      camera.position.x += (Math.random() - 0.5) * 0.09 * k; camera.position.y += (Math.random() - 0.5) * 0.07 * k;
    }
  }
  function splatAt(tg, now) {
    facePoint(tg, tv1, 0.6);
    for (let k = 0; k < SPL; k++) {
      const a = Math.random() * TAU, sp = 1.2 + Math.random() * 3.2, up = Math.random();
      splPos.set([tv1.x, tv1.y, tv1.z], k * 3);
      splVel.set([Math.cos(a) * sp, 1.2 + up * 2.8 + Math.sin(a) * sp * 0.5, 0.6 + Math.random() * 1.6], k * 3);
    }
    splGeo.attributes.position.needsUpdate = true;
    splash.visible = true; splash.userData.t0 = now;
    flash.position.copy(tv1); flash.visible = true; flash.userData.t0 = now;
    if (tg.cream) tg.cream.pop = 1;
    ck.shakeUntil = now + 320;
    tg.html = null; refreshLabel(tg, now);
    hooks.onSplat && hooks.onSplat();
  }
  // Krem na twarzy: pojawia się z „plaśnięciem”, a przy ścieraniu znika plama po plamie.
  function creamFrame(a, now, dt) {
    const c = a.cream; if (!c || !a.p) return;
    let want = a.p.cream || 0;
    if (ck.mode === 'throw' && ck.target === a.id && now < hitAt()) want = 0;
    if (S && S.phase === 'lobby') want = 0;
    c.cur += (want - c.cur) * (1 - Math.exp(-dt * 6));
    c.pop = Math.max(0, c.pop - dt * 2.5);
    const n = c.blobs.length;
    c.blobs.forEach((b, k) => {
      const on = clamp(c.cur * n - k, 0, 1);
      b.scale.setScalar(on * (1 + 0.35 * c.pop * Math.sin(c.pop * 9)));
      b.visible = on > 0.01;
    });
  }

  let towerIds = '';
  function syncTowers(fin, players) {
    const key = fin.join(',') + '|' + ladderN;
    if (key === towerIds) return;
    towerIds = key;
    while (towerGroup.children.length) towerGroup.remove(towerGroup.children[0]);
    towers.length = 0;
    fin.forEach((id, k) => {
      const p = players.find(x => x.id === id);
      const tw = buildLadder(p ? p.color : '#ffd12a', ladderN); tw.g.position.x = SLOTS[k]; towerGroup.add(tw.g); towers[k] = tw;
    });
  }
  // Nowy szczebel z serwera -> zaplanuj wspinaczkę (albo ześlizgnięcie) od miejsca, w którym postać jest teraz.
  function ladderTarget(a, p, now) {
    const L = a.lad;
    if (p.step === L.target) return;
    const delay = S.phase === 'reveal' ? 900 : L.fresh ? 400 : 150;
    L.from = L.shown; L.to = p.step; L.target = p.step; L.start = now + delay; L.fresh = false;
    L.kind = L.to >= L.from ? 'up' : 'down';
    L.per = L.kind === 'up' ? (p.id === S.fastest && S.phase === 'reveal' ? 0.42 : 0.62) : 0.75;
    L.dur = Math.max(0.3, Math.abs(L.to - L.from) * L.per) * 1000;
  }
  // Pozycja na drabinie w danej chwili; zwraca też fazę ruchu do pozy.
  function ladderFrame(a, now) {
    const L = a.lad, n = L.to - L.from;
    const near = Math.hypot(a.pos.x - a.goal.x, a.pos.z - a.goal.z) < 0.12;
    if (!near && now >= L.start) L.start = now + 200;          // najpierw dojdź do drabiny
    if (now < L.start || !L.dur) return { y: L.shown * STEP_H, move: null };
    const u = clamp((now - L.start) / L.dur, 0, 1);
    if (u >= 1) { L.shown = L.to; L.dur = 0; return { y: L.shown * STEP_H, move: null, done: true }; }
    if (L.kind === 'up') {
      const seg = u * n, i = Math.min(n - 1, Math.floor(seg)), f = seg - i;
      L.shown = L.from + i + smooth(f);
      return { y: L.shown * STEP_H + 0.04 * Math.sin(Math.PI * f), move: 'up', seg };
    }
    const v = clamp((u - 0.12) / 0.6, 0, 1), bounce = u > 0.72 ? 0.12 * Math.sin(Math.PI * (u - 0.72) / 0.28) : 0;
    L.shown = L.from + n * (v * v) ;
    return { y: L.shown * STEP_H + bounce * STEP_H + (u < 0.12 ? 0.03 * Math.sin(Math.PI * u / 0.12) : 0), move: 'down', u };
  }

  /* ---------- pętla ---------- */
  const v = new THREE.Vector3(), lc = new THREE.Vector3();
  let last = performance.now();
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    if (canvas.width !== Math.round(w * renderer.getPixelRatio()) || canvas.height !== Math.round(h * renderer.getPixelRatio())) {
      renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
      if (composer) { composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(w, h); }
      const px = h * renderer.getPixelRatio() / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
      studio.setPixelScale(px); fx.setPixelScale(px);
      if (S) update(S, hudFrac);
    }
  }
  function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    const t = now / 1000, k = 1 - Math.exp(-dt * 10), kc = 1 - Math.exp(-dt * 2.4);
    resize();
    camera.position.lerp(camGoal.pos, kc);
    camera.quaternion.slerp(camGoal.q, kc);
    const sway = Math.sin(t * 0.17) * 0.004;
    camera.rotateY(sway);

    studio.update(t, dt, now, party);
    fx.update(dt, t, camera);
    const fid = focusId(S), fa = fid && actors.get(fid);
    const W = canvas.clientWidth, H = canvas.clientHeight;
    for (const a of actors.values()) {
      if (!a.ch || !a.p) continue;
      // pulpit: wysuwa się z podłogi albo chowa
      const pg = a.deskOn ? 0 : -POD_H - 0.1;
      a.podY += (pg - a.podY) * k * 0.7;
      a.podium.g.visible = a.podY > -POD_H - 0.05;
      if (a.deskOn && a.podX !== undefined) { a.podium.g.position.x += (a.podX - a.podium.g.position.x) * k; a.podium.g.position.z += (a.podZ - a.podium.g.position.z) * k; }
      a.podium.g.position.y = a.podY;

      // ruch po scenie: chód ze stałą prędkością, podskakując
      if (a.first) { a.pos.copy(a.goal); a.rotY = a.goalRot; a.first = false; a.drop = now; }
      const dx = a.goal.x - a.pos.x, dz = a.goal.z - a.pos.z, d = Math.hypot(dx, dz);
      const walk = smooth((d - 0.12) / 0.5);
      // tabliczka gaśnie, gdy postać przechodzi na nowe miejsce, i wraca, gdy dojdzie
      a.labFade = (a.labFade ?? 1) + ((d > 0.2 || a.drop ? 0 : 1) - (a.labFade ?? 1)) * (1 - Math.exp(-dt * (d > 0.2 ? 14 : 5)));
      if (d > 0.001) { const st = Math.min(d, dt * clamp(d * 3, 1.6, 4.2)); a.pos.x += dx / d * st; a.pos.z += dz / d * st; }
      let baseY;
      let lf = null;
      if (a.ctx === 'ladder' && a.lad) { lf = ladderFrame(a, now); baseY = lf.y; }
      else baseY = a.goal.y;
      a.pos.y += (baseY - a.pos.y) * (a.ctx === 'ladder' ? 1 : k);
      // wejście na scenę: spada z góry i ląduje z przysiadem
      let dropY = 0;
      if (a.drop) {
        const s = (now - a.drop) / 1000; dropY = Math.max(0, 3.2 - 7 * s * s);
        if (dropY === 0) { a.drop = 0; startFx(a, 'land'); fx.dust(a.group.position.clone().setY(a.pos.y)); }
      }
      const hop = walk * 0.12 * Math.abs(Math.sin(t * 11 + a.ph));
      a.group.position.set(a.pos.x, a.pos.y + dropY + hop, a.pos.z);
      // idąc, postać obraca się w stronę celu, ale tylko do trzech czwartych – twarz zostaje widoczna
      const face = walk > 0.01 ? a.goalRot + clamp(angDiff(Math.atan2(dx, dz), a.goalRot), -1.15, 1.15) * walk : a.goalRot;
      a.rotY += angDiff(face, a.rotY) * k * 0.8; a.scale += (a.goalScale - a.scale) * k;
      a.group.rotation.y = a.rotY; a.group.scale.setScalar(a.scale);

      // poza: nastrój + spojrzenie + chód/wspinaczka + gest
      const ch = a.ch;
      let mood = S ? moodFor(a.p, S, now, a) : 'idle';
      if (mood === 'happy' || mood === 'dance') mood = CHEER[ch.cheer] || mood;
      const onTop = a.ctx === 'ladder' && a.lad && a.lad.shown >= ladderN - 0.001;
      const ctx = onTop ? 'free' : a.ctx;
      if (onTop && a.p.id === S.winner) mood = CHEER[ch.cheer] === 'wave' ? 'happy' : (CHEER[ch.cheer] || 'happy');
      mood = cakeMood(a, mood, now);
      // od czasu do czasu drobny gest, gdy postać tylko czeka
      if (now > a.fidgetAt) {
        a.fidgetAt = now + 5000 + Math.random() * 9000;
        if (!a.fx && walk < 0.01 && !lf?.move && (mood === 'idle' || mood === 'think' || mood === 'answered' || mood === 'clap')) {
          const opts = a.ctx === 'ladder' ? ['nod', 'look'] : mood === 'think' ? ['scratch', 'nod', 'look'] : ['nod', 'look', 'stretch', 'bounce', 'scratch'];
          startFx(a, opts[(Math.random() * opts.length) | 0]);
        }
      }
      const g = pose(mood, t, a.ph, ctx), c = a.cur;
      if (mood === 'aim') g.rotY = clamp((ck.crossPos.x - a.pos.x) * 0.12, -0.55, 0.55);   // obraca się za celownikiem
      if (fa && fa !== a && !lf?.move) {       // pozostali odwracają głowę w stronę gracza w akcji
        const look = clamp((fa.pos.x - a.pos.x) * 0.3, -0.75, 0.75);
        g.hy = look * 0.8 + g.hy * 0.3; g.rotY += look * 0.25;
      }
      if (walk > 0.01) {
        const sw = Math.sin(t * 11 + a.ph);
        g.lg = lerp(g.lg, 0.55 * sw, walk); g.rg = lerp(g.rg, -0.55 * sw, walk);
        g.lx = lerp(g.lx, -0.15 - 0.45 * sw, walk); g.rx = lerp(g.rx, -0.15 + 0.45 * sw, walk);
        g.le = lerp(g.le, -0.35, walk); g.re = lerp(g.re, -0.35, walk); g.lz = lerp(g.lz, -0.1, walk); g.rz = lerp(g.rz, 0.1, walk);
        g.rotY *= 1 - walk; g.smile = Math.max(g.smile, 0.7);
      }
      if (lf && lf.move === 'up') climbPose(g, lf.seg, a.lad.per < 0.5);
      else if (lf && lf.move === 'down') slipPose(g, lf.u, t);
      const climbing = !!(lf && lf.move);
      const kk = climbing ? 1 - Math.exp(-dt * 22) : k;
      for (const key in g) c[key] += (g[key] - c[key]) * kk;
      if (mood === 'spin' && !climbing) c.rotY = g.rotY;       // obrót bez cofania przy przejściu 360° -> 0°
      else if (Math.abs(c.rotY) > Math.PI) c.rotY %= TAU;
      // gest jednorazowy nadpisuje część pozy
      let o = c, btnSq = 1;
      if (a.fx) {
        const F = FX[a.fx.type], u = (now - a.fx.t0) / 1000 / F.d;
        if (u >= 1) a.fx = null;
        else if (u >= 0) {
          o = { ...c }; F.f(o, u);
          const w = Math.min(1, (1 - u) / 0.22);
          for (const key in o) o[key] = lerp(c[key], o[key], w);
          if (F.hit && u > F.hit && u < F.hit + 0.3) btnSq = 0.45 + 0.55 * smooth((u - F.hit) / 0.3);
        }
      }
      if (ck.mode === 'throw' && (a.id === ck.thrower || a.id === ck.target)) { if (o === c) o = { ...c }; throwOverlay(a, o, now); }
      ch.body.position.set(o.x, o.y, 0); ch.body.rotation.set(o.lean, o.rotY, 0);
      const sq = o.sq, bulge = 1 + (1 - sq) * 0.6;
      const breath = 1 + 0.014 * Math.sin(t * 2.3 + a.ph * 5);
      ch.body.scale.set(bulge * (2 - breath) * 0.5 + bulge * 0.5, sq * breath, bulge);
      ch.head.rotation.set(o.hx, o.hy, o.hz);
      ch.arms[0].rotation.set(o.lx, 0, o.lz); ch.arms[1].rotation.set(o.rx, 0, o.rz);
      ch.elbows[0].rotation.set(o.le, 0, 0); ch.elbows[1].rotation.set(o.re, 0, 0);
      ch.legs[0].rotation.set(o.lg, 0, o.lgz); ch.legs[1].rotation.set(o.rg, 0, o.rgz);
      const sm = Math.abs(o.smile), talk = o.talk * Math.abs(Math.sin(t * 15 + a.ph)), open = Math.max(Math.max(0, sm - 0.85) / 0.15, talk);
      ch.mouth.rotation.set(ch.mouthRotX, 0, o.smile >= 0 ? 0 : Math.PI);
      ch.mouth.scale.set(1 + 0.3 * open, 0.25 + 0.4 * sm + 0.6 * open, 1);
      creamFrame(a, now, dt);
      const blink = ((t + a.ph * 3) % 4.2) < 0.12;
      ch.eyes.forEach(e => { e.scale.y = blink ? 0.08 : 1; });
      // spojrzenie: na gracza w akcji, w górę przy myśleniu, w dół przy smutku, a poza tym krótkie zerknięcia
      const G2 = a.gaze;
      if (fa && fa !== a) { G2.tx = clamp((fa.pos.x - a.pos.x) * 0.5, -1, 1); G2.ty = 0.1; }
      else if (mood === 'think') { G2.tx = 0.55; G2.ty = 0.75; }
      else if (mood === 'sad' || mood === 'robbed') { G2.tx = 0; G2.ty = -0.7; }
      else if (now > G2.next) {
        G2.next = now + 900 + Math.random() * 2400;
        if (Math.random() < 0.45) { G2.tx = 0; G2.ty = 0; } else { G2.tx = (Math.random() - 0.5) * 1.4; G2.ty = (Math.random() - 0.5) * 0.8; }
      }
      const gk = 1 - Math.exp(-dt * 24);
      G2.x += (G2.tx - G2.x) * gk; G2.y += (G2.ty - G2.y) * gk;
      ch.pupils.forEach(P => { P.o.position.x = P.x + G2.x * 0.04; P.o.position.y = P.y + G2.y * 0.03; });
      // cień kontaktowy: mniejszy i jaśniejszy, gdy postać jest w powietrzu
      const ground = a.ctx === 'ladder' ? null : a.goal.y;
      a.blob.visible = ground !== null;
      if (ground !== null) {
        const air = clamp(a.group.position.y - ground, 0, 3);
        a.blob.position.set(a.group.position.x, ground + 0.03, a.group.position.z + 0.02);
        a.blob.scale.setScalar(a.scale * (1 - air * 0.18));
        a.blob.material.opacity = 0.55 * clamp(1 - air * 0.35, 0.15, 1);
      }
      if (a.podium.g.visible && S) {
        const dc = deskColor(a.p, S, now), hold = S.holder === a.id;
        a.podium.stripMat.color.set(dc).multiplyScalar(1.1);
        a.podium.ringMat.color.set(hold ? '#ff2a32' : dc).multiplyScalar(hold ? 2 + 0.8 * Math.sin(t * 20) : 1.0);
        a.podium.glowMat.color.set(dc);
        a.podium.glowMat.opacity = (hold ? 0.5 + 0.08 * Math.sin(t * 20) : 0.2);
        a.podium.btnMat.emissiveIntensity = hold ? 2.5 : 0.25;
        a.podium.btn.scale.y = btnSq;
      }
      // szczeble, które postać już minęła, świecą jej kolorem
      if (a.ctx === 'ladder' && a.lad && towers[a.tower]) {
        towers[a.tower].steps.forEach((m, j) => { const on = a.lad.shown >= j + 1 - 0.05; m.emissiveIntensity += ((on ? 1.1 : 0.06) - m.emissiveIntensity) * k; });
        const rung = Math.floor(a.lad.shown + 0.05);
        if (rung > a.rungSeen && rung > 0) {
          const tw = towers[a.tower].g;
          if (rung >= ladderN) { fx.sparkle(V3().set(tw.position.x, rung * STEP_H + 2.2, 0.3), '#ffd12a'); studio.flash(a.p.color, 900); }
          else fx.glint(V3().set(tw.position.x, rung * STEP_H, RUNG_Z + 0.05), a.p.color);
        }
        a.rungSeen = rung;
      }
      // etykieta na pulpicie, pod drabiną albo nad głową
      const L = a.lab;
      if (L) {
        // środek tabliczki w świecie; szerokość zawsze wzdłuż osi X sceny, żeby obrót postaci jej nie zwężał
        if (L.obj === a.group) lc.set(0, L.y, L.z).multiplyScalar(a.scale).add(a.group.position);
        else { L.obj.updateMatrixWorld(); lc.set(0, L.y, L.z).applyMatrix4(L.obj.matrixWorld); }
        const hw = L.half * (L.obj === a.group ? a.scale : 1);
        v.copy(lc).x -= hw; v.project(camera);
        const x0 = (v.x * 0.5 + 0.5) * W;
        v.copy(lc).x += hw; v.project(camera);
        const x1 = (v.x * 0.5 + 0.5) * W, sy = (-v.y * 0.5 + 0.5) * H;
        a.label.style.transform = `translate(${((x0 + x1) / 2).toFixed(1)}px, ${sy.toFixed(1)}px) translate(-50%, ${L.anchor === 'center' ? '-50%' : L.anchor === 'top' ? '0' : '-100%'})`;
        a.label.style.width = Math.max(64, x1 - x0).toFixed(0) + 'px';
        const op = (L.obj === a.podium.g ? clamp((a.podY + 0.3) / 0.3, 0, 1) : 1) * a.labFade;
        a.label.style.setProperty('--fade', op > 0.995 ? 1 : op.toFixed(3));
      }
    }
    cakeFrame(now, dt, t);
    // reflektor nad graczem w akcji
    const want = fa ? 1 : 0;
    spotOn += (want - spotOn) * k * 0.6;
    if (fa) spotAt.lerp(fa.group.position, spotOn < 0.05 ? 1 : k);
    spot.intensity = 20 * LIGHT * spotOn; spotBeam.material.opacity = 0.03 * spotOn; spotBeam.visible = spotOn > 0.01;
    spot.position.set(spotAt.x, spotAt.y + 7.5, spotAt.z + 1.2); spot.target.position.copy(spotAt);
    spotBeam.position.copy(spot.position);
    spotBeam.lookAt(spotAt); spotBeam.rotateX(-Math.PI / 2);
    if (composer && !perf.done) {
      // pierwsze sekundy pokazują, czy sprzęt daje radę z poświatą; jeśli nie – rysujemy bez niej
      if (!perf.from) perf.from = now + 2500;
      else if (now > perf.from) { perf.sum += dt; perf.n++; if (perf.n >= 90) { perf.done = true; if (perf.sum / perf.n > 1 / 30) composer = null; } }
    }
    if (composer) composer.render(); else renderer.render(scene, camera);
  }
  requestAnimationFrame(loop);
  return { update };
}
