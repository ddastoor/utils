// GIF Maker's plan (src/lib/gifplan.ts) and gifski-wasm 2.2.0 as the tab's worker calls it: the durations keep time to the centisecond, a
// video's moments and their order (forward, backward, boomerang), repeated frames merged, a slideshow's fades, sizes, the memory cap; and
// the GIF gifski makes read back by the native FFmpeg (ffprobe: frames, delays; the loop block; the pixels of frames of known colours).
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from '../lib/child.mjs';

const have = (c, a = ['-version']) => { try { execFileSync(c, a, { stdio: 'ignore' }); return true; } catch { return false; } };

export default async (t, { load }) => {
  const P = await load('/src/lib/gifplan.ts');

  // ------------------------------------------------------------------ durations in centiseconds, keeping time
  t.eq(P.centis(30, 9), [3, 4, 3, 3, 4, 3, 3, 4, 3], '30 fps: 3, 4, 3 … centiseconds (a GIF counts in hundredths)');
  let bad = [];
  for (const fps of P.FPS) for (const secs of [1, 3, 7, 13]) {
    const c = P.centis(fps, fps * secs), sum = c.reduce((a, b) => a + b, 0);
    if (sum !== secs * 100 || c.some((x) => x < 2)) bad.push(`${fps} fps × ${secs} s: ${sum} cs, smallest ${Math.min(...c)}`);
  }
  t.ok(!bad.length, `every frame rate keeps time to the centisecond over 1 – 13 s, no delay under 2 cs (a browser shows those as 10) ${bad.join('; ')}`);

  // ------------------------------------------------------------------ a video's moments
  let v = P.videoPlan({ start: 1, end: 3, fps: 10, speed: 1, play: 'forward' });
  t.ok(v.times.length === 20 && Math.abs(v.times[1] - 1.1 - P.NUDGE) < 1e-12 && Math.abs(v.times[19] - 2.9 - P.NUDGE) < 1e-12 && v.order.join() === [...Array(20).keys()].join() && v.cs.every((c) => c === 10), '2 s at 10 fps: 20 moments 0.1 s apart from the start (each read a tenth of a millisecond after it), shown 10 cs each');
  v = P.videoPlan({ start: 1, end: 3, fps: 10, speed: 2, play: 'forward' });
  t.ok(v.times.length === 10 && Math.abs(v.times[1] - 1.2 - P.NUDGE) < 1e-12, 'twice as fast: half the frames, 0.2 s of the video apart');
  v = P.videoPlan({ start: 0, end: 1, fps: 10, speed: 0.5, play: 'forward' });
  t.ok(v.times.length === 20 && Math.abs(v.times[1] - 0.05 - P.NUDGE) < 1e-12, 'half as fast: twice the frames, 0.05 s of the video apart');
  v = P.videoPlan({ start: 0, end: 1, fps: 5, speed: 1, play: 'backward' });
  t.eq(v.order, [4, 3, 2, 1, 0], 'backward: the frames from the last');
  v = P.videoPlan({ start: 0, end: 1, fps: 5, speed: 1, play: 'boomerang' });
  t.eq(v.order, [0, 1, 2, 3, 4, 3, 2, 1], 'boomerang: forward, then back without showing the ends twice (it loops)');
  t.ok(v.cs.length === 8 && v.cs.reduce((a, b) => a + b, 0) === 160, 'its time: 8 frames of 20 cs');
  t.ok(P.videoPlan({ start: 5, end: 5.01, fps: 10, speed: 1, play: 'forward' }).times.length === 2, 'a span shorter than a frame still gives the two frames a GIF needs');

  // ------------------------------------------------------------------ repeated frames merged
  t.eq(P.mergeRepeats([5, 5, 7, 7, 7, 9], [3, 4, 3, 3, 4, 3]), [{ id: 5, cs: 7 }, { id: 7, cs: 10 }, { id: 9, cs: 3 }], 'a picture repeated: once, for all its time');
  t.eq(P.mergeRepeats([1, 2, 1], [3, 3, 3]), [{ id: 1, cs: 3 }, { id: 2, cs: 3 }, { id: 1, cs: 3 }], 'only neighbours are merged (a boomerang shows a frame again later)');

  // ------------------------------------------------------------------ a slideshow
  let ph = P.photoPlan(3, 1, 0, 15, true);
  t.eq(ph, [{ a: 0, b: 0, mix: 0, cs: 100 }, { a: 1, b: 1, mix: 0, cs: 100 }, { a: 2, b: 2, mix: 0, cs: 100 }], 'three photos a second each');
  ph = P.photoPlan(3, 1, 0.4, 15, true);
  const sumOf = (a, i) => a.filter((f) => f.a === i).reduce((s, f) => s + f.cs, 0);
  t.ok(ph.length === 3 + 3 * 6 && [0, 1, 2].every((i) => sumOf(ph, i) === 100) && ph.filter((f) => f.a === 2 && f.mix).every((f) => f.b === 0), 'with a 0.4-s fade at 15 fps: 6 frames of fade after each photo, each photo still a second, the last fading into the first (it loops)');
  t.eq(ph.slice(1, 7).map((f) => +f.mix.toFixed(4)), [1, 2, 3, 4, 5, 6].map((k) => +(k / 7).toFixed(4)), 'the fade: 1/7 … 6/7 of the next photo');
  ph = P.photoPlan(3, 1, 0.4, 15, false);
  t.ok(ph.length === 3 + 2 * 6 && sumOf(ph, 2) === 100 && ph[ph.length - 1].mix === 0, 'played once: no fade after the last photo');
  ph = P.photoPlan(1, 2, 0.5, 15, true);
  t.ok(ph.length === 2 && ph[0].cs + ph[1].cs === 200, 'one photo: two frames (gifski needs two) for its two seconds');

  // ------------------------------------------------------------------ sizes and the memory cap
  t.eq([P.outSize(1920, 1080, 'as-is', 480), P.outSize(1920, 1080, '1:1', 480), P.outSize(1920, 1080, '9:16', 480), P.outSize(1080, 1920, '16:9', 640), P.outSize(320, 240, 'as-is', 480), P.outSize(1279, 721, 'as-is', 1080)],
    [{ w: 480, h: 270 }, { w: 480, h: 480 }, { w: 480, h: 854 }, { w: 640, h: 360 }, { w: 320, h: 240 }, { w: 1080, h: 608 }], 'sizes: the shape from the middle, the width asked for, never wider than the picture, even sides');
  const b1 = P.budget(150, 480, 270, false), b2 = P.budget(150, 480, 270, true);
  t.ok(b1.ok && !b2.ok && /150 frames of 480 × 270 — 78 MB of pictures, more than this phone can turn into a GIF \(64 MB\)/.test(b2.words), `150 frames of 480 × 270: a PC's, not a phone's ("${b2.words}")`);

  // ------------------------------------------------------------------ gifski-wasm as the worker calls it, the GIF read back by FFmpeg
  if (!have('ffprobe')) { t.ok(true, 'ffprobe not installed — the GIFs were not read back (apt install ffmpeg)'); return; }
  const glue = await import(new URL('../../node_modules/gifski-wasm/pkg/gifski_wasm.js', import.meta.url).href);
  glue.initSync(readFileSync(new URL('../../node_modules/gifski-wasm/pkg/gifski_wasm_bg.wasm', import.meta.url)));
  const dir = mkdtempSync(join(tmpdir(), 'gif-'));
  try {
    const W = 96, H = 64;
    const COLORS = [[255, 0, 0], [0, 160, 0], [0, 0, 255], [255, 255, 0], [0, 0, 0], [255, 255, 255]];
    const pic = (c) => { const p = new Uint8Array(W * H * 4); for (let i = 0; i < W * H; i++) p.set([...c, 255], i * 4); return p; };
    const make = (frames, cs, repeat) => {
      const all = new Uint8Array(frames.length * W * H * 4); frames.forEach((f, k) => all.set(f, k * W * H * 4));
      return glue.encode(all, frames.length, W, H, undefined, new Uint32Array(cs.map((c) => c * 10)), 90, repeat, undefined, undefined);
    };
    const read = (gif, name) => {
      const p = join(dir, name); writeFileSync(p, gif);
      const pk = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'packet=duration', '-of', 'csv=p=0', p]).toString().trim().split('\n').map(Number);
      const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', p, '-vsync', '0', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-']);
      return { delays: pk, frames: raw.length / (W * H * 3), raw, loop: (() => { const s = Buffer.from(gif).indexOf('NETSCAPE2.0'); return s < 0 ? null : gif[s + 14] | (gif[s + 15] << 8); })() };
    };
    // the plan's durations kept, every frame its colour
    const cs = P.centis(30, 6);
    const g = read(make(COLORS.map(pic), cs, undefined), 'six.gif');
    const px = (k) => [...g.raw.subarray(k * W * H * 3 + (H / 2 * W + W / 2) * 3, k * W * H * 3 + (H / 2 * W + W / 2) * 3 + 3)];
    t.ok(g.frames === 6 && g.delays.join() === cs.join() && g.loop === 0, `six frames at 30 fps read back: delays ${g.delays.join(', ')} cs as planned, loop count 0 (forever)`);
    t.ok(COLORS.every((c, k) => px(k).every((v, i) => Math.abs(v - c[i]) <= 2)), `each frame its colour (${COLORS.map((_, k) => px(k).join('/')).join(' · ')})`);
    t.ok(read(make(COLORS.map(pic), cs, 0), 'once.gif').loop === null, 'repeat 0: no loop block — played once');
    // a boomerang of three pictures with a repeat merged: what the tab hands gifski
    const ids = [0, 0, 1, 2, 1], merged = P.mergeRepeats(ids, P.centis(10, ids.length));
    const bm = read(make(merged.map((m) => pic(COLORS[m.id])), merged.map((m) => m.cs), undefined), 'merged.gif');
    t.ok(bm.frames === 4 && bm.delays.join() === '20,10,10,10', `a repeated frame shown once for its time: 4 frames, delays ${bm.delays.join(', ')} cs`);
  } finally { rmSync(dir, { recursive: true, force: true }); }
};
