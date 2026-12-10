// Kreator postaci w telefonie: podgląd 3D (postac.js) i wybór cech.
// Rozmawia z play.js zdarzeniami: dostaje 'look:state' ({ look, visible }), wysyła 'look:set' (nowy wygląd).
import * as THREE from 'three';
import { buildCharacter, OPTIONS, PALETTES, PRESETS } from '/postac.js';
import { resolveLook, lookKey, SIZE_KEYS } from '/look.js';

const $ = s => document.querySelector(s);
const box = $('#creator'), canvas = $('#cv');
const SIZE_NAMES = { wide: ['Szczupła', 'Zwykła', 'Krępa', 'Mocarna'], headW: ['Mała', 'Zwykła', 'Duża', 'Wielka'] };
const PAL = { skin: 'skin', hairC: 'hairC', hatC: 'hatC', eyeC: 'eyeC', mouthC: 'mouthC', outfitC: 'outfitC', accC: 'accC' };
const TABS = [
  ['Twarz', [['skin', 'Skóra'], ['eyes', 'Oczy'], ['eyeC', 'Kolor oczu'], ['mouth', 'Usta'], ['mouthC', 'Kolor ust'], ['facial', 'Zarost'], ['glasses', 'Okulary'], ['headW', 'Głowa']]],
  ['Włosy', [['hair', 'Fryzura'], ['hairC', 'Kolor włosów'], ['hat', 'Czapka'], ['hatC', 'Kolor czapki']]],
  ['Strój', [['outfit', 'Strój'], ['outfitC', 'Kolor stroju'], ['acc', 'Dodatek'], ['accC', 'Kolor dodatku'], ['wide', 'Sylwetka']]],
  ['Radość', [['cheer', 'Cieszynka']]]
];
const hex = c => '#' + c.toString(16).padStart(6, '0');
const pick = a => a[Math.random() * a.length | 0];

let look = null, tab = 0, traitOf = [0, 0, 0, 0], lastEdit = 0, visible = false, sendTimer = null;

/* ---------- podgląd 3D ---------- */
let renderer = null;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
} catch (e) { canvas.hidden = true; $('#cvhint').textContent = 'Podgląd 3D niedostępny na tym telefonie – postać zobaczysz na telewizorze.'; }
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 50);
camera.position.set(0, 1.35, 7.2); camera.lookAt(0, 1.2, 0);
scene.add(new THREE.HemisphereLight('#dfe9ff', '#2a2f4a', 1.6));
const sun = new THREE.DirectionalLight('#ffffff', 2.4); sun.position.set(2, 5, 6); scene.add(sun);
const pivot = new THREE.Group(); scene.add(pivot);
let model = null, mixer = null, actions = {}, userRot = 0;

function rebuild() {
  if (!renderer) return;
  if (model) {
    pivot.remove(model.root);
    model.root.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
  }
  model = buildCharacter(THREE, resolveLook(look));
  model.root.remove(model.podium);
  pivot.add(model.root);
  mixer = new THREE.AnimationMixer(model.root);
  actions = Object.fromEntries(model.clips.map(c => [c.name, mixer.clipAction(c)]));
  actions.Idle.play();
}
function cheer() {
  if (!actions.Cheer) return;
  const c = actions.Cheer;
  c.reset(); c.setLoop(THREE.LoopRepeat, 2); c.clampWhenFinished = false;
  actions.Idle.fadeOut(0.2); c.fadeIn(0.2).play();
  mixer.addEventListener('finished', function back(e) {
    if (e.action !== c) return; mixer.removeEventListener('finished', back);
    c.fadeOut(0.25); actions.Idle.reset().fadeIn(0.25).play();
  });
}
// obracanie palcem, dotknięcie = cieszynka
let drag = null;
canvas.addEventListener('pointerdown', e => { drag = { x: e.clientX, moved: 0 }; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', e => {
  if (!drag) return;
  const dx = e.clientX - drag.x; drag.x = e.clientX; drag.moved += Math.abs(dx);
  userRot += dx * 0.012;
});
canvas.addEventListener('pointerup', () => { if (drag && drag.moved < 6) cheer(); drag = null; });

