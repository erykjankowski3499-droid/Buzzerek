// Muzyka w tle na TV – generowana na żywo (Web Audio), bez plików.
// Nastrój zmienia się z fazą gry: luz w poczekalni, napięcie przy pytaniach, energia w finale, fanfary na koniec.
// Zmiana nastroju następuje na początku taktu, żeby nie rwać rytmu.

const N = m => 440 * Math.pow(2, (m - 69) / 12);          // numer MIDI → Hz

// akordy jako numery MIDI (dół = bas)
const C = [48, 60, 64, 67], Am = [45, 60, 64, 69], F = [41, 60, 65, 69], G = [43, 59, 62, 67];
const Dm = [50, 62, 65, 69], E = [40, 59, 64, 68];

const MOODS = {
  //        tempo  progresja        stopa        werbel       hi-hat       bas (16-tki)  akordy    arpeggio  głośność
  lobby: { bpm: 104, prog: [C, Am, F, G], kick: 0x8888, snare: 0x0808, hat: 0xaaaa, bass: 0x8a8a, stab: 0x2222, arp: 0, vol: .9, lead: 1 },
  show:  { bpm: 112, prog: [F, G, C, Am], kick: 0x8888, snare: 0x0808, hat: 0xaaaa, bass: 0x8888, stab: 0x2222, arp: 0, vol: .8, lead: 0 },
  tense: { bpm: 122, prog: [Am, F, Dm, E], kick: 0x8080, snare: 0, hat: 0xffff, bass: 0xaaaa, stab: 0, arp: 1, vol: .6, lead: 0 },
  final: { bpm: 132, prog: [Am, F, C, G], kick: 0x8888, snare: 0x0808, hat: 0xffff, bass: 0xaaaa, stab: 0, arp: 1, vol: .85, lead: 0 },
  end:   { bpm: 118, prog: [C, F, G, C], kick: 0x8888, snare: 0x0808, hat: 0xaaaa, bass: 0x8a8a, stab: 0xaaaa, arp: 1, vol: 1, lead: 1 }
};
// prosta, chwytliwa melodia lobby (stopnie względem toniki C5, -1 = pauza), 16 kroków na takt × 4 takty
const LEAD = [
  [0, -1, 4, -1, 7, -1, 4, -1, 9, -1, 7, -1, 4, -1, -1, -1],
  [9, -1, 7, -1, 4, -1, 0, -1, 2, -1, 4, -1, -1, -1, -1, -1],
  [5, -1, 9, -1, 12, -1, 9, -1, 10, -1, 9, -1, 5, -1, -1, -1],
  [7, -1, 11, -1, 14, -1, 11, -1, 7, -1, 5, -1, 2, -1, -1, -1]
];

export function createMusic(ac) {
  const master = ac.createGain(); master.gain.value = 0; master.connect(ac.destination);
  const comp = ac.createDynamicsCompressor(); comp.connect(master);
  const noise = ac.createBuffer(1, ac.sampleRate * 0.5, ac.sampleRate);
  { const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }

  let key = 'lobby', mood = MOODS.lobby, want = 'lobby', step = 0, next = 0, on = false, timer = null, base = 0.32;

  function env(g, t, peak, dur, attack = 0.005) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  }
  function osc(type, f, t, dur, peak, cutoff) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    let out = o;
    if (cutoff) { const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = cutoff; o.connect(lp); out = lp; }
    out.connect(g).connect(comp); env(g, t, peak, dur);
    o.start(t); o.stop(t + dur + 0.02);
  }
  function kick(t) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    o.connect(g).connect(comp); env(g, t, 0.9, 0.18, 0.002);
    o.start(t); o.stop(t + 0.2);
  }
  function hiss(t, dur, peak, freq, type = 'highpass') {
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noise; f.type = type; f.frequency.value = freq;
    s.connect(f).connect(g).connect(comp); env(g, t, peak, dur, 0.001);
    s.start(t, Math.random() * 0.3); s.stop(t + dur + 0.02);
  }

  function play(i, t, spb) {
    const m = mood, bar = (i >> 4) & 3, s = i & 15, bit = 1 << (15 - s), ch = m.prog[bar], v = m.vol;
    if (!v) return;
    const sx = spb / 4;                                          // długość 16-tki
    if (m.kick & bit) kick(t);
    if (m.snare & bit) hiss(t, 0.14, 0.35 * v, 1800, 'bandpass');
    if (m.hat & bit) hiss(t, s % 2 ? 0.03 : 0.05, (s % 4 === 2 ? 0.16 : 0.09) * v, 7000);
    if (m.bass & bit) osc('sawtooth', N(ch[0] - 12 + (s % 4 === 2 && m.bass === 0x8a8a ? 12 : 0)), t, sx * 1.6, 0.32 * v, 420);
    if (m.stab & bit) for (const n of ch.slice(1)) osc('triangle', N(n), t, sx * 1.4, 0.09 * v, 2400);
    if (m.arp) { const n = ch[1 + (s % 3)] + 12 * (s % 6 < 3 ? 0 : 1); osc('square', N(n), t, sx * 0.8, 0.035 * v, 3200); }
    if (m.lead) { const d = LEAD[bar][s]; if (d >= 0) osc('triangle', N(72 + d), t, sx * 1.8, 0.11 * v, 4000); }
  }

  function tick() {
    if (next < ac.currentTime) next = ac.currentTime + 0.05;   // karta była w tle – nie nadrabiamy zaległych nut
    while (next < ac.currentTime + 0.15) {
      if ((step & 15) === 0 && want !== key) { key = want; mood = MOODS[key]; step = 0; }   // nowy nastrój od początku taktu
      play(step, next, 60 / mood.bpm);
      next += 60 / mood.bpm / 4; step++;
    }
  }

  return {
    setMood(m) { if (MOODS[m]) want = m; },
    get on() { return on; },
    start() {
      if (on) return; on = true;
      next = ac.currentTime + 0.1; step = 0; key = want; mood = MOODS[key];
      master.gain.cancelScheduledValues(ac.currentTime);
      master.gain.setTargetAtTime(base, ac.currentTime, 0.4);
      timer = setInterval(tick, 40); tick();
    },
    stop() {
      if (!on) return; on = false; clearInterval(timer);
      master.gain.setTargetAtTime(0, ac.currentTime, 0.15);
    },
    // chwilowe ściszenie pod efekt dźwiękowy (np. buzzer, fanfary)
    duck(sec = 1.2) {
      if (!on) return;
      const t = ac.currentTime;
      master.gain.cancelScheduledValues(t);
      master.gain.setTargetAtTime(base * 0.35, t, 0.03);
      master.gain.setTargetAtTime(base, t + sec, 0.4);
    }
  };
}

// Która muzyka pasuje do stanu gry.
export function moodForState(S) {
  if (!S) return 'lobby';
  const ph = S.phase, type = S.round && S.round.type;
  if (ph === 'lobby') return 'lobby';
  if (ph === 'end') return 'end';
  if (type === 'final' || ph === 'finalists') return ph === 'q' || ph === 'finalists' ? 'final' : 'show';
  if (ph === 'q' || ph === 'bet' || ph === 'steal' || ph === 'aim') return 'tense';
  return 'show';
}
