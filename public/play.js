{
const socket = io();
const $ = s => document.querySelector(s);
const CNAME = ['niebieski', 'pomarańczowy', 'zielony', 'żółty'];
const store = {
  get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
  del(k) { try { localStorage.removeItem(k); } catch (e) {} }
};
let pid = store.get('buzz_pid');
if (!pid) { pid = Math.random().toString(36).slice(2) + Date.now().toString(36); store.set('buzz_pid', pid); }
let joined = null;            // kod pokoju, do którego dołączyliśmy
let S = null, myPick = null, qKey = '', offset = 0, wake = null;
// Zegar serwera: wiadomość, która doszła najszybciej, daje najdokładniejszy pomiar – bierzemy najlepszy z ostatnich.
const clockSamples = [];
function clockOffset(serverNow) {
  clockSamples.push(serverNow - Date.now()); if (clockSamples.length > 30) clockSamples.shift();
  return Math.max(...clockSamples);
}

const params = new URLSearchParams(location.search);
$('#code').value = (params.get('code') || store.get('buzz_code') || '').toUpperCase();
$('#name').value = store.get('buzz_name') || '';
if ($('#code').value) $('#name').focus();

function vib(p) { try { navigator.vibrate && navigator.vibrate(p); } catch (e) {} }
async function keepAwake() { try { wake = await navigator.wakeLock.request('screen'); } catch (e) {} }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && joined) keepAwake(); });

function savedLook() { try { return JSON.parse(store.get('buzz_look') || 'null'); } catch (e) { return null; } }
function join(code, name, cb) {
  socket.emit('player:join', { code, name, pid, look: savedLook() }, r => cb && cb(r));
}
// Kreator postaci (creator.js) zgłasza nowy wygląd – zapamiętujemy go też na następne gry.
window.addEventListener('look:set', e => { store.set('buzz_look', JSON.stringify(e.detail)); socket.emit('player:look', e.detail); });
window.addEventListener('creator:ready', () => S && render());
// Po odświeżeniu strony spróbuj od razu wrócić do ostatniego pokoju.
const lastCode = store.get('buzz_code'), lastName = store.get('buzz_name');
if (lastCode && lastName && (!params.get('code') || params.get('code').toUpperCase() === lastCode)) {
  socket.once('connect', () => join(lastCode, lastName, r => {
    if (r && r.ok) { joined = r.code; $('#join').hidden = true; $('#ctl').hidden = false; document.body.classList.add('inroom'); keepAwake(); }
  }));
}
$('#f').addEventListener('submit', e => {
  e.preventDefault();
  const code = $('#code').value.trim().toUpperCase(), name = $('#name').value.trim();
  if (code.length !== 4) { $('#err').textContent = 'Kod ma 4 litery – znajdziesz go na telewizorze.'; return; }
  if (!name) { $('#err').textContent = 'Wpisz swoje imię.'; return; }
  $('#err').textContent = '';
  join(code, name, r => {
    if (!r || !r.ok) { $('#err').textContent = (r && r.error) || 'Nie udało się dołączyć.'; return; }
    joined = r.code; store.set('buzz_code', r.code); store.set('buzz_name', name);
    $('#join').hidden = true; $('#ctl').hidden = false; document.body.classList.add('inroom'); keepAwake(); vib(40);
  });
});
// Po zerwaniu połączenia (np. wygaszony ekran) wracamy do tego samego pokoju jako ten sam gracz.
socket.on('connect', () => {
  if (joined) join(joined, store.get('buzz_name'), r => { if (!r || !r.ok) backToJoin(r && r.error); });
});
socket.on('disconnect', () => { if (joined) $('#status').textContent = 'Łączę ponownie…'; });
function backToJoin(msg) {
  document.body.classList.remove('inroom', 'lobbyish');
  joined = null; S = null; $('#ctl').hidden = true; $('#join').hidden = false; $('#err').textContent = msg || '';
}
$('#leave').onclick = () => { socket.emit('player:leave'); store.del('buzz_code'); backToJoin(''); };

socket.on('state', st => {
  if (!joined || st.code !== joined) return;
  offset = clockOffset(st.serverNow);
  const prev = S; S = st;
  const key = st.label + '|' + (st.question ? st.question.q : '');
  if (key !== qKey) { qKey = key; myPick = null; }
  feedback(prev, st);
  render();
});

function feedback(a, b) {
  if (!a) return;
  const me = (b.players.find(p => p.id === pid) || {});
  if (b.phase === 'steal' && a.phase !== 'steal' && b.thief === pid) vib([40, 40, 40]);
  if (b.phase === 'aim' && a.phase !== 'aim' && b.thrower === pid) vib([40, 40, 40]);
  if (b.phase === 'reveal' && a.phase !== 'reveal') {
    if (b.victim === pid) vib([150, 60, 150]);
    else if (b.target === pid) setTimeout(() => vib([250, 50, 120]), 1300);   // tort doleciał
    else if (me.gain > 0) vib(60); else if (me.gain < 0) vib([60, 40, 60]);
  }
  if (b.phase !== a.phase && ['intro', 'bet', 'finalists'].includes(b.phase)) vib(30);
}

