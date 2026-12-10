// Buzz online – serwer gry: pokoje z kodem, ekran TV i telefony jako kontrolery.
const express = require('express');
const http = require('http');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const QRCode = require('qrcode');
const { Server } = require('socket.io');
const QUESTIONS = require('./questions.json');

const PORT = process.env.PORT || 3000;
const MAX_PLAYERS = 8;
const COLORS = ['#ffd12a', '#ff7eb0', '#6fd3ff', '#b6f36a', '#ff9f43', '#c49bff', '#4de3c1', '#ff6b6b'];
const ROUNDS = [
  { type: 'fast', name: 'Szybkie palce', count: 4, time: 15,
    desc: 'Wszyscy odpowiadają naraz. Im szybciej dobrze odpowiesz, tym więcej punktów.' },
  { type: 'buzz', name: 'Kto pierwszy, ten lepszy', count: 4, time: 20,
    desc: 'Wciśnij czerwony buzzer i odpowiedz. Dobrze: +500, źle: −250.' },
  { type: 'pie', name: 'Bitwa na torty', count: 10, time: 15,
    desc: 'Kto pierwszy dobrze odpowie, rzuca tortem. Wciśnij czerwony, gdy celownik jest nad ofiarą. Dwa trafienia i odpadasz. Ostatni na placu boju: +1000.' }
];
const ROUND_STARTS = [0, ROUNDS[0].count, ROUNDS[0].count + ROUNDS[1].count];
const TOTAL_Q = ROUNDS.reduce((s, r) => s + r.count, 0);

const app = express();
const server = http.createServer(app);
const io = new Server(server, { pingInterval: 10000, pingTimeout: 8000 });

app.use(express.static(path.join(__dirname, 'public')));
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
    code: newCode(), hostToken: rid(), players: new Map(), phase: 'lobby', used: new Set(),
    timers: [], holdTimer: null, lastActive: Date.now(), i: 0
  };
  rooms.set(room.code, room);
  return room;
}
const T = (room, fn, ms) => room.timers.push(setTimeout(() => { try { fn(); } catch (e) { console.error(e); } }, ms));
function clearT(room) { room.timers.forEach(clearTimeout); room.timers = []; clearTimeout(room.holdTimer); room.holdTimer = null; }
const list = room => [...room.players.values()];
const online = room => list(room).filter(p => p.connected);
const alive = room => list(room).filter(p => p.lives > 0);
const roundIdx = i => (i < ROUND_STARTS[1] ? 0 : i < ROUND_STARTS[2] ? 1 : 2);

function publicState(room) {
  const r = room.r, q = room.q;
  const rev = room.phase === 'reveal' || room.phase === 'aim';
  let label = '';
  if (r) label = r.type === 'pie' ? `Tort nr ${room.i - ROUND_STARTS[2] + 1}` : `Pytanie ${room.i + 1}/${ROUND_STARTS[2]}`;
  return {
    code: room.code, phase: room.phase, serverNow: Date.now(),
    round: r ? { type: r.type, name: r.name, desc: r.desc, time: r.time } : null, label,
    endAt: room.endAt || 0, holdEnd: room.holdEnd || 0,
    question: q && room.phase !== 'intro' && room.phase !== 'lobby' && room.phase !== 'end'
      ? { q: q.q, a: q.a, c: rev ? q.c : null } : null,
    players: list(room).map(p => ({
      id: p.id, name: p.name, color: p.color, score: p.score, lives: p.lives, connected: p.connected,
      answered: !!(room.ans && room.ans[p.id]),
      ans: rev && room.ans && room.ans[p.id] ? room.ans[p.id].a : null,
      gain: (room.gain && room.gain[p.id]) || 0
    })),
    vip: list(room)[0] ? list(room)[0].id : null,
    holder: room.holder || null, out: room.out ? [...room.out] : [],
    thrower: room.thrower || null, aim: room.aim || null, hit: room.hit || null,
    bonus: room.bonus || null
  };
}
function broadcast(room) { room.lastActive = Date.now(); io.to(room.code).emit('state', publicState(room)); }

