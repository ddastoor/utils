// Social Media Sizer (#/socialsizer, PC + phones; potentials #92) end to end, on scripts/make-social-photos.py's photos (tests/fixtures/social:
// the astronaut's portrait pasted where truth.json says, a checkered block — the busiest part — where it says): nothing of the engines before a
// photo; the faces found inside the portraits; every size's crop of its shape, inside the photo, on the faces; saved: each picture its size's
// exact pixels, of its crop (its lumas against the photo's crop; a centred crop clearly further); a carousel's slides, each its part of the
// crop; a profile grid's tiles named by the order they are posted in; Save all (.zip): a folder a platform, every size, YouTube's under 2 MB;
// no face: the crops on the busiest part; the platforms chosen; a crop moved and zoomed in its dialog (keys, +, a drag), "Back on the faces";
// a carousel's slides changed; a newer photo while the faces are looked for wins; a photo too small; leaving the tab; WCAG 2.2 A / AA in
// both themes; the phone (one column, the bar, the share sheet — a tap of its own where the browser asks for one, 10 pictures at a time).
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, basename } from 'node:path';
import { unzipSync } from 'fflate';
const AXE = readFileSync(new URL('../../node_modules/axe-core/axe.min.js', import.meta.url), 'utf8');
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa'];
const FX = (n) => fileURLToPath(new URL(`../fixtures/social/${n}`, import.meta.url));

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
  const page = await newPage({ viewport: { width: 1366, height: 900 } });
  const asked = [];
  page.on('request', (r) => asked.push(r.url().replace(/^.*\//, '')));
  await page.goto(`${base}#/socialsizer`);
  await page.waitForSelector('input[type=file]', { state: 'attached' });
  await page.waitForTimeout(500);
  const engines = asked.filter((u) => /imgproc[^/]*\.wasm|vision_wasm|blaze_face|codec\.worker|fflate/i.test(u));
  ok(!engines.length, `nothing of the engines (imgproc, MediaPipe, BlazeFace, the codec worker) is fetched before a photo (${engines.join(', ')})`);

  // ---------------------------------------------------------------- helpers
  const ready = (pg) => pg.evaluate(() => +(document.querySelector('[data-ready]')?.dataset.ready || 0));
  /** a photo chosen; resolves once its faces were looked for */
  const open = async (pg, f) => {
    const before = await ready(pg);
    await pg.locator('input[type=file]').first().setInputFiles(typeof f === 'string' ? FX(f) : f);
    await pg.waitForFunction((b) => +(document.querySelector('[data-ready]')?.dataset.ready || 0) > b, before, { timeout: 120000 });
    await pg.waitForTimeout(150);
  };
  const cards = (pg) => pg.$$eval('.sm-card', (cs) => cs.map((c) => {
    const [x, y, w, h] = c.dataset.box.split(',').map(Number), [ow, oh] = c.dataset.out.split('x').map(Number), [cols, rows] = c.dataset.parts.split('x').map(Number);
    return { id: c.dataset.id, how: c.dataset.how, box: { x, y, w, h }, out: { w: ow, h: oh }, cols, rows, warn: c.querySelector('.sm-warn')?.hidden ? '' : c.querySelector('.sm-warn')?.textContent || '' };
  }));
  const card = async (pg, id) => (await cards(pg)).find((c) => c.id === id);
  const faces = (pg) => pg.evaluate(() => (document.querySelector('[data-faces-at]')?.dataset.facesAt || '').split(';').filter(Boolean).map((s) => { const [x, y, w, h] = s.split(',').map(Number); return { x, y, w, h }; }));
  const status = (pg) => pg.locator('.sm-status').innerText();
  const holds = (b, f, m = 0) => f.x >= b.x - m && f.y >= b.y - m && f.x + f.w <= b.x + b.w + m && f.y + f.h <= b.y + b.h + m;
  const within = (f, r) => f.x >= r.x && f.y >= r.y && f.x + f.w <= r.x + r.w && f.y + f.h <= r.y + r.h;
  const saveOf = (pg, id) => pg.locator(`.sm-card[data-id="${id}"] .sm-btns button`).last();
  /** how far saved pictures (bytes) are from boxes of a photo, both drawn 90 px wide: the mean difference of their lumas (0 – 255) */
  const lumaDiff = (pg, bytes, src, boxes) => pg.evaluate(async ({ a, b, boxes }) => {
    const bmp = (b64) => createImageBitmap(new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))]));
    const A = await bmp(a), B = await bmp(b), W = 90, H = Math.max(1, Math.round(90 * A.height / A.width));
    const luma = (img, sx, sy, sw, sh) => {
      const c = new OffscreenCanvas(W, H), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(img, sx, sy, sw, sh, 0, 0, W, H);
      const d = x.getImageData(0, 0, W, H).data, out = new Float32Array(W * H);
      for (let i = 0; i < out.length; i++) out[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
      return out;
    };
    const la = luma(A, 0, 0, A.width, A.height);
    return boxes.map((bx) => { const lb = luma(B, bx.x, bx.y, bx.w, bx.h); let s = 0; for (let i = 0; i < la.length; i++) s += Math.abs(la[i] - lb[i]); return +(s / la.length).toFixed(1); });
  }, { a: Buffer.from(bytes).toString('base64'), b: readFileSync(src).toString('base64'), boxes });
  /** the control: a crop of the same size in the photo's middle */
  const centred = (b, pw, ph) => ({ x: (pw - b.w) / 2, y: (ph - b.h) / 2, w: b.w, h: b.h });
  const apart = (d, dc) => dc >= Math.max(3 * d, d + 8);
  const tilesOf = (b, cols, rows) => {
    const xs = Array.from({ length: cols + 1 }, (_, i) => Math.round(b.x + (b.w * i) / cols)), ys = Array.from({ length: rows + 1 }, (_, j) => Math.round(b.y + (b.h * j) / rows));
    const out = []; for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) out.push({ x: xs[i], y: ys[j], w: xs[i + 1] - xs[i], h: ys[j + 1] - ys[j] }); return out;
  };

  // ================================================================== a group photo: the faces
  await open(page, 'people.jpg');
  const P = truth['people.jpg'].portraits, fs = await faces(page);
  ok(fs.length === 2, `two faces found (${fs.length}: ${JSON.stringify(fs)})`);
  ok(fs.every((f) => P.some((p) => within(f, p))) && P.every((p) => fs.some((f) => within(f, p))), 'each face inside a portrait pasted, each portrait with its face');
  ok(/^2 faces found: every crop is placed on them/.test(await status(page)), `said: "${await status(page)}"`);
  const cs = await cards(page);
  ok(cs.length === 18, `18 sizes shown (${cs.length})`);
  const bad = [];
  const ext = { x: Math.min(...fs.map((f) => f.x)), y: Math.min(...fs.map((f) => f.y)) };
  ext.w = Math.max(...fs.map((f) => f.x + f.w)) - ext.x; ext.h = Math.max(...fs.map((f) => f.y + f.h)) - ext.y;
  for (const c of cs) {
    const shape = c.id.endsWith('profile') || c.id === 'wa-dp' ? 1 : c.out.w / c.out.h;
    if (c.how !== 'faces') bad.push(`${c.id}: ${c.how}`);
    if (c.box.x < 0 || c.box.y < 0 || c.box.x + c.box.w > 3000 || c.box.y + c.box.h > 2000) bad.push(`${c.id}: outside`);
    if (Math.abs(c.box.w / c.box.h / shape - 1) > 0.006) bad.push(`${c.id}: shape ${(c.box.w / c.box.h).toFixed(3)}, not ${shape.toFixed(3)}`);
    const big = c.box.w >= ext.w && c.box.h >= ext.h;
    if (big && !fs.every((f) => holds(c.box, f, 1))) bad.push(`${c.id}: a face cut`);
    if (!big && !holds(c.box, { x: ext.x + ext.w / 2, y: ext.y + ext.h / 2, w: 0, h: 0 })) bad.push(`${c.id}: off the faces`);
  }
  ok(!bad.length, `every crop inside the photo, of its size's shape, on the faces — holding them whole where it can (${bad.join('; ')})`);
  ok((await card(page, 'ig-grid')).warn.startsWith('Enlarged 2.2 ×'), `a grid of 3 × 3 tiles from a photo 2,000 px tall: "Enlarged 2.2 ×" said (${(await card(page, 'ig-grid')).warn})`);
  ok(!(await card(page, 'ig-square')).warn, '… the square not (2,000 px for 1,080)');

  // ---------------------------------------------------------------- one size saved: its pixels, of its crop
  {
    const c = await card(page, 'ig-portrait');
    const f = await download(page, () => saveOf(page, 'ig-portrait').click());
    const b = readFileSync(f), sz = jpegSize(b);
    ok(basename(f).replace(/^\d+-/, '') === 'people-instagram-4x5-1080x1350.jpg', `saved as ${basename(f).replace(/^\d+-/, '')}`);
    ok(sz.w === 1080 && sz.h === 1350, `… 1080 × 1350 (${sz.w} × ${sz.h})`);
    const [d, dc] = await lumaDiff(page, b, FX('people.jpg'), [c.box, centred(c.box, 3000, 2000)]);
    ok(d < 6 && apart(d, dc), `… the photo's crop (luma ${d} from it; a centred crop ${dc})`);
  }
  {
    const c = await card(page, 'wa-dp');
    const f = await download(page, () => saveOf(page, 'wa-dp').click());
    const b = readFileSync(f), sz = jpegSize(b);
    const [d, dc] = await lumaDiff(page, b, FX('people.jpg'), [c.box, centred(c.box, 3000, 2000)]);
    ok(sz.w === 640 && sz.h === 640 && d < 6 && apart(d, dc), `WhatsApp's profile photo: 640 × 640 (${sz.w} × ${sz.h}), the faces' square (luma ${d}; centred ${dc})`);
  }

  // ---------------------------------------------------------------- a carousel: its slides, each its part of the crop
  await page.locator('.sm-card[data-id="ig-carousel"] select[aria-label="Slides"]').selectOption('3');
  await page.waitForTimeout(400);
  {
    const c = await card(page, 'ig-carousel');
    ok(c.out.w === 3240 && c.out.h === 1350 && c.cols === 3 && Math.abs(c.box.w / c.box.h - 2.4) < 0.01, `3 slides: a crop of 2.4 : 1 (${c.box.w} × ${c.box.h}) for 3240 × 1350`);
    ok(/3 slides of 1,080 × 1,350 px/.test(await page.locator('.sm-card[data-id="ig-carousel"] .sm-size').innerText()), '… said on its card');
    const z = await download(page, () => saveOf(page, 'ig-carousel').click());
    const files = unzipSync(new Uint8Array(readFileSync(z))), names = Object.keys(files).sort();
    ok(basename(z).replace(/^\d+-/, '') === 'people-instagram-carousel.zip' && names.join() === [1, 2, 3].map((i) => `people-instagram-carousel-${i}-of-3-1080x1350.jpg`).join(), `the slides in a .zip: ${names.join(', ')}`);
    const ts = tilesOf(c.box, 3, 1), ds = [];
    for (let i = 0; i < 3; i++) {
      const b = files[names[i]], sz = jpegSize(b);
      const [d, dn] = await lumaDiff(page, b, FX('people.jpg'), [ts[i], ts[(i + 1) % 3]]);
      ds.push(`${i + 1}: ${sz.w}×${sz.h} ${d} (next ${dn})`);
      ok(sz.w === 1080 && sz.h === 1350 && d < 6 && apart(d, dn), `slide ${i + 1}: 1080 × 1350, its third of the crop (luma ${d}; the next third ${dn})`);
    }
  }

  // ---------------------------------------------------------------- a profile grid: 9 tiles, named by the order they are posted in
  {
    const c = await card(page, 'ig-grid');
    ok(c.cols === 3 && c.rows === 3 && c.out.w === 3240 && c.out.h === 4320, `the grid: 3 × 3 tiles of 1080 × 1440 (${c.cols} × ${c.rows})`);
    const z = await download(page, () => saveOf(page, 'ig-grid').click());
    const files = unzipSync(new Uint8Array(readFileSync(z))), names = Object.keys(files);
    ok(names.length === 9 && [...Array(9)].every((_, i) => names.includes(`people-instagram-grid-post-${i + 1}-of-9-1080x1440.jpg`)), `nine tiles: post 1 … 9 of 9 (${names.length})`);
    const ts = tilesOf(c.box, 3, 3);
    for (const [post, tile] of [[9, 0], [5, 4], [1, 8]]) {
      const b = files[`people-instagram-grid-post-${post}-of-9-1080x1440.jpg`], sz = jpegSize(b);
      const [d, dn] = await lumaDiff(page, b, FX('people.jpg'), [ts[tile], ts[(tile + 4) % 9]]);
      ok(sz.w === 1080 && sz.h === 1440 && d < 8 && apart(d, dn), `post ${post} is tile ${tile + 1} from the top left — posted ${post === 1 ? 'first, it ends at the bottom right' : post === 9 ? 'last, it shows at the top left' : 'fifth, the middle'} (luma ${d}; another tile ${dn})`);
    }
  }

  // ---------------------------------------------------------------- a crop moved and zoomed by hand
  {
    const c0 = await card(page, 'ig-square'), dlg = page.locator('dialog.sm-dlg');
    await page.locator('.sm-card[data-id="ig-square"] .sm-btns button', { hasText: 'Adjust' }).click();
    await dlg.waitFor({ state: 'visible' });
    ok(await dlg.evaluate((d) => d.open && d.querySelector('h2').textContent === 'Instagram — Post — square'), 'Adjust: the dialog, named for its size');
    ok(await page.evaluate(() => document.activeElement?.classList.contains('sm-frame')), '… the frame has the focus');
    const box = async () => (await dlg.getAttribute('data-box')).split(',').map(Number);
    await page.keyboard.type('+');
    let b = await box();
    ok(Math.abs(b[2] - 1600) <= 1 && Math.abs(b[3] - 1600) <= 1, `"+" zooms in: 125 % (${b[2]} × ${b[3]})`);
    const zoomed = b;
    await page.keyboard.press('ArrowLeft');
    b = await box();
    ok(Math.abs(b[0] - (zoomed[0] - 60)) <= 1 && b[1] === zoomed[1], `← moves it 2 % of the photo (${zoomed[0]} → ${b[0]})`);
    const st = await page.locator('.sm-stage').boundingBox(), fr = await page.locator('.sm-frame').boundingBox();
    const before = b;
    await page.mouse.move(fr.x + fr.width / 2, fr.y + fr.height / 2);
    await page.mouse.down(); await page.mouse.move(fr.x + fr.width / 2 - 40, fr.y + fr.height / 2 + 20, { steps: 4 }); await page.mouse.up();
    b = await box();
    const k = 3000 / st.width;
    ok(Math.abs(b[0] - (before[0] - 40 * k)) <= 3 && Math.abs(b[1] - Math.min(2000 - b[3], before[1] + 20 * k)) <= 3, `dragged 40 px left, 20 down: the crop moves ${(40 * k).toFixed(0)} and ${(20 * k).toFixed(0)} px of the photo (${before[0]}, ${before[1]} → ${b[0]}, ${b[1]})`);
    const c1 = await card(page, 'ig-square');
    ok(c1.how === 'hand' && /Placed by you/.test(await page.locator('.sm-card[data-id="ig-square"] .sm-how').innerText()) && c1.box.x === b[0], 'the card follows: "Placed by you."');
    const zin = page.locator('dialog.sm-dlg input[type=range]');
    await zin.fill('200'); await page.waitForTimeout(100);
    b = await box();
    ok(Math.abs(b[2] - 1000) <= 1, `the zoom slider at 200 %: half the largest square (${b[2]})`);
    await page.getByRole('button', { name: 'Back on the faces' }).click();
    b = await box();
    ok(b.join() === [c0.box.x, c0.box.y, c0.box.w, c0.box.h].join() && (await card(page, 'ig-square')).how === 'faces', `"Back on the faces": as placed by itself (${b.join()})`);
    await page.keyboard.press('Escape');
    ok(!(await dlg.evaluate((d) => d.open)) && await page.evaluate(() => document.activeElement?.textContent?.trim() === 'Adjust' && document.activeElement.closest('.sm-card')?.dataset.id === 'ig-square'), 'Escape closes it; the focus back on its Adjust');
    // moved again and saved: the file is the crop placed by hand
    await page.locator('.sm-card[data-id="ig-square"] .sm-btns button', { hasText: 'Adjust' }).click();
    await page.keyboard.type('++'); await page.keyboard.press('Shift+ArrowDown');
    await page.getByRole('button', { name: 'Done' }).click();
    const c2 = await card(page, 'ig-square');
    const f = await download(page, () => saveOf(page, 'ig-square').click());
    const [d, d0] = await lumaDiff(page, readFileSync(f), FX('people.jpg'), [c2.box, c0.box]);
    ok(c2.box.w < c0.box.w && d < 6 && apart(d, d0), `saved after Adjust: the crop placed by hand (${c2.box.x}, ${c2.box.y}, ${c2.box.w} px; luma ${d}; the crop before ${d0})`);
  }

  // ---------------------------------------------------------------- the platforms shown
  {
    const chip = page.locator('.sm-chip', { hasText: 'Instagram' });
    await chip.click();
    const left = await cards(page);
    ok(await chip.getAttribute('aria-pressed') === 'false' && left.length === 11 && !left.some((c) => c.id.startsWith('ig-')), `Instagram off: its sizes gone (${left.length} left)`);
    ok(await page.evaluate(() => document.activeElement?.textContent === 'Instagram'), '… the focus stays on its button');
    const n = left.reduce((a, c) => a + c.cols * c.rows, 0);
    ok((await page.locator('.sm-all').innerText()) === `11 sizes · ${n} pictures`, `the count follows (${await page.locator('.sm-all').innerText()})`);
    await chip.click();
    const back = await cards(page);
    ok(back.length === 18 && (await card(page, 'ig-square')).how === 'hand', 'on again: all 18, the crop placed by hand kept');
  }

  // ---------------------------------------------------------------- Save all (.zip)
  {
    const all = await cards(page), n = all.reduce((a, c) => a + c.cols * c.rows, 0);
    const z = await download(page, () => page.getByRole('button', { name: 'Save all (.zip)' }).click());
    const files = unzipSync(new Uint8Array(readFileSync(z))), names = Object.keys(files);
    ok(basename(z).replace(/^\d+-/, '') === 'people-social-media.zip' && names.length === n, `Save all: people-social-media.zip with ${names.length} pictures (${n} shown)`);
    const folders = [...new Set(names.map((x) => x.split('/')[0]))];
    ok(folders.join() === 'WhatsApp,Instagram,YouTube,LinkedIn,X,Facebook', `… a folder a platform (${folders.join(', ')})`);
    const wrong = names.filter((x) => { const m = x.match(/-(\d+)x(\d+)\.jpg$/), s = jpegSize(files[x]); return !m || s.w !== +m[1] || s.h !== +m[2]; });
    ok(!wrong.length, `… every picture of the pixels its name says (${wrong.join(', ')})`);
    const yt = names.find((x) => x.startsWith('YouTube/'));
    ok(files[yt].length < 2_000_000, `… YouTube's thumbnail under 2 MB (${files[yt].length} bytes)`);
    ok(/^Saved people-social-media\.zip: \d+ pictures/.test(await status(page)), `said: "${await status(page)}"`);
  }

  // ================================================================== no face: the busiest part
  await open(page, 'scene.jpg');
  {
    const blk = truth['scene.jpg'].block, all = await cards(page);
    ok(/^No face found: each crop holds the photo’s busiest part/.test(await status(page)), `said: "${await status(page)}"`);
    const off = all.filter((c) => (c.id.endsWith('profile') || c.id === 'wa-dp' ? c.how !== 'middle' : c.how !== 'busy'));
    ok(!off.length, `every crop on the busiest part, a profile photo in the middle (${off.map((c) => `${c.id}: ${c.how}`).join(', ')})`);
    const miss = all.filter((c) => c.how === 'busy' && c.box.w >= blk.w && c.box.h >= blk.h && !holds(c.box, blk, 2));
    ok(!miss.length, `… each holding the checkered block where it can (${miss.map((c) => `${c.id} ${c.box.x},${c.box.y},${c.box.w},${c.box.h}`).join('; ')})`);
    const c = await card(page, 'ig-story');
    const f = await download(page, () => saveOf(page, 'ig-story').click());
    const [d, dc] = await lumaDiff(page, readFileSync(f), FX('scene.jpg'), [c.box, centred(c.box, 2400, 1600)]);
    ok(basename(f).endsWith('scene-instagram-story-1080x1920.jpg') && d < 6 && apart(d, dc), `Instagram's story: the busiest part saved (${c.box.x} – ${c.box.x + c.box.w} across; luma ${d}; centred ${dc})`);
  }

  // ---------------------------------------------------------------- a newer photo while the faces are looked for
  {
    const before = await ready(page);
    await page.locator('input[type=file]').first().setInputFiles(FX('people.jpg'));
    await page.waitForFunction(() => /Looking for faces/.test(document.querySelector('.sm-status')?.textContent || ''), null, { timeout: 30000 });
    await page.locator('input[type=file]').first().setInputFiles(FX('tall.jpg'));
    await page.waitForFunction((b) => +(document.querySelector('[data-ready]')?.dataset.ready || 0) > b, before, { timeout: 120000 });
    await page.waitForTimeout(2500); // the older photo's face search would have ended by now
    const f2 = await faces(page), T = truth['tall.jpg'].portraits[0];
    ok(f2.length === 1 && within(f2[0], T), `the newest photo wins: tall.jpg's one face (${JSON.stringify(f2)})`);
    const sq = await card(page, 'ig-square');
    ok(sq.box.w === 1200 && sq.box.x === 0, `… its crops (the square ${sq.box.w} px of a 1200-px-wide photo)`);
  }

  // ---------------------------------------------------------------- a photo too small
  {
    const before = await ready(page);
    const tiny = Buffer.from(await page.evaluate(async () => { const c = new OffscreenCanvas(60, 60); c.getContext('2d').fillRect(0, 0, 60, 60); return [...new Uint8Array(await (await c.convertToBlob({ type: 'image/png' })).arrayBuffer())]; }));
    await page.locator('input[type=file]').first().setInputFiles({ name: 'tiny.png', mimeType: 'image/png', buffer: tiny });
    const said = await page.waitForFunction(() => [...document.querySelectorAll('.toast')].some((t) => /too small \(60 × 60\)/.test(t.textContent)), null, { timeout: 15000 }).then(() => true, () => false);
    ok(said && await ready(page) === before && (await faces(page)).length === 1, 'a photo of 60 × 60: "too small" said, the photo before kept');
  }

  // ---------------------------------------------------------------- WCAG 2.2 A / AA, a photo open (and the dialog)
  for (const scheme of ['light', 'dark']) {
    const ax = await newPage({ viewport: { width: 1366, height: 900 }, colorScheme: scheme, bypassCSP: true });
    await ax.goto(`${base}#/socialsizer`);
    await ax.waitForSelector('input[type=file]', { state: 'attached' });
    await open(ax, 'people.jpg');
    await ax.addScriptTag({ content: AXE });
    const run = () => ax.evaluate(async (tags) => (await window.axe.run(document, { runOnly: { type: 'tag', values: tags }, resultTypes: ['violations'] })).violations.map((x) => `${x.id}: ${x.nodes.slice(0, 2).map((n) => n.target.join(' ')).join(', ')}`), TAGS);
    const v = await run();
    ok(!v.length, `axe-core (WCAG 2.2 A / AA), ${scheme}, a photo open: ${v.join(' · ') || 'no violations'}`);
    await ax.locator('.sm-card[data-id="ig-story"] .sm-btns button', { hasText: 'Adjust' }).click();
    await ax.locator('dialog.sm-dlg[open]').waitFor();
    const v2 = await run();
    ok(!v2.length, `… with the dialog open: ${v2.join(' · ') || 'no violations'}`);
    ok(!ax.errors.length, `${scheme}: no page errors (${ax.errors.join(' | ')})`);
  }

  // ---------------------------------------------------------------- leaving the tab
  {
    const kept = await released(page, 'socialsizer');
    ok(!kept.length, `leaving the tab lets every picture go (${kept.length} blob URLs kept)`);
    ok(await page.evaluate(() => !document.querySelector('dialog.sm-dlg')), '… and its dialog is gone');
    ok(!page.errors.length, `no page errors (${page.errors.join(' | ')})`);
  }

  // ================================================================== the phone
  {
    const ph = await newPage({ ...devices['iPhone 13'] });
    await ph.addInitScript(shareStub);
    await ph.goto(`${base}#/socialsizer`);
    await ph.waitForSelector('input[type=file]', { state: 'attached' });
    ok(await ph.getByRole('button', { name: 'Use camera' }).isVisible(), 'the phone: "Use camera" beside the picker');
    await open(ph, 'tall.jpg');
    const geo = await ph.evaluate(() => {
      const cs = [...document.querySelectorAll('.sm-card')].map((c) => c.getBoundingClientRect()), bar = document.querySelector('.actions').getBoundingClientRect();
      return { widths: [...new Set(cs.map((r) => Math.round(r.width)))], lefts: [...new Set(cs.map((r) => Math.round(r.left)))], scroll: document.documentElement.scrollWidth - innerWidth, bar: { top: bar.top, bottom: bar.bottom, h: innerHeight }, pos: getComputedStyle(document.querySelector('.actions')).position };
    });
    ok(geo.widths.length === 1 && geo.lefts.length === 1, `one column of cards (${geo.widths.join(', ')} px wide)`);
    ok(geo.scroll <= 0, `no sideways scroll (${geo.scroll})`);
    ok(geo.pos === 'fixed' && Math.abs(geo.bar.bottom - geo.bar.h) < 2, `"Save all" in the bar at the foot of the screen (${geo.pos}, ${geo.bar.top.toFixed(0)} – ${geo.bar.bottom.toFixed(0)} of ${geo.bar.h})`);
    // one size: shared in the tap; where the browser asks for a tap of its own, a button for it
    await ph.evaluate(() => { window.__shareRefuse = 1; });
    await saveOf(ph, 'wa-dp').click();
    const share1 = ph.getByRole('button', { name: 'Share the picture' });
    await share1.waitFor({ timeout: 60000 });
    ok((await ph.evaluate(() => window.__shared.length)) === 0, 'the share sheet refused the tap that made the picture: nothing shared yet');
    await share1.click();
    await ph.waitForFunction(() => window.__shared.length === 1, null, { timeout: 10000 });
    const s1 = await ph.evaluate(() => window.__shared[0]);
    ok(s1.length === 1 && /^tall-whatsapp-dp-640x640\.jpg:image\/jpeg:\d+$/.test(s1[0]), `"Share the picture": a tap of its own shares it (${s1.join()})`);
    ok(!(await share1.count()), '… and the button goes');
    // all: 10 at a time — the first ten in the tap, a button for the others
    const n = (await cards(ph)).reduce((a, c) => a + c.cols * c.rows, 0);
    await ph.getByRole('button', { name: 'Save all', exact: true }).click();
    await ph.waitForFunction(() => window.__shared.length === 2, null, { timeout: 120000 });
    const rest = ph.locator('.sm-share button');
    await rest.first().waitFor({ timeout: 10000 });
    const labels = await rest.allInnerTexts();
    ok((await ph.evaluate(() => window.__shared[1].length)) === 10 && labels.length === Math.ceil(n / 10) - 1, `Save all: ${n} pictures — the first 10 shared in the tap, ${labels.length} buttons for the rest (${labels.join(' | ')})`);
    for (let i = 0; i < labels.length; i++) { await rest.first().click(); await ph.waitForFunction((k) => window.__shared.length === k, 3 + i, { timeout: 10000 }); }
    const sent = (await ph.evaluate(() => window.__shared.slice(1).flat())).map((s) => s.split(':')[0]);
    ok(sent.length === n && new Set(sent).size === n && !(await rest.count()), `… every picture shared once (${sent.length} of ${n}), the buttons gone`);
    ok(!ph.errors.length, `phone: no page errors (${ph.errors.join(' | ')})`);
  }
};
