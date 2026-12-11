import { createStage, labelHtml } from '/stage.js';
import { createMusic, moodForState } from '/music.js';

const socket = io();
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const COL = ['blue', 'orange', 'green', 'yellow'];
let S = null, prev = null, offset = 0, joinUrl = '';
// Zegar serwera: wiadomość, która doszła najszybciej, daje najdokładniejszy pomiar – bierzemy najlepszy z ostatnich.
const clockSamples = [];
function clockOffset(serverNow) {
  clockSamples.push(serverNow - Date.now()); if (clockSamples.length > 30) clockSamples.shift();
  return Math.max(...clockSamples);
}

/* scena 3D albo – gdy przeglądarka nie ma WebGL – zwykłe kafelki */
// Scena zgłasza moment rzutu i trafienia tortem – wtedy grają dźwięki.
const stage = createStage($('#stage'), $('#labels'), {
  onThrow: () => noise(.45, 500, .12, 0, 2600),
  onAimStep: () => beep(1250, .035, 'square', .045),
  onSplat: () => { noise(.32, 700, .45); noise(.5, 260, .25, .03); beep(120, .18, 'sine', .18); }
});
if (!stage) { document.body.classList.add('flat'); }
function drawStage() {
  if (!S) return;
  const hud = $('#hud').getBoundingClientRect();
  const frac = Math.min(0.7, (hud.bottom + 12) / window.innerHeight);
  if (stage) stage.update(S, frac);
  else $('#labels').innerHTML = S.players.map(p => `<div class="plate" data-id="${p.id}">${labelHtml(p, S)}</div>`).join('');
}
window.addEventListener('resize', drawStage);

/* dźwięk */
let ac = null;
function beep(f, d = .12, t = 'square', v = .08, delay = 0) {
  if (!ac) return;
  try {
    const o = ac.createOscillator(), g = ac.createGain(), t0 = ac.currentTime + delay;
    o.type = t; o.frequency.setValueAtTime(f, t0);
    g.gain.setValueAtTime(v, t0); g.gain.exponentialRampToValueAtTime(.001, t0 + d);
    o.connect(g).connect(ac.destination); o.start(t0); o.stop(t0 + d);
  } catch (e) {}
}
// szum przez filtr: świst lecącego tortu i plaśnięcie
function noise(d = .3, f = 800, v = .2, delay = 0, f2 = 0) {
  if (!ac) return;
  try {
    const len = Math.ceil(ac.sampleRate * d), buf = ac.createBuffer(1, len, ac.sampleRate), ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
    const src = ac.createBufferSource(), flt = ac.createBiquadFilter(), g = ac.createGain(), t0 = ac.currentTime + delay;
    src.buffer = buf; flt.type = 'bandpass'; flt.Q.value = 1.2; flt.frequency.setValueAtTime(f, t0);
    if (f2) flt.frequency.exponentialRampToValueAtTime(f2, t0 + d);
    g.gain.setValueAtTime(v, t0); g.gain.exponentialRampToValueAtTime(.001, t0 + d);
    src.connect(flt).connect(g).connect(ac.destination); src.start(t0);
    if (music) music.duck(d + .2);
  } catch (e) {}
}
const tune = (notes, step = .14, type = 'square') => {
  if (music) music.duck(notes.length * step + .3);
  notes.forEach((f, i) => beep(f, step * 1.2, type, .08, i * step));
};
// muzyka w tle (music.js); wybór wł./wył. zapamiętany w przeglądarce
let music = null;
const musicPref = () => { try { return localStorage.getItem('buzz_music') !== 'off'; } catch (e) { return true; } };
function showMusicBtn() { $('#music').hidden = !music; if (music) $('#music').textContent = music.on ? 'Muzyka: wł.' : 'Muzyka: wył.'; }
function enableSound() {
  try {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); $('#sound').hidden = true;
    if (!music) { music = createMusic(ac); music.setMood(moodForState(S)); if (musicPref()) music.start(); else beep(660); }
    showMusicBtn();
  } catch (e) {}
}
$('#sound').onclick = enableSound;
// przeglądarka pozwala grać dopiero po geście – pierwsze kliknięcie/klawisz na TV włącza dźwięk
addEventListener('pointerdown', () => { if (!ac) enableSound(); }, { once: true });
addEventListener('keydown', () => { if (!ac) enableSound(); }, { once: true });
$('#music').onclick = e => {
  e.stopPropagation(); if (!music) return;
  music.on ? music.stop() : music.start();
  try { localStorage.setItem('buzz_music', music.on ? 'on' : 'off'); } catch (e) {}
  showMusicBtn();
};
$('#fs').onclick = () => { try { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); } catch (e) {} };

