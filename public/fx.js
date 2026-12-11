// Efekty cząsteczkowe sceny: iskry i gwiazdki, dym, fale uderzeniowe, monety, fajerwerki i konfetti.
import * as THREE from 'three';

const TAU = Math.PI * 2;
const rnd = (a, b) => a + Math.random() * (b - a);

// Wspólny shader cząsteczek: kształt 0 – miękka kropka, 1 – gwiazdka z promieniami, 2 – kłąb dymu.
const VS = `attribute vec3 col; attribute float sz; attribute float al; attribute float sh;
  uniform float scale; varying vec3 vC; varying float vA; varying float vS;
  void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv;
    vC = col; vA = al; vS = sh; gl_PointSize = sz * scale / -mv.z; }`;
const FS = `varying vec3 vC; varying float vA; varying float vS;
  void main(){
    vec2 c = gl_PointCoord * 2.0 - 1.0; float d = length(c), a;
    if (vS < 0.5) { a = smoothstep(1.0, 0.0, d); a *= a; }
    else if (vS < 1.5) {
      float rays = exp(-abs(c.x) * 16.0) * (1.0 - abs(c.y)) + exp(-abs(c.y) * 16.0) * (1.0 - abs(c.x));
      a = clamp(exp(-d * d * 14.0) + rays * 0.9, 0.0, 1.0);
    } else { a = smoothstep(1.0, 0.2, d) * (0.75 + 0.25 * sin(c.x * 7.0 + c.y * 5.0)); }
    if (a < 0.01) discard;
    gl_FragColor = vec4(vC, a * vA);
  }`;

function pool(n, blending) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), sz = new Float32Array(n), al = new Float32Array(n), sh = new Float32Array(n);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('col', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('sz', new THREE.BufferAttribute(sz, 1));
  geo.setAttribute('al', new THREE.BufferAttribute(al, 1));
  geo.setAttribute('sh', new THREE.BufferAttribute(sh, 1));
  const mat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, blending, uniforms: { scale: { value: 600 } } });
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false;
  const P = { pts, mat, geo, pos, col, sz, al, sh, n, next: 0, live: 0,
    vel: new Float32Array(n * 3), life: new Float32Array(n), max: new Float32Array(n), grav: new Float32Array(n), drag: new Float32Array(n),
    s0: new Float32Array(n), s1: new Float32Array(n), a0: new Float32Array(n), base: new Float32Array(n * 3), tw: new Float32Array(n) };
  return P;
}
function emit(P, o) {
  const i = P.next; P.next = (P.next + 1) % P.n;
  P.pos.set(o.p, i * 3); P.vel.set(o.v, i * 3);
  P.base.set([o.c.r, o.c.g, o.c.b], i * 3); P.col.set([o.c.r, o.c.g, o.c.b], i * 3);
  P.life[i] = -(o.delay || 0); P.max[i] = o.life; P.grav[i] = o.g ?? 0; P.drag[i] = o.drag ?? 1;
  P.s0[i] = o.s0; P.s1[i] = o.s1 ?? o.s0; P.a0[i] = o.a ?? 1; P.sh[i] = o.shape ?? 0; P.tw[i] = o.tw ? Math.random() * TAU : -1;
  P.al[i] = 0; P.sz[i] = 0;
}
function step(P, dt, t) {
  let live = 0;
  for (let i = 0; i < P.n; i++) {
    if (P.max[i] <= 0) continue;
    P.life[i] += dt;
    const L = P.life[i];
    if (L < 0) { P.al[i] = 0; live++; continue; }
    const u = L / P.max[i];
    if (u >= 1) { P.max[i] = 0; P.al[i] = 0; P.sz[i] = 0; continue; }
    live++;
    const j = i * 3, dr = Math.pow(P.drag[i], dt * 60);
    P.vel[j] *= dr; P.vel[j + 1] = P.vel[j + 1] * dr - P.grav[i] * dt; P.vel[j + 2] *= dr;
    P.pos[j] += P.vel[j] * dt; P.pos[j + 1] += P.vel[j + 1] * dt; P.pos[j + 2] += P.vel[j + 2] * dt;
    P.sz[i] = P.s0[i] + (P.s1[i] - P.s0[i]) * u;
    const fade = u < 0.08 ? u / 0.08 : 1 - Math.pow((u - 0.08) / 0.92, 2);
    const tw = P.tw[i] >= 0 ? 0.55 + 0.45 * Math.sin(t * 30 + P.tw[i]) : 1;
    P.al[i] = P.a0[i] * fade * tw;
  }
  P.live = live;
  P.pts.visible = live > 0;
  if (live) for (const k of ['position', 'sz', 'al', 'sh', 'col']) P.geo.attributes[k].needsUpdate = true;
}

