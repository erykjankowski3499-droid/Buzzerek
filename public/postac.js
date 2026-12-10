// postac.js – konfigurowalny zawodnik quizu (three.js). Użycie:
//   import { buildCharacter, DEFAULT } from './postac.js';
//   const { root, clips } = buildCharacter(THREE, { ...DEFAULT, hair: 'afro', cheer: 'taniec' });
// Animacje: Idle, Talk, Buzz, Cheer (wybrana cieszynka), Sad.

export const OPTIONS = {
  hair: [['krotkie', 'Krótkie'], ['kolce', 'Kolce'], ['dlugie', 'Długie'], ['bob', 'Bob'], ['koki', 'Koki'], ['kucyk', 'Kucyk'], ['loki', 'Loki'], ['afro', 'Afro'], ['irokez', 'Irokez'], ['zakola', 'Zakola'], ['lysy', 'Łysy']],
  hat: [['brak', 'Bez czapki'], ['beanie', 'Czapka zimowa'], ['daszek', 'Z daszkiem'], ['cylinder', 'Cylinder'], ['korona', 'Korona'], ['sluchawki', 'Słuchawki'], ['impreza', 'Imprezowa']],
  eyes: [['klasyczne', 'Klasyczne'], ['duze', 'Duże'], ['senne', 'Senne'], ['zadziorne', 'Zadziorne'], ['rzesy', 'Z rzęsami'], ['male', 'Małe']],
  mouth: [['usmiech', 'Uśmiech'], ['zeby', 'Z zębami'], ['szeroki', 'Szeroki'], ['polusmiech', 'Półuśmiech'], ['jezyk', 'Język'], ['o', 'Zdziwione'], ['kreska', 'Kreska']],
  outfit: [['sweter', 'Sweter'], ['bluza', 'Bluza'], ['koszula', 'Koszula'], ['tshirt', 'T-shirt'], ['kurtka', 'Kurtka'], ['garnitur', 'Garnitur'], ['sukienka', 'Sukienka']],
  acc: [['brak', 'Brak'], ['krawat', 'Krawat'], ['mucha', 'Mucha'], ['perly', 'Perły'], ['naszyjnik', 'Naszyjnik'], ['szalik', 'Szalik']],
  glasses: [['brak', 'Brak'], ['okragle', 'Okrągłe'], ['kujonki', 'Kujonki'], ['slonce', 'Przeciwsłoneczne']],
  facial: [['brak', 'Brak'], ['wasy', 'Wąsy'], ['broda', 'Broda']],
  cheer: [['rece', 'Ręce w górę'], ['piesc', 'Pięść'], ['taniec', 'Taniec'], ['oklaski', 'Oklaski'], ['obrot', 'Obrót'], ['machanie', 'Machanie']],
};
export const PALETTES = {
  skin: [0xffe0c4, 0xf6c9a0, 0xe8b48a, 0xc68642, 0xa56a43, 0x8d5524, 0x5c3a21, 0x9be27a],
  hairC: [0x111111, 0x3b2414, 0x7a4a22, 0xc65a1e, 0xffd34d, 0xdedede, 0xff6fb0, 0x2b6fd6, 0x18e07a, 0x8a4fc4],
  hatC: [0x2b6fd6, 0xe6233b, 0xffc21a, 0x111111, 0x18c070, 0xff6fb0, 0xffffff, 0x8a4fc4],
  eyeC: [0x161616, 0x3a7bd5, 0x2f9d55, 0x7a4a22, 0x8a4fc4, 0xe6233b],
  mouthC: [0x7a1020, 0xc4122f, 0xff4f8b, 0x6a1b9a, 0x222222],
  outfitC: [0xd93a3a, 0xff7a1a, 0xffc21a, 0x2f9d55, 0x1fb5b0, 0x2b6fd6, 0x8a4fc4, 0xff6fb0, 0x1b1b1f, 0xf4f4f4, 0x6b4a2b],
  accC: [0xffc21a, 0xe6233b, 0x1d4fa3, 0xffffff, 0x111111, 0x18c070],
  podC: [0xd93a3a, 0xff7a1a, 0xffc21a, 0x2f9d55, 0x1fb5b0, 0x1d4fa3, 0x8a4fc4, 0xff6fb0],
};
export const DEFAULT = { name: 'Gracz', skin: 0xf6c9a0, hair: 'krotkie', hairC: 0x7a4a22, hat: 'brak', hatC: 0x2b6fd6, eyes: 'klasyczne', eyeC: 0x161616,
  mouth: 'usmiech', mouthC: 0x7a1020, outfit: 'sweter', outfitC: 0xd93a3a, acc: 'brak', accC: 0xffc21a, glasses: 'brak', facial: 'brak', cheer: 'rece', podC: 0xd93a3a, wide: 1, headW: 1 };
