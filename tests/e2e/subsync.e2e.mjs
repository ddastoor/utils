// Subtitle Sync (#/subsync; potentials #64) end to end, on scripts/make-subsync-fixtures.py's material (tests/fixtures/subsync: three minutes of
// LibriSpeech readings as an "episode" with its subtitles in five formats; the same subtitles 4.25 s late, at PAL speed, 3.1 s early in
// Windows-1252 with CRLF, in UTF-16; a French translation that is in time; the episode's sound with an 18-s advert put in — truth.json says
// where every line belongs). Each file the tab saves is read back here by our own reader of each format, held to the truth, and every byte
// but the times held to the file chosen:
//   · nothing of the engines before a file; the subtitles read (format, encoding, lines, dialogue);
//   · by the video's speech — late (one shift), PAL speed (the stretch found; and without "frame-rate changes"), early in Windows-1252 with
//     CRLF, UTF-16, the episode with an advert (one shift does not fit; with "cuts" two parts, each where it belongs); the file named after
//     the video; the lines before and after as saved; fine-tuning; the preview's track at the new and the old times; the timeline seeks;
//     the sound decoded whole (as where a browser cannot decode it in pieces); Stop;
//   · by other subtitles — exact against subtitles in time, the PAL file stretched;
//   · by hand — a shift (typed, the buttons, a time typed, before 0:00 held at 0:00), two lines (the player's time), a frame rate;
//   · WebVTT, ASS, SBV and MicroDVD moved by hand, each written in its own form; a MicroDVD without its frame rate;
//   · files that are no subtitles, no media, no sound; subtitles without dialogue; leaving the tab; WCAG 2.2 A / AA in both themes; the phone.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, basename, isAbsolute } from 'node:path';
const AXE = readFileSync(new URL('../../node_modules/axe-core/axe.min.js', import.meta.url), 'utf8');
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa'];
const FX = (n) => fileURLToPath(new URL(`../fixtures/subsync/${n}`, import.meta.url));
const MEDIA = (n) => fileURLToPath(new URL(`../fixtures/media/${n}`, import.meta.url));

// ---------------------------------------------------------------- our own reading of each format (independent of the engine)
const hms = (h, m, s, f) => (+h || 0) * 3600 + +m * 60 + +s + +(`0.${f}`);
const RX = {
  srt: /(\d+):(\d{2}):(\d{2})[,.](\d+)[ \t]*-->[ \t]*(\d+):(\d{2}):(\d{2})[,.](\d+)/g,
  vtt: /(?:(\d+):)?(\d{2}):(\d{2})\.(\d+)[ \t]+-->[ \t]+(?:(\d+):)?(\d{2}):(\d{2})\.(\d+)/g,
  sbv: /^(\d+):(\d{2}):(\d{2})\.(\d+),(\d+):(\d{2}):(\d{2})\.(\d+)/gm,
  ass: /^(?:Dialogue|Comment):[^,]*,(\d+):(\d{2}):(\d{2})\.(\d+),(\d+):(\d{2}):(\d{2})\.(\d+),/gm,
  sub: /^\{(\d+)\}\{(\d+)\}(?![\d.]+\r?$)/gm, // not the {1}{1}23.976 line that gives the frame rate
};
/** the times of a file's cues in order: [start, end] in seconds (MicroDVD: [start, end, frame, frame] at `fps`) */
function timesOf(fmt, text, fps = 23.976) {
  const out = [];
  for (const m of text.matchAll(RX[fmt])) out.push(fmt === 'sub' ? [+m[1] / fps, +m[2] / fps, +m[1], +m[2]] : [hms(m[1], m[2], m[3], m[4]), hms(m[5], m[6], m[7], m[8])]);
  return out;
}
/** the file with its times taken out: what must not change */
const stripTimes = (fmt, text) => text.replace(RX[fmt], 'T');
/** a file's text, byte for byte (Latin-1 keeps every byte; UTF-16 by its mark) */
const textOf = (buf) => (buf[0] === 0xff && buf[1] === 0xfe ? buf.subarray(2).toString('utf16le') : buf.toString('latin1'));
/** a time as the tab shows it: 1:02:03.500, 0:13.308, −0:04.250 */
const secsOf = (s) => { const neg = /^[−-]/.test(s); const v = s.replace(/^[−-]/, '').split(':').reduce((a, x) => a * 60 + +x, 0); return neg ? -v : v; };

