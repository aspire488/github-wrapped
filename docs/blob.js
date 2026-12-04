// Squishy, the mascot: your loudest fan. Warm, a bit dramatic, counts squares for fun, never laughs at a small number.
// An original blob, s pixels wide, centred on x, y. t (seconds) makes it breathe and blink; leave it 0 for a still pose.
// Moods: think, happy, wow, oops, proud, soft, wink.
export function blob(c, x, y, s, mood, body, ink = '#1f1f1f', t = 0) {
  const breathe = Math.sin(t * 3.4) * 0.035, blink = t > 0 && t % 3.3 > 3.18; // a blink every few seconds
  c.save(); c.translate(x, y + s * 0.42); c.scale((s / 100) * (1 + breathe), (s / 100) * (1 - breathe)); c.translate(0, -42);
  c.lineWidth = 6; c.lineJoin = c.lineCap = 'round'; c.strokeStyle = c.fillStyle = ink;
  // One outline: two soft ears, a round body and three wobbly feet.
  c.beginPath(); c.moveTo(-42, 8);
  c.bezierCurveTo(-44, -10, -42, -30, -35, -43); c.quadraticCurveTo(-31, -48, -14, -33);
  c.quadraticCurveTo(0, -37, 14, -33); c.quadraticCurveTo(31, -48, 35, -43);
  c.bezierCurveTo(42, -30, 44, -10, 42, 8); c.bezierCurveTo(42, 22, 46, 40, 34, 42);
  c.quadraticCurveTo(24, 44, 20, 34); c.quadraticCurveTo(12, 46, 0, 44); c.quadraticCurveTo(-12, 46, -20, 34);
  c.quadraticCurveTo(-24, 44, -34, 42); c.bezierCurveTo(-46, 40, -42, 22, -42, 8); c.closePath();
  c.stroke(); c.fillStyle = body; c.fill();
  const dot = (px, py, rx, ry = rx, fill = ink) => { c.fillStyle = fill; c.beginPath(); c.ellipse(px, py, rx, ry, 0, 0, 7); c.fill(); };
  const line = (...p) => { c.lineWidth = 5; c.beginPath(); c.moveTo(p[0], p[1]); c.quadraticCurveTo(p[2], p[3], p[4], p[5]); c.stroke(); };
  const smile = (w, d) => { c.fillStyle = ink; c.beginPath(); c.moveTo(-w, 6); c.quadraticCurveTo(0, 6 + d, w, 6); c.closePath(); c.fill(); };
  const look = Math.sin(t * 0.7) * 2; // the eyes drift a little
  for (const side of [-1, 1]) {
    const ex = side * 18;
    if (mood === 'happy' || mood === 'proud' || (mood === 'wink' && side > 0)) line(ex - 8, -6, ex, -18, ex + 8, -6);
    else if (mood === 'oops') { line(side * 26, -15, ex, -11, side * 11, -8); line(side * 26, -1, ex, -5, side * 11, -8); }
    else if (mood === 'soft') line(ex - 8, -9, ex, -4, ex + 8, -9);
    else if (blink) line(ex - 8, -8, ex, -6, ex + 8, -8);
    else { const big = mood === 'wow' ? 11 : 9; dot(ex + look, -8, big, big + 2); dot(ex + 3 + look, mood === 'think' ? -14 : -12, 3.5, 3.5, body); }
    if (mood === 'proud') line(ex - 9, -26, ex, -30, ex + 9, -26); // raised brows
  }
  c.globalAlpha *= 0.25; dot(-30, 7, 6, 4); dot(30, 7, 6, 4); c.globalAlpha *= 4;
  if (mood === 'wow') dot(0, 13, 6, 8);
  else if (mood === 'happy' || mood === 'wink') smile(10, 22);
  else if (mood === 'proud') smile(13, 16);
  else if (mood === 'oops') { line(-12, 14, -6, 6, 0, 12); line(0, 12, 6, 18, 12, 10); }
  else if (mood === 'soft') line(-7, 10, 0, 16, 7, 10);
  else line(-5, 12, 1, 13, 7, 9);
  c.restore();
}
