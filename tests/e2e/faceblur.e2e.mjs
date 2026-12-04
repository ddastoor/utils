// Video Face Blur (#/faceblur, PC + phones; potentials #17) end to end, on scripts/make-faceblur-videos.py's videos (tests/fixtures/faceblur:
// copies of the astronaut's portrait moving through a still scene — one walking across, one going out at the side, a small one coming in at
// the top; a phone's video stored across and shown upright; one without a face; truth.json gives every frame's face boxes, and every frame's
// number is drawn at its bottom right): nothing of the engines before a video; the faces found — the three people, each one track, the
// "maybe" ones (a dark visor, a printed patch) left as they are; the video made, read back frame by frame by the native FFmpeg — every frame
// there and in order, every face's oval covered in every frame (its fine detail gone), nothing else changed beyond what H.264 changes, the
// sound copied as it was (AAC) or made AAC (Opus); a face switched off kept sharp while the others stay covered; pixelated and black; a tap
// on a face in the picture; the phone's video upright; no face — said; Stop; a newer video wins; not a video; leaving the tab; WCAG 2.2 A /
// AA in both themes; the phone (one column, 44-px controls, Save to the share sheet).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { spawn, LIMIT } from '../lib/child.mjs';
import { haveNative, info, md5, pcm, goertzel } from '../lib/ffread.mjs';
const AXE = readFileSync(new URL('../../node_modules/axe-core/axe.min.js', import.meta.url), 'utf8');
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa'];
const FX = (n) => fileURLToPath(new URL(`../fixtures/faceblur/${n}`, import.meta.url));

/** every frame of a video as RGB at its display size (the native ffmpeg turns a phone's video upright), one at a time */
async function* framesOf(p, w, h) {
  const ff = spawn('ffmpeg', ['-v', 'error', '-i', p, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { timeout: LIMIT, stdio: ['ignore', 'pipe', 'ignore'] });
  const size = w * h * 3;
  let frame = Buffer.allocUnsafe(size), fill = 0;
  for await (const c of ff.stdout) {
    let o = 0;
    while (o < c.length) {
      const n = Math.min(size - fill, c.length - o);
      c.copy(frame, fill, o, o + n); fill += n; o += n;
      if (fill === size) { yield { w, h, d: frame }; frame = Buffer.allocUnsafe(size); fill = 0; }
    }
  }
}
const luma = (d, i) => 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
/** the frame's number drawn at its bottom right (eight blocks of 16 px, bit 0 first, white 1) */
const counterOf = (f, c) => {
  let n = 0;
  for (let k = 0; k < c.bits; k++) {
    let s = 0;
    for (let dy = 5; dy < 11; dy++) for (let dx = 5; dx < 11; dx++) s += luma(f.d, ((c.y + dy) * f.w + c.x + k * c.block + dx) * 3);
    if (s / 36 > 128) n |= 1 << k;
  }
  return n;
};
/** the oval inscribed in a face's box [x, y, w, h], as far as it is in the frame: each pixel's luma and its fine detail (the luma less the
 *  mean of its 5 × 5 neighbourhood) */
const ovalOf = (f, [x, y, w, h]) => {
  const cx = x + w / 2, cy = y + h / 2, rx = w / 2, ry = h / 2, L = [], hp = [];
  for (let py = Math.max(2, Math.floor(y)); py < Math.min(f.h - 2, Math.ceil(y + h)); py++) {
    for (let px = Math.max(2, Math.floor(x)); px < Math.min(f.w - 2, Math.ceil(x + w)); px++) {
      if (((px + 0.5 - cx) / rx) ** 2 + ((py + 0.5 - cy) / ry) ** 2 > 1) continue;
      let s = 0;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) s += luma(f.d, ((py + dy) * f.w + px + dx) * 3);
      const v = luma(f.d, (py * f.w + px) * 3);
      L.push(v); hp.push(v - s / 25);
    }
  }
  return { L, hp };
};
/** how much of the original's fine detail is in the made frame: the correlation of the two (1: all of it, 0: none) */
const kept = (a, b) => {
  const n = a.length; let sa = 0, sb = 0, saa = 0, sbb = 0, sab = 0;
  for (let i = 0; i < n; i++) { sa += a[i]; sb += b[i]; saa += a[i] * a[i]; sbb += b[i] * b[i]; sab += a[i] * b[i]; }
  const va = saa - sa * sa / n, vb = sbb - sb * sb / n;
  return va > 0 && vb > 0 ? (sab - sa * sb / n) / Math.sqrt(va * vb) : 0;
};