export const PRESETS = [
  { name: 'Kasia', skin: 0xf6c9a0, hair: 'dlugie', hairC: 0x5a3214, outfit: 'sweter', outfitC: 0xd93a3a, glasses: 'kujonki', podC: 0xd93a3a, cheer: 'rece' },
  { name: 'Marek', skin: 0xe8b48a, hair: 'lysy', hairC: 0x3b2414, facial: 'broda', outfit: 'koszula', outfitC: 0x2f7d4a, podC: 0x2f9d55, wide: 1.12, cheer: 'piesc', mouth: 'zeby' },
  { name: 'Ola', skin: 0xffd9b8, hair: 'koki', hairC: 0xff6fb0, outfit: 'bluza', outfitC: 0xffc21a, podC: 0xff6fb0, cheer: 'taniec', eyes: 'rzesy', mouthC: 0xff4f8b },
  { name: 'Bartek', skin: 0xc68642, hair: 'krotkie', hairC: 0x1f2a44, hat: 'beanie', hatC: 0x2b6fd6, outfit: 'kurtka', outfitC: 0xff7a1a, podC: 0xff7a1a, cheer: 'machanie', mouth: 'szeroki' },
  { name: 'Pani Halina', skin: 0xf2c6a2, hair: 'loki', hairC: 0xc9c9d6, outfit: 'sweter', outfitC: 0x8a4fc4, acc: 'perly', accC: 0xffffff, glasses: 'okragle', podC: 0x8a4fc4, headW: 1.05, cheer: 'oklaski', eyes: 'senne' },
  { name: 'Kuba', skin: 0xf6c9a0, hair: 'irokez', hairC: 0x18e07a, outfit: 'kurtka', outfitC: 0x1b1b1f, podC: 0x18c070, cheer: 'obrot', eyes: 'zadziorne', mouth: 'polusmiech' },
  { name: 'Zosia', skin: 0xffe0c4, hair: 'kucyk', hairC: 0xffd34d, outfit: 'tshirt', outfitC: 0x1fb5b0, podC: 0x1fb5b0, headW: 1.08, cheer: 'taniec', eyeC: 0x3a7bd5, mouth: 'jezyk' },
  { name: 'Tomek', skin: 0x8d5524, hair: 'afro', hairC: 0x1a120c, hat: 'sluchawki', hatC: 0xe6233b, outfit: 'tshirt', outfitC: 0xf4f4f4, podC: 0xe6233b, cheer: 'piesc', mouth: 'zeby' },
  { name: 'Pan Józef', skin: 0xf0bd96, hair: 'zakola', hairC: 0xdedede, facial: 'wasy', outfit: 'garnitur', outfitC: 0x6b4a2b, acc: 'krawat', accC: 0x1d4fa3, podC: 0x1d4fa3, wide: 1.15, headW: 1.15, hat: 'brak', cheer: 'machanie', mouth: 'kreska' },
  { name: 'Wiktoria', skin: 0xa56a43, hair: 'bob', hairC: 0x111111, outfit: 'sukienka', outfitC: 0x111827, acc: 'naszyjnik', accC: 0xffc21a, podC: 0xffc21a, cheer: 'obrot', glasses: 'slonce', mouthC: 0xc4122f },
].map((p) => ({ ...DEFAULT, ...p }));

