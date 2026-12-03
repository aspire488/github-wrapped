import { VERT, FRAG } from './shader.js';
import { stats } from './stats.js';
import { quizzes } from './quiz.js';

const FADE = 0.3;
const FACES = { bric: '800 1px "Bricolage Grotesque"', anton: '400 1px Anton', gloock: '400 1px Gloock', syne: '800 1px Syne', unb: '800 1px Unbounded', body: '600 1px "Bricolage Grotesque"' };
// Base, then five stops. The second value is the single text colour on that card.
const LOOKS = Object.fromEntries(Object.entries({
  thermal: ['#1f1f1f #4c6420 #ff6f61 #9a8cff #d8f4ff #3cc4d0', '#cdf06a'],
  oil: ['#1f1f1f #7a3a44 #19d45a #4c8bff #b4e2ff #6a3cff', '#ff9a8c'],
  ember: ['#ff6b4a #ffb02e #ffe96b #ff7ad9 #7a2cff #2a0a5e', '#1a0b12'],
  neon: ['#1f1f1f #4a1d7e #ff3d9a #ffb03a #fff3a0 #48e0b0', '#ffd25e'],
  lime: ['#c8f250 #4fdc8a #2cb8e8 #3c50ff #1a1260 #ff5ab0', '#10180a'],
  ice: ['#1f1f1f #123f70 #2c7cff #6ff0e0 #f4ffd0 #ff8a5c', '#9fe8ff'],
  lilac: ['#c9b6ff #ff8ac8 #ff5a3c #ffc63c #1fa86a #123a30', '#1c1038'],
}).map(([name, [ramp, ink]]) => [name, { ink, base: ramp.slice(0, 7), ramp: ramp.split(' ').flatMap(h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255)) }]));
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