/** a frame's fine detail: each pixel's luma less the mean of its 5 × 5 neighbourhood (0 at the frame's edge) */
const detailOf = (f) => {
  const W = f.w, H = f.h, L = new Float64Array(W * H), I = new Float64Array((W + 1) * (H + 1)), hp = new Float64Array(W * H);
  for (let p = 0; p < W * H; p++) L[p] = luma(f.d, p * 3);
  for (let y = 0; y < H; y++) { let r = 0; for (let x = 0; x < W; x++) { r += L[y * W + x]; I[(y + 1) * (W + 1) + x + 1] = I[y * (W + 1) + x + 1] + r; } }
  for (let y = 2; y < H - 2; y++) {
    for (let x = 2; x < W - 2; x++) {
      const s = I[(y + 3) * (W + 1) + x + 3] - I[(y - 2) * (W + 1) + x + 3] - I[(y + 3) * (W + 1) + x - 2] + I[(y - 2) * (W + 1) + x - 2];
      hp[y * W + x] = L[y * W + x] - s / 25;
    }
  }
  return hp;
};

/** a made video against its original, frame by frame: for each face, how much of its detail is left in each frame (`kept`) and its mean
 *  luma; the frame numbers read; and the still scene — 16 × 16 blocks away from every person (within 0.8 s): how far their mean colours
 *  moved (the mean over a frame, the largest, the mean shift of each colour) and how much of their detail is left (the least, of blocks
 *  with any) */
async function compare(orig, made, T) {
  const A = framesOf(orig, T.width, T.height), B = framesOf(made, T.width, T.height);
  const faces = {}, counters = [], still = [];
  const busy = (i) => {
    const bs = [];
    for (let j = Math.max(0, i - 20); j < Math.min(T.frames, i + 21); j++) for (const [x, y, w, h] of Object.values(T.people?.[j] || {})) bs.push([x - 8, y - 8, x + w + 8, y + h + 8]);
    return bs;
  };
  for (let i = 0; ; i++) {
    const [a, b] = await Promise.all([A.next(), B.next()]);
    if (a.done || b.done) return { faces, counters, still, frames: i, origDone: a.done, madeDone: b.done };
    const fa = a.value, fb = b.value, W = T.width;
    counters.push(counterOf(fb, T.counter));
    for (const [who, box] of Object.entries(T.boxes?.[i] || {})) {
      const oa = ovalOf(fa, box), ob = ovalOf(fb, box);
      if (oa.L.length < 60) continue;
      (faces[who] ||= []).push({ i, kept: kept(oa.hp, ob.hp), luma: ob.L.reduce((s, v) => s + v, 0) / ob.L.length, dark: ob.L.filter((v) => v > 60).length / ob.L.length });
    }
    const bs = busy(i), ha = detailOf(fa), hb = detailOf(fb);
    let s = 0, n = 0, worst = 0, least = 1;
    const shift = [0, 0, 0];
    for (let by = 16; by + 16 <= T.height - 16; by += 16) {
      for (let bx = 16; bx + 16 <= W - 16; bx += 16) {
        if (bs.some(([x0, y0, x1, y1]) => bx + 16 > x0 && bx < x1 && by + 16 > y0 && by < y1)) continue;
        if (by + 16 > T.counter.y - 6 && bx + 16 > T.counter.x - 6) continue;   // the frame's number changes every frame
        let d = 0;
        for (let c = 0; c < 3; c++) {
          let ma = 0, mb = 0;
          for (let y = by; y < by + 16; y++) for (let x = bx; x < bx + 16; x++) { const k = (y * W + x) * 3 + c; ma += fa.d[k]; mb += fb.d[k]; }
          d += Math.abs(ma - mb) / 256; shift[c] += (mb - ma) / 256;
        }
        s += d / 3; n++; worst = Math.max(worst, d / 3);
        let sa = 0, sb = 0, saa = 0, sbb = 0, sab = 0;
        for (let y = by; y < by + 16; y++) for (let x = bx; x < bx + 16; x++) { const u = ha[y * W + x], v = hb[y * W + x]; sa += u; sb += v; saa += u * u; sbb += v * v; sab += u * v; }
        const va = saa - sa * sa / 256, vb = sbb - sb * sb / 256;
        if (va / 256 >= 4) least = Math.min(least, vb > 0 ? (sab - sa * sb / 256) / Math.sqrt(va * vb) : 0);
      }
    }
    still.push({ mean: s / Math.max(1, n), worst, least, shift: shift.map((v) => v / Math.max(1, n)), blocks: n });
  }
}
/** the still scene, over a whole video: its worst frame's mean change, its worst block, the least detail left, the colours' shift */
const stillOf = (r) => ({
  mean: Math.max(...r.still.map((o) => o.mean)), worst: Math.max(...r.still.map((o) => o.worst)), least: Math.min(...r.still.map((o) => o.least)),
  shift: [0, 1, 2].map((c) => r.still.reduce((s, o) => s + o.shift[c], 0) / r.still.length), blocks: Math.min(...r.still.map((o) => o.blocks)),
});

