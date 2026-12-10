{
const socket = io();
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const COL = ['blue', 'orange', 'green', 'yellow'];
let S = null, prev = null, offset = 0, joinUrl = '';

/* dźwięk */
let ac = null;
function beep(f, d = .12, t = 'square', v = .08) {
  if (!ac) return;
  try {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = t; o.frequency.value = f;
    g.gain.setValueAtTime(v, ac.currentTime); g.gain.exponentialRampToValueAtTime(.001, ac.currentTime + d);
    o.connect(g).connect(ac.destination); o.start(); o.stop(ac.currentTime + d);
  } catch (e) {}
}
function enableSound() {
  try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); $('#sound').hidden = true; beep(660); } catch (e) {}
}
$('#sound').onclick = enableSound;
$('#fs').onclick = () => { try { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); } catch (e) {} };

/* pokój */
function saveHost(r) { try { sessionStorage.setItem('buzz_host', JSON.stringify({ code: r.code, token: r.token })); } catch (e) {} }
function create() { socket.emit('host:create', {}, r => { if (r && r.ok) { saveHost(r); setJoinUrl(r.code); } }); }
socket.on('connect', () => {
  let saved = null;
  try { saved = JSON.parse(sessionStorage.getItem('buzz_host') || 'null'); } catch (e) {}
  if (saved) socket.emit('host:resume', saved, r => { if (r && r.ok) setJoinUrl(r.code); else create(); });
  else create();
});
socket.on('disconnect', () => { $('#screen').insertAdjacentHTML('afterbegin', '<p class="mut" id="lost">Utracono połączenie – łączę ponownie…</p>'); });

async function setJoinUrl(code) {
  let origin = location.origin;
  if (['localhost', '127.0.0.1'].includes(location.hostname)) {
    try { const i = await (await fetch('/info')).json(); if (i.ips[0]) origin = `${location.protocol}//${i.ips[0]}:${location.port || i.port}`; } catch (e) {}
  }
  joinUrl = `${origin}/play?code=${code}`;
  if (S) render();
}

socket.on('state', st => {
  offset = st.serverNow - Date.now();
  prev = S; S = st;
  sounds(prev, S);
  render();
});

function sounds(a, b) {
  if (!a) return;
  if (a.players.length < b.players.length && b.phase === 'lobby') beep(520 + b.players.length * 60, .1, 'triangle');
  if (a.phase !== b.phase) {
    if (b.phase === 'intro') { beep(440, .15); setTimeout(() => beep(660, .3), 180); }
    if (b.phase === 'q') beep(880, .08, 'triangle');
    if (b.phase === 'aim') beep(990, .25, 'triangle');
    if (b.phase === 'reveal') b.hit ? beep(110, .5, 'sawtooth', .12) : beep(700, .25, 'triangle');
    if (b.phase === 'end') { beep(523, .15); setTimeout(() => beep(659, .15), 160); setTimeout(() => beep(784, .4), 320); }
  }
  if (b.holder && b.holder !== a.holder) beep(880, .35, 'sawtooth');
  if (b.out.length > a.out.length) beep(150, .35, 'sawtooth');
  if (b.phase === 'q' && b.players.filter(p => p.answered).length > a.players.filter(p => p.answered).length) beep(760, .05);
  if (b.phase === 'aim' && a.phase === 'aim' && a.aim !== b.aim) beep(320, .03);
}

const av = (p, big) => `<span class="av" style="background:${p.color}">${esc(p.name[0].toUpperCase())}</span>`;
const byId = id => S.players.find(p => p.id === id);

function render() {
  if (!S) return;
  const intro = $('#intro');
  intro.hidden = S.phase !== 'intro';
  if (S.phase === 'intro') { $('#ititle').textContent = S.round.name; $('#idesc').textContent = S.round.desc; }
  if (S.phase === 'lobby') return renderLobby();
  if (S.phase === 'end') return renderEnd();
  if (S.phase === 'intro') return;
  renderGame();
}

function renderLobby() {
  const qr = joinUrl ? `<div class="qr"><img alt="Kod QR do dołączenia" src="/qr.svg?t=${encodeURIComponent(joinUrl)}"></div>` : '';
  const slots = S.players.map(p => `<div class="slot on ${p.connected ? '' : 'off'}">${av(p)}<span>${esc(p.name)}</span></div>`).join('')
    + (S.players.length < 8 ? `<div class="slot">Czekamy na graczy…</div>` : '');
  $('#screen').innerHTML = `
    <div class="lobby">
      <div>
        <div class="joinurl mut">Zeskanuj kod QR albo wejdź na <b style="color:var(--ink)">${esc(joinUrl.replace(/\/play\?code=.*/, '/play') || '…')}</b> i wpisz kod:</div>
        <div class="code">${esc(S.code)}</div>
        <button class="btn" id="start" ${S.players.length ? '' : 'disabled'}>Zaczynamy!</button>
        <span class="mut" style="margin-left:12px">Grę może też zacząć pierwszy gracz z telefonu.</span>
      </div>
      ${qr}
    </div>
    <div class="slots">${slots}</div>`;
  $('#start').onclick = () => { enableSound(); socket.emit('game:start'); };
}

