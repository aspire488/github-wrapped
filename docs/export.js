const FPS = 30, BITRATE = 8e6;

export async function exportVideo(canvas, player, onProgress) {
  const mb = await import('./vendor/mediabunny.min.mjs');
  const { width, height } = canvas;
  if (typeof VideoEncoder !== 'undefined' && await mb.canEncodeVideo('avc', { width, height, bitrate: BITRATE })) {
    const output = new mb.Output({ format: new mb.Mp4OutputFormat({ fastStart: 'in-memory' }), target: new mb.BufferTarget() });
    const source = new mb.CanvasSource(canvas, { codec: 'avc', bitrate: BITRATE });
    output.addVideoTrack(source, { frameRate: FPS });
    await output.start();
    const frames = Math.round(player.duration * FPS);
    for (let f = 0; f < frames; f++) {
      player.draw(f / FPS);
      await source.add(f / FPS, 1 / FPS);
      if (f % 10 === 0) { onProgress(f / frames); await new Promise(r => setTimeout(r)); }
    }
    await output.finalize();
    return { blob: new Blob([output.target.buffer], { type: 'video/mp4' }), ext: 'mp4' };
  }
  // No H.264 encoder: record in real time instead.
  if (typeof MediaRecorder === 'undefined') throw new Error('This browser cannot encode video. Try Chrome, Edge or Safari.');
  const type = ['video/mp4', 'video/webm'].find(m => MediaRecorder.isTypeSupported(m));
  if (!type) throw new Error('This browser cannot encode video. Try Chrome, Edge or Safari.');
  const rec = new MediaRecorder(canvas.captureStream(FPS), { mimeType: type, videoBitsPerSecond: BITRATE }), parts = [];
  rec.ondataavailable = e => parts.push(e.data);
  const stopped = new Promise((ok, no) => { rec.onstop = ok; rec.onerror = e => no(e.error || new Error('Recording failed.')); });
  player.draw(0);
  rec.start();
  const t0 = performance.now();
  await new Promise(done => requestAnimationFrame(function tick() {
    const t = (performance.now() - t0) / 1000;
    if (t >= player.duration) return done();
    player.draw(t); onProgress(t / player.duration); requestAnimationFrame(tick);
  }));
  rec.stop();
  await stopped;
  return { blob: new Blob(parts, { type }), ext: type.slice(6) };
}