const shareStub = () => {
  window.__shared = [];
  navigator.canShare = () => true;
  navigator.share = async (d) => { window.__shared.push(d.files.map((f) => `${f.name}:${f.type}:${f.size}`)); };
};

export default async ({ base, page: newPage, ok, download, released, devices, info: say }) => {
  const truth = JSON.parse(readFileSync(FX('truth.json'), 'utf8'));
  const native = haveNative();
  if (!native) say?.('the native ffmpeg is not installed: the made videos are checked by what the tab says, not frame by frame');
  const page = await newPage({ viewport: { width: 1366, height: 900 } });
  const asked = [];
  page.on('request', (r) => asked.push(r.url().replace(/^.*\//, '')));
  await page.goto(`${base}#/faceblur`);
  await page.waitForSelector('input[type=file]', { state: 'attached' });
  await page.waitForTimeout(500);
  const engines = asked.filter((u) => /imgproc[^/]*\.wasm|vision_wasm|blaze_face|aac-encoder/i.test(u));
  ok(!engines.length, `nothing of the engines (imgproc, MediaPipe, BlazeFace) is fetched before a video (${engines.join(', ')})`);
  const scripts = (pg) => pg.evaluate(() => performance.getEntriesByType('resource').map((e) => e.name).filter((u) => /\.js(\?|$)/.test(u)));
  const holdsMediabunny = (pg, urls) => pg.evaluate(async (us) => { for (const u of us) if ((await (await fetch(u)).text()).includes('ALL_TRACK_TYPES')) return u; return ''; }, urls);
  ok(!(await holdsMediabunny(page, await scripts(page))), 'mediabunny (the video reader) is not fetched before a video');

  // ---------------------------------------------------------------- helpers
  const data = (pg) => pg.evaluate(() => ({ ...document.querySelector('.fb-ready')?.dataset }));
  const ready = async (pg) => +((await data(pg)).ready || 0);
  const status = (pg) => pg.locator('.fb-status').innerText();
  /** a video chosen; resolves once its faces were found */
  const open = async (pg, f) => {
    const before = await ready(pg);
    await pg.locator('input[type=file]').first().setInputFiles(typeof f === 'string' ? FX(f) : f);
    await pg.waitForFunction((b) => +(document.querySelector('.fb-ready')?.dataset.ready || 0) > b, before, { timeout: 240000 })
      .catch(async (e) => { throw new Error(`${typeof f === 'string' ? f : f.name}: the faces were not found in 240 s — the tab says "${await pg.locator('.fb-work').innerText().catch(() => '?')}" at ${pg.url()} (${e.message.split('\n')[0]})`); });
    await pg.waitForTimeout(200);
    return data(pg);
  };
  /** the faces as the tab found them: id, found surely, covered, sightings [t, x, y, w, h, score] */
  const facesOf = (pg) => pg.evaluate(() => document.querySelector('.fb-ready').__faces.map((f) => ({ id: f.id, sure: f.sure, on: f.on, label: f.label, keys: f.keys.map((k) => [k.t, k.box.x, k.box.y, k.box.w, k.box.h, k.score]) })));
  /** the video made with what is chosen; its file */
  const make = async (pg) => {
    const made = +((await data(pg)).made || 0);
    await pg.getByRole('button', { name: /Cover the faces and make the video|Make the video again/ }).click();
    await pg.waitForFunction((m) => +(document.querySelector('.fb-ready')?.dataset.made || 0) > m || /could not|Stopped/.test(document.querySelector('.fb-status')?.textContent || ''), made, { timeout: 300000 });
    return download(pg, () => pg.getByRole('button', { name: 'Download' }).click());
  };
  const mode = (pg, name) => pg.locator('.fb-mode').getByRole('radio', { name, exact: true }).click();
  const iou = (a, b) => {
    const x0 = Math.max(a[0], b[0]), y0 = Math.max(a[1], b[1]), x1 = Math.min(a[0] + a[2], b[0] + b[2]), y1 = Math.min(a[1] + a[3], b[1] + b[3]);
    const i = Math.max(0, x1 - x0) * Math.max(0, y1 - y0), u = a[2] * a[3] + b[2] * b[3] - i;
    return u > 0 ? i / u : 0;
  };
  /** which person of the truth each face found is (most of its sightings over that person's face) */
  const whoIs = (faces, T) => {
    const m = {};
    for (const f of faces) {
      const votes = {};
      for (const [t, x, y, w, h] of f.keys) {
        const i = Math.min(T.frames - 1, Math.round(t * T.fps)), d = [x * T.width, y * T.height, w * T.width, h * T.height];
        for (const [who, b] of Object.entries(T.boxes[i])) if (iou(d, b) > 0.2) votes[who] = (votes[who] || 0) + 1;
      }
      const best = Object.entries(votes).sort((a, b) => b[1] - a[1])[0];
      m[f.id] = best && best[1] >= f.keys.length / 2 ? best[0] : null;
    }
    return m;
  };
  const sumUp = (r, who) => {
    const v = r.faces[who] || [];
    return { n: v.length, max: Math.max(...v.map((x) => x.kept)), min: Math.min(...v.map((x) => x.kept)), mid: v.map((x) => x.kept).sort((a, b) => a - b)[v.length >> 1] ?? 0, darkest: Math.max(...v.map((x) => x.luma)), lit: Math.max(...v.map((x) => x.dark)) };
  };

  // ---------------------------------------------------------------- the walk: three people
  const T = truth['walk.mp4'];
  const d = await open(page, 'walk.mp4');
  const faces = await facesOf(page), sure = faces.filter((f) => f.sure), who = whoIs(faces, T);
  ok(sure.length === 3 && ['A', 'B', 'C'].every((p) => sure.filter((f) => who[f.id] === p).length === 1),
    `walk.mp4: the three people found, each once (${sure.map((f) => `${f.label}=${who[f.id]}`).join(', ')})`);
  ok(faces.filter((f) => !f.sure).every((f) => !f.on) && sure.every((f) => f.on) && d.on === sure.map((f) => f.id).join(','),
    `the faces found surely covered, the "maybe" ones (${faces.length - sure.length}) left as they are`);
  ok(faces.filter((f) => !f.sure).every((f) => !['A', 'B', 'C'].includes(who[f.id]) || f.keys.length <= 3), 'no person\'s face is among the "maybe" ones');
  const byWho = Object.fromEntries(sure.map((f) => [who[f.id], f]));
  ok(byWho.C && byWho.C.keys[0][0] >= 1.9 && byWho.C.keys[0][0] <= 2.3, `C is found as it comes in at 2 s (${byWho.C?.keys[0][0].toFixed(2)} s)`);
  ok(byWho.B && byWho.B.keys.at(-1)[0] >= 3.8, `B is followed until it is going out of the frame (last seen ${byWho.B?.keys.at(-1)[0].toFixed(2)} s; gone at 4.1 s)`);
  ok(byWho.A && byWho.A.keys.length >= 80, `A is seen all through the video (${byWho.A?.keys.length} sightings in 6 s)`);
  ok((await page.locator('.fb-faces').first().locator('.fb-face').count()) === 3 && /^3 faces found · all covered$/.test(await page.locator('.fb-count').innerText()),
    `the list: three faces, all covered ("${await page.locator('.fb-count').innerText()}")`);
  ok(!(await page.locator('.fb-maybe').evaluate((e) => e.open)), 'the "maybe" faces folded away');
  const cardTimes = await page.locator('.fb-faces').first().locator('.fb-face .muted').allInnerTexts();
  ok(cardTimes.includes('0:02 – 0:06') && cardTimes.includes('0:00 – 0:06') && cardTimes.includes('0:00 – 0:04'), `each face with the seconds it is seen (${cardTimes.join(', ')})`);
  ok(!page.errors.length, `no page errors (${page.errors.join(' | ')})`);

  // the video made: blurred
  const blurred = await make(page);
  ok(/all 3 faces blurred/.test(await page.locator('.fb-out-info').innerText()), `made: "${await page.locator('.fb-out-info').innerText()}"`);
  if (native) {
    const a = info(FX('walk.mp4')), b = info(blurred);
    ok(b.v.codec_name === 'h264' && b.v.width === 960 && b.v.height === 540 && Math.abs(b.dur - a.dur) < 0.1, `an H.264 MP4 of the video's size and length (${b.v.codec_name} ${b.v.width}×${b.v.height}, ${b.dur} s)`);
    ok(b.a.length === 1 && b.a[0].codec_name === 'aac' && md5(blurred, '0:a:0') === md5(FX('walk.mp4'), '0:a:0'), 'its sound (AAC) copied as it was, packet for packet');
    const r = await compare(FX('walk.mp4'), blurred, T);
    ok(r.frames === T.frames && r.origDone && r.madeDone, `every frame there (${r.frames} of ${T.frames})`);
    ok(r.counters.every((n, i) => n === i), `and in order — each frame's number read back (${r.counters.map((n, i) => (n === i ? '' : `${i}:${n}`)).filter(Boolean).slice(0, 6).join(' ')})`);
    for (const p of ['A', 'B', 'C']) {
      const s = sumUp(r, p);
      ok(s.n > 0 && s.max < 0.2, `${p}'s face covered in every frame it is in (${s.n} frames; at most ${(s.max * 100).toFixed(1)} % of its fine detail left)`);
    }
    const st = stillOf(r);
    ok(st.least > 0.7, `the still scene round the people keeps its detail in every frame (every block of 16 px keeps ${(st.least * 100).toFixed(0)} % of it and more; ${st.blocks} blocks a frame at least)`);
    ok(st.mean < 2 && st.worst < 6 && st.shift.every((v) => Math.abs(v) < 1.5), `and its colours, but for H.264's own changes (the blocks' means ${st.mean.toFixed(2)} apart on average at most, ${st.worst.toFixed(1)} the most; the colours shifted ${st.shift.map((v) => v.toFixed(2)).join(', ')})`);
  }

  // ---------------------------------------------------------------- one face kept: B switched off
  {
    const bCard = page.locator(`.fb-face[data-face="${byWho.B.id}"]`);
    await bCard.locator('label.switch').click();
    ok((await data(page)).on.split(',').length === 2 && /2 covered/.test(await page.locator('.fb-count').innerText()), `B switched off: "${await page.locator('.fb-count').innerText()}"`);
    ok(/make the video again/i.test(await page.locator('.fb-out-info').innerText()), 'the video made says it no longer is what is chosen');
    const one = await make(page);
    ok(/2 of 3 faces blurred/.test(await page.locator('.fb-out-info').innerText()), `made: "${await page.locator('.fb-out-info').innerText()}"`);
    if (native) {
      const r = await compare(FX('walk.mp4'), one, T);
      const b = sumUp(r, 'B'), a = sumUp(r, 'A'), c = sumUp(r, 'C');
      ok(b.mid > 0.6, `B's face kept in the video (half its frames keep ${(b.mid * 100).toFixed(0)} % of its fine detail and more)`);
      ok(a.max < 0.2 && c.max < 0.2, `A and C still covered (${(a.max * 100).toFixed(1)} %, ${(c.max * 100).toFixed(1)} %)`);
    }
    await bCard.locator('label.switch').click();
  }

  // ---------------------------------------------------------------- pixelated and black
  {
    await mode(page, 'Pixelate');
    const pix = await make(page);
    ok(/all 3 faces pixelated/.test(await page.locator('.fb-out-info').innerText()), `made: "${await page.locator('.fb-out-info').innerText()}"`);
    if (native) {
      const r = await compare(FX('walk.mp4'), pix, T);
      const s = ['A', 'B', 'C'].map((p) => sumUp(r, p));
      ok(s.every((x) => x.max < 0.25), `pixelated: every face's fine detail gone in every frame (at most ${s.map((x) => (x.max * 100).toFixed(1)).join(', ')} % left)`);
      ok(s.every((x) => x.darkest > 60), 'and not blacked out');
      ok(stillOf(r).least > 0.7, `the still scene untouched (${(stillOf(r).least * 100).toFixed(0)} % of its detail and more)`);
    }
    await mode(page, 'Black');
    const blk = await make(page);
    ok(/all 3 faces blacked out/.test(await page.locator('.fb-out-info').innerText()), `made: "${await page.locator('.fb-out-info').innerText()}"`);
    if (native) {
      const r = await compare(FX('walk.mp4'), blk, T);
      const s = ['A', 'B', 'C'].map((p) => sumUp(r, p));
      ok(s.every((x) => x.darkest < 40 && x.lit < 0.02), `black: every face's oval dark in every frame (mean luma at most ${s.map((x) => x.darkest.toFixed(0)).join(', ')})`);
      const st = stillOf(r);
      ok(st.least > 0.7 && st.mean < 2, `and nothing else (the still scene keeps ${(st.least * 100).toFixed(0)} % of its detail and more)`);
    }
    await mode(page, 'Blur');
  }

  // ---------------------------------------------------------------- a tap on a face in the picture
  {
    const target = byWho.A;
    await page.evaluate(() => new Promise((res) => { const v = document.querySelector('.fb-video'); v.scrollIntoView({ block: 'center' }); v.addEventListener('seeked', res, { once: true }); v.currentTime = 1; }));
    await page.waitForTimeout(200);
    const k = target.keys.reduce((p, q) => (Math.abs(q[0] - 1) < Math.abs(p[0] - 1) ? q : p));
    const pt = await page.evaluate(([x, y, w, h]) => {
      const v = document.querySelector('.fb-video'), r = v.getBoundingClientRect(), s = Math.min(r.width / v.videoWidth, r.height / v.videoHeight);
      const pw = v.videoWidth * s, ph = v.videoHeight * s;
      return { x: r.left + (r.width - pw) / 2 + (x + w / 2) * pw, y: r.top + (r.height - ph) / 2 + (y + h / 2) * ph };
    }, k.slice(1, 5));
    ok(await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.classList.contains('fb-overlay'), pt), 'the picture\'s overlay is what a tap there reaches');
    await page.mouse.click(pt.x, pt.y);
    const off = (await data(page)).on.split(',');
    ok(!off.includes(String(target.id)) && !(await page.locator(`.fb-face[data-face="${target.id}"] input`).isChecked()), `a tap on A's face in the picture switches it off (covered: ${off.join(',')})`);
    await page.mouse.click(pt.x, pt.y);
    ok((await data(page)).on.split(',').includes(String(target.id)), 'and a second tap on again');
  }

  // ---------------------------------------------------------------- the phone's video: stored across, shown upright; its Opus made AAC
  {
    const P = truth['portrait.mp4'];
    await open(page, 'portrait.mp4');
    const fs = await facesOf(page);
    ok(fs.filter((f) => f.sure).length === 1, `portrait.mp4: one face (${fs.filter((f) => f.sure).length}, ${fs.length - fs.filter((f) => f.sure).length} maybe)`);
    const made = await make(page);
    if (native) {
      const b = info(made);
      const rot = (b.v.side_data_list || []).find((x) => 'rotation' in x)?.rotation || 0;
      ok(b.v.width === 540 && b.v.height === 960 && !rot, `the video made stands upright (${b.v.width}×${b.v.height}, rotation ${rot})`);
      ok(b.a.length === 1 && b.a[0].codec_name === 'aac', `its sound (Opus) made AAC (${b.a.map((x) => x.codec_name)})`);
      const x = pcm(made, 1, 48000);
      ok(goertzel(x, 48000, 660, 24000, 96000) - goertzel(x, 48000, 440, 24000, 96000) > 30, 'and it is the 660 Hz tone it was');
      const r = await compare(FX('portrait.mp4'), made, P);
      const s = sumUp(r, 'A');
      ok(r.frames === P.frames && r.counters.every((n, i) => n === i), `every frame there and in order (${r.frames})`);
      ok(s.n === P.frames && s.max < 0.2, `the face covered in every frame (${s.n} frames; at most ${(s.max * 100).toFixed(1)} % left)`);
    }
  }

  // ---------------------------------------------------------------- no face
  {
    const dn = await open(page, 'noface.mp4');
    ok(dn.faces === '0' && (await page.getByText('No face was found in this video — nothing to cover.').isVisible()), 'noface.mp4: no face — said');
    ok(await page.getByRole('button', { name: /Cover the faces and make the video|Make the video again/ }).isDisabled(), 'and nothing to make');
    ok(!(await page.locator('.fb-faces').first().isVisible()), 'no list of faces');
  }

  // ---------------------------------------------------------------- Stop: the faces found so far (a slow processor)
  {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
    const before = await ready(page);
    await page.locator('input[type=file]').first().setInputFiles(FX('walk.mp4'));
    await page.waitForFunction(() => /Finding the faces: 0:0[1-9]/.test(document.querySelector('.fb-progress')?.textContent || ''), null, { timeout: 180000 });
    await page.locator('.fb-progress button').filter({ hasText: 'Stop' }).click();
    await page.waitForFunction((b) => +(document.querySelector('.fb-ready')?.dataset.ready || 0) > b, before, { timeout: 120000 });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    const ds = await data(page), st = await status(page);
    ok(/^Stopped at 0:0\d\.\d/.test(st) && ds.stopped && +ds.faces >= 1, `Stop: the faces found so far (${ds.faces}; "${st}")`);
    ok(!(await page.locator('.fb-progress button').filter({ hasText: 'Stop' }).isVisible()), 'and Stop goes away');
  }

  // ---------------------------------------------------------------- a new video while one is being made: that making ends
  {
    await open(page, 'walk.mp4');
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
    const made = +((await data(page)).made || 0);
    await page.getByRole('button', { name: /Cover the faces and make the video|Make the video again/ }).click();
    await page.waitForFunction(() => /Making the video: 0:0[1-9]/.test(document.querySelector('.fb-progress')?.textContent || ''), null, { timeout: 120000 });
    const before = await ready(page);
    await page.locator('input[type=file]').first().setInputFiles(FX('portrait.mp4'));
    const seen = [];
    // (a new video's reading takes `ready` away until it is done)
    for (let k = 0; k < 12 && !((await ready(page)) > before); k++) { await page.waitForTimeout(500); seen.push(await page.locator('.fb-progress').innerText().catch(() => '')); }
    ok(seen.filter(Boolean).length >= 3, `the new video's progress watched while it is read (${seen.filter(Boolean).length} looks)`);
    await page.waitForFunction((b) => +(document.querySelector('.fb-ready')?.dataset.ready || 0) > b, before, { timeout: 240000 });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    await page.waitForTimeout(1500);
    ok(!seen.some((t) => /Making the video/.test(t)), `a new video chosen while one is made: its faces are looked for, the making ended (${seen.filter(Boolean).slice(0, 2).join(' | ')})`);
    ok(+((await data(page)).made || 0) === made && (await page.locator('.fb-out-info').isHidden()), 'and no video of the one before is shown');
  }

  // ---------------------------------------------------------------- the newest video wins
  {
    const before = await ready(page);
    await page.locator('input[type=file]').first().setInputFiles(FX('walk.mp4'));
    await page.waitForTimeout(400);
    await page.locator('input[type=file]').first().setInputFiles(FX('noface.mp4'));
    await page.waitForFunction((b) => +(document.querySelector('.fb-ready')?.dataset.ready || 0) > b, before, { timeout: 180000 });
    await page.waitForTimeout(1500);
    const dn = await data(page);
    ok(dn.faces === '0', `a video chosen while another is read: the newest one's faces (${dn.faces})`);
  }

  // ---------------------------------------------------------------- what is no video
  {
    const told = async (file, re, what) => {
      await page.locator('input[type=file]').first().setInputFiles(file);
      await page.waitForFunction((src) => new RegExp(src).test(document.querySelector('.fb-status')?.textContent || ''), re.source, { timeout: 30000 }).catch(() => {});
      const st = await status(page);
      ok(re.test(st), `${what}: said ("${st}")`);
    };
    await told({ name: 'notes.mp4', mimeType: 'video/mp4', buffer: Buffer.from('this is not a video at all, only text') }, /no video this browser can read/, 'a text file named .mp4');
    await told(fileURLToPath(new URL('../fixtures/media/tone.mp3', import.meta.url)), /has no video in it/, 'a sound file');
    ok(!(await page.locator('.fb-faces').first().isVisible()), 'and no faces shown for it');
  }
  ok(!page.errors.length, `no page errors (${page.errors.join(' | ')})`);

  // ---------------------------------------------------------------- WCAG, both themes; leaving the tab
  const ax = async (pg, what) => {
    await pg.evaluate(AXE);
    const r = await pg.evaluate((tags) => window.axe.run(document, { runOnly: { type: 'tag', values: tags } }), TAGS);
    ok(!r.violations.length, `${what}: WCAG 2.2 A / AA (${r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(', ')}`).join('; ')})`);
  };
  {
    await open(page, 'portrait.mp4');
    await page.locator('.fb-maybe summary').click().catch(() => {});
    await ax(page, 'the faces found, light');
    const pg = await newPage({ viewport: { width: 1366, height: 900 }, colorScheme: 'dark', bypassCSP: true });
    await pg.goto(`${base}#/faceblur`);
    await open(pg, 'portrait.mp4');
    await make(pg);
    await ax(pg, 'the video made, dark');
    await pg.goto(`${base}#/`);
    await pg.waitForTimeout(300);
    const left = await released(pg, 'faceblur');
    ok(!left.length, `leaving the tab lets the videos and the faces' pictures go (${left.length} kept)`);
    await pg.close();
  }

  // ---------------------------------------------------------------- the phone
  {
    const ph = await newPage({ ...devices['iPhone 13'] });
    await ph.addInitScript(shareStub);
    await ph.goto(`${base}#/faceblur`);
    await open(ph, 'walk.mp4');
    const cols = await ph.$$eval('.fb-faces .fb-face', (cs) => new Set(cs.filter((c) => c.offsetParent).map((c) => Math.round(c.getBoundingClientRect().left))).size);
    const wide = await ph.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
    ok(cols === 1 && wide, `phone: the faces in one column, nothing wider than the screen (${cols} columns)`);
    const small = await ph.$$eval('.fb-face button, .fb-all button, .fb-mode button, .actions button', (bs) => bs.filter((b) => b.offsetParent).map((b) => b.getBoundingClientRect()).filter((r) => r.height < 44).length);
    ok(!small, `phone: every button at least 44 px tall (${small} smaller)`);
    const made = +((await data(ph)).made || 0);
    await ph.getByRole('button', { name: /Cover the faces and make the video/ }).click();
    await ph.waitForFunction((m) => +(document.querySelector('.fb-ready')?.dataset.made || 0) > m, made, { timeout: 300000 });
    await ph.getByRole('button', { name: 'Save', exact: true }).click();
    await ph.waitForFunction(() => window.__shared.length === 1, null, { timeout: 30000 });
    const sh = await ph.evaluate(() => window.__shared[0]);
    ok(sh.length === 1 && /^walk-faces-covered\.mp4:video\/mp4:\d{5,}$/.test(sh[0]), `phone: Save hands the video to the share sheet (${sh[0]})`);
    ok(!ph.errors.length, `phone: no page errors (${ph.errors.join(' | ')})`);
    await ph.close();
  }
};
