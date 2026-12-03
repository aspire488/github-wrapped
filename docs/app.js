import { createPlayer, loadAvatar, loadFonts } from './player.js';
import { factors, fromBrowser, history as pastYears, inYear, thisYear } from './github.js';
import { stats } from './stats.js';
import { activeYears, twin, yearShout } from './rewards.js';
import { TWINS } from './twins.js';
import { blob } from './blob.js';
import { verdict } from './quiz.js';
import { exportVideo } from './export.js';

const $ = id => document.getElementById(id);
const canvas = $('stage');
let still = matchMedia('(prefers-reduced-motion: reduce)').matches; // pressing Play overrides it
const coarse = matchMedia('(pointer: coarse)').matches;
let side = 1080, gaps = []; // preview short side in pixels, and recent frame times
let player, login, year, years = [], file, worn, scene = 'ask', glow = null;
let time = 0, playing = false, last = 0, busy = false, loading = false, answers = new Map(), opened = false, drift = 0;

// The same starburst as the status card.
$('burst').setAttribute('d', 'M' + Array.from({ length: 181 }, (_, i) => {
  const a = i / 90 * Math.PI, r = 43 + 6.5 * Math.cos(a * 12);
  return `${(r * Math.cos(a)).toFixed(2)} ${(r * Math.sin(a)).toFixed(2)}`;
}).join('L') + 'Z');

function wear(look) {
  if (look === worn) return;
  worn = look;
  document.documentElement.style.setProperty('--base', look.base);
  document.documentElement.style.setProperty('--ink', look.ink);
  document.querySelector('meta[name=theme-color]').content = look.base;
}
function paint() {
  if (scene === 'story') { player.draw(time); wear(player.look(player.cardAt(time))); }
  else { player.ambient(still ? 2 : performance.now() / 1000, glow); wear(player.look(glow)); }
}
function setPlaying(on) {
  playing = on; last = performance.now();
  $('play').textContent = on ? 'Pause' : 'Play';
}
const waiting = () => scene === 'story' && playing && !opened && player.hold(player.cardAt(time)) <= time - player.start(player.cardAt(time)) + 1e-6;
const unanswered = i => player.quiz(i) && !answers.has(i);
function loop(now) {
  if (!busy && (playing || (scene !== 'story' && !still))) {
    if (playing) {
      const before = player.cardAt(time);
      const dt = Math.max(0, now - last) / 1000;
      if (waiting()) player.drift = drift += dt; else time += dt;
      const i = player.cardAt(time);
      // The gift stays shut until it is tapped.
      if (!opened && player.hold(i)) time = Math.min(time, player.start(i) + player.hold(i));
      $('hint').textContent = 'Tap to unwrap'; $('hint').hidden = !waiting();
      if (time >= player.duration) end(true);
      else if (i !== before && unanswered(i)) ask(i);
    }
    paint();
    // A slow device gets fewer pixels, never fewer frames.
    // Only a device that cannot keep up gets fewer pixels. The median ignores a stray stall.
    if (gaps.push(now - last) === 60) {
      const typical = gaps.sort((a, b) => a - b)[30];
      gaps = [];
      if (typical > 24 && side > 720) { side = Math.max(720, side * 0.8); fit(); }
    }
  }
  last = now;
  requestAnimationFrame(loop);
}
// The preview fills the window. Every device starts at full sharpness; saved files are always full size.
function fit() {
  if (busy) return;
  const w = innerWidth, h = innerHeight, scale = Math.min(devicePixelRatio, side / Math.min(w, h));
  player.resize(Math.round(w * scale), Math.round(h * scale), scene === 'story' ? Math.round($('story').querySelector('footer').offsetHeight * scale) : 0);
  paint();
}
function show(name, colours = null) {
  scene = name; glow = colours; $('hint').hidden = true;
  for (const id of ['ask', 'story', 'quiz', 'end']) $(id).hidden = id !== name;
  footer('words'); fit();
}

// The footer shows one thing at a time: the words, the sizes, or a note.
function footer(part, text = '') {
  for (const id of ['words', 'sizes', 'note']) $(id).hidden = id !== part;
  $('note').textContent = text;
  $('done').hidden = part !== 'note' || busy;
  $('share').hidden = $('done').hidden || !file || !navigator.canShare?.({ files: [file] });
}

function react(mood) {
  const c = $('blob'), css = getComputedStyle(c);
  c.width = c.height = 240;
  blob(c.getContext('2d'), 120, 120, 215, mood, css.getPropertyValue('--ink'), css.getPropertyValue('--base'));
  c.classList.remove('pop'); void c.offsetWidth; c.classList.add('pop');
}