const btns = [...document.querySelectorAll('.cb')];
function setButtons(on, labels) {
  btns.forEach((b, k) => {
    const lab = labels ? labels[k] : '';
    b.disabled = !on || (labels && !lab);
    b.hidden = !!labels && !lab;
    b.querySelector('span').textContent = lab || '';
  });
}

function render() {
  const me = S.players.find(p => p.id === pid);
  if (!me) return backToJoin('Nie ma Cię już w pokoju – dołącz ponownie.');
  $('#myav').style.background = me.color; $('#myav').textContent = me.name.slice(0, 1).toUpperCase();
  $('#myname').textContent = me.name;

  const type = S.round && S.round.type, ph = S.phase, fin = S.finalists || [];
  const inFinal = fin.length && (type === 'final' || ph === 'finalists');
  const finalist = fin.includes(pid);
  $('#myscore').textContent = inFinal && finalist && ph !== 'end' ? `szczebel ${me.step}/${S.ladder}` : me.score;
  const name = id => (S.players.find(p => p.id === id) || { name: '?' }).name;
  let st = '', redOn = false, colOn = false, labels = null;
  const isVip = S.vip === pid;
  const lobbyish = ph === 'lobby' || ph === 'end';
  $('#vip').hidden = !(isVip && lobbyish);
  settings(isVip && lobbyish);
  $('#start').textContent = ph === 'end' ? 'Zagraj jeszcze raz' : 'Zaczynamy!';
  $('#leave').hidden = !lobbyish;
  document.body.classList.toggle('lobbyish', lobbyish);
  window.dispatchEvent(new CustomEvent('look:state', { detail: { look: me.look, visible: lobbyish } }));

  // lista celów: komu złodziej kradnie; tortem rzuca się czerwonym przyciskiem, gdy celownik na TV jest na kimś
  const vic = $('#victims');
  const stealing = ph === 'steal' && S.thief === pid, aiming = ph === 'aim' && S.thrower === pid;
  vic.hidden = !stealing;
  $('#pad').hidden = stealing || lobbyish;
  $('#pad').classList.toggle('throw', aiming);
  if (stealing) {
    const key = ph + S.players.map(p => p.id + p.score).join();
    if (vic.dataset.key !== key) {
      vic.dataset.key = key;
      vic.innerHTML = S.players.filter(p => p.id !== pid).map(p => `<button data-id="${p.id}" style="background:${p.color}">${esc(p.name)} · ${p.score}</button>`).join('');
      vic.querySelectorAll('button').forEach(b => b.onclick = () => { socket.emit('steal', b.dataset.id); vib(80); vic.querySelectorAll('button').forEach(x => x.disabled = true); });
    }
  } else vic.dataset.key = '';
  cream(me, ph, lobbyish);

  if (ph === 'lobby') st = isVip ? `Pokój ${S.code}. Stwórz postać, a gdy wszyscy dołączą – „Zaczynamy!”` : `Pokój ${S.code}. Stwórz postać i czekaj na start…`;
  else if (ph === 'intro') st = `Runda ${S.round.no}: ${S.round.name}!`;
  else if (ph === 'end') {
    const won = S.winner === pid, fan = S.fans.includes(pid);
    st = won ? 'Zwycięstwo! Jesteś na szczycie!' : fan ? `Wygrywa ${name(S.winner)} – trafny typ!` : `Wygrywa ${name(S.winner)}. Zajmujesz ${S.ranking.indexOf(pid) + 1}. miejsce.`;
  } else if (ph === 'bet') {
    if (me.bet) st = 'Stawka przyjęta – za chwilę pytanie';
    else { colOn = true; st = `Kategoria: ${S.category}${S.diff ? ` (${['', 'łatwe', 'średnie', 'trudne'][S.diff]} pytanie)` : ''}. Ile stawiasz?`; }
    labels = S.bets.map(String);
  } else if (ph === 'finalists') {
    if (finalist) st = 'Jesteś w finale! Przygotuj się…';
    else {
      labels = fin.map(name);
      colOn = !me.picked;
      st = me.picked ? 'Typ oddany – trzymaj kciuki!' : 'Kto wygra finał? Wybierz swojego faworyta';
    }
  } else if (ph === 'steal') {
    st = stealing ? `Komu kradniesz ${S.steal} pkt?` : `${name(S.thief)} wybiera, komu ukraść punkty…`;
  } else if (ph === 'aim') {
    if (aiming) { redOn = true; st = `Celownik skacze po graczach na TV – wciśnij czerwony, by rzucić! Uwaga: trafiając siebie tracisz premię i ${S.cake} pkt`; }
    else st = `${name(S.thrower)} celuje tortem… uwaga!`;
  } else if (ph === 'reveal') {
    if (inFinal && !finalist) st = S.winner ? `${name(S.winner)} na szczycie!` : 'Kibicuj!';
    else if (S.victim === pid) st = `${name(S.thief)} kradnie Ci ${S.steal} pkt!`;
    else if (S.target === pid && S.thrower === pid) st = `Ups! Tort we własną twarz! −${S.cake} pkt. Przy następnym pytaniu zetrzesz krem.`;
    else if (S.target === pid) st = `${name(S.thrower)} trafia Cię tortem! −${S.cake} pkt. Przy następnym pytaniu zetrzesz krem.`;
    else if (S.thrower === pid && S.target) st = `Trafienie: ${name(S.target)}! A Ty: +${me.gain}`;
    else if (inFinal) { const g = me.gain; st = S.winner === pid ? 'Jesteś na szczycie!' : g > 0 ? `Dobrze! +${g} w górę` : g < 0 ? 'Pudło! Szczebel w dół' : 'Bez zmian'; }
    else { const g = me.gain; st = g > 0 ? `Dobrze! +${g}` : g < 0 ? `Pudło! −${-g}` : myPick !== null ? 'Niestety źle' : 'Bez punktów'; }
  } else if (ph === 'q') {
    if (type === 'buzz') {
      if (S.out.includes(pid)) st = 'Odpadasz w tym pytaniu';
      else if (S.holder === pid) { colOn = true; st = 'Twoja kolej – odpowiadaj z tym, co widać na TV!'; }
      else if (S.holder) st = `${name(S.holder)} odpowiada…`;
      else { redOn = true; st = 'Wciśnij czerwony, gdy znasz odpowiedź!'; }
    } else if (type === 'final' && !finalist) {
      st = 'Finał trwa – kibicuj na telewizorze!';
    } else if (type === 'thief' && S.out.includes(pid)) st = `Źle! −${S.thiefMiss} pkt – czekaj na kolejne pytanie`;
    else {
      colOn = myPick === null && !me.answered;
      st = colOn ? (type === 'thief' ? 'Odpowiedz pierwszy i kradnij!' : type === 'cake' ? 'Odpowiedz najszybciej i rzucaj tortem!' : 'Wybierz kolor odpowiedzi!') : 'Odpowiedź wysłana';
      if (colOn && me.cream > 0) st = 'Masz krem na ekranie – zetrzyj go palcem!';
    }
  }
  const red = $('#red');
  red.disabled = !redOn; red.classList.toggle('live', redOn);
  setButtons(colOn, labels);
  btns.forEach((b, k) => b.classList.toggle('pick', myPick === k && (type !== 'buzz' || ph === 'reveal') && ph !== 'finalists' && ph !== 'bet'));
  $('#status').textContent = st;
}
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

