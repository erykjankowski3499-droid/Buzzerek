// Studio telewizyjne: podłoga z wzorem, scena z żarówkami na krawędzi, ściana z panelami,
// neonowe słupy, pierścienie, wirujące promienie i migoczące światełka w tle.
// Kolory studia zmieniają się z rundą, a przy ważnych chwilach całe studio błyska kolorem.
import * as THREE from 'three';

const TAU = Math.PI * 2;
const C = (c, k = 1) => new THREE.Color(c).multiplyScalar(k);

// Pary kolorów (słupy, pierścienie, światła boczne) dla każdej rundy.
const THEMES = {
  lobby: ['#ff3fa4', '#3fd0ff', '#ffd12a'],
  fast:  ['#ff3fa4', '#3fd0ff', '#ffd12a'],
  buzz:  ['#ff4a3a', '#ffb020', '#ffe66a'],
  cake:  ['#ff6fb5', '#ffd166', '#ff9fd0'],
  bet:   ['#2fe07a', '#ffd12a', '#b8ff6a'],
  thief: ['#a35cff', '#2fe0b0', '#ffd12a'],
  final: ['#ffd12a', '#ff3fa4', '#ffb347'],
  end:   ['#ffd12a', '#3fd0ff', '#ff3fa4']
};

function canvasTex(w, h, draw, repeat) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}

// Podłoga studia: ciemna, z delikatną siatką okręgów i promieni (rysowana od środka koła).
function floorTex() {
  return canvasTex(2048, 2048, (c, w) => {
    const m = w / 2, u = m / 40;          // 40 jednostek promienia
    c.fillStyle = '#081630'; c.fillRect(0, 0, w, w);
    const g = c.createRadialGradient(m, m, 0, m, m, m); g.addColorStop(0, '#13305e'); g.addColorStop(0.3, '#0b1e40'); g.addColorStop(1, '#040a18');
    c.fillStyle = g; c.fillRect(0, 0, w, w);
    c.strokeStyle = 'rgba(120,170,255,0.10)'; c.lineWidth = 2;
    for (let r = 11; r < 40; r += 2) { c.beginPath(); c.arc(m, m, r * u, 0, TAU); c.stroke(); }
    for (let k = 0; k < 48; k++) {
      const a = k / 48 * TAU; c.beginPath(); c.moveTo(m + Math.cos(a) * 10.5 * u, m + Math.sin(a) * 10.5 * u); c.lineTo(m + Math.cos(a) * 40 * u, m + Math.sin(a) * 40 * u); c.stroke();
    }
  });
}
// Blat sceny: promienie w dwóch odcieniach (jak w teleturniejach) i świecące okręgi.
function stageTex() {
  const map = canvasTex(1024, 1024, (c, w) => {
    const m = w / 2;
    c.fillStyle = '#0f2650'; c.fillRect(0, 0, w, w);
    for (let k = 0; k < 32; k++) {
      c.fillStyle = k % 2 ? '#112c5c' : '#0d2248';
      c.beginPath(); c.moveTo(m, m); c.arc(m, m, m, k / 32 * TAU, (k + 1) / 32 * TAU); c.closePath(); c.fill();
    }
    const g = c.createRadialGradient(m, m, 0, m, m, m); g.addColorStop(0, 'rgba(90,140,255,0.35)'); g.addColorStop(0.5, 'rgba(40,70,160,0.1)'); g.addColorStop(1, 'rgba(0,0,0,0.35)');
    c.fillStyle = g; c.fillRect(0, 0, w, w);
  });
  const glow = canvasTex(1024, 1024, (c, w) => {
    const m = w / 2;
    c.fillStyle = '#000'; c.fillRect(0, 0, w, w);
    [[0.32, 5, '#3fd0ff'], [0.62, 4, '#ff3fa4'], [0.9, 6, '#3fd0ff']].forEach(([r, lw, col]) => {
      c.strokeStyle = col; c.lineWidth = lw; c.globalAlpha = 0.55; c.beginPath(); c.arc(m, m, r * m, 0, TAU); c.stroke();
    });
    c.globalAlpha = 0.18; c.strokeStyle = '#7fb4ff'; c.lineWidth = 2;
    for (let k = 0; k < 32; k++) { const a = k / 32 * TAU; c.beginPath(); c.moveTo(m + Math.cos(a) * 0.32 * m, m + Math.sin(a) * 0.32 * m); c.lineTo(m + Math.cos(a) * 0.9 * m, m + Math.sin(a) * 0.9 * m); c.stroke(); }
  });
  return { map, glow };
}
// Ściana: ciemne panele z jaśniejszymi fugami.
function wallTex() {
  return canvasTex(256, 256, (c, w) => {
    const g = c.createLinearGradient(0, 0, 0, w); g.addColorStop(0, '#0a1d3e'); g.addColorStop(1, '#0e2a56');
    c.fillStyle = g; c.fillRect(0, 0, w, w);
    c.strokeStyle = 'rgba(110,160,255,0.16)'; c.lineWidth = 3; c.strokeRect(6, 6, w - 12, w - 12);
    c.fillStyle = 'rgba(255,255,255,0.03)'; c.fillRect(14, 14, w - 28, w * 0.4);
  }, [22, 6]);
}