// A question stops the story just before the card that answers it.
function ask(i) {
  setPlaying(false);
  const { q, options, answer } = player.quiz(i);
  $('question').textContent = q;
  $('options').replaceChildren(...options.map(o => Object.assign(document.createElement('button'), { type: 'button', textContent: o })));
  for (const b of $('options').children) b.addEventListener('click', () => {
    answers.set(i, b.textContent === answer);
    b.classList.add('picked');
    for (const o of $('options').children) { o.disabled = true; o.classList.toggle('wrong', o.textContent !== answer); }
    $('question').textContent = verdict(player.quiz(i), b.textContent, answers.size - 1);
    react(answers.get(i) ? 'happy' : 'oops');
    setTimeout(() => {
      time = still ? player.settled(i) : player.start(i);
      show('story'); setPlaying(!still); $('next').focus({ focusVisible: false });
    }, answers.get(i) ? 1800 : 3200); // a miss has more to read
  });
  show('quiz', i);
  react('think');
  $('question').focus({ focusVisible: false });
}
function end(finished) {
  setPlaying(false);
  if (finished) time = player.duration;
  const right = [...answers.values()].filter(Boolean).length;
  $('score').textContent = answers.size ? `You got ${right} of ${answers.size} right. ${right === answers.size ? 'Bravo, you know you.' : right ? 'Not bad, mahn.' : 'You’re full of surprises.'}` : '';
  $('endMsg').textContent = '';
  $('replay').textContent = time >= player.duration ? 'Watch again' : 'Back to the story';
  $('years').replaceChildren(...years.map(([y, n]) => new Option(`${y}, ${n.toLocaleString('en-US')} contribution${n === 1 ? '' : 's'}`, y, false, y === year)));
  $('endTitle').textContent = years.length > 1 ? 'Want to see another year?' : 'One year on the board';
  $('pick').hidden = years.length < 2;
  praise();
  show('end', player.cards - 1);
  $('endTitle').focus({ focusVisible: false });
}

const praise = () => { $('praise').textContent = yearShout(years, Number($('years').value), thisYear()); };

async function fetchUser(name, y) {
  const r = await fetch(`api/wrapped?user=${encodeURIComponent(name)}&year=${y}`);
  if ((r.headers.get('content-type') || '').includes('json')) {
    const body = await r.json();
    if (!r.ok) throw new Error(body.error);
    return body;
  }
  // No server route, or it cannot answer: use public sources.
  return fromBrowser(name, y);
}

async function make(name, y, msg) {
  if (loading) return;
  if (!/^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i.test(name)) { msg.textContent = 'Type a GitHub username: letters, numbers and single hyphens.'; return $('user').focus(); }
  loading = true; msg.textContent = `Reading ${name}’s ${y}`;
  try {
    const [data, past, signals] = await Promise.all([fetchUser(name, y), pastYears(name), factors(name, y)]);
    data.history = past; data.factors = signals;
    data.days = inYear(data.days, y);
    const active = past.findLast(([p, n]) => p < y && n);
    // The year picker comes after a story, so a quiet year at the opening would be a dead end.
    if (!data.days.some(d => d[1]) && active && msg === $('msg')) { loading = false; return make(name, active[0], msg); }
    if (!data.days.some(d => d[1])) throw new Error(`${data.login} has no public contributions in ${y}.`);
    const pal = twin(stats(data.days), data, TWINS);
    const [avatar, twinFace] = await Promise.all([loadAvatar(data.avatar), loadAvatar(`https://avatars.githubusercontent.com/u/${pal.id}?s=460`), loadFonts().catch(() => {})]);
    data.twinFace = twinFace;
    const s = player.load(data, avatar);
    login = data.login; year = y; years = activeYears(past, y, s.total); file = null; answers = new Map(); opened = false; player.drift = drift = 0;
    time = still ? player.settled(0) : 0;
    history.replaceState(null, '', `?u=${login}&y=${year}`);
    document.title = `${login}’s ${year} in code`;
    canvas.setAttribute('aria-label', `${login} in ${year}: ${s.total.toLocaleString('en-US')} contributions, longest streak ${s.streak.n} days, ${s.status[0]}.`);
    msg.textContent = '';
    show('story'); setPlaying(!still); $('next').focus({ focusVisible: false });
    $('hint').textContent = still ? 'Reduced motion is on. Press Play to animate.' : 'Tap to unwrap'; $('hint').hidden = !still;
    countPlay();
  } catch (e) { msg.textContent = e instanceof TypeError ? 'GitHub could not be reached. Check your connection and try again.' : e.message; }
  loading = false;
}