/* pokój */
function saveHost(r) { try { sessionStorage.setItem('buzz_host', JSON.stringify({ code: r.code, token: r.token })); } catch (e) {} }
// Historia pytań w tej przeglądarce – serwer omija je przy losowaniu w kolejnych grach.
const HKEY = 'buzz_history';
const history = () => { try { return JSON.parse(localStorage.getItem(HKEY) || '[]'); } catch (e) { return []; } };
socket.on('history:add', ids => {
  try { const h = history().filter(x => !ids.includes(x)).concat(ids); localStorage.setItem(HKEY, JSON.stringify(h.slice(-3000))); } catch (e) {}
});
function create() { socket.emit('host:create', { history: history() }, r => { if (r && r.ok) { saveHost(r); setJoinUrl(r.code); } }); }
socket.on('connect', () => {
  $('#lost') && $('#lost').remove();
  let saved = null;
  try { saved = JSON.parse(sessionStorage.getItem('buzz_host') || 'null'); } catch (e) {}
  if (saved) socket.emit('host:resume', { ...saved, history: history() }, r => { if (r && r.ok) setJoinUrl(r.code); else create(); });
  else create();
});
socket.on('disconnect', () => { document.body.insertAdjacentHTML('beforeend', '<p class="lost" id="lost">Utracono połączenie – łączę ponownie…</p>'); });

async function setJoinUrl(code) {
  let origin = location.origin;
  if (['localhost', '127.0.0.1'].includes(location.hostname)) {
    try { const i = await (await fetch('/info')).json(); if (i.ips[0]) origin = `${location.protocol}//${i.ips[0]}:${location.port || i.port}`; } catch (e) {}
  }
  joinUrl = `${origin}/play?code=${code}`;
  if (S) render();
}

socket.on('state', st => {
  offset = clockOffset(st.serverNow);
  prev = S; S = st;
  if (music) music.setMood(moodForState(S));
  sounds(prev, S);
  render();
});

function sounds(a, b) {
  if (!a) return;
  if (a.players.length < b.players.length && b.phase === 'lobby') tune([520, 780], .09, 'triangle');
  if (a.phase !== b.phase) {
    if (b.phase === 'intro') tune([392, 523, 659, 784], .13);
    if (b.phase === 'bet') tune([600, 500], .12, 'triangle');
    if (b.phase === 'q') beep(880, .08, 'triangle');
    if (b.phase === 'steal') tune([300, 400, 300, 400], .1, 'sawtooth');
    if (b.phase === 'aim') tune([196, 196, 262, 196, 196, 294], .11, 'triangle');
    if (b.phase === 'finalists') tune([262, 330, 392, 523, 392, 523, 659], .16);
    if (b.phase === 'reveal') {
      if (b.winner) tune([523, 659, 784, 1047, 784, 1047], .15);
      else if (b.victim) tune([700, 500, 300], .12, 'sawtooth');
      else if (b.target) { if (!stage) { noise(.45, 500, .12, 0, 2600); noise(.32, 700, .45, .8); } }
      else beep(700, .25, 'triangle');
    }
    if (b.phase === 'end') tune([523, 659, 784, 1047], .18);
  }
  if (b.holder && b.holder !== a.holder) beep(880, .35, 'sawtooth');
  if (b.out.length > a.out.length) beep(150, .35, 'sawtooth');
  const cnt = s => s.players.filter(p => p.answered || p.bet || p.picked).length;
  if (cnt(b) > cnt(a)) beep(760, .05);
}