/* ---------- przebieg gry ---------- */
function startGame(room) {
  clearT(room);
  let pool = QUESTIONS.map((q, i) => i).filter(i => !room.used.has(i));
  if (pool.length < TOTAL_Q) { room.used.clear(); pool = QUESTIONS.map((q, i) => i); }
  room.qs = shuffle(pool).slice(0, TOTAL_Q).map(i => { room.used.add(i); return QUESTIONS[i]; });
  room.i = 0; room.bonus = null;
  for (const p of room.players.values()) { p.score = 0; p.lives = 2; }
  nextQ(room);
}
function nextQ(room) {
  clearT(room);
  const ri = roundIdx(room.i);
  if (room.i >= room.qs.length || (ri === 2 && alive(room).length <= 1)) return endGame(room);
  room.r = ROUNDS[ri]; room.q = room.qs[room.i];
  room.ans = {}; room.gain = {}; room.out = new Set();
  room.holder = null; room.thrower = null; room.aim = null; room.hit = null; room.endAt = 0; room.holdEnd = 0;
  if (ROUND_STARTS.includes(room.i)) {
    room.phase = 'intro'; broadcast(room);
    T(room, () => begin(room), room.r.type === 'pie' ? 5000 : 3500);
  } else begin(room);
}
function begin(room) {
  room.phase = 'q'; room.endAt = Date.now() + room.r.time * 1000;
  T(room, () => reveal(room), room.r.time * 1000);
  broadcast(room);
}
// Gracze, od których czekamy na odpowiedź w tej chwili.
function waitingFor(room) {
  return online(room).filter(p => !(room.r.type === 'pie' && p.lives <= 0));
}
function answerFast(room, p, k) {
  if (room.ans[p.id]) return;
  room.ans[p.id] = { a: k, t: Date.now() - (room.endAt - room.r.time * 1000) };
  if (waitingFor(room).every(x => room.ans[x.id])) return reveal(room);
  broadcast(room);
}
function buzzIn(room, p) {
  if (room.holder || room.out.has(p.id)) return;
  room.holder = p.id; room.holdEnd = Date.now() + 6000;
  room.holdTimer = setTimeout(() => answerBuzz(room, p, -1), 6000);
  broadcast(room);
}
function answerBuzz(room, p, k) {
  if (room.phase !== 'q' || room.holder !== p.id) return;
  clearTimeout(room.holdTimer); room.holdTimer = null;
  room.ans[p.id] = { a: k };
  if (k === room.q.c) { room.gain[p.id] = 500; p.score += 500; return reveal(room); }
  room.gain[p.id] = -250; p.score -= 250; room.out.add(p.id); room.holder = null; room.holdEnd = 0;
  if (waitingFor(room).every(x => room.out.has(x.id))) return reveal(room);
  broadcast(room);
}
function answerPie(room, p, k) {
  if (room.ans[p.id] || p.lives <= 0) return;
  room.ans[p.id] = { a: k };
  if (k === room.q.c) { room.thrower = p.id; room.gain[p.id] = 250; p.score += 250; return startAim(room); }
  room.out.add(p.id);
  if (waitingFor(room).every(x => room.out.has(x.id))) return reveal(room);
  broadcast(room);
}
function startAim(room) {
  clearT(room);
  room.phase = 'aim';
  room.aimList = alive(room).map(p => p.id);
  const n = room.aimList.length;
  room.aimSpeed = n >= 4 ? 650 : n === 3 ? 520 : 380;
  room.aimPos = Math.random() * n | 0; room.aim = room.aimList[room.aimPos];
  room.aimEnd = Date.now() + 9000;
  broadcast(room);
  T(room, () => stepAim(room), room.aimSpeed);
}
function stepAim(room) {
  if (room.phase !== 'aim') return;
  if (Date.now() >= room.aimEnd) return throwPie(room);
  room.aimPos = (room.aimPos + 1) % room.aimList.length; room.aim = room.aimList[room.aimPos];
  broadcast(room);
  T(room, () => stepAim(room), room.aimSpeed);
}
function throwPie(room) {
  if (room.phase !== 'aim') return;
  clearT(room);
  room.hit = room.aim; const h = room.players.get(room.hit);
  if (h) h.lives = Math.max(0, h.lives - 1);
  room.phase = 'reveal'; broadcast(room);
  T(room, () => { room.i++; nextQ(room); }, 5000);
}
function reveal(room) {
  if (room.phase !== 'q') return;
  clearT(room);
  if (room.r.type === 'fast') {
    for (const [id, x] of Object.entries(room.ans)) {
      if (x.a !== room.q.c) continue;
      const g = Math.round(200 + 800 * Math.max(0, 1 - x.t / (room.r.time * 1000)));
      room.gain[id] = g; const p = room.players.get(id); if (p) p.score += g;
    }
  }
  room.holder = null; room.phase = 'reveal'; broadcast(room);
  T(room, () => { room.i++; nextQ(room); }, 5500);
}
function endGame(room) {
  clearT(room);
  const a = alive(room);
  if (room.players.size > 1 && a.length === 1) { a[0].score += 1000; room.bonus = a[0].id; }
  room.phase = 'end'; room.q = null; broadcast(room);
}
function press(room, p, btn) {
  if (!room.r) return;
  const type = room.r.type;
  if (btn === 'red') {
    if (room.phase === 'aim' && room.thrower === p.id) return throwPie(room);
    if (room.phase === 'q' && type === 'buzz') return buzzIn(room, p);
    return;
  }
  const k = Number(btn);
  if (!Number.isInteger(k) || k < 0 || k > 3 || room.phase !== 'q') return;
  if (type === 'fast') answerFast(room, p, k);
  else if (type === 'buzz') answerBuzz(room, p, k);
  else answerPie(room, p, k);
}

