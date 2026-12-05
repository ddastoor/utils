// Lecture Video → Slides (#/lecture, PC only; potentials #85) end to end, on scripts/make-lecture-videos.py's videos (tests/fixtures/lecture:
// a lecture with the speaker in a corner, a slide built up in three steps, a fade, a pointer, a slide shown again; a meeting's layout with the
// speaker in a band and black bars; 4 : 3 dark slides with the camera cutting away; a talking head — truth.json says which slide is shown
// when, slides/<id>.png each slide as drawn): nothing of the engines before a video; every slide found once with its times; each slide's
// picture the slide it should be, at the video's full size, cut to the slides; its text read; the PDF read back by MuPDF (a page a slide,
// each page's text the slide's, a bookmark a slide), the .txt and the .zip; Keep; the choices (build-ups, a slide shown again) found again
// without reading the video again; the camera's stretch said; a talking head and a file that is no video said; Stop; a slide's time plays
// the video from there; leaving the tab; WCAG 2.2 A / AA in both themes; the phone (PC only).
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { unzipSync } from 'fflate';
import { execFileSync, spawnSync } from '../lib/child.mjs';
import { readPng } from '../lib/png.mjs';
import { pdfInfo } from '../lib/pdfcheck.mjs';
import { pcOnlyOnPhone } from './_pconly.mjs';
const AXE = readFileSync(new URL('../../node_modules/axe-core/axe.min.js', import.meta.url), 'utf8');
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa'];
const FX = (n) => fileURLToPath(new URL(`../fixtures/lecture/${n}`, import.meta.url));
const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