const byId = id => S.players.find(p => p.id === id) || { name: '?', color: '#888' };
const av = p => `<span class="av" style="background:${p.color}">${esc((p.name || '?').slice(0, 1).toUpperCase())}</span>`;
const nm = p => `<b style="color:${p.color}">${esc(p.name)}</b>`;
const timer = () => `<div class="bar"><i id="bar"></i></div>`;
const top = (right = '') => `<div class="top"><b>Runda ${S.round.no} · ${esc(S.round.name)}</b><span>${right}</span></div>`;

function render() {
  if (!S) return;
  const h = $('#hud');
  h.className = 'ph-' + S.phase;
  const fn = { lobby: lobby, intro: intro, bet: bet, q: question, steal: question, aim: question, reveal: question, finalists: finalists, end: end }[S.phase];
  h.innerHTML = fn ? fn() : '';
  if (S.phase === 'lobby') {
    $('#start').onclick = () => { enableSound(); socket.emit('game:start'); };
    h.querySelectorAll('[data-len]').forEach(b => b.onclick = () => socket.emit('settings', { len: b.dataset.len }));
    h.querySelectorAll('[data-round]').forEach(b => b.onclick = () => socket.emit('settings', { toggle: b.dataset.round }));
  }
  if (S.phase === 'end') { $('#again').onclick = () => socket.emit('game:start'); $('#lobby').onclick = () => socket.emit('game:lobby'); }
  tick();
  drawStage();
}

