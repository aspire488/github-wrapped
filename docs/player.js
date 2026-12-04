import { VERT, FIELD, FRAG } from './shader.js';
import { blob } from './blob.js';
import { LAND } from './earth.js';
import { stats } from './stats.js';
import { quizzes } from './quiz.js';
import { SECRET, after, goodbye, place, rating, rewards, shout, tags, tierQuiz } from './rewards.js';

const FADE = 0.3;
export const FACES = { bric: '800 1px "Bricolage Grotesque"', anton: '400 1px Anton', gloock: '400 1px Gloock', syne: '800 1px Syne', unb: '800 1px Unbounded', body: '600 1px "Bricolage Grotesque"' };
// Base, then five stops. The second value is the single text colour on that card.
export const LOOKS = Object.fromEntries(Object.entries({
  thermal: ['#1f1f1f #4c6420 #ff6f61 #9a8cff #d8f4ff #3cc4d0', '#cdf06a'],
  oil: ['#1f1f1f #7a3a44 #19d45a #4c8bff #b4e2ff #6a3cff', '#ff9a8c'],
  ember: ['#ff6b4a #ffb02e #ffe96b #ff7ad9 #7a2cff #2a0a5e', '#1a0b12'],
  neon: ['#1f1f1f #4a1d7e #ff3d9a #ffb03a #fff3a0 #48e0b0', '#ffd25e'],
  lime: ['#c8f250 #4fdc8a #2cb8e8 #3c50ff #1a1260 #ff5ab0', '#10180a'],
  ice: ['#1f1f1f #123f70 #2c7cff #6ff0e0 #f4ffd0 #ff8a5c', '#9fe8ff'],
  spark: ['#1f1f1f #2a3a5a #5a7aa8 #a8c4e0 #e8f2ff #40597a', '#b9cfe8'],
  bronze: ['#1f1f1f #5a2c14 #b8622c #f0a060 #ffe0c0 #8a3c18', '#ffb27a'],
  silver: ['#1f1f1f #4a5058 #8f99a6 #d5dce4 #ffffff #6f7986', '#e3e9ef'],
  gold: ['#1f1f1f #6a4a08 #d89a14 #ffd84a #fff6c0 #a86a08', '#ffd84a'],
  platinum: ['#1f1f1f #1a4a48 #3fa8a0 #a0e8dc #f4fffc #7ab8d8', '#a8efe2'],
  diamond: ['#1f1f1f #14306a #2c6cff #6fc8ff #f0fbff #7a5cff', '#8fd4ff'],
  legend: ['#1f1f1f #5a0a3a #ff2d6a #ff9a2c #fff0a0 #b02cff', '#ffc24a'],
  holo: ['#1f1f1f #4c6420 #ff6f61 #9a8cff #d8f4ff #3cc4d0', '#cdf06a'],
  lilac: ['#c9b6ff #ff8ac8 #ff5a3c #ffc63c #1fa86a #123a30', '#1c1038'],
}).map(([name, [ramp, ink]]) => [name, { ink, base: ramp.slice(0, 7), ramp: ramp.split(' ').flatMap(h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255)) }]));
const STICKERS = ['#cdf06a', '#ff6f61', '#9a8cff', '#d8f4ff', '#3cc4d0', '#ffd25e'];
const EXPLAIN = 'Six stats from your public year, each scored 30 to 99';
const HOLD = 1.6; // the gift waits here until it is tapped
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

