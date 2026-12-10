// Scena 3D studia: pulpity, 10 postaci, wieże finału i podium. Rysowana pod interfejsem TV.
import * as THREE from 'three';

const CHARS = window.CHARS;
const STEP_H = 0.28;          // wysokość jednego szczebla w finale
const TAU = Math.PI * 2;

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
  sphere: new THREE.SphereGeometry(1, 28, 20),
  lowSphere: new THREE.SphereGeometry(1, 14, 10),
  cap: r => new THREE.SphereGeometry(r, 28, 14, 0, TAU, 0, Math.PI * 0.5),
  capsule: (r, l) => new THREE.CapsuleGeometry(r, l, 6, 14),
  cyl: (rt, rb, h, s = 28) => new THREE.CylinderGeometry(rt, rb, h, s),
  box: (x, y, z) => new THREE.BoxGeometry(x, y, z),
  torus: (r, t, arc = TAU) => new THREE.TorusGeometry(r, t, 10, 28, arc),
  cone: (r, h, s = 24) => new THREE.ConeGeometry(r, h, s)
};
function mesh(geo, mat, x = 0, y = 0, z = 0, parent) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z); m.castShadow = true;
  if (parent) parent.add(m);
  return m;
}
function ball(r, mat, x, y, z, parent, sx = 1, sy = 1, sz = 1) {
  const m = mesh(G.sphere, mat, x, y, z, parent); m.scale.set(r * sx, r * sy, r * sz); return m;
}