export default async (ctx) => {
  const { base, page: newPage, ok, download, released, tmp, info: say } = ctx;
  const truth = JSON.parse(readFileSync(FX('truth.json'), 'utf8'));
  const native = spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' }).status === 0;
  if (!native) say?.('the native ffmpeg is not installed: the slides\' pictures are not compared with the slides as drawn');
  const page = await newPage({ viewport: { width: 1366, height: 900 } });
  const asked = [];
  page.on('request', (r) => asked.push(r.url().replace(/^.*\//, '')));
  await page.goto(`${base}#/lecture`);
  await page.waitForSelector('input[type=file]', { state: 'attached' });
  await page.waitForTimeout(500);
  const engines = asked.filter((u) => /imgproc[^/]*\.wasm|tesseract|mupdf|\.traineddata/i.test(u));
  ok(!engines.length, `nothing of the engines (imgproc, Tesseract, MuPDF) is fetched before a video (${engines.join(', ')})`);

  // ---------------------------------------------------------------- helpers
  const data = (pg) => pg.evaluate(() => ({ ...document.querySelector('.lec-work')?.dataset }));
  const ready = async (pg) => +((await data(pg)).ready || 0);
  const status = (pg) => pg.locator('.lec-status').innerText();
  /** a video chosen (or the choices changed: `act`); resolves once its slides were found, pictured and read */
  const settle = async (pg, act, what) => {
    const before = await ready(pg);
    await act();
    await pg.waitForFunction((b) => +(document.querySelector('.lec-work')?.dataset.ready || 0) > b, before, { timeout: 240000 })
      .catch(async (e) => { throw new Error(`${what}: no slides in 240 s — the tab says "${await pg.locator('.lec-work').innerText().catch(() => '?')}" (${e.message.split('\n')[0]})`); });
    await pg.waitForTimeout(150);
    return data(pg);
  };
  const open = (pg, f) => settle(pg, () => pg.locator('input[type=file]').first().setInputFiles(typeof f === 'string' ? FX(f) : f), typeof f === 'string' ? f : f.name);
  /** the cards as shown: number, times, built up, the picture's size and bytes, the text read, kept */
  const cardsOf = (pg) => pg.evaluate(async () => Promise.all([...document.querySelectorAll('.lec-slide')].map(async (el) => {
    const img = el.querySelector('img.lec-pic');
    let b64 = '';
    if (img) { const buf = new Uint8Array(await (await fetch(img.src)).arrayBuffer()); let s = ''; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000)); b64 = btoa(s); }
    return {
      n: +el.dataset.n, times: [...el.querySelectorAll('.lec-times .link-btn')].map((b) => b.textContent),
      steps: /built up in (\d+) steps/.exec(el.querySelector('.lec-times').textContent)?.[1] ?? '',
      w: img?.naturalWidth ?? 0, h: img?.naturalHeight ?? 0, jpeg: b64,
      text: el.querySelector('.lec-text pre')?.textContent ?? '', kept: !el.classList.contains('lec-off'),
    };
  })));
  const secs = (s) => s.split(':').reduce((a, x) => a * 60 + +x, 0);
  /** the slides as truth.json shows them, build-ups folded and a slide shown again joined (unless asked not to) */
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
  const pngs = Object.fromEntries(Object.keys(truth.text).map((id) => [id, readPng(readFileSync(FX(`slides/${id}.png`)))]));
  /** which slide a picture shows: the slide drawn nearest to it made 640 px wide (the speaker's corner left out); and how near */
  const which = (b64, skip) => {
    const p = join(tmp, `lec-${Date.now()}-${Math.random().toString(36).slice(2)}.jpg`);
    writeFileSync(p, Buffer.from(b64, 'base64'));
    const probe = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', p]).toString().trim().split(',').map(Number);
    const w = 640, h = Math.round((640 * probe[1]) / probe[0]);
    const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', p, '-vf', `scale=${w}:${h}`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1 << 26 });
    const score = (q) => { let d = 0, c = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { if (skip && x >= skip[0] && y >= skip[1] && x < skip[0] + skip[2] && y < skip[1] + skip[3]) continue; const i = y * w + x, k = q.channels === 3 ? i * 3 : i * 4; for (let ch = 0; ch < 3; ch++) d += Math.abs(raw[i * 3 + ch] - q.data[k + ch]); c += 3; } return d / c; };
    return Object.entries(pngs).filter(([, q]) => q.height === h).map(([id, q]) => [id, score(q)]).sort((a, b) => a[1] - b[1]);
  };
  const near = (got, want, eps) => got.length === want.length && got.every(([a, b], i) => Math.abs(a - want[i][0]) <= eps && Math.abs(b - want[i][1]) <= eps);
  /** every card held to the slides expected: the times, the picture, the text */
  const check = (cards, want, what, o) => {
    ok(cards.length === want.length, `${what}: ${want.length} slides found (${cards.length}: ${cards.map((c) => c.times.join(' & ')).join(', ')})`);
    want.forEach((w, i) => {
      const c = cards[i];
      if (!c) return;
      const sh = c.times.map((x) => x.split(' – ').map(secs));
      ok(near(sh, w.shown, 1), `${what}: slide ${i + 1} (${w.id}) shown ${c.times.join(', ')} as ${JSON.stringify(w.shown)}`);
      ok(c.w === o.w && c.h === o.h, `${what}: slide ${i + 1}'s picture is the slides' area at full size (${c.w} × ${c.h}, want ${o.w} × ${o.h})`);
      if (native && c.jpeg) {
        const [[best, d], [next, d2]] = which(c.jpeg, o.skip);
        ok(best === w.id && d < 8, `${what}: slide ${i + 1}'s picture is ${w.id} (nearest ${best} at ${d.toFixed(2)}, next ${next} at ${d2.toFixed(2)})`);
      }
      if (o.read !== false) {
        const words = truth.text[w.id].join(' ').split(/\s+/).map(norm).filter((x) => x.length > 2), got = ` ${norm(c.text)} `;
        const found = words.filter((x) => got.includes(` ${x} `)).length;
        ok(found >= 0.85 * words.length && got.includes(` ${norm(truth.text[w.id][0])} `), `${what}: slide ${i + 1}'s text read (${found} of ${words.length} words; the title "${truth.text[w.id][0]}") — "${c.text.replace(/\s+/g, ' ').slice(0, 80)}"`);
      }
    });
  };

  // ---------------------------------------------------------------- the lecture
  const T = truth['lecture.mp4'], pip = T.speaker.map((v) => v / 2);
  const t0 = Date.now();
  const d1 = await open(page, 'lecture.mp4');
  say?.(`the lecture (70 s) looked at, pictured and read in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  ok(d1.looked === '140', `the video looked at twice a second (${d1.looked} frames)`);
  const c1 = await cardsOf(page);
  check(c1, expected(T), 'lecture', { w: 1280, h: 720, skip: pip });
  ok(c1[1]?.steps === '3', `the slide built up in three steps is one slide, said ("${c1[1]?.steps}")`);
  ok(/6 slides found in 1:10 of video · 2 build-up steps folded into their slides · 1 slide shown again, kept once · the speaker’s picture left out/.test(await page.locator('.lec-summary').innerText()), `what was found is said: "${await page.locator('.lec-summary').innerText()}"`);
  const asked2 = asked.filter((u) => /mupdf/i.test(u));
  ok(!asked2.length, 'MuPDF is fetched only with the PDF');

  // the PDF: a page a slide (960 pt wide), each page's text the slide's, a bookmark a slide
  {
    const p = await download(page, () => page.getByRole('button', { name: 'Save PDF' }).click());
    const info = await pdfInfo(p);
    ok(info.pages === 6 && info.list.every((x) => x.w === 960 && x.h === 540), `the PDF: 6 pages of 960 × 540 pt (${info.pages}: ${info.list.map((x) => `${x.w}×${x.h}`).join(', ')})`);
    const want = expected(T);
    want.forEach((w, i) => {
      const text = ` ${norm(info.list[i]?.text || '')} `;
      ok(text.includes(` ${norm(truth.text[w.id][0])} `) && truth.text[w.id].slice(1).every((l) => text.includes(` ${norm(l).split(' ').slice(-2).join(' ')} `)), `the PDF's page ${i + 1} can be searched for its slide's words ("${truth.text[w.id][0]}") — "${(info.list[i]?.text || '').replace(/\s+/g, ' ').slice(0, 70)}"`);
    });
    const m = await import('mupdf');
    const doc = m.Document.openDocument(readFileSync(p), 'application/pdf');
    const ol = doc.loadOutline() || [];
    ok(ol.length === 6 && /^Slide 1 · 0:00 — Introduction to Photosynthesis$/.test(ol[0].title) && /^Slide 3 · 0:2[23] — The light reactions$/.test(ol[2].title) && ol.every((x, i) => doc.resolveLink(x.uri) === i),
      `a bookmark a slide, to its page (${ol.map((x) => x.title).join(' | ')})`);
    ok(/Lecture/i.test(doc.getMetaData('info:Title') || '') && /lecture-slides\.pdf$/.test(p), `the PDF named after the video (${p.replace(/^.*[\\/]/, '')}, "${doc.getMetaData('info:Title')}")`);
  }
  // the text and the pictures
  {
    const p = await download(page, () => page.getByRole('button', { name: 'Save text (.txt)' }).click());
    const txt = readFileSync(p, 'utf8');
    ok(/^lecture — 6 slides\r\n\r\nSlide 1 · 0:00 – 0:08\r\nIntroduction to Photosynthesis/.test(txt) && /Slide 3 · 0:2[23] – 0:32, 0:56 – 1:02\r\nThe light reactions/.test(txt) && txt.includes('\r\n') && !/[^\r]\n/.test(txt),
      `the text: each slide's times and words, Windows line ends — "${txt.slice(0, 90).replace(/\r\n/g, '⏎')}…"`);
    const z = unzipSync(readFileSync(await download(page, () => page.getByRole('button', { name: 'Save pictures (.zip)' }).click())));
    const names = Object.keys(z).sort();
    ok(names.length === 6 && names[0] === 'lecture-slide-01.jpg' && names[5] === 'lecture-slide-06.jpg' && names.every((n) => z[n][0] === 0xff && z[n][1] === 0xd8), `the pictures: 6 JPEGs, numbered (${names.join(', ')})`);
  }
  // Keep: a slide unticked is left out of all three
  {
    await page.locator('.lec-slide[data-n="6"] .lec-keep input').uncheck();
    const info = await pdfInfo(await download(page, () => page.getByRole('button', { name: 'Save PDF' }).click()));
    const txt = readFileSync(await download(page, () => page.getByRole('button', { name: 'Save text (.txt)' }).click()), 'utf8');
    ok(info.pages === 5 && !/Questions\?/.test(info.list.map((x) => x.text).join(' ')) && /— 5 slides/.test(txt) && !/Slide 6/.test(txt), `a slide not kept is left out (PDF ${info.pages} pages; the text without slide 6)`);
    await page.locator('.lec-slide[data-n="6"] .lec-keep input').check();
  }
  // a slide's time plays the video from there
  {
    await page.locator('.lec-slide[data-n="4"] .lec-times .link-btn').first().click();
    await page.waitForTimeout(400);
    const at = await page.evaluate(() => document.querySelector('.lec-video').currentTime);
    ok(at >= 31.5 && at < 34, `a slide's time plays the video from there (${at.toFixed(2)} s for 0:32)`);
    await page.evaluate(() => document.querySelector('.lec-video').pause());
  }
  // the choices: found again from what was looked at — the video is not read again, the pictures and texts not made again
  {
    const before = asked.length;
    const dB = await settle(page, () => page.getByText('A slide that builds up', { exact: false }).click(), 'build-ups kept');
    const cB = await cardsOf(page);
    check(cB, expected(T, { builds: false }), 'build-ups kept', { w: 1280, h: 720, skip: pip });
    ok(dB.looked === '140', 'the choices: the video not looked at again');
    const dR = await settle(page, () => page.getByText('A slide shown again', { exact: false }).click(), 'a slide shown again kept');
    void dR;
    const cR = await cardsOf(page);
    ok(cR.length === 9 && cR.every((c) => c.times.length === 1), `a slide shown again kept where it is shown again: 9 slides, each shown once (${cR.length})`);
    await settle(page, () => page.getByText('A slide that builds up', { exact: false }).click(), 'build-ups folded again');
    await settle(page, () => page.getByText('A slide shown again', { exact: false }).click(), 'a slide shown again joined again');
    const cBack = await cardsOf(page);
    ok(cBack.length === 6, `both choices back: the 6 slides again (${cBack.length})`);
    const newReads = asked.slice(before).filter((u) => /\.traineddata|tesseract-core/i.test(u));
    ok(!newReads.length, 'the choices: no text engine fetched again');
  }

  // ---------------------------------------------------------------- a meeting's layout; the camera cutting away; dark slides
  {
    await open(page, 'sidecam.mp4');
    check(await cardsOf(page), expected(truth['sidecam.mp4']), 'side camera', { w: 960, h: 540 });
    ok(/black bars or the speaker’s band round the slides left out/.test(await page.locator('.lec-summary').innerText()), 'side camera: the bars and the band said');
  }
  {
    await open(page, 'cutaway.mp4');
    check(await cardsOf(page), expected(truth['cutaway.mp4']), 'cutaway (dark slides)', { w: 960, h: 720 });
    const n = await page.locator('.lec-work .note').innerText().catch(() => '');
    ok(/0:08 – 0:18: the picture kept changing — a camera, a film or a demonstration, not slides/.test(n), `the camera's stretch said: "${n}"`);
  }
  // ---------------------------------------------------------------- what is no lecture
  {
    await open(page, 'talking.mp4');
    ok(/The whole picture keeps changing — a camera or a film, not slides/.test(await status(page)) && !(await page.locator('.lec-slide').count()), `a talking head: no slides, said ("${await status(page)}")`);
    await page.locator('input[type=file]').first().setInputFiles({ name: 'notes.mp4', mimeType: 'video/mp4', buffer: Buffer.from('this is no video at all') });
    await page.waitForFunction(() => /no video|could not/i.test(document.querySelector('.lec-status')?.textContent || ''), null, { timeout: 30000 });
    ok(/no video this browser can read/.test(await status(page)), `a file that is no video: said ("${await status(page)}")`);
  }
  // ---------------------------------------------------------------- Stop
  {
    const pg = await newPage({ viewport: { width: 1366, height: 900 } });
    await pg.goto(`${base}#/lecture`);
    await pg.getByText('Read the slides’ text', { exact: false }).click();   // quicker: no text
    await pg.locator('input[type=file]').first().setInputFiles(FX('lecture.mp4'));
    await pg.waitForFunction(() => /Looking at the video: 0:(2[5-9]|[3-5]\d)/.test(document.querySelector('.lec-work')?.innerText || ''), null, { timeout: 120000 });
    await pg.getByRole('button', { name: 'Stop' }).click();
    await pg.waitForFunction(() => document.querySelector('.lec-work')?.dataset.ready, null, { timeout: 120000 });
    const cards = await cardsOf(pg), sum = await pg.locator('.lec-summary').innerText();
    const end = secs(/Stopped at (\d+:\d{2}(?::\d{2})?)/.exec(sum)?.[1] || '0');
    ok(cards.length >= 3 && cards.length < 6 && end >= 20 && end < 60 && cards.every((c) => !c.text), `Stop: the slides up to there (${cards.length}, stopped at ${end} s — "${sum}"), no text read`);
    const left = await released(pg, 'lecture');
    ok(!left.length, `leaving the tab lets the video and the slides' pictures go (${left.length} kept)`);
    await pg.close();
  }
  // ---------------------------------------------------------------- WCAG 2.2 A / AA, both themes (a page of each: no colours caught mid-change)
  for (const scheme of ['light', 'dark']) {
    const pg = scheme === 'light' ? page : await newPage({ viewport: { width: 1366, height: 900 }, colorScheme: 'dark' });
    if (scheme === 'dark') await pg.goto(`${base}#/lecture`);
    await open(pg, 'lecture.mp4');
    await pg.evaluate(AXE);
    const r = await pg.evaluate((tags) => window.axe.run(document, { runOnly: { type: 'tag', values: tags } }), TAGS);
    ok(!r.violations.length, `WCAG 2.2 A / AA (${scheme}): ${r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(', ')}`).join('; ') || 'no violation'}`);
    if (pg !== page) await pg.close();
  }
  ok(!page.errors.length, `no page errors (${page.errors.join(' | ')})`);
  await pcOnlyOnPhone(ctx, 'lecture');
};