const clamp = v => Math.min(1, Math.max(0, v));
const ease = (t, start, len) => 1 - (1 - clamp((t - start) / len)) ** 4;
const rand = n => { const v = Math.sin(n * 127.1) * 43758.5453; return v - Math.floor(v); };
const fmt = n => n.toLocaleString('en-US');
const count = (n, word) => `${fmt(n)} ${word}${n === 1 ? '' : 's'}`;
const date = (d, o = { month: 'short', day: 'numeric' }) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-US', { ...o, timeZone: 'UTC' });
const full = { month: 'short', day: 'numeric', year: 'numeric' };
const short = repo => repo.replace(/^.*\//, '');

export const loadFonts = () => Promise.all(Object.values(FACES).map(f => document.fonts.load(f.replace('1px', '40px'), 'Aa0')));

export async function loadAvatar(url) {
  if (!url) return null;
  const img = new Image();
  img.crossOrigin = 'anonymous'; // without CORS the canvas could not be exported
  img.src = url;
  return img.decode().then(() => img, () => null);
}

export function createPlayer(canvas) {
  const gl = canvas.getContext('webgl', { antialias: false, preserveDrawingBuffer: true });
  if (!gl) throw new Error('This browser has WebGL turned off, so the video cannot be drawn.');
  const program = (frag, names) => {
    const prog = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, frag]]) {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src); gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
      gl.attachShader(prog, sh);
    }
    gl.bindAttribLocation(prog, 0, 'p'); gl.linkProgram(prog); gl.useProgram(prog);
    return { prog, ...Object.fromEntries(names.map(n => [n, gl.getUniformLocation(prog, n)])) };
  };
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const fu = program(FIELD, ['uRes', 'uT', 'uFlip', 'uKind', 'uMask']);
  const u = program(FRAG, ['uRes', 'uFade', 'uProg', 'uCount', 'uFrame', 'uFoot', 'uRamp', 'uText', 'uShadow', 'uWin', 'uField']);
  const texture = unit => {
    const tex = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex);
    for (const [a, b] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, a, b);
    return tex;
  };
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  const layers = ['uText', 'uShadow', 'uWin'].map((name, i) => {
    const c = document.createElement('canvas');
    texture(i); gl.uniform1i(u[name], i);
    return { c, x: c.getContext('2d'), used: true, stale: true };
  });
  const fieldTex = texture(3), fbo = gl.createFramebuffer();
  let fw, fh;
  gl.uniform1i(u.uField, 3);
  const [text, shadow, win] = layers;
  let cues = [];
  // A sound cue at a card-local time. The app plays it when the clock passes it, so picture and sound share one clock.
  const cue = (name, at) => cues.push([name, at]);
  let x = text.x, W, H, k, tall, boxes, ox, oy, foot = 0, drift = 0, data, s, avatar, ink, cards = [], starts = [], duration = 1;

  // Whatever fn draws becomes a window onto the glow instead of ink.
  const glow = fn => { win.used = true; x = win.x; fn(); x = text.x; };
  function setFont(face, size, str, maxW) {
    const at = z => (x.font = FACES[face].replace('1px', `${z}px`));
    at(size);
    const w = str ? x.measureText(str).width : 0;
    if (w > maxW) at(size *= maxW / w);
    return size;
  }
  function put(str, px, py, size, face, at, t, { align = 'left', maxW = Infinity, alpha = 1 } = {}) {
    const e = ease(t, at, 0.7);
    setFont(face, size, str, maxW);
    x.globalAlpha = e * alpha; x.fillStyle = ink; x.textAlign = align; x.textBaseline = 'alphabetic';
    x.fillText(str, px, py + (1 - e) * 40 * k);
    x.globalAlpha = 1;
  }
  // Rows of [text, size, face, gapBefore], centred vertically in the box.
  function stack(b, rows, at, t) {
    const sized = rows.map(([str, size, face = 'body', gap = 0]) => ({ str, face, gap: gap * k, z: setFont(face, size * k, str, b.w) }));
    let y = b.y + (b.h - sized.reduce((n, r) => n + r.z * 1.08 + r.gap, 0)) / 2;
    sized.forEach((r, i) => { y += r.gap + r.z * 0.88; put(r.str, b.x, y, r.z, r.face, at + i * 0.14, t); y += r.z * 0.2; });
  }
  function list(b, title, rows, at, t) {
    const pitch = 112 * k, z = 72 * k, y0 = b.y + (b.h - pitch * rows.length - 60 * k) / 2;
    put(title, b.x, y0 + 30 * k, 40 * k, 'body', at, t, { maxW: b.w });
    rows.forEach(([name, value], i) => {
      const y = y0 + 60 * k + pitch * (i + 0.75), when = at + 0.15 + i * 0.12;
      setFont('body', z);
      const room = b.w - z - x.measureText(value).width - 24 * k;
      put(String(i + 1), b.x, y, z, 'body', when, t);
      put(name, b.x + z, y, z, 'bric', when, t, { maxW: room });
      put(value, b.x + b.w, y, z, 'body', when, t, { align: 'right' });
    });
  }
  // Odometer filling the box: each digit column rolls to its value.
  function ticker(n, b, face, at, t) {
    const str = fmt(n);
    cue('roll', at); cue('boom', at + 1.5 + (str.length - 1) * 0.1);
    burst(b.x + b.w / 2, b.y + b.h / 2, Math.min(b.w, b.h) * 0.45, t - at - 1.5 - (str.length - 1) * 0.1);
    const cap = face === 'anton' ? 0.87 : 0.73, ref = 200;
    setFont(face, ref);
    const dw = Math.max(...[...'0123456789'].map(d => x.measureText(d).width));
    const widths = [...str].map(c => (c === ',' ? x.measureText(c).width : dw)), total = widths.reduce((a, c) => a + c);
    const room = b.h / (ref * cap), fit = Math.min(b.w / total, room), stretch = Math.min(room, fit * 1.7), z = ref; // poster type: taller, never wider
    x.save(); x.translate(b.x + (b.w - total * fit) / 2, b.y + (b.h + z * cap * stretch) / 2); x.scale(fit, stretch);
    x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.globalAlpha = ease(t, at, 0.3); x.fillStyle = ink;
    let cx = 0;
    [...str].forEach((c, i) => {
      const w = widths[i], mid = cx + w / 2;
      x.save();
      if (c === ',') x.fillText(c, mid, 0);
      else {
        x.beginPath(); x.rect(cx - w * 0.05, -z * (cap + 0.05), w * 1.1, z * (cap + 0.09)); x.clip();
        const pos = (10 + Number(c)) * ease(t, at + i * 0.1, 1.5), lo = Math.floor(pos);
        for (const d of [lo, lo + 1]) x.fillText(d % 10, mid, (d - pos) * z * 1.15);
      }
      x.restore(); cx += w;
    });
    x.restore();
  }
  function face(b, t, round, img = avatar, name = data.login) {
    const z = Math.min(b.w, b.h) * (0.86 + 0.14 * ease(t, 0, 0.8)), px = b.x + (b.w - z) / 2, py = b.y + (b.h - z) / 2;
    x.save(); x.beginPath();
    if (round) x.arc(px + z / 2, py + z / 2, z / 2, 0, 7); else x.rect(px, py, z, z);
    x.clip();
    if (img) x.drawImage(img, px, py, z, z);
    else {
      x.fillStyle = ink; x.fillRect(px, py, z, z);
      setFont('bric', z * 0.6); x.fillStyle = '#1f1f1f'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText(name[0].toUpperCase(), px + z / 2, py + z / 2);
    }
    x.restore();
  }
  const bar = (px, py, w, h) => { x.fillStyle = ink; x.beginPath(); x.roundRect(px, py, w, h, Math.min(w, h, 28 * k) / 2); x.fill(); };
  const span = (a, b) => { const px = Math.min(a.x, b.x), py = Math.min(a.y, b.y); return { x: px, y: py, w: Math.max(a.x + a.w, b.x + b.w) - px, h: Math.max(a.y + a.h, b.y + b.h) - py }; };
  // petals 0 is a circle. depth says how spiky the edge is.
  function medal(px, py, r, petals, depth, turn) {
    x.beginPath();
    for (let i = 0; i <= 180; i++) { const g = i / 90 * Math.PI, q = r * (1 - depth + depth * Math.cos(g * petals)); x.lineTo(px + q * Math.cos(g + turn), py + q * Math.sin(g + turn)); }
    x.fill();
  }
  function gift(cx, cy, z, t) {
    cue('sparkle', HOLD + 0.01); burst(cx, cy, z * 1.2, t - HOLD, 16);
    const open = ease(t, HOLD, 0.9), shake = Math.sin((t + drift) * 16) * 0.035 * (t < HOLD + 0.05 ? 1 : 0) * clamp(t * 2);
    const shape = fn => { x.save(); x.globalAlpha = 1 - clamp((t - HOLD - 0.15) / 0.5); x.translate(cx, cy); x.rotate(shake); x.scale(ease(t, 0, 0.6), ease(t, 0, 0.6)); x.fillStyle = ink; fn(); x.restore(); };
    const lid = fn => { x.save(); x.translate(0, -z * 1.6 * open); x.rotate(open * 0.7); fn(); x.restore(); };
    glow(() => shape(() => { x.fillRect(-z * 0.5, -z * 0.22, z, z * 0.8); lid(() => x.fillRect(-z * 0.57, -z * 0.44, z * 1.14, z * 0.2)); }));
    shape(() => {
      x.fillRect(-z * 0.08, -z * 0.22, z * 0.16, z * 0.8);
      lid(() => {
        x.fillRect(-z * 0.08, -z * 0.44, z * 0.16, z * 0.2);
        x.lineWidth = z * 0.075; x.strokeStyle = ink;
        for (const side of [-1, 1]) { x.beginPath(); x.ellipse(side * z * 0.17, -z * 0.56, z * 0.17, z * 0.09, side * -0.5, 0, 7); x.stroke(); }
      });
    });
  }
  function confetti(box, t) {
    const age = t - HOLD - 0.1;
    if (age <= 0) return;
    for (let i = 0; i < 90; i++) {
      const a = rand(i) * 2 * Math.PI, v = (0.35 + rand(i + 99)) * 1500 * k, drag = 1 - Math.exp(-2.4 * age);
      x.save(); x.globalAlpha = clamp((2.6 - age) / 0.8);
      x.translate(box.x + box.w / 2 + Math.cos(a) * v * drag / 2, box.y + box.h / 2 + Math.sin(a) * v * drag / 1.6 + 260 * k * age * age);
      x.rotate(age * (rand(i + 7) - 0.5) * 14); x.fillStyle = STICKERS[i % 6]; x.fillRect(-11 * k, -6 * k, 22 * k, 12 * k); x.restore();
    }
  }
  // The collectible: a dark face inside a frame cut from the glow. It flips in.
  function devCard(box, rated, t) {
    cue('flip', 0.1); cue('shine', 1.3);
    const h = Math.min(box.h, box.w / 0.68), w = h * 0.68, flip = ease(t, 0.1, 1.3), turn = Math.cos((1 - flip) * Math.PI * 1.5);
    const place = fn => { x.save(); x.translate(box.x + box.w / 2, box.y + box.h / 2); x.rotate((1 - flip) * -0.25 + Math.sin(t * 1.3) * 0.012); x.scale(Math.max(0.02, Math.abs(turn)), 1); fn(); x.restore(); };
    const panel = (m, r) => { x.beginPath(); x.roundRect(-w / 2 + m, -h / 2 + m, w - 2 * m, h - 2 * m, r); x.fill(); };
    glow(() => place(() => { x.fillStyle = ink; panel(0, w * 0.08); }));
    place(() => {
      x.fillStyle = '#1f1f1f'; panel(w * 0.045, w * 0.04);
      if (turn < 0) return;
      const word = (str, px, py, size, f, align, maxW) => { setFont(f, size, str, maxW); x.fillStyle = ink; x.textAlign = align; x.textBaseline = 'alphabetic'; x.fillText(str, px, py); };
      const l = -w * 0.39, top = -h / 2;
      word(String(rated.score), l, top + h * 0.235, w * 0.3, 'anton', 'left', w * 0.4);
      word(rated.tier, l, top + h * 0.295, w * 0.08, 'bric', 'left', w * 0.29);
      const z = w * 0.46;
      face({ x: w * 0.39 - z, y: top + h * 0.075, w: z, h: z }, 9, true);
      word(data.login, l, top + h * 0.48, w * 0.15, 'bric', 'left', w * 0.78);
      word(`${s.status[0]}, ${data.year}`, l, top + h * 0.535, w * 0.06, 'body', 'left', w * 0.78);
      rated.stats.forEach(([name, n], i) => {
        const px = l + (i % 2) * w * 0.41, py = top + h * (0.665 + (i >> 1) * 0.115);
        word(n === null ? '?' : String(Math.round(n * ease(t, 0.8 + i * 0.08, 1))), px, py, w * 0.12, 'anton', 'left', w * 0.15);
        word(name, px + w * 0.145, py, w * 0.062, 'body', 'left', w * 0.22);
      });
      // A shine sweeps across the face once it has landed.
      const sweep = (t - 1.3) / 0.7;
      if (sweep > 0 && sweep < 1) { x.save(); x.beginPath(); x.roundRect(-w / 2, -h / 2, w, h, w * 0.08); x.clip(); x.rotate(0.35); x.globalAlpha = 0.35 * Math.sin(sweep * Math.PI); x.fillStyle = ink; x.fillRect(-w + sweep * w * 2, -h, w * 0.12, h * 2); x.restore(); }
    });
  }
  // A globe that turns until the place faces you, with the avatar standing on it.
  // The Earth turns to the place, a flight path arcs in, sonar pings, then your face lands as the pin.
  let land, depart = 0, cardLen = 99; // land decoded once; depart picks the take-off point; cardLen is the card being drawn
  const onLand = (la, lo) => { land ??= Uint8Array.from(atob(LAND), ch => ch.charCodeAt(0)); const n = Math.round((89 - la) / 2) * 180 + (((Math.round((lo + 179) / 2)) % 180) + 180) % 180; return land[n >> 3] >> (n & 7) & 1; };
  const FROM = [[-30, -70], [25, -80], [-35, 70], [30, 80], [-20, -110], [20, 110], [-45, -40], [40, -40], [-45, 40], [40, 40], [10, -60], [10, 60], [-15, -140], [15, 140], [35, -120], [-40, 120], [0, -90], [0, 90], [50, 0], [-50, 0]];
  function globe(b, lat, lon, t) {
    const rad = Math.PI / 180, r = Math.min(b.w, b.h) / 2 * 0.92, cx = b.x + b.w / 2, cy = b.y + b.h / 2, turn = lon - 320 * (1 - ease(t, 0, 2.2)), tilt = lat * 0.5 * rad;
    const at = (la, lo, h = 1) => {
      const p = la * rad, q = (lo - turn) * rad;
      return [cx + h * r * Math.cos(p) * Math.sin(q), cy - h * r * (Math.sin(p) * Math.cos(tilt) - Math.cos(p) * Math.cos(q) * Math.sin(tilt)), Math.sin(p) * Math.sin(tilt) + Math.cos(p) * Math.cos(q) * Math.cos(tilt)];
    };
    // Earth: blue ocean, land from a 2° map, an atmosphere rim cut from the glow.
    glow(() => { x.strokeStyle = ink; x.lineWidth = 22 * k; x.beginPath(); x.arc(cx, cy, r + 11 * k, 0, 7); x.stroke(); });
    const sea = x.createLinearGradient(cx, cy - r, cx, cy + r);
    sea.addColorStop(0, '#2b6cb0'); sea.addColorStop(1, '#173f73');
    x.fillStyle = sea; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill();
    land ??= Uint8Array.from(atob(LAND), ch => ch.charCodeAt(0));
    const dot = Math.max(1.2, r * Math.PI / 90 * 0.62); // about one cell wide, so land reads as solid
    for (let row = 0; row < 90; row++) for (let col = 0; col < 180; col++) {
      const n = row * 180 + col;
      if (!(land[n >> 3] >> (n & 7) & 1)) continue;
      const [px, py, z] = at(89 - row * 2, -179 + col * 2);
      if (z <= 0) continue;
      x.fillStyle = row < 8 || row > 80 ? '#e8f0f2' : '#5fae5a'; // ice at the poles, green elsewhere
      x.globalAlpha = 0.55 + 0.45 * z; x.beginPath(); x.arc(px, py, dot * (0.55 + 0.45 * z), 0, 7); x.fill();
    }
    x.globalAlpha = 1;
    // Shading: darker toward the edge, so it reads as a ball, not a disc.
    const shade = x.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.1, cx, cy, r);
    shade.addColorStop(0, 'rgba(255,255,255,0.10)'); shade.addColorStop(0.6, 'rgba(0,0,0,0)'); shade.addColorStop(1, 'rgba(0,0,0,0.5)');
    x.fillStyle = shade; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill();
    // Flight path from somewhere over the horizon, lifting off the surface on the way.
    cue('spin', 0.05); cue('fly', 0.8); cue('ping', 2.05);
    // Take off from land somewhere 30 to 110 degrees away.
    const first = Math.floor(depart * FROM.length), from = [...FROM.slice(first), ...FROM.slice(0, first)].map(([a, o]) => [Math.max(-60, Math.min(70, lat + a)), lon + o]).find(([a, o]) => onLand(a, o)) || [lat - 35, lon - 65];
    const fly = clamp((t - 0.8) / 1.2);
    if (fly > 0) {
      x.strokeStyle = '#ffffff'; x.lineWidth = 7 * k; x.setLineDash([18 * k, 14 * k]); x.lineCap = 'round'; x.beginPath();
      let head;
      for (let u = 0; u <= fly + 1e-6; u += 0.02) {
        const v = Math.min(u, fly), [px, py, z] = at(from[0] + (lat - from[0]) * v, from[1] + (lon - from[1]) * v, 1 + 0.22 * Math.sin(Math.PI * v));
        if (z > -0.2) { u ? x.lineTo(px, py) : x.moveTo(px, py); head = [px, py]; }
      }
      x.stroke(); x.setLineDash([]);
      if (fly < 1 && head) { x.fillStyle = '#ffffff'; x.beginPath(); x.arc(head[0], head[1], 10 * k, 0, 7); x.fill(); }
      const [sx, sy, sz] = at(from[0], from[1]); // the take-off point
      if (sz > 0) { x.strokeStyle = '#ffffff'; x.lineWidth = 5 * k; x.beginPath(); x.arc(sx, sy, 12 * k, 0, 7); x.stroke(); }
    }
    const [px, py, z] = at(lat, lon);
    // Sonar pings where it lands, one every 1.2 s.
    if (t > 1.9 && z > 0) for (let n = 0; n < 2; n++) {
      const age = ((t - 1.9 + n * 0.6) % 1.2) / 1.2;
      x.strokeStyle = '#ffffff'; x.globalAlpha = 1 - age; x.lineWidth = 6 * k; x.beginPath(); x.arc(px, py, r * (0.1 + 0.45 * age), 0, 7); x.stroke(); x.globalAlpha = 1;
    }
    const d = r * 0.58 * ease(t, 1.9, 0.7);
    if (z > 0 && d > 1) { x.fillStyle = ink; x.beginPath(); x.arc(px, py, d / 2 + 8 * k, 0, 7); x.fill(); face({ x: px - d / 2, y: py - d / 2, w: d, h: d }, 9, true); }
  }
  // p runs 0 to 1 as the sticker lands.
  function sticker(str, px, py, z, p, colour, tilt, maxW, peek = 0, peekT = 0) {
    z = setFont('bric', z, str, maxW - z * 1.1);
    const w = x.measureText(str).width + z * 1.1, h = z * 1.7;
    x.save(); x.translate(px, py); x.rotate(tilt); x.scale(2.2 - 1.2 * p, 2.2 - 1.2 * p); x.globalAlpha = p;
    // The mascot pops up from behind the sticker once it has landed.
    if (peek) blob(x, w / 2 - 95 * k, -h / 2 + (60 - 92 * peek) * k, 130 * k, /Deyumn|\?!|ONE day/.test(str) ? 'wow' : /Proud|proud|Bravo/.test(str) ? 'proud' : 'happy', colour, '#1f1f1f', peekT);
    x.fillStyle = colour; x.beginPath(); x.roundRect(-w / 2, -h / 2, w, h, z * 0.3); x.fill();
    x.fillStyle = '#1f1f1f'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(str, 0, z * 0.04); x.restore();
  }
  // A sticker, and 2.6 s later Squishy's second thought in its place, only if the card leaves 1.8 s to read it.
  const slap = (b, str, colour, t, at = 1.7, tilt = -0.05) => { const next = at + 2.6, more = cardLen - next >= 1.8; cue('pop', at + 0.15); if (more) cue('pop', next + 0.15); if (more && t >= next) [str, at, tilt] = [after(str), next, -tilt]; const p = clamp((t - at) / 0.2); burst(b.x + b.w / 2, b.y + b.h - 20 * k, 90 * k, t - at - 0.15); if (p) sticker(str, b.x + b.w / 2, b.y + b.h - 20 * k, 68 * k, p, STICKERS[colour], tilt, b.w, ease(t, at + 0.25, 0.4), t); };
  // VFX. Rays and a ring when something lands; age is seconds since it landed.
  function burst(cx, cy, r, age, rays = 10) {
    if (age < 0 || age > 0.5) return;
    const p = age / 0.5, e = 1 - (1 - p) ** 3;
    x.save(); x.translate(cx, cy); x.strokeStyle = ink; x.lineCap = 'round'; x.globalAlpha = 1 - p; x.lineWidth = 7 * k * (1 - p) + 1;
    for (let i = 0; i < rays; i++) { const a = i / rays * 2 * Math.PI + 0.3; x.beginPath(); x.moveTo(Math.cos(a) * r * (0.6 + 0.5 * e), Math.sin(a) * r * (0.6 + 0.5 * e)); x.lineTo(Math.cos(a) * r * (0.75 + 0.75 * e), Math.sin(a) * r * (0.75 + 0.75 * e)); x.stroke(); }
    x.globalAlpha = (1 - p) * 0.6; x.lineWidth = 4 * k; x.beginPath(); x.arc(0, 0, r * (0.4 + 1.1 * e), 0, 7); x.stroke();
    x.restore();
  }
  const inset = (b, n) => ({ x: b.x + n * k, y: b.y + n * k, w: b.w - 2 * n * k, h: b.h - 2 * n * k });

  // The mascot alone on stage: it pops in, then bobs.
  function mascot(b, t, mood) {
    const p = ease(t, 0.1, 0.6), z = Math.min(b.w, b.h) * 0.78 * p;
    if (z > 1) blob(x, b.x + b.w / 2, b.y + b.h / 2 + Math.sin(t * 3) * 18 * k, z, mood, ink, '#1f1f1f', t);
  }

  // kind: 0 thermal, 1 feathers, 2 curtains, 3 swirl, 4 ripples. mask: 0 windows only, 1 hero half, 2 edges.
  // draw gets the hero box, the info box and the time within the card.
  function build() {
    const times = s.bestDay[1] / (s.total / s.active), L = data.languages, R = data.topRepos, O = data.openSource, ask = quizzes(s, L, data.languageBasis);
    const won = rewards(s, data), stickers = tags(s, data), rated = rating(s, data), [city, lat, lon, vibe, why] = place(s, data), pal = data.twin;
    const years = (data.history || []).filter(([y]) => y <= data.year).map(([y, n]) => [y, y === data.year ? s.total : n]);
    const past = years.slice(Math.max(0, years.findIndex(y => y[1]))), top = past.reduce((m, y) => (y[1] > m[1] ? y : m), [0, 0]);
    const [bye, ...lines] = goodbye(rated.score);
    return [
      { len: 5.5, look: 'thermal', kind: 0, mask: 2, draw(a, b, t) {
        mascot(a, t, t < 1.4 ? 'think' : 'happy');
        stack(b, [[`Hey ${data.login}!`, 150, 'bric'], ['I’m Squishy, your loudest fan.', 54, 'body', 24], [`I counted every square of your ${data.year}.`, 54, 'body', 12], ['Ready? Let’s unwrap it.', 54, 'body', 12]], 0.5, t);
      } },
      { len: 4, look: 'thermal', kind: 0, mask: 1, draw(a, b, t) {
        face(inset(a, 40), t, true);
        slap(a, shout('intro', s.total), 0, t, 1.4);
        stack(b, [[data.login, 190, 'bric'], [`${data.year} in code`, 120, 'bric'], [`${date(data.days[0][0], full)} to ${date(data.days.at(-1)[0], full)}`, 40, 'body', 24]], 0.2, t);
      } },
      { len: 5, look: 'ember', kind: 3, mask: 0, draw(a, b, t) {
        glow(() => ticker(s.total, a, 'anton', 0.1, t));
        slap(a, shout('total', s.total), 0, t);
        const offset = new Date(data.days[0][0] + 'T00:00:00Z').getUTCDay(), per = Math.max(27, Math.ceil((data.days.length + offset) / 14)), pitch = b.w / per;
        const top = b.y + (b.h - pitch * 15 - 160 * k) / 2 + 160 * k;
        put(s.total === 1 ? 'contribution' : 'contributions', b.x, top - 100 * k, 120 * k, 'bric', 0.5, t, { maxW: b.w });
        put(`Active on ${s.active} of ${data.days.length} days`, b.x, top - 34 * k, 42 * k, 'body', 0.6, t, { maxW: b.w });
        data.days.forEach(([, n], i) => {
          const j = i + offset, w = Math.floor(j / 7), e = ease(t, 0.5 + i * 0.004, 0.4), z = pitch * 0.8 * e;
          if (!e) return;
          const px = b.x + (w % per) * pitch + (pitch * 0.8 - z) / 2, py = top + (Math.floor(w / per) * 8 + (j % 7)) * pitch + (pitch * 0.8 - z) / 2;
          x.globalAlpha = n ? 0.4 + 0.6 * Math.sqrt(n / s.bestDay[1]) : 0.13;
          x.fillStyle = ink; x.beginPath(); x.roundRect(px, py, z, z, z * 0.22); x.fill();
        });
        x.globalAlpha = 1;
      } },
      { len: 5, look: 'oil', kind: 1, mask: 2, draw(a, b, t) {
        ticker(s.bestDay[1], inset(a, 130), 'unb', 0.1, t);
        slap(inset(a, 70), shout('day', s.bestDay[1]), 3, t, 1.7, 0.05);
        stack(inset(b, 100), [['Your biggest day was', 56], [date(s.bestDay[0], { month: 'long', day: 'numeric' }), 150, 'bric'], ...(times >= 1.5 ? [[`${times.toFixed(1)} times your usual active day`, 46, 'body', 24]] : [])], 0.5, t);
      } },
      { len: 4.5, look: 'lime', kind: 2, mask: 0, flip: true, draw(a, b, t) {
        const max = Math.max(...s.months.map(m => m[1])), bw = a.w / s.months.length;
        s.months.forEach(([key, n], i) => {
          const h = Math.max(10 * k, (a.h - 70 * k) * (n / max) * ease(t, 0.3 + i * 0.07, 1));
          glow(() => bar(a.x + i * bw + bw * 0.1, a.y + a.h - 60 * k - h, bw * 0.8, h));
          put(date(key + '-01', { month: 'short' }), a.x + (i + 0.5) * bw, a.y + a.h - 10 * k, 32 * k, 'body', 0.3 + i * 0.07, t, { align: 'center', maxW: bw * 0.92 });
        });
        stack(b, [[date(s.bestMonth.key + '-01', { month: 'long' }), 200, 'syne'], ['was your month', 92, 'syne'], [`${count(s.bestMonth.n, 'contribution')}. Best week of the year: from ${date(s.bestWeek.start)}`, 42, 'body', 30]], 0.2, t);
        slap(b, shout('month', s.bestMonth.n), 1, t);
      } },
      { len: 4.5, quiz: ask.week, look: 'neon', kind: 4, mask: 0, draw(a, b, t) {
        const max = Math.max(...s.week), rh = a.h / 7, lw = 180 * k;
        s.week.forEach((n, i) => {
          const at = 0.3 + i * 0.09, y = a.y + i * rh, alpha = i === s.peak ? 1 : 0.72;
          put(DAYS[i].slice(0, 3), a.x, y + rh * 0.68, rh * 0.56, 'gloock', at, t, { alpha, maxW: lw - 16 * k });
          glow(() => bar(a.x + lw, y + rh * 0.12, Math.max(4 * k, (a.w - lw - 130 * k) * (n / max) * ease(t, at, 1.1)), rh * 0.76));
          put(fmt(n), a.x + a.w, y + rh * 0.65, rh * 0.44, 'gloock', at + 0.2, t, { align: 'right', alpha, maxW: 115 * k });
        });
        stack(b, [['You’re a', 110, 'gloock'], [`${DAYS[s.peak]} person`, 200, 'gloock'], [`${Math.round(s.week[s.peak] / s.total * 100)}% of your year happened on a ${DAYS[s.peak]}`, 42, 'body', 30]], 0.2, t);
        slap(b, shout('weekday', s.week[s.peak] / s.total * 100), 2, t, 1.7, 0.04);
      } },
      { len: 5, quiz: ask.streak, look: 'lilac', kind: 0, mask: 0, draw(a, b, t) {
        glow(() => ticker(s.streak.n, a, 'anton', 0.1, t));
        slap(a, shout('streak', s.streak.n), 1, t, 1.7, 0.04);
        stack(b, [[s.streak.n === 1 ? 'day in a row' : 'days in a row', 190, 'anton'], ['Your longest streak', 60, 'body', 16], [`${date(s.streak.start, full)} to ${date(s.streak.end, full)}`, 42, 'body', 8]], 0.4, t);
      } },
      L.length && { len: 4.5, quiz: ask.language, look: 'ice', kind: 3, mask: 0, draw(a, b, t) {
        const cx = a.x + a.w / 2, cy = a.y + a.h / 2, r = Math.min(a.w, a.h) / 2, th = r / 6.4;
        L.forEach((l, i) => {
          const ring = (part, style) => { x.lineWidth = th; x.lineCap = 'round'; x.strokeStyle = style; x.beginPath(); x.arc(cx, cy, r - th * (i + 0.5) * 1.16, -Math.PI / 2, -Math.PI / 2 + 2 * Math.PI * part); x.stroke(); };
          ring(1, 'rgba(255,255,255,.07)');
          glow(() => ring(Math.max(0.004, l.share * ease(t, 0.2 + i * 0.15, 1.3)), ink));
        });
        slap(a, shout('languages', L.length), 1, t);
        list(b, data.languageBasis === 'commits' ? 'Top languages, by commits' : 'Top languages, by repos', L.map(l => [l.name, `${Math.round(l.share * 100)}%`]), 0.3, t);
      } },
      R.length && { len: 5.5, look: 'thermal', kind: 1, mask: 1, flip: true, draw(a, b, t) {
        const spots = [[0.35, 0.38, 0.35], [0.82, 0.22, 0.19], [0.77, 0.67, 0.2], [0.45, 0.88, 0.12], [0.14, 0.84, 0.11]], z = Math.min(a.w, a.h);
        R.forEach((r, i) => {
          const [fx, fy, max] = spots[i], rad = z * max * (0.55 + 0.45 * r.commits / R[0].commits) * ease(t, 0.2 + i * 0.12, 0.8);
          const px = a.x + (a.w - z) / 2 + fx * z, py = a.y + (a.h - z) / 2 + fy * z;
          x.fillStyle = ink; x.beginPath(); x.arc(px, py, rad, 0, 7); x.fill();
          x.fillStyle = '#1f1f1f'; x.textAlign = 'center'; x.textBaseline = 'middle'; setFont('bric', Math.max(1, rad * 1.1)); x.fillText(i + 1, px, py + rad * 0.06);
        });
        list(b, 'Top repos, by commits', R.map(r => [short(r.name), fmt(r.commits)]), 0.3, t);
      } },
      O && { len: 4.5, look: 'ember', kind: 1, mask: 0, draw(a, b, t) {
        glow(() => ticker(O.prs, a, 'unb', 0.1, t));
        slap(a, shout('prs', O.prs), 4, t);
        stack(b, [[O.prs === 1 ? 'pull request' : 'pull requests', 150, 'unb'], [O.repos ? `to ${count(O.repos, 'repo')} you don’t own` : 'to repos you don’t own', 64, 'bric', 10],
          ...(O.biggest ? [['The biggest one', 40, 'body', 56], [short(O.biggest.name), 110, 'bric'], [count(O.biggest.stars, 'star'), 48, 'body', 4]] : [])], 0.4, t);
      } },
      past.length > 1 && { len: 5.5, look: 'lime', kind: 4, mask: 0, draw(a, b, t) {
        const bw = Math.min(a.w / past.length, 260 * k), x0 = a.x + (a.w - bw * past.length) / 2;
        past.forEach(([y, n], i) => {
          const at = 0.3 + i * 0.12, h = Math.max(10 * k, (a.h - 130 * k) * (n / top[1]) * ease(t, at, 1)), px = x0 + (i + 0.5) * bw;
          glow(() => bar(px - bw * 0.42, a.y + a.h - 60 * k - h, bw * 0.84, h));
          put(fmt(n), px, a.y + a.h - 78 * k - h, 38 * k, 'body', at + 0.3, t, { align: 'center', maxW: bw * 0.9 });
          put(String(y), px, a.y + a.h - 10 * k, 38 * k, 'body', at, t, { align: 'center', maxW: bw * 0.9 });
        });
        stack(b, [['Time machine', 56], [String(top[0]), 260, 'syne'], [top[0] === data.year ? 'your biggest year yet' : 'still your biggest year', 84, 'bric'], [`${count(past.reduce((n, y) => n + y[1], 0), 'contribution')} from ${past[0][0]} to ${data.year}`, 42, 'body', 30]], 0.2, t);
        slap(b, shout('growth', s.total / top[1]), 2, t, 1.9, 0.04);
      } },
      { len: 5, look: 'oil', kind: 3, mask: 0, draw(a, b, t) {
        const cx = a.x + a.w / 2, cy = a.y + a.h / 2, big = Math.min(a.w, a.h) / 2 * (0.6 + 0.4 * ease(t, 0, 1)), z = big * 0.95;
        glow(() => {
          x.beginPath();
          for (let i = 0; i <= 360; i++) { const g = i / 180 * Math.PI, r = big * (0.86 + 0.14 * Math.cos(g * 12)); x.lineTo(cx + r * Math.cos(g + t * 0.12), cy + r * Math.sin(g + t * 0.12)); }
          x.fillStyle = ink; x.fill();
        });
        face({ x: cx - z / 2, y: cy - z / 2, w: z, h: z }, 9, true);
        slap(a, shout('self', s.active / data.days.length), 0, t, 1.7, 0.04);
        stack(b, [['Your coding personality', 56], ...s.status[0].split(' ').map(w => [w, 210, 'syne']), [s.status[2], 60, 'bric', 24], [s.status[1], 42, 'body', 10]], 0.3, t);
      } },
      { len: 5.5, look: 'neon', kind: 1, mask: 2, draw(a, b, t) {
        const U = inset(span(a, b), 50), rows = Math.ceil(stickers.length / (tall ? 1 : 2)), top = U.y + 150 * k, pitch = Math.min(230 * k, (U.h - 170 * k) / rows), cw = tall ? U.w : U.w / 2;
        put('You’re also', U.x, U.y + 90 * k, 110 * k, 'bric', 0.1, t, { maxW: U.w });
        stickers.forEach((tag, i) => {
          const p = clamp((t - 0.5 - i * 0.28) / 0.22), col = tall ? 0 : i % 2, row = tall ? i : i >> 1;
          if (!p) return;
          const z = setFont('bric', Math.min(86 * k, pitch * 0.46), tag, cw - 150 * k), w = x.measureText(tag).width + z * 1.1;
          const slack = cw - w - 30 * k, px = U.x + col * cw + w / 2 + (tall ? slack * (i % 2) : 0), py = top + pitch * (row + 0.5);
          sticker(tag, px, py, z, p, STICKERS[i], (rand(i + 3) - 0.5) * 0.16, cw);
        });
      } },
      { len: 5, look: 'lilac', kind: 2, mask: 0, draw(a, b, t) {
        globe(a, lat, lon, t);
        slap(a, 'Pack your bags', 1, t, 2.1);
        stack(b, [['If your code were a place', 56], [city, 230, 'unb', 10], [vibe, 64, 'bric', 20], [why, 40, 'body', 16]], 0.8, t);
      } },
      pal?.login && { len: 7, look: 'ember', kind: 4, mask: 0, draw(a, b, t) {
        // Two faces slide in from the sides and overlap.
        const z = Math.min(a.w * 0.56, a.h * 0.8), e = ease(t, 0.1, 1.2), cy = a.y + a.h / 2, mid = a.x + a.w / 2;
        for (const [side, img, name] of [[1, data.twinFace, pal.name], [-1, avatar, data.login]]) {
          const cx = mid + side * (z * 0.39 + (1 - e) * a.w * 0.5);
          x.globalAlpha = e;
          glow(() => { x.globalAlpha = e; x.fillStyle = ink; medal(cx, cy, z * 0.56, 12, 0.05, t * 0.12 * side); x.globalAlpha = 1; });
          face({ x: cx - z * 0.46, y: cy - z * 0.46, w: z * 0.92, h: z * 0.92 }, 9, true, img, name);
          x.globalAlpha = 1;
        }
        slap(a, shout('twin', pal.pct), 0, t, 1.5, 0.04);
        stack(b, [['Your dev doppelgänger', 56], ...pal.name.split(' ').slice(0, 3).map(w => [w, 150, 'bric']), [`@${pal.login}`, 48, 'body', 6],
          [`${pal.pct}% match. Closer than ${pal.pct}% of pairs I checked`, 44, 'body', 24]], 0.5, t);
      } },
      // Squishy explains the match: what you share, and the one thing that sets you apart.
      pal?.login && { len: 6.5, look: 'thermal', kind: 0, mask: 2, draw(a, b, t) {
        mascot(a, t, t < 3.2 ? 'think' : 'wow');
        const [dh, dme, dthem] = pal.differ, first = pal.name.split(' ')[0];
        stack(b, [['Squishy compared notes', 56], [`You and ${first}`, 110, 'bric'],
          ['Alike', 40, 'body', 28], ...pal.same.map(([h, me, them]) => [`${h}: ${me}% vs ${them}%`, 52, 'bric', 6]),
          ['Not alike', 40, 'body', 24], [`${dh}: ${dme}% vs ${dthem}%`, 52, 'bric', 6],
          ...(pal.langs.length ? [[`You both write ${pal.langs.slice(0, 2).join(' and ')}`, 44, 'body', 24]] : [])], 0.4, t);
        slap(a, dme > dthem ? `You beat ${first} on that one` : `${first} wins that one. For now`, 3, t, 1.9, -0.04);
      } },
      !pal?.login && { len: 5.5, look: 'ember', kind: 4, mask: 0, draw(a, b, t) {
        mascot(a, t, 'proud');
        stack(b, [['Your dev doppelgänger', 56], ['One of a kind', 150, 'bric'], ['Too few busy days to compare yet.', 50, 'body', 24], ['Keep going, and ask me next year.', 50, 'body', 12]], 0.5, t);
      } },
      // Squishy leans in with a secret, sized to the year.
      { len: 6, look: 'thermal', kind: 0, mask: 2, draw(a, b, t) {
        mascot(a, t, t < 1.2 ? 'think' : t < 3.6 ? 'soft' : 'wink');
        const [lead, secret, after2] = [...SECRET].reverse().find(([n]) => s.total >= n)[1];
        const lines = secret.split(' ').reduce((l, w) => ((l.at(-1) + ' ' + w).length > 14 ? l.push(w) : (l[l.length - 1] += ' ' + w), l), ['']).map(l => l.trim()).filter(Boolean);
        stack(b, [[lead, 64, 'body'], ...lines.map((l, i) => [l, 130, 'bric', i ? 0 : 16]), [after2, 52, 'body', 20]], 0.6, t);
      } },
      { len: 7, quiz: tierQuiz(rated), look: rated.tier.toLowerCase(), kind: 3, mask: 0, draw(a, b, t) {
        const U = span(a, b);
        if (tall) {
          put('Your dev card', U.x + U.w / 2, U.y + 90 * k, 100 * k, 'bric', 0.1, t, { align: 'center' });
          put(EXPLAIN, U.x + U.w / 2, U.y + 150 * k, 38 * k, 'body', 0.3, t, { align: 'center', maxW: U.w });
          devCard({ x: U.x, y: U.y + 210 * k, w: U.w, h: U.h - 310 * k }, rated, t);
          slap(U, shout('card', rated.score), 5, t, 2.2);
        } else {
          devCard(a, rated, t);
          slap({ ...b, y: b.y + 40 * k }, shout('card', rated.score), 5, t, 2.2);
          stack(b, [['Your dev card', 110, 'bric'], [`${rated.tier}, rated ${rated.score} out of 99`, 60, 'body', 10], [EXPLAIN, 40, 'body', 24], ['Eight levels, from Spark to Legend.', 40, 'body', 8]], 0.4, t);
        }
      } },
      won.length && { len: 6.5, hold: HOLD, look: 'ice', kind: 0, mask: 0, draw(a, b, t) {
        const U = span(a, b), cols = tall ? 2 : 3, rows = Math.ceil(won.length / cols), head = (tall ? 250 : 130) * k, cw = U.w / cols, ch = Math.min((U.h - head) / rows, 520 * k);
        if (t < HOLD + 0.7) {
          gift(U.x + U.w / 2, U.y + U.h * (tall ? 0.52 : 0.6), (tall ? 620 : 400) * k, t);
          if (t < HOLD + 0.05) put(won.length === 1 ? 'You earned a reward' : `You earned ${won.length} rewards`, U.x + U.w / 2, U.y + 110 * k, 100 * k, 'bric', 0.1, t, { align: 'center', maxW: U.w });
        }
        if (t > HOLD + 0.3) put('All yours', U.x + U.w / 2, U.y + 100 * k, 130 * k, 'bric', HOLD + 0.3, t, { align: 'center' });
        won.forEach(([value, name, why], i) => {
          const at = HOLD + 0.25 + i * 0.12, p = ease(t, at, 1), last = i >= won.length - (won.length % cols || cols), short = last ? (won.length % cols || cols) : cols;
          if (!p) return;
          const tx = U.x + U.w / 2 + ((i % cols) - (short - 1) / 2) * cw, ty = U.y + head + ch * ((i / cols | 0) + 0.36), px = U.x + U.w / 2 + (tx - U.x - U.w / 2) * p, py = U.y + U.h / 2 + (ty - U.y - U.h / 2) * p;
          const r = Math.min(cw * 0.36, ch * 0.31) * p, [petals, depth] = [[12, 0.09], [5, 0.12], [8, 0.07], [3, 0.12], [20, 0.05], [6, 0.1]][i], turn = t * 0.25 * (i % 2 ? 1 : -1);
          glow(() => { x.fillStyle = ink; medal(px, py, r, petals, depth, turn); });
          x.fillStyle = '#1f1f1f'; medal(px, py, r * 0.7, 0, 0, 0);
          x.fillStyle = ink; setFont('anton', Math.max(1, r * 0.62), value, r * 1.15); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(value, px, py + r * 0.03);
          put(name, tx, ty + ch * 0.31 + 62 * k, 54 * k, 'bric', at + 0.4, t, { align: 'center', maxW: cw - 30 * k });
          put(why, tx, ty + ch * 0.31 + 102 * k, 32 * k, 'body', at + 0.5, t, { align: 'center', maxW: cw - 30 * k });
        });
        confetti(U, t);
      } },
      { len: 7.5, look: 'thermal', kind: 4, mask: 1, draw(a, b, t) {
        face(inset(a, 70), t, false);
        slap(inset(a, 50), shout('finale', s.total), 0, t, 1.8);
        const cw = (b.w - 40 * k) / 2, px = i => b.x + i * (cw + 40 * k);
        const cols = [['Top repos', R.map(r => short(r.name))], ['Top languages', L.map(l => l.name)]].filter(c => c[1].length);
        cols.forEach(([title, rows], i) => {
          put(title, px(i), b.y + 34 * k, 34 * k, 'body', 0.3, t);
          rows.forEach((r, j) => {
            const y = b.y + (92 + j * 58) * k;
            put(String(j + 1), px(i), y, 44 * k, 'bric', 0.4 + j * 0.06, t);
            put(r, px(i) + 42 * k, y, 44 * k, 'bric', 0.4 + j * 0.06, t, { maxW: cw - 42 * k });
          });
        });
        const y0 = b.y + (cols.length ? 130 + 58 * Math.max(...cols.map(c => c[1].length)) : 120) * k;
        [['Contributions', fmt(s.total)], ['Longest streak', count(s.streak.n, 'day')], ['Personality', s.status[0]], ['Dev card', `${rated.tier} ${rated.score}`]].forEach(([label, v], i) => {
          const y = y0 + (i >> 1) * 150 * k;
          put(label, px(i % 2), y, 34 * k, 'body', 0.9 + i * 0.1, t);
          put(v, px(i % 2), y + 68 * k, 68 * k, 'bric', 0.95 + i * 0.1, t, { maxW: cw });
        });
        put(`github.com/${data.login}`, b.x, b.y + b.h, 36 * k, 'body', 1.4, t, { maxW: b.w });
      } },
      { len: 6.5, look: 'thermal', kind: 0, mask: 2, draw(a, b, t) {
        mascot(a, t, t < 1.4 ? (rated.score >= 70 ? 'wow' : 'soft') : t > 4 ? 'wink' : 'happy');
        stack(b, [[bye, 150, 'bric'], [lines[0], 54, 'body', 24], [lines[1], 54, 'body', 12], ['Love, Squishy', 54, 'bric', 30]], 0.5, t);
      } },
    ].filter(Boolean);
  }

  return {
    get duration() { return duration; },
    get cards() { return cards.length; },
    look: i => LOOKS[i == null ? 'thermal' : cards[i].look],
    quiz: i => cards[i].quiz,
    hold: i => cards[i].hold,
    // Keeps the glow and the gift moving while the story waits. Saved videos use 0.
    set drift(v) { drift = v; },
    start: i => starts[i],
    settled: i => starts[i] + cards[i].len - FADE - 0.05, // animations done, fade out not begun
    cardAt: time => Math.max(0, starts.findLastIndex(v => time >= v - 1e-6)),
    load(d, img) {
      depart = Math.random(); // a new take-off point each story; every frame of that story agrees
      data = d; s = stats(d.days); avatar = img; duration = 0;
      // Cards with a Squishy bubble get time to read both of its lines. ponytail: spotted by source text; give cards a flag if this ever misfires.
      cards = build().map(c => (/slap\(/.test(c.draw) ? { ...c, len: Math.max(c.len, 6.5) } : c));
      starts = cards.map(c => { const at = duration; duration += c.len; return at; });
      return s;
    },
    // Any size works: the layout is fitted and centred, the glow fills the rest. bottom keeps room for controls.
    resize(w, h, bottom = 0) {
      W = canvas.width = w; H = canvas.height = h;
      for (const l of [text, win]) { l.c.width = w; l.c.height = h; }
      for (const l of layers) l.stale = true;
      fw = Math.ceil(w / 4); fh = Math.ceil(h / 4);
      gl.activeTexture(gl.TEXTURE3); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, fw, fh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, fieldTex, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      shadow.c.width = w >> 3; shadow.c.height = h >> 3;
      tall = h > w; foot = bottom;
      // A live phone screen is filled edge to edge with bigger type. Saved files keep the exact 9:16 frame.
      const phone = tall && bottom > 0, lw = phone ? 960 : tall ? 1080 : 1920, least = phone ? 1800 : tall ? 1920 : 1080;
      k = Math.min(w / lw, (h - bottom) / least);
      const lh = phone ? (h - bottom) / k : least, [side, top, gap, end] = phone ? [48, 100, 60, 40] : [80, 130, 80, 110], bh = (lh - top - gap - end) / 2;
      boxes = tall ? [[side, top, lw - 2 * side, bh], [side, top + bh + gap, lw - 2 * side, bh]] : [[90, 140, 800, 800], [1030, 140, 800, 800]];
      ox = (w - lw * k) / 2; oy = (h - bottom - lh * k) / 2;
    },
    // Pure function of time: nothing here depends on the previous frame.
    get cues() { return cues; },
    draw(time) {
      time = Math.min(Math.max(time, 0), duration - 1e-4);
      const i = this.cardAt(time), card = cards[i], t = Math.max(0, time - starts[i]);
      const fade = (i ? clamp(t / FADE) : 1) * (i < cards.length - 1 ? clamp((card.len - t) / FADE) : 1);
      this.render(card, t, time, fade, i + t / card.len, cards.length);
    },
    // The glow alone, in card i's colours, behind the opening, quiz and end screens.
    ambient(time, i) { this.render({ look: i == null ? 'thermal' : cards[i].look, kind: 0, mask: 3, draw: null }, 0, time, 1, 0, 0); },
    render(card, t, time, fade, progress, total) {
      const look = LOOKS[card.look];
      const [a, b] = (card.flip ? [boxes[1], boxes[0]] : boxes).map(([bx, by, w, h]) => ({ x: ox + bx * k, y: oy + by * k, w: w * k, h: h * k }));
      ink = look.ink;
      // A layer is cleared and uploaded only when it has ink now or had some on the last frame.
      for (const l of layers) { l.stale ||= l.used; l.used = l !== win && !!card.draw; if (l.stale) l.x.clearRect(0, 0, l.c.width, l.c.height); }
      cues = []; cardLen = card.len;
      card.draw?.(a, b, t);
      // Only the blurred shadow lands on the small canvas; the words themselves are drawn off its left edge.
      const { c, x: sx } = shadow;
      sx.shadowColor = '#000'; sx.shadowOffsetX = c.width * 2; sx.shadowBlur = 12 * k;
      if (card.draw) for (let n = 0; n < 2; n++) sx.drawImage(text.c, -c.width * 2, 0, c.width, c.height);
      layers.forEach((l, n) => { if (!l.used && !l.stale) return; l.stale = false; gl.activeTexture(gl.TEXTURE0 + n); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, l.c); });
      gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, null); // never sample the texture being drawn
      gl.useProgram(fu.prog); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, fw, fh);
      gl.uniform2f(fu.uRes, fw, fh); gl.uniform1f(fu.uT, (time + drift) * 1.4 + 4); gl.uniform1i(fu.uKind, card.kind); gl.uniform1i(fu.uMask, card.mask); gl.uniform1f(fu.uFlip, card.flip ? -1 : 1);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.useProgram(u.prog); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); gl.bindTexture(gl.TEXTURE_2D, fieldTex);
      gl.uniform2f(u.uRes, W, H); gl.uniform1f(u.uFade, fade); gl.uniform1f(u.uCount, total); gl.uniform1f(u.uFoot, foot); gl.uniform1f(u.uProg, progress);
      gl.uniform1f(u.uFrame, Math.floor((time + drift) * 30 + 1e-6)); gl.uniform3fv(u.uRamp, look.ramp);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}