export default async (ctx) => {
  const { base, page: newPage, ok, download, released, tmp, devices } = ctx;
  const truth = JSON.parse(readFileSync(FX('truth.json'), 'utf8'));
  const C = truth.cues; // where every cue of the episode belongs
  const lastDia = C.map((c, i) => [c, i]).filter(([c]) => c.speech).pop()[1];
  const orig = (n) => readFileSync(FX(n));

  // ---------------------------------------------------------------- helpers
  const drop = (pg, label) => pg.locator('.drop', { hasText: label }).locator('input[type=file]');
  const subsIn = (pg) => drop(pg, 'Choose the subtitles');
  const mediaIn = (pg) => drop(pg, 'Choose the video — or its sound');
  const refIn = (pg) => drop(pg, 'Choose subtitles that are in time');
  const count = (pg, k) => pg.evaluate((k) => +(document.querySelector(`[data-${k}]`)?.dataset[k] || 0), k);
  /** do something, and wait until the tab has read the subtitles (`read`), heard the sound (`heard`) or lined them up (`aligned`) again */
  const after = async (pg, k, act, what, timeout = 120000) => {
    const before = await count(pg, k);
    await act();
    await pg.waitForFunction(([k, b]) => +(document.querySelector(`[data-${k}]`)?.dataset[k] || 0) > b, [k, before], { timeout })
      .catch(async (e) => { throw new Error(`${what}: not ${k} in ${timeout / 1000} s — the tab says "${(await pg.locator('.tool-body').innerText().catch(() => '?')).slice(0, 400)}" (${e.message.split('\n')[0]})`); });
    await pg.waitForTimeout(60);
  };
  const subsFile = (pg, f, wait = 'read') => after(pg, wait, () => subsIn(pg).setInputFiles(isAbsolute(f) ? f : FX(f)), basename(f));
  const mediaFile = (pg, f) => after(pg, 'aligned', () => mediaIn(pg).setInputFiles(f), basename(f));
  const summary = (pg) => pg.locator('.ss-summary').innerText();
  const subInfo = (pg) => pg.locator('.ss-info').first().innerText();
  const mode = (pg, name) => pg.getByRole('radio', { name, exact: true }).click();
  const save = async (pg) => {
    const p = await download(pg, () => pg.getByRole('button', { name: 'Download the subtitles' }).click());
    const buf = readFileSync(p);
    return { name: basename(p).replace(/^\d+-/, ''), buf, text: textOf(buf) };
  };
  /** how far each line of dialogue is from where it belongs (`shift(i)` more for cue i) */
  const fit = (times, shift = () => 0) => {
    let worst = 0, sum = 0, n = 0;
    C.forEach((c, i) => { if (!c.speech || !times[i]) return; const d = Math.abs(times[i][0] - c.start - shift(i)); worst = Math.max(worst, d); sum += d; n++; });
    return { worst, mean: sum / n, n, words: `worst ${(worst * 1000).toFixed(0)} ms, ${(sum / n * 1000).toFixed(0)} ms on average` };
  };
  const ms = (x) => `${(x * 1000).toFixed(0)} ms`;
  /** the preview's track: its cues as the browser read them */
  const trackCues = (pg) => pg.evaluate(async () => {
    for (let i = 0; i < 60; i++) {
      const tr = document.querySelector('.ss-player track');
      const cues = tr?.track?.cues;
      if (cues && cues.length) return { label: tr.label, cues: [...cues].map((c) => [c.startTime, c.endTime, c.text]) };
      await new Promise((r) => setTimeout(r, 100));
    }
    return { label: '', cues: [] };
  });

  const page = await newPage({ viewport: { width: 1366, height: 900 } });
  const asked = [];
  page.on('request', (r) => asked.push(r.url()));
  await page.goto(`${base}#/subsync`);
  await page.getByText('Choose the subtitles').waitFor();
  await page.waitForTimeout(400);
  const early = asked.filter((u) => /\.wasm(\?|$)|worker/i.test(u));
  ok(!early.length, `nothing of the engines (subsync.wasm, the worker, mediabunny) is fetched before a file (${early.map((u) => u.replace(/^.*\//, '')).join(', ')})`);

  // ---------------------------------------------------------------- late.srt by the video's speech
  const late = orig('late.srt').toString('latin1');
  const lateT = timesOf('srt', late);
  await subsFile(page, 'late.srt');
  let info = await subInfo(page);
  ok(/late\.srt — SubRip · UTF-8 · 28 lines \(24 of dialogue\) · 0:04\.850 – 3:16\.923/.test(info), `the subtitles read: format, encoding, lines, dialogue and span ("${info}")`);
  ok(await page.getByRole('button', { name: 'Download the subtitles' }).isHidden(), 'nothing to download before the subtitles are lined up');
  const t0 = Date.now();
  await mediaFile(page, FX('episode.mp4'));
  const took = Date.now() - t0;
  const heardText = await page.locator('[data-heard]').innerText();
  ok(/^episode\.mp4 — 3:16 of sound heard, speech in 2:\d\d of it\.$/.test(heardText), `the video's sound heard: "${heardText}" (${(took / 1000).toFixed(1)} s)`);
  let sum = await summary(page);
  let m = /Lined up with the video’s speech: moved (\d+\.\d+) s earlier\./.exec(sum);
  let pc = /(\d+) % of the dialogue’s time now falls on speech \(as they were: (\d+) %\)/.exec(sum);
  ok(m && Math.abs(+m[1] - 4.25) < 0.1 && !/stretched/.test(sum), `late.srt: "${sum.split('\n')[0]}" (it is 4.25 s late)`);
  ok(pc && +pc[1] >= +pc[2] + 15 && +pc[1] >= 75, `more of the dialogue on speech: ${pc?.[2]} % → ${pc?.[1]} %`);
  let d = await save(page);
  let got = timesOf('srt', d.text);
  let f = fit(got);
  ok(d.name === 'episode.srt', `saved as "${d.name}": named after the video, so that a player finds it`);
  ok(got.length === 28 && f.worst <= 0.25 && f.mean <= 0.1, `every line of dialogue where it belongs (${f.n} lines: ${f.words})`);
  ok(stripTimes('srt', d.text) === stripTimes('srt', late), 'nothing but the times changed (numbers, text, italics, blank lines byte for byte)');
  const shifts = got.map((t, i) => t[0] - lateT[i][0]);
  ok(Math.max(...shifts) - Math.min(...shifts) <= 0.0011 && got.every((t, i) => Math.abs((t[1] - t[0]) - (lateT[i][1] - lateT[i][0])) <= 0.0011), `one move for every line, every line as long as it was (shifts ${ms(Math.min(...shifts))} … ${ms(Math.max(...shifts))})`);
  const firstSaved = got;
  // the lines, before and after, as saved
  const rows = await page.locator('.ss-scroll tbody tr').evaluateAll((rs) => rs.map((r) => [...r.cells].map((c) => c.textContent)));
  ok(rows.length === 28 && rows.every((r, i) => Math.abs(secsOf(r[1]) - lateT[i][0]) < 0.0006 && Math.abs(secsOf(r[2]) - got[i][0]) < 0.0006), `the table: each line's time as it was and as saved (${rows[1]?.slice(0, 3).join(' · ')})`);
  ok(rows[1][3] === 'Mister quilter is the apostle of the / middle classes and we are glad to welcome his gospel.', `the table's text without its markup ("${rows[1][3]}")`);
  // fine-tuning
  await page.getByRole('button', { name: '+0.1 s' }).click();
  await page.getByRole('button', { name: '+0.1 s' }).click();
  sum = await summary(page);
  ok(/And 0\.2 s later on top\./.test(sum), `fine-tuned: "${sum.split('\n').pop()}"`);
  d = await save(page);
  got = timesOf('srt', d.text);
  ok(got.every((t, i) => Math.abs(t[0] - firstSaved[i][0] - 0.2) <= 0.0011), 'every line 0.2 s later than before in the file');
  await page.getByRole('button', { name: 'Reset' }).click();
  ok(!/on top/.test(await summary(page)), 'Reset takes the fine-tuning back');
  // the preview: the video with the subtitles as a track
  let tr = await trackCues(page);
  ok(tr.label === 'The new timing' && tr.cues.length === 28 && tr.cues.every((c, i) => Math.abs(c[0] - firstSaved[i][0]) < 0.0006), `the preview's track at the new times (${tr.cues.length} cues, the first of dialogue at ${tr.cues[1]?.[0]})`);
  ok(tr.cues[1]?.[2] === 'Mister quilter is the apostle of the\nmiddle classes and we are glad to welcome his gospel.', 'its text without markup, its lines kept');
  await page.getByRole('radio', { name: 'As they were' }).click();
  tr = await trackCues(page);
  ok(tr.label === 'As they were' && tr.cues.every((c, i) => Math.abs(c[0] - lateT[i][0]) < 0.0006), 'and at the old times when asked');
  await page.getByRole('radio', { name: 'The new timing' }).click();
  // the timeline: a click plays the video from there
  const cv = page.locator('canvas.ss-timeline');
  const total = +(await cv.getAttribute('data-total'));
  const box = await cv.boundingBox();
  await cv.click({ position: { x: box.width * 0.5, y: box.height / 2 } });
  const ct = await page.evaluate(() => { const p = document.querySelector('.ss-player'); const t = p.currentTime; p.pause(); return t; });
  ok(Math.abs(ct - total / 2) < 1.5 && total > 190, `a click in the middle of the timeline (0 – ${total.toFixed(0)} s) plays from ${ct.toFixed(1)} s`);

  // ---------------------------------------------------------------- PAL speed
  const pal = orig('pal.srt').toString('latin1');
  const palT = timesOf('srt', pal);
  await subsFile(page, 'pal.srt', 'aligned');
  sum = await summary(page);
  ok(/Lined up with the video’s speech: moved \d+(\.\d+)? s (earlier|later) and stretched 23\.976 → 25 fps\./.test(sum), `pal.srt: the stretch found ("${sum.split('\n')[0]}")`);
  const withFps = +/(\d+) % of the dialogue/.exec(sum)[1];
  d = await save(page);
  got = timesOf('srt', d.text);
  f = fit(got);
  ok(d.name === 'episode.srt' && got.length === 28 && f.worst <= 0.25 && f.mean <= 0.1, `pal.srt lined up: ${f.words}`);
  ok(stripTimes('srt', d.text) === stripTimes('srt', pal), 'nothing but the times changed');
  await after(page, 'aligned', () => page.locator('label.switch', { hasText: 'Try frame-rate changes too' }).click(), 'frame-rate changes off');
  sum = await summary(page);
  const noFps = +/(\d+) % of the dialogue/.exec(sum)[1];
  ok(!/stretched/.test(sum) && noFps < withFps - 5, `without frame-rate changes: one shift only, a worse fit (${noFps} % against ${withFps} %)`);
  await after(page, 'aligned', () => page.locator('label.switch', { hasText: 'Try frame-rate changes too' }).click(), 'frame-rate changes on');

  // ---------------------------------------------------------------- Windows-1252 with CRLF, 3.1 s early
  const early1252 = orig('early-cp1252.srt');
  await subsFile(page, 'early-cp1252.srt', 'aligned');
  info = await subInfo(page);
  ok(/SubRip · Windows-1252 · 28 lines/.test(info), `its encoding read ("${info}")`);
  ok(/moved 3\.\d+ s later\./.test(await summary(page)), `early-cp1252.srt: "${(await summary(page)).split('\n')[0]}" (it is 3.1 s early)`);
  d = await save(page);
  got = timesOf('srt', d.text);
  f = fit(got);
  ok(got.length === 28 && f.worst <= 0.25 && f.mean <= 0.1, `lined up: ${f.words}`);
  ok(stripTimes('srt', d.text) === stripTimes('srt', early1252.toString('latin1')) && d.buf.includes(Buffer.from([0x0d, 0x0a])) && (d.text.match(/\r\n/g) || []).length === (early1252.toString('latin1').match(/\r\n/g) || []).length,
    'saved in Windows-1252 with its CRLF line ends, every byte but the times as it was (its accented letters single bytes)');

  // ---------------------------------------------------------------- UTF-16
  const u16 = orig('utf16.srt');
  await subsFile(page, 'utf16.srt', 'aligned');
  ok(/SubRip · UTF-16 LE · 28 lines/.test(await subInfo(page)), `UTF-16 read ("${await subInfo(page)}")`);
  d = await save(page);
  got = timesOf('srt', d.text);
  f = fit(got);
  ok(d.buf[0] === 0xff && d.buf[1] === 0xfe && stripTimes('srt', d.text) === stripTimes('srt', textOf(u16)), 'saved as UTF-16 LE with its mark, nothing else changed');
  ok(got.length === 28 && f.worst <= 0.25 && f.mean <= 0.1, `lined up (1.5 s late): ${f.words}`);

  // ---------------------------------------------------------------- the episode with an advert: the cuts
  const ep = orig('episode.srt').toString('latin1');
  await subsFile(page, 'episode.srt', 'aligned');
  sum = await summary(page);
  ok(/Lined up with the video’s speech: not moved — they were in time already\./.test(sum) || /moved 0\.0\d s/.test(sum), `episode.srt on its own video: "${sum.split('\n')[0]}"`);
  await mediaFile(page, FX('episode-cut.m4a'));
  sum = await summary(page);
  ok(/The fit is better in parts \(\d+ %\)/.test(sum), `one shift cannot fit a video with an advert: the tab says so ("${sum.split('\n').slice(-1)[0]}")`);
  await page.locator('label.switch', { hasText: 'The video has cuts or adverts' }).click();
  sum = await summary(page);
  const parts = await page.locator('.ss-segs li').allInnerTexts();
  const p2 = /^Lines 17–28: moved (\d+(?:\.\d+)?) s later$/.exec(parts[1] || '');
  ok(/Lined up with the video’s speech in 2 parts:/.test(sum) && parts.length === 2 && /^Lines 1–16: (not moved|moved 0\.\d+ s (earlier|later))$/.test(parts[0]) && p2 && Math.abs(+p2[1] - truth.cut.shift) < 0.2,
    `with "cuts": two parts — ${parts.join('; ')} (the advert: ${truth.cut.shift} s from line ${truth.cut.firstCueAfter + 1})`);
  d = await save(page);
  got = timesOf('srt', d.text);
  f = fit(got, (i) => (i >= truth.cut.firstCueAfter ? truth.cut.shift : 0));
  ok(d.name === 'episode-cut.srt' && got.length === 28 && f.worst <= 0.25 && f.mean <= 0.1, `"${d.name}": the lines before the advert where they were, those after it ${truth.cut.shift} s later (${f.words})`);
  // a sound: the line being said is written under the player
  ok(await page.locator('.ss-player').evaluate((p) => p.classList.contains('ss-audio')), 'a sound file: the player as a sound player');
  await page.evaluate((t) => { const p = document.querySelector('.ss-player'); p.currentTime = t; }, C[1].start + 1);
  await page.waitForFunction(() => document.querySelector('.ss-now')?.textContent, null, { timeout: 10000 }).catch(() => {});
  const nowText = await page.locator('.ss-now').textContent();
  ok(nowText === 'Mister quilter is the apostle of the / middle classes and we are glad to welcome his gospel.', `the line at the player's time written under it ("${nowText}")`);
  await page.locator('label.switch', { hasText: 'The video has cuts or adverts' }).click();

  // ---------------------------------------------------------------- by other subtitles
  await mode(page, 'By other subtitles');
  await subsFile(page, 'late.srt');
  await after(page, 'aligned', () => refIn(page).setInputFiles(FX('fr.srt')), 'fr.srt');
  sum = await summary(page);
  ok(/Lined up with the other subtitles: moved 4\.25 s earlier\./.test(sum) && /100 % of the dialogue’s time now falls on their lines/.test(sum), `late.srt against French subtitles in time: "${sum.split('\n').slice(0, 2).join(' / ')}"`);
  d = await save(page);
  got = timesOf('srt', d.text);
  f = fit(got);
  ok(d.name === 'late-synced.srt' && f.worst <= 0.0011, `"${d.name}": every line exactly where it belongs (${f.words})`);
  await subsFile(page, 'pal.srt', 'aligned');
  sum = await summary(page);
  d = await save(page);
  got = timesOf('srt', d.text);
  f = fit(got);
  ok(/stretched/.test(sum) && f.worst <= 0.25 && f.mean <= 0.1, `pal.srt against them: "${sum.split('\n')[0]}" (${f.words})`);

  // ---------------------------------------------------------------- by hand: a shift
  await mode(page, 'By hand');
  ok(!(await page.locator('[data-aligned]').innerText()), 'by hand: nothing is lined up automatically, and nothing is said about it');
  await subsFile(page, 'late.srt');
  sum = await summary(page);
  ok(/Not moved yet: type how far, or use the buttons\./.test(sum), `by hand, before a shift: "${sum}"`);
  const shiftBox = page.getByLabel('Move every line by (seconds; a minus for earlier)');
  await shiftBox.fill('-4.25');
  sum = await summary(page);
  ok(/Every line moved 4\.25 s earlier\./.test(sum), `a shift typed: "${sum}"`);
  d = await save(page);
  got = timesOf('srt', d.text);
  ok(d.name === 'late-synced.srt' && got.every((t, i) => Math.abs(t[0] - lateT[i][0] + 4.25) < 0.0006 && Math.abs(t[1] - lateT[i][1] + 4.25) < 0.0006) && fit(got).worst <= 0.0011, 'every time 4.25 s earlier — where it belongs');
  await page.getByRole('button', { name: '+1 s' }).click();
  ok(await shiftBox.inputValue() === '-3.25' && (await page.locator('#ss-shift-words').innerText()) === '3.25 s earlier', `the buttons move it on (${await shiftBox.inputValue()}: ${await page.locator('#ss-shift-words').innerText()})`);
  await shiftBox.fill('abc');
  ok(/Type seconds/.test(await page.locator('#ss-shift-words').innerText()), 'what is no time is said');
  await shiftBox.fill('1:02.5');
  ok((await page.locator('#ss-shift-words').innerText()) === '1:02.500 later', 'a time typed as m:ss.s');
  await shiftBox.fill('-5');
  d = await save(page);
  got = timesOf('srt', d.text);
  ok(got[0][0] === 0 && Math.abs(got[0][1] - (lateT[0][1] - 5)) < 0.0006 && /^1 time would come before 0:00 — written as 0:00\.$/.test(await page.locator('.ss-clamp').innerText()),
    'a time that would come before 0:00 is written as 0:00, and said');

  // ---------------------------------------------------------------- by hand: two lines
  await page.getByRole('radio', { name: 'By two lines' }).click();
  await subsFile(page, 'pal.srt');
  const l1 = +(await page.getByLabel('Line 1: its number').inputValue()), l2 = +(await page.getByLabel('Line 2: its number').inputValue());
  ok(l1 === 2 && l2 === lastDia + 1, `the two lines start as the first and the last line of dialogue (${l1}, ${l2})`);
  const clockOf = (t) => { const v = Math.round(t * 1000); return `${Math.floor(v / 60000)}:${String(Math.floor((v % 60000) / 1000)).padStart(2, '0')}.${String(v % 1000).padStart(3, '0')}`; };
  await page.getByLabel('Line 1: the time it should start at').fill(clockOf(C[l1 - 1].start));
  await page.getByLabel('Line 2: the time it should start at').fill(clockOf(C[l2 - 1].start));
  const words = await page.locator('.ss-points + .ss-words').innerText();
  ok(/^Line 2 moved \d+(\.\d+)? s (earlier|later), and the times stretched × 0\.959\d\d/.test(words), `the move in words: "${words}"`);
  d = await save(page);
  got = timesOf('srt', d.text);
  f = fit(got);
  ok(d.name === 'pal-synced.srt' && f.worst <= 0.003, `every line of the PAL file where it belongs from two lines' times (${f.words})`);
  await page.evaluate(() => { const p = document.querySelector('.ss-player'); p.currentTime = 20; });
  await page.waitForTimeout(200);
  await page.locator('.ss-point').first().getByRole('button', { name: 'Use the player’s time' }).click();
  ok(await page.getByLabel('Line 1: the time it should start at').inputValue() === '0:20.000', 'the player’s time taken for a line');

  // ---------------------------------------------------------------- by hand: a frame rate
  await page.getByRole('radio', { name: 'Frame rate' }).click();
  await page.locator('select[aria-label="Made for"]').selectOption('23.976');
  await page.locator('select[aria-label="The video plays at"]').selectOption('25');
  sum = await summary(page);
  ok(/Stretched from 23\.976 to 25 frames a second \(× 0\.95904\)\./.test(sum), `a frame rate: "${sum.split('\n')[0]}"`);
  d = await save(page);
  got = timesOf('srt', d.text);
  ok(got.every((t, i) => Math.abs(t[0] - Math.round(palT[i][0] * 23.976 / 25 * 1000) / 1000) < 0.0006), 'every time × 23.976 / 25, to the millisecond');

  // ---------------------------------------------------------------- every format moved by hand, written in its own form
  await page.getByRole('radio', { name: 'Move them all' }).click();
  for (const [file, fmt] of [['episode.vtt', 'vtt'], ['episode.ass', 'ass'], ['episode.sbv', 'sbv'], ['episode.sub', 'sub']]) {
    const src = orig(file).toString('latin1'), before = timesOf(fmt, src);
    await subsFile(page, file);
    await shiftBox.fill('2.5');
    d = await save(page);
    got = timesOf(fmt, d.text);
    const right = fmt === 'sub' ? got.every((t, i) => t[2] === Math.round((before[i][2] / 23.976 + 2.5) * 23.976) && t[3] === Math.round((before[i][3] / 23.976 + 2.5) * 23.976))
      : got.every((t, i) => Math.abs(t[0] - before[i][0] - 2.5) < 0.0006 && Math.abs(t[1] - before[i][1] - 2.5) < 0.0006);
    ok(d.name === `episode-synced.${fmt}` && got.length === before.length && got.length >= 28 && right && stripTimes(fmt, d.text) === stripTimes(fmt, src),
      `${file} moved 2.5 s: every time in its own form (${fmt === 'sub' ? 'frames' : fmt === 'ass' ? 'centiseconds' : 'milliseconds'}${fmt === 'vtt' ? ', the short form kept under an hour' : ''}), nothing else changed`);
  }
  // a MicroDVD file that does not say its frame rate
  const nofps = join(tmp, 'nofps.sub');
  writeFileSync(nofps, '{0}{25}Hello\n{50}{75}World\n');
  await subsFile(page, nofps);
  const fpsSel = page.locator('select[aria-label="The subtitles’ frame rate"]');
  ok(await fpsSel.isVisible() && /23\.976 frames a second · 2 lines/.test(await subInfo(page)), `a MicroDVD without its frame rate: asked for, read at 23.976 meanwhile ("${await subInfo(page)}")`);
  await after(page, 'read', () => fpsSel.selectOption('25'), 'MicroDVD at 25');
  ok(/25 frames a second · 2 lines \(2 of dialogue\) · 0:00\.000 – 0:03\.000/.test(await subInfo(page)), `read again at 25 ("${await subInfo(page)}")`);
  await shiftBox.fill('1');
  d = await save(page);
  ok(d.text === '{25}{50}Hello\n{75}{100}World\n', `moved 1 s at 25 frames a second: ${JSON.stringify(d.text)}`);

  // ---------------------------------------------------------------- what is not subtitles, media or speech
  const junk = join(tmp, 'notes.srt');
  writeFileSync(junk, 'Shopping list\nmilk\nbread\n');
  await subsFile(page, junk);
  const err = await page.locator('.ss-info .note').first().innerText().catch(() => '');
  ok(/^notes\.srt: /.test(err) && (await page.getByRole('button', { name: 'Download the subtitles' }).isHidden()), `a file that is no subtitles: said ("${err}")`);
  const music = join(tmp, 'music.srt');
  writeFileSync(music, '1\n00:00:01,000 --> 00:00:04,000\n[Music]\n\n2\n00:00:05,000 --> 00:00:09,000\n♪ ♪\n');
  await mode(page, 'By the video’s speech');
  await subsFile(page, music);
  ok(/Every line of these subtitles is a sound or music/.test(await subInfo(page)), 'subtitles without a line of dialogue: said, to move them by hand');
  await subsFile(page, 'late.srt', 'aligned');
  await after(page, 'heard', () => mediaIn(page).setInputFiles(FX('late.srt')), 'subtitles as the video');
  const noMedia = await page.locator('[data-heard]').innerText();
  ok(/^late\.srt: This file is no video or sound this browser can read/.test(noMedia), `a file that is no video or sound: said ("${noMedia}")`);
  await after(page, 'heard', () => mediaIn(page).setInputFiles(MEDIA('silent-320.mp4')), 'a video without sound');
  const silent = await page.locator('[data-heard]').innerText();
  ok(/^silent-320\.mp4: This file has no sound in it/.test(silent), `a video without sound: said ("${silent}")`);

  // ---------------------------------------------------------------- Stop: a long sound (the test clip 150 times: 25 minutes)
  {
    const wav = readFileSync(FX('clip16k.wav'));
    const at = wav.indexOf(Buffer.from('data')), body = wav.subarray(at + 8, at + 8 + wav.readUInt32LE(at + 4));
    const all = Buffer.concat(Array.from({ length: 150 }, () => body));
    const head = Buffer.from(wav.subarray(0, at + 8)); head.writeUInt32LE(36 + all.length, 4); head.writeUInt32LE(all.length, at + 4);
    const long = join(tmp, 'long-talk.wav');
    writeFileSync(long, Buffer.concat([head, all]));
    const before = await count(page, 'heard');
    await mediaIn(page).setInputFiles(long);
    await page.waitForFunction(() => /Listening for speech: [1-9]:\d\d of 25:00/.test(document.querySelector('.ss-progress')?.textContent || ''), null, { timeout: 60000 }).catch(() => {});
    await page.getByRole('button', { name: 'Stop' }).click();
    await page.waitForFunction((b) => +(document.querySelector('[data-heard]')?.dataset.heard || 0) > b, before, { timeout: 60000 });
    const st = await page.locator('[data-heard]').innerText();
    const stopAt = /stopped at (\d+):(\d\d):/.exec(st);
    ok(stopAt && +stopAt[1] * 60 + +stopAt[2] < 25 * 60 && await page.getByRole('button', { name: 'Stop' }).isHidden(), `Stop: the sound heard up to there ("${st}")`);
  }

  // ---------------------------------------------------------------- WCAG 2.2 A / AA (light) with a result shown
  await page.reload();
  await page.getByText('Choose the subtitles').waitFor();
  await subsFile(page, 'late.srt');
  await mediaFile(page, FX('episode.mp4'));
  await page.evaluate(AXE);
  let r = await page.evaluate((tags) => window.axe.run(document, { runOnly: { type: 'tag', values: tags } }), TAGS);
  ok(!r.violations.length, `WCAG 2.2 A / AA (light): ${r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(', ')}`).join('; ') || 'no violation'}`);
  // leaving the tab lets everything go
  const left = await released(page, 'subsync');
  const live = await page.evaluate(() => globalThis.__superutilsLive?.());
  ok(!left.length && live && live.workers === 0, `leaving the tab lets the video, the track and the worker go (${left.length} blob URLs kept, ${live?.workers} workers)`);
  ok(!page.errors.length, `no page errors (${page.errors.join(' | ')})`);

  // ---------------------------------------------------------------- the sound decoded whole (Safari's and Firefox's way here)
  {
    const pg = await newPage({ viewport: { width: 1366, height: 900 }, colorScheme: 'dark' });
    await pg.goto(`${base}#/subsync?decode=whole`);
    await pg.getByText('Choose the subtitles').waitFor();
    await subsFile(pg, 'late.srt');
    await mediaFile(pg, FX('episode.mp4'));
    const s2 = await summary(pg);
    const m2 = /moved (\d+\.\d+) s earlier/.exec(s2);
    ok(m2 && Math.abs(+m2[1] - +m[1]) <= 0.05 && /3:16 of sound heard/.test(await pg.locator('[data-heard]').innerText()), `the sound decoded whole by the page, heard and lined up alike: ${m2?.[1]} s against ${m[1]} s in pieces`);
    await pg.evaluate(AXE);
    r = await pg.evaluate((tags) => window.axe.run(document, { runOnly: { type: 'tag', values: tags } }), TAGS);
    ok(!r.violations.length, `WCAG 2.2 A / AA (dark): ${r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(', ')}`).join('; ') || 'no violation'}`);
    ok(!pg.errors.length, `no page errors (${pg.errors.join(' | ')})`);
    await pg.close();
  }

  // ---------------------------------------------------------------- the phone
  {
    const pg = await newPage({ ...devices['iPhone 13'] });
    await pg.goto(`${base}#/subsync`);
    await pg.getByText('Choose the subtitles').waitFor();
    await subsFile(pg, 'late.srt');
    await mediaFile(pg, FX('episode.mp4'));
    const s3 = await summary(pg);
    ok(/Lined up with the video’s speech: moved 4\.\d+ s earlier\./.test(s3), `the phone: lined up ("${s3.split('\n')[0]}")`);
    const lay = await pg.evaluate(() => {
      const W = innerWidth, bar = [...document.querySelectorAll('.actions')].find((a) => a.getClientRects().length);
      const chips = [...document.querySelectorAll('.seg-btn')].filter((b) => b.getClientRects().length).map((b) => b.getBoundingClientRect());
      return { over: document.scrollingElement.scrollWidth - W, bar: bar ? getComputedStyle(bar).position : '', chipsIn: chips.every((c) => c.left >= 0 && c.right <= W + 0.5), small: chips.filter((c) => c.height < 44).length };
    });
    ok(lay.over <= 0 && lay.bar === 'fixed' && lay.chipsIn && !lay.small, `the phone: no sideways scroll (${lay.over}), Download in the fixed bar (${lay.bar}), every choice chip inside the screen and 44 px tall`);
    const d3 = await save(pg);
    ok(d3.name === 'episode.srt' && fit(timesOf('srt', d3.text)).worst <= 0.25, `the phone: saved as "${d3.name}", lined up`);
    ok(!pg.errors.length, `no page errors on the phone (${pg.errors.join(' | ')})`);
    await pg.close();
  }
};
