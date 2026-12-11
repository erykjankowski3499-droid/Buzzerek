// Buzz online – serwer gry: pokoje z kodem, ekran TV i telefony jako kontrolery.
const express = require('express');
const compression = require('compression');
const http = require('http');
const path = require('path');
const fs = require('fs');
const os = require('os');
const crypto = require('crypto');
const QRCode = require('qrcode');
const { Server } = require('socket.io');
// Własna baza + pytania przerobione z PolQA (tools/polqa, licencja CC BY-SA 4.0).
const QUESTIONS = [...require('./questions.json'), ...require('./questions-polqa.json')];

const PORT = process.env.PORT || 3000;
const MAX_PLAYERS = 10;
const PRESET_COUNT = 10;      // gotowe postacie w public/postac.js
// Wygląd z kreatora (public/look.js): numer gotowej postaci + zmienione cechy.
const LOOK_STYLE = ['hair', 'hat', 'eyes', 'mouth', 'outfit', 'acc', 'glasses', 'facial', 'cheer'];
const LOOK_COLOR = ['skin', 'hairC', 'hatC', 'eyeC', 'mouthC', 'outfitC', 'accC'];
const LOOK_SIZE = ['wide', 'headW'];
const COLORS = ['#ffd12a', '#ff7eb0', '#6fd3ff', '#b6f36a', '#ff9f43', '#c49bff', '#4de3c1', '#ff6b6b', '#f5f5f5', '#5b8cff'];
const BETS = [100, 250, 500, 1000];
const STEAL = 300, THIEF_MISS = 150;   // Złodziej: kradzież i kara za złą odpowiedź (żeby zgadywanie w ciemno się nie opłacało)
const CAKE_OK = 300, CAKE_HIT = 200;   // Tortownica: za dobrą odpowiedź i kara za trafienie tortem
const LADDER = 10;            // tyle szczebli trzeba pokonać w finale
const FINAL_START = [2, 1, 0]; // przewaga za miejsce po rundach
const ROUNDS = [
  // diff: trudność kolejnych pytań rundy (1 łatwe, 2 średnie, 3 trudne) – rośnie z każdą rundą.
  { type: 'fast', name: 'Szybkie palce', count: 4, time: 15, diff: [1, 1, 1, 2],
    desc: 'Pytanie dla wszystkich. Liczy się dobra odpowiedź i czas – im szybciej, tym więcej punktów.' },
  { type: 'buzz', name: 'Kto pierwszy, ten lepszy', count: 4, time: 20, diff: [1, 2, 2, 2],
    desc: 'Odpowiedzi pojawiają się literka po literce. Wciśnij czerwony, gdy znasz odpowiedź – pisanie staje i odpowiadasz z tym, co widać. Dobrze: +500, źle: −250 i szansę ma następny.' },
  { type: 'cake', name: 'Tortownica', count: 4, time: 20, diff: [2, 2, 2, 3],
    desc: `Pytanie dla wszystkich, jedna próba. Dobrze: +${CAKE_OK}. Najszybszy z dobrą odpowiedzią rzuca tortem: celownik skacze po graczach, a rzut to czerwony przycisk – uwaga, można trafić siebie! Trafiony traci ${CAKE_HIT} pkt, a przy następnym pytaniu musi najpierw zetrzeć krem z ekranu telefonu.` },
  { type: 'bet', name: 'Zakłady', count: 4, time: 15, diff: [2, 2, 3, 3],
    desc: 'Najpierw widzisz tylko kategorię. Postaw 100, 250, 500 albo 1000 punktów. Dobrze – wygrywasz stawkę, źle – ją tracisz.' },
  { type: 'thief', name: 'Złodziej', count: 4, time: 20, diff: [2, 3, 2, 3],
    desc: `Kto pierwszy dobrze odpowie, kradnie ${STEAL} punktów wybranemu graczowi. Masz jedną szansę na pytanie, a zła odpowiedź kosztuje ${THIEF_MISS} pkt.` },
  { type: 'final', name: 'Wielki finał', count: 20, time: 15,
    diff: Array.from({ length: 20 }, (_, i) => (i < 2 || i % 3 === 0 ? 2 : 3)),
    desc: `Trójka najlepszych wspina się na szczyt. Najszybsza dobra odpowiedź: 2 szczeble w górę, dobra: 1, zła: 1 w dół. Kto pierwszy dotrze na ${LADDER}. szczebel, wygrywa!` }
];
// Ustawienia gry wybierane w poczekalni: długość i zestaw rund.
const LENGTHS = {
  short: { name: 'Krótka', count: 3, final: 12 },
  normal: { name: 'Normalna', count: 4, final: 20 },
  long: { name: 'Długa', count: 6, final: 20 }
};
const DEFAULT_SET = { len: 'normal', off: [] };
// Plan gry: wybrane rundy z liczbą pytań i trudnością każdego pytania.
function buildPlan(set) {
  const L = LENGTHS[set.len] || LENGTHS.normal;
  const rounds = ROUNDS.filter(r => !set.off.includes(r.type)).map(r => {
    const count = r.type === 'final' ? L.final : L.count;
    const diff = Array.from({ length: count }, (_, k) => r.type === 'final' ? r.diff[k] : r.diff[Math.floor(k * r.diff.length / count)]);
    return { ...r, count, diff };
  });
  const starts = rounds.reduce((a, r, k) => (a.push(k ? a[k - 1] + rounds[k - 1].count : 0), a), []);
  // przybliżony czas: pytanie z odpowiedziami ~25 s, finał zwykle kończy się po ~10 pytaniach
  const secs = rounds.reduce((s, r) => s + 7 + (r.type === 'final' ? 25 + Math.min(r.count, 10) * 24 : r.count * (r.type === 'bet' ? 34 : 25)), 0);
  return { rounds, starts, minutes: Math.max(1, Math.round(secs / 60)) };
}
const level = q => q.d || 2;
const ALL_ROUNDS = ROUNDS.map(r => ({ type: r.type, name: r.name }));
const LENGTH_LIST = Object.entries(LENGTHS).map(([id, l]) => ({ id, name: l.name, count: l.count }));
const roundIdx = (room, i) => { let r = 0; room.plan.starts.forEach((s, k) => { if (i >= s) r = k; }); return r; };