export function createFx(scene) {
  const add = pool(1600, THREE.AdditiveBlending), smoke = pool(260, THREE.NormalBlending);
  scene.add(add.pts); scene.add(smoke.pts);
  const col = new THREE.Color(), hot = c => col.set(c).multiplyScalar(2.2);
  const queue = [];   // efekty z opóźnieniem: { at, fn }
  const later = (ms, fn) => { if (ms > 0) queue.push({ at: performance.now() + ms, fn }); else fn(); };

  // fale uderzeniowe: płaskie na podłodze albo zwrócone do kamery
  const RINGS = 14, rings = [];
  const ringGeo = new THREE.RingGeometry(0.82, 1, 64);
  for (let k = 0; k < RINGS; k++) {
    const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    m.visible = false; scene.add(m); rings.push({ m, t0: 0, dur: 1, r0: 0, r1: 1, face: false });
  }
  let ringNext = 0;
  function ring(p, c, { r0 = 0.2, r1 = 2, dur = 600, face = false, a = 1 } = {}) {
    const R = rings[ringNext]; ringNext = (ringNext + 1) % RINGS;
    Object.assign(R, { t0: performance.now(), dur, r0, r1, face, a });
    R.m.position.copy(p); R.m.material.color.set(c).multiplyScalar(2); R.m.visible = true;
    if (!face) R.m.rotation.set(-Math.PI / 2, 0, 0);
  }

  // monety (Złodziej): lecą łukiem od okradanego do złodzieja, wirując
  const COINS = 40;
  const coinMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.11, 0.11, 0.025, 20),
    new THREE.MeshStandardMaterial({ color: '#ffcc33', metalness: 0.85, roughness: 0.25, emissive: '#6a4200', emissiveIntensity: 0.6 }), COINS);
  coinMesh.frustumCulled = false; coinMesh.count = 0; scene.add(coinMesh);
  const coins = [];
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), v = new THREE.Vector3();

  // konfetti: prostokątne paski, które wirują i kołyszą się w powietrzu
  const CONF = 320;
  const conf = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.13, 0.07),
    new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), CONF);
  conf.frustumCulled = false; conf.visible = false; scene.add(conf);
  const palette = ['#ffd12a', '#ff3fa4', '#3fd0ff', '#22c065', '#ff8a1c', '#ffffff', '#a35cff'];
  const cf = [];
  for (let k = 0; k < CONF; k++) {
    cf.push({ x: rnd(-9, 9), y: rnd(0, 13), z: rnd(-4, 3), vy: rnd(0.7, 1.5), ph: rnd(0, TAU), sp: rnd(2, 6), ax: new THREE.Vector3(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize() });
    conf.setColorAt(k, col.set(palette[k % palette.length]).multiplyScalar(1.15));
  }
  let confOn = false, fireAt = 0, fireOn = false, fireArea = null;

  const api = {
    at: later, ring,
    setPixelScale(px) { add.mat.uniforms.scale.value = px; smoke.mat.uniforms.scale.value = px; },
    // dobra odpowiedź: fontanna gwiazdek i iskier nad głową
    sparkle(p, color = '#ffd12a', delay = 0) {
      later(delay, () => {
        for (let k = 0; k < 34; k++) {
          const a = rnd(0, TAU), s = rnd(1.2, 3.2);
          emit(add, { p: [p.x + rnd(-0.2, 0.2), p.y + rnd(-0.1, 0.2), p.z + rnd(-0.1, 0.2)], v: [Math.cos(a) * s * 0.6, rnd(2.2, 4.6), Math.sin(a) * s * 0.3 + 0.4],
            c: hot(k % 3 ? color : '#ffffff'), life: rnd(0.7, 1.3), g: 5.5, drag: 0.97, s0: rnd(0.16, 0.3), s1: 0.04, shape: k % 2 ? 1 : 0, tw: true });
        }
        ring(v.set(p.x, 0.04, p.z), color, { r0: 0.3, r1: 1.6, dur: 700 });
      });
    },
    // zła odpowiedź: szary obłoczek nad głową i czerwona fala pod nogami
    puff(p, delay = 0) {
      later(delay, () => {
        for (let k = 0; k < 14; k++) {
          emit(smoke, { p: [p.x + rnd(-0.25, 0.25), p.y + rnd(0, 0.25), p.z + rnd(-0.1, 0.2)], v: [rnd(-0.35, 0.35), rnd(0.4, 0.9), rnd(0, 0.2)],
            c: col.set(k % 2 ? '#5a6478' : '#7a8498'), life: rnd(0.9, 1.4), g: 0, drag: 0.96, s0: rnd(0.25, 0.4), s1: rnd(0.7, 1.0), a: 0.55, shape: 2 });
        }
        ring(v.set(p.x, 0.04, p.z), '#ff2a32', { r0: 0.3, r1: 1.3, dur: 600, a: 0.7 });
      });
    },
    // buzzer: fala od przycisku, iskry w kolorze gracza i fala na podłodze
    shock(p, color) {
      ring(p, color, { r0: 0.1, r1: 1.6, dur: 500, face: true });
      ring(v.set(p.x, 0.04, p.z), color, { r0: 0.4, r1: 3.2, dur: 900 });
      for (let k = 0; k < 26; k++) {
        const a = rnd(0, TAU), s = rnd(2, 5);
        emit(add, { p: [p.x, p.y, p.z], v: [Math.cos(a) * s, Math.abs(Math.sin(a)) * s * 0.8 + 1, rnd(0.2, 1.5)], c: hot(k % 4 ? color : '#ffffff'),
          life: rnd(0.35, 0.7), g: 7, drag: 0.93, s0: rnd(0.08, 0.16), s1: 0.02, shape: 0 });
      }
    },
    // kurz przy lądowaniu (wejście na scenę)
    dust(p) {
      for (let k = 0; k < 12; k++) {
        const a = k / 12 * TAU;
        emit(smoke, { p: [p.x + Math.cos(a) * 0.25, p.y + 0.05, p.z + Math.sin(a) * 0.25], v: [Math.cos(a) * 1.4, rnd(0.1, 0.4), Math.sin(a) * 1.4],
          c: col.set('#8fa6cc'), life: rnd(0.5, 0.8), g: 0, drag: 0.9, s0: 0.2, s1: 0.5, a: 0.35, shape: 2 });
      }
    },
    // pojedyncza iskra na szczeblu drabiny
    glint(p, color) {
      for (let k = 0; k < 8; k++) emit(add, { p: [p.x + rnd(-0.5, 0.5), p.y, p.z], v: [rnd(-0.6, 0.6), rnd(0.3, 1.2), rnd(0, 0.4)], c: hot(color), life: rnd(0.4, 0.7), g: 1, drag: 0.95, s0: rnd(0.08, 0.14), s1: 0.02, shape: 1 });
    },
    coins(from, to, n = 14) {
      for (let k = 0; k < n; k++) coins.push({ t0: performance.now() + k * 70, dur: 900 + Math.random() * 200, a: from.clone(), b: to.clone(), h: 1.2 + Math.random() * 0.6, sp: rnd(8, 14), side: rnd(-0.5, 0.5), done: false });
    },
    firework(p, color) {
      const c = color || palette[(Math.random() * 5) | 0];
      // pocisk z ogonem, po chwili wybuch
      const rise = 0.55;
      for (let k = 0; k < 10; k++) emit(add, { p: [p.x, p.y - 4, p.z], v: [0, 4 / rise * 1.15, 0], c: hot('#fff2c0'), life: rise, delay: k * 0.02, g: 4, drag: 1, s0: 0.12 - k * 0.008, s1: 0.04, shape: 0 });
      later(rise * 1000, () => {
        for (let k = 0; k < 90; k++) {
          const u = rnd(-1, 1), a = rnd(0, TAU), r = Math.sqrt(1 - u * u), s = rnd(2.6, 3.4);
          emit(add, { p: [p.x, p.y, p.z], v: [r * Math.cos(a) * s, u * s, r * Math.sin(a) * s * 0.6], c: hot(k % 5 ? c : '#ffffff'), life: rnd(1.0, 1.6), g: 2.2, drag: 0.95, s0: rnd(0.12, 0.2), s1: 0.03, shape: k % 3 ? 0 : 1, tw: true });
        }
        ring(p, c, { r0: 0.2, r1: 2.4, dur: 500, face: true, a: 0.6 });
      });
    },
    // fajerwerki co jakiś czas w podanym obszarze (zwycięzca)
    fireworks(on, area) { fireOn = on; fireArea = area; },
    confetti(on) { if (on && !confOn) cf.forEach(c => { c.y = rnd(4, 14); }); confOn = on; conf.visible = on; },
    update(dt, t, camera) {
      const now = performance.now();
      for (let i = queue.length - 1; i >= 0; i--) if (queue[i].at <= now) { const f = queue[i].fn; queue.splice(i, 1); f(); }
      step(add, dt, t); step(smoke, dt, t);
      for (const R of rings) {
        if (!R.m.visible) continue;
        const u = (now - R.t0) / R.dur;
        if (u >= 1) { R.m.visible = false; continue; }
        const k = 1 - Math.pow(1 - u, 3);
        R.m.scale.setScalar(R.r0 + (R.r1 - R.r0) * k);
        R.m.material.opacity = (1 - u) * R.a;
        if (R.face) R.m.quaternion.copy(camera.quaternion);
      }
      // monety
      let n = 0;
      for (let i = coins.length - 1; i >= 0; i--) {
        const C = coins[i], u = (now - C.t0) / C.dur;
        if (u < 0) continue;
        if (u >= 1) { if (!C.done) { C.done = true; api.glint(C.b, '#ffd12a'); } coins.splice(i, 1); continue; }
        const s = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
        v.lerpVectors(C.a, C.b, s); v.y += C.h * 4 * s * (1 - s); v.z += C.side * Math.sin(Math.PI * s);
        e.set(Math.PI / 2 + u * C.sp, u * C.sp * 0.6, 0); q.setFromEuler(e);
        m4.compose(v, q, sc.setScalar(1 + 0.4 * Math.sin(Math.PI * u)));
        if (n < COINS) coinMesh.setMatrixAt(n++, m4);
      }
      coinMesh.count = n; if (n) coinMesh.instanceMatrix.needsUpdate = true;
      // konfetti
      if (confOn) {
        for (let k = 0; k < CONF; k++) {
          const c = cf[k];
          c.y -= c.vy * dt; if (c.y < 0) { c.y = rnd(11, 14); c.x = rnd(-9, 9); }
          c.x += Math.sin(t * 1.7 + c.ph) * dt * 0.5;
          q.setFromAxisAngle(c.ax, t * c.sp + c.ph);
          m4.compose(v.set(c.x, c.y, c.z), q, sc.setScalar(1));
          conf.setMatrixAt(k, m4);
        }
        conf.instanceMatrix.needsUpdate = true;
      }
      if (fireOn && fireArea && now > fireAt) {
        fireAt = now + rnd(500, 1100);
        api.firework(v.set(rnd(fireArea.x0, fireArea.x1), rnd(fireArea.y0, fireArea.y1), fireArea.z).clone());
      }
    }
  };
  return api;
}
