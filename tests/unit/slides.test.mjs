// Lecture Video → Slides (src/lib/slides.ts on imgproc.wasm's p_slide_*): the engine's pieces on pictures with known answers, and the
// test lecture videos (tests/fixtures/lecture/, scripts/make-lecture-videos.py) read as the tab reads them — a frame twice a second, 512 px
// wide — against truth.json: each slide found once, where it is shown, its build-up folded, a slide shown again joined, the speaker's
// picture and black bars left out, the camera's stretch said, a talking head refused; and each slide's picture the slide it should be
// (held to the slide as drawn, slides/<id>.png). The frames are decoded by the native FFmpeg (skipped with a note where it is missing).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync, spawnSync } from '../lib/child.mjs';
import { readPng } from '../lib/png.mjs';

export default async (t, { load, wasm, root }) => {
  const { bindImgproc } = await load('/src/wasm/imgproc.ts');
  const S = await load('/src/lib/slides.ts');
  const ip = bindImgproc(await wasm('imgproc'));
  const img = (w, h, f) => { const d = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const [r, g, b] = f(x, y); d.set([r, g, b, 255], (y * w + x) * 4); } return { data: d, width: w, height: h }; };

  // ---------------------------------------------------------------- the engine's pieces
  {
    // a signature: a flat cell (detail 0), columns of 100 / 120 (each step across 20: detail 20), a cell that is half 0 and half 255 down
    const pic = img(24, 8, (x, y) => { const v = x < 8 ? 100 : x < 16 ? (x % 2 ? 120 : 100) : y < 4 ? 0 : 255; return [v, v, v]; });
    const sig = ip.slideSig(pic, 8);
    t.eq([sig.gw, sig.gh], [3, 1], 'signature: 3 × 1 cells of 8 px');
    t.eq(Array.from(sig.luma), [100, 110, 128], 'signature: each cell its mean brightness');
    // detail = the mean step inside the cell ×2: 20 × 56 steps across / (8 × 7) = 20; the third cell's one step of 255 in 8 of its 112 steps → 36.4
    t.eq(Array.from(sig.detail), [0, 20, 36], 'signature: each cell its detail (the steps inside it)');
    // a neighbour changes: this cell's detail does not move (the steps across the cells' edge are no cell's)
    const pic2 = img(24, 8, (x, y) => { const v = x < 8 ? 100 : x < 16 ? (x % 2 ? 120 : 100) : 255; return [v, v, v]; });
    t.eq(ip.slideSig(pic2, 8).detail[1], 20, 'signature: a neighbouring cell changed, this one\'s detail did not');
    const odd = ip.slideSig(img(21, 13, () => [9, 9, 9]), 8);
    t.eq([odd.gw, odd.gh, odd.luma.length], [2, 1, 2], 'signature: a partial last row and column of cells left out');
  }
  {
    const look = (luma, detail) => ({ luma: Uint8Array.from(luma), detail: Uint8Array.from(detail) });
    const a = look([10, 10, 10, 10, 200, 50], [0, 0, 30, 30, 40, 5]);
    const b = look([10, 30, 10, 10, 200, 52], [0, 25, 30, 0, 40, 5]);
    // cell 1: brightness +20 and detail 0 → 25 (gained); cell 3: detail 30 → 0 (lost); cell 5: +2 — noise, not changed
    t.eq(ip.slideCmp(a, b, null, 8, 10), { changed: 2, gained: 1, lost: 1, seen: 6 }, 'compare: changed, gained on a plain ground, lost');
    t.eq(ip.slideCmp(a, b, Uint8Array.from([0, 1, 0, 0, 0, 0]), 8, 10), { changed: 1, gained: 0, lost: 1, seen: 5 }, 'compare: a skipped cell is not compared');
    // three frames running: cell 0 changes twice running (a speaker), cell 1 once (a slide), cell 2 never
    const L = Uint8Array.from([0, 0, 0, 50, 0, 0, 0, 90, 0]), D = new Uint8Array(9);
    L[4] = 0; L[3] = 50; L[6] = 0; // frame 1 cell 0 = 50; frame 2 cell 0 = 0
    L[7] = 90;                     // frame 2 cell 1 = 90
    const pr = ip.slidePairs(L, D, 3, 3, null, 8, 10);
    t.eq([Array.from(pr.out), Array.from(pr.all), Array.from(pr.run)], [[0, 1, 2], [2, 1, 0], [1, 0, 0]], 'pairs: changed per pair; per cell, all and running');
    t.eq(Array.from(ip.slidePairs(L, D, 3, 3, Uint8Array.from([1, 0, 0]), 8, 10).out), [0, 0, 1], 'pairs: a skipped cell not counted in a pair');
    t.eq(Array.from(ip.slideDist(L, D, 3, 3, look([0, 90, 0], [0, 0, 0]), null, 8, 10)), [1, 2, 0], 'distance of each frame to one look');
    const sigs = Uint8Array.from([5, 1, 9, 3, 7, 2, 8, 6, 4, 1, 1, 1, 0, 0, 0]);   // 5 frames of 3 cells
    t.eq(Array.from(ip.slideRank(sigs, 5, 3, 3)), [3, 1, 2], 'rank: the median of each cell');
    t.eq(Array.from(ip.slideRank(sigs, 5, 3, 5)), [8, 7, 9], 'rank: the largest of each cell');
    t.eq(Array.from(ip.slideRank(sigs, 5, 3, 1)), [0, 0, 0], 'rank: the smallest of each cell');
  }
  {
    // the moving cells of a 10 × 6 grid over 40 pairs: a 3 × 2 block changing in 30 of them (a speaker), a cell in its box that never changes
    // (its plain wall), a cell elsewhere changing twice running 5 times (a cell that changes on its own, now and then), a cell changing in
    // 3 pairs (a slide's cell)
    const gw = 10, gh = 6, n = gw * gh, all = new Int32Array(n), run = new Int32Array(n);
    for (const [x, y] of [[6, 1], [7, 1], [8, 1], [6, 2], [8, 2]]) { all[y * gw + x] = 30; run[y * gw + x] = 25; }
    all[1 * gw + 1] = 10; run[1 * gw + 1] = 5;
    all[4 * gw + 2] = 3;
    const mv = ip.slideMoving(all, run, gw, gh, 40);
    const at = (x, y) => mv.mask[y * gw + x];
    t.eq([at(6, 1), at(8, 2), at(7, 2)], [1, 1, 1], 'moving: a speaker\'s cells, and the still one inside their box');
    t.eq([at(5, 1), at(9, 3), at(7, 0)], [2, 2, 2], 'moving: a cell round them marked as its edge');
    t.eq(at(1, 1), 1, 'moving: a cell changing again and again running');
    t.eq([at(2, 4), at(4, 4), at(0, 5)], [0, 0, 0], 'moving: a slide\'s cell (changed now and then) and the rest not');
    // the area: black bars at the top (2 rows) and left (1 column), a moving band at the right (2 columns)
    const maxL = new Uint8Array(n).fill(200), maxD = new Uint8Array(n).fill(30), moving = new Uint8Array(n);
    for (let x = 0; x < gw; x++) for (let y = 0; y < 2; y++) { maxL[y * gw + x] = 16; maxD[y * gw + x] = 0; }
    for (let y = 0; y < gh; y++) { maxL[y * gw] = 12; maxD[y * gw] = 2; }
    for (let y = 2; y < gh; y++) { moving[y * gw + 8] = 1; moving[y * gw + 9] = 1; }
    t.eq(ip.slideArea(maxL, maxD, moving, gw, gh), { x0: 1, y0: 2, x1: 8, y1: 6 }, 'area: the black bars and the speaker\'s band cut off');
    t.eq(ip.slideArea(new Uint8Array(n), new Uint8Array(n), new Uint8Array(n), gw, gh), null, 'area: a frame dark all through has none');
    // black rows and columns inside a rectangle (what is left of bars inside a cell), trimmed at full size — at most `limit` each side
    const barred = img(40, 30, (x, y) => (y < 4 || y >= 27 || x < 3 ? [0, 0, 0] : [200, 210, 220]));
    t.eq(ip.trimDark(barred, 0, 0, 40, 30, 10), { x0: 3, y0: 4, x1: 40, y1: 27 }, 'trim: the dark rows and columns at the edges');
    t.eq(ip.trimDark(barred, 0, 0, 40, 30, 2), { x0: 2, y0: 2, x1: 40, y1: 28 }, 'trim: never further than the limit');
  }
  {
    // a slide, a black screen for 12 s, the same slide: one slide shown twice; the black screen is no slide and no stretch that kept changing
    const gw = 8, gh = 6, n = gw * gh, s = new S.Samples(gw, gh);
    const slide = { luma: Uint8Array.from({ length: n }, (_, c) => (c % 3 ? 230 : 40)), detail: Uint8Array.from({ length: n }, (_, c) => (c % 3 ? 0 : 60)) };
    const black = { luma: new Uint8Array(n).fill(16), detail: new Uint8Array(n) };
    let k = 0;
    for (let i = 0; i < 20; i++) s.add((k++ + 0.5) * 0.5, slide);
    for (let i = 0; i < 24; i++) s.add((k++ + 0.5) * 0.5, black);
    for (let i = 0; i < 20; i++) s.add((k++ + 0.5) * 0.5, slide);
    const r = S.analyse(s, ip, { step: 0.5 });
    t.eq(r.slides.map((x) => x.shown), [[[0, 10], [22, 32]]], 'a black screen between: one slide shown twice');
    t.eq(r.busy, [], 'a black screen is no stretch that kept changing');
    t.eq(S.lookTimes(2.2), [0.25, 0.75, 1.25, 1.75], 'times to look at: the middle of each half second');
    t.eq(S.lookTimes(3601).length, 3601, 'times to look at: once a second beyond an hour');
    t.eq(S.areaPixels({ x0: 8, y0: 4, x1: 64, y1: 36 }, 64, 36, 512, 288, 1280, 720), { x0: 160, y0: 80, x1: 1280, y1: 720 }, 'cells to the frame\'s pixels');
  }

  // ---------------------------------------------------------------- the test videos
  if (spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' }).status !== 0) { t.ok(true, 'NOTE: no native ffmpeg — the test videos not read'); return; }
  const FX = join(root, 'tests/fixtures/lecture');
  const truth = JSON.parse(readFileSync(join(FX, 'truth.json'), 'utf8'));
  const W = 512, H = 288;
  /** the frames shown at `times` (the frame whose time is the last one at or before each), drawn 512 × 288 */
  const framesAt = (file, fps, times, vf = '') => {
    const idx = times.map((x) => Math.floor(x * fps + 1e-6));
    const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', join(FX, file), '-vf', `select='${idx.map((i) => `eq(n,${i})`).join('+')}',${vf}scale=${W}:${H}`, '-fps_mode', 'passthrough', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], { maxBuffer: 1 << 30 });
    const k = raw.length / (W * H * 4), out = [];
    for (let i = 0; i < k; i++) out.push({ data: new Uint8ClampedArray(raw.buffer, raw.byteOffset + i * W * H * 4, W * H * 4), width: W, height: H });
    return out;
  };
  const read = (file, o = {}) => {
    const T = truth[file], dur = T.frames / T.fps, step = o.step ?? 0.5, times = S.lookTimes(dur, step);
    const fr = framesAt(file, T.fps, times);
    let s = null;
    fr.forEach((f, i) => { const sig = ip.slideSig(f, S.CELL); s ??= new S.Samples(sig.gw, sig.gh); s.add(times[i], sig); });
    return { s, r: S.analyse(s, ip, { step, end: dur, builds: o.builds, repeats: o.repeats }), times, T, dur };
  };
  /** which slide a frame shows: the slide drawn (slides/<id>.png, 640 px wide) nearest to the frame's slide area made that size, the
   *  speaker's corner left out; and how near it and the next nearest are (mean difference of 255) */
  const ids = Object.keys(truth.text);
  const pngs = Object.fromEntries(ids.map((id) => [id, readPng(readFileSync(join(FX, 'slides', `${id}.png`)))]));
  const which = (file, at, crop, skip) => {
    const w = 640, h = crop[4];
    const raw = execFileSync('ffmpeg', ['-v', 'error', '-ss', String(at), '-i', join(FX, file), '-frames:v', '1', '-vf', `crop=${crop[2]}:${crop[3]}:${crop[0]}:${crop[1]},scale=${w}:${h}`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1 << 26 });
    const score = (p) => { let d = 0, c = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { if (skip && x >= skip[0] && y >= skip[1] && x < skip[0] + skip[2] && y < skip[1] + skip[3]) continue; const i = (y * w + x), q = p.channels === 3 ? i * 3 : i * 4; for (let ch = 0; ch < 3; ch++) d += Math.abs(raw[i * 3 + ch] - p.data[q + ch]); c += 3; } return d / c; };
    return ids.filter((id) => pngs[id].height === h).map((id) => [id, score(pngs[id])]).sort((a, b) => a[1] - b[1]);
  };
  /** the slides as truth.json shows them, build-ups folded and a slide shown again joined (as the tab finds them with both on) */
  const expected = (T, o = {}) => {
    const out = [];
    for (const [id0, a, b] of T.shown) {
      const id = o.builds === false ? id0 : (T.builds?.[id0] ?? id0);
      const same = o.repeats === false ? out[out.length - 1]?.id === id && out[out.length - 1] : out.find((x) => x.id === id);
      if (same) { const last = same.shown[same.shown.length - 1]; if (Math.abs(last[1] - a) < 1e-9) last[1] = b; else same.shown.push([a, b]); }
      else out.push({ id, shown: [[a, b]] });
    }
    return out;
  };
  const near = (got, want, eps) => got.length === want.length && got.every(([a, b], i) => Math.abs(a - want[i][0]) <= eps && Math.abs(b - want[i][1]) <= eps);
  const check = (file, got, want, crop, skip, what, step = 0.5) => {
    t.eq(got.r.slides.length, want.length, `${what}: ${want.length} slides found (${got.r.slides.map((x) => x.shown.map(([a, b]) => `${a}–${b}`).join(' & ')).join(', ')})`);
    want.forEach((w, i) => {
      const sl = got.r.slides[i];
      if (!sl) return;
      // a frame looked at stands for a step; one may be lost to a fade at a slide's start
      t.ok(near(sl.shown, w.shown, 1.5 * step), `${what}: slide ${i + 1} (${w.id}) shown ${JSON.stringify(sl.shown)} as ${JSON.stringify(w.shown)}`);
      const [[best, d], [next, d2]] = which(file, got.s.t[sl.best], crop, skip);
      t.ok(best === w.id && d < 8, `${what}: slide ${i + 1}'s picture is ${w.id} (nearest ${best} at ${d.toFixed(2)}, next ${next} at ${d2.toFixed(2)})`);
    });
  };

  {
    // the lecture: a title, a slide built up in three steps, a diagram reached by a fade, a pointer moving over a slide, a summary, the
    // diagram shown again, questions — the speaker in a corner all through
    const got = read('lecture.mp4'), T = got.T;
    const want = expected(T);
    const pip = [T.speaker[0] / 2, T.speaker[1] / 2, T.speaker[2] / 2, T.speaker[3] / 2];   // at 640 × 360
    check('lecture.mp4', got, want, [0, 0, 1280, 720, 360], pip, 'lecture');
    t.eq(got.r.area, { x0: 0, y0: 0, x1: 64, y1: 36 }, 'lecture: the slides fill the frame');
    // the speaker's corner is moving and nothing else: its cells (at 512 × 288: 400 – 502 across, 220 – 278 down) all, the slide's none
    let inPip = 0, pipCells = 0, outside = 0;
    for (let y = 0; y < 36; y++) for (let x = 0; x < 64; x++) {
      const m = got.r.moving[y * 64 + x], X0 = x * 8, Y0 = y * 8, inside = X0 + 8 > 400 && X0 < 502 && Y0 + 8 > 220 && Y0 < 278;
      if (inside) { pipCells++; if (m) inPip++; } else if (m && !(X0 + 16 > 400 && Y0 + 16 > 220)) outside++;
    }
    t.ok(inPip === pipCells && outside === 0, `lecture: the speaker's corner left out (${inPip} of ${pipCells} cells), nothing of the slides (${outside})`);
    const s4 = got.r.slides[3];
    t.ok(s4 && (got.s.t[s4.best] < T.pointer[0] || got.s.t[s4.best] > T.pointer[1]), `lecture: the slide with the pointer pictured without it (at ${s4 && got.s.t[s4.best]} s)`);
    t.eq(got.r.slides[1]?.steps, 2, 'lecture: the slide built up in three steps is one slide of its last step');
    t.eq(got.r.busy, [], 'lecture: no stretch that kept changing');
    // without folding the build-ups: each step a slide; without joining a slide shown again: the diagram twice
    const nb = read('lecture.mp4', { builds: false });
    check('lecture.mp4', nb, expected(T, { builds: false }), [0, 0, 1280, 720, 360], pip, 'lecture, build-ups kept');
    const nr = read('lecture.mp4', { repeats: false });
    t.eq(nr.r.slides.map((x) => x.shown.length), [1, 1, 1, 1, 1, 1, 1], 'lecture, a slide shown again kept: 7 slides, each shown once');
    // looked at once a second: the same slides
    const slow = read('lecture.mp4', { step: 1 });
    check('lecture.mp4', slow, want, [0, 0, 1280, 720, 360], pip, 'lecture once a second', 1);
  }
  {
    // a meeting's layout: the slides on the left, the speaker in a band on the right (moving now and then), black bars above and below
    const got = read('sidecam.mp4'), T = got.T;
    check('sidecam.mp4', got, expected(T), [0, 90, 960, 540, 360], null, 'side camera');
    const px = S.areaPixels(got.r.area, got.s.gw, got.s.gh, W, H, 1280, 720);
    // the frame at full size: what is left of the bars inside a cell trimmed
    const raw = execFileSync('ffmpeg', ['-v', 'error', '-ss', '3', '-i', join(FX, 'sidecam.mp4'), '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], { maxBuffer: 1 << 26 });
    const full = { data: new Uint8ClampedArray(raw.buffer, raw.byteOffset, raw.length), width: 1280, height: 720 };
    const trim = ip.trimDark(full, px.x0, px.y0, px.x1, px.y1, Math.ceil((S.CELL * 1280) / W) + 2);
    const [x, y, w, h] = T.slides;
    t.ok(Math.abs(trim.x0 - x) <= 1 && Math.abs(trim.y0 - y) <= 1 && Math.abs(trim.x1 - (x + w)) <= 1 && Math.abs(trim.y1 - (y + h)) <= 1, `side camera: the slides' area ${JSON.stringify(trim)} is the slides' (${T.slides})`);
    let band = 0, bandCells = 0;
    for (let cy = 5; cy < 31; cy++) for (let cx = 49; cx < 64; cx++) { bandCells++; if (got.r.moving[cy * 64 + cx]) band++; }
    // (its plain corners do not change: not moving, and left out with the band all the same)
    t.ok(band >= 0.85 * bandCells, `side camera: the speaker's band is moving (${band} of ${bandCells} cells), though they move only now and then`);
  }
  {
    // 4 : 3 slides in a dark theme between black bars, the camera cutting away to the speaker for 10 s
    const got = read('cutaway.mp4'), T = got.T;
    check('cutaway.mp4', got, expected(T), [160, 0, 960, 720, 480], null, 'cutaway');
    t.eq(S.areaPixels(got.r.area, got.s.gw, got.s.gh, W, H, 1280, 720), { x0: 160, y0: 0, x1: 1120, y1: 720 }, 'cutaway: the bars at the sides left out');
    t.ok(got.r.busy.length === 1 && near(got.r.busy, T.camera, 0.75), `cutaway: the camera's stretch said (${JSON.stringify(got.r.busy)})`);
  }
  {
    const got = read('talking.mp4');
    t.ok(!got.r.slides.length && /camera or a film/.test(got.r.none || ''), `a talking head: no slides — "${got.r.none}"`);
  }
};