export function buildCharacter(THREE, cfgIn) {
  const T = THREE, cfg = { ...DEFAULT, ...cfgIn };
  const mat = (c, o = {}) => new T.MeshStandardMaterial({ color: c, roughness: 0.85, ...o });
  const darken = (c, k) => new T.Color(c).multiplyScalar(k).getHex();
  const lum = (c) => { const x = new T.Color(c); return x.r * 0.3 + x.g * 0.59 + x.b * 0.11; };
  const M = {
    skin: mat(cfg.skin), top: mat(cfg.outfitC), topDark: mat(darken(cfg.outfitC, lum(cfg.outfitC) < 0.15 ? 2.2 : 0.7)),
    hair: mat(cfg.hairC, { side: 2 }), hat: mat(cfg.hatC, { side: 2 }), hatDark: mat(darken(cfg.hatC, 0.72)),
    brow: mat(darken(cfg.hairC, lum(cfg.hairC) > 0.6 ? 0.55 : 0.6)), white: mat(0xffffff), black: mat(0x161616),
    mouth: mat(cfg.mouthC), tongue: mat(0xe0566b), teeth: mat(0xffffff, { roughness: 0.4 }), pants: mat(0x2a2340),
    acc: mat(cfg.accC, { roughness: 0.45, metalness: cfg.accC === 0xffc21a ? 0.4 : 0 }), gold: mat(0xffc21a, { roughness: 0.3, metalness: 0.6 }),
    pod: mat(cfg.podC), podDark: mat(darken(cfg.podC, 0.55)), podTop: mat(0x1d1d2b), plate: mat(0x0f0f18, { roughness: 0.3 }),
    glow: new T.MeshStandardMaterial({ color: 0xffffff, emissive: cfg.podC, emissiveIntensity: 1.3 }),
    btn: new T.MeshStandardMaterial({ color: cfg.podC, emissive: cfg.podC, emissiveIntensity: 0.35, roughness: 0.3 }),
  };
  const mesh = (g, m, name) => { const x = new T.Mesh(g, m); x.name = name || ''; x.castShadow = true; x.receiveShadow = true; return x; };
  const S = (r, w = 32, h = 22) => new T.SphereGeometry(r, w, h);
  const W = cfg.wide || 1, HW = cfg.headW || 1;
  const put = (parent, m, p, r, s) => { if (p) m.position.set(...p); if (r) m.rotation.set(...r); if (s) (typeof s === 'number' ? m.scale.setScalar(s) : m.scale.set(...s)); parent.add(m); return m; };

  const root = new T.Group(); root.name = 'Contestant';
  const character = new T.Group(); character.name = 'Character'; root.add(character);
  const body = new T.Group(); body.name = 'Body'; character.add(body);
  for (const s of [-1, 1]) {
    put(body, mesh(new T.CylinderGeometry(0.13, 0.14, 0.55, 14), M.pants, 'Leg'), [0.17 * s, 0.3, 0]);
    put(body, mesh(S(0.15, 14, 10), M.black, 'Shoe'), [0.17 * s, 0.04, 0.06], null, [1, 0.55, 1.5]);
  }
  // ---- ubiór
  const o = cfg.outfit;
  put(body, mesh(S(0.5), M.top, 'Torso'), [0, 0.95, 0], null, [W, 1.05, 0.82]);
  if (o === 'sukienka') put(body, mesh(new T.ConeGeometry(0.62 * W, 0.7, 28, 1, true), mat(cfg.outfitC, { side: 2 }), 'Skirt'), [0, 0.45, 0]);
  if (o === 'garnitur' || o === 'kurtka') {
    put(body, mesh(S(0.28), mat(o === 'garnitur' ? 0xffffff : (lum(cfg.outfitC) > 0.6 ? 0x1b1b1f : 0xffffff)), 'Shirt'), [0, 1.08, 0.28], null, [0.7, 1.2, 0.6]);
    for (const s of [-1, 1]) put(body, mesh(new T.BoxGeometry(0.12, 0.5, 0.04), M.topDark, 'Lapel'), [0.15 * s, 1.08, 0.39], [-0.25, 0, 0.32 * s]);
    if (o === 'kurtka') put(body, mesh(new T.BoxGeometry(0.03, 0.55, 0.03), mat(0xcccccc, { metalness: 0.6, roughness: 0.3 }), 'Zip'), [0.1, 0.92, 0.42], [-0.1, 0, 0]);
  }
  if (o === 'bluza') {
    put(body, mesh(new T.TorusGeometry(0.3, 0.1, 12, 24), M.topDark, 'Hood'), [0, 1.4, -0.12], [Math.PI / 2.4, 0, 0]);
    put(body, mesh(new T.BoxGeometry(0.45, 0.18, 0.05), M.topDark, 'Pocket'), [0, 0.72, 0.41], [0.25, 0, 0]);
    for (const s of [-1, 1]) put(body, mesh(new T.CylinderGeometry(0.015, 0.015, 0.25, 6), M.white, 'String'), [0.08 * s, 1.22, 0.44], [0.35, 0, 0]);
  }
  if (o === 'sweter') put(body, mesh(new T.TorusGeometry(0.2, 0.06, 10, 24), M.topDark, 'Collar'), [0, 1.43, 0], [Math.PI / 2, 0, 0]);
  if (o === 'koszula') {
    for (const s of [-1, 1]) put(body, mesh(new T.ConeGeometry(0.1, 0.18, 3), M.topDark, 'Collar'), [0.1 * s, 1.38, 0.33], [-0.4, 0, Math.PI + 0.5 * s], [1, 1, 0.3]);
    for (let i = 0; i < 3; i++) put(body, mesh(S(0.025, 8, 6), M.white, 'Button'), [0, 0.75 + i * 0.17, 0.43]);
    for (const x of [-0.25, 0, 0.25]) put(body, mesh(new T.BoxGeometry(0.03, 0.7, 0.02), M.topDark, 'Check'), [x * W, 0.95, 0.38 - Math.abs(x) * 0.25], [0, -x, 0]);
  }
  if (o === 'tshirt') { const b = put(body, mesh(new T.CylinderGeometry(0.505 * W, 0.505 * W, 0.12, 32, 1, true), M.topDark, 'Stripe'), [0, 1.0, 0]); b.scale.z = 0.82 / W; }
  // ---- dodatki
  const a = cfg.acc;
  if (a === 'krawat') {
    put(body, mesh(S(0.22), M.white, 'ShirtV'), [0, 1.15, 0.33], null, [0.6, 1.2, 0.5]);
    put(body, mesh(new T.BoxGeometry(0.1, 0.42, 0.03), M.acc, 'Tie'), [0, 1.1, 0.45], [-0.2, 0, 0]);
  }
  if (a === 'mucha') {
    const bow = put(body, new T.Group(), [0, 1.4, 0.48]); bow.name = 'BowTie';
    for (const s of [-1, 1]) put(bow, mesh(new T.ConeGeometry(0.1, 0.18, 3), M.acc, 'BowWing'), [0.09 * s, 0, 0], [0, 0, -Math.PI / 2 * s], [1, 1, 0.4]);
    put(bow, mesh(S(0.045, 10, 8), M.acc, 'BowKnot'));
  }
  if (a === 'perly') for (let i = 0; i < 14; i++) { const t = Math.PI * (0.15 + 0.7 * i / 13); put(body, mesh(S(0.035, 10, 8), mat(cfg.accC, { roughness: 0.25 }), 'Pearl'), [Math.cos(t) * 0.24, 1.38 - Math.sin(t) * 0.12, 0.2 + Math.sin(t) * 0.22]); }
  if (a === 'naszyjnik') {
    put(body, mesh(new T.TorusGeometry(0.2, 0.018, 8, 32), M.acc, 'Necklace'), [0, 1.36, 0.14], [Math.PI / 2 - 0.5, 0, 0]);
    put(body, mesh(S(0.05, 12, 8), M.acc, 'Pendant'), [0, 1.2, 0.38]);
  }
  if (a === 'szalik') {
    put(body, mesh(new T.TorusGeometry(0.27, 0.1, 12, 28), M.acc, 'Scarf'), [0, 1.42, 0.02], [Math.PI / 2 - 0.15, 0, 0], [1.05, 1, 1]);
    put(body, mesh(new T.BoxGeometry(0.16, 0.42, 0.07), M.acc, 'ScarfEnd'), [0.14, 1.12, 0.42], [-0.15, 0, 0.12]);
  }
  // ---- ręce
  const makeArm = (s) => {
    const sh = put(body, new T.Group(), [0.47 * W * s, 1.22, 0], [-0.75, 0, 0.12 * s]); sh.name = s < 0 ? 'ArmR' : 'ArmL';
    put(sh, mesh(new T.CapsuleGeometry(0.1, 0.32, 6, 14), M.top, 'UpperArm'), [0, -0.2, 0]);
    const el = put(sh, new T.Group(), [0, -0.4, 0], [-0.55, 0, 0]); el.name = s < 0 ? 'ElbowR' : 'ElbowL';
    put(el, mesh(new T.CapsuleGeometry(0.09, 0.26, 6, 14), o === 'tshirt' || o === 'sukienka' ? M.skin : M.top, 'Forearm'), [0, -0.17, 0]);
    put(el, mesh(S(0.12, 16, 12), M.skin, 'Hand'), [0, -0.43, 0], null, [1, 0.9, 0.8]);
  };
  makeArm(1); makeArm(-1);

  // ---- głowa
  const head = put(body, new T.Group(), [0, 1.5, 0]); head.name = 'Head';
  put(head, mesh(S(0.6, 44, 30), M.skin, 'Face'), [0, 0.52, 0], null, [1.1 * HW, 0.93, 0.95]);
  put(head, mesh(new T.CylinderGeometry(0.14, 0.16, 0.12, 14), M.skin, 'Neck'));
  for (const s of [-1, 1]) put(head, mesh(S(0.1, 14, 10), M.skin, 'Ear'), [0.66 * HW * s, 0.5, 0], null, [0.5, 1, 0.8]);

  // oczy
  const E = cfg.eyes, ew = { duze: 1.18, male: 0.82 }[E] || 1, pw = { duze: 1.15, male: 0.75 }[E] || 1;
  for (const s of [-1, 1]) {
    const eye = put(head, new T.Group(), [0.19 * s, 0.6, 0.49], [0, 0.28 * s, 0]); eye.name = s < 0 ? 'EyeR' : 'EyeL';
    put(eye, mesh(S(0.18 * ew, 24, 18), M.white, 'EyeWhite'), null, null, [0.95, 1.1, 0.45]);
    const pz = 0.075 * ew;
    if (cfg.eyeC === 0x161616) put(eye, mesh(S(0.045 * pw, 12, 8), M.black, 'Pupil'), [-0.02 * s, -0.01, pz], null, [1, 1, 0.5]);
    else { put(eye, mesh(S(0.06 * pw, 14, 10), mat(cfg.eyeC, { roughness: 0.4 }), 'Iris'), [-0.02 * s, -0.01, pz - 0.005], null, [1, 1, 0.45]);
      put(eye, mesh(S(0.03 * pw, 10, 8), M.black, 'Pupil'), [-0.02 * s, -0.01, pz + 0.02], null, [1, 1, 0.4]); }
    if (E === 'senne') put(eye, mesh(new T.SphereGeometry(0.19 * ew, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), M.skin, 'Lid'), [0, 0, 0], [0.3, 0, 0], [0.97, 1.08, 0.47]);
    if (E === 'rzesy') for (let i = 0; i < 3; i++) put(eye, mesh(new T.BoxGeometry(0.018, 0.08, 0.018), M.black, 'Lash'), [(0.04 + i * 0.05) * s, 0.2 - i * 0.025, 0.03], [0, 0, -(0.3 + i * 0.35) * s]);
    const browZ = E === 'zadziorne' ? 0.38 * s : E === 'senne' ? -0.02 * s : -0.12 * s;
    put(head, mesh(new T.BoxGeometry(0.19, 0.045, 0.04), M.brow, 'Brow'), [0.19 * s, E === 'zadziorne' ? 0.8 : 0.84 + (ew - 1) * 0.2, 0.5], [0, 0.28 * s, browZ]);
  }
  // okulary
  if (cfg.glasses !== 'brak') {
    const g = cfg.glasses, gm = mat(g === 'okragle' ? 0xb8860b : 0x1a1a1a, { metalness: g === 'okragle' ? 0.5 : 0, roughness: 0.4 });
    for (const s of [-1, 1]) {
      if (g === 'kujonki') put(head, mesh(new T.TorusGeometry(0.17, 0.035, 6, 4), gm, 'GlassRim'), [0.19 * s, 0.6, 0.58], [0, 0.2 * s, Math.PI / 4], [1.1, 1, 1]);
      else put(head, mesh(new T.TorusGeometry(0.17, 0.02, 8, 28), gm, 'GlassRim'), [0.19 * s, 0.6, 0.58], [0, 0.2 * s, 0]);
      if (g === 'slonce') put(head, mesh(new T.CircleGeometry(0.17, 28), mat(0x0b0b14, { roughness: 0.15, metalness: 0.3 }), 'Lens'), [0.19 * s, 0.6, 0.585], [0, 0.2 * s, 0]);
    }
    put(head, mesh(new T.CylinderGeometry(0.015, 0.015, 0.06, 6), gm, 'GlassBridge'), [0, 0.62, 0.62], [0, 0, Math.PI / 2]);
  }
  // usta
  const mo = cfg.mouth;
  const mouth = put(head, new T.Group(), [0, 0.27, cfg.facial === 'broda' ? 0.6 : 0.52], [-0.15, 0, 0]); mouth.name = 'Mouth';
  const bowl = (sx = 1.2) => put(mouth, mesh(new T.SphereGeometry(0.12, 24, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), M.mouth, 'MouthInner'), null, null, [sx, 0.7, 0.35]);
  if (mo === 'o') put(mouth, mesh(new T.CylinderGeometry(0.075, 0.075, 0.03, 24), M.mouth, 'MouthInner'), [0, -0.03, 0], [Math.PI / 2, 0, 0], [0.9, 1, 1.25]);
  else if (mo === 'kreska') put(mouth, mesh(new T.BoxGeometry(0.2, 0.03, 0.03), M.mouth, 'MouthInner'), [0, -0.02, 0]);
  else if (mo === 'polusmiech') { const b = bowl(1.0); b.position.x = 0.05; b.rotation.z = 0.3; b.scale.multiplyScalar(0.85); }
  else {
    bowl(mo === 'szeroki' ? 1.65 : 1.2);
    if (mo === 'zeby' || mo === 'szeroki') put(mouth, mesh(new T.BoxGeometry(mo === 'szeroki' ? 0.32 : 0.24, 0.035, 0.02), M.teeth, 'Teeth'), [0, -0.012, 0.035]);
    if (mo === 'jezyk') put(mouth, mesh(new T.CapsuleGeometry(0.05, 0.06, 6, 12), M.tongue, 'Tongue'), [0, -0.09, 0.04], [0.5, 0, 0], [1.2, 1, 0.6]);
    else put(mouth, mesh(S(0.055, 12, 8), M.tongue, 'Tongue'), [0, -0.055, 0.01], null, [1.4 * (mo === 'szeroki' ? 1.3 : 1), 0.5, 0.5]);
  }
  // zarost
  if (cfg.facial === 'broda') {
    put(head, mesh(S(0.36, 30, 20), M.hair, 'Beard'), [0, 0.22, 0.22], null, [1.45 * HW, 0.85, 0.85]);
    for (const s of [-1, 1]) put(head, mesh(S(0.1, 14, 10), M.hair, 'Stache'), [0.1 * s, 0.39, 0.6], [0, 0, -0.2 * s], [1.3, 0.38, 0.4]);
  }
  if (cfg.facial === 'wasy') for (const s of [-1, 1]) put(head, mesh(S(0.12, 14, 10), M.hair, 'Stache'), [0.12 * s, 0.39, 0.56], [0, 0, -0.3 * s], [1.5, 0.45, 0.45]);

  // ---- fryzury: część "top" (chowa się pod czapką) i "back"
  const hairG = put(head, new T.Group()); hairG.name = 'Hair';
  const top = put(hairG, new T.Group()); top.name = 'HairTop';
  const back = put(hairG, new T.Group()); back.name = 'HairBack';
  const cap = (k = 1, th = Math.PI / 2.4) => put(top, mesh(new T.SphereGeometry(0.61 * k, 40, 16, 0, Math.PI * 2, 0, th), M.hair, 'HairCap'), [0, 0.55, 0], [0.1, 0, 0], [1.12 * HW, 0.95, 0.98]);
  const backHair = (th, k = 1.04, open = 0.95) => put(back, mesh(new T.SphereGeometry(0.61 * k, 40, 20, Math.PI / 2 + open, Math.PI * 2 - 2 * open, 0, th), M.hair, 'HairBack'), [0, 0.53, 0], null, [1.12 * HW, 0.95, 0.98]);
  switch (cfg.hair) {
    case 'krotkie': cap(1.02); break;
    case 'kolce': cap(1.0, Math.PI / 2.7);
      for (const [x, y, z, r, rx] of [[0, 1.02, 0.2, 0.24, 0.55], [-0.24, 1.0, 0.1, 0.19, 0.35], [0.24, 1.0, 0.1, 0.19, 0.35], [0, 1.06, -0.08, 0.22, 0.1]]) put(top, mesh(new T.ConeGeometry(r, 0.42, 16), M.hair, 'Tuft'), [x, y, z], [rx, 0, x * 1.4]);
      break;
    case 'dlugie': cap(1.02, Math.PI / 2.5); backHair(Math.PI * 0.8, 1.05, 0.8);
      put(back, mesh(new T.CapsuleGeometry(0.42, 0.5, 8, 20), M.hair, 'HairFall'), [0, 0, -0.32], null, [1.5 * HW, 1, 0.5]);
      for (const s of [-1, 1]) put(back, mesh(new T.CapsuleGeometry(0.12, 0.6, 6, 12), M.hair, 'HairSide'), [0.6 * HW * s, 0.15, 0.05], [0, 0, 0.08 * s]);
      break;
    case 'bob': cap(1.03); backHair(Math.PI * 0.7, 1.08, 0.85);
      put(top, mesh(S(0.4, 28, 16), M.hair, 'Fringe'), [0, 0.92, 0.3], [0.5, 0, 0], [1.5 * HW, 0.24, 0.55]); break;
    case 'koki': cap(1.02); for (const s of [-1, 1]) put(top, mesh(S(0.2, 20, 14), M.hair, 'Bun'), [0.42 * s, 1.08, -0.05]); break;
    case 'kucyk': cap(1.02); put(back, mesh(S(0.12, 14, 10), M.acc, 'Scrunchie'), [0, 0.95, -0.52]);
      put(back, mesh(new T.CapsuleGeometry(0.14, 0.55, 6, 14), M.hair, 'Ponytail'), [0, 0.62, -0.66], [0.35, 0, 0]); break;
    case 'loki': for (let i = 0; i < 22; i++) { const t = (i / 22) * Math.PI * 2, ring = i % 2, front = Math.sin(t) > 0.55; if (front && !ring) continue;
        put(ring ? top : back, mesh(S(0.17, 14, 10), M.hair, 'Curl'), [Math.cos(t) * 0.62 * HW, front ? 1.05 : ring ? 1.02 : 0.82, Math.sin(t) * 0.55 - (front ? 0.08 : 0)]); }
      put(top, mesh(S(0.5, 24, 16), M.hair, 'CurlTop'), [0, 1.02, 0], null, [1.15 * HW, 0.55, 1]); break;
    case 'afro': put(back, mesh(new T.SphereGeometry(0.84, 36, 24, Math.PI / 2 + 0.9, Math.PI * 2 - 1.8, 0, Math.PI * 0.78), M.hair, 'Afro'), [0, 0.76, -0.08], null, [1, 0.85, 0.8]);
      put(top, mesh(S(0.66, 30, 20), M.hair, 'AfroTop'), [0, 1.08, 0], null, [1.1, 0.5, 0.85]); break;
    case 'irokez': for (let i = 0; i < 6; i++) { const t = -0.85 + i * 0.3; put(top, mesh(new T.ConeGeometry(0.13, 0.5 + (i === 1 || i === 2 ? 0.12 : 0), 12), M.hair, 'Spike'), [0, 0.55 + Math.cos(t) * 0.62, Math.sin(t) * 0.6], [t, 0, 0], [0.55, 1, 1]); } break;
    case 'zakola': put(back, mesh(new T.TorusGeometry(0.55, 0.14, 12, 36, Math.PI * 1.1), M.hair, 'Fringe'), [0, 0.55, 0.02], [-Math.PI / 2, 0, -Math.PI * 0.05], [1.1 * HW, 0.95, 1]); break;
    default: break;
  }

  // ---- czapki
  const hatG = put(head, new T.Group()); hatG.name = 'Hat';
  const hs = cfg.hair === 'afro' && cfg.hat !== 'sluchawki' ? 1.22 : cfg.hair === 'loki' && cfg.hat !== 'sluchawki' ? 1.1 : 1;
  if (hs !== 1) { hatG.scale.setScalar(hs); hatG.position.y = cfg.hair === 'afro' ? 0.02 : -0.02; }
  switch (cfg.hat) {
    case 'beanie': put(hatG, mesh(new T.SphereGeometry(0.64, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2.3), M.hat, 'Beanie'), [0, 0.6, 0], null, [1.12 * HW, 1.05, 1]);
      put(hatG, mesh(new T.TorusGeometry(0.62, 0.07, 10, 40), M.hatDark, 'BeanieRim'), [0, 0.84, 0], [Math.PI / 2, 0, 0], [1.12 * HW, 1, 1]);
      put(hatG, mesh(S(0.14, 16, 12), M.white, 'Pompom'), [0, 1.27, 0]); break;
    case 'daszek': put(hatG, mesh(new T.SphereGeometry(0.64, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2.9), M.hat, 'CapDome'), [0, 0.62, 0], null, [1.12 * HW, 0.98, 1.02]);
      put(hatG, mesh(new T.CylinderGeometry(0.5, 0.5, 0.04, 32, 1, false, -Math.PI / 2, Math.PI), M.hatDark, 'CapBrim'), [0, 0.86, 0.3], [0.12, 0, 0], [1.05 * HW, 1, 1.0]);
      put(hatG, mesh(S(0.05, 10, 8), M.hatDark, 'CapButton'), [0, 1.22, 0]); break;
    case 'cylinder': put(hatG, mesh(new T.CylinderGeometry(0.66, 0.66, 0.04, 40), M.hat, 'Brim'), [0, 0.98, 0], [0.08, 0, 0], [1.1 * HW, 1, 1]);
      put(hatG, mesh(new T.CylinderGeometry(0.38, 0.36, 0.62, 32), M.hat, 'Crown'), [0, 1.3, -0.02], [0.08, 0, 0]);
      put(hatG, mesh(new T.CylinderGeometry(0.39, 0.37, 0.1, 32), M.acc, 'Band'), [0, 1.06, -0.01], [0.08, 0, 0]); break;
    case 'korona': put(hatG, mesh(new T.CylinderGeometry(0.4, 0.36, 0.22, 32, 1, true), mat(0xffc21a, { roughness: 0.3, metalness: 0.6, side: 2 }), 'CrownBand'), [0, 1.12, 0]);
      for (let i = 0; i < 7; i++) { const t = (i / 7) * Math.PI * 2; put(hatG, mesh(new T.ConeGeometry(0.07, 0.2, 8), M.gold, 'CrownPoint'), [Math.sin(t) * 0.38, 1.32, Math.cos(t) * 0.38]);
        put(hatG, mesh(S(0.035, 10, 8), mat([0xe6233b, 0x2b6fd6, 0x18c070][i % 3], { roughness: 0.2 }), 'Gem'), [Math.sin(t) * 0.4, 1.12, Math.cos(t) * 0.4]); } break;
    case 'sluchawki': { const k = cfg.hair === 'afro' ? 1.32 : cfg.hair === 'loki' ? 1.12 : 1;
      put(hatG, mesh(new T.TorusGeometry(0.7 * k, 0.05, 8, 40, Math.PI), M.hat, 'Headband'), [0, 0.52, 0], null, [1.02 * HW, 1, 1]);
      for (const s of [-1, 1]) { put(hatG, mesh(new T.CylinderGeometry(0.17, 0.17, 0.14, 24), M.hat, 'EarCup'), [0.7 * HW * s * k, 0.5, 0.02], [0, 0, Math.PI / 2]);
        put(hatG, mesh(new T.CylinderGeometry(0.12, 0.12, 0.15, 20), M.black, 'EarPad'), [0.66 * HW * s * k, 0.5, 0.02], [0, 0, Math.PI / 2]); } break; }
    case 'impreza': { const c = put(hatG, mesh(new T.ConeGeometry(0.3, 0.65, 28), M.hat, 'PartyHat'), [0.12, 1.33, 0], [0, 0, -0.22]);
      put(c, mesh(S(0.08, 12, 8), M.white, 'PartyPom'), [0, 0.34, 0]);
      for (let i = 0; i < 3; i++) put(c, mesh(new T.CylinderGeometry(0.255 - i * 0.075, 0.27 - i * 0.075, 0.05, 28), M.white, 'PartyStripe'), [0, -0.22 + i * 0.17, 0]); break; }
  }
  if (cfg.hat !== 'brak' && cfg.hat !== 'sluchawki') top.visible = false;
  if (!top.visible) hairG.remove(top);

  // ---- pulpit
  const podium = put(root, new T.Group(), [0, 0, 0.8]); podium.name = 'Podium';
  const pb = put(podium, mesh(new T.BoxGeometry(1.5, 0.85, 0.9), M.pod, 'PodiumBody'), [0, 0.425, 0]); pb.receiveShadow = false;
  put(podium, mesh(new T.BoxGeometry(1.62, 0.08, 1.0), M.podTop, 'PodiumTop'), [0, 0.88, 0]);
  put(podium, mesh(new T.BoxGeometry(1.64, 0.035, 1.02), M.glow, 'PodiumGlow'), [0, 0.835, 0]);
  put(podium, mesh(new T.BoxGeometry(1.6, 0.08, 1.0), M.podDark, 'PodiumBase'), [0, 0.04, 0]);
  put(podium, mesh(new T.BoxGeometry(1.2, 0.3, 0.03), M.plate, 'NamePlate'), [0, 0.55, 0.46]);
  put(podium, mesh(new T.BoxGeometry(1.5, 0.05, 0.02), M.glow, 'PodiumStripe'), [0, 0.25, 0.455]);
  put(podium, mesh(new T.CylinderGeometry(0.2, 0.22, 0.06, 24), M.black, 'BuzzerBase'), [-0.38, 0.95, -0.12]);
  put(podium, mesh(new T.SphereGeometry(0.17, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), M.btn, 'Buzzer'), [-0.38, 0.97, -0.12]);

  return { root, character, podium, clips: makeClips(T, cfg.cheer), config: cfg };
}