const app = express();
const server = http.createServer(app);
const io = new Server(server, { pingInterval: 10000, pingTimeout: 8000 });

app.use(compression());
app.use(express.static(path.join(__dirname, 'public')));
app.use('/vendor/three', express.static(path.join(__dirname, 'node_modules', 'three', 'build'), { maxAge: '7d' }));
app.use('/vendor/three-addons', express.static(path.join(__dirname, 'node_modules', 'three', 'examples', 'jsm'), { maxAge: '7d' }));
app.get('/tv', (req, res) => res.sendFile(path.join(__dirname, 'public', 'tv.html')));
app.get('/play', (req, res) => res.sendFile(path.join(__dirname, 'public', 'play.html')));
app.get('/health', (req, res) => res.send('ok'));
app.get('/qr.svg', async (req, res) => {
  try {
    const text = String(req.query.t || '').slice(0, 300);
    const svg = await QRCode.toString(text, { type: 'svg', margin: 1, color: { dark: '#061a2e', light: '#ffffff' } });
    res.type('image/svg+xml').send(svg);
  } catch (e) { res.status(400).end(); }
});
// Adres w sieci lokalnej – potrzebny, gdy TV otwiera grę przez localhost na laptopie.
app.get('/info', (req, res) => {
  const ips = [];
  for (const list of Object.values(os.networkInterfaces()))
    for (const n of list || []) if (n.family === 'IPv4' && !n.internal) ips.push(n.address);
  res.json({ ips, port: PORT });
});

/* ---------- pokoje ---------- */
const rooms = new Map();
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
const rid = () => crypto.randomBytes(8).toString('hex');
function newCode() {
  const L = 'ABCDEFGHJKLMNPRSTUWXYZ';
  let c;
  do c = Array.from({ length: 4 }, () => L[Math.random() * L.length | 0]).join(''); while (rooms.has(c));
  return c;
}
function createRoom() {
  const room = {
    code: newCode(), hostToken: rid(), players: new Map(), phase: 'lobby', seen: new Map(),
    timers: [], holdTimer: null, lastActive: Date.now(), i: 0, finalists: [], winner: null, fans: [], ranking: [],
    set: { ...DEFAULT_SET, off: [] }
  };
  room.plan = buildPlan(room.set);
  resetQ(room);   // puste odpowiedzi itd. – rozłączenie w poczekalni nie może trafić na brakujące pola
  rooms.set(room.code, room);
  return room;
}
const T = (room, fn, ms) => room.timers.push(setTimeout(() => { try { fn(); } catch (e) { console.error(e); } }, ms));
function clearT(room) { room.timers.forEach(clearTimeout); room.timers = []; clearTimeout(room.holdTimer); room.holdTimer = null; }
const list = room => [...room.players.values()];
const online = room => list(room).filter(p => p.connected);
const isFinalist = (room, id) => room.finalists.includes(id);