$('#red').addEventListener('pointerdown', e => {
  e.preventDefault(); if ($('#red').disabled) return;
  if (S && S.phase === 'aim' && S.thrower === pid && S.aim) {
    // rzut tortem: wysyłamy, na kim był celownik w chwili wciśnięcia (ten sam rachunek co na TV)
    const a = S.aim, t = Date.now() + offset;
    socket.emit('throw', a.order[(a.start + Math.max(0, Math.floor((t - a.t0) / a.step))) % a.order.length]); vib([40, 30, 120]);
  } else { socket.emit('press', 'red'); vib(80); }
  $('#red').disabled = true; $('#red').classList.remove('live');
});
document.querySelectorAll('.cb').forEach(b => b.addEventListener('pointerdown', e => {
  e.preventDefault(); if (b.disabled) return;
  const k = +b.dataset.k;
  if (S && S.phase === 'q') myPick = k;
  socket.emit('press', k); vib(30);
  document.querySelectorAll('.cb').forEach(x => x.disabled = true);
  b.classList.add('pick');
}));
$('#start').onclick = () => socket.emit('game:start');

/* ustawienia gry dla pierwszego gracza: skrót nad przyciskiem startu, a po dotknięciu panel z opcjami */
let panelOpen = false;
function settings(show) {
  const st = S.settings, sum = $('#psum'), pan = $('#ppanel');
  if (!show || !st) { pan.hidden = true; panelOpen = false; return; }
  const n = S.allRounds.length - st.off.length;
  sum.textContent = `Gra: ${S.lengths.find(l => l.id === st.len).name.toLowerCase()} · ${n} ${n === 1 ? 'runda' : n < 5 ? 'rundy' : 'rund'} · ok. ${st.minutes} min ✎`;
  sum.setAttribute('aria-expanded', panelOpen);
  pan.hidden = !panelOpen;
  if (!panelOpen) return;
  pan.innerHTML = `<b>Długość gry</b><div class="prow">${S.lengths.map(l => `<button class="opt${st.len === l.id ? ' on' : ''}" data-len="${l.id}">${esc(l.name)}<small>${l.count} pyt./rundę</small></button>`).join('')}</div>
    <b>Rundy</b><div class="prow rounds">${S.allRounds.map(r => `<button class="opt${st.off.includes(r.type) ? '' : ' on'}" data-round="${r.type}">${st.off.includes(r.type) ? '' : '✓ '}${esc(r.name)}</button>`).join('')}</div>
    <div class="mut">${st.questions} pytań · ok. ${st.minutes} min</div>
    <button class="btn" id="pclose">Gotowe</button>`;
  pan.querySelectorAll('[data-len]').forEach(b => b.onclick = () => { socket.emit('settings', { len: b.dataset.len }); vib(20); });
  pan.querySelectorAll('[data-round]').forEach(b => b.onclick = () => { socket.emit('settings', { toggle: b.dataset.round }); vib(20); });
  $('#pclose').onclick = () => { panelOpen = false; render(); };
}
$('#psum').onclick = () => { panelOpen = !panelOpen; render(); };