export function buildStudio(scene, LIGHT = 1) {
  const g = new THREE.Group(); scene.add(g);
  const theme = { cur: THEMES.lobby.map(c => C(c)), goal: THEMES.lobby.map(c => C(c)) };
  let flashCol = new THREE.Color(), flashUntil = 0, flashLen = 1;

  // podłoga i scena
  const floor = new THREE.Mesh(new THREE.CircleGeometry(40, 96), new THREE.MeshStandardMaterial({ map: floorTex(), roughness: 0.32, metalness: 0.35 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; g.add(floor);
  const st = stageTex();
  const top = new THREE.Mesh(new THREE.CircleGeometry(9.5, 96), new THREE.MeshStandardMaterial({ map: st.map, emissiveMap: st.glow, emissive: '#ffffff', emissiveIntensity: 0.3, roughness: 0.22, metalness: 0.45 }));
  top.rotation.x = -Math.PI / 2; top.position.y = 0.012; top.receiveShadow = true; g.add(top);
  const side = new THREE.Mesh(new THREE.CylinderGeometry(9.5, 9.7, 0.08, 96, 1, true), new THREE.MeshStandardMaterial({ color: '#0b1a36', roughness: 0.4, metalness: 0.5 }));
  side.position.y = -0.03; g.add(side);
  const edge = new THREE.Mesh(new THREE.TorusGeometry(9.62, 0.045, 10, 160), new THREE.MeshBasicMaterial({ color: C('#ffd12a', 1.2) }));
  edge.rotation.x = Math.PI / 2; edge.position.y = 0.03; g.add(edge);

  // żarówki na krawędzi sceny – biegnące światełka
  const BULBS = 120;
  const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.055, 10, 6), new THREE.MeshBasicMaterial({ }), BULBS);
  const m4 = new THREE.Matrix4(), col = new THREE.Color();
  for (let k = 0; k < BULBS; k++) {
    const a = k / BULBS * TAU;
    m4.makeTranslation(Math.sin(a) * 9.82, 0.05, Math.cos(a) * 9.82); bulbs.setMatrixAt(k, m4); bulbs.setColorAt(k, col.set('#ffffff'));
  }
  g.add(bulbs);

  // ściana i neony
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(16, 16, 14, 96, 1, true, Math.PI * 0.62, Math.PI * 0.76),
    new THREE.MeshStandardMaterial({ map: wallTex(), side: THREE.BackSide, roughness: 0.85, metalness: 0.1 }));
  wall.position.set(0, 7, 2); g.add(wall);
  const bars = [];
  const barGeo = new THREE.CapsuleGeometry(0.07, 8.6, 4, 12);
  for (let k = 0; k < 14; k++) {
    const a = Math.PI * 0.66 + (k / 13) * Math.PI * 0.68;
    const m = new THREE.MeshBasicMaterial({ });
    const b = new THREE.Mesh(barGeo, m);
    b.position.set(Math.sin(a) * 15.5, 5, Math.cos(a) * 15.5 + 2); g.add(b);
    // ciemna listwa pod neonem
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.34, 9.2, 0.12), new THREE.MeshStandardMaterial({ color: '#06122a', roughness: 0.6 }));
    rail.position.set(Math.sin(a) * 15.75, 5, Math.cos(a) * 15.75 + 2); rail.rotation.y = a; g.add(rail);
    bars.push(m);
  }
  const rings = [];
  for (let k = 0; k < 3; k++) {
    const m = new THREE.MeshBasicMaterial({ });
    const r = new THREE.Mesh(new THREE.TorusGeometry(2.2 + k * 0.9, 0.065, 12, 160), m);
    r.position.set(0, 7.2, -12.5); g.add(r); rings.push(r);
  }
  // wirujące promienie za pierścieniami
  const rayMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { t: { value: 0 }, a: { value: new THREE.Color() }, b: { value: new THREE.Color() } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec2 vUv; uniform float t; uniform vec3 a; uniform vec3 b;
      void main(){
        float r = length(vUv), ang = atan(vUv.y, vUv.x);
        float rays = smoothstep(0.2, 0.8, abs(fract(ang / 6.2831853 * 14.0 + t * 0.035) - 0.5) * 2.0);
        float fall = smoothstep(1.0, 0.15, r) * smoothstep(0.08, 0.3, r);
        vec3 c = mix(a, b, smoothstep(0.2, 0.9, r));
        gl_FragColor = vec4(c, rays * fall * 0.045 + smoothstep(0.6, 0.0, r) * 0.02);
      }`
  });
  const rays = new THREE.Mesh(new THREE.PlaneGeometry(26, 26), rayMat);
  rays.position.set(0, 7.2, -12.9); g.add(rays);

  // migoczące światełka na ścianie (bokeh)
  const SP = 220, spGeo = new THREE.BufferGeometry(), spPos = new Float32Array(SP * 3), spPh = new Float32Array(SP), spSz = new Float32Array(SP);
  for (let k = 0; k < SP; k++) {
    const a = Math.PI * 0.64 + Math.random() * Math.PI * 0.72, r = 14.6 + Math.random() * 0.8;
    spPos.set([Math.sin(a) * r, 1 + Math.random() * 13, Math.cos(a) * r + 2], k * 3); spPh[k] = Math.random() * TAU; spSz[k] = 0.08 + Math.random() * 0.16;
  }
  spGeo.setAttribute('position', new THREE.BufferAttribute(spPos, 3));
  spGeo.setAttribute('ph', new THREE.BufferAttribute(spPh, 1));
  spGeo.setAttribute('sz', new THREE.BufferAttribute(spSz, 1));
  const spMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { t: { value: 0 }, scale: { value: 600 }, a: { value: new THREE.Color() }, b: { value: new THREE.Color() } },
    vertexShader: `attribute float ph; attribute float sz; uniform float t; uniform float scale; varying float vA; varying float vM;
      void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv;
        vA = 0.25 + 0.75 * pow(0.5 + 0.5 * sin(t * 1.7 + ph * 3.0), 3.0); vM = fract(ph * 7.31);
        gl_PointSize = sz * scale / -mv.z; }`,
    fragmentShader: `uniform vec3 a; uniform vec3 b; varying float vA; varying float vM;
      void main(){ float d = length(gl_PointCoord * 2.0 - 1.0); float k = smoothstep(1.0, 0.0, d); k *= k;
        gl_FragColor = vec4(mix(a, b, step(0.5, vM)) * 1.4, k * vA); }`
  });
  const sparkles = new THREE.Points(spGeo, spMat); sparkles.frustumCulled = false; g.add(sparkles);

  // snopy światła
  const beams = [];
  for (let k = 0; k < 6; k++) {
    const m = new THREE.MeshBasicMaterial({ color: k % 2 ? '#7fdcff' : '#ff9bd0', transparent: true, opacity: 0.018, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const cone = new THREE.Mesh(new THREE.ConeGeometry(2.2, 14, 40, 1, true), m);
    cone.geometry.translate(0, -7, 0);
    const holder = new THREE.Group(); holder.position.set(-10 + k * 4, 13, -6); holder.add(cone); g.add(holder);
    beams.push({ holder, m });
  }

  // światła boczne (kolorowe kontry)
  const rimA = new THREE.PointLight('#ff3fa4', 30 * LIGHT, 18); rimA.position.set(-7, 4, -4); scene.add(rimA);
  const rimB = new THREE.PointLight('#3fd0ff', 30 * LIGHT, 18); rimB.position.set(7, 4, -4); scene.add(rimB);

  const tmp = new THREE.Color(), tmp2 = new THREE.Color();
  return {
    setTheme(name) { const T = THEMES[name] || THEMES.fast; T.forEach((c, i) => theme.goal[i].set(c)); },
    // krótki błysk całego studia (buzzer, dobra/zła odpowiedź, zwycięstwo)
    flash(color, ms = 700) { flashCol.set(color); flashUntil = performance.now() + ms; flashLen = ms; },
    setPixelScale(px) { spMat.uniforms.scale.value = px; },
    update(t, dt, now, party) {
      const k = 1 - Math.exp(-dt * 1.5);
      theme.cur.forEach((c, i) => c.lerp(theme.goal[i], k));
      const [A, B, Cc] = theme.cur;
      const fl = now < flashUntil ? (flashUntil - now) / flashLen : 0, fk = fl * fl;
      bars.forEach((m, i) => {
        const pulse = 0.55 + 0.65 * (0.5 + 0.5 * Math.sin(t * (party ? 6 : 2) + i * 0.6));
        m.color.copy(i % 2 ? B : A).multiplyScalar(pulse * 1.05).lerp(tmp.copy(flashCol).multiplyScalar(3), fk);
      });
      rings.forEach((r, i) => {
        r.rotation.z = t * (0.2 + i * 0.1) * (i % 2 ? -1 : 1); r.scale.setScalar(1 + 0.03 * Math.sin(t * 2 + i));
        r.material.color.copy([Cc, A, B][i]).multiplyScalar(1.3).lerp(tmp.copy(flashCol).multiplyScalar(2.2), fk);
      });
      rayMat.uniforms.t.value = t * (party ? 3 : 1);
      rayMat.uniforms.a.value.copy(Cc).lerp(flashCol, fk); rayMat.uniforms.b.value.copy(A).lerp(flashCol, fk);
      spMat.uniforms.t.value = t; spMat.uniforms.a.value.copy(A); spMat.uniforms.b.value.copy(B);
      beams.forEach((b, i) => {
        b.holder.rotation.z = Math.sin(t * (party ? 1.4 : 0.5) + i) * 0.35; b.holder.rotation.x = Math.cos(t * 0.4 + i * 1.7) * 0.2;
        b.m.color.copy(i % 2 ? B : A).lerp(flashCol, fk); b.m.opacity = 0.018 + 0.04 * fk;
      });
      rimA.color.copy(A).lerp(flashCol, fk); rimB.color.copy(B).lerp(flashCol, fk);
      rimA.intensity = rimB.intensity = (30 + 40 * fk) * LIGHT;
      // biegnące światełka: fala jasności dookoła sceny, w czasie zabawy szybciej i kolorowo
      const speed = party ? 22 : 7;
      for (let i = 0; i < BULBS; i++) {
        const w = 0.5 + 0.5 * Math.sin(i * 0.55 - t * speed);
        const on = 0.25 + 1.6 * Math.pow(w, 6);
        tmp2.copy(party ? [A, B, Cc][i % 3] : Cc).lerp(tmp, 0);
        if (fk > 0) tmp2.lerp(flashCol, fk);
        bulbs.setColorAt(i, tmp2.multiplyScalar(on));
      }
      bulbs.instanceColor.needsUpdate = true;
      edge.material.color.copy(Cc).multiplyScalar(1.1).lerp(tmp.copy(flashCol).multiplyScalar(2), fk);
    }
  };
}