function publicState(room) {
  const r = room.r, q = room.q, ph = room.phase;
  const rev = ph === 'reveal' || ph === 'steal' || ph === 'aim';
  let label = '';
  if (r) {
    const ri = room.plan.rounds.indexOf(r);
    label = r.type === 'final' ? `Pytanie finałowe ${room.i - room.plan.starts[ri] + 1}` : `Pytanie ${room.i - room.plan.starts[ri] + 1}/${r.count}`;
  }
  const showQ = q && (ph === 'q' || rev);
  return {
    code: room.code, phase: ph, serverNow: Date.now(),
    round: r ? { type: r.type, name: r.name, desc: r.desc, time: r.time, no: room.plan.rounds.indexOf(r) + 1 } : null, label,
    endAt: room.endAt || 0, holdEnd: room.holdEnd || 0,
    // Kto pierwszy: postęp pisania (ms pisania przed pauzą + początek bieżącego odcinka, czas serwera)
    type: room.rv && ph === 'q' ? { acc: room.rv.acc, run: room.rv.run, cps: BUZZ_CPS, from: BUZZ_READ, total: room.qTotal, left: room.qLeft } : null,
    category: q && r && r.type === 'bet' ? q.k : null,
    diff: q && r ? level(q) : null,
    question: showQ ? { q: q.q, a: q.a, c: rev ? q.c : null, k: q.k, d: level(q) } : null,
    players: list(room).map(p => ({
      id: p.id, name: p.name, color: p.color, look: p.look, score: p.score, connected: p.connected,
      step: p.step, fpick: ph === 'end' ? p.fpick : null, picked: !!p.fpick,
      answered: !!(room.ans && room.ans[p.id]),
      ans: rev && room.ans && room.ans[p.id] ? room.ans[p.id].a : null,
      bet: room.bets && room.bets[p.id] !== undefined ? (rev ? room.bets[p.id] : true) : null,
      gain: (room.gain && room.gain[p.id]) || 0,
      // krem z tortu: widać go od trafienia do końca następnego pytania; ścierać można dopiero w tym pytaniu
      cream: p.cream > 0 && (p.creamQ === room.i || p.creamQ === room.i + 1) ? p.cream : 0,
      creamLock: p.creamQ === room.i + 1
    })),
    vip: list(room)[0] ? list(room)[0].id : null,
    holder: room.holder || null, out: room.out ? [...room.out] : [],
    thief: room.thief || null, victim: room.victim || null, fastest: room.fastest || null,
    thrower: room.thrower || null, target: room.target || null, aim: ph === 'aim' ? room.aim : null, cake: CAKE_HIT, rounds: room.plan.rounds.length,
    settings: { len: room.set.len, off: room.set.off, minutes: buildPlan(room.set).minutes, questions: buildPlan(room.set).rounds.reduce((s, r) => s + r.count, 0) },
    allRounds: ALL_ROUNDS, lengths: LENGTH_LIST,
    finalists: room.finalists, winner: room.winner, fans: ph === 'end' ? room.fans : [],
    ranking: ph === 'end' ? room.ranking : [], ladder: LADDER, bets: BETS, steal: STEAL, thiefMiss: THIEF_MISS
  };
}
function broadcast(room) { room.lastActive = Date.now(); io.to(room.code).emit('state', publicState(room)); }

/* ---------- przebieg gry ---------- */
// Losowa kolejność odpowiedzi, żeby poprawna nie stała zawsze na tym samym kolorze.
// Odpowiedzi liczbowe z tą samą jednostką (lata, ilości, „3,05 m”) zostają w kolejności rosnącej.
const NUM = /^(\d[\d\s.,]*?)\s*(\D.*)?$/;
function mixAnswers(q) {
  const m = q.a.map(x => NUM.exec(x.trim()));
  if (m.every(Boolean) && new Set(m.map(x => (x[2] || '').trim())).size === 1) return q;
  const a = shuffle(q.a);
  return { ...q, a, c: a.indexOf(q.a[q.c]) };
}
/* Historia pytań. Każde pytanie ma stały identyfikator (skrót treści), więc historia
   przetrwa dopisywanie pytań. Pamiętają ją: serwer (wszystkie pokoje, plik HISTORY_FILE)
   oraz przeglądarka TV (localStorage), która wysyła ją przy zakładaniu pokoju –
   dzięki temu nowa gra, nowy pokój czy restart serwera nie zaczynają od tych samych pytań. */