export function makeClips(T, cheer = 'rece') {
  const q4 = (x, y, z) => new T.Quaternion().setFromEuler(new T.Euler(x, y, z)).toArray();
  const V = (n, t, v) => new T.VectorKeyframeTrack(n, t, v.flat());
  const Q = (n, t, v) => new T.QuaternionKeyframeTrack(n, t, v.map((e) => q4(...e)).flat());
  const rR = [-0.75, 0, -0.12], rL = [-0.75, 0, 0.12], rE = [-0.55, 0, 0];
  const open = [1.3, 1.5, 1], idleM = [1, 0.55, 1];
  const blink = [[1, 1, 1], [1, 1, 1], [1, 0.08, 1], [1, 1, 1], [1, 1, 1]];
  const idle = new T.AnimationClip('Idle', 4, [
    V('Body.position', [0, 1, 2, 3, 4], [[0, 0, 0], [0, 0.025, 0], [0, 0, 0], [0, 0.025, 0], [0, 0, 0]]),
    Q('Head.quaternion', [0, 1, 2, 3, 4], [[0, 0, 0], [0.03, 0.12, 0.05], [0, 0, 0], [0.03, -0.12, -0.05], [0, 0, 0]]),
    V('EyeL.scale', [0, 1.6, 1.68, 1.76, 4], blink), V('EyeR.scale', [0, 1.6, 1.68, 1.76, 4], blink),
    V('Mouth.scale', [0, 4], [idleM, idleM]),
  ]);
  const tt = [0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.9, 1.05, 1.2];
  const talk = new T.AnimationClip('Talk', 1.2, [
    V('Mouth.scale', tt, [0.45, 1.2, 0.5, 1.0, 0.4, 1.3, 0.6, 0.9, 0.45].map((v) => [1, v, 1])),
    Q('Head.quaternion', [0, 0.3, 0.6, 0.9, 1.2], [[0, 0, 0], [0.06, 0.05, 0.03], [-0.02, 0, 0], [0.06, -0.05, -0.03], [0, 0, 0]]),
  ]);
  const buzz = new T.AnimationClip('Buzz', 1.0, [
    Q('ArmR.quaternion', [0, 0.25, 0.4, 0.75, 1.0], [rR, [-1.9, 0, -0.35], [-0.55, 0, -0.05], [-0.55, 0, -0.05], rR]),
    Q('ElbowR.quaternion', [0, 0.25, 0.4, 0.75, 1.0], [rE, [-0.3, 0, 0], [-0.25, 0, 0], [-0.25, 0, 0], rE]),
    V('Buzzer.scale', [0, 0.38, 0.42, 0.75, 0.85], [[1, 1, 1], [1, 1, 1], [1.08, 0.45, 1.08], [1.08, 0.45, 1.08], [1, 1, 1]]),
    V('Body.position', [0, 0.25, 0.42, 1.0], [[0, 0, 0], [0, 0.06, 0.02], [0, -0.03, 0.04], [0, 0, 0]]),
    V('Mouth.scale', [0, 0.3, 0.9, 1.0], [idleM, [1.1, 1.4, 1], [1.1, 1.4, 1], idleM]),
  ]);
  const sad = new T.AnimationClip('Sad', 2.0, [
    Q('Head.quaternion', [0, 0.4, 1.0, 1.6, 2.0], [[0, 0, 0], [0.32, 0, 0.06], [0.36, 0, -0.06], [0.32, 0, 0.06], [0, 0, 0]]),
    V('Body.position', [0, 0.4, 1.6, 2.0], [[0, 0, 0], [0, -0.08, 0], [0, -0.08, 0], [0, 0, 0]]),
    Q('Mouth.quaternion', [0, 0.3, 1.7, 2.0], [[-0.15, 0, 0], [-0.15, 0, Math.PI], [-0.15, 0, Math.PI], [-0.15, 0, 0]]),
    V('Mouth.scale', [0, 0.3, 1.7, 2.0], [idleM, [0.8, 0.4, 1], [0.8, 0.4, 1], idleM]),
  ]);
  const C = {
    rece: () => new T.AnimationClip('Cheer', 1.6, [
      Q('ArmR.quaternion', [0, 0.3, 0.8, 1.3, 1.6], [rR, [0, 0, -2.6], [0, 0, -2.2], [0, 0, -2.6], rR]),
      Q('ArmL.quaternion', [0, 0.3, 0.8, 1.3, 1.6], [rL, [0, 0, 2.6], [0, 0, 2.2], [0, 0, 2.6], rL]),
      Q('ElbowR.quaternion', [0, 0.3, 1.3, 1.6], [rE, [0, 0, 0], [0, 0, 0], rE]),
      Q('ElbowL.quaternion', [0, 0.3, 1.3, 1.6], [rE, [0, 0, 0], [0, 0, 0], rE]),
      V('Body.position', [0, 0.4, 0.8, 1.2, 1.6], [[0, 0, 0], [0, 0.14, 0], [0, 0, 0], [0, 0.14, 0], [0, 0, 0]]),
      V('Mouth.scale', [0, 0.3, 1.3, 1.6], [idleM, open, open, idleM])]),
    piesc: () => { const t = [0, 0.25, 0.45, 0.65, 0.85, 1.05, 1.25, 1.6];
      return new T.AnimationClip('Cheer', 1.6, [
        Q('ArmR.quaternion', t, [rR, [-2.6, 0, -0.3], [-2.0, 0, -0.3], [-2.7, 0, -0.3], [-2.0, 0, -0.3], [-2.7, 0, -0.3], [-2.2, 0, -0.3], rR]),
        Q('ElbowR.quaternion', t, [rE, [-1.3, 0, 0], [-1.6, 0, 0], [-1.1, 0, 0], [-1.6, 0, 0], [-1.1, 0, 0], [-1.3, 0, 0], rE]),
        V('Body.position', t, [[0, 0, 0], [0, 0.05, 0], [0, 0.0, 0], [0, 0.08, 0], [0, 0, 0], [0, 0.08, 0], [0, 0.03, 0], [0, 0, 0]]),
        Q('Head.quaternion', [0, 0.3, 1.3, 1.6], [[0, 0, 0], [-0.2, 0, 0], [-0.2, 0, 0], [0, 0, 0]]),
        V('Mouth.scale', [0, 0.25, 1.3, 1.6], [idleM, open, open, idleM])]); },
    taniec: () => { const t = [0, 0.4, 0.8, 1.2, 1.6];
      return new T.AnimationClip('Cheer', 1.6, [
        Q('Body.quaternion', t, [[0, 0, 0], [0, 0.2, 0.16], [0, 0, 0], [0, -0.2, -0.16], [0, 0, 0]]),
        Q('Head.quaternion', t, [[0, 0, 0], [0, -0.1, -0.22], [0, 0, 0], [0, 0.1, 0.22], [0, 0, 0]]),
        Q('ArmR.quaternion', t, [rR, [0, 0, -2.4], [-0.9, 0, -0.5], [-0.9, 0, -0.5], rR]),
        Q('ArmL.quaternion', t, [rL, [-0.9, 0, 0.5], [-0.9, 0, 0.5], [0, 0, 2.4], rL]),
        Q('ElbowR.quaternion', t, [rE, [0, 0, -0.4], [-1.2, 0, 0], [-1.2, 0, 0], rE]),
        Q('ElbowL.quaternion', t, [rE, [-1.2, 0, 0], [-1.2, 0, 0], [0, 0, 0.4], rE]),
        V('Body.position', [0, 0.2, 0.4, 0.6, 0.8, 1.0, 1.2, 1.4, 1.6], [[0, 0, 0], [0, 0.08, 0], [0, 0, 0], [0, 0.08, 0], [0, 0, 0], [0, 0.08, 0], [0, 0, 0], [0, 0.08, 0], [0, 0, 0]]),
        V('Mouth.scale', [0, 0.3, 1.3, 1.6], [idleM, open, open, idleM])]); },
    oklaski: () => { const t = [0, 0.2, 0.35, 0.5, 0.65, 0.8, 0.95, 1.1, 1.25, 1.6], cl = [-1.25, 0, 0.5], op = [-1.25, 0, 0.05];
      const L = [rL, op, cl, op, cl, op, cl, op, cl, rL], R = L.map((e) => [e[0], e[1], -e[2]]);
      return new T.AnimationClip('Cheer', 1.6, [
        Q('ArmL.quaternion', t, L.map((e, i) => (i === 0 || i === 9 ? rL : [e[0], 0, -e[2]]))),
        Q('ArmR.quaternion', t, R.map((e, i) => (i === 0 || i === 9 ? rR : [e[0], 0, -e[2]]))),
        Q('ElbowL.quaternion', [0, 0.2, 1.25, 1.6], [rE, [-0.75, 0, 0], [-0.75, 0, 0], rE]),
        Q('ElbowR.quaternion', [0, 0.2, 1.25, 1.6], [rE, [-0.75, 0, 0], [-0.75, 0, 0], rE]),
        V('Body.position', [0, 0.35, 0.65, 0.95, 1.25, 1.6], [[0, 0, 0], [0, 0.04, 0], [0, 0, 0], [0, 0.04, 0], [0, 0, 0], [0, 0, 0]]),
        V('Mouth.scale', [0, 0.2, 1.3, 1.6], [idleM, open, open, idleM])]); },
    obrot: () => { const t = [0, 0.3, 0.55, 0.8, 1.05, 1.3, 1.6];
      return new T.AnimationClip('Cheer', 1.6, [
        Q('Character.quaternion', t, [[0, 0, 0], [0, 0, 0], [0, 2.09, 0], [0, 4.19, 0], [0, 6.2832, 0], [0, 6.2832, 0], [0, 6.2832, 0]]),
        V('Character.position', t, [[0, 0, 0], [0, -0.05, 0], [0, 0.35, 0], [0, 0.45, 0], [0, 0.2, 0], [0, 0, 0], [0, 0, 0]]),
        Q('ArmR.quaternion', [0, 0.3, 1.3, 1.6], [rR, [0, 0, -2.6], [0, 0, -2.6], rR]),
        Q('ArmL.quaternion', [0, 0.3, 1.3, 1.6], [rL, [0, 0, 2.6], [0, 0, 2.6], rL]),
        Q('ElbowR.quaternion', [0, 0.3, 1.3, 1.6], [rE, [0, 0, 0], [0, 0, 0], rE]),
        Q('ElbowL.quaternion', [0, 0.3, 1.3, 1.6], [rE, [0, 0, 0], [0, 0, 0], rE]),
        V('Mouth.scale', [0, 0.3, 1.3, 1.6], [idleM, open, open, idleM])]); },
    machanie: () => { const t = [0, 0.3, 0.5, 0.7, 0.9, 1.1, 1.3, 1.6];
      return new T.AnimationClip('Cheer', 1.6, [
        Q('ArmR.quaternion', t, [rR, [0, 0, -2.3], [0, 0, -2.3], [0, 0, -2.3], [0, 0, -2.3], [0, 0, -2.3], [0, 0, -2.3], rR]),
        Q('ElbowR.quaternion', t, [rE, [0, 0, 0.5], [0, 0, -0.5], [0, 0, 0.5], [0, 0, -0.5], [0, 0, 0.5], [0, 0, -0.3], rE]),
        Q('Head.quaternion', [0, 0.3, 1.3, 1.6], [[0, 0, 0], [0, 0.1, 0.12], [0, 0.1, 0.12], [0, 0, 0]]),
        V('Body.position', [0, 0.5, 0.9, 1.3, 1.6], [[0, 0, 0], [0, 0.05, 0], [0, 0, 0], [0, 0.05, 0], [0, 0, 0]]),
        V('Mouth.scale', [0, 0.3, 1.3, 1.6], [idleM, open, open, idleM])]); },
  };
  return [idle, talk, buzz, (C[cheer] || C.rece)(), sad];
}
