// One designed image of the whole year, for any app: 4:5 for feeds, 1:1 for anywhere, 9:16 for stories.
// Uses only data the story already loaded. Anything missing is left out, never guessed.
import { FACES, LOOKS } from './player.js';
import { blob } from './blob.js';

export const SHAPES = { portrait: 1350, square: 1080, story: 1920 };
export function drawRecap(canvas, d, shape = 'portrait') {
  const square = shape === 'square', story = shape === 'story', W = 1080, H = SHAPES[shape], x = canvas.getContext('2d'), look = LOOKS[d.tier.toLowerCase()] || LOOKS.thermal;
  canvas.width = W; canvas.height = H;
  const ink = look.ink, M = 80;
  x.fillStyle = look.base; x.fillRect(0, 0, W, H);
  // A soft band of the card's own colours along the top edge: the one decorative element.
  const g = x.createLinearGradient(0, 0, W, 0), stops = look.ramp;
  for (let i = 1; i < 6; i++) g.addColorStop((i - 1) / 4, `rgb(${stops.slice(i * 3, i * 3 + 3).map(v => Math.round(v * 255)).join(',')})`);
  x.fillStyle = g; x.fillRect(0, 0, W, 18);
  const font = (face, size, str, maxW = W - 2 * M) => { let z = size; do { x.font = FACES[face].replace('1px', `${z}px`); } while (str && x.measureText(str).width > maxW && (z -= 2) > 12); return z; };
  const text = (str, px, py, face, size, { maxW, align = 'left', alpha = 1 } = {}) => { font(face, size, str, maxW); x.globalAlpha = alpha; x.fillStyle = ink; x.textAlign = align; x.textBaseline = 'alphabetic'; x.fillText(str, px, py); x.globalAlpha = 1; };

  // Header: face, name, year.
  const av = square ? 150 : 190, top = square ? 70 : story ? 250 : 90;
  x.save(); x.beginPath(); x.arc(M + av / 2, top + av / 2, av / 2, 0, 7); x.fillStyle = ink; x.fill(); x.clip();
  if (d.avatar) x.drawImage(d.avatar, M, top, av, av);
  else { font('bric', av * 0.55); x.fillStyle = look.base; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.fillText(d.login[0].toUpperCase(), M + av / 2, top + av * 0.7); }
  x.restore();
  const hx = M + av + 36, hw = W - hx - M;
  text(d.name || d.login, hx, top + av * 0.45, 'bric', 64, { maxW: hw });
  text(`@${d.login} · ${d.year} in code`, hx, top + av * 0.45 + 56, 'body', 34, { maxW: hw, alpha: 0.8 });

  // The number, and what it is.
  let y = top + av + (square ? 210 : story ? 360 : 250);
  text(d.total.toLocaleString('en-US'), M - 6, y, 'anton', square ? 230 : 290, { maxW: W - 2 * M });
  y += square ? 60 : 72;
  text(d.total === 1 ? 'contribution' : 'contributions', M, y, 'bric', 56);

  // Three facts in a row.
  y += square ? 90 : story ? 170 : 110;
  const facts = [['Longest streak', `${d.streak} day${d.streak === 1 ? '' : 's'}`], ['Active days', `${d.active}`], ['Personality', d.status]];
  const cw = (W - 2 * M) / 3;
  facts.forEach(([label, v], i) => { text(label, M + i * cw, y, 'body', 30, { alpha: 0.75 }); text(v, M + i * cw, y + 58, 'bric', 50, { maxW: cw - 24 }); });

  // Dev card and languages.
  y += square ? 140 : story ? 210 : 150;
  const pill = `${d.tier} dev card, ${d.score} out of 99`;
  font('bric', 44, pill); const pw = x.measureText(pill).width + 64;
  x.fillStyle = ink; x.beginPath(); x.roundRect(M, y - 58, pw, 84, 42); x.fill();
  x.fillStyle = look.base; x.textAlign = 'left'; x.fillText(pill, M + 32, y);
  if (d.langs.length) text(`Wrote ${d.langs.slice(0, 3).join(', ')}`, M, y + (square ? 80 : 90), 'body', 36, { alpha: 0.85 });

  // Medals, portrait only: there is room to breathe.
  // Medals that would only repeat a number already on the image are skipped.
  const shown = [d.total.toLocaleString('en-US'), String(d.streak)], medals = d.medals.filter(m => !shown.includes(m[0]));
  if (!square && medals.length) {
    y += story ? 260 : 170;
    medals.slice(0, 3).forEach(([value, name], i) => {
      const cx = M + i * cw;
      text(value, cx, y, 'anton', 72, { maxW: cw - 24 });
      text(name, cx, y + 48, 'body', 30, { maxW: cw - 24, alpha: 0.85 });
    });
  }

  // Squishy signs it.
  const by = Math.max(y + 150, H - (story ? 320 : 140));
  blob(x, W - M - 70, by - 20, 120, 'happy', ink, look.base);
  text(`“${d.shout}”`, W - M - 160, by - 30, 'bric', 40, { align: 'right', maxW: W - 2 * M - 180 });
  text('Squishy, GitHub Wrapped', W - M - 160, by + 14, 'body', 28, { align: 'right', alpha: 0.75 });
  text('github-wrapped-red.vercel.app', M, Math.max(by + 80, H - (story ? 150 : 48)), 'body', 30, { alpha: 0.8 });
  return canvas;
}
