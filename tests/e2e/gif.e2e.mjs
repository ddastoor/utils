// GIF Maker (#/gif, PC + phones; potentials #6) end to end, on scripts/make-gif-fixtures.py's files (tests/fixtures/gif: a 30-fps video
// whose every frame carries its number in eight blocks, photos of one colour each in three shapes, a photo turned by its EXIF) and Best
// Shot's 10-fps videos (one of them a phone's, stored across and shown upright). Every GIF the tab saves is read back by the native FFmpeg
// (ffprobe: its frames and each one's delay; ffmpeg: every frame's pixels): nothing of the engines before a video or a photo; a video's
// span at 15 frames a second — each GIF frame the video's frame of its moment (its number read back), shown 6 or 7 centiseconds so that
// the whole keeps time, its pixels as FFmpeg decodes that frame; twice as fast, backward, a boomerang; a 10-fps video at 20 frames a
// second — each frame once, for its whole time; a span typed and taken from the player; the shapes cut from the middle; loop forever or
// once (the NETSCAPE block); a lower quality smaller; the phone's video upright; photos — their order, moved and removed, whole on white or
// black bars or filling the frame, a fade drawn as the mix of the two, a looping slideshow fading back to the first, a photo turned by its
// EXIF; the frames a computer cannot hold said and refused; Stop while gifski works, then a GIF again; no video, not a video; leaving the
// tab; WCAG 2.2 A / AA in both themes; the phone (its bar, nothing wider than the screen, the share sheet).
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, basename } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from '../lib/child.mjs';
import { haveNative, frame, mad } from '../lib/ffread.mjs';
const AXE = readFileSync(new URL('../../node_modules/axe-core/axe.min.js', import.meta.url), 'utf8');
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa'];
const FX = (n) => fileURLToPath(new URL(`../fixtures/gif/${n}`, import.meta.url));
const BS = (n) => fileURLToPath(new URL(`../fixtures/bestshot/${n}`, import.meta.url));

/** a GIF read back by FFmpeg: its size, each frame's delay (centiseconds), every frame's pixels (RGB), the loop block (null: none) */
function readGif(p) {
  const s = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'json', p]).toString()).streams[0];
  const delays = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'packet=duration', '-of', 'csv=p=0', p]).toString().trim().split('\n').map(Number);
  const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', p, '-fps_mode', 'passthrough', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1 << 30 });
  const size = s.width * s.height * 3, frames = [];
  for (let o = 0; o + size <= raw.length; o += size) frames.push({ w: s.width, h: s.height, d: raw.subarray(o, o + size) });
  const b = readFileSync(p), at = b.indexOf('NETSCAPE2.0');
  return { w: s.width, h: s.height, delays, frames, loop: at < 0 ? null : b[at + 14] | (b[at + 15] << 8), bytes: b.length, head: b.toString('latin1', 0, 6) };
}
/** the mean colour of a little square of a frame (its middle at x, y) */
const px = (f, x, y, r = 2) => {
  const out = [0, 0, 0]; let n = 0;
  for (let yy = Math.round(y) - r; yy <= Math.round(y) + r; yy++) for (let xx = Math.round(x) - r; xx <= Math.round(x) + r; xx++) {
    if (xx < 0 || yy < 0 || xx >= f.w || yy >= f.h) continue;
    const i = (yy * f.w + xx) * 3; out[0] += f.d[i]; out[1] += f.d[i + 1]; out[2] += f.d[i + 2]; n++;
  }
  return out.map((v) => v / n);
};
const close = (a, b, e) => a.every((v, i) => Math.abs(v - b[i]) <= e);
/** the frame's number in its blocks (white = 1, bit 0 first): `c` the counter as the video has it, `map` a video point → the GIF's */
const counterOf = (f, c, map) => {
  let n = 0;
  for (let k = 0; k < c.bits; k++) {
    const [x, y] = map(c.x + k * c.block + c.block / 2, c.y + c.block / 2);
    const [r, g, b] = px(f, x, y, 1);
    if (0.299 * r + 0.587 * g + 0.114 * b > 140) n |= 1 << k;
  }
  return n;
};
const sum = (a) => a.reduce((x, y) => x + y, 0);
/** a GIF's delays as the tab plans them: fps frames a second, each rounded so that the whole keeps time */
const centis = (fps, n) => Array.from({ length: n }, (_, k) => Math.round(((k + 1) * 100) / fps) - Math.round((k * 100) / fps));