const QID = QUESTIONS.map(q => crypto.createHash('sha1').update(q.q).digest('hex').slice(0, 10));
const HISTORY_FILE = process.env.HISTORY_FILE || path.join(__dirname, '.history.json');
const seenGlobal = new Map(); // qid -> kiedy ostatnio padło (ms)
try { for (const [id, t] of Object.entries(JSON.parse(fs.readFileSync(HISTORY_FILE, 'utf8')))) seenGlobal.set(id, +t || 0); } catch (e) {}
let saveTimer = null;
function saveHistory() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => fs.writeFile(HISTORY_FILE, JSON.stringify(Object.fromEntries(seenGlobal)), () => {}), 2000);
}
// Lista od TV: od najstarszego do najnowszego. Zamieniamy ją na „czasy” starsze od każdego wpisu serwera.
function tvHistory(list) {
  const m = new Map();
  if (Array.isArray(list)) list.slice(-3000).forEach((id, k) => { if (typeof id === 'string') m.set(id.slice(0, 10), k + 1); });
  return m;
}
// Pytania na całą grę według planu trudności. Najpierw te, które nigdy nie padły,
// potem najdawniej użyte (w obrębie nich kolejność losowa); kategorie nie powtarzają się obok siebie.
function pickQuestions(room) {
  const last = i => Math.max(seenGlobal.get(QID[i]) || 0, room.seen.get(QID[i]) || 0);
  const pools = [1, 2, 3].map(d => {
    const p = shuffle(QUESTIONS.map((q, i) => i).filter(i => level(QUESTIONS[i]) === d));
    const t = new Map(p.map(i => [i, last(i)]));
    return p.sort((a, b) => t.get(a) - t.get(b)); // sortowanie stabilne – remisy zostają wymieszane
  });
  const recent = [], now = Date.now();
  return room.plan.rounds.flatMap(r => r.diff).map(d => {
    const order = d === 1 ? [1, 2, 3] : d === 2 ? [2, 3, 1] : [3, 2, 1];
    const pool = pools[order.find(x => pools[x - 1].length) - 1];
    const at = Math.max(0, pool.slice(0, 40).findIndex(i => !recent.includes(QUESTIONS[i].k)));
    const [i] = pool.splice(at, 1);
    recent.push(QUESTIONS[i].k); if (recent.length > 3) recent.shift();
    seenGlobal.set(QID[i], now); room.seen.set(QID[i], now);
    return { ...mixAnswers(QUESTIONS[i]), id: QID[i] };
  });
}
function startGame(room) {
  clearT(room);
  room.plan = buildPlan(room.set);
  room.qs = pickQuestions(room);
  saveHistory();
  io.to(room.code).emit('history:add', room.qs.map(q => q.id)); // TV dopisuje do swojej historii
  room.i = 0; room.finalists = []; room.winner = null; room.fans = []; room.ranking = [];
  for (const p of room.players.values()) { p.score = 0; p.step = 0; p.fpick = null; p.cream = 0; p.creamQ = -1; }
  nextQ(room);
}
function resetQ(room) {
  room.ans = {}; room.gain = {}; room.out = new Set(); room.bets = {};
  room.rv = null; room.qTotal = 0; room.qLeft = 0;
  room.holder = null; room.thief = null; room.victim = null; room.fastest = null;
  room.thrower = null; room.target = null; room.aim = null;
  room.endAt = 0; room.holdEnd = 0;
}
function nextQ(room) {
  clearT(room);
  if (room.i >= room.qs.length || room.winner) return endGame(room);
  const ri = roundIdx(room, room.i);
  room.r = room.plan.rounds[ri]; room.q = room.qs[room.i];
  resetQ(room);
  if (room.plan.starts[ri] === room.i) {
    if (room.r.type === 'final') return announceFinal(room);
    room.phase = 'intro'; broadcast(room);
    T(room, () => begin(room), 5000);
  } else begin(room);
}
function begin(room) {
  if (room.r.type === 'bet') {
    room.phase = 'bet'; room.endAt = Date.now() + 10000;
    T(room, () => startQ(room), 10000);
    return broadcast(room);
  }
  startQ(room);
}
function startQ(room) {
  clearT(room);
  if (room.r.type === 'buzz') return startBuzzQ(room);
  room.phase = 'q'; room.endAt = Date.now() + room.r.time * 1000;
  T(room, () => reveal(room), room.r.time * 1000);
  broadcast(room);
}
// Kto pierwszy: pytanie widać od razu w całości, a odpowiedzi pojawiają się literka po literce
// (po krótkiej chwili na przeczytanie pytania). Buzzer zatrzymuje pisanie i zegar – odpowiadasz z tym, co już widać.
const BUZZ_CPS = 16, BUZZ_READ = 24, BUZZ_AFTER = 8000;   // BUZZ_READ: jednostki pisania (1,5 s) przed pierwszą odpowiedzią
const typeUnits = q => BUZZ_READ + q.a.reduce((s, a) => s + a.length + 6, 0);
function startBuzzQ(room) {
  const now = Date.now();
  room.phase = 'q';
  room.rv = { acc: 0, run: now };
  room.qTotal = Math.round(typeUnits(room.q) / BUZZ_CPS * 1000) + BUZZ_AFTER;
  room.endAt = now + room.qTotal;
  T(room, () => reveal(room), room.qTotal);
  broadcast(room);
}
// Finał: trójka z największą liczbą punktów; reszta obstawia zwycięzcę.
function announceFinal(room) {
  const rk = list(room).sort((a, b) => b.score - a.score);
  const conn = rk.filter(p => p.connected);
  const pick = (conn.length >= Math.min(3, rk.length) ? conn : rk).slice(0, 3);
  room.finalists = pick.map(p => p.id);
  for (const p of list(room)) { p.step = 0; p.fpick = null; }
  pick.forEach((p, k) => { p.step = FINAL_START[k]; });
  const fansCount = list(room).length - pick.length;
  const ms = fansCount ? 15000 : 8000;
  room.phase = 'finalists'; room.endAt = Date.now() + ms;
  broadcast(room);
  T(room, () => {
    room.phase = 'intro'; room.endAt = 0; broadcast(room);
    T(room, () => begin(room), 6000);
  }, ms);
}
// Gracze, od których czekamy na ruch w tej chwili.
function waitingFor(room) {
  const t = room.r && room.r.type;
  return online(room).filter(p => (t !== 'final' || isFinalist(room, p.id)) && !room.out.has(p.id));
}
function checkDone(room) {
  if (room.phase !== 'q' && room.phase !== 'bet') return;
  const w = waitingFor(room);
  if (room.phase === 'bet') {
    if (w.length && w.every(p => room.bets[p.id] !== undefined)) { clearT(room); T(room, () => startQ(room), 900); }
    return;
  }
  if (room.phase !== 'q') return;
  const t = room.r.type;
  if (t === 'buzz') { if (!room.holder && w.length === 0) reveal(room); return; }
  if (w.every(p => room.ans[p.id])) reveal(room);
}
function answerAll(room, p, k) {
  if (room.ans[p.id]) return;
  if (room.r.type === 'final' && !isFinalist(room, p.id)) return;
  room.ans[p.id] = { a: k, t: Date.now() - (room.endAt - room.r.time * 1000) };
  broadcast(room);
  checkDone(room);
}
function buzzIn(room, p) {
  if (room.holder || room.out.has(p.id)) return;
  const now = Date.now();
  // pauza: pisanie i zegar pytania stoją, dopóki gracz odpowiada
  clearT(room);
  room.rv.acc += Math.max(0, now - room.rv.run); room.rv.run = 0;
  room.qLeft = Math.max(1000, room.endAt - now); room.endAt = 0;
  room.holder = p.id; room.holdEnd = now + 6000;
  room.holdTimer = setTimeout(() => answerBuzz(room, p, -1), 6000);
  broadcast(room);
}
function answerBuzz(room, p, k) {
  if (room.phase !== 'q' || room.holder !== p.id) return;
  clearTimeout(room.holdTimer); room.holdTimer = null;
  room.ans[p.id] = { a: k };
  if (k === room.q.c) { room.gain[p.id] = 500; p.score += 500; return reveal(room); }
  room.gain[p.id] = -250; p.score -= 250; room.out.add(p.id); room.holder = null; room.holdEnd = 0;
  // pisanie i zegar ruszają dalej
  const now = Date.now();
  room.rv.run = now; room.endAt = now + room.qLeft; room.qLeft = 0;
  T(room, () => reveal(room), room.endAt - now);
  broadcast(room);
  checkDone(room);
}
function answerThief(room, p, k) {
  if (room.ans[p.id]) return;
  room.ans[p.id] = { a: k };
  if (k === room.q.c) return startSteal(room, p);
  room.out.add(p.id); room.gain[p.id] = -THIEF_MISS; p.score -= THIEF_MISS;
  broadcast(room);
  checkDone(room);
}
function startSteal(room, p) {
  clearT(room);
  room.thief = p.id;
  const victims = list(room).filter(x => x.id !== p.id);
  if (!victims.length) { room.gain[p.id] = STEAL; p.score += STEAL; return showReveal(room); }
  room.phase = 'steal'; room.endAt = Date.now() + 10000;
  broadcast(room);
  // Złodziej się nie zdecydował – zabieramy najbogatszemu.
  T(room, () => doSteal(room, victims.slice().sort((a, b) => b.score - a.score)[0].id), 10000);
}
function doSteal(room, vid) {
  const th = room.players.get(room.thief), v = room.players.get(vid);
  if (room.phase !== 'steal' || !th || !v || v.id === th.id) return;
  clearT(room);
  v.score -= STEAL; th.score += STEAL;
  room.gain[th.id] = STEAL; room.gain[v.id] = (room.gain[v.id] || 0) - STEAL; room.victim = v.id;
  showReveal(room, 6500);
}
function reveal(room) {
  if (room.phase !== 'q') return;
  clearT(room);
  const r = room.r, c = room.q.c;
  if (r.type === 'fast') {
    for (const [id, x] of Object.entries(room.ans)) {
      if (x.a !== c) continue;
      const g = Math.round(200 + 800 * Math.max(0, 1 - x.t / (r.time * 1000)));
      room.gain[id] = g; const p = room.players.get(id); if (p) p.score += g;
    }
  } else if (r.type === 'bet') {
    for (const p of list(room)) {
      if (room.bets[p.id] === undefined && !p.connected) continue;
      if (room.bets[p.id] === undefined) room.bets[p.id] = BETS[0];
      const stake = room.bets[p.id];
      const g = room.ans[p.id] && room.ans[p.id].a === c ? stake : -stake;
      room.gain[p.id] = g; p.score += g;
    }
  } else if (r.type === 'cake') return revealCake(room);
  else if (r.type === 'final') return revealFinal(room);
  showReveal(room);
}
// Tortownica: dobre odpowiedzi dostają punkty, a najszybsza z nich – tort do rzucenia.
function revealCake(room) {
  const c = room.q.c;
  const good = Object.entries(room.ans).filter(([, x]) => x.a === c).sort((a, b) => a[1].t - b[1].t).map(([id]) => id);
  for (const id of good) { const p = room.players.get(id); if (p) { room.gain[id] = CAKE_OK; p.score += CAKE_OK; } }
  room.thrower = good[0] || null;
  if (!room.thrower) return showReveal(room);
  // Celownik skacze po kolei po wszystkich graczach – także po rzucającym. Rzut: czerwony przycisk.
  const now = Date.now();
  const order = list(room).filter(x => x.connected || x.id === room.thrower).map(x => x.id);
  room.aim = { order, start: Math.random() * order.length | 0, t0: now + AIM_DELAY, step: AIM_STEP };
  room.phase = 'aim'; room.endAt = now + AIM_TIME;
  broadcast(room);
  // Rzucający się nie zdecydował – tort leci tam, gdzie akurat jest celownik.
  T(room, () => doThrow(room, aimAt(room.aim, Date.now())), AIM_TIME);
}
const AIM_STEP = 520, AIM_DELAY = 400, AIM_TIME = 10000;
const aimAt = (a, t) => a.order[(a.start + Math.max(0, Math.floor((t - a.t0) / a.step))) % a.order.length];
// Telefon podaje, kogo widział pod celownikiem; serwer przyjmuje to, jeśli celownik był tam przed chwilą
// (opóźnienie sieci), inaczej liczy się bieżąca pozycja.
function aimTarget(room, claimed) {
  const now = Date.now();
  for (let d = 0; d <= 400; d += 20) if (aimAt(room.aim, now - d) === claimed) return claimed;
  return aimAt(room.aim, now);
}
function doThrow(room, tid) {
  const t = room.players.get(tid);
  if (room.phase !== 'aim' || !t) return;   // można trafić też siebie
  clearT(room);
  room.target = t.id;
  // tort we własną twarz: przepada też premia za dobrą odpowiedź – zostaje sama kara
  if (t.id === room.thrower && room.gain[t.id] > 0) { t.score -= room.gain[t.id]; room.gain[t.id] = 0; }
  t.score -= CAKE_HIT; room.gain[t.id] = (room.gain[t.id] || 0) - CAKE_HIT;
  t.cream = 1; t.creamQ = room.i + 1;
  showReveal(room, 8000);   // dłużej: celownik, lot tortu, trafienie i śmiech studia
}
function revealFinal(room) {
  const c = room.q.c;
  const good = room.finalists.filter(id => room.ans[id] && room.ans[id].a === c).sort((a, b) => room.ans[a].t - room.ans[b].t);
  room.fastest = good[0] || null;
  for (const id of room.finalists) {
    const p = room.players.get(id), x = room.ans[id];
    if (!p || !x) continue;
    const d = x.a !== c ? -1 : id === room.fastest ? 2 : 1;
    const nxt = Math.max(0, Math.min(LADDER, p.step + d));
    room.gain[id] = nxt - p.step; p.step = nxt;
  }
  const top = room.finalists.map(id => room.players.get(id)).filter(p => p && p.step >= LADDER);
  if (top.length) {
    top.sort((a, b) => (room.ans[a.id] ? room.ans[a.id].t : 1e9) - (room.ans[b.id] ? room.ans[b.id].t : 1e9));
    room.winner = top[0].id;
  }
  showReveal(room, room.winner ? 5000 : 6000);
}
function showReveal(room, ms = 5500) {
  room.holder = null; room.phase = 'reveal'; broadcast(room);
  T(room, () => { room.i++; nextQ(room); }, ms);
}
function endGame(room) {
  clearT(room);
  const byScore = (a, b) => b.score - a.score;
  if (room.finalists.length) {
    const fin = room.finalists.map(id => room.players.get(id)).filter(Boolean)
      .sort((a, b) => (b.id === room.winner) - (a.id === room.winner) || b.step - a.step || byScore(a, b));
    if (!room.winner && fin[0]) room.winner = fin[0].id;
    const rest = list(room).filter(p => !isFinalist(room, p.id)).sort(byScore);
    room.ranking = [...fin, ...rest].map(p => p.id);
    room.fans = rest.filter(p => p.fpick && p.fpick === room.winner).map(p => p.id);
  } else {   // gra bez finału: wygrywa najwięcej punktów
    room.ranking = list(room).sort(byScore).map(p => p.id);
    room.winner = room.ranking[0] || null;
  }
  room.phase = 'end'; room.q = null; broadcast(room);
}
function press(room, p, btn) {
  if (!room.r) return;
  const type = room.r.type, ph = room.phase;
  if (btn === 'red') {
    if (ph === 'q' && type === 'buzz') buzzIn(room, p);
    if (ph === 'aim' && room.thrower === p.id) doThrow(room, aimAt(room.aim, Date.now()));
    return;
  }
  const k = Number(btn);
  if (!Number.isInteger(k) || k < 0 || k > 3) return;
  if (ph === 'bet') {
    if (room.bets[p.id] !== undefined) return;
    room.bets[p.id] = BETS[k]; broadcast(room); return checkDone(room);
  }
  if (ph === 'finalists') {
    if (isFinalist(room, p.id) || !room.finalists[k]) return;
    p.fpick = room.finalists[k]; return broadcast(room);
  }
  if (ph !== 'q') return;
  if (type === 'buzz') answerBuzz(room, p, k);
  else if (type === 'thief') answerThief(room, p, k);
  else answerAll(room, p, k);
}
function cleanLook(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const l = {};
  const p = Number(raw.p);
  l.p = Number.isInteger(p) && p >= 0 && p < PRESET_COUNT ? p : 0;
  for (const k of LOOK_STYLE) if (typeof raw[k] === 'string' && /^[a-z]{1,12}$/.test(raw[k])) l[k] = raw[k];
  for (const k of LOOK_COLOR) if (Number.isInteger(raw[k]) && raw[k] >= 0 && raw[k] <= 0xffffff) l[k] = raw[k];
  for (const k of LOOK_SIZE) if (typeof raw[k] === 'number' && raw[k] >= 0.85 && raw[k] <= 1.2) l[k] = Math.round(raw[k] * 100) / 100;
  return l;
}
// Nowy gracz bez zapisanej postaci dostaje gotową, której nikt jeszcze nie ma.
function freePreset(room) {
  const used = new Set(list(room).map(x => x.look && x.look.p));
  const start = Math.random() * PRESET_COUNT | 0;
  for (let s = 0; s < PRESET_COUNT; s++) { const k = (start + s) % PRESET_COUNT; if (!used.has(k)) return k; }
  return start;
}

