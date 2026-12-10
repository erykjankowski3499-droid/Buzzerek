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

function join(code, name, cb) {
  socket.emit('player:join', { code, name, pid }, r => cb && cb(r));
}
// Po odświeżeniu strony spróbuj od razu wrócić do ostatniego pokoju.
const lastCode = store.get('buzz_code'), lastName = store.get('buzz_name');
if (lastCode && lastName && (!params.get('code') || params.get('code').toUpperCase() === lastCode)) {
  socket.once('connect', () => join(lastCode, lastName, r => {
    if (r && r.ok) { joined = r.code; $('#join').hidden = true; $('#ctl').hidden = false; keepAwake(); }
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
    $('#join').hidden = true; $('#ctl').hidden = false; keepAwake(); vib(40);
  });
});
// Po zerwaniu połączenia (np. wygaszony ekran) wracamy do tego samego pokoju jako ten sam gracz.
socket.on('connect', () => {
  if (joined) join(joined, store.get('buzz_name'), r => { if (!r || !r.ok) backToJoin(r && r.error); });
});
socket.on('disconnect', () => { if (joined) $('#status').textContent = 'Łączę ponownie…'; });
function backToJoin(msg) {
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
  const me = pid;
  if (b.phase === 'aim' && a.phase !== 'aim' && b.thrower === me) vib([40, 40, 40]);
  if (b.phase === 'reveal' && a.phase !== 'reveal') {
    if (b.hit === me) vib([150, 60, 150]);
    else { const g = (b.players.find(p => p.id === me) || {}).gain || 0; if (g > 0) vib(60); else if (g < 0) vib([60, 40, 60]); }
  }
  if (b.phase === 'intro' && a.phase !== 'intro') vib(30);
}

function render() {
  const me = S.players.find(p => p.id === pid);
  if (!me) return backToJoin('Wypadłeś z pokoju – dołącz ponownie.');
  $('#myav').style.background = me.color; $('#myav').textContent = me.name[0].toUpperCase();
  $('#myname').textContent = me.name; $('#myscore').textContent = me.score;
  const pie = S.round && S.round.type === 'pie' && S.phase !== 'lobby' && S.phase !== 'end';
  $('#mylives').innerHTML = pie ? [0, 1].map(n => `<i class="${n < me.lives ? '' : 'x'}"></i>`).join('') : '';

  const type = S.round && S.round.type, ph = S.phase;
  const name = id => (S.players.find(p => p.id === id) || { name: '?' }).name;
  let st = '', redOn = false, colOn = false;
  const isVip = S.vip === pid;
  $('#vip').hidden = !(isVip && (ph === 'lobby' || ph === 'end'));
  $('#start').textContent = ph === 'end' ? 'Zagraj jeszcze raz' : 'Zaczynamy!';
  $('#leave').hidden = !(ph === 'lobby' || ph === 'end');

  if (ph === 'lobby') st = isVip ? `Jesteś w pokoju ${S.code}. Gdy wszyscy dołączą, wciśnij „Zaczynamy!”` : `Jesteś w pokoju ${S.code}. Czekamy na start…`;
  else if (ph === 'intro') st = S.round.name + '!';
  else if (ph === 'end') st = 'Koniec gry! Zobacz wyniki na telewizorze.';
  else if (ph === 'aim') {
    if (S.thrower === pid) { redOn = true; st = 'Rzucaj! Czerwony, gdy celownik jest nad ofiarą'; }
    else st = `${name(S.thrower)} celuje… uważaj!`;
  } else if (ph === 'reveal') {
    if (type === 'pie' && S.hit === pid) st = me.lives > 0 ? 'Oberwałeś tortem!' : 'Oberwałeś i odpadasz!';
    else if (type === 'pie' && S.thrower === pid && S.hit) st = S.hit === pid ? 'Ups…' : `Trafiony: ${name(S.hit)}!`;
    else { const g = me.gain; st = g > 0 ? `Dobrze! +${g}` : g < 0 ? `Pudło! −${-g}` : myPick !== null ? 'Niestety źle' : 'Bez punktów'; }
  } else if (ph === 'q') {
    if (type === 'fast') { colOn = myPick === null && !me.answered; st = colOn ? 'Wybierz kolor odpowiedzi!' : `Zablokowano: ${myPick !== null ? CNAME[myPick] : 'odpowiedź wysłana'}`; }
    else if (type === 'buzz') {
      if (S.out.includes(pid)) st = 'Odpadasz w tym pytaniu';
      else if (S.holder === pid) { colOn = true; st = 'Twoja kolej – odpowiadaj!'; }
      else if (S.holder) st = `${name(S.holder)} odpowiada…`;
      else { redOn = true; st = 'Wciśnij czerwony!'; }
    } else {
      if (me.lives <= 0) st = 'Odpadłeś – kibicuj!';
      else if (me.answered || myPick !== null) st = 'Źle – czekaj na kolejne pytanie';
      else { colOn = true; st = 'Odpowiedz pierwszy i zdobądź tort!'; }
    }
  }
  const red = $('#red');
  red.disabled = !redOn; red.classList.toggle('live', redOn);
  document.querySelectorAll('.cb').forEach((b, k) => {
    b.disabled = !colOn;
    b.classList.toggle('pick', myPick === k && (type !== 'buzz' || ph === 'reveal'));
  });
  $('#status').textContent = st;
}

$('#red').addEventListener('pointerdown', e => {
  e.preventDefault(); if ($('#red').disabled) return;
  socket.emit('press', 'red'); vib(80);
  $('#red').disabled = true; $('#red').classList.remove('live');
});
document.querySelectorAll('.cb').forEach(b => b.addEventListener('pointerdown', e => {
  e.preventDefault(); if (b.disabled) return;
  const k = +b.dataset.k; myPick = k;
  socket.emit('press', k); vib(30);
  document.querySelectorAll('.cb').forEach(x => x.disabled = true);
  b.classList.add('pick');
}));
$('#start').onclick = () => socket.emit('game:start');
}