const shareStub = () => {
  window.__shared = [];
  navigator.canShare = () => true;
  navigator.share = async (d) => { window.__shared.push(d.files.map((f) => `${f.name}:${f.type}:${f.size}`)); };
};

export default async ({ base, page: newPage, ok, download, released, devices, info }) => {
  if (!haveNative()) { ok(true, 'the native ffmpeg is not installed: the GIFs cannot be read back (apt install ffmpeg) — the suite needs it'); return; }
  const truth = JSON.parse(readFileSync(FX('truth.json'), 'utf8')), bst = JSON.parse(readFileSync(BS('truth.json'), 'utf8'));
  const C30 = truth['count30.mp4'].counter;
  const page = await newPage({ viewport: { width: 1366, height: 900 } });
  const asked = [];
  page.on('request', (r) => asked.push(r.url().replace(/^.*\//, '')));
  await page.goto(`${base}#/gif`);
  await page.waitForSelector('input[type=file]', { state: 'attached' });
  await page.waitForTimeout(500);
  const engines = asked.filter((u) => /gifski|gif\.worker|imgproc[^/]*\.wasm|metacore/i.test(u));
  ok(!engines.length, `nothing of the engines (gifski, its worker, imgproc, metacore) is fetched before a video or a photo (${engines.join(', ')})`);
  const scripts = (pg) => pg.evaluate(() => performance.getEntriesByType('resource').map((e) => e.name).filter((u) => /\.js(\?|$)/.test(u)));
  const holdsMediabunny = (pg, urls) => pg.evaluate(async (us) => { for (const u of us) if ((await (await fetch(u)).text()).includes('ALL_TRACK_TYPES')) return u; return ''; }, urls);
  const atOpen = await scripts(page);
  ok(!(await holdsMediabunny(page, atOpen)), `mediabunny (the video reader) is not fetched before a video (${atOpen.length} scripts)`);
  ok(await page.getByRole('button', { name: 'Make the GIF' }).isDisabled(), 'Make the GIF waits for a video');

  // ---------------------------------------------------------------- helpers
  const count = (pg, sel, k) => pg.evaluate(([s, kk]) => +(document.querySelector(s)?.dataset[kk] || 0), [sel, k]);
  const openVideo = async (pg, f) => {
    const before = await count(pg, '.gif-info', 'opened');
    await pg.locator('.drop', { hasText: 'Choose a video' }).locator('input[type=file]').setInputFiles(f);
    await pg.waitForFunction(([b]) => +(document.querySelector('.gif-info')?.dataset.opened || 0) > b, [before], { timeout: 60000 });
    return pg.locator('.gif-info').innerText();
  };
  const setOpt = (pg, label, value) => pg.locator(`select[aria-label="${label}"]`).selectOption(String(value));
  const radio = (pg, name) => pg.getByRole('radio', { name, exact: true }).click();
  const planWords = (pg) => pg.locator('.gif-plan').innerText();
  /** Make the GIF, wait for it, download it, read it back */
  const make = async (pg, what) => {
    const before = await count(pg, '.card:has(.gif-out)', 'made'), t0 = Date.now();
    await pg.getByRole('button', { name: 'Make the GIF' }).click();
    await pg.waitForFunction(([b]) => +(document.querySelector('.card:has(.gif-out)')?.dataset.made || 0) > b || /could not|no gif|cannot|memory/i.test(document.querySelector('.gif-status')?.textContent || ''), [before], { timeout: 240000 });
    const st = await pg.locator('.gif-status').innerText();
    if (st) { ok(false, `${what}: no GIF — "${st}"`); return null; }
    const ms = Date.now() - t0;
    const p = await download(pg, () => pg.getByRole('button', { name: 'Download the GIF' }).click());
    const g = readGif(p);
    g.name = basename(p).replace(/^\d+-/, ''); g.words = await pg.locator('.gif-result-words').innerText(); g.ms = ms;
    return g;
  };
  /** the as-is GIF of count30.mp4: a video point → the GIF's (scaled; `crop` the left edge cut off in the video's pixels) */
  const mapOf = (g, crop = 0, vw = 640, vh = 360) => { const s = g.h / vh; return (x, y) => [(x - crop) * s, y * s]; };

  // ---------------------------------------------------------------- a video's span at 15 frames a second
  const vinfo = await openVideo(page, FX('count30.mp4'));
  ok(/count30\.mp4 — 0:04\.0 · 640 × 360 · 30 frames a second/.test(vinfo), `the video opened: its length, size and frame rate said ("${vinfo.trim()}")`);
  ok(await page.locator('.gif-player').isVisible(), 'and shown in a player');
  const mb = await holdsMediabunny(page, (await scripts(page)).filter((u) => !atOpen.includes(u)));
  ok(!!mb, `with the video: mediabunny fetched (${mb.replace(/^.*\//, '')})`);
  ok((await page.locator('input[aria-label="Start at"]').inputValue()) === '0:00.0' && (await page.locator('input[aria-label="End at"]').inputValue()) === '0:04.0', 'the span: the whole video (it is shorter than 5 s)');
  ok(/^60 frames · 480 × 270 · 4\.0 s — gifski takes about \d+ s/.test(await planWords(page)), `the plan: "${await planWords(page)}"`);
  let g = await make(page, 'count30, 15 fps');
  if (g) {
    ok(g.head === 'GIF89a' && g.w === 480 && g.h === 270 && g.frames.length === 60, `a GIF89a of 480 × 270, 60 frames (${g.w} × ${g.h}, ${g.frames.length}; made in ${(g.ms / 1000).toFixed(1)} s)`);
    ok(g.delays.join() === centis(15, 60).join() && sum(g.delays) === 400, `each frame shown 7, 6, 7 … centiseconds — 4.00 s in all (${g.delays.slice(0, 6).join(', ')} …, ${sum(g.delays)} cs)`);
    const nums = g.frames.map((f) => counterOf(f, C30, mapOf(g)));
    ok(nums.every((n, k) => n === 2 * k), `each frame the video's frame of its moment: 0, 2, 4 … 118 (${nums.slice(0, 8).join(', ')} … ${nums.slice(-3).join(', ')})`);
    const want = frame(FX('count30.mp4'), 40 / 30 + 0.001, 'scale=480:270:flags=bicubic');
    const d = mad(g.frames[20], want);
    ok(d < 6, `frame 20's pixels as FFmpeg decodes the video's frame 40 (mean difference ${d.toFixed(2)} of 255)`);
    ok(g.loop === 0, `it loops forever (loop count ${g.loop})`);
    ok(g.name === 'count30.gif', `named after the video (${g.name})`);
    ok(/^\d+ KB · 480 × 270 · 60 frames · 4\.0 s, looping · made in [\d.]+ s\.$/.test(g.words), `the line under it ("${g.words}")`);
    info?.(`count30 at 480 × 270, 60 frames: ${(g.bytes / 1024).toFixed(0)} KB in ${(g.ms / 1000).toFixed(1)} s`);
  }

  // twice as fast, backward, a boomerang
  await setOpt(page, 'Speed', 2);
  g = await make(page, 'twice as fast');
  if (g) {
    const nums = g.frames.map((f) => counterOf(f, C30, mapOf(g)));
    ok(g.frames.length === 30 && nums.every((n, k) => n === 4 * k) && sum(g.delays) === 200, `twice as fast: 30 frames, every fourth of the video's (${nums.slice(0, 6).join(', ')} …), 2.00 s`);
  }
  await setOpt(page, 'Speed', 1);
  await radio(page, 'Backward');
  g = await make(page, 'backward');
  if (g) {
    const nums = g.frames.map((f) => counterOf(f, C30, mapOf(g)));
    ok(nums.length === 60 && nums.every((n, k) => n === 118 - 2 * k), `backward: from the last frame to the first (${nums.slice(0, 4).join(', ')} … ${nums.slice(-2).join(', ')})`);
  }
  await radio(page, 'Boomerang');
  g = await make(page, 'boomerang');
  if (g) {
    const nums = g.frames.map((f) => counterOf(f, C30, mapOf(g)));
    const want = [...Array(60).keys()].map((k) => 2 * k);
    ok(nums.length === 118 && nums.join() === [...want, ...want.slice(1, -1).reverse()].join(), `boomerang: forward, then back without the ends twice — 118 frames (… ${nums.slice(58, 62).join(', ')} …)`);
  }
  await radio(page, 'Forward');

  // a span typed, and one taken from the player
  await page.locator('input[aria-label="Start at"]').fill('1');
  await page.locator('input[aria-label="End at"]').fill('0:02.5');
  ok(/0:01\.0 – 0:02\.5: 1\.5 s of the video/.test(await page.locator('.gif-words[role=status]').first().innerText()), 'a span typed: said in words');
  g = await make(page, 'a span');
  if (g) {
    const nums = g.frames.map((f) => counterOf(f, C30, mapOf(g)));
    ok(nums.length === 22 && nums.every((n, k) => n === 30 + 2 * k), `1 – 2.5 s: 22 frames from the video's frame 30 (${nums.slice(0, 3).join(', ')} … ${nums.at(-1)})`);
  }
  await page.evaluate(() => new Promise((r) => { const v = document.querySelector('.gif-player'); v.addEventListener('seeked', r, { once: true }); v.currentTime = 2; }));
  await page.getByRole('button', { name: 'Use the player’s time for the start' }).click();
  ok((await page.locator('input[aria-label="Start at"]').inputValue()) === '0:02.0', 'Use the player’s time: the start where the player stands (0:02.0)');
  await page.locator('input[aria-label="Start at"]').fill('3');
  await page.locator('input[aria-label="End at"]').fill('2');
  ok(/The end must come after the start/.test(await page.locator('.gif-words[role=status]').first().innerText()) && await page.getByRole('button', { name: 'Make the GIF' }).isDisabled(), 'an end before the start: said, nothing to make');
  await page.locator('input[aria-label="Start at"]').fill('0');
  await page.locator('input[aria-label="End at"]').fill('9');
  ok(/the video ends at 0:04\.0/.test(await page.locator('.gif-words[role=status]').first().innerText()), 'an end past the video: held to its end, said');

  // the shapes cut from the middle
  await setOpt(page, 'Shape', '1:1');
  g = await make(page, 'square');
  if (g) {
    const nums = g.frames.map((f) => counterOf(f, C30, mapOf(g, 140)));
    const want = frame(FX('count30.mp4'), 40 / 30 + 0.001, 'crop=360:360:140:0');
    ok(g.w === 360 && g.h === 360 && nums.every((n, k) => n === 2 * k), `square: 360 × 360 (never wider than the video's height), the frames in order (${g.w} × ${g.h})`);
    const d = mad(g.frames[20], { ...want, w: 360, h: 360 });
    ok(d < 6, `cut from the middle — as FFmpeg's crop of the same frame (mean difference ${d.toFixed(2)})`);
  }
  await setOpt(page, 'Shape', '9:16');
  g = await make(page, '9:16');
  if (g) {
    const nums = g.frames.map((f) => counterOf(f, C30, mapOf(g, (640 - 360 * g.w / g.h) / 2)));
    ok(g.w === 202 && g.h === 360 && nums.every((n, k) => n === 2 * k), `9 : 16: 202 × 360, the frames in order (${g.w} × ${g.h}; ${nums.slice(0, 4).join(', ')} …)`);
  }
  await setOpt(page, 'Shape', 'as-is');

  // once, and a smaller quality
  await setOpt(page, 'Size', 320);
  await setOpt(page, 'Smoothness', 10);
  await radio(page, 'Play once');
  const once = await make(page, 'played once');
  if (once) ok(once.loop === null && once.w === 320 && once.h === 180 && once.frames.length === 40 && /, played once ·/.test(once.words), `Play once: no loop block (${once.loop}); 320 × 180, 40 frames at 10 a second`);
  await radio(page, 'Loop forever');
  await page.locator('.slider', { hasText: 'Quality' }).locator('input[type=range]').fill('30');
  const low = await make(page, 'quality 30');
  if (once && low) ok(low.bytes < once.bytes * 0.85 && low.loop === 0, `quality 30: a smaller file (${(low.bytes / 1024).toFixed(0)} KB against ${(once.bytes / 1024).toFixed(0)} KB at 90)`);
  await page.locator('.slider', { hasText: 'Quality' }).locator('input[type=range]').fill('90');

  // a 10-fps video at 20 frames a second: each frame once, for its whole time
  await openVideo(page, BS('scene.mp4'));
  await setOpt(page, 'Size', 480);
  await setOpt(page, 'Smoothness', 20);
  ok(/^80 frames · 480 × 270 · 4\.0 s/.test(await planWords(page)), `the plan counts 80 frames (${await planWords(page)})`);
  g = await make(page, '10 fps at 20');
  if (g) {
    const c = bst['scene.mp4'].counter, nums = g.frames.map((f) => counterOf(f, c, (x, y) => [x / 2, y / 2]));
    ok(g.frames.length === 40 && g.delays.every((x) => x === 10) && nums.every((n, k) => n === k), `a 10-fps video at 20 a second: each of its 40 frames once, for 10 cs — no frame twice (${g.frames.length} frames, delays ${[...new Set(g.delays)].join('/')}; ${nums.slice(0, 5).join(', ')} …)`);
    ok(/· 40 frames ·/.test(g.words), `the line counts the frames the GIF has (${g.words})`);
  }

  // the phone's video: upright
  await openVideo(page, BS('portrait.mp4'));
  await setOpt(page, 'Smoothness', 10);
  g = await make(page, 'portrait');
  if (g) {
    const want = frame(BS('portrait.mp4'), 1.501, `scale=${g.w}:${g.h}:flags=bicubic`);
    const d = mad(g.frames[15], want);
    ok(g.w === 480 && g.h === 854 && d < 7, `a phone's video stored across: upright, 480 × 854, as FFmpeg shows it (mean difference ${d.toFixed(2)})`);
  }

  // too much for a computer: said, refused
  await openVideo(page, FX('count30.mp4'));
  await setOpt(page, 'Size', 1080);
  await setOpt(page, 'Smoothness', 50);
  const over = await planWords(page);
  ok(/^That is 200 frames of 640 × 360 — 184 MB of pictures, more than this computer can turn into a GIF \(160 MB\)/.test(over) && await page.getByRole('button', { name: 'Make the GIF' }).isDisabled(), `200 frames of 640 × 360: too many for a computer, said ("${over}")`);
  ok(await page.locator('.gif-plan.gif-over').count() === 1, 'and marked');

  // Stop while gifski works, then a GIF again
  await setOpt(page, 'Size', 640);
  await setOpt(page, 'Smoothness', 30);
  {
    await page.getByRole('button', { name: 'Make the GIF' }).click();
    await page.waitForFunction(() => /gifski is making the GIF/.test(document.querySelector('.gif-progress')?.textContent || ''), null, { timeout: 60000 });
    const before = await count(page, '.gif-status', 'ended');
    await page.getByRole('button', { name: 'Stop' }).click();
    await page.waitForFunction(([b]) => +(document.querySelector('.gif-status')?.dataset.ended || 0) > b, [before], { timeout: 30000 });
    ok(/Stopped — no GIF made/.test(await page.locator('.gif-status').innerText()) && !(await page.getByRole('button', { name: 'Make the GIF' }).isDisabled()), `Stop while gifski works: "${await page.locator('.gif-status').innerText()}", and Make the GIF again`);
    const live = await page.evaluate(() => globalThis.__superutilsLive?.().workers ?? -1);
    ok(live === 0, `its worker ended (${live} left)`);
  }
  // another video chosen while a GIF is made: that GIF stops, the new video opens
  {
    const before = await count(page, '.gif-status', 'ended');
    await page.getByRole('button', { name: 'Make the GIF' }).click();
    await page.waitForFunction(() => /Reading the video|gifski is making the GIF/.test(document.querySelector('.gif-progress')?.textContent || ''), null, { timeout: 60000 });
    const opened = await openVideo(page, BS('scene.mp4'));
    await page.waitForFunction(([b]) => +(document.querySelector('.gif-status')?.dataset.ended || 0) > b, [before], { timeout: 60000 });
    const st = await page.locator('.gif-status').innerText();
    ok(/Stopped — no GIF made/.test(st) && /^scene\.mp4 — 0:04\.0 · 960 × 540/.test(opened.trim()) && !page.errors.length, `another video chosen while a GIF is made: that one stops ("${st}"), the new one opens ("${opened.trim()}"), no error (${page.errors.join(' | ')})`);
    await openVideo(page, FX('count30.mp4'));
  }
  await setOpt(page, 'Size', 240);
  await setOpt(page, 'Smoothness', 5);
  g = await make(page, 'after Stop');
  if (g) ok(g.w === 240 && g.h === 136 && g.frames.length === 20, `after Stop a GIF again (240 × 136, ${g.frames.length} frames)`);

  // no video, not a video
  {
    const say = async (file, re, what) => {
      const txt = await openVideo(page, file);
      ok(re.test(txt), `${what}: said ("${txt.trim()}")`);
    };
    await say({ name: 'notes.mp4', mimeType: 'video/mp4', buffer: Buffer.from('this is not a video at all, only text') }, /no video this browser can read/, 'a text file named .mp4');
    await say(fileURLToPath(new URL('../fixtures/media/tone.mp3', import.meta.url)), /has no video in it/, 'a sound file');
    ok(!(await page.getByRole('button', { name: 'Make the GIF' }).isDisabled()), 'the video opened before stays (it can still be made)');
  }

  // ---------------------------------------------------------------- photos
  await radio(page, 'Photos');
  ok(await page.getByRole('button', { name: 'Make the GIF' }).isDisabled() && /Add photos first/.test(await planWords(page)), 'Photos: Make the GIF waits for photos');
  const addPhotos = async (pg, files) => {
    const before = await count(pg, 'p[data-added]', 'added');
    await pg.locator('.drop', { hasText: 'Add photos' }).locator('input[type=file]').setInputFiles(files);
    await pg.waitForFunction(([b]) => +(document.querySelector('p[data-added]')?.dataset.added || 0) > b, [before], { timeout: 60000 });
  };
  const names = (pg) => pg.$$eval('.gif-photo-name', (es) => es.map((e) => e.textContent));
  await addPhotos(page, [FX('red.png'), FX('green.png'), FX('blue.jpg')]);
  ok((await names(page)).join() === 'red.png,green.png,blue.jpg', `three photos, in the order chosen (${(await names(page)).join(', ')})`);
  await setOpt(page, 'Size', 480);
  await setOpt(page, 'Smoothness', 10);
  await setOpt(page, 'Each photo for', 1);
  await setOpt(page, 'Fade into the next', 0);
  const RED = truth.photos['red.png'], GREEN = truth.photos['green.png'], BLUE = truth.photos['blue.jpg'], WHITE = [255, 255, 255], BLACK = [0, 0, 0];
  g = await make(page, 'three photos');
  if (g) {
    ok(g.w === 480 && g.h === 360 && g.frames.length === 3 && g.delays.join() === '100,100,100', `three photos a second each: 480 × 360 (the first photo's shape), three frames of 100 cs (${g.w} × ${g.h}, ${g.delays.join(', ')})`);
    const [a, b, c] = g.frames;
    ok(close(px(a, 240, 180), RED, 8) && close(px(a, 3, 3), RED, 8), 'the first: red, the whole frame');
    ok(close(px(b, 240, 180), GREEN, 8) && close(px(b, 20, 180), WHITE, 6) && close(px(b, 460, 180), WHITE, 6), 'the second, taller: green, whole, white bars at its sides');
    ok(close(px(c, 240, 180), BLUE, 8) && close(px(c, 240, 20), WHITE, 6) && close(px(c, 240, 340), WHITE, 6), 'the third, wider: blue, whole, white bars above and below');
    ok(g.name === 'red-animated.gif', `named after the first photo (${g.name})`);
  }
  // moved, removed
  await page.getByRole('button', { name: 'Move blue.jpg earlier' }).click();
  ok((await names(page)).join() === 'red.png,blue.jpg,green.png', `moved earlier (${(await names(page)).join(', ')})`);
  await page.getByRole('button', { name: 'Remove red.png' }).click();
  ok((await names(page)).join() === 'blue.jpg,green.png', `removed (${(await names(page)).join(', ')})`);
  await radio(page, 'Black bars');
  g = await make(page, 'black bars');
  if (g) {
    ok(g.w === 480 && g.h === 240 && g.frames.length === 2, `blue first: the GIF takes its shape — 480 × 240 (${g.w} × ${g.h})`);
    ok(close(px(g.frames[0], 240, 120), BLUE, 8) && close(px(g.frames[1], 240, 120), GREEN, 8) && close(px(g.frames[1], 20, 120), BLACK, 6), 'in the new order, the taller photo on black bars');
  }
  await radio(page, 'Fill (edges cut)');
  ok(!(await page.locator('.seg', { hasText: 'Black bars' }).isVisible()), 'filling the frame: no bars to choose');
  g = await make(page, 'fill');
  if (g) ok(close(px(g.frames[1], 20, 120), GREEN, 8) && close(px(g.frames[1], 460, 20), GREEN, 8), 'Fill: the taller photo fills the frame, no bars');
  await radio(page, 'Whole (bars round it)');
  await radio(page, 'White bars');
  // a fade, looping
  await page.getByRole('button', { name: 'Remove blue.jpg' }).click();
  await page.getByRole('button', { name: 'Remove green.png' }).click();
  await addPhotos(page, [FX('red.png'), FX('green.png'), FX('blue.jpg')]);
  await setOpt(page, 'Fade into the next', 0.5);
  ok(/^18 frames · 480 × 360 · 3\.0 s/.test(await planWords(page)), `a 0.5-s fade at 10 frames a second: 18 frames, still 3 s (${await planWords(page)})`);
  g = await make(page, 'fades');
  if (g) {
    ok(g.frames.length === 18 && sum(g.delays) === 300 && g.delays[0] === 50, `18 frames, 3.00 s; each photo 0.5 s, then five fade frames of 10 cs (${g.delays.slice(0, 7).join(', ')} …)`);
    const mid = px(g.frames[3], 240, 180), want = RED.map((v, i) => (v + GREEN[i]) / 2);
    ok(close(mid, want, 10), `the middle of the fade: half red, half green (${mid.map(Math.round).join(', ')} against ${want.join(', ')})`);
    const last = px(g.frames[17], 240, 180), wantLast = BLUE.map((v, i) => v / 6 + (RED[i] * 5) / 6);
    ok(close(last, wantLast, 12), `looping: the last photo fades back into the first (${last.map(Math.round).join(', ')})`);
  }
  // a photo removed the moment Make is pressed: the GIF is made of the photos as they were, the list goes on without it
  {
    const before = await count(page, '.card:has(.gif-out)', 'made');
    await page.evaluate(() => {
      [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Make the GIF').click();
      document.querySelector('button[aria-label="Remove green.png"]').click();
    });
    await page.waitForFunction(([b]) => +(document.querySelector('.card:has(.gif-out)')?.dataset.made || 0) > b || /no gif|could not|closed|detached/i.test(document.querySelector('.gif-status')?.textContent || ''), [before], { timeout: 120000 });
    const st = await page.locator('.gif-status').innerText();
    const pth = st ? null : await download(page, () => page.getByRole('button', { name: 'Download the GIF' }).click());
    const gg = pth && readGif(pth);
    ok(!!gg && gg.frames.length === 18 && close(px(gg.frames[6], 240, 180), GREEN, 8) && (await names(page)).join() === 'red.png,blue.jpg' && !page.errors.length,
      `a photo removed the moment Make is pressed: the GIF of the three as they were (${gg ? gg.frames.length : st} frames, green the second), the list without it (${(await names(page)).join(', ')})`);
    // the next GIF: the two
    await setOpt(page, 'Fade into the next', 0);
    const g2 = await make(page, 'the two left');
    if (g2) ok(g2.frames.length === 2 && close(px(g2.frames[1], 240, 180), BLUE, 8), 'the next GIF: the two left');
  }
  // a photo turned by its EXIF
  for (const n of ['red.png', 'blue.jpg']) await page.getByRole('button', { name: `Remove ${n}` }).click();
  await addPhotos(page, [FX('turned.jpg'), FX('red.png')]);
  await setOpt(page, 'Fade into the next', 0);
  g = await make(page, 'turned');
  if (g) {
    const t = truth.photos['turned.jpg'];
    ok(g.w === 400 && g.h === 800 && close(px(g.frames[0], 200, 200), t.top, 10) && close(px(g.frames[0], 200, 600), t.bottom, 10), `a photo turned by its EXIF: shown upright — 400 × 800, yellow above purple (${g.w} × ${g.h})`);
  }
  ok(!page.errors.length, `no page errors (${page.errors.join(' | ')})`);

  // ---------------------------------------------------------------- WCAG 2.2 A / AA, both themes
  // at the top of the page (what the sticky tab rows cover is no target too small), the pointer where the last click left it (a hovered
  // button's colours are checked too)
  const ax = async (pg, what) => {
    await pg.evaluate(() => window.scrollTo(0, 0));
    await pg.waitForTimeout(150);
    await pg.addScriptTag({ content: AXE });
    const r = await pg.evaluate((tags) => window.axe.run(document, { runOnly: { type: 'tag', values: tags } }), TAGS);
    const v = r.violations.map((x) => `${x.id} (${x.nodes.length}: ${x.nodes.slice(0, 3).map((n) => `${n.target} — ${String(n.failureSummary).replace(/\s+/g, ' ').slice(0, 220)}`).join(' | ')})`);
    ok(!v.length, `${what}: no WCAG 2.2 A / AA violations (${v.join('; ')})`);
  };
  for (const scheme of ['light', 'dark']) {
    const pg = await newPage({ viewport: { width: 1366, height: 900 }, colorScheme: scheme, bypassCSP: true });
    await pg.goto(`${base}#/gif`);
    await openVideo(pg, FX('count30.mp4'));
    await setOpt(pg, 'Size', 240);
    await setOpt(pg, 'Smoothness', 5);
    const g2 = await make(pg, scheme);
    ok(!!g2, `${scheme}: a GIF made`);
    await ax(pg, `a video and its GIF, ${scheme}`);
    await radio(pg, 'Photos');
    await addPhotos(pg, [FX('red.png'), FX('green.png')]);
    await ax(pg, `photos, ${scheme}`);
    if (scheme === 'dark') {
      await pg.goto(`${base}#/`);
      await pg.waitForTimeout(300);
      const left = await released(pg, 'gif');
      const live = await pg.evaluate(() => globalThis.__superutilsLive?.().workers ?? -1);
      ok(!left.length && live === 0, `leaving the tab lets the GIF, the video and the photos go (${left.length} blob URLs kept) and ends the worker (${live} left)`);
    }
    await pg.close();
  }

  // ---------------------------------------------------------------- the phone
  {
    const ph = await newPage({ ...devices['iPhone 13'] });
    await ph.addInitScript(shareStub);
    await ph.goto(`${base}#/gif`);
    await openVideo(ph, FX('count30.mp4'));
    const bar = await ph.evaluate(() => { const b = document.querySelector('.actions'); const r = b.getBoundingClientRect(); return { fixed: getComputedStyle(b).position === 'fixed', bottom: Math.round(innerHeight - r.bottom), text: b.textContent }; });
    ok(bar.fixed && bar.bottom <= 1 && /Make the GIF/.test(bar.text), `phone: Make the GIF in the bar at the foot (${JSON.stringify(bar)})`);
    const wide = await ph.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
    ok(wide, 'phone: nothing wider than the screen');
    const small = await ph.$$eval('.actions button, .gif-time button, .seg-btn', (bs) => bs.filter((b) => b.offsetParent).map((b) => b.getBoundingClientRect()).filter((r) => r.height < 44).length);
    ok(!small, `phone: every button at least 44 px tall (${small} smaller)`);
    await setOpt(ph, 'Size', 240);
    await setOpt(ph, 'Smoothness', 5);
    const before = await count(ph, '.card:has(.gif-out)', 'made');
    await ph.getByRole('button', { name: 'Make the GIF' }).click();
    await ph.waitForFunction(([b]) => +(document.querySelector('.card:has(.gif-out)')?.dataset.made || 0) > b, [before], { timeout: 120000 });
    await ph.getByRole('button', { name: 'Share', exact: true }).click();
    await ph.waitForFunction(() => window.__shared.length === 1, null, { timeout: 30000 });
    const sh = await ph.evaluate(() => window.__shared[0]);
    ok(sh.length === 1 && /^count30\.gif:image\/gif:\d+$/.test(sh[0]), `phone: the GIF handed to the share sheet (${sh[0]})`);
    const wideAfter = await ph.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
    ok(wideAfter, 'phone: the GIF shown within the screen');
    ok(!ph.errors.length, `phone: no page errors (${ph.errors.join(' | ')})`);
    await ph.close();
  }
};