/* ---------- połączenia ---------- */
io.on('connection', raw => {
  const socket = { data: raw.data, id: raw.id, join: c => raw.join(c), leave: c => raw.leave(c),
    on: (ev, fn) => raw.on(ev, (...a) => { try { fn(...a); } catch (e) { console.error('Błąd w', ev, e); } }) };
  Object.defineProperty(socket, 'data', { get: () => raw.data, set: v => { raw.data = v; } });
  const getRoom = () => rooms.get(socket.data.code);
  const ack = (cb, v) => { if (typeof cb === 'function') cb(v); };
  const me = () => { const room = getRoom(); return room && socket.data.role === 'player' ? [room, room.players.get(socket.data.pid)] : [room, null]; };

  socket.on('host:create', (o, cb) => {
    const { history } = o && typeof o === 'object' ? o : {};
    const room = createRoom();
    room.seen = tvHistory(history);
    socket.data = { role: 'host', code: room.code };
    socket.join(room.code);
    ack(cb, { ok: true, code: room.code, token: room.hostToken });
    broadcast(room);
  });
  socket.on('host:resume', (o, cb) => {
    const { code, token, history } = o && typeof o === 'object' ? o : {};
    const room = rooms.get(String(code || '').toUpperCase());
    if (!room || room.hostToken !== token) return ack(cb, { ok: false });
    for (const [id, t] of tvHistory(history)) if (!room.seen.has(id)) room.seen.set(id, t);
    socket.data = { role: 'host', code: room.code };
    socket.join(room.code);
    ack(cb, { ok: true, code: room.code, token: room.hostToken });
    broadcast(room);
  });
  socket.on('player:join', (o, cb) => {
    let { code, name, pid, look } = o && typeof o === 'object' ? o : {};
    const room = rooms.get(String(code || '').trim().toUpperCase());
    if (!room) return ack(cb, { ok: false, error: 'Nie ma pokoju o takim kodzie.' });
    pid = String(pid || '').slice(0, 40) || rid();
    let p = room.players.get(pid);
    if (!p) {
      if (room.phase !== 'lobby' && room.phase !== 'end') return ack(cb, { ok: false, error: 'Gra już trwa – poczekaj na następną.' });
      if (room.players.size >= MAX_PLAYERS) return ack(cb, { ok: false, error: `Pokój jest pełny (maks. ${MAX_PLAYERS} graczy).` });
      let clean = String(name || '').trim().replace(/\s+/g, ' ').slice(0, 12) || 'Gracz';
      const taken = new Set(list(room).map(x => x.name.toLowerCase()));
      if (taken.has(clean.toLowerCase())) { let n = 2; while (taken.has((clean.slice(0, 10) + ' ' + n).toLowerCase())) n++; clean = clean.slice(0, 10) + ' ' + n; }
      const usedColors = new Set(list(room).map(x => x.color));
      p = { id: pid, name: clean, color: COLORS.find(c => !usedColors.has(c)) || COLORS[0], score: 0, step: 0, fpick: null, connected: true };
      p.look = cleanLook(look) || { p: freePreset(room) };
      room.players.set(pid, p);
    }
    p.connected = true; p.socketId = socket.id;
    socket.data = { role: 'player', code: room.code, pid };
    socket.join(room.code);
    ack(cb, { ok: true, pid, code: room.code });
    broadcast(room);
  });
  socket.on('player:look', raw => {
    const [room, p] = me(); if (!p || (room.phase !== 'lobby' && room.phase !== 'end')) return;
    const l = cleanLook(raw); if (!l) return;
    p.look = l;
    broadcast(room);
  });
  socket.on('player:leave', () => {
    const room = getRoom(); if (!room || socket.data.role !== 'player') return;
    if (room.phase === 'lobby' || room.phase === 'end') room.players.delete(socket.data.pid);
    socket.leave(room.code); socket.data = {};
    broadcast(room);
  });
  socket.on('game:start', () => {
    const room = getRoom(); if (!room) return;
    const isVip = socket.data.role === 'player' && list(room)[0] && list(room)[0].id === socket.data.pid;
    if (socket.data.role !== 'host' && !isVip) return;
    if ((room.phase === 'lobby' || room.phase === 'end') && room.players.size > 0) startGame(room);
  });
  // Długość gry i zestaw rund – zmienia TV albo pierwszy gracz, tylko między grami.
  socket.on('settings', (o) => {
    const { len, toggle } = o && typeof o === 'object' ? o : {};
    const room = getRoom(); if (!room || (room.phase !== 'lobby' && room.phase !== 'end')) return;
    const isVip = socket.data.role === 'player' && list(room)[0] && list(room)[0].id === socket.data.pid;
    if (socket.data.role !== 'host' && !isVip) return;
    if (len && LENGTHS[len]) room.set.len = len;
    if (toggle && ROUNDS.some(r => r.type === toggle)) {
      const off = room.set.off.includes(toggle) ? room.set.off.filter(x => x !== toggle) : [...room.set.off, toggle];
      if (off.length < ROUNDS.length) room.set.off = off;   // co najmniej jedna runda musi zostać
    }
    broadcast(room);
  });
  socket.on('game:lobby', () => {
    const room = getRoom(); if (!room || socket.data.role !== 'host') return;
    clearT(room); room.phase = 'lobby'; room.r = null; room.q = null; room.finalists = []; room.winner = null;
    broadcast(room);
  });
  socket.on('press', btn => {
    const [room, p] = me(); if (!p) return;
    press(room, p, btn);
  });
  socket.on('steal', vid => {
    const [room, p] = me(); if (!p || room.thief !== p.id) return;
    doSteal(room, String(vid));
  });
  socket.on('throw', tid => {
    const [room, p] = me(); if (!p || room.phase !== 'aim' || room.thrower !== p.id) return;
    doThrow(room, aimTarget(room, String(tid)));
  });
  // Trafiony ściera krem z ekranu telefonu – TV pokazuje, ile kremu zostało mu na twarzy.
  socket.on('wipe', v => {
    const [room, p] = me(); if (!p || !(p.cream > 0) || p.creamQ !== room.i) return;
    const x = Math.max(0, Math.min(1, Number(v) || 0));
    if (x >= p.cream) return;
    p.cream = x < 0.05 ? 0 : x;
    broadcast(room);
  });
  socket.on('disconnect', () => {
    const room = getRoom(); if (!room) return;
    if (socket.data.role === 'player') {
      const p = room.players.get(socket.data.pid);
      if (p && p.socketId === socket.id) {
        p.connected = false;
        if (room.phase === 'lobby') room.players.delete(p.id);
        // Nie czekaj w nieskończoność na kogoś, kto wyszedł.
        if (room.phase === 'q' && room.holder === p.id) answerBuzz(room, p, -1);
        else checkDone(room);
      }
    }
    broadcast(room);
  });
});

// Sprzątanie porzuconych pokoi.
setInterval(() => {
  const now = Date.now();
  for (const [code, room] of rooms) {
    const sockets = io.sockets.adapter.rooms.get(code);
    if ((!sockets || sockets.size === 0) && now - room.lastActive > 30 * 60 * 1000) { clearT(room); rooms.delete(code); }
  }
}, 5 * 60 * 1000);

server.listen(PORT, '0.0.0.0', () => console.log(`Buzz działa na porcie ${PORT}`));