let last = performance.now();
function loop(now) {
  if (!visible || !renderer) return;
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (w && (canvas.width !== Math.round(w * renderer.getPixelRatio()) || canvas.height !== Math.round(h * renderer.getPixelRatio()))) {
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  pivot.rotation.y = userRot + 0.4 * Math.sin(now / 1600);   // lekkie kołysanie, żeby było widać bryłę
  if (mixer) mixer.update(dt);
  renderer.render(scene, camera);
}

/* ---------- panel cech ---------- */
function optionList(k) {
  if (SIZE_KEYS[k]) return SIZE_KEYS[k].map((v, i) => [v, SIZE_NAMES[k][i]]);
  return OPTIONS[k];
}
// Jedna cecha naraz: dzięki temu cały kreator mieści się na ekranie razem z podglądem postaci.
function control(k, label, cfg) {
  if (PAL[k]) {
    return `<div class="sw" role="group" aria-label="${label}">${PALETTES[PAL[k]].map(c =>
      `<button style="background:${hex(c)}" data-k="${k}" data-v="${c}" class="${cfg[k] === c ? 'on' : ''}" aria-label="${label} ${hex(c)}"></button>`).join('')}</div>`;
  }
  const list = optionList(k), i = Math.max(0, list.findIndex(o => o[0] === cfg[k]));
  return `<div class="ostep">
    <button data-k="${k}" data-step="-1" aria-label="${label}: poprzednie">‹</button><b>${list[i][1]}<small>${i + 1}/${list.length}</small></b>
    <button data-k="${k}" data-step="1" aria-label="${label}: następne">›</button></div>`;
}
const traits = cfg => TABS[tab][1].filter(([k]) => !((k === 'hatC' && cfg.hat === 'brak') || (k === 'accC' && cfg.acc === 'brak')));
function draw() {
  const cfg = resolveLook(look);
  const plain = Object.keys(look).length === 1;
  $('#presets').innerHTML = `<button id="rand" aria-label="Losuj wygląd">🎲</button>` +
    PRESETS.map((p, i) => `<button data-p="${i}" class="${plain && look.p === i ? 'on' : ''}">${p.name}</button>`).join('');
  $('#tabs').innerHTML = TABS.map((t, i) => `<button data-t="${i}" class="${i === tab ? 'on' : ''}" role="tab" aria-selected="${i === tab}">${t[0]}</button>`).join('');
  const list = traits(cfg);
  if (traitOf[tab] >= list.length) traitOf[tab] = 0;
  const cur = traitOf[tab];
  $('#traits').innerHTML = list.length > 1 ? list.map(([, l], i) => `<button data-tr="${i}" class="${i === cur ? 'on' : ''}">${l}</button>`).join('') : '';
  $('#traits').hidden = list.length < 2;
  $('#opts').innerHTML = control(list[cur][0], list[cur][1], cfg);
}
function change(next, withCheer) {
  look = next; lastEdit = Date.now();
  rebuild(); draw();
  if (withCheer) cheer();
  clearTimeout(sendTimer);
  sendTimer = setTimeout(() => window.dispatchEvent(new CustomEvent('look:set', { detail: look })), 250);
}
box.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || !look) return;
  if (b.dataset.p !== undefined) return change({ p: +b.dataset.p }, true);
  if (b.dataset.tr !== undefined) { traitOf[tab] = +b.dataset.tr; return draw(); }
  if (b.dataset.t !== undefined) { tab = +b.dataset.t; draw(); if (TABS[tab][0] === 'Radość') cheer(); return; }
  if (b.id === 'rand') return change(randomLook(), true);
  const k = b.dataset.k; if (!k) return;
  if (b.dataset.v !== undefined) return change({ ...look, [k]: +b.dataset.v });
  const list = optionList(k), cfg = resolveLook(look);
  const i = Math.max(0, list.findIndex(o => o[0] === cfg[k]));
  const v = list[(i + +b.dataset.step + list.length) % list.length][0];
  change({ ...look, [k]: v }, k === 'cheer');
});
function randomLook() {
  const l = { p: Math.random() * PRESETS.length | 0 };
  for (const k of ['hair', 'eyes', 'mouth', 'outfit', 'cheer']) l[k] = pick(OPTIONS[k])[0];
  l.hat = Math.random() < 0.6 ? 'brak' : pick(OPTIONS.hat)[0];
  l.acc = Math.random() < 0.5 ? 'brak' : pick(OPTIONS.acc)[0];
  l.glasses = Math.random() < 0.6 ? 'brak' : pick(OPTIONS.glasses)[0];
  l.facial = Math.random() < 0.7 ? 'brak' : pick(OPTIONS.facial)[0];
  for (const k of Object.keys(PAL)) l[k] = pick(PALETTES[PAL[k]]);
  l.wide = pick(SIZE_KEYS.wide); l.headW = pick(SIZE_KEYS.headW);
  return l;
}

/* ---------- stan z play.js ---------- */
window.addEventListener('look:state', e => {
  const { look: srv, visible: vis } = e.detail;
  // własne zmiany mają pierwszeństwo, dopóki serwer ich nie potwierdzi
  if (srv && (!look || (Date.now() - lastEdit > 1500 && lookKey(srv) !== lookKey(look)))) { look = srv; rebuild(); draw(); }
  box.hidden = !vis;
  if (vis && !visible) { visible = true; last = performance.now(); requestAnimationFrame(loop); }
  visible = vis;
});
window.dispatchEvent(new Event('creator:ready'));