// Adds one to the public story-play count. No username or GitHub data is sent.
function countPlay() {
  // Do not count local development runs. Production domains and preview deployments count.
  if (['localhost', '127.0.0.1', '::1'].includes(location.hostname)) return;
  fetch('https://abacus.jasoncameron.dev/hit/aspire488-github-wrapped/stories', {
    method: 'GET',
    mode: 'cors',
    cache: 'no-store',
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    keepalive: true
  }).then(response => {
    if (!response.ok) throw new Error(`Abacus returned HTTP ${response.status}`);
    return response.json();
  }).then(data => {
    if (!Number.isFinite(data.value)) throw new Error('Abacus returned an invalid counter value');
  }).catch(error => console.warn('[GitHub Wrapped] Story counter failed:', error));
}

function step(by) {
  if (busy || scene !== 'story') return;
  $('hint').hidden = true;
  const now = player.cardAt(time), i = Math.max(0, now + by);
  if (by > 0 && playing && !opened && player.hold(now)) { opened = true; time = player.start(now) + player.hold(now); navigator.vibrate?.(30); return; }
  if (i >= player.cards) return end(true);
  if (by > 0 && unanswered(i)) return ask(i);
  if (player.hold(i) && !opened && !still && by > 0) setPlaying(true);
  time = playing ? player.start(i) : player.settled(i);
  paint();
}
function download(blob, name) {
  file = new File([blob], name, { type: blob.type });
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  return `Saved, ${(blob.size / 1e6).toFixed(1)} MB`;
}
// Runs a full size render, then puts the preview back.
async function save(w, h, work) {
  setPlaying(false); busy = true; footer('note', 'Rendering');
  player.drift = drift = 0; $('hint').hidden = true;
  player.resize(w, h);
  const awake = await navigator.wakeLock?.request('screen').catch(() => null); // a sleeping phone stops the render
  let result;
  try { result = await work(); } catch (e) { result = `Not saved. ${e.message}`; }
  awake?.release().catch(() => {});
  busy = false; fit(); footer('note', result);
}
const saveVideo = (shape, w, h) => save(w, h, async () => {
  const { blob, ext } = await exportVideo(canvas, player, p => { $('note').textContent = `Rendering ${Math.round(p * 100)}%. Keep this page open.`; });
  return download(blob, `${login}-${year}-${shape}.${ext}`);
});

$('form').addEventListener('submit', e => { e.preventDefault(); make($('user').value.trim().replace(/^@/, ''), thisYear(), $('msg')); });
$('prev').addEventListener('click', () => step(-1));
$('next').addEventListener('click', () => step(1));
$('play').addEventListener('click', () => { still = false; $('hint').hidden = true; setPlaying(!playing); });
$('video').addEventListener('click', () => { setPlaying(false); footer('sizes'); });
$('back').addEventListener('click', () => footer('words'));
$('done').addEventListener('click', () => footer('words'));
$('more').addEventListener('click', () => end(false));
$('tall').addEventListener('click', () => saveVideo('tall', 1080, 1920));
$('wide').addEventListener('click', () => saveVideo('wide', 1920, 1080));
$('card').addEventListener('click', () => {
  const i = player.cardAt(time);
  time = player.settled(i);
  save(1080, 1920, async () => {
    player.draw(time);
    const blob = await new Promise(r => canvas.toBlob(r, 'image/png'));
    if (!blob) throw new Error('Try again.');
    return download(blob, `${login}-${year}-card-${i + 1}.png`);
  });
});
$('share').addEventListener('click', () => navigator.share({ files: [file] }).catch(e => { if (e.name !== 'AbortError') footer('note', `Not shared. ${e.message}`); }));
$('replay').addEventListener('click', () => {
  if (time >= player.duration) { time = still ? player.settled(0) : 0; opened = false; }
  show('story'); setPlaying(!still);
});
$('years').addEventListener('change', praise);
$('pick').addEventListener('submit', e => { e.preventDefault(); make(login, Number($('years').value), $('endMsg')); });
$('other').addEventListener('click', () => {
  show('ask'); history.replaceState(null, '', location.pathname); document.title = 'Your commits have been talking';
  $('user').value = ''; $('user').focus();
});
addEventListener('keydown', e => { if (e.key === 'ArrowLeft') step(-1); if (e.key === 'ArrowRight') step(1); });

try {
  player = createPlayer(canvas);
  addEventListener('resize', fit);
  fit();
  requestAnimationFrame(loop);
  const params = new URLSearchParams(location.search), asked = params.get('u'), y = Number(params.get('y'));
  if (asked) { $('user').value = asked; make(asked, Number.isInteger(y) && y >= 2008 && y <= thisYear() ? y : thisYear(), $('msg')); }
  else if (!coarse) $('user').focus();
} catch (e) { $('msg').textContent = e.message; $('go').disabled = true; }