function chip(p) {
  const ph = S.phase, pie = S.round && S.round.type === 'pie', type = S.round && S.round.type;
  const cls = [];
  let st = '', c = '';
  if (!p.connected) cls.push('off');
  if (pie) {
    if (p.lives <= 0 && S.hit !== p.id) cls.push('dead');
    if (ph === 'aim' && S.aim === p.id) cls.push('aim');
    if (ph === 'reveal' && S.hit === p.id) cls.push('hit');
  }
  if (ph === 'reveal') {
    if (pie && S.hit === p.id) { st = p.lives > 0 ? 'Trafiony!' : 'Odpada!'; c = 'r'; }
    else { const g = p.gain; st = g > 0 ? '+' + g : g < 0 ? '−' + (-g) : ''; c = g > 0 ? 'g' : g < 0 ? 'r' : ''; }
  } else if (ph === 'aim') { if (S.thrower === p.id) { st = 'ma tort'; c = 'y'; } }
  else if (ph === 'q') {
    if (type === 'fast') { st = p.answered ? '✓ odpowiedział' : 'myśli…'; c = p.answered ? 'y' : ''; }
    else if (type === 'buzz') { st = S.holder === p.id ? 'BUZZ!' : S.out.includes(p.id) ? '✗ −250' : ''; c = 'r'; }
    else { st = p.lives <= 0 ? 'odpadł' : S.out.includes(p.id) ? '✗ źle' : ''; c = 'r'; }
  }
  if (S.holder === p.id && ph === 'q') cls.push('buzzed');
  const lives = pie ? `<div class="lives">${[0, 1].map(n => `<i class="${n < p.lives ? '' : 'x'}"></i>`).join('')}</div>` : '';
  return `<div class="pl ${cls.join(' ')}">${av(p)}<div class="n">${esc(p.name)}</div><div class="s">${p.score}</div>${lives}<div class="st ${c}">${st}</div></div>`;
}
function banner() {
  if (S.phase === 'q' && S.holder) return `<div class="hold">${esc(byId(S.holder).name)} wcisnął buzzer! Odpowiada… <span id="ht"></span></div>`;
  if (!S.round || S.round.type !== 'pie') return '';
  if (S.phase === 'aim') return `<div class="hold pie">${esc(byId(S.thrower).name)} ma tort! Celuje…</div>`;
  if (S.phase === 'reveal') {
    if (!S.hit) return `<div class="hold pie">Nikt nie odpowiedział dobrze – tort zostaje u prowadzącego.</div>`;
    const t = byId(S.thrower), h = byId(S.hit);
    const who = S.hit === S.thrower ? `${esc(t.name)} trafia… samego siebie!` : `${esc(t.name)} trafia ${esc(h.name)}!`;
    return `<div class="hold pie">${who}${h.lives <= 0 ? ` ${esc(h.name)} odpada z bitwy.` : ''}</div>`;
  }
  return '';
}
function renderGame() {
  const q = S.question; if (!q) return;
  const rev = S.phase === 'reveal' || S.phase === 'aim';
  $('#screen').innerHTML = `
    <div class="top"><b>${esc(S.round.name)}</b><span>${esc(S.label)} · <span id="sec">–</span> s</span></div>
    <div class="bar"><i id="bar"></i></div>
    <h2 class="q">${esc(q.q)}</h2>
    <ol class="ans">${q.a.map((t, k) => {
      const who = rev ? S.players.filter(p => p.ans === k).map(p => av(p)).join('') : '';
      return `<li class="${rev ? (k === q.c ? 'ok' : 'dim') : ''}"><b class="dot ${COL[k]}"></b><span>${esc(t)}</span><em class="who">${who}</em></li>`;
    }).join('')}</ol>
    ${banner()}
    <div class="board">${S.players.map(chip).join('')}</div>`;
  tick();
}
function renderEnd() {
  const rk = S.players.slice().sort((a, b) => b.score - a.score);
  const order = [1, 0, 2].filter(x => rk[x]), h = [200, 150, 110];
  const bonus = S.bonus ? `<p style="color:var(--yellow);font-weight:600;font-size:22px">Ostatni na placu boju: ${esc(byId(S.bonus).name)} (+1000)</p>` : '';
  $('#screen').innerHTML = `
    <div class="center">
      <h1>Koniec gry!</h1>
      <div class="podium">${order.map(x => { const p = rk[x];
        return `<div class="pod">${av(p)}<div>${esc(p.name)}</div><div class="mut" style="font-size:16px">${p.score} pkt</div><div class="blk" style="height:${h[x]}px">${x + 1}</div></div>`; }).join('')}</div>
      ${bonus}
      <ul class="rest">${rk.slice(3).map((p, x) => `<li><span>${x + 4}. ${esc(p.name)}</span><span>${p.score} pkt</span></li>`).join('')}</ul>
      <button class="btn" id="again">Zagraj jeszcze raz</button>
      <button class="btn ghost" id="lobby">Wróć do poczekalni</button>
    </div>`;
  $('#again').onclick = () => socket.emit('game:start');
  $('#lobby').onclick = () => socket.emit('game:lobby');
}
function tick() {
  if (!S || S.phase !== 'q') { const b = $('#bar'); if (b) b.style.width = '0%'; return; }
  const now = Date.now() + offset, left = Math.max(0, S.endAt - now);
  const bar = $('#bar'), sec = $('#sec'), ht = $('#ht');
  if (bar) bar.style.width = (left / (S.round.time * 10)) + '%';
  if (sec) sec.textContent = Math.ceil(left / 1000);
  if (ht && S.holdEnd) ht.textContent = Math.max(0, Math.ceil((S.holdEnd - now) / 1000)) + ' s';
}
setInterval(tick, 100);
}
