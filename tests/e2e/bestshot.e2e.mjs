// Best Shot from a Video (#/bestshot, PC + phones; potentials #99) end to end, on scripts/make-bestshot-videos.py's videos (tests/fixtures/
// bestshot: the astronaut's portrait with its eyes painted shut or its smile painted neutral in known seconds, frames blurred where the camera
// "shook"; every frame's number drawn at its bottom right — truth.json says where): nothing of the engines before a video; the moments read,
// each second's faces as the truth says (eyes shut, a face gone); the picks — the best second first, no shut eyes; smiles asked for; how many
// photos; a saved photo the very frame of its moment (its number read back), at the video's full size, as the native FFmpeg decodes that frame;
// a phone's video turned upright; Save all (.zip); a moment saved from the slider; no face — the sharpest moments; Stop; a newer video wins;
// not a video, no video in it; leaving the tab; WCAG 2.2 A / AA in both themes; the phone (one column, the share sheet — a tap of its own
// where the browser asks for one).
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, basename } from 'node:path';
import { unzipSync } from 'fflate';
import { haveNative, frame, mad } from '../lib/ffread.mjs';
const AXE = readFileSync(new URL('../../node_modules/axe-core/axe.min.js', import.meta.url), 'utf8');
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa'];
const FX = (n) => fileURLToPath(new URL(`../fixtures/bestshot/${n}`, import.meta.url));

/** a JPEG's size (its frame header) */
function jpegSize(b) {
  for (let i = 2; i + 9 < b.length && b[i] === 0xff;) {
    const m = b[i + 1], len = (b[i + 2] << 8) | b[i + 3];
    if (m >= 0xc0 && m <= 0xc3) return { w: (b[i + 7] << 8) | b[i + 8], h: (b[i + 5] << 8) | b[i + 6] };
    if (m === 0xda || m === 0xd9) break;
    i += 2 + len;
  }
  return { w: 0, h: 0 };
}
/** the frame's number drawn at the bottom right of every test frame (seven blocks, bit 0 first, white 1) — in RGB pixels { w, h, d } */
const counterOf = (f, c) => {
  let n = 0;
  for (let k = 0; k < c.bits; k++) {
    let s = 0;
    for (let dy = 5; dy < 11; dy++) for (let dx = 5; dx < 11; dx++) { const i = ((c.y + dy) * f.w + c.x + k * c.block + dx) * 3; s += 0.299 * f.d[i] + 0.587 * f.d[i + 1] + 0.114 * f.d[i + 2]; }
    if (s / 36 > 128) n |= 1 << k;
  }
  return n;
};

const shareStub = () => {
  window.__shared = []; window.__shareRefuse = 0;
  navigator.canShare = () => true;
  navigator.share = async (d) => {
    if (window.__shareRefuse > 0) { window.__shareRefuse--; throw new DOMException('the tap was used up', 'NotAllowedError'); }
    window.__shared.push(d.files.map((f) => `${f.name}:${f.type}:${f.size}`));
  };
};

