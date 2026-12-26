// GitHub Wrapped launch reel, 1080x1920, 35 s. Every frame is a pure function of time, like the product's own player.
// Product visuals are real: the story cards come from docs/player.js with one real user's snapshot (out/data.json),
// backgrounds are the product's own glow shader, Squishy is docs/blob.js. Timings match soundtrack.js.
import { createPlayer, loadAvatar, loadFonts, FACES } from '../docs/player.js';
import { blob } from '../docs/blob.js';

export const W = 1080, H = 1920, FPS = 30, DURATION = 35;
const LIME = '#cdf06a', CORAL = '#ff6f61', CREAM = '#f6f3ea', DARK = '#0b0b0d';
const clamp = v => Math.min(1, Math.max(0, v));
const prog = (t, a, len) => clamp((t - a) / len);
const out4 = p => 1 - (1 - p) ** 4;
const in3 = p => p ** 3;
const back = p => 1 + 2.4 * (p - 1) ** 3 + 1.4 * (p - 1) ** 2; // ease out with a little overshoot
const spring = p => (p >= 1 ? 1 : 1 - Math.cos(p * Math.PI * 2.6) * Math.exp(-5.5 * p));
const lerp = (a, b, p) => a + (b - a) * p;

// The montage: [card index in this snapshot, card time to start from, caption]. Indices fit out/data.json.
const SHOTS = [
  [2, 0.15, ['Every contribution,', 'counted.']],
  [6, 0.3, ['Your longest', 'streak.']],
  [12, 0.4, ['Your code,', 'on the map.']],
  [13, 0.5, ['Meet your dev', 'doppelgänger.']],
  [16, 0.7, ['Your dev card.', 'Rated.']],
  [17, 1.1, ['Unwrap what', 'you earned.']],
];
const LINES = [['Every commit.', 22.4], ['Every late night.', 24.6], ['Every little win.', 26.8]];

