// GitHub Wrapped launch reel soundtrack: 35 s, all synthesized with the Web Audio API (no samples).
// Same musical identity as docs/sound.js (Am F C G, triangle pad, sawtooth bass, square arp, noise hats and SFX recipes),
// raised with detuned stacks, filter sweeps, generated-noise convolver reverb, ping-pong delay, sidechain pump,
// a master compressor and a soft saturator. Rendered offline, so the result is identical every time.
export const BPM = 120;
const SR = 48000, DUR = 35, BEAT = 60 / BPM, BAR = BEAT * 4, T0 = 4; // music starts at 4.0 s, one chord per 2 s bar
const CHORDS = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]]; // Am, F, C, G (MIDI), as in sound.js
const hz = m => 440 * 2 ** ((m - 69) / 12);
const chordAt = t => CHORDS[Math.floor((t - T0) / BAR + 1e-9) % 4];
const PEAK = 0.885; // about -1.06 dBFS sample peak after render
const DRIVE = 1.5;  // master saturation: more = louder and denser

// Seeded random so every render is bit-identical.
const rng = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

export async function renderSoundtrack() {
  const ctx = new OfflineAudioContext(2, SR * DUR, SR);
  const rand = rng(20260);
  const g = (v = 1) => { const n = ctx.createGain(); n.gain.value = v; return n; };
  const pan = v => { const p = ctx.createStereoPanner(); p.pan.value = v; return p; };
  const filt = (type, f, q = 0.7) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };

  // ---- master chain: buses -> gap -> mix -> compressor -> makeup -> saturator -> fade -> out
  const gap = g(1), mix = g(1);
  gap.connect(mix);
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -20; comp.knee.value = 10; comp.ratio.value = 3.5; comp.attack.value = 0.008; comp.release.value = 0.2;
  const makeup = g(0.7);
  const sat = ctx.createWaveShaper();
  sat.curve = Float32Array.from({ length: 4097 }, (_, i) => Math.tanh(((i / 2048) - 1) * DRIVE) / Math.tanh(DRIVE));
  sat.oversample = '4x';
  const fade = g(1);
  mix.connect(comp); comp.connect(makeup); makeup.connect(sat); sat.connect(fade); fade.connect(ctx.destination);
  // Final ring-out: gone by 34.9 s.
  fade.gain.setValueAtTime(1, 33.6);
  fade.gain.setValueCurveAtTime(Float32Array.from({ length: 128 }, (_, i) => 0.5 + 0.5 * Math.cos(Math.PI * i / 127)), 33.6, 1.3);
  // Tiny breath of silence right before each big hit (3.93-4.0 and 28.93-29.0) so the hit lands harder.
  for (const t of [4, 29]) { gap.gain.setValueAtTime(1, t - 0.075); gap.gain.linearRampToValueAtTime(0, t - 0.065); gap.gain.setValueAtTime(1, t); }

  // ---- reverb: convolver built from generated decaying noise that darkens as it decays
  const irLen = Math.floor(SR * 3.4), ir = ctx.createBuffer(2, irLen, SR);
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c); let y = 0;
    for (let i = 0; i < irLen; i++) {
      const t = i / SR, a = 0.1 + 0.8 * Math.exp(-t / 0.55);
      y += ((rand() * 2 - 1) - y) * a;
      d[i] = i < 720 ? 0 : y * Math.exp(-6.91 * t / 2.9) * Math.min(1, t / 0.02);
    }
  }
  const revIn = g(1), conv = ctx.createConvolver(); conv.buffer = ir;
  const revHP = filt('highpass', 220), revWet = g(0.9);
  revIn.connect(conv); conv.connect(revHP); revHP.connect(revWet); revWet.connect(mix);
  const bus = (level, rv = 0, dest = gap) => { const b = g(level); b.connect(dest); if (rv) b.connect(g(rv)).connect(revIn); return b; };

  const droneBus = bus(1, 0.1), drums = bus(1.3, 0.1), fx = bus(0.8, 0.45), finale = bus(1, 0.7);
  const musicIn = g(1), pump = g(1), musicBus = bus(0.8, 0.22);
  musicIn.connect(pump); pump.connect(musicBus);
  const duck = (at, depth, rec = 0.1) => { pump.gain.setValueAtTime(depth, at); pump.gain.setTargetAtTime(1, at + 0.03, rec); };

  // ---- noise source
  const NL = 6, nb = ctx.createBuffer(1, SR * NL, SR), nd = nb.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = rand() * 2 - 1;

  // ---- building blocks
  // Oscillator stack (detunes in cents) -> lowpass sweep -> envelope -> panner.
  function voice(dest, at, freq, len, o = {}) {
    const { type = 'sawtooth', detunes = [0], gain = 0.1, attack = 0.01, hold = 0, pan: pv = 0, lp = null, q = 0.7, sweep = 0 } = o;
    const env = g(0.0001), end = at + len, a = Math.max(0.002, attack);
    env.gain.setValueAtTime(0.0001, at);
    env.gain.exponentialRampToValueAtTime(gain / detunes.length ** 0.75, at + a);
    if (hold) env.gain.setValueAtTime(gain / detunes.length ** 0.75, at + hold);
    env.gain.exponentialRampToValueAtTime(0.0001, end);
    let head = env;
    if (lp) {
      const f = filt('lowpass', lp[0], q); f.frequency.setValueAtTime(lp[0], at);
      if (lp[1] !== lp[0]) f.frequency.exponentialRampToValueAtTime(lp[1], end);
      f.connect(env); head = f;
    }
    env.connect(pan(pv)).connect(dest);
    for (const dt of detunes) {
      const o2 = ctx.createOscillator(); o2.type = type; o2.frequency.setValueAtTime(freq, at); o2.detune.value = dt;
      if (sweep) o2.frequency.exponentialRampToValueAtTime(freq * sweep, at + Math.min(len, 0.12));
      o2.connect(head); o2.start(at); o2.stop(end + 0.05);
    }
  }
  // Filtered noise burst; `attack` is the time to peak, so a long attack makes a riser or a whoosh.
  function noise(dest, at, len, o = {}) {
    const { type = 'bandpass', from = 1000, to = from, q = 1, gain = 0.2, attack = 0.005, pan: pv = 0, panTo = pv, floor = 0.0001 } = o;
    const s = ctx.createBufferSource(), f = filt(type, from, q), env = g(floor), p = pan(pv);
    s.buffer = nb; f.frequency.setValueAtTime(from, at);
    if (to !== from) f.frequency.exponentialRampToValueAtTime(to, at + len);
    env.gain.setValueAtTime(floor, at);
    env.gain.exponentialRampToValueAtTime(gain, at + Math.max(0.001, attack));
    env.gain.exponentialRampToValueAtTime(0.0001, at + len);
    if (panTo !== pv) { p.pan.setValueAtTime(pv, at); p.pan.linearRampToValueAtTime(panTo, at + len); }
    s.connect(f); f.connect(env); env.connect(p).connect(dest);
    s.start(at, rand() * (NL - len - 0.2), len + 0.05);
  }
  // Metallic cymbal: six inharmonic squares through a highpass (the classic 808 recipe).
  function metal(dest, at, len, gain) {
    const env = g(0.0001), hp = filt('highpass', 6500, 0.8);
    env.gain.setValueAtTime(0.0001, at); env.gain.exponentialRampToValueAtTime(gain, at + 0.004); env.gain.exponentialRampToValueAtTime(0.0001, at + len);
    hp.connect(env); env.connect(dest);
    for (const r of [2, 3, 4.16, 5.43, 6.79, 8.21]) { const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = 205.3 * r; o.connect(hp); o.start(at); o.stop(at + len + 0.05); }
  }

  // ---- drum and effect recipes
  const kick = (at, vel = 1, soft = false) => {
    const o = ctx.createOscillator(), e = g(0.0001);
    o.frequency.setValueAtTime(soft ? 120 : 175, at); o.frequency.exponentialRampToValueAtTime(soft ? 48 : 46, at + 0.1);
    e.gain.setValueAtTime(vel, at); e.gain.exponentialRampToValueAtTime(0.0001, at + (soft ? 0.32 : 0.42));
    if (soft) { const f = filt('lowpass', 150); o.connect(f); f.connect(e); } else o.connect(e);
    e.connect(drums); o.start(at); o.stop(at + 0.5);
    if (!soft) noise(drums, at, 0.012, { type: 'highpass', from: 2500, gain: 0.25 * vel });
  };
  const snare = (at, vel = 1, tone = 190, pv = 0) => {
    noise(drums, at, 0.22, { type: 'highpass', from: 1700, gain: 0.34 * vel, attack: 0.001, q: 0.6, pan: pv });
    noise(drums, at, 0.12, { type: 'bandpass', from: 1500, q: 1.1, gain: 0.4 * vel, attack: 0.002, pan: pv });
    for (const k of [1, 2]) noise(drums, at + k * 0.011, 0.03, { type: 'bandpass', from: 1400, q: 1.5, gain: 0.3 * vel, attack: 0.001, pan: pv });
    voice(drums, at, tone, 0.14, { type: 'triangle', gain: 0.32 * vel, attack: 0.001, sweep: 0.62 });
  };
  const hat = (at, vel, open = false, pv = 0.25) => noise(drums, at, open ? 0.11 : 0.045, { type: 'highpass', from: 7500, q: 0.5, gain: 0.1 * vel, attack: 0.001, pan: pv });
  const whoosh = (at, dir) => { // sweeps up and peaks exactly on the cut, then falls away
    noise(fx, at - 0.28, 0.6, { type: 'bandpass', from: 450, to: 5600, q: 1.2, gain: 0.34, attack: 0.28, pan: -0.7 * dir, panTo: 0.7 * dir, floor: 0.01 });
    noise(fx, at - 0.2, 0.5, { type: 'highpass', from: 3500, to: 9000, q: 0.5, gain: 0.1, attack: 0.2, pan: 0.5 * dir, panTo: -0.5 * dir, floor: 0.005 });
  };
  const riser = (at, len, gain, f0, f1, p0, p1) => {
    noise(fx, at, len, { type: 'bandpass', from: f0, to: f1, q: 2.5, gain, attack: len - 0.02, pan: -0.3, panTo: 0.3, floor: gain * 0.04 });
    noise(fx, at, len, { type: 'highpass', from: f0 * 2, to: f1 * 1.2, q: 0.5, gain: gain * 0.45, attack: len - 0.02, pan: 0.3, panTo: -0.3, floor: gain * 0.02 });
    voice(fx, at, p0, len, { type: 'sawtooth', detunes: [-9, 9], gain: gain * 0.16, attack: len - 0.02, lp: [600, 7000], sweep: p1 / p0 });
  };
  const boom = (at, size = 1) => {
    const o = ctx.createOscillator(), e = g(0.0001);
    o.frequency.setValueAtTime(165, at); o.frequency.exponentialRampToValueAtTime(36, at + 1.0);
    e.gain.setValueAtTime(1.15 * size, at); e.gain.exponentialRampToValueAtTime(0.0001, at + 2.4 * size);
    o.connect(e); e.connect(drums); o.start(at); o.stop(at + 2.5 * size + 0.1);
    voice(drums, at, 55, 3.0 * size, { type: 'sine', gain: 0.55 * size, attack: 0.01 });
    noise(drums, at, 0.7, { type: 'lowpass', from: 1400, to: 90, q: 0.9, gain: 0.7 * size, attack: 0.004 });
    noise(drums, at, 0.05, { type: 'highpass', from: 1800, gain: 0.5 * size, attack: 0.001 });
  };
  const sparkle = (at, vel = 1, base = 81) => {
    [0, 3, 7, 10, 12, 15, 19, 22, 24].forEach((n, i) => {
      voice(fx, at + i * 0.05, hz(base + n), 0.9, { type: 'sine', gain: 0.11 * vel, attack: 0.003, pan: i % 2 ? 0.5 : -0.5 });
      voice(fx, at + i * 0.05, hz(base + n + 12), 0.5, { type: 'triangle', gain: 0.03 * vel, attack: 0.003, pan: i % 2 ? -0.4 : 0.4 });
    });
    noise(fx, at, 1.0, { type: 'highpass', from: 6000, to: 9500, gain: 0.1 * vel, attack: 0.01 });
  };
  const crash = (at, len, gain) => {
    noise(fx, at, len, { type: 'highpass', from: 5000, to: 4200, q: 0.6, gain: gain * 0.9, attack: 0.003 });
    noise(fx, at, len * 0.6, { type: 'bandpass', from: 9000, q: 0.8, gain: gain * 0.55, attack: 0.003 });
    metal(fx, at, len * 0.8, gain * 0.5);
  };
  const bell = (at, midi, vel = 1, pv = 0) => { // FM bell: inharmonic modulator whose depth decays
    const f = hz(midi), car = ctx.createOscillator(), mod = ctx.createOscillator(), mg = g(f * 2.2), e = g(0.0001);
    car.frequency.value = f; mod.frequency.value = f * 3.5;
    mg.gain.setValueAtTime(f * 2.2, at); mg.gain.exponentialRampToValueAtTime(f * 0.05, at + 0.9);
    e.gain.setValueAtTime(0.0001, at); e.gain.exponentialRampToValueAtTime(0.2 * vel, at + 0.004); e.gain.exponentialRampToValueAtTime(0.0001, at + 3.2);
    mod.connect(mg); mg.connect(car.frequency); car.connect(e); e.connect(pan(pv)).connect(fx);
    car.start(at); mod.start(at); car.stop(at + 3.3); mod.stop(at + 3.3);
    voice(fx, at, f * 2, 1.4, { type: 'sine', gain: 0.05 * vel, attack: 0.003, pan: -pv });
  };
  const pop = at => { // the mascot: cute rising bloop plus a tiny sparkle
    voice(fx, at, 520, 0.12, { type: 'sine', gain: 0.5, attack: 0.003, sweep: 2.15 });
    voice(fx, at + 0.005, 1040, 0.09, { type: 'triangle', gain: 0.14, attack: 0.003, sweep: 1.6 });
    noise(fx, at, 0.03, { type: 'highpass', from: 3000, gain: 0.2, attack: 0.001 });
    voice(fx, at + 0.1, hz(88), 0.5, { type: 'sine', gain: 0.1, attack: 0.003, pan: 0.4 });
    voice(fx, at + 0.17, hz(93), 0.6, { type: 'sine', gain: 0.08, attack: 0.003, pan: -0.4 });
  };

  // ============ 0.0-4.0 HOOK: dark drone, accelerating ticks, riser ============
  {
    const lp = filt('lowpass', 150, 1.6), env = g(0.0001), lfo = ctx.createOscillator(), lg = g(35);
    lp.frequency.setValueAtTime(150, 0); lp.frequency.exponentialRampToValueAtTime(650, 4);
    lfo.frequency.value = 0.3; lfo.connect(lg); lg.connect(lp.frequency); lfo.start(0); lfo.stop(6);
    env.gain.setValueAtTime(0.0001, 0); env.gain.exponentialRampToValueAtTime(0.1, 1.6); env.gain.setValueAtTime(0.1, 4);
    env.gain.setTargetAtTime(0.0001, 4, 0.7);
    lp.connect(env); env.connect(pan(0)).connect(droneBus);
    for (const [type, f, dt, v] of [['sawtooth', 55, -6, 0.3], ['sawtooth', 55, 6, 0.3], ['sine', 55, 0, 0.9], ['triangle', 110, 0, 0.3], ['sine', 82.41, 0, 0.18]]) {
      const o = ctx.createOscillator(), og = g(v); o.type = type; o.frequency.value = f; o.detune.value = dt;
      o.connect(og); og.connect(lp); o.start(0); o.stop(6);
    }
    const scale = [93, 96, 100, 103, 105, 108]; // A6 .. A8 (A minor add9 tones), the grid lighting up
    let t = 0.4;
    while (t < 3.6) {
      const p = (t - 0.4) / 3.2, k = Math.min(scale.length - 1, Math.floor(p * 3 + rand() * 3));
      voice(fx, t, hz(scale[k] - 12), 0.07, { type: 'sine', gain: 0.035 + 0.04 * p, attack: 0.0015, pan: rand() * 1.6 - 0.8 });
      noise(fx, t, 0.012, { type: 'highpass', from: 6000, gain: 0.012 + 0.02 * p, attack: 0.001, pan: rand() * 1.4 - 0.7 });
      t += 0.34 * (0.045 / 0.34) ** p;
    }
    riser(3.0, 1.0, 0.3, 350, 9000, 220, 1760);
  }

  // ============ 4.0 IMPACT ============
  boom(4.0, 1);
  sparkle(4.0, 1, 81);
  metal(fx, 4.0, 1.2, 0.07);

  // ============ 4.0-33.0 MUSIC: pad + bass from 4.0, arp from 5.0, drums and cuts from 9.0 ============
  for (let b = T0; b < 33 - 1e-6; b += BAR) {
    const barLen = Math.min(BAR, 33 - b), f = b < 22 ? 0.7 : b < 29 ? 0.32 : 1.15;
    chordAt(b).forEach((m, k) => {
      voice(musicIn, b, hz(m), barLen + 0.5, { type: 'triangle', detunes: [-9, 0, 9], gain: 0.2 * f, attack: 0.5, hold: barLen, lp: [800, 2300], pan: [-0.5, 0, 0.5][k] });
      voice(musicIn, b, hz(m + 12), barLen + 0.5, { type: 'sine', detunes: [-5, 5], gain: 0.05 * f, attack: 0.6, hold: barLen, pan: [0.5, 0, -0.5][k] });
    });
  }
  // Bass: quarter notes before the drums, driving eighths with an octave bounce once they enter, long notes in the breakdown.
  const bassNote = (at, root, len, gain, cut) => {
    voice(musicIn, at, hz(root), len, { type: 'sawtooth', detunes: [-7, 7], gain, attack: 0.008, lp: [cut, 160], q: 1.2 });
    voice(musicIn, at, hz(root), len, { type: 'sine', gain: gain * 1.1, attack: 0.008 });
  };
  for (let t = T0; t < 9 - 1e-6; t += BEAT) bassNote(t, chordAt(t)[0] - 12, 0.46, 0.36, 700);
  for (let t = 9; t < 22 - 1e-6; t += 0.25) { const r = chordAt(t)[0] - 12, off = Math.round((t - 9) / 0.25) % 2; bassNote(t, off ? r + 12 : r, off ? 0.16 : 0.22, off ? 0.2 : 0.42, off ? 900 : 700); }
  for (let b = 22; b < 29 - 1e-6; b += BAR) bassNote(b, chordAt(b)[0] - 12, Math.min(BAR, 29 - b) + 0.3, 0.2, 380);
  for (let t = 29; t < 33 - 1e-6; t += 0.25) { const r = chordAt(t)[0] - 12, off = Math.round((t - 29) / 0.25) % 2; bassNote(t, off ? r + 12 : r, off ? 0.16 : 0.22, off ? 0.32 : 0.62, off ? 1000 : 800); }

  // Arp (square, like sound.js): eighths from 5.0, sixteenths in the climax. Ping-pong delay for width.
  const dlyIn = g(1);
  for (const [time, p] of [[0.375, -0.65], [0.5, 0.65]]) {
    const d = ctx.createDelay(1), fb = g(0.36), lpd = filt('lowpass', 3200);
    d.delayTime.value = time; dlyIn.connect(d); d.connect(lpd); lpd.connect(fb); fb.connect(d); lpd.connect(pan(p)).connect(musicBus);
  }
  const arp = (t, step, gain, i) => {
    const ch = chordAt(t), pos = Math.round((t - T0) / step) % Math.round(BAR / step), m = ch[pos % 3] + 12 + (pos % 4 === 3 ? 12 : 0);
    const d = g(1), v = (pv, dest) => voice(d, t, hz(m), step * 0.9, { type: 'square', detunes: [-7, 7], gain, attack: 0.003, lp: [5200, 900], q: 1.5, pan: pv });
    v((i % 2 ? 1 : -1) * 0.35); d.connect(musicBus); d.connect(g(0.35)).connect(dlyIn);
  };
  let n = 0;
  for (let t = 5; t < 22 - 1e-6; t += 0.25) arp(t, 0.25, 0.13, n++);
  for (let t = 29; t < 33 - 1e-6; t += 0.125) arp(t, 0.125, 0.17, n++);
  // The mascot appears.
  pop(5.2);

  // Drums: kick four on the floor, snare+clap on beats 2 and 4, hats on the offbeats. Sidechain pump on every kick.
  const beatNo = t => Math.round((t - T0) / BEAT) % 4;
  const groove = (from, to, vel = 1) => {
    for (let t = from; t < to - 1e-6; t += BEAT) {
      kick(t, vel); duck(t, 0.42);
      hat(t + 0.25, 1, true, 0.3);
      hat(t + 0.125, 0.3, false, -0.3); hat(t + 0.375, 0.3, false, 0.3);
      if (beatNo(t) === 1 || beatNo(t) === 3) { snare(t, vel); }
    }
  };
  groove(9, 22, 0.85);
  // Whoosh on every cut.
  [9, 11, 13, 15, 17, 19, 21].forEach((t, i) => whoosh(t, i % 2 ? -1 : 1));

  // ============ 22.0-27.0 BREAKDOWN ============
  {
    // Drums out: a soft filtered kick keeps the pulse. A downward sweep marks the drop.
    for (let t = 22; t < 28.5 - 1e-6; t += BEAT) { kick(t, 0.22 + 0.12 * Math.min(1, (t - 22) / 6), true); duck(t, 0.78, 0.15); }
    noise(fx, 21.9, 1.6, { type: 'bandpass', from: 5000, to: 300, q: 1.2, gain: 0.16, attack: 0.05 });
    crash(22.0, 1.6, 0.05);
    // Pad swell: detuned saws behind a lowpass that opens from 22 to 29.
    const sLP = filt('lowpass', 450, 1.1), sG = g(0.0001);
    sLP.frequency.setValueAtTime(450, 22); sLP.frequency.exponentialRampToValueAtTime(2600, 27); sLP.frequency.exponentialRampToValueAtTime(11000, 29);
    sG.gain.setValueAtTime(0.0001, 22); sG.gain.linearRampToValueAtTime(0.18, 24.5); sG.gain.linearRampToValueAtTime(1, 28.9); sG.gain.setTargetAtTime(0.0001, 29, 0.08);
    sLP.connect(sG); sG.connect(musicIn);
    for (let b = 22; b < 29 - 1e-6; b += BAR) {
      const barLen = Math.min(BAR, 29 - b);
      chordAt(b).forEach((m, k) => voice(sLP, b, hz(m + (k ? 12 : 0)), barLen + 0.4, { type: 'sawtooth', detunes: [-14, -5, 5, 14], gain: 0.22, attack: 0.5, hold: barLen, pan: [-0.6, 0.1, 0.6][k] }));
    }
    // Text lines landing: soft bells (F: A5, C: E6, G: D6).
    bell(22.4, 81, 1, -0.2); bell(24.6, 88, 1, 0.2); bell(26.8, 86, 1.1, 0);
    bell(22.52, 88, 0.35, 0.4); bell(24.72, 91, 0.35, -0.4); bell(26.92, 91, 0.35, 0.4);
  }

  // ============ 27.0-29.0 BUILD ============
  {
    let t = 27, i = 0;
    while (t < 28.9) { const p = (t - 27) / 2; snare(t, 0.25 + 0.7 * p, 190 + 150 * p, i++ % 2 ? 0.15 : -0.15); t += 0.25 * (0.035 / 0.25) ** p; }
    riser(27, 2.0, 0.4, 250, 11000, 110, 1760);
    for (let k = 0; k < 4; k++) metal(fx, 28 + k * 0.25, 0.1, 0.03 + 0.02 * k);
  }

  // ============ 29.0 CLIMAX ============
  boom(29.0, 1.15);
  crash(29.0, 3.0, 0.5);
  sparkle(29.0, 1.1, 81);
  groove(29, 33, 1);
  crash(30.0, 1.6, 0.14); crash(32.0, 1.6, 0.14);
  // Supersaw chord stabs on the hit and at each bar.
  for (const [t, len, v] of [[29, 1.8, 0.8], [30, 1.5, 0.45], [32, 1.0, 0.45]]) {
    chordAt(t).forEach((m, k) => voice(musicIn, t, hz(m + 12), len, { type: 'sawtooth', detunes: [-16, -8, 0, 8, 16], gain: v * 0.3, attack: 0.005, lp: [7000, 1100], pan: [-0.6, 0, 0.6][k] }));
  }

  // ============ 33.0-35.0 FINAL A-MINOR CHORD, RINGING OUT ============
  {
    kick(33, 0.8); boom(33, 0.55); crash(33, 2.4, 0.2); sparkle(33.02, 0.9, 81);
    [45, 57, 60, 64, 69, 72, 76].forEach((m, k) => {
      voice(finale, 33, hz(m), 1.9, { type: 'triangle', detunes: [-9, 0, 9], gain: m < 50 ? 0.34 : 0.2, attack: 0.04, hold: 0.9, lp: [3600, 1000], pan: [0, -0.5, 0.5, -0.25, 0.25, -0.6, 0.6][k] });
      voice(finale, 33, hz(m), 1.9, { type: 'sawtooth', detunes: [-7, 7], gain: 0.07, attack: 0.04, hold: 0.7, lp: [2400, 600], pan: -[0, -0.5, 0.5, -0.25, 0.25, -0.6, 0.6][k] });
    });
    voice(finale, 33, hz(33), 1.8, { type: 'sine', gain: 0.6, attack: 0.02, hold: 0.8 });
    bell(33.0, 81, 1.2, -0.2); bell(33.12, 88, 0.6, 0.3); bell(33.3, 93, 0.4, -0.3);
  }

  const buf = await ctx.startRendering();
  let pk = 0;
  for (let c = 0; c < 2; c++) { const d = buf.getChannelData(c); for (let i = 0; i < d.length; i++) pk = Math.max(pk, Math.abs(d[i])); }
  const k = PEAK / pk;
  for (let c = 0; c < 2; c++) { const d = buf.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] *= k; }
  return buf;
}

// 16-bit PCM stereo WAV.
export function toWav(buffer) {
  const ch = buffer.numberOfChannels, len = buffer.length, data = new DataView(new ArrayBuffer(44 + len * ch * 2));
  const str = (o, s) => { for (let i = 0; i < s.length; i++) data.setUint8(o + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); data.setUint32(4, 36 + len * ch * 2, true); str(8, 'WAVEfmt '); data.setUint32(16, 16, true);
  data.setUint16(20, 1, true); data.setUint16(22, ch, true); data.setUint32(24, buffer.sampleRate, true);
  data.setUint32(28, buffer.sampleRate * ch * 2, true); data.setUint16(32, ch * 2, true); data.setUint16(34, 16, true);
  str(36, 'data'); data.setUint32(40, len * ch * 2, true);
  const chans = Array.from({ length: ch }, (_, c) => buffer.getChannelData(c));
  let o = 44;
  for (let i = 0; i < len; i++) for (let c = 0; c < ch; c++) { const s = Math.max(-1, Math.min(1, chans[c][i])); data.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7FFF, true); o += 2; }
  return new Blob([data], { type: 'audio/wav' });
}