/* ---------- postać ---------- */
function buildCharacter(ci) {
  const c = CHARS[ci] || CHARS[0];
  const skin = toon(c.skin), shirt = toon(c.shirt), pants = toon(c.pants), hair = toon(c.hair);
  const dark = toon('#1b1b22'), white = toon('#ffffff');
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);

  // nogi i buty
  for (const sx of [-1, 1]) {
    mesh(G.capsule(0.095, 0.42), pants, sx * 0.12, 0.34, 0, body);
    mesh(G.box(0.17, 0.09, 0.28), dark, sx * 0.12, 0.05, 0.05, body);
  }
  // tułów
  const torso = mesh(G.capsule(0.28, 0.36), shirt, 0, 0.95, 0, body);
  torso.scale.set(1, 1, 0.78);
  // ręce na zawiasach w barkach
  const arms = [-1, 1].map(sx => {
    const pivot = new THREE.Group(); pivot.position.set(sx * 0.33, 1.27, 0); body.add(pivot);
    mesh(G.capsule(0.075, 0.36), shirt, 0, -0.24, 0, pivot);
    ball(0.09, ci === 4 ? toon('#5d6873') : skin, 0, -0.52, 0, pivot);
    return pivot;
  });
  // głowa
  const head = new THREE.Group(); head.position.set(0, 1.42, 0); body.add(head);
  mesh(G.cyl(0.09, 0.1, 0.12), skin, 0, 0.02, 0, head);
  const robot = c.id === 'robot';
  if (robot) {
    mesh(G.box(0.56, 0.5, 0.5), toon('#c3ccd6'), 0, 0.33, 0, head);
  } else ball(0.3, skin, 0, 0.33, 0, head);
  // oczy
  const eyes = new THREE.Group(); eyes.position.set(0, 0.37, robot ? 0.25 : 0.24); head.add(eyes);
  for (const sx of [-1, 1]) {
    if (robot) mesh(G.box(0.12, 0.08, 0.02), glow('#3ee6ff', 2.2), sx * 0.12, 0, 0.01, eyes);
    else {
      ball(0.075, white, sx * 0.1, 0, 0, eyes, 1, 1.15, 0.6);
      ball(0.038, dark, sx * 0.1, -0.005, 0.045, eyes);
    }
  }
  // nos i usta
  if (!robot) ball(0.045, skin, 0, 0.29, 0.3, head);
  const mouth = mesh(G.torus(0.075, 0.018, Math.PI), robot ? glow('#3ee6ff', 1.6) : toon('#7a2230'), 0, 0.2, robot ? 0.26 : 0.27, head);

  const hairCap = (col = hair, tilt = -0.25, r = 0.315) => { const h = mesh(G.cap(r), col, 0, 0.35, -0.01, head); h.rotation.x = tilt; return h; };
  const mustache = col => { for (const sx of [-1, 1]) { const m = mesh(G.capsule(0.03, 0.09), col, sx * 0.065, 0.245, 0.285, head); m.rotation.z = sx * 1.25; } };

  switch (c.id) {
    case 'astro': {
      hairCap();
      const helmet = new THREE.Mesh(G.sphere, new THREE.MeshPhysicalMaterial({ color: '#cfe8ff', transparent: true, opacity: 0.22, roughness: 0.05, metalness: 0, depthWrite: false }));
      helmet.scale.setScalar(0.44); helmet.position.set(0, 0.33, 0); head.add(helmet);
      const ring = mesh(G.torus(0.3, 0.05), toon('#9aa7b5'), 0, 0.03, 0, head); ring.rotation.x = Math.PI / 2;
      mesh(G.box(0.42, 0.5, 0.2), toon('#d7dde5'), 0, 1.0, -0.27, body);
      mesh(G.box(0.16, 0.1, 0.02), glow('#ff4d6d', 1.2), -0.1, 1.08, 0.23, body);
      mesh(G.box(0.08, 0.1, 0.02), glow('#3ee6ff', 1.2), 0.1, 1.08, 0.23, body);
      break;
    }
    case 'pirate': {
      const band = hairCap(toon('#1f1f26'), -0.15, 0.32);
      band.scale.set(1, 0.9, 1);
      for (let k = 0; k < 5; k++) ball(0.025, white, Math.cos(k * 1.3) * 0.2, 0.55 + (k % 2) * 0.05, Math.sin(k * 1.3) * 0.15 + 0.08, head);
      const knot = mesh(G.cone(0.07, 0.2), toon('#1f1f26'), 0.02, 0.4, -0.33, head); knot.rotation.x = -2.2;
      mesh(G.cyl(0.07, 0.07, 0.02), dark, 0.1, 0.37, 0.3, head).rotation.x = Math.PI / 2;
      const strap = mesh(G.torus(0.31, 0.012), dark, 0, 0.42, 0, head); strap.rotation.set(Math.PI / 2 - 0.35, 0, 0.35);
      ball(0.17, hair, 0, 0.13, 0.17, head, 1, 0.85, 0.8);
      mesh(G.torus(0.03, 0.008), toon('#ffcf40'), -0.3, 0.23, 0.02, head).rotation.y = Math.PI / 2;
      break;
    }
    case 'chef': {
      mesh(G.cyl(0.25, 0.23, 0.32), white, 0, 0.66, -0.02, head);
      ball(0.3, white, 0, 0.86, -0.02, head, 1, 0.62, 1);
      hairCap(hair, -0.6, 0.31);
      mustache(dark);
      const tie = mesh(G.cone(0.09, 0.18), toon('#d62d3c'), 0, 1.3, 0.2, body); tie.rotation.x = Math.PI;
      break;
    }
    case 'rock': {
      hairCap();
      for (let k = 0; k < 7; k++) {
        const a = -0.9 + k * 0.3, sp = mesh(G.cone(0.08, 0.3, 10), hair, Math.sin(a) * 0.22, 0.6 + Math.cos(a) * 0.05, -0.05 - Math.abs(a) * 0.05, head);
        sp.rotation.z = -a * 0.8; sp.rotation.x = -0.3;
      }
      for (const sx of [-1, 1]) mesh(G.box(0.17, 0.09, 0.03), dark, sx * 0.1, 0.375, 0.29, head);
      mesh(G.box(0.08, 0.02, 0.02), dark, 0, 0.39, 0.3, head);
      mesh(G.torus(0.035, 0.01), toon('#ffcf40'), 0.3, 0.24, 0.02, head).rotation.y = Math.PI / 2;
      for (let k = 0; k < 4; k++) ball(0.03, toon('#cfd6df'), -0.12 + k * 0.08, 1.28, 0.21, body);
      break;
    }
    case 'robot': {
      mesh(G.cyl(0.015, 0.015, 0.25), toon('#7f8c99'), 0, 0.7, 0, head);
      ball(0.05, glow('#ff4d6d', 2), 0, 0.84, 0, head);
      for (const sx of [-1, 1]) mesh(G.cyl(0.07, 0.07, 0.06), toon('#7f8c99'), sx * 0.3, 0.33, 0, head).rotation.z = Math.PI / 2;
      mesh(G.box(0.3, 0.2, 0.02), glow('#3ee6ff', 0.6), 0, 1.02, 0.22, body);
      break;
    }
    case 'wizard': {
      hairCap(hair, -0.1, 0.32);
      ball(0.27, hair, 0, 0.2, -0.12, head, 1.05, 1.2, 0.6);
      mesh(G.cyl(0.42, 0.42, 0.03), shirt, 0, 0.56, 0, head);
      const hat = mesh(G.cone(0.27, 0.62), shirt, 0, 0.88, -0.03, head); hat.rotation.x = -0.18;
      const star = mesh(new THREE.OctahedronGeometry(0.07), glow('#ffd12a', 1.4), 0.12, 0.8, 0.17, head); star.userData.spin = true;
      break;
    }
    case 'detect': {
      hairCap();
      mesh(G.cyl(0.42, 0.42, 0.03), toon('#4a3a2a'), 0, 0.56, 0, head);
      mesh(G.cyl(0.24, 0.27, 0.22), toon('#4a3a2a'), 0, 0.67, 0, head);
      mesh(G.cyl(0.272, 0.272, 0.05), dark, 0, 0.6, 0, head);
      mustache(hair);
      for (const sx of [-1, 1]) { const l = mesh(G.box(0.12, 0.3, 0.04), toon('#b0915f'), sx * 0.13, 1.18, 0.2, body); l.rotation.z = sx * 0.35; }
      break;
    }
    case 'sport': {
      hairCap(hair, -0.3, 0.31);
      const hb = mesh(G.torus(0.305, 0.035), toon('#e8262d'), 0, 0.46, 0, head); hb.rotation.x = Math.PI / 2 - 0.12;
      mesh(G.box(0.16, 0.16, 0.02), white, 0, 1.08, 0.23, body);
      for (const sx of [-1, 1]) mesh(G.box(0.03, 0.5, 0.02), white, sx * 0.18, 0.95, 0.22, body);
      break;
    }
    case 'granny': {
      hairCap(hair, -0.2, 0.32);
      ball(0.13, hair, 0, 0.6, -0.2, head);
      for (const sx of [-1, 1]) mesh(G.torus(0.065, 0.012), toon('#6b4a2e'), sx * 0.1, 0.37, 0.3, head);
      mesh(G.box(0.07, 0.015, 0.015), toon('#6b4a2e'), 0, 0.38, 0.31, head);
      for (let k = 0; k < 9; k++) { const a = Math.PI * (0.15 + 0.7 * k / 8); ball(0.025, white, Math.cos(a) * 0.17, 1.33 - Math.sin(a) * 0.08, 0.14 + Math.sin(a) * 0.06, body); }
      break;
    }
    case 'cowboy': {
      hairCap();
      const brim = mesh(G.cyl(0.5, 0.5, 0.03), toon('#8a5a2b'), 0, 0.57, 0, head); brim.scale.set(1, 1, 0.82);
      mesh(G.cyl(0.22, 0.27, 0.26), toon('#8a5a2b'), 0, 0.7, 0, head);
      mesh(G.cyl(0.272, 0.272, 0.04), toon('#3b2414'), 0, 0.6, 0, head);
      const nk = mesh(G.cone(0.14, 0.2), toon('#d62d3c'), 0, 1.3, 0.18, body); nk.rotation.x = Math.PI + 0.3;
      for (const sx of [-1, 1]) mesh(G.box(0.16, 0.45, 0.04), toon('#6b4226'), sx * 0.15, 1.0, 0.21, body);
      break;
    }
  }
  return { root, body, head, eyes, mouth, arms, ci };
}