export default async ({ base, page: newPage, ok, download, released, devices, tmp, info }) => {
  const truth = JSON.parse(readFileSync(FX('truth.json'), 'utf8'));
  const native = haveNative();
  if (!native) info?.('the native ffmpeg is not installed: the saved photos are checked by their frame numbers and sizes, not against FFmpeg\'s pixels');
  const page = await newPage({ viewport: { width: 1366, height: 900 } });
  const asked = [];
  page.on('request', (r) => asked.push(r.url().replace(/^.*\//, '')));
  await page.goto(`${base}#/bestshot`);
  await page.waitForSelector('input[type=file]', { state: 'attached' });
  await page.waitForTimeout(500);
  const engines = asked.filter((u) => /imgproc[^/]*\.wasm|vision_wasm|face_landmarker|codec\.worker|fflate/i.test(u));
  ok(!engines.length, `nothing of the engines (imgproc, MediaPipe, its face model, the codec worker) is fetched before a video (${engines.join(', ')})`);
  // mediabunny's chunks are named by Vite after its source ("src-…"): told by what they export
  const scripts = (pg) => pg.evaluate(() => performance.getEntriesByType('resource').map((e) => e.name).filter((u) => /\.js(\?|$)/.test(u)));
  const holdsMediabunny = (pg, urls) => pg.evaluate(async (us) => { for (const u of us) if ((await (await fetch(u)).text()).includes('ALL_TRACK_TYPES')) return u; return ''; }, urls);
  const atOpen = await scripts(page);
  ok(!(await holdsMediabunny(page, atOpen)), `mediabunny (the video reader) is not fetched before a video (${atOpen.length} scripts)`);

  // ---------------------------------------------------------------- helpers
  const ready = (pg) => pg.evaluate(() => +(document.querySelector('[data-ready]')?.dataset.ready || 0));
  const data = (pg) => pg.evaluate(() => ({ ...document.querySelector('[data-ready]')?.dataset }));
  const nameOf = (video, t) => { const r = Math.round(t * 10) / 10, m = Math.floor(r / 60); return `${video}-${m}m${(r - m * 60).toFixed(1).padStart(4, '0')}s.jpg`; };
  const smiles = (pg) => pg.locator('label.switch', { hasText: 'Smiles too' });
  /** a video chosen; resolves once it was read */
  const open = async (pg, f) => {
    const before = await ready(pg);
    await pg.locator('input[type=file]').first().setInputFiles(typeof f === 'string' ? FX(f) : f);
    await pg.waitForFunction((b) => +(document.querySelector('[data-ready]')?.dataset.ready || 0) > b, before, { timeout: 180000 });
    await pg.waitForTimeout(200);
    return data(pg);
  };
  const status = (pg) => pg.locator('.bs-status').innerText();
  const picks = async (pg) => (await data(pg)).picks.split(',').map(Number);
  const cardWords = (pg) => pg.$$eval('.bs-card', (cs) => cs.map((c) => ({ t: +c.dataset.t, words: c.querySelector('.bs-when')?.textContent || '' })));
  /** every moment's words, from the slider's spoken value as it is moved through them all */
  const moments = (pg) => pg.evaluate(() => {
    const r = document.querySelector('.bs-every input[type=range]'), out = [];
    for (let i = 0; i <= +r.max; i++) { r.value = String(i); r.dispatchEvent(new Event('input')); out.push(r.getAttribute('aria-valuetext')); }
    return out.map((v) => { const [clk, words] = v.split(' — '), [m, s] = clk.split(':'); return { t: +m * 60 + +s, words }; });
  });
  const sec = (t) => Math.floor(t + 1e-6);
  /** a saved photo checked: the frame of its moment (its number), at the video's full size, as FFmpeg decodes that frame */
  const photoOk = async (p, video, t, w, h, what) => {
    const b = readFileSync(p), sz = jpegSize(b), tr = truth[video];
    ok(b[0] === 0xff && b[1] === 0xd8 && sz.w === w && sz.h === h, `${what}: a JPEG at the video's full size, upright (${sz.w} × ${sz.h})`);
    if (!native) return;
    const got = frame(p, 0), want = frame(FX(video), t, `scale=${w}:${h}`);
    const n = counterOf(got, tr.counter);
    ok(n === Math.round(t * tr.fps), `${what}: the very frame of its moment — frame ${n} (${(n / tr.fps).toFixed(1)} s), named ${t.toFixed(1)} s`);
    const d = mad(got, want);
    ok(d < 4, `${what}: its pixels as the native FFmpeg decodes that frame (mean difference ${d.toFixed(2)} of 255)`);
  };

  // ---------------------------------------------------------------- the group: two faces, eight seconds
  const t0 = Date.now();
  const g = await open(page, 'group.mp4');
  const tGroup = Date.now() - t0;
  ok(g.usual === '2' && +g.moments >= 28 && +g.moments <= 32, `group.mp4: read in ${(tGroup / 1000).toFixed(1)} s — ${g.moments} moments, two faces usually in view (${await status(page)})`);
  const mb = await holdsMediabunny(page, (await scripts(page)).filter((u) => !atOpen.includes(u)));
  ok(!!mb, `with the video: mediabunny fetched (${mb.replace(/^.*\//, '')})`);
  {
    const ms = await moments(page), segs = truth['group.mp4'].seconds;
    const inSeg = (name) => ms.filter((m) => segs[sec(m.t)] === name);
    const share = (name, re) => { const a = inSeg(name); return [a.filter((m) => re.test(m.words)).length, a.length]; };
    const sh = share('A shut', /^1 pair of eyes shut/), sh2 = share('B shut', /^1 pair of eyes shut/), both = share('both shut', /^Both pairs of eyes shut/);
    const open2 = share('best', /^Both pairs of eyes open/), gone = share('A gone', /1 of 2 faces/);
    ok(sh[0] >= sh[1] - 1 && sh2[0] >= sh2[1] - 1, `the seconds where one face's eyes are shut read so (${sh.join(' of ')}, ${sh2.join(' of ')})`);
    ok(both[0] >= both[1] - 1, `the second where both are shut reads so (${both.join(' of ')})`);
    ok(open2[0] === open2[1] && gone[0] >= gone[1] - 1, `the best second: both pairs open (${open2.join(' of ')}); one face gone: "1 of 2 faces" (${gone.join(' of ')})`);
    const soft = [...inSeg('shaken'), ...inSeg('soft')], sharp = inSeg('best');
    ok(soft.every((m) => !/\bSharp\b/.test(m.words)) && sharp.every((m) => /Sharp|Fairly sharp/.test(m.words)), 'the shaken and soft seconds never read "Sharp"; the best one does');
  }
  {
    const p = await picks(page), segs = truth['group.mp4'].seconds;
    ok(p.length === 6, `six photos picked (${p.join(', ')})`);
    ok(segs[sec(p[0])] === 'best', `the first pick lies in the best second (${p[0]} s)`);
    ok(p.every((t) => !/shut/.test(segs[sec(t)])), `no pick where eyes are shut (${p.map((t) => segs[sec(t)]).join(', ')})`);
    ok(p.slice(0, 4).every((t) => ['best', 'neutral'].includes(segs[sec(t)])), 'the first four: the seconds where both faces are there, open and sharp');
    ok(p.every((t, i) => p.every((u, j) => i === j || Math.abs(t - u) >= 0.6 - 1e-6)), 'the picks at least 0.6 s apart');
    const words = await cardWords(page);
    ok(words.length === 6 && /Both pairs of eyes open/.test(words[0].words) && /0:02\./.test(words[0].words), `each card names its moment and what it is ("${words[0].words.trim()}")`);
    const shut = (await data(page)).shut.split(',').map(Number);
    ok(shut.every((s) => s === 0), 'no pick has a pair of eyes shut');
    // the first photo saved
    const pth = await download(page, () => page.locator('.bs-card').first().locator('button').click());
    ok(basename(pth).endsWith(nameOf('group', p[0])), `named after the video and its moment (${basename(pth).replace(/^\d+-/, '')})`);
    await photoOk(pth, 'group.mp4', p[0], 960, 540, 'the first pick');
    // all of them
    const zp = await download(page, () => page.getByRole('button', { name: 'Save all (.zip)' }).click());
    const z = unzipSync(readFileSync(zp)), names = Object.keys(z);
    ok(basename(zp).endsWith('group-best-shots.zip') && names.length === 6, `Save all (.zip): the six photos (${names.join(', ')})`);
    ok(p.every((t) => names.includes(nameOf('group', t))), 'each named after its moment');
    if (native) {
      const sorted = [...p].sort((a, b) => a - b);
      let exact = 0;
      for (const t of sorted) {
        const nm = nameOf('group', t), f = join(tmp, `zip-${nm}`);
        writeFileSync(f, z[nm]);
        const got = frame(f, 0); if (counterOf(got, truth['group.mp4'].counter) === Math.round(t * 10)) exact++;
      }
      ok(exact === 6, `every photo in the zip the very frame of its moment (${exact} of 6)`);
    }
  }
  // smiles asked for: the neutral second drops behind the smiling one
  {
    const segs = truth['group.mp4'].seconds;
    await smiles(page).click();
    await page.waitForTimeout(200);
    const p = await picks(page), words = await cardWords(page);
    ok(segs[sec(p[0])] === 'best' && /Both smiling/.test(words[0].words), `smiles asked for: the first pick smiles ("${words[0].words.trim()}")`);
    const firstNeutral = p.findIndex((t) => segs[sec(t)] === 'neutral'), lastBest = p.map((t) => segs[sec(t)]).lastIndexOf('best');
    ok(firstNeutral < 0 || firstNeutral > lastBest, `the neutral mouths after every smiling pick (${p.map((t) => segs[sec(t)]).join(', ')})`);
    await smiles(page).click();
  }
  // how many photos
  {
    await page.getByLabel('How many photos').selectOption('3');
    ok((await page.locator('.bs-card').count()) === 3 && (await picks(page)).length === 3, 'three photos asked for: three cards');
    await page.getByLabel('How many photos').selectOption('12');
    const n = await page.locator('.bs-card').count(), p = await picks(page), ms = await moments(page);
    const left = ms.filter((m) => p.every((t) => Math.abs(t - m.t) >= 0.6 - 0.05));
    ok(n >= 8 && n <= 12 && n === p.length && !left.length, `twelve asked for: as many as 0.6 s apart allow — every other moment within 0.6 s of one picked (${n}; ${left.map((m) => m.t).join(', ')})`);
    await page.getByLabel('How many photos').selectOption('6');
  }
  // a moment saved from the slider: one where A's eyes are shut — the photo is still the frame asked for
  {
    const ms = await moments(page), i = ms.findIndex((m) => truth['group.mp4'].seconds[sec(m.t)] === 'A shut');
    await page.evaluate((i) => { const r = document.querySelector('.bs-every input[type=range]'); r.value = String(i); r.dispatchEvent(new Event('input')); }, i);
    const shownText = await page.locator('.bs-shown .bs-when').innerText();
    ok(/1 pair of eyes shut/.test(shownText), `the slider shows a moment where one pair is shut ("${shownText}")`);
    const p = await download(page, () => page.getByRole('button', { name: 'Save this moment' }).click());
    await photoOk(p, 'group.mp4', ms[i].t, 960, 540, `the moment at ${ms[i].t} s saved from the slider`);
  }
  const ax = async (pg, what) => {
    await pg.evaluate(AXE);
    const r = await pg.evaluate((tags) => window.axe.run(document, { runOnly: { type: 'tag', values: tags } }), TAGS);
    ok(!r.violations.length, `${what}: WCAG 2.2 A / AA (${r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(', ')}`).join('; ')})`);
  };
  await ax(page, 'the results, light');

  // ---------------------------------------------------------------- the phone's video: stored across, shown upright
  {
    const d = await open(page, 'portrait.mp4');
    const p = await picks(page), segs = truth['portrait.mp4'].seconds;
    ok(d.usual === '1' && segs[sec(p[0])] === 'best', `portrait.mp4: one face; the first pick in the best second (${p.join(', ')})`);
    ok(p.slice(0, 2).every((t) => segs[sec(t)] !== 'shut'), 'the first two picks: eyes open');
    const pth = await download(page, () => page.locator('.bs-card').first().locator('button').click());
    await photoOk(pth, 'portrait.mp4', p[0], 540, 960, 'the portrait\'s first pick');
  }

  // ---------------------------------------------------------------- no face: the sharpest moments
  {
    const d = await open(page, 'scene.mp4');
    const p = await picks(page), [a, b] = truth['scene.mp4'].sharp;
    ok(d.usual === '0' && /no face found/.test(await status(page)), `scene.mp4: no face — said (${await status(page)})`);
    ok(p[0] >= a && p[0] < b, `the first pick in the one sharp second (${p[0]} s)`);
    ok(!(await smiles(page).isVisible()), 'no faces: no switch for smiles');
    const words = await cardWords(page);
    ok(!/eyes/i.test(words[0].words) && /Sharp/.test(words[0].words), `its words say nothing of eyes ("${words[0].words.trim()}")`);
  }

  // ---------------------------------------------------------------- Stop: the moments read so far (a slow processor: four times slower)
  {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
    const before = await ready(page);
    await page.locator('input[type=file]').first().setInputFiles(FX('group.mp4'));
    await page.locator('.bs-progress button').filter({ hasText: 'Stop' }).waitFor({ state: 'visible' });
    await page.waitForFunction(() => /Reading the video: 0:0[1-9]/.test(document.querySelector('.bs-progress')?.textContent || ''), null, { timeout: 120000 });
    await page.locator('.bs-progress button').filter({ hasText: 'Stop' }).click();
    await page.waitForFunction((b) => +(document.querySelector('[data-ready]')?.dataset.ready || 0) > b, before, { timeout: 120000 });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    const d = await data(page), st = await status(page);
    ok(/^Stopped at 0:0\d\.\d/.test(st) && +d.moments >= 4 && +d.moments < 28, `Stop: the moments read so far (${d.moments}; "${st}")`);
    ok((await page.locator('.bs-card').count()) >= 1, 'and the best of them');
  }

  // ---------------------------------------------------------------- the newest video wins
  {
    const before = await ready(page);
    await page.locator('input[type=file]').first().setInputFiles(FX('group.mp4'));
    await page.waitForTimeout(300);
    await page.locator('input[type=file]').first().setInputFiles(FX('scene.mp4'));
    await page.waitForFunction((b) => +(document.querySelector('[data-ready]')?.dataset.ready || 0) > b, before, { timeout: 180000 });
    await page.waitForTimeout(1500);
    const d = await data(page);
    ok(d.usual === '0' && +d.moments <= 17, `a video chosen while another is read: the newest one's moments (${d.moments}, ${d.usual} faces)`);
  }

  // ---------------------------------------------------------------- what is no video
  {
    const say = async (file, re, what) => {
      await page.locator('input[type=file]').first().setInputFiles(file);
      await page.waitForFunction((src) => new RegExp(src).test(document.querySelector('.bs-status')?.textContent || ''), re.source, { timeout: 30000 }).catch(() => {});
      const st = await status(page);
      ok(re.test(st), `${what}: said ("${st}")`);
    };
    await say({ name: 'notes.mp4', mimeType: 'video/mp4', buffer: Buffer.from('this is not a video at all, only text') }, /no video this browser can read/, 'a text file named .mp4');
    await say(fileURLToPath(new URL('../fixtures/media/tone.mp3', import.meta.url)), /has no video in it/, 'a sound file');
    ok(!(await page.locator('.bs-card').first().isVisible().catch(() => false)), 'and no photos shown for it');
  }
  ok(!page.errors.length, `no page errors (${page.errors.join(' | ')})`);

  // ---------------------------------------------------------------- dark theme
  {
    const pg = await newPage({ viewport: { width: 1366, height: 900 }, colorScheme: 'dark', bypassCSP: true });
    await pg.goto(`${base}#/bestshot`);
    await open(pg, 'group.mp4');
    await ax(pg, 'the results, dark');
    // leaving the tab: the photos' blob URLs let go, the video closed
    await pg.goto(`${base}#/`);
    await pg.waitForTimeout(300);
    const left = await released(pg, 'bestshot');
    ok(!left.length, `leaving the tab lets every picture go (${left.length} kept)`);
    await pg.close();
  }

  // ---------------------------------------------------------------- the phone
  {
    const ph = await newPage({ ...devices['iPhone 13'] });
    await ph.addInitScript(shareStub);
    await ph.goto(`${base}#/bestshot`);
    await open(ph, 'group.mp4');
    const vw = await ph.evaluate(() => document.documentElement.clientWidth);
    const cols = await ph.$$eval('.bs-card', (cs) => new Set(cs.map((c) => Math.round(c.getBoundingClientRect().left))).size);
    const wide = await ph.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
    ok(cols <= 2 && wide, `phone: the photos in at most two columns, nothing wider than the screen (${cols} columns, ${vw} px)`);
    const small = await ph.$$eval('.bs-card button, .actions button, .bs-progress button', (bs) => bs.filter((b) => b.offsetParent).map((b) => b.getBoundingClientRect()).filter((r) => r.height < 44).length);
    ok(!small, `phone: every button at least 44 px tall (${small} smaller)`);
    await ph.getByRole('button', { name: 'Save all', exact: true }).click();
    await ph.waitForFunction(() => window.__shared.length === 1, null, { timeout: 60000 });
    const sh = await ph.evaluate(() => window.__shared[0]);
    ok(sh.length === 6 && sh.every((s) => /^group-0m0\d\.\ds\.jpg:image\/jpeg:\d+$/.test(s)), `phone: Save all hands the six photos to the share sheet (${sh.slice(0, 2).join(', ')} …)`);
    // the tap used up while the photos were made: a button of its own
    await ph.evaluate(() => { window.__shareRefuse = 1; });
    await ph.locator('.bs-card').first().getByRole('button', { name: 'Save' }).click();
    const again = ph.getByRole('button', { name: 'Share the photo' });
    await again.waitFor({ state: 'visible', timeout: 60000 });
    await again.click();
    await ph.waitForFunction(() => window.__shared.length === 2, null, { timeout: 30000 });
    const one = await ph.evaluate(() => window.__shared[1]);
    ok(one.length === 1 && /^group-0m02\.\ds\.jpg:image\/jpeg/.test(one[0]), `phone: where the browser asks for a tap of its own, "Share the photo" (${one[0]})`);
    ok(!ph.errors.length, `phone: no page errors (${ph.errors.join(' | ')})`);
    await ph.close();
  }
};