export async function setup(canvas) {
  canvas.width = W; canvas.height = H;
  const x = canvas.getContext('2d');
  await loadFonts();
  const data = await (await fetch('out/data.json')).json();
  const [avatar, twinFace] = await Promise.all([loadAvatar(data.avatar), data.twin?.id ? loadAvatar(`https://avatars.githubusercontent.com/u/${data.twin.id}?s=460`) : null]);
  data.twinFace = twinFace;
  const pc = document.createElement('canvas'), player = createPlayer(pc);
  player.resize(W, H); player.load(data, avatar);
  const buf = (w = W, h = H) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const end = i => (i + 1 < player.cards ? player.start(i + 1) : player.duration);
  // Settled stills of every card, for the wall.
  const stills = Array.from({ length: player.cards }, (_, i) => {
    player.draw(player.start(i) + Math.min(end(i) - player.start(i) - 0.3, 4.2));
    const c = buf(360, 640); c.getContext('2d').drawImage(pc, 0, 0, 360, 640); return c;
  });
  const cardA = buf(), cardB = buf(), glowBuf = buf(), tiny = buf(27, 48);
  const card = (into, i, lt) => { player.draw(player.start(i) + lt); into.getContext('2d').drawImage(pc, 0, 0); return into; };
  const glow = (time, i) => { player.ambient(time, i); glowBuf.getContext('2d').drawImage(pc, 0, 0); return glowBuf; };
  const font = (face, size) => (x.font = FACES[face].replace('1px', `${size}px`));
  const days = data.days, max = Math.max(...days.map(d => d[1]));
  const offset = new Date(days[0][0] + 'T00:00:00Z').getUTCDay();
  // Where the year was busiest, in grid units: the opening shot starts there.
  const busiest = (days.reduce((a, [, n], i) => a + n * Math.floor((i + offset) / 7), 0) / days.reduce((a, [, n]) => a + n, 0) - Math.ceil((offset + days.length) / 7) / 2) * 53;

  // Words rise into place from behind a mask, one after another.
  function words(str, cx, y, size, face, color, t0, t, { stagger = 0.06, accent = null, alpha = 1 } = {}) {
    font(face, size);
    const parts = str.split(' '), space = x.measureText(' ').width, widths = parts.map(p => x.measureText(p).width);
    let px = cx - (widths.reduce((a, b) => a + b, 0) + space * (parts.length - 1)) / 2;
    x.textBaseline = 'alphabetic'; x.textAlign = 'left';
    parts.forEach((p, i) => {
      const q = back(prog(t, t0 + i * stagger, 0.5));
      if (q > 0) {
        x.save(); x.beginPath(); x.rect(px - 20, y - size * 1.05, widths[i] + 40, size * 1.35); x.clip();
        x.globalAlpha = alpha * clamp(q * 1.5); x.fillStyle = accent && i === parts.length - 1 ? accent : color;
        x.fillText(p, px, y + (1 - q) * size * 1.1); x.restore();
      }
      px += widths[i] + space;
    });
  }
  const vignette = (a = 0.55) => {
    const g = x.createRadialGradient(W / 2, H / 2, H * 0.25, W / 2, H / 2, H * 0.75);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${a})`); x.fillStyle = g; x.fillRect(0, 0, W, H);
  };
  const flash = a => { if (a > 0) { x.fillStyle = `rgba(255,251,232,${a})`; x.fillRect(0, 0, W, H); } };

  // 0-4 s. The real 2026 contribution grid lights up, day by day, as the camera pulls back.
  function hook(t) {
    x.fillStyle = DARK; x.fillRect(0, 0, W, H);
    const cell = 44, gap = 9, step = cell + gap, weeks = Math.ceil((offset + days.length) / 7);
    // Every active day lights up in a cascade while the camera pulls back from the busiest weeks to the whole year.
    const pull = out4(prog(t, 0, 3.4)), cam = lerp(busiest, 0, pull), zoom = lerp(2.4, 0.38, pull);
    const gather = in3(prog(t, 3.45, 0.55)); // the year collapses into one point of light
    x.save(); x.translate(W / 2, H / 2); x.rotate(-0.3); x.scale(zoom, zoom); x.translate(-cam, 0); const pan = -cam / (weeks * step);
    days.forEach(([, n], i) => {
      const k = i + offset, gx = (Math.floor(k / 7) - weeks / 2) * step, gy = ((k % 7) - 3.5) * step;
      const on = n ? prog(t, 0.2 + 2.4 * ((Math.sin(i * 91.7) * 43758.5) % 1 + 1) % 1, 0.25) : prog(t, 0, 0.6), level = n / max;
      const colour = !n ? '#2a2c33' : level > 0.6 ? '#ffd25e' : level > 0.3 ? CORAL : level > 0.1 ? LIME : '#4c6420';
      const s = cell * (n ? back(on) : 0.6 + 0.4 * on) * (1 - gather * 0.7);
      const px = lerp(gx, -pan * weeks * step, gather), py = lerp(gy, 0, gather);
      x.globalAlpha = n ? clamp(on * 1.4) : 0.35 + 0.65 * on;
      if (n && level > 0.3 && on > 0) { x.shadowColor = colour; x.shadowBlur = 50 * on; } else x.shadowBlur = 0;
      x.fillStyle = colour; x.beginPath(); x.roundRect(px - s / 2, py - s / 2, s, s, s * 0.22); x.fill();
    });
    x.restore(); x.globalAlpha = 1; x.shadowBlur = 0;
    const g = x.createLinearGradient(0, 0, 0, H); // keep the words readable over the grid
    g.addColorStop(0, 'rgba(11,11,13,.85)'); g.addColorStop(0.36, 'rgba(11,11,13,0)'); g.addColorStop(0.64, 'rgba(11,11,13,0)'); g.addColorStop(1, 'rgba(11,11,13,.85)');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    const fade = 1 - prog(t, 3.4, 0.4);
    words('You wrote the code.', W / 2, 520, 92, 'bric', CREAM, 0.5, t, { alpha: fade });
    words('We turned it into a story.', W / 2, 1470, 86, 'bric', CREAM, 1.9, t, { accent: LIME, alpha: fade });
    vignette(0.7);
    flash(in3(prog(t, 3.75, 0.25)));
  }

  // 4-9 s. White flash into the product's glow, Squishy pops up, the name lands.
  function reveal(t) {
    const zoomOut = in3(prog(t, 8.55, 0.45));
    x.save(); x.translate(W / 2, H / 2); x.scale(1 + zoomOut * 0.6, 1 + zoomOut * 0.6); x.translate(-W / 2, -H / 2);
    x.drawImage(glow(t * 0.8, null), 0, 0);
    x.fillStyle = 'rgba(15,15,15,.12)'; x.fillRect(0, 0, W, H);
    const pop = spring(prog(t, 5.15, 0.9)), mood = t < 5.9 ? 'wow' : t > 7.9 && t < 8.4 ? 'wink' : 'happy';
    if (pop > 0.01) {
      x.save(); x.translate(540, 840 - 40 * Math.sin(prog(t, 5.15, 0.5) * Math.PI)); x.scale(pop, pop);
      x.shadowColor = 'rgba(0,0,0,.35)'; x.shadowBlur = 60; x.shadowOffsetY = 30;
      blob(x, 0, 0, 380, mood, LIME, '#1f1f1f', t); x.restore();
    }
    words('INTRODUCING', W / 2, 1185, 40, 'body', CREAM, 5.55, t, { alpha: 0.85 });
    words('GitHub', W / 2, 1365, 176, 'bric', CREAM, 5.8, t);
    words('Wrapped', W / 2, 1535, 176, 'bric', LIME, 6.05, t);
    x.restore();
    vignette(0.45);
    flash(1 - out4(prog(t, 4, 0.7)));
    x.fillStyle = `rgba(11,11,13,${zoomOut})`; x.fillRect(0, 0, W, H);
  }

  // 9-21 s. Real cards, two seconds each, whipped in and out, with the card's own light around it.
  const CW = 0.62 * W, CH = 0.62 * H, CX = W / 2, CY = 1000;
  function shot(img, k, u, dy, blur) {
    const drift = 1 + 0.035 * u, tilt = (k % 2 ? 1 : -1) * 0.018 * (1 - out4(clamp(u / 0.6)));
    x.save(); x.translate(CX, CY + dy); x.rotate(tilt); x.scale(drift, drift);
    const draw = () => { x.save(); x.beginPath(); x.roundRect(-CW / 2, -CH / 2, CW, CH, 34); x.clip(); x.drawImage(img, -CW / 2, -CH / 2, CW, CH); x.restore(); };
    x.shadowColor = 'rgba(0,0,0,.6)'; x.shadowBlur = 90; x.shadowOffsetY = 40;
    x.fillStyle = '#000'; x.beginPath(); x.roundRect(-CW / 2, -CH / 2, CW, CH, 34); x.fill(); x.shadowColor = 'transparent';
    if (blur) for (let n = 0; n < 5; n++) { x.globalAlpha = 0.28; x.translate(0, -blur / 5); draw(); } // motion streak
    else draw();
    x.restore(); x.globalAlpha = 1;
  }
  function montage(t) {
    const k = Math.min(5, Math.floor((t - 9) / 2)), u = t - 9 - 2 * k, [ci, from, cap] = SHOTS[k];
    const img = card(cardA, ci, from + u);
    // Ambient light: the card itself, shrunk to 27x48 and blown up, is a free blur.
    const tx = tiny.getContext('2d'); tx.drawImage(img, 0, 0, 27, 48);
    x.imageSmoothingQuality = 'high'; x.drawImage(tiny, -W * 0.2, -H * 0.2, W * 1.4, H * 1.4);
    x.fillStyle = 'rgba(8,8,10,.5)'; x.fillRect(0, 0, W, H);
    const inP = out4(clamp(u / 0.32)), outP = k < 5 ? in3(prog(u, 1.78, 0.22)) : 0;
    shot(img, k, u, (1 - inP) * H * 0.9 - outP * H * 0.9, (1 - inP) * 160 + outP * 160);
    const fade = 1 - prog(u, 1.72, 0.2);
    words(cap[0], W / 2, 250, 78, 'bric', CREAM, 9 + 2 * k + 0.12, t, { alpha: fade });
    words(cap[1], W / 2, 342, 78, 'bric', LIME, 9 + 2 * k + 0.24, t, { alpha: fade });
    vignette(0.4);
    if (k === 0) x.fillStyle = `rgba(11,11,13,${1 - out4(prog(t, 9, 0.25))})`, x.fillRect(0, 0, W, H);
  }

  // 21-29 s. The whole story as a wall of real cards; the camera pulls back while the lines land.
  function wall(t) {
    x.fillStyle = DARK; x.fillRect(0, 0, W, H);
    const cw = 300, ch = 533, g = 30, cols = 6, rows = 7, speed = t < 27 ? (t - 21) * 70 : 420 + (t - 27) ** 2 * 900;
    const zoom = lerp(2.5, 1, out4(prog(t, 21, 2.6))) * lerp(1, 2.8, in3(prog(t, 28.4, 0.6)));
    x.save(); x.translate(W / 2, H / 2); x.scale(zoom, zoom); x.rotate(-0.24);
    for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
      const i = (c * 7 + r * 3) % stills.length, colShift = c % 2 ? speed : -speed * 0.6;
      const span = rows * (ch + g), py = ((r * (ch + g) + colShift) % span + span) % span - span / 2;
      const px = (c - (cols - 1) / 2) * (cw + g);
      x.save(); x.beginPath(); x.roundRect(px - cw / 2, py - ch / 2, cw, ch, 20); x.clip(); x.drawImage(stills[i], px - cw / 2, py - ch / 2, cw, ch); x.restore();
    }
    x.restore();
    x.fillStyle = 'rgba(8,8,10,.5)'; x.fillRect(0, 0, W, H);
    const band = x.createLinearGradient(0, 640, 0, 1300); // a darker band where the lines sit
    band.addColorStop(0, 'rgba(8,8,10,0)'); band.addColorStop(0.25, 'rgba(8,8,10,.8)'); band.addColorStop(0.75, 'rgba(8,8,10,.8)'); band.addColorStop(1, 'rgba(8,8,10,0)');
    x.fillStyle = band; x.fillRect(0, 640, W, 660);
    LINES.forEach(([str, at], n) => {
      const later = LINES[n + 1] ? prog(t, LINES[n + 1][1], 0.4) : 0;
      words(str, W / 2, 830 + n * 170, 108, 'bric', n === 2 ? LIME : CREAM, at, t, { alpha: 1 - 0.65 * later, stagger: 0.08 });
    });
    vignette(0.6);
    x.fillStyle = `rgba(11,11,13,${1 - out4(prog(t, 21, 0.35))})`; x.fillRect(0, 0, W, H);
    flash(in3(prog(t, 28.75, 0.25)));
  }

  // 29-35 s. The call to action, in the dev card's gold light, signed by Squishy.
  function finale(t) {
    const look = player.look(16);
    x.drawImage(glow(t * 0.8, 16), 0, 0);
    x.fillStyle = 'rgba(15,15,15,.35)'; x.fillRect(0, 0, W, H);
    const pop = spring(prog(t, 29.15, 0.9)), mood = t < 29.8 ? 'wow' : t > 33.1 && t < 33.6 ? 'wink' : 'proud';
    if (pop > 0.01) { x.save(); x.translate(540, 560); x.scale(pop, pop); x.shadowColor = 'rgba(0,0,0,.35)'; x.shadowBlur = 50; x.shadowOffsetY = 24; blob(x, 0, 0, 270, mood, LIME, '#1f1f1f', t); x.restore(); }
    words('Your year in code.', W / 2, 930, 96, 'bric', CREAM, 29.45, t);
    words('Wrapped.', W / 2, 1150, 196, 'bric', look.ink || LIME, 29.8, t);
    const pill = out4(prog(t, 30.6, 0.5));
    if (pill > 0) {
      font('bric', 44); const label = 'github-wrapped-red.vercel.app', pw = x.measureText(label).width + 80;
      x.save(); x.globalAlpha = pill; x.translate(W / 2, 1300 + (1 - pill) * 40);
      x.fillStyle = CREAM; x.beginPath(); x.roundRect(-pw / 2, -46, pw, 92, 46); x.fill();
      x.fillStyle = '#1f1f1f'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(label, 0, 2); x.restore();
    }
    words('Experience yours.', W / 2, 1480, 72, 'bric', CREAM, 31.2, t);
    vignette(0.5);
    flash(1 - out4(prog(t, 29, 0.6)));
    x.fillStyle = `rgba(0,0,0,${prog(t, 34.6, 0.4)})`; x.fillRect(0, 0, W, H);
  }

  return {
    draw(t) {
      x.save();
      if (t < 4) hook(t); else if (t < 9) reveal(t); else if (t < 21) montage(t); else if (t < 29) wall(t); else finale(t);
      x.restore();
    },
  };
}

// Encodes the film with the product's bundled encoder and hands the bytes to the local receiver.
export async function render(canvas, onProgress = () => {}) {
  const film = await setup(canvas);
  const mb = await import('../docs/vendor/mediabunny.min.mjs');
  const output = new mb.Output({ format: new mb.Mp4OutputFormat({ fastStart: 'in-memory' }), target: new mb.BufferTarget() });
  const source = new mb.CanvasSource(canvas, { codec: 'avc', bitrate: 20e6, keyFrameInterval: 1 });
  output.addVideoTrack(source, { frameRate: FPS });
  await output.start();
  for (let f = 0; f < DURATION * FPS; f++) {
    film.draw(f / FPS); await source.add(f / FPS, 1 / FPS);
    if (f % 15 === 0) { onProgress(f / (DURATION * FPS)); await new Promise(r => setTimeout(r)); }
  }
  await output.finalize();
  await fetch('http://127.0.0.1:4177/video.mp4', { method: 'PUT', body: output.target.buffer });
  return output.target.buffer.byteLength;
}
