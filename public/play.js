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
  offset = st.serverNow - Date.now();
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
  if (b.phase === 'reveal' && a.phase !== 'reveal') {
    if (b.victim === pid) vib([150, 60, 150]);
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
  if (!me) return backToJoin('Wypadłeś z pokoju – dołącz ponownie.');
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
  $('#start').textContent = ph === 'end' ? 'Zagraj jeszcze raz' : 'Zaczynamy!';
  $('#leave').hidden = !lobbyish;
  document.body.classList.toggle('lobbyish', lobbyish);
  window.dispatchEvent(new CustomEvent('look:state', { detail: { look: me.look, visible: lobbyish } }));

  // lista ofiar dla złodzieja
  const vic = $('#victims');
  const stealing = ph === 'steal' && S.thief === pid;
  vic.hidden = !stealing;
  $('#pad').hidden = stealing || lobbyish;
  if (stealing) {
    const key = S.players.map(p => p.id + p.score).join();
    if (vic.dataset.key !== key) {
      vic.dataset.key = key;
      vic.innerHTML = S.players.filter(p => p.id !== pid).map(p => `<button data-id="${p.id}" style="background:${p.color}">${esc(p.name)} · ${p.score}</button>`).join('');
      vic.querySelectorAll('button').forEach(b => b.onclick = () => { socket.emit('steal', b.dataset.id); vib(80); vic.querySelectorAll('button').forEach(x => x.disabled = true); });
    }
  } else vic.dataset.key = '';

  if (ph === 'lobby') st = isVip ? `Pokój ${S.code}. Stwórz postać, a gdy wszyscy dołączą – „Zaczynamy!”` : `Pokój ${S.code}. Stwórz postać i czekaj na start…`;
  else if (ph === 'intro') st = `Runda ${S.round.no}: ${S.round.name}!`;
  else if (ph === 'end') {
    const won = S.winner === pid, fan = S.fans.includes(pid);
    st = won ? 'Wygrałeś! Jesteś mistrzem!' : fan ? `Wygrał ${name(S.winner)} – dobrze typowałeś!` : `Wygrał ${name(S.winner)}. Zajmujesz ${S.ranking.indexOf(pid) + 1}. miejsce.`;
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
  } else if (ph === 'reveal') {
    if (inFinal && !finalist) st = S.winner ? `${name(S.winner)} na szczycie!` : 'Kibicuj!';
    else if (S.victim === pid) st = `${name(S.thief)} ukradł Ci ${S.steal} pkt!`;
    else if (inFinal) { const g = me.gain; st = S.winner === pid ? 'Jesteś na szczycie!' : g > 0 ? `Dobrze! +${g} w górę` : g < 0 ? 'Pudło! Szczebel w dół' : 'Bez zmian'; }
    else { const g = me.gain; st = g > 0 ? `Dobrze! +${g}` : g < 0 ? `Pudło! −${-g}` : myPick !== null ? 'Niestety źle' : 'Bez punktów'; }
  } else if (ph === 'q') {
    if (type === 'buzz') {
      if (S.out.includes(pid)) st = 'Odpadasz w tym pytaniu';
      else if (S.holder === pid) { colOn = true; st = 'Twoja kolej – odpowiadaj!'; }
      else if (S.holder) st = `${name(S.holder)} odpowiada…`;
      else { redOn = true; st = 'Wciśnij czerwony!'; }
    } else if (type === 'final' && !finalist) {
      st = 'Finał trwa – kibicuj na telewizorze!';
    } else if (type === 'thief' && S.out.includes(pid)) st = 'Źle – czekaj na kolejne pytanie';
    else {
      colOn = myPick === null && !me.answered;
      st = colOn ? (type === 'thief' ? 'Odpowiedz pierwszy i kradnij!' : 'Wybierz kolor odpowiedzi!') : 'Odpowiedź wysłana';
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
  socket.emit('press', 'red'); vib(80);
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
}