/* ---------- połączenia ---------- */
io.on('connection', socket => {
  const getRoom = () => rooms.get(socket.data.code);
  const ack = (cb, v) => { if (typeof cb === 'function') cb(v); };

  socket.on('host:create', (_, cb) => {
    const room = createRoom();
    socket.data = { role: 'host', code: room.code };
    socket.join(room.code);
    ack(cb, { ok: true, code: room.code, token: room.hostToken });
    broadcast(room);
  });
  socket.on('host:resume', ({ code, token } = {}, cb) => {
    const room = rooms.get(String(code || '').toUpperCase());
    if (!room || room.hostToken !== token) return ack(cb, { ok: false });
    socket.data = { role: 'host', code: room.code };
    socket.join(room.code);
    ack(cb, { ok: true, code: room.code, token: room.hostToken });
    broadcast(room);
  });
  socket.on('player:join', ({ code, name, pid } = {}, cb) => {
    const room = rooms.get(String(code || '').trim().toUpperCase());
    if (!room) return ack(cb, { ok: false, error: 'Nie ma pokoju o takim kodzie.' });
    pid = String(pid || '').slice(0, 40) || rid();
    let p = room.players.get(pid);
    if (!p) {
      if (room.phase !== 'lobby' && room.phase !== 'end') return ack(cb, { ok: false, error: 'Gra już trwa – poczekaj na następną.' });
      if (room.players.size >= MAX_PLAYERS) return ack(cb, { ok: false, error: 'Pokój jest pełny.' });
      const clean = String(name || '').trim().replace(/\s+/g, ' ').slice(0, 12) || 'Gracz';
      const usedColors = new Set(list(room).map(x => x.color));
      p = { id: pid, name: clean, color: COLORS.find(c => !usedColors.has(c)) || COLORS[0], score: 0, lives: 2, connected: true };
      room.players.set(pid, p);
    }
    p.connected = true; p.socketId = socket.id;
    socket.data = { role: 'player', code: room.code, pid };
    socket.join(room.code);
    ack(cb, { ok: true, pid, code: room.code });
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
  socket.on('game:lobby', () => {
    const room = getRoom(); if (!room || socket.data.role !== 'host') return;
    clearT(room); room.phase = 'lobby'; room.r = null; room.q = null;
    broadcast(room);
  });
  socket.on('press', btn => {
    const room = getRoom(); if (!room || socket.data.role !== 'player') return;
    const p = room.players.get(socket.data.pid); if (!p) return;
    press(room, p, btn);
  });
  socket.on('disconnect', () => {
    const room = getRoom(); if (!room) return;
    if (socket.data.role === 'player') {
      const p = room.players.get(socket.data.pid);
      if (p && p.socketId === socket.id) {
        p.connected = false;
        if (room.phase === 'lobby') room.players.delete(p.id);
        // Nie czekaj w nieskończoność na kogoś, kto wyszedł.
        if (room.phase === 'q' && room.r.type === 'fast' && waitingFor(room).length && waitingFor(room).every(x => room.ans[x.id])) reveal(room);
        if (room.phase === 'q' && room.holder === p.id) answerBuzz(room, p, -1);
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
