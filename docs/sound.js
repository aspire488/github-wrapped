// All sound is made here with the Web Audio API: no files to load, nothing licensed.
// It starts only after a click or tap (browsers block sound before that). A mute choice is remembered.
let ctx, out, music, timer, step = 0, next = 0;
// Storage can be blocked (strict cookie settings): then the choice just isn't remembered.
const saved = k => { try { return localStorage.getItem(k); } catch { return null; } };
export let muted = saved('wrapped-muted') === '1';

const BPM = 104, SIXTEENTH = 60 / BPM / 4;
// Am, F, C, G: one bar each. Root notes as MIDI numbers.
const CHORDS = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]];
const hz = m => 440 * 2 ** ((m - 69) / 12);

function tone(dest, at, freq, len, { type = 'sine', gain = 0.2, attack = 0.005, to = null } = {}) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, at);
  if (to) o.frequency.exponentialRampToValueAtTime(to, at + len);
  g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(gain, at + attack); g.gain.exponentialRampToValueAtTime(0.0001, at + len);
  o.connect(g).connect(dest); o.start(at); o.stop(at + len + 0.05);
}
let noiseBuf;
function hat(at, gain) {
  noiseBuf ??= (() => { const b = ctx.createBuffer(1, ctx.sampleRate * 0.05, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; })();
  const n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  n.buffer = noiseBuf; f.type = 'highpass'; f.frequency.value = 7000; g.gain.setValueAtTime(gain, at); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.04);
  n.connect(f).connect(g).connect(music); n.start(at);
}
// One sixteenth note of the loop.
function bar(at, i) {
  const chord = CHORDS[Math.floor(i / 16) % 4], beat = i % 16;
  if (beat === 0) for (const m of chord) tone(music, at, hz(m), SIXTEENTH * 16, { type: 'triangle', gain: 0.035, attack: 0.4 }); // pad
  if (beat % 4 === 0) tone(music, at, hz(chord[0] - 12), SIXTEENTH * 3, { type: 'sawtooth', gain: 0.05, attack: 0.01 }); // bass
  if (beat % 2 === 0) tone(music, at, hz(chord[(beat / 2) % 3] + 12 + (beat % 8 === 6 ? 12 : 0)), SIXTEENTH * 1.6, { type: 'square', gain: 0.012 }); // arpeggio
  if (beat % 4 === 2) hat(at, 0.05);
}
function schedule() {
  while (next < ctx.currentTime + 0.2) { bar(next, step++); next += SIXTEENTH; }
}

function wake() {
  if (!ctx) {
    ctx = new AudioContext();
    out = ctx.createGain(); out.connect(ctx.destination);
    music = ctx.createGain(); music.gain.value = 0; music.connect(out);
    document.addEventListener('visibilitychange', () => (document.hidden ? ctx.suspend() : !muted && ctx.resume()));
  }
  out.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.05);
  if (ctx.state === 'suspended' && !muted && !document.hidden) ctx.resume();
  return ctx;
}

// Call from a click or tap. Fades the loop in; calling again does nothing.
export function startMusic() {
  try {
    wake();
    if (timer) return;
    next = ctx.currentTime + 0.05; step = 0;
    music.gain.cancelScheduledValues(ctx.currentTime); music.gain.setTargetAtTime(1, ctx.currentTime, 0.8);
    timer = setInterval(schedule, 50); schedule();
  } catch { /* no Web Audio: the story plays silent */ }
}
export function stopMusic() {
  if (!timer) return;
  music.gain.setTargetAtTime(0, ctx.currentTime, 0.4);
  clearInterval(timer); timer = null; // notes already scheduled fade out with the gain
}
export function setMuted(on) {
  muted = on; try { localStorage.setItem('wrapped-muted', on ? '1' : '0'); } catch { /* not remembered */ }
  if (ctx) { out.gain.setTargetAtTime(on ? 0 : 1, ctx.currentTime, 0.05); if (!on && !document.hidden) ctx.resume(); }
}

// A burst of filtered noise whose filter slides from one frequency to another: whooshes, swishes and thuds.
function noise(len, type, from, to, gain) {
  const t = ctx.currentTime, b = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * len), ctx.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  n.buffer = b; f.type = type; f.Q.value = 1.2; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + len * 0.35); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  n.connect(f).connect(g).connect(out); n.start(t);
}

// Effects. Each is a few notes or a puff of noise; none plays while muted.
const C5 = 72;
const SFX = {
  card: () => noise(0.35, 'bandpass', 400, 3200, 0.22), // whoosh: filtered air sweeping up
  pop: () => { tone(out, ctx.currentTime, 520, 0.1, { type: 'sine', gain: 0.16, to: 1100 }); noise(0.03, 'highpass', 3000, 3000, 0.08); },
  roll: () => { for (let i = 0; i < 14; i++) tone(out, ctx.currentTime + i * 0.085 * (1 + i / 20), 1800 + i * 40, 0.025, { type: 'square', gain: 0.025 }); },
  boom: () => { tone(out, ctx.currentTime, 150, 0.5, { type: 'sine', gain: 0.3, to: 45 }); noise(0.25, 'lowpass', 900, 200, 0.15); },
  sparkle: () => { for (let i = 0; i < 9; i++) tone(out, ctx.currentTime + i * 0.05, hz(84 + [0, 4, 7, 11, 12, 16, 19, 23, 24][i]), 0.4, { type: 'sine', gain: 0.06 }); noise(0.5, 'highpass', 6000, 9000, 0.06); },
  spin: () => { noise(1.6, 'bandpass', 200, 1400, 0.16); tone(out, ctx.currentTime, 110, 1.6, { type: 'triangle', gain: 0.06, to: 330 }); }, // globe winding up
  fly: () => { noise(1.3, 'lowpass', 300, 2400, 0.2); tone(out, ctx.currentTime + 0.1, 220, 1.1, { type: 'sine', gain: 0.04, to: 520 }); }, // jet passing over
  ping: () => [0, 1.2].forEach(d => tone(out, ctx.currentTime + d, 1320, 0.9, { type: 'sine', gain: 0.09, attack: 0.002 })), // sonar
  flip: () => noise(0.25, 'bandpass', 2500, 600, 0.18),
  shine: () => [0, 7, 12].forEach((n, i) => tone(out, ctx.currentTime + i * 0.06, hz(96 + n), 0.6, { type: 'sine', gain: 0.04 })),
  right: () => [0, 4, 7].forEach((n, i) => tone(out, ctx.currentTime + i * 0.07, hz(C5 + n), 0.35, { type: 'sine', gain: 0.12 })),
  wrong: () => tone(out, ctx.currentTime, 330, 0.45, { type: 'sawtooth', gain: 0.05, to: 160 }),
  reveal: () => [0, 4].forEach((n, i) => tone(out, ctx.currentTime + i * 0.08, hz(84 + n), 0.5, { type: 'sine', gain: 0.1 })),
  fanfare: () => [0, 4, 7, 12].forEach((n, i) => tone(out, ctx.currentTime + i * 0.12, hz(60 + n), i === 3 ? 1 : 0.3, { type: 'triangle', gain: 0.12 })),
};
export function sfx(name) {
  if (muted || !ctx || ctx.state !== 'running') return;
  try { SFX[name](); } catch { /* sound is never worth breaking the story */ }
}