/* ---------- pulpit ---------- */
function labelTexture() {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128;
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return { cv, t };
}
function buildPodium(color) {
  const g = new THREE.Group();
  const shell = mesh(G.box(1.0, 1.0, 0.6), toon('#16243a'), 0, 0.5, 0, g);
  shell.receiveShadow = true;
  mesh(G.box(1.12, 0.08, 0.7), toon('#0c1524'), 0, 1.04, 0.02, g);
  const panelMat = new THREE.MeshStandardMaterial({ color: '#111', emissive: color, emissiveIntensity: 0.9 });
  const panel = mesh(G.box(0.86, 0.5, 0.02), panelMat, 0, 0.58, 0.305, g);
  const stripMat = new THREE.MeshStandardMaterial({ color: '#000', emissive: color, emissiveIntensity: 1.2 });
  mesh(G.box(1.0, 0.06, 0.02), stripMat, 0, 0.1, 0.305, g);
  mesh(G.cyl(0.15, 0.17, 0.06), toon('#111'), 0, 1.11, 0.12, g);
  const btnMat = new THREE.MeshStandardMaterial({ color: '#c8121a', emissive: '#ff2a32', emissiveIntensity: 0.25, roughness: 0.3 });
  const btn = mesh(G.cap(0.13), btnMat, 0, 1.13, 0.12, g);
  return { g, panelMat, stripMat, btn, btnMat };
}

/* ---------- wieża finału ---------- */
function buildTower(color) {
  const g = new THREE.Group(), top = STEP_H * 10;
  mesh(G.cyl(0.6, 0.7, 0.1), toon('#16243a'), 0, 0.05, 0, g).receiveShadow = true;
  for (const sx of [-1, 1]) mesh(G.box(0.07, top + 0.5, 0.07), toon('#3a4a66'), sx * 0.5, (top + 0.5) / 2, -0.55, g);
  const steps = [];
  for (let j = 1; j <= 10; j++) {
    const m = new THREE.MeshStandardMaterial({ color: '#1a2a44', emissive: color, emissiveIntensity: 0.12, roughness: 0.4 });
    mesh(G.box(1.0, 0.06, 0.06), m, 0, j * STEP_H, -0.55, g); steps.push(m);
  }
  const lift = mesh(G.cyl(0.48, 0.48, 0.06), new THREE.MeshStandardMaterial({ color: '#1a2a44', emissive: color, emissiveIntensity: 0.7 }), 0, 0.1, 0, g);
  lift.receiveShadow = true;
  const star = mesh(new THREE.OctahedronGeometry(0.2), glow('#ffd12a', 1.8), 0, top + 0.5, -0.55, g);
  star.userData.spin = true;
  return { g, steps, star, lift };
}