function lobby() {
  const qr = joinUrl ? `<div class="qr"><img alt="Kod QR do dołączenia" src="/qr.svg?t=${encodeURIComponent(joinUrl)}"></div>` : '';
  const n = S.players.length;
  return `
    <div class="lobby">
      ${qr}
      <div>
        <h1 class="logo">Buzz<span>!</span></h1>
        <div class="joinurl">Zeskanuj kod albo wejdź na <b>${esc(joinUrl.replace(/\/play\?code=.*/, '/play') || '…')}</b> i wpisz:</div>
        <div class="code">${esc(S.code)}</div>
        <div class="row">
          <button class="btn" id="start" ${n ? '' : 'disabled'}>Zaczynamy!</button>
          <span class="mut">${n}/10 graczy · grę może też zacząć pierwszy gracz z telefonu</span>
        </div>
        ${settingsBox()}
      </div>
    </div>`;
}
// Ustawienia gry: długość i rundy. Klikalne na TV; to samo widzi pierwszy gracz na telefonie.
function settingsBox() {
  const st = S.settings; if (!st) return '';
  return `<div class="sets">
    <div class="setrow"><span class="mut">Długość:</span>${S.lengths.map(l => `<button class="opt${st.len === l.id ? ' on' : ''}" data-len="${l.id}">${esc(l.name)}</button>`).join('')}
      <span class="mut">${st.questions > 0 ? `${st.questions} pytań · ok. ${st.minutes} min` : ''}</span></div>
    <div class="setrow"><span class="mut">Rundy:</span>${S.allRounds.map(r => `<button class="opt${st.off.includes(r.type) ? '' : ' on'}" data-round="${r.type}">${st.off.includes(r.type) ? '' : '✓ '}${esc(r.name)}</button>`).join('')}</div>
  </div>`;
}
function intro() {
  return `<div class="introbox"><div class="mut">Runda ${S.round.no} z ${S.rounds}</div><h2>${esc(S.round.name)}</h2><p>${esc(S.round.desc)}</p></div>`;
}
const LEVELS = ['', 'Łatwe', 'Średnie', 'Trudne'];
const stars = d => (d ? `<span class="lvl l${d}" title="${LEVELS[d]}">${'★'.repeat(d)}${'☆'.repeat(3 - d)}</span>` : '');
function bet() {
  return `${top(esc(S.label))}${timer()}
    <div class="betbox"><div class="mut">Kategoria</div><h2>${esc(S.category || '')}</h2>
    ${S.diff ? `<div class="lvlbig">${stars(S.diff)} ${LEVELS[S.diff]} pytanie</div>` : ''}
    <p>Obstawcie na telefonach: ${S.bets.map((b, k) => `<span class="chip ${COL[k]}">${b}</span>`).join(' ')}</p></div>`;
}
function banner() {
  const ph = S.phase, t = S.round.type;
  if (ph === 'q' && S.holder) return `<div class="hold">Buzzer! Odpowiada ${nm(byId(S.holder))}… <span id="ht"></span></div>`;
  if (ph === 'steal') return `<div class="hold thief">${nm(byId(S.thief))} odpowiada pierwszy i wybiera, komu ukraść ${S.steal} pkt… <span id="ht"></span></div>`;
  if (ph === 'aim') return `<div class="hold cake">${nm(byId(S.thrower))} ma tort! Celownik skacze – rzut czerwonym przyciskiem… <span id="ht"></span></div>`;
  if (ph === 'q' && t !== 'final') {
    const cr = S.players.filter(p => p.cream > 0);
    if (cr.length) return `<div class="hold cake soft">${cr.map(nm).join(', ')} najpierw ściera krem z telefonu!</div>`;
  }
  if (ph !== 'reveal') return '';
  if (S.winner) return `<div class="hold win">${nm(byId(S.winner))} jest na szczycie!</div>`;
  if (S.victim) return `<div class="hold thief">${nm(byId(S.thief))} okrada ${nm(byId(S.victim))} z ${S.steal} pkt!</div>`;
  if (t === 'thief') return `<div class="hold">${S.thief ? `${nm(byId(S.thief))} zgarnia ${S.steal} pkt!` : 'Nikt nie odpowiedział dobrze – nikt nie kradnie.'}</div>`;
  if (S.target && S.target === S.thrower) return `<div class="hold cake">Ups! ${nm(byId(S.thrower))} trafia tortem we własną twarz! −${S.cake} pkt</div>`;
  if (S.target) return `<div class="hold cake">${nm(byId(S.thrower))} trafia tortem ${nm(byId(S.target))}! −${S.cake} pkt</div>`;
  if (t === 'cake') return `<div class="hold">${S.thrower ? `${nm(byId(S.thrower))} zjada tort – nie ma w kogo rzucić!` : 'Nikt nie odpowiedział dobrze – tort zostaje na stole.'}</div>`;
  if (t === 'final') return `<div class="hold">${S.fastest ? `Najszybszy: ${nm(byId(S.fastest))} – dwa szczeble w górę!` : 'Nikt nie odpowiedział dobrze.'}</div>`;
  return '';
}
// Kto pierwszy: odpowiedzi pisane literka po literce. Niewidoczna reszta trzyma układ, żeby nic nie skakało.
const tw = (text, u) => `<span class="tw" data-u="${u}" data-t="${esc(text)}"><span></span><span class="gh">${esc(text)}</span></span>`;
function typedUnits() {
  const t = S && S.phase === 'q' && S.type; if (!t) return Infinity;
  const now = Date.now() + offset;
  return (t.acc + (t.run && now > t.run ? now - t.run : 0)) * t.cps / 1000;
}
function typeFrame() {
  requestAnimationFrame(typeFrame);
  const els = document.querySelectorAll('#hud .tw'); if (!els.length) return;
  const n = typedUnits();
  els.forEach(e => {
    const t = e.dataset.t, k = Math.max(0, Math.min(t.length, Math.floor(n - +e.dataset.u)));
    if (e.dataset.k === String(k)) return;
    e.dataset.k = k; e.firstChild.textContent = t.slice(0, k); e.lastChild.textContent = t.slice(k);
    const li = e.closest('li'); if (li) li.classList.toggle('pend', k === 0);
  });
}
requestAnimationFrame(typeFrame);
function question() {
  const q = S.question; if (!q) return '';
  const rev = S.phase === 'reveal' || S.phase === 'steal' || S.phase === 'aim';
  const cat = q.k ? `<span class="cat">${esc(q.k)}</span>` : '';
  const typing = S.phase === 'q' && S.type;
  let u = typing ? S.type.from : 0;   // musi się zgadzać z typeUnits() w server.js
  return `${top(`${stars(q.d)}${cat}${esc(S.label)}${S.phase === 'q' ? ' · <span id="sec">–</span> s' : ''}`)}${timer()}
    <h2 class="q">${esc(q.q)}</h2>
    <ol class="ans">${q.a.map((t, k) => {
      const who = rev ? S.players.filter(p => p.ans === k).map(av).join('') : '';
      const txt = typing ? tw(t, u) : esc(t); u += t.length + 6;
      return `<li class="${rev ? (k === q.c ? 'ok' : 'dim') : typing ? 'pend' : ''}"><b class="dot ${COL[k]}"></b><span>${txt}</span><em class="who">${who}</em></li>`;
    }).join('')}</ol>
    ${banner()}`;
}
function finalists() {
  const fin = S.finalists.map(byId);
  const fans = S.players.length - fin.length;
  return `<div class="introbox"><div class="mut">Runda ${S.rounds} z ${S.rounds}</div><h2>Wielki finał!</h2>
    <p>Do finału wchodzą: ${fin.map(p => `${av(p)} ${nm(p)}`).join(', ')}</p>
    ${fans ? `<p class="small">Pozostali: wybierzcie na telefonach, kto wygra. Za trafny typ – tytuł najlepszego kibica! <span class="mut">(${S.players.filter(p => p.picked).length}/${fans}) · <span id="sec">–</span> s</span></p>` : ''}
    </div>${timer()}`;
}
function end() {
  const w = byId(S.winner);
  const rest = S.ranking.slice(3).map((id, k) => { const p = byId(id); return `<li>${k + 4}. <b>${esc(p.name)}</b> · ${p.score} pkt</li>`; }).join('');
  const fans = S.fans.map(byId);
  return `<div class="endbox">
    <h1 class="logo">Wygrywa ${nm(w)}!</h1>
    ${fans.length ? `<p>Najlepsi kibice: ${fans.map(nm).join(', ')}</p>` : ''}
    ${rest ? `<ul class="rest">${rest}</ul>` : ''}
    <div class="row center"><button class="btn" id="again">Zagraj jeszcze raz</button><button class="btn ghost" id="lobby">Wróć do poczekalni</button></div>
  </div>`;
}