/* krem z tortu: plamy na pilocie, które trzeba zetrzeć palcem, zanim da się odpowiedzieć */
const creamEl = document.createElement('div');
creamEl.className = 'cream'; creamEl.hidden = true;
creamEl.innerHTML = '<b class="creamtxt"></b>';
$('#pad').appendChild(creamEl);
let blobs = [], creamKey = '', lastSent = 1;
function cream(me, ph, lobbyish) {
  const show = me.cream > 0 && !lobbyish;
  const live = show && !me.creamLock && (ph === 'q' || ph === 'bet');
  const key = show ? qKey + '|' + (me.creamLock ? 'lock' : 'live') : '';
  if (key !== creamKey) {
    creamKey = key;
    creamEl.querySelectorAll('i').forEach(b => b.remove());
    blobs = [];
    if (show) {
      // plamy rozłożone po całym pilocie, część większa, część mniejsza; im mniej kremu zostało, tym mniej plam
      const n = Math.max(3, Math.round(16 * me.cream));
      for (let k = 0; k < n; k++) {
        const b = document.createElement('i');
        const sz = 26 + Math.random() * 26, x = 6 + ((k * 37) % 88) + Math.random() * 6, y = 4 + ((k * 61) % 90) + Math.random() * 4;
        b.style.cssText = `left:${x}%;top:${y}%;width:${sz}vmin;height:${sz * (0.7 + Math.random() * 0.4)}vmin;--r:${Math.random() * 360}deg`;
        if (k % 5 === 2) b.classList.add('pink');
        creamEl.insertBefore(b, creamEl.firstChild);
        blobs.push({ el: b, life: 1 });
      }
      lastSent = me.cream;
    }
  }
  creamEl.hidden = !show;
  creamEl.classList.toggle('live', live);
  const tx = creamEl.querySelector('.creamtxt');
  tx.textContent = 'Zetrzyj krem palcem!'; tx.hidden = !live;
}
function wipeAt(x, y) {
  if (!creamEl.classList.contains('live')) return;
  let hit = false;
  for (const b of blobs) {
    if (b.life <= 0) continue;
    const r = b.el.getBoundingClientRect();
    const dx = (x - (r.left + r.width / 2)) / (r.width / 2 + 20), dy = (y - (r.top + r.height / 2)) / (r.height / 2 + 20);
    if (dx * dx + dy * dy > 1) continue;
    b.life = Math.max(0, b.life - 0.12); hit = true;
    b.el.style.opacity = b.life; b.el.style.transform = `translate(-50%,-50%) rotate(var(--r)) scale(${0.55 + 0.45 * b.life})`;
  }
  if (!hit) return;
  const left = blobs.reduce((s, b) => s + b.life, 0) / blobs.length;
  if (left <= 0.04 || lastSent - left > 0.08) {
    lastSent = left; socket.emit('wipe', left <= 0.04 ? 0 : left); vib(left <= 0.04 ? [30, 30, 60] : 8);
  }
  if (left <= 0.04) { creamEl.classList.remove('live'); creamEl.hidden = true; }
}
creamEl.addEventListener('pointerdown', e => { e.preventDefault(); creamEl.setPointerCapture(e.pointerId); wipeAt(e.clientX, e.clientY); });
creamEl.addEventListener('pointermove', e => { if (e.buttons || e.pointerType === 'touch') wipeAt(e.clientX, e.clientY); });
}