/* ---------- podium końcowe ---------- */
function buildFinish() {
  const g = new THREE.Group();
  const h = [1.1, 0.75, 0.5], x = [0, -1.5, 1.5];
  const cols = ['#ffd12a', '#c9d2dc', '#d9894a'];
  h.forEach((hh, k) => {
    mesh(G.box(1.4, hh, 1.2), toon('#16243a'), x[k], hh / 2, 0, g).receiveShadow = true;
    mesh(G.box(1.42, 0.08, 1.22), glow(cols[k], 1), x[k], hh, 0, g);
    const { cv, t } = labelTexture(); const ctx = cv.getContext('2d');
    ctx.fillStyle = cols[k]; ctx.font = 'bold 100px Fredoka, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(k + 1), 128, 68); t.needsUpdate = true;
    const p = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.45), new THREE.MeshBasicMaterial({ map: t, transparent: true }));
    p.position.set(x[k], Math.min(hh / 2, hh - 0.25), 0.61); g.add(p);
  });
  return { g, h, x };
}

/* ---------- pozy ---------- */
const LAB = {
  desk: { y: 0.58, z: 0.8, half: 0.47, anchor: 'center' },
  feet: { y: -0.14, z: 0.5, half: 0.62, anchor: 'top' },
  head: { y: 2.3, z: 0, half: 0.5, anchor: 'bottom' }
};
const BASE = { y: 0, x: 0, lean: 0, rotY: 0, hx: 0, hy: 0, hz: 0, lx: -1.15, lz: -0.15, rx: -1.15, rz: 0.15, smile: 0.6 };
function pose(mood, t, ph, desk) {
  const p = { ...BASE };
  if (!desk) { p.lx = p.rx = -0.12; p.lz = -0.14; p.rz = 0.14; }
  const s = Math.sin;
  p.y = 0.015 * s(2 * t + ph); p.hy = 0.15 * s(0.5 * t + ph); p.hz = 0.05 * s(0.7 * t + ph);
  switch (mood) {
    case 'think':
      p.hz = 0.22 + 0.04 * s(t * 1.5 + ph); p.hx = -0.12; p.rx = -2.3; p.rz = -0.55; p.smile = 0.05; break;
    case 'answered':
      p.hx = 0.08 * s(4 * t + ph); p.smile = 0.8; break;
    case 'buzz':
      p.lean = 0.15; p.rx = -1.25 + 0.3 * Math.abs(s(14 * t)); p.rz = 0.05; p.smile = 1; p.y = 0.02 * Math.abs(s(14 * t)); break;
    case 'happy':
      p.y = 0.2 * Math.abs(s(7 * t + ph)); p.lx = -2.9 + 0.2 * s(10 * t); p.rx = -2.9 - 0.2 * s(10 * t); p.lz = -0.4; p.rz = 0.4; p.hx = -0.2; p.smile = 1; break;
    case 'sad':
      p.y = -0.04; p.hx = 0.45; p.hy = 0; p.lean = 0.1; p.lx = p.rx = desk ? -0.9 : -0.05; p.lz = -0.05; p.rz = 0.05; p.smile = -1; break;
    case 'robbed':
      p.x = 0.035 * s(40 * t); p.hx = 0.1; p.hz = 0.12 * s(9 * t); p.lx = p.rx = -0.9; p.lz = -0.75; p.rz = 0.75; p.smile = -1; break;
    case 'thief':
      p.y = 0.03 * Math.abs(s(10 * t)); p.hx = -0.2; p.lx = p.rx = -1.55; p.lz = 0.3 + 0.15 * s(12 * t); p.rz = -0.3 - 0.15 * s(12 * t); p.smile = 1; break;
    case 'dance':
      p.rotY = 0.5 * s(3 * t); p.y = 0.16 * Math.abs(s(6 * t)); p.lx = -2.8 + 0.4 * s(6 * t); p.rx = -2.8 - 0.4 * s(6 * t); p.lz = -0.4; p.rz = 0.4; p.hz = 0.2 * s(6 * t); p.smile = 1; break;
    case 'clap': {
      const k = 0.28 + 0.2 * s(16 * t + ph);
      p.lx = p.rx = -1.4; p.lz = k; p.rz = -k; p.smile = 0.9; p.y = 0.02 * Math.abs(s(8 * t)); break;
    }
    case 'wave':
      p.rx = -2.9; p.rz = 0.45 + 0.35 * s(9 * t + ph); p.smile = 1; p.hz = 0.1 * s(3 * t); break;
  }
  return p;
}