const clamp = v => Math.min(1, Math.max(0, v));
const ease = (t, start, len) => 1 - (1 - clamp((t - start) / len)) ** 4;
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
  const prog = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src); gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
    gl.attachShader(prog, sh);
  }
  gl.bindAttribLocation(prog, 0, 'p'); gl.linkProgram(prog); gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const names = ['uRes', 'uT', 'uFade', 'uProg', 'uCount', 'uFrame', 'uFlip', 'uKind', 'uMask', 'uFoot', 'uRamp', 'uText', 'uShadow', 'uWin'];
  const u = Object.fromEntries(names.map(n => [n, gl.getUniformLocation(prog, n)]));
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  const layers = ['uText', 'uShadow', 'uWin'].map((name, i) => {
    const c = document.createElement('canvas');
    gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    for (const [a, b] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, a, b);
    gl.uniform1i(u[name], i);
    return { c, x: c.getContext('2d') };
  });
  const [text, shadow, win] = layers;
  let x = text.x, W, H, k, tall, ox, oy, foot = 0, data, s, avatar, ink, cards = [], starts = [], duration = 1;

  // Whatever fn draws becomes a window onto the glow instead of ink.
  const glow = fn => { x = win.x; fn(); x = text.x; };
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
    const str = fmt(n), cap = face === 'anton' ? 0.87 : 0.73, ref = 200;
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
  function face(b, t, round) {
    const z = Math.min(b.w, b.h) * (0.86 + 0.14 * ease(t, 0, 0.8)), px = b.x + (b.w - z) / 2, py = b.y + (b.h - z) / 2;
    x.save(); x.beginPath();
    if (round) x.arc(px + z / 2, py + z / 2, z / 2, 0, 7); else x.rect(px, py, z, z);
    x.clip();
    if (avatar) x.drawImage(avatar, px, py, z, z);
    else {
      x.fillStyle = ink; x.fillRect(px, py, z, z);
      setFont('bric', z * 0.6); x.fillStyle = '#1f1f1f'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText(data.login[0].toUpperCase(), px + z / 2, py + z / 2);
    }
    x.restore();
  }
  const bar = (px, py, w, h) => { x.fillStyle = ink; x.beginPath(); x.roundRect(px, py, w, h, Math.min(w, h, 28 * k) / 2); x.fill(); };
  const inset = (b, n) => ({ x: b.x + n * k, y: b.y + n * k, w: b.w - 2 * n * k, h: b.h - 2 * n * k });

  // kind: 0 thermal, 1 feathers, 2 curtains, 3 swirl, 4 ripples. mask: 0 windows only, 1 hero half, 2 edges.
  // draw gets the hero box, the info box and the time within the card.
  function build() {
    const times = s.bestDay[1] / (s.total / s.active), L = data.languages, R = data.topRepos, O = data.openSource, ask = quizzes(s, L, data.languageBasis);
    return [
      { len: 4, look: 'thermal', kind: 0, mask: 1, draw(a, b, t) {
        face(inset(a, 40), t, true);
        stack(b, [[data.login, 190, 'bric'], [`${data.year} in code`, 120, 'bric'], [`${date(data.days[0][0], full)} to ${date(data.days.at(-1)[0], full)}`, 40, 'body', 24]], 0.2, t);
      } },
      { len: 5, look: 'ember', kind: 3, mask: 0, draw(a, b, t) {
        glow(() => ticker(s.total, a, 'anton', 0.1, t));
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
      { len: 4, look: 'oil', kind: 1, mask: 2, draw(a, b, t) {
        ticker(s.bestDay[1], inset(a, 130), 'unb', 0.1, t);
        stack(inset(b, 100), [['Your biggest day was', 56], [date(s.bestDay[0], { month: 'long', day: 'numeric' }), 150, 'bric'], ...(times >= 1.5 ? [[`${times.toFixed(1)} times your usual active day`, 46, 'body', 24]] : [])], 0.5, t);
      } },
      { len: 4.5, look: 'lime', kind: 2, mask: 0, flip: true, draw(a, b, t) {
        const max = Math.max(...s.months.map(m => m[1])), bw = a.w / s.months.length;
        s.months.forEach(([key, n], i) => {
          const h = Math.max(10 * k, (a.h - 70 * k) * (n / max) * ease(t, 0.3 + i * 0.07, 1));
          glow(() => bar(a.x + i * bw + bw * 0.1, a.y + a.h - 60 * k - h, bw * 0.8, h));
          put(date(key + '-01', { month: 'short' }), a.x + (i + 0.5) * bw, a.y + a.h - 10 * k, 32 * k, 'body', 0.3 + i * 0.07, t, { align: 'center', maxW: bw * 0.92 });
        });
        stack(b, [[date(s.bestMonth.key + '-01', { month: 'long' }), 200, 'syne'], ['was your month', 92, 'syne'], [`${count(s.bestMonth.n, 'contribution')}, best week from ${date(s.bestWeek.start)}`, 42, 'body', 30]], 0.2, t);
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
      } },
      { len: 4, quiz: ask.streak, look: 'lilac', kind: 0, mask: 0, draw(a, b, t) {
        glow(() => ticker(s.streak.n, a, 'anton', 0.1, t));
        stack(b, [[s.streak.n === 1 ? 'day in a row' : 'days in a row', 190, 'anton'], ['Your longest streak', 60, 'body', 16], [`${date(s.streak.start, full)} to ${date(s.streak.end, full)}`, 42, 'body', 8]], 0.4, t);
      } },
      L.length && { len: 4.5, quiz: ask.language, look: 'ice', kind: 3, mask: 0, draw(a, b, t) {
        const cx = a.x + a.w / 2, cy = a.y + a.h / 2, r = Math.min(a.w, a.h) / 2, th = r / 6.4;
        L.forEach((l, i) => {
          const ring = (part, style) => { x.lineWidth = th; x.lineCap = 'round'; x.strokeStyle = style; x.beginPath(); x.arc(cx, cy, r - th * (i + 0.5) * 1.16, -Math.PI / 2, -Math.PI / 2 + 2 * Math.PI * part); x.stroke(); };
          ring(1, 'rgba(255,255,255,.07)');
          glow(() => ring(Math.max(0.004, l.share * ease(t, 0.2 + i * 0.15, 1.3)), ink));
        });
        list(b, data.languageBasis === 'commits' ? 'Top languages, by commits' : 'Top languages, by repos', L.map(l => [l.name, `${Math.round(l.share * 100)}%`]), 0.3, t);
      } },
      R.length && { len: 4.5, look: 'thermal', kind: 1, mask: 1, flip: true, draw(a, b, t) {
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
        stack(b, [[O.prs === 1 ? 'pull request' : 'pull requests', 150, 'unb'], [O.repos ? `to ${count(O.repos, 'repo')} you don’t own` : 'to repos you don’t own', 64, 'bric', 10],
          ...(O.biggest ? [['The biggest one', 40, 'body', 56], [short(O.biggest.name), 110, 'bric'], [count(O.biggest.stars, 'star'), 48, 'body', 4]] : [])], 0.4, t);
      } },
      { len: 4.5, look: 'oil', kind: 3, mask: 0, draw(a, b, t) {
        const cx = a.x + a.w / 2, cy = a.y + a.h / 2, big = Math.min(a.w, a.h) / 2 * (0.6 + 0.4 * ease(t, 0, 1)), z = big * 0.95;
        glow(() => {
          x.beginPath();
          for (let i = 0; i <= 360; i++) { const g = i / 180 * Math.PI, r = big * (0.86 + 0.14 * Math.cos(g * 12)); x.lineTo(cx + r * Math.cos(g + t * 0.12), cy + r * Math.sin(g + t * 0.12)); }
          x.fillStyle = ink; x.fill();
        });
        face({ x: cx - z / 2, y: cy - z / 2, w: z, h: z }, 9, true);
        stack(b, [['Your coding status', 56], ...s.status[0].split(' ').map(w => [w, 210, 'syne']), [s.status[1], 48, 'body', 30]], 0.3, t);
      } },
      { len: 6, look: 'thermal', kind: 4, mask: 1, draw(a, b, t) {
        face(inset(a, 70), t, false);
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
        [['Contributions', fmt(s.total)], ['Longest streak', count(s.streak.n, 'day')], ['Coding status', s.status[0]], ['Best day', date(s.bestDay[0])]].forEach(([label, v], i) => {
          const y = y0 + (i >> 1) * 150 * k;
          put(label, px(i % 2), y, 34 * k, 'body', 0.9 + i * 0.1, t);
          put(v, px(i % 2), y + 68 * k, 68 * k, 'bric', 0.95 + i * 0.1, t, { maxW: cw });
        });
        put(`github.com/${data.login}`, b.x, b.y + b.h, 36 * k, 'body', 1.4, t, { maxW: b.w });
      } },
    ].filter(Boolean);
  }

  return {
    get duration() { return duration; },
    get cards() { return cards.length; },
    look: i => LOOKS[i == null ? 'thermal' : cards[i].look],
    quiz: i => cards[i].quiz,
    start: i => starts[i],
    settled: i => starts[i] + cards[i].len - FADE - 0.05, // animations done, fade out not begun
    cardAt: time => Math.max(0, starts.findLastIndex(v => time >= v - 1e-6)),
    load(d, img) {
      data = d; s = stats(d.days); avatar = img; cards = build(); duration = 0;
      starts = cards.map(c => { const at = duration; duration += c.len; return at; });
      return s;
    },
    // Any size works: the layout is fitted and centred, the glow fills the rest. bottom keeps room for controls.
    resize(w, h, bottom = 0) {
      W = canvas.width = w; H = canvas.height = h;
      for (const l of [text, win]) { l.c.width = w; l.c.height = h; }
      shadow.c.width = w >> 3; shadow.c.height = h >> 3;
      tall = h > w; foot = bottom;
      const [lw, lh] = tall ? [1080, 1920] : [1920, 1080];
      k = Math.min(w / lw, (h - bottom) / lh);
      ox = (w - lw * k) / 2; oy = (h - bottom - lh * k) / 2;
      gl.viewport(0, 0, w, h);
    },
    // Pure function of time: nothing here depends on the previous frame.
    draw(time) {
      time = Math.min(Math.max(time, 0), duration - 1e-4);
      const i = this.cardAt(time), card = cards[i], t = Math.max(0, time - starts[i]);
      const fade = (i ? clamp(t / FADE) : 1) * (i < cards.length - 1 ? clamp((card.len - t) / FADE) : 1);
      this.render(card, t, time, fade, i + t / card.len, cards.length);
    },
    // The glow alone, in card i's colours, behind the opening, quiz and end screens.
    ambient(time, i) { this.render({ look: i == null ? 'thermal' : cards[i].look, kind: 0, mask: 3, draw() {} }, 0, time, 1, 0, 0); },
    render(card, t, time, fade, progress, total) {
      const look = LOOKS[card.look];
      const boxes = tall ? [[80, 130, 920, 800], [80, 1010, 920, 800]] : [[90, 140, 800, 800], [1030, 140, 800, 800]];
      const [a, b] = (card.flip ? boxes.reverse() : boxes).map(([bx, by, w, h]) => ({ x: ox + bx * k, y: oy + by * k, w: w * k, h: h * k }));
      ink = look.ink;
      text.x.clearRect(0, 0, W, H); win.x.clearRect(0, 0, W, H);
      card.draw(a, b, t);
      // Only the blurred shadow lands on the small canvas; the words themselves are drawn off its left edge.
      const { c, x: sx } = shadow;
      sx.clearRect(0, 0, c.width, c.height);
      sx.shadowColor = '#000'; sx.shadowOffsetX = c.width * 2; sx.shadowBlur = 12 * k;
      for (let n = 0; n < 2; n++) sx.drawImage(text.c, -c.width * 2, 0, c.width, c.height);
      layers.forEach((l, n) => { gl.activeTexture(gl.TEXTURE0 + n); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, l.c); });
      gl.uniform2f(u.uRes, W, H); gl.uniform1f(u.uT, time * 1.4 + 4); gl.uniform1i(u.uKind, card.kind); gl.uniform1i(u.uMask, card.mask);
      gl.uniform1f(u.uFlip, card.flip ? -1 : 1); gl.uniform1f(u.uFade, fade); gl.uniform1f(u.uCount, total); gl.uniform1f(u.uFoot, foot); gl.uniform1f(u.uProg, progress);
      gl.uniform1f(u.uFrame, Math.floor(time * 30 + 1e-6)); gl.uniform3fv(u.uRamp, look.ramp);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}