function tick() {
  if (!S) return;
  if (!stage && S.phase === 'aim' && S.aim) {   // bez 3D: celownik to podświetlony kafelek
    const a = S.aim, n = Math.max(0, Math.floor((Date.now() + offset - a.t0) / a.step)), id = a.order[(a.start + n) % a.order.length];
    document.querySelectorAll('#labels .plate').forEach(el => el.classList.toggle('aimed', el.dataset.id === id));
  }
  const paused = S.phase === 'q' && S.type && S.holder;   // Kto pierwszy: zegar stoi, gdy ktoś odpowiada
  const timed = ['q', 'bet', 'steal', 'aim', 'finalists'].includes(S.phase) && (S.endAt || paused);
  const bar = $('#bar'), sec = $('#sec'), ht = $('#ht');
  if (!timed) { if (bar) bar.style.width = '0%'; return; }
  const now = Date.now() + offset, left = paused ? S.type.left : Math.max(0, S.endAt - now);
  const total = S.phase === 'q' ? (S.type ? S.type.total : S.round.time * 1000) : S.phase === 'finalists' ? (S.players.length > S.finalists.length ? 15000 : 8000) : 10000;
  if (bar) bar.style.width = Math.min(100, left / total * 100) + '%';
  if (sec) sec.textContent = Math.ceil(left / 1000);
  if (ht) ht.textContent = Math.max(0, Math.ceil(((S.phase === 'steal' || S.phase === 'aim' ? S.endAt : S.holdEnd) - now) / 1000)) + ' s';
}
setInterval(tick, 100);