/* ---------- etykiety (też dla trybu bez 3D) ---------- */
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export function labelHtml(p, S) {
  const ph = S.phase, t = S.round && S.round.type, fin = S.finalists || [];
  let st = '', cls = '';
  const inFinal = fin.length && (t === 'final' || ph === 'finalists');
  if (ph === 'reveal') {
    if (inFinal && fin.includes(p.id)) { const g = p.gain; st = p.id === S.winner ? 'NA SZCZYCIE!' : g > 0 ? `+${g} ${g > 1 ? 'szczeble' : 'szczebel'}${p.id === S.fastest ? ' · najszybszy!' : ''}` : g < 0 ? '−1 szczebel' : ''; cls = g > 0 || p.id === S.winner ? 'g' : g < 0 ? 'r' : ''; }
    else if (!inFinal) {
      const g = p.gain;
      st = g > 0 ? '+' + g : g < 0 ? '−' + (-g) : (S.question && p.ans !== null && p.ans !== S.question.c ? '✗' : '');
      if (t === 'bet' && typeof p.bet === 'number') st += ` (stawka ${p.bet})`;
      cls = g > 0 ? 'g' : g < 0 || st === '✗' ? 'r' : '';
    }
  } else if (ph === 'q') {
    if (inFinal && !fin.includes(p.id)) st = '';
    else if (t === 'buzz') { st = S.holder === p.id ? 'BUZZ!' : S.out.includes(p.id) ? '✗ −250' : ''; cls = 'r'; }
    else if (S.out.includes(p.id)) { st = '✗ pudło'; cls = 'r'; }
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
export function createStage(canvas, labelsEl) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  } catch (e) { return null; }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#050f1f');
  scene.fog = new THREE.Fog('#050f1f', 18, 42);
  const camera = new THREE.PerspectiveCamera(38, 16 / 9, 0.1, 100);
  camera.position.set(0, 3, 12);

  // światła
  scene.add(new THREE.HemisphereLight('#c8dcff', '#1a1f3a', 1.2));
  const key = new THREE.DirectionalLight('#ffffff', 2.2);
  key.position.set(3, 9, 8); key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -10, right: 10, top: 8, bottom: -2, near: 1, far: 30 });
  scene.add(key);
  const rimA = new THREE.PointLight('#ff3fa4', 30, 18); rimA.position.set(-7, 4, -4); scene.add(rimA);
  const rimB = new THREE.PointLight('#3fd0ff', 30, 18); rimB.position.set(7, 4, -4); scene.add(rimB);

  // podłoga i scena
  const floor = new THREE.Mesh(new THREE.CircleGeometry(40, 64), new THREE.MeshStandardMaterial({ color: '#0a1a33', roughness: 0.35, metalness: 0.3 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const stageDisc = new THREE.Mesh(G.cyl(9.5, 9.7, 0.08, 80), new THREE.MeshStandardMaterial({ color: '#10264a', roughness: 0.25, metalness: 0.4 }));
  stageDisc.position.y = -0.03; stageDisc.receiveShadow = true; scene.add(stageDisc);
  const edge = new THREE.Mesh(G.torus(9.65, 0.05), glow('#ffd12a', 1.4)); edge.rotation.x = Math.PI / 2; edge.position.y = 0.02; scene.add(edge);

  // tło: łuk z neonami i wielki znak zapytania
  const backdrop = new THREE.Group(); scene.add(backdrop);
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(16, 16, 14, 64, 1, true, Math.PI * 0.62, Math.PI * 0.76),
    new THREE.MeshStandardMaterial({ color: '#0b2246', side: THREE.BackSide, roughness: 0.9 }));
  wall.position.set(0, 7, 2); backdrop.add(wall);
  const bars = [];
  for (let k = 0; k < 14; k++) {
    const a = Math.PI * 0.66 + (k / 13) * Math.PI * 0.68;
    const m = glow(k % 2 ? '#3fd0ff' : '#ff3fa4', 1.4);
    const b = new THREE.Mesh(G.box(0.18, 9, 0.1), m);
    b.position.set(Math.sin(a) * 15.6, 5, Math.cos(a) * 15.6 + 2); b.rotation.y = a; backdrop.add(b); bars.push(m);
  }
  const rings = [];
  for (let k = 0; k < 3; k++) {
    const r = new THREE.Mesh(G.torus(2.2 + k * 0.9, 0.06), glow(['#ffd12a', '#ff3fa4', '#3fd0ff'][k], 1.6));
    r.position.set(0, 7.2, -12.5); backdrop.add(r); rings.push(r);
  }
  // snopy światła
  const beams = [];
  for (let k = 0; k < 6; k++) {
    const m = new THREE.MeshBasicMaterial({ color: k % 2 ? '#7fdcff' : '#ff9bd0', transparent: true, opacity: 0.06, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const cone = new THREE.Mesh(new THREE.ConeGeometry(2.2, 14, 32, 1, true), m);
    cone.geometry.translate(0, -7, 0);
    const holder = new THREE.Group(); holder.position.set(-10 + k * 4, 13, -6); holder.add(cone); scene.add(holder);
    beams.push(holder);
  }

  // finał i podium
  const towers = [];
  const towerGroup = new THREE.Group(); scene.add(towerGroup);
  const finish = buildFinish(); finish.g.visible = false; scene.add(finish.g);
  const riser = new THREE.Mesh(G.box(14, 0.6, 1.6), toon('#0f2140')); riser.position.set(0, 0.45, -5.4); riser.scale.y = 1.5; riser.receiveShadow = true; riser.visible = false; scene.add(riser);

  // konfetti
  const CONF = 400;
  const confGeo = new THREE.BufferGeometry();
  const confPos = new Float32Array(CONF * 3), confCol = new Float32Array(CONF * 3), confVel = new Float32Array(CONF);
  const palette = ['#ffd12a', '#ff3fa4', '#3fd0ff', '#22c065', '#ff8a1c'].map(c => new THREE.Color(c));
  for (let k = 0; k < CONF; k++) {
    confPos.set([(Math.random() - 0.5) * 16, Math.random() * 12, (Math.random() - 0.5) * 6], k * 3);
    const c = palette[k % palette.length]; confCol.set([c.r, c.g, c.b], k * 3); confVel[k] = 0.8 + Math.random() * 1.4;
  }
  confGeo.setAttribute('position', new THREE.BufferAttribute(confPos, 3));
  confGeo.setAttribute('color', new THREE.BufferAttribute(confCol, 3));
  const confetti = new THREE.Points(confGeo, new THREE.PointsMaterial({ size: 0.12, vertexColors: true, toneMapped: false }));
  confetti.visible = false; scene.add(confetti);

  const actors = new Map();   // id gracza -> postać, pulpit, etykieta
  let layout = 'studio', hudFrac = 0.5, S = null;
  const camGoal = { pos: new THREE.Vector3(0, 3, 12), look: new THREE.Vector3(0, 2, 0) };
  const camLook = new THREE.Vector3(0, 2, 0);

  function makeActor(p) {
    const a = { id: p.id, ci: -1, mood: 'idle', joined: performance.now(), ph: Math.random() * TAU, cur: { ...BASE }, light: null };
    a.group = new THREE.Group(); scene.add(a.group);
    a.podium = buildPodium(p.color); a.podium.g.position.z = 0.48; a.group.add(a.podium.g);
    a.label = document.createElement('div'); a.label.className = 'plate'; labelsEl.appendChild(a.label);
    a.pos = new THREE.Vector3(); a.goal = new THREE.Vector3(); a.rotY = 0; a.goalRot = 0; a.scale = 1; a.goalScale = 1;
    a.desk = true; a.first = true;
    return a;
  }
  function setChar(a, ci) {
    if (a.ci === ci) return;
    if (a.ch) a.group.remove(a.ch.root);
    a.ch = buildCharacter(ci); a.ci = ci; a.group.add(a.ch.root);
  }

  /* ---------- rozmieszczenie ---------- */
  function placeStudio(players) {
    const n = players.length, gap = n > 7 ? 1.32 : 1.55;
    players.forEach((p, k) => {
      const a = actors.get(p.id), x = (k - (n - 1) / 2) * gap;
      a.tower = -1; a.goal.set(x, 0, -(x * x) / 26); a.goalRot = -x / 14; a.goalScale = 1; a.desk = true;
      a.lab = LAB.desk;
    });
    const w = Math.max(4.5, n * gap + 0.8);
    frame(w, 2.3, 0.6);
  }
  function placeFinal(players, finalists) {
    const slots = [0, -2.7, 2.7];
    const backs = players.filter(p => !finalists.includes(p.id));
    finalists.forEach((id, k) => {
      const a = actors.get(id), p = players.find(x => x.id === id); if (!a || !p) return;
      a.goal.set(slots[k], 0.13 + (p.step || 0) * STEP_H, 0); a.goalRot = 0; a.goalScale = 1; a.desk = false;
      a.lab = LAB.feet; a.tower = k;
    });
    backs.forEach((p, k) => {
      const a = actors.get(p.id), x = (k - (backs.length - 1) / 2) * 1.25;
      a.goal.set(x, 0.9, -5.4); a.goalRot = 0; a.goalScale = 0.85; a.desk = false;
      a.lab = LAB.head; a.tower = -1;
    });
    riser.visible = backs.length > 0;
    frame(8.4, STEP_H * 10 + 2.4, 0.8, -0.75, 1.4);
  }
  function placeEnd(players, ranking) {
    const backs = ranking.slice(3);
    ranking.slice(0, 3).forEach((id, k) => {
      const a = actors.get(id); if (!a) return;
      a.goal.set(finish.x[k], finish.h[k], 0); a.goalRot = 0; a.goalScale = 1; a.desk = false;
      a.lab = { y: -finish.h[k] / 2 - 0.1, z: 0.65, half: 0.6, anchor: 'center' }; a.tower = -1;
    });
    backs.forEach((id, k) => {
      const a = actors.get(id); if (!a) return;
      const x = (k - (backs.length - 1) / 2) * 1.25;
      a.goal.set(x, 0.9, -5.4); a.goalRot = 0; a.goalScale = 0.85; a.desk = false;
      a.lab = LAB.head; a.tower = -1;
    });
    riser.visible = backs.length > 0;
    frame(7.6, 3.6, 0.9, -0.7, 1.2);
  }
  // Ustawia kamerę tak, by scena o szerokości w i wysokości h zmieściła się pod interfejsem.
  function frame(w, h, back, bottom = -0.15, up = 0.35) {
    const asp = camera.aspect, vt = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const free = Math.max(0.3, 1 - hudFrac);
    let dist = (w / 2) / (vt * asp) * 1.08 + back;
    dist = Math.max(dist, (h * 1.18) / (2 * vt * free) + back);
    const half = dist * vt;
    const lookY = bottom + half;
    camGoal.look.set(0, lookY, 0);
    camGoal.pos.set(0, lookY + up, dist);
  }

  /* ---------- nastroje ---------- */
  function moodFor(p, S, now, a) {
    const ph = S.phase, t = S.round && S.round.type, fin = S.finalists || [];
    const inFinal = fin.length && (t === 'final' || ph === 'finalists');
    if (ph === 'lobby') return now - a.joined < 2600 ? 'wave' : 'idle';
    if (ph === 'end') {
      if (p.id === S.winner) return 'dance';
      if (S.fans.includes(p.id)) return 'happy';
      return 'clap';
    }
    if (ph === 'intro') return inFinal && !fin.includes(p.id) ? 'clap' : 'wave';
    if (ph === 'finalists') return fin.includes(p.id) ? 'wave' : p.picked ? 'clap' : 'think';
    if (inFinal && !fin.includes(p.id)) {
      return ph === 'reveal' ? 'clap' : 'idle';
    }
    if (ph === 'bet') return p.bet ? 'answered' : 'think';
    if (ph === 'steal') return p.id === S.thief ? 'thief' : 'think';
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
    if (ph === 'reveal') { if (p.gain > 0) return '#22c065'; if (p.gain < 0 || (S.question && p.ans !== null && p.ans !== S.question.c)) return '#ff2a32'; }
    if ((ph === 'q' && p.answered) || (ph === 'bet' && p.bet)) return '#ffd12a';
    if (ph === 'q' && S.out.includes(p.id)) return '#3a0a10';
    return p.color;
  }

  /* ---------- aktualizacja stanu ---------- */
  function update(state, hud) {
    S = state; hudFrac = hud;
    const players = S.players, now = performance.now();
    const seen = new Set();
    for (const p of players) {
      seen.add(p.id);
      let a = actors.get(p.id);
      if (!a) { a = makeActor(p); actors.set(p.id, a); }
      setChar(a, p.char);
      a.podium.panelMat.emissive.set(p.color);
      a.p = p;
      const html = labelHtml(p, S);
      if (html !== a.html) { a.label.innerHTML = html; a.html = html; }
    }
    for (const [id, a] of actors) if (!seen.has(id)) { scene.remove(a.group); a.label.remove(); actors.delete(id); }

    const t = S.round && S.round.type, fin = S.finalists || [];
    if (S.phase === 'end' && S.ranking.length) layout = 'end';
    else if (fin.length && (S.phase === 'finalists' || t === 'final')) layout = 'final';
    else layout = 'studio';

    finish.g.visible = layout === 'end';
    confetti.visible = layout === 'end';
    towerGroup.visible = layout === 'final';
    if (layout !== 'final' && layout !== 'end') riser.visible = false;
    if (layout === 'final') syncTowers(fin, players);
    if (layout === 'studio') placeStudio(players);
    else if (layout === 'final') placeFinal(players, fin);
    else placeEnd(players, S.ranking);

    for (const a of actors.values()) {
      a.podium.g.visible = a.desk;
      a.label.classList.toggle('small', a.lab === LAB.head);
      a.label.classList.toggle('hide', a.lab === LAB.head && layout === 'final' && S.phase !== 'finalists');
      a.label.classList.toggle('off', !a.p.connected);
    }
  }
  let towerIds = '';
  function syncTowers(fin, players) {
    const key = fin.join(',');
    if (key !== towerIds) {
      towerIds = key;
      while (towerGroup.children.length) towerGroup.remove(towerGroup.children[0]);
      towers.length = 0;
      const slots = [0, -2.7, 2.7];
      fin.forEach((id, k) => {
        const p = players.find(x => x.id === id);
        const tw = buildTower(p ? p.color : '#ffd12a'); tw.g.position.x = slots[k]; towerGroup.add(tw.g); towers[k] = tw;
      });
    }
    fin.forEach((id, k) => {
      const p = players.find(x => x.id === id), tw = towers[k]; if (!p || !tw) return;
      tw.steps.forEach((m, j) => { m.emissiveIntensity = j < p.step ? 1.1 : 0.12; });
    });
  }

  /* ---------- pętla ---------- */
  const v = new THREE.Vector3();
  let last = performance.now();
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    if (canvas.width !== Math.round(w * renderer.getPixelRatio()) || canvas.height !== Math.round(h * renderer.getPixelRatio())) {
      renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
      if (S) update(S, hudFrac);
    }
  }
  function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    const t = now / 1000, k = 1 - Math.exp(-dt * 9), kc = 1 - Math.exp(-dt * 2.2);
    resize();
    camera.position.lerp(camGoal.pos, kc);
    camLook.lerp(camGoal.look, kc);
    camera.position.x = camGoal.pos.x + Math.sin(t * 0.15) * 0.25 * (camGoal.pos.z / 12);
    camera.lookAt(camLook);

    bars.forEach((m, i) => { m.emissiveIntensity = 0.7 + 0.8 * (0.5 + 0.5 * Math.sin(t * 2 + i * 0.6)); });
    rings.forEach((r, i) => { r.rotation.z = t * (0.2 + i * 0.1) * (i % 2 ? -1 : 1); r.scale.setScalar(1 + 0.03 * Math.sin(t * 2 + i)); });
    beams.forEach((b, i) => { b.rotation.z = Math.sin(t * 0.5 + i) * 0.35; b.rotation.x = Math.cos(t * 0.4 + i * 1.7) * 0.2; });
    scene.traverse(o => { if (o.userData.spin) o.rotation.y = t * 2; });
    if (confetti.visible) {
      for (let i = 0; i < CONF; i++) {
        let y = confPos[i * 3 + 1] - confVel[i] * dt;
        if (y < 0) y = 12;
        confPos[i * 3 + 1] = y; confPos[i * 3] += Math.sin(t * 2 + i) * dt * 0.3;
      }
      confGeo.attributes.position.needsUpdate = true;
    }

    const W = canvas.clientWidth, H = canvas.clientHeight;
    for (const a of actors.values()) {
      if (!a.ch || !a.p) continue;
      if (a.first) { a.pos.copy(a.goal); a.pos.y += 3; a.rotY = a.goalRot; a.first = false; }
      a.pos.lerp(a.goal, k * 0.8); a.rotY += (a.goalRot - a.rotY) * k; a.scale += (a.goalScale - a.scale) * k;
      a.group.position.copy(a.pos);
      if (layout === 'final' && a.tower >= 0 && towers[a.tower]) towers[a.tower].lift.position.y = a.pos.y - 0.04; a.group.rotation.y = a.rotY; a.group.scale.setScalar(a.scale);
      a.mood = S ? moodFor(a.p, S, now, a) : 'idle';
      const g = pose(a.mood, t, a.ph, a.desk), c = a.cur;
      for (const key in g) c[key] += (g[key] - c[key]) * k;
      const ch = a.ch;
      ch.body.position.set(c.x, c.y, 0); ch.body.rotation.set(c.lean, c.rotY, 0);
      ch.head.rotation.set(c.hx, c.hy, c.hz);
      ch.arms[0].rotation.set(c.lx, 0, c.lz); ch.arms[1].rotation.set(c.rx, 0, c.rz);
      ch.mouth.rotation.z = c.smile >= 0 ? Math.PI : 0;
      ch.mouth.scale.set(1, Math.max(0.25, Math.abs(c.smile)), 1);
      ch.mouth.position.y = c.smile >= 0 ? 0.2 : 0.16;
      const blink = ((t + a.ph * 3) % 4.2) < 0.12;
      ch.eyes.scale.y = blink ? 0.12 : 1;
      if (a.desk && S) {
        const col = deskColor(a.p, S, now);
        a.podium.stripMat.emissive.set(col);
        a.podium.btnMat.emissiveIntensity = S.holder === a.id ? 2.5 : 0.25;
      }
      // etykieta pod pulpitem albo pod stopami
      a.group.updateMatrixWorld();
      const L = a.lab || LAB.desk, half = L.half, ly = L.y, lz = L.z;
      v.set(-half, ly, lz).applyMatrix4(a.group.matrixWorld).project(camera);
      const x0 = (v.x * 0.5 + 0.5) * W;
      v.set(half, ly, lz).applyMatrix4(a.group.matrixWorld).project(camera);
      const x1 = (v.x * 0.5 + 0.5) * W, sy = (-v.y * 0.5 + 0.5) * H;
      a.label.style.transform = `translate(${((x0 + x1) / 2).toFixed(1)}px, ${sy.toFixed(1)}px) translate(-50%, ${L.anchor === 'center' ? '-50%' : L.anchor === 'top' ? '0' : '-100%'})`;
      a.label.style.width = Math.max(64, x1 - x0).toFixed(0) + 'px';
    }
    renderer.render(scene, camera);
  }
  requestAnimationFrame(loop);
  return { update };
}
