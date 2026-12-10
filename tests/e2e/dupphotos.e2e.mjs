// Duplicate Photo Finder (potentials #20): the test gallery (scripts/make-dupphotos-fixtures.py, tests/fixtures/dupphotos/truth.json —
// a phone's or a PC's "Photos" folder with six groups of copies made from the repository's own pictures: the same file twice, a
// WhatsApp copy, a PNG, a copy stored sideways with an EXIF turn, a copy turned a quarter, a mirrored one, a brighter one, an
// iPhone's HEIC and its JPEG, an edited copy with a sticker, a payment receipt, its WhatsApp copy and the same screen with another
// amount — the same picture at 320 × 320, told apart by the finer look; eight pictures that only look alike; a broken file; a
// text file).
// Every group, the photo it keeps, each member's relation and what is marked at first as truth.json says; the numbers; the
// filters; marking; "Keep this one"; the side-by-side view (the sticker's place outlined, the changed amount outlined, the
// turned and mirrored copies turned back and alike); the list (.csv); the two options; Stop while reading and while comparing; a folder (File System Access): the
// marked copies moved into "Duplicates" (the browser's move, and copied then removed), put back, a refusal; the webkitdirectory
// input; a folder dropped; the workers ended and the pictures let go when the tab is left; nothing fetched at open; the phone;
// WCAG 2.2 A / AA in both themes, with the side-by-side view open.
import { readFileSync, mkdirSync, copyFileSync, utimesSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, dirname, basename } from 'node:path';
import { phoneLayout } from './_phone.mjs';

const AXE = readFileSync(new URL('../../node_modules/axe-core/axe.min.js', import.meta.url), 'utf8');
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa'];
const FX = fileURLToPath(new URL('../fixtures/', import.meta.url));
const truth = JSON.parse(readFileSync(join(FX, 'dupphotos', 'truth.json'), 'utf8'));
const PHOTOS = truth.files.filter((f) => !f.other);

/** The workers of this tab counted as they are made and ended; a message to them held back by `__dw.slow[op]` ms (Stop) */
const watchWorkers = () => {
  const W = window.Worker; window.__dw = { made: 0, live: 0, slow: {}, fail: {} };
  window.Worker = class extends W {
    constructor(u, o) {
      super(u, o);
      this.__dp = /dupphotos/.test(String(u));
      if (!this.__dp) return;
      window.__dw.made++; window.__dw.live++;
      let ended = false; const end = this.terminate.bind(this);
      this.terminate = () => { if (!ended) { ended = true; window.__dw.live--; } end(); };
    }
    postMessage(m, t) {
      // __dw.fail[op] = n: the next n calls of op answered with nothing, as when a photo cannot be decoded for a moment
      const f = this.__dp && m && window.__dw.fail[m.op];
      if (f > 0) { window.__dw.fail[m.op]--; setTimeout(() => this.dispatchEvent(new MessageEvent('message', { data: { id: m.id, result: null } })), 5); return; }
      const d = this.__dp && m && window.__dw.slow[m.op];
      if (d) setTimeout(() => super.postMessage(m, t), d); else super.postMessage(m, t);
    }
  };
};
/** bytesText of src/lib/backup.ts */
const bytesText = (n) => { const u = ['B', 'KB', 'MB', 'GB']; let i = 0; while (n >= 1024 && i < u.length - 1) { n /= 1024; i++; } return `${i ? n.toFixed(n < 10 ? 2 : n < 100 ? 1 : 0) : n} ${u[i]}`; };
const csvRows = (text) => {
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { f += '"'; i++; } else if (c === '"') q = false; else f += c; }
    else if (c === '"') q = true; else if (c === ',') { row.push(f); f = ''; } else if (c === '\n') { row.push(f.replace(/\r$/, '')); rows.push(row); row = []; f = ''; } else f += c;
  }
  return rows;
};

export default async (ctx) => {
  const { base, page: newPage, ok, download, released, tmp } = ctx;
  // the gallery: copies of the fixtures with the times truth.json gives them (the photo kept is decided by them on a tie)
  const GAL = join(tmp, 'Photos');
  for (const f of truth.files) {
    const to = join(GAL, f.path); mkdirSync(dirname(to), { recursive: true });
    copyFileSync(f.from ? join(FX, f.from) : join(FX, 'dupphotos', 'gallery', f.path), to);
    const t = new Date(f.time); utimesSync(to, t, t);
  }
  const size = (p) => statSync(join(GAL, p)).size;
  const name = (p) => basename(p);
  const marked0 = truth.groups.flatMap((g) => g.marked);
  const extra0 = truth.groups.reduce((n, g) => n + Object.keys(g.members).length, 0);
  const NG = truth.groups.length, edited0 = truth.groups.filter((g) => g.kind === 'edited');
  const editedCopies = truth.groups.flatMap((g) => Object.entries(g.members).filter(([, r]) => r.startsWith('An edited')).map(([p]) => p));

  // the small pictures are loading="lazy": those far below the window are not fetched until scrolled to (how far depends on the
  // browser and the layout — Chrome on Windows lays the tiles out taller), so each is made eager and decoded before it is measured
  const groupsOf = (p) => p.$$eval('.dp-group', async (gs) => {
    await Promise.all(gs.flatMap((g) => [...g.querySelectorAll('.dp-tile .dp-pic img')]).map((img) => { img.loading = 'eager'; return img.decode().catch(() => {}); }));
    return gs.map((g) => ({
      kind: g.querySelector('.dp-kind').textContent,
      tiles: [...g.querySelectorAll('.dp-tile')].map((t) => {
        const img = t.querySelector('.dp-pic img');
        return {
          name: t.querySelector('.dp-name').textContent, where: t.querySelector('.dp-where')?.textContent || '',
          kept: t.classList.contains('dp-kept'), marked: !!t.querySelector('.dp-check input')?.checked,
          rel: t.classList.contains('dp-kept') ? 'Kept' : t.querySelector('.dp-rel')?.textContent || '',
          thumb: img && img.complete ? [img.naturalWidth, img.naturalHeight] : null,
        };
      }),
    }));
  });
  /** The groups found against truth.json: [problems], by the names of their photos */
  const against = (found, groups = truth.groups, prefix = '') => {
    const bad = [];
    if (found.length !== groups.length) bad.push(`${found.length} groups, not ${groups.length}`);
    for (const tg of groups) {
      const g = found.find((x) => x.tiles.some((t) => t.name === name(tg.keeper)));
      if (!g) { bad.push(`no group with ${name(tg.keeper)}`); continue; }
      const want = new Set([tg.keeper, ...Object.keys(tg.members)].map(name));
      if (g.tiles.length !== want.size || g.tiles.some((t) => !want.has(t.name))) bad.push(`${tg.name}: ${g.tiles.map((t) => t.name).join(', ')}`);
      const kept = g.tiles.filter((t) => t.kept);
      if (kept.length !== 1 || kept[0].name !== name(tg.keeper)) bad.push(`${tg.name}: kept ${kept.map((t) => t.name)}`);
      if (g.tiles[0].name !== name(tg.keeper)) bad.push(`${tg.name}: the photo kept is not first`);
      for (const [p, rel] of Object.entries(tg.members)) {
        const t = g.tiles.find((x) => x.name === name(p));
        if (t && t.rel !== rel) bad.push(`${name(p)}: “${t.rel}”, not “${rel}”`);
        if (t && t.marked !== tg.marked.includes(p)) bad.push(`${name(p)}: ${t.marked ? '' : 'not '}marked`);
        if (prefix && t && t.where !== dirname(prefix + p)) bad.push(`${name(p)}: in “${t.where}”`);
      }
      if (!g.kind.startsWith(tg.kind === 'edited' ? 'Edited copies' : 'The same picture')) bad.push(`${tg.name}: “${g.kind}”`);
    }
    const alone = new Set(found.flatMap((g) => g.tiles.map((t) => t.name)));
    for (const p of truth.alone) if (alone.has(name(p))) bad.push(`${name(p)} (only looks alike) in a group`);
    return bad;
  };
  const done = (p, re = 'photos? compared') => p.waitForFunction((src) => new RegExp(src).test(document.querySelector('.dp-status')?.textContent || '') && document.querySelector('.dp-progress')?.hidden, re, { timeout: 120000 });
  const status = (p) => p.locator('.dp-status').textContent();
  const summary = (p) => p.locator('.dp-sum').textContent();
  const tile = (p, n) => p.locator('.dp-tile', { has: p.locator('.dp-name', { hasText: n }) });

  // ------------------------------------------------------------------ photos chosen: every group as truth.json says
  const page = await newPage({ viewport: { width: 1366, height: 900 } });
  await page.addInitScript(watchWorkers);
  await page.addInitScript(() => Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 8 })); // four workers
  const asked = [];
  page.on('request', (r) => { const u = r.url(); if (/imgproc|dupphotos\.worker|hash\.worker|libheif|\.wasm/.test(u)) asked.push(u.replace(/^.*\//, '')); });
  await page.goto(`${base}#/dupphotos`);
  await page.waitForSelector('.dp-drop');
  await page.waitForTimeout(400);
  ok(!asked.length, `nothing of the engines is fetched before photos are chosen (${asked.join(', ')})`);
  ok(await page.locator('.dp-groups').isHidden(), 'no groups before photos are chosen');
  const t0 = Date.now();
  await page.locator('.dp-drop input[type=file]').setInputFiles(PHOTOS.map((f) => join(GAL, f.path)));
  await done(page);
  const ms = Date.now() - t0;
  ok(await status(page) === `${PHOTOS.length - 1} photos compared · 1 photo could not be read.`, `the status: ${await status(page)} (${ms} ms)`);
  ok((await page.locator('.dp-failed li').allTextContents()).join() === name(truth.broken[0]), `the file that is no picture is named (${await page.locator('.dp-failed li').allTextContents()})`);
  ok((await page.evaluate(() => window.__dw.made)) === 4, `four workers read the photos (${await page.evaluate(() => window.__dw.made)})`);
  let found = await groupsOf(page);
  let bad = against(found), st0 = '';
  ok(!bad.length, `every group, its photo kept, each relation and mark as truth.json says (${found.length} groups) ${bad.join(' | ')}${bad.length ? ` — the tab said: ${await status(page)}` : ''}`);
  ok(found[0].tiles.length === 5 && found[1].tiles.length === 3, `the largest groups first (${found.map((g) => g.tiles.length)})`);
  const bytes = bytesText(marked0.reduce((n, p) => n + size(p), 0));
  ok(await summary(page) === `${NG} groups of copies · ${extra0} extra copies · ${marked0.length} photos marked to remove (${bytes})`, `the summary: ${await summary(page)}`);
  const thumbs = found.flatMap((g) => g.tiles);
  ok(thumbs.every((t) => t.thumb && t.thumb[0] > 0), `every photo of a group has its small picture, the HEIC too (${thumbs.filter((t) => !t.thumb).map((t) => t.name)})`);
  const turned = thumbs.find((t) => t.name === 'IMG-20261107-WA0012.jpg'), exif = thumbs.find((t) => t.name === 'IMG_20261102_190712-exif.jpg');
  ok(turned.thumb[1] > turned.thumb[0] && exif.thumb[0] > exif.thumb[1], `the small pictures as the photos are: the turned copy upright, the one with an EXIF turn shown upright (${turned.thumb}, ${exif.thumb})`);
  const heic = thumbs.find((t) => t.name === 'IMG_4471.HEIC');
  ok((await tile(page, 'IMG_4471.HEIC').textContent()).includes('4032 × 3024'), `the HEIC read by the app's decoder: its pixels (${heic && heic.thumb})`);

  // the filters
  await page.getByRole('radio', { name: `Edited copies (${edited0.length})` }).click();
  found = await groupsOf(page);
  ok(found.length === edited0.length && editedCopies.every((p) => found.some((g) => g.tiles.some((t) => t.name === name(p)))), `"Edited copies (${edited0.length})" shows the groups with an edited copy only (${found.length})`);
  await page.getByRole('radio', { name: `All (${NG})` }).click();
  ok((await groupsOf(page)).length === NG, `"All (${NG})" shows every group again`);

  // marking
  await tile(page, 'coffee.png').getByText('Remove').click();
  const less = bytesText(marked0.filter((p) => !p.endsWith('coffee.png')).reduce((n, p) => n + size(p), 0));
  ok((await summary(page)).endsWith(`${marked0.length - 1} photos marked to remove (${less})`), `a copy unmarked: the summary follows (${await summary(page)})`);
  await tile(page, 'coffee.png').getByText('Remove').click();
  ok((await summary(page)).endsWith(`${marked0.length} photos marked to remove (${bytes})`), 'marked again');

  // the list (.csv)
  const csvPath = await download(page, () => page.getByRole('button', { name: 'Save the list (.csv)' }).click());
  const day = await page.evaluate(() => { const d = new Date(), z = (v) => String(v).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`; });
  ok(basename(csvPath).endsWith(`duplicates-photos-${day}.csv`), `the list's name (${basename(csvPath)})`);
  const raw = readFileSync(csvPath, 'utf8');
  const rows = csvRows(raw.replace(/^﻿/, ''));
  ok(raw.startsWith('﻿') && rows[0].join() === 'Group,Action,Relation,File,Bytes,Width,Height,Changed,PDQ distance,Blocks alike', `the list: UTF-8 with a BOM, its header (${rows[0]})`);
  bad = [];
  for (const tg of truth.groups) {
    const gk = rows.find((r) => r[3] === name(tg.keeper))?.[0], own = rows.filter((r) => r[0] === gk);
    const want = { [tg.keeper]: ['Keep', 'Kept'], ...Object.fromEntries(Object.entries(tg.members).map(([p, rel]) => [p, [tg.marked.includes(p) ? 'Remove' : 'Keep for now', rel]])) };
    if (!gk || own.length !== Object.keys(want).length) bad.push(`group ${tg.name} (${gk}): ${own.length} rows`);
    for (const [p, [action, rel]] of Object.entries(want)) {
      const r = own.find((x) => x[3] === name(p));
      if (!r) { bad.push(`no row of ${name(p)}`); continue; }
      if (r[1] !== action || r[2] !== rel || r[4] !== String(size(p))) bad.push(`${name(p)}: ${r.slice(1, 5).join(' / ')}`);
    }
  }
  const keeper0 = truth.files.find((f) => f.path === truth.groups[0].keeper);
  const stamp = await page.evaluate((ms) => { const d = new Date(ms), z = (v) => String(v).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}:${z(d.getMinutes())}:${z(d.getSeconds())}`; }, Date.parse(keeper0.time));
  const k0 = rows.find((r) => r[3] === name(truth.groups[0].keeper));
  if (!k0 || k0[5] !== '600' || k0[6] !== '400' || k0[7] !== stamp || k0[8] !== '' || k0[9] !== '') bad.push(`the photo kept: ${k0}`);
  const t4 = rows.find((r) => r[3] === 'IMG-20261107-WA0012.jpg');
  if (!t4 || t4[5] !== '300' || t4[6] !== '451' || !/^\d+$/.test(t4[8]) || !/^\d+ %$/.test(t4[9])) bad.push(`the turned copy: ${t4}`);
  ok(rows.length === 1 + NG + extra0 && new Set(rows.slice(1).map((r) => r[0])).size === NG && !bad.length, `the list: a row for every photo of every group — action, relation, bytes, pixels, date (${rows.length - 1} rows) ${bad.join(' | ')}`);

  // the side-by-side view
  const compare = async (n) => {
    await tile(page, n).getByRole('button', { name: 'Compare' }).click();
    await page.locator('.dp-dlg[open]').waitFor();
    await page.waitForFunction(() => /alike|differ|could not/.test(document.querySelector('.dp-diff')?.textContent || ''), null, { timeout: 30000 });
    return page.locator('.dp-diff').textContent();
  };
  let said = await compare('cat-sticker.jpg');
  // the sticker: at 8 % of the copy (cropped 3 % a side), 14 % of its height across → on the photo kept, x 0.105 – 0.193, y 0.105 – 0.237
  const boxes = await page.$$eval('.dp-box', (bs) => bs.map((b) => [parseFloat(b.style.left) / 100 + 0.03125, parseFloat(b.style.top) / 100 + 0.03125]));
  const at = boxes.filter(([x, y]) => x > 0.04 && x < 0.26 && y > 0.04 && y < 0.3);
  ok(/^\d+ parts of \d+ differ — outlined on the photo kept\.$/.test(said) && at.length >= 4 && boxes.length - at.length <= 2, `the edited copy: the parts that differ outlined where the sticker is (${said}; ${at.length} there, ${boxes.length - at.length} elsewhere)`);
  ok(await page.locator('.dp-dlg figcaption').nth(1).textContent().then((s) => s.startsWith('An edited copy: cat-sticker.jpg')), 'its caption names the relation');
  await page.keyboard.press('Escape');
  await page.locator('.dp-dlg').waitFor({ state: 'detached' });
  // the receipt with another amount: the same picture at 320 × 320 — the finer look's parts outlined where the amount is
  // (its box on the receipt, 1080 × 2400: x 338 – 742, y 744 – 853 → x 0.31 – 0.69, y 0.31 – 0.36)
  said = await compare('Screenshot_20261106-091544_KaveriPay.png');
  const amount = await page.$$eval('.dp-box', (bs) => bs.map((b) => [parseFloat(b.style.left) / 100 + 0.03125, parseFloat(b.style.top) / 100 + 0.03125]));
  const onIt = amount.filter(([x, y]) => x > 0.25 && x < 0.75 && y > 0.25 && y < 0.42);
  ok(/^\d+ parts? of \d+ differs? — outlined on the photo kept\.$/.test(said) && onIt.length >= 1 && amount.length - onIt.length <= 1, `the receipt with another amount: the amount outlined (${said}; ${onIt.length} on it, ${amount.length - onIt.length} elsewhere)`);
  await page.keyboard.press('Escape');
  await page.locator('.dp-dlg').waitFor({ state: 'detached' });
  said = await compare('IMG-20261106-WA0007.jpg');
  ok(said.startsWith('Every part compared is alike'), `the receipt's WhatsApp copy (two thirds the size, a JPEG): every part alike, at 320 × 320 and closer (${said})`);
  await page.keyboard.press('Escape');
  await page.locator('.dp-dlg').waitFor({ state: 'detached' });
  said = await compare('IMG-20261107-WA0012.jpg');
  const shapes = await page.$$eval('.dp-dlg canvas', (cs) => cs.map((c) => [c.width, c.height]));
  // the two pictures turned to match, drawn small and compared
  const alike = async () => page.evaluate(() => {
    const px = (c) => { const s = document.createElement('canvas'); s.width = s.height = 48; const g = s.getContext('2d'); g.drawImage(c, 0, 0, 48, 48); return g.getImageData(0, 0, 48, 48).data; };
    const [a, b] = [...document.querySelectorAll('.dp-dlg canvas')].map(px);
    let d = 0; for (let i = 0; i < a.length; i += 4) d += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]);
    return d / (a.length / 4) / 3;
  });
  let diff = await alike();
  ok(said.startsWith('Every part compared is alike') && shapes.every(([w, h]) => w > h) && diff < 8 && (await page.locator('.dp-dlg').textContent()).includes('shown turned back to match'), `the turned copy: shown turned back, every part alike (${said}; ${JSON.stringify(shapes)}; ${diff.toFixed(1)} of 255 apart)`);
  await page.locator('.dp-dlg').getByRole('button', { name: 'Close' }).click();
  said = await compare('astronaut-mirrored.jpg');
  diff = await alike();
  ok(said.startsWith('Every part compared is alike') && diff < 8, `the mirrored copy: mirrored back, alike (${diff.toFixed(1)} of 255 apart)`);
  await page.keyboard.press('Escape');

  // "Keep this one"
  await tile(page, 'coffee.png').getByRole('button', { name: 'Keep this one' }).click();
  found = await groupsOf(page);
  let g = found.find((x) => x.tiles.some((t) => t.name === 'coffee.png'));
  const orig = g.tiles.find((t) => t.name === name(truth.groups[0].keeper));
  ok(g.tiles[0].name === 'coffee.png' && g.tiles[0].kept && orig.rel === 'The same picture' && orig.marked, `"Keep this one": coffee.png kept, the photo kept before marked as the same picture (${g.tiles.map((t) => `${t.name}:${t.rel}${t.marked ? '*' : ''}`).join(', ')})`);
  await tile(page, name(truth.groups[0].keeper)).getByRole('button', { name: 'Keep this one' }).click();
  found = await groupsOf(page);
  g = found.find((x) => x.tiles.some((t) => t.name === 'coffee.png'));
  ok(g.tiles[0].name === name(truth.groups[0].keeper) && !g.tiles.find((t) => t.name === 'coffee.png').marked, '… and back: a photo chosen to keep is not marked again');

  // the options: edited copies, then turned and mirrored ones, left out; both back
  const shown = (p, want, gone) => p.waitForFunction(([w, g]) => { const ns = [...document.querySelectorAll('.dp-name')].map((n) => n.textContent); return document.querySelector('.dp-group') && w.every((x) => ns.includes(x)) && g.every((x) => !ns.includes(x)); }, [want, gone], { timeout: 60000 });
  await page.getByText('Edited copies too').click();
  await shown(page, ['astronaut-mirrored.jpg'], editedCopies.map(name));
  await done(page);
  // without edited copies: each group without them (a near copy the finer look found changed — the receipt — left out too)
  const noEdit = truth.groups.map((x) => ({ ...x, kind: 'same', members: Object.fromEntries(Object.entries(x.members).filter(([, r]) => !r.startsWith('An edited'))) })).filter((x) => Object.keys(x.members).length);
  bad = against(await groupsOf(page), noEdit);
  ok(!bad.length && (await summary(page)) === `${noEdit.length} groups of copies · ${extra0 - editedCopies.length} extra copies · ${marked0.length} photos marked to remove (${bytes})`, `edited copies left out: the sticker's copy and the receipt with another amount in no group (${await summary(page)}) ${bad.join(' | ')}`);
  await page.getByText('Turned and mirrored copies too').click();
  await shown(page, ['flower-brighter.jpg'], ['astronaut-mirrored.jpg']);
  await done(page);
  const plain = noEdit.filter((x) => x.name !== 'cat' && x.name !== 'astronaut');
  bad = against(await groupsOf(page), plain);
  ok(!bad.length, `turned and mirrored copies left out too: the cat's and the astronaut's groups gone, the others as before ${bad.join(' | ')}`);
  await page.getByText('Edited copies too').click();
  await page.getByText('Turned and mirrored copies too').click();
  await shown(page, ['cat-sticker.jpg', 'astronaut-mirrored.jpg'], []);
  await done(page);
  bad = against(await groupsOf(page));
  ok(!bad.length, `both options back on (one changed while the other compared): every group again ${bad.join(' | ')}`);

  // a device short of memory: a photo that cannot be decoded for a moment, a pair that cannot be compared, a small picture
  // not made — each tried again; what still fails is said, never passed over
  // (no more failures of an op than the workers that ask at once: each fails one call, its retry a moment later answers)
  await page.evaluate(() => { window.__dw.fail = { hash: 3, hashRgba: 2, check: 3, fine: 1, thumb: 2 }; });
  await page.locator('.dp-drop input[type=file]').setInputFiles(PHOTOS.map((f) => join(GAL, f.path)));
  await page.waitForFunction(() => /Reading the photos/.test(document.querySelector('.dp-status')?.textContent || ''), null, { timeout: 30000 });
  await done(page);
  bad = against(await groupsOf(page));
  const failLeft = await page.evaluate(() => window.__dw.fail);
  ok(!bad.length && (await status(page)) === `${PHOTOS.length - 1} photos compared · 1 photo could not be read.` && Object.values(failLeft).every((v) => v === 0), `reads, comparisons and small pictures that fail once are tried again: every group, nothing said missing (${await status(page)}; not yet failed ${JSON.stringify(failLeft)}) ${bad.join(' | ')}`);
  ok((await groupsOf(page)).every((g) => g.tiles.every((t) => t.thumb)), 'every small picture there after its retry');
  await page.evaluate(() => { window.__dw.fail = { check: 1e9 }; });
  await page.getByText('Turned and mirrored copies too').click(); // compared again: the photos are read already
  await page.waitForFunction(() => /could not be compared/.test(document.querySelector('.dp-status')?.textContent || '') && document.querySelector('.dp-progress')?.hidden, null, { timeout: 60000 });
  st0 = await status(page);
  ok(/^\d+ photos compared · 1 photo could not be read · \d+ pairs? of photos that look alike could not be compared — the device may have run short of memory: compare fewer at a time\.$/.test(st0) && (await groupsOf(page)).length === 1, `pairs that cannot be compared at all are counted and said (${st0}); only the exact copies grouped (${(await groupsOf(page)).length} group)`);
  await page.evaluate(() => { window.__dw.fail = {}; });
  await page.getByText('Turned and mirrored copies too').click();
  await page.waitForFunction((n) => document.querySelectorAll('.dp-group').length === n && !/could not be compared/.test(document.querySelector('.dp-status')?.textContent || '') && document.querySelector('.dp-progress')?.hidden, NG, { timeout: 60000 });
  bad = against(await groupsOf(page));
  ok(!bad.length, `compared again: every group as before ${bad.join(' | ')}`);

  // Stop while reading, Stop while comparing
  await page.evaluate(() => { window.__dw.slow.hash = 250; });
  await page.locator('.dp-drop input[type=file]').setInputFiles(PHOTOS.map((f) => join(GAL, f.path)));
  await page.waitForFunction(() => /Reading the photos: [1-9]/.test(document.querySelector('.dp-status')?.textContent || ''), null, { timeout: 30000 });
  await page.getByRole('button', { name: 'Stop' }).click();
  await done(page, 'Stopped reading');
  let st = await status(page);
  let m = /^Stopped reading: the (\d+) photos? read compared \((\d+) photos? not read\)/.exec(st);
  ok(m && +m[1] >= 1 && +m[2] >= 1 && +m[1] + +m[2] <= PHOTOS.length, `Stop while reading: the photos read are compared (${st})`);
  await page.evaluate(() => { window.__dw.slow = { check: 300 }; });
  await page.locator('.dp-drop input[type=file]').setInputFiles(PHOTOS.map((f) => join(GAL, f.path)));
  await page.waitForFunction(() => /Comparing the photos that look alike/.test(document.querySelector('.dp-status')?.textContent || ''), null, { timeout: 60000 });
  await page.getByRole('button', { name: 'Stop' }).click();
  await done(page, 'Stopped comparing');
  st = await status(page);
  ok(st.startsWith(`Stopped comparing: the copies found among ${PHOTOS.length - 1} photos so far`) && (await page.locator('.dp-group').count()) <= NG, `Stop while comparing: the copies found so far shown (${st}; ${await page.locator('.dp-group').count()} groups)`);
  await page.evaluate(() => { window.__dw.slow = {}; });

  // leaving the tab
  const live = await page.evaluate(() => window.__dw.live);
  const kept = await released(page, 'dupphotos');
  const after = await page.evaluate(() => window.__dw.live);
  ok(live === 4 && after === 0, `leaving the tab ends its workers (${live} → ${after})`);
  ok(!kept.length, `leaving the tab lets the small pictures go (${kept.length} kept: ${kept.slice(0, 3).map((b) => b.from).join(', ')})`);
  ok(!page.errors.length, `no page errors ${page.errors.join(' | ')}`);
  await page.close();

  // ------------------------------------------------------------------ a folder (File System Access): moving the copies and back
  const fp = await newPage({ viewport: { width: 1366, height: 900 } });
  await fp.route('**/__gallery/**', (r) => r.fulfill({ path: join(GAL, decodeURIComponent(new URL(r.request().url()).pathname.replace(/^\/__gallery\//, ''))) }));
  await fp.goto(`${base}#/dupphotos`);
  await fp.waitForSelector('.dp-drop');
  const tree = () => fp.evaluate(() => window.__tree().sort((a, b) => a[0].localeCompare(b[0])));
  await fp.evaluate(async ({ files }) => {
    window.__fs = { move: 0, useMove: true, deny: false, granted: false };
    class FH {
      constructor(n, file, parent) { this.kind = 'file'; this.name = n; this._file = file; this._parent = parent; }
      async getFile() { return this._file; }
      async createWritable() { const chunks = []; return { write: async (d) => { chunks.push(d); }, close: async () => { this._file = new File(chunks, this.name, { type: this._file.type }); } }; }
    }
    // the browser's own move, where it has one (window.__fs.useMove)
    Object.defineProperty(FH.prototype, 'move', { configurable: true, get() {
      if (!window.__fs.useMove) return undefined;
      return async (dir, n) => { window.__fs.move++; if (dir._kids.has(n)) throw new DOMException('exists', 'InvalidModificationError'); this._parent._kids.delete(this.name); this.name = n; this._parent = dir; dir._kids.set(n, this); };
    } });
    class DH {
      constructor(n) { this.kind = 'directory'; this.name = n; this._kids = new Map(); }
      async *entries() { for (const e of [...this._kids]) yield e; }
      async *values() { for (const h of [...this._kids.values()]) yield h; }
      async getDirectoryHandle(n, o = {}) { let h = this._kids.get(n); if (!h) { if (!o.create) throw new DOMException(`${n} not found`, 'NotFoundError'); h = new DH(n); this._kids.set(n, h); } return h; }
      async getFileHandle(n, o = {}) { let h = this._kids.get(n); if (!h) { if (!o.create) throw new DOMException(`${n} not found`, 'NotFoundError'); h = new FH(n, new File([], n), this); this._kids.set(n, h); } return h; }
      async removeEntry(n) { if (!this._kids.delete(n)) throw new DOMException(`${n} not found`, 'NotFoundError'); }
      async queryPermission() { return window.__fs.granted ? 'granted' : 'prompt'; }
      async requestPermission() { if (window.__fs.deny) return 'denied'; window.__fs.granted = true; return 'granted'; }
    }
    const root = new DH('Photos');
    for (const f of files) {
      const parts = f.path.split('/'); let d = root;
      for (const p of parts.slice(0, -1)) d = await d.getDirectoryHandle(p, { create: true });
      const b = await (await fetch(`__gallery/${(f.src || f.path).split('/').map(encodeURIComponent).join('/')}`)).blob();
      const n = parts.at(-1);
      d._kids.set(n, new FH(n, new File([b], n, { type: b.type, lastModified: Date.parse(f.time) }), d));
    }
    window.__tree = (d = root, pre = '') => [...d._kids].flatMap(([n, h]) => (h.kind === 'directory' ? window.__tree(h, `${pre}${n}/`) : [[`${pre}${n}`, h._file.size]]));
    window.showDirectoryPicker = async () => root;
  }, { files: [...truth.files, { path: 'Duplicates/coffee.png', src: 'Downloads/coffee.png', time: '2026-11-01T00:00:00Z' }] });
  const before = await tree();
  await fp.getByRole('button', { name: 'Choose a folder' }).click();
  await done(fp);
  bad = against(await groupsOf(fp), truth.groups, 'Photos/');
  ok(!bad.length, `a folder (File System Access): every group as truth.json says, each photo in its folder ${bad.join(' | ')}${bad.length ? ` — the tab said: ${await status(fp)}` : ''}`);
  const notes = (await fp.locator('.dp-notes').textContent());
  ok(notes.includes('1 other file left out (no photos).') && notes.includes('The folder “Duplicates” is left out — it holds the copies moved there (1 photo).'), `the text file and the folder "Duplicates" left out, and said (${notes.slice(0, 160)})`);
  const moveB = fp.getByRole('button', { name: /^Move the \d+ marked photos into “Duplicates”$/ });
  ok(await moveB.textContent() === `Move the ${marked0.length} marked photos into “Duplicates”`, `the move button counts the marked photos (${await moveB.textContent()})`);
  const MOVED = Object.fromEntries(marked0.map((p) => [p, `Duplicates/${name(p) === 'coffee.png' ? 'coffee (2).png' : name(p)}`]));
  const afterMove = before.filter(([p]) => !marked0.includes(p)).concat(marked0.map((p) => [MOVED[p], size(p)])).sort((a, b) => a[0].localeCompare(b[0]));
  for (const [round, useMove] of [['the browser’s move', true], ['copied, then removed', false]]) {
    await fp.evaluate((u) => { window.__fs.useMove = u; }, useMove);
    const m0 = await fp.evaluate(() => window.__fs.move);
    await moveB.click();
    await fp.waitForFunction((n) => [...document.querySelectorAll('.dp-rel')].filter((r) => r.textContent.startsWith('Moved into')).length >= n, marked0.length, { timeout: 30000 });
    const t1 = await tree();
    ok(JSON.stringify(t1) === JSON.stringify(afterMove), `moved (${round}): the ${marked0.length} marked photos in “Duplicates”, whole, "coffee.png" there already so "coffee (2).png" (${t1.filter(([p]) => p.startsWith('Duplicates/')).map(([p]) => p).join(', ')})`);
    ok((await tile(fp, 'coffee.png').textContent()).includes('Moved into Duplicates/coffee (2).png') && await fp.getByRole('button', { name: 'Put them back' }).isVisible(), 'the tiles say where each went; "Put them back"');
    ok((await fp.evaluate(() => window.__fs.move)) - m0 === (useMove ? marked0.length : 0), `${useMove ? 'the browser’s move used' : 'no move: copied'} (${(await fp.evaluate(() => window.__fs.move)) - m0})`);
    await fp.getByRole('button', { name: 'Put them back' }).click();
    await fp.waitForFunction(() => ![...document.querySelectorAll('.dp-rel')].some((r) => r.textContent.startsWith('Moved into')), null, { timeout: 30000 });
    const t2 = await tree();
    ok(JSON.stringify(t2) === JSON.stringify(before), `put back (${round}): every photo where it was, under its own name ${JSON.stringify(t2.filter((x) => !before.some((y) => y[0] === x[0])))}`);
  }
  await fp.evaluate(() => { window.__fs.granted = false; window.__fs.deny = true; });
  await moveB.click();
  await fp.waitForFunction(() => /did not allow changes to Photos: nothing was moved/.test(document.querySelector('.toast')?.textContent || ''), null, { timeout: 10000 }).catch(() => {});
  ok(/did not allow changes to Photos: nothing was moved/.test(await fp.locator('.toast').last().textContent().catch(() => '')) && JSON.stringify(await tree()) === JSON.stringify(before), 'leave to change the folder refused: nothing moved, and said');
  ok(!fp.errors.length, `folder: no page errors ${fp.errors.join(' | ')}`);

  // the webkitdirectory input (no File System Access): the photos with their paths, no moving
  await fp.evaluate(() => { window.showDirectoryPicker = undefined; });
  const chooser = fp.waitForEvent('filechooser');
  await fp.getByRole('button', { name: 'Choose a folder' }).click();
  await (await chooser).setFiles(GAL);
  await done(fp);
  bad = against(await groupsOf(fp), truth.groups, 'Photos/');
  ok(!bad.length, `a folder without File System Access (webkitdirectory): every group, its paths ${bad.join(' | ')}${bad.length ? ` — the tab said: ${await status(fp)}` : ''}`);
  ok(await fp.getByRole('button', { name: /^Move the/ }).isHidden() && (await fp.locator('.dp-movenote').textContent()).startsWith('This browser cannot move files for you'), `no moving there, and said (${await fp.locator('.dp-movenote').textContent()})`);
  // a folder dropped on the tab
  await fp.evaluate(async (files) => {
    const blobs = await Promise.all(files.map(async (f) => [f, await (await fetch(`__gallery/${f.path.split('/').map(encodeURIComponent).join('/')}`)).blob()]));
    const fileEntry = (f, b) => { const n = f.path.split('/').at(-1); return { isFile: true, isDirectory: false, name: n, file: (res) => res(new File([b], n, { type: b.type, lastModified: Date.parse(f.time) })) }; };
    const dirEntry = (n, kids) => ({ isFile: false, isDirectory: true, name: n, createReader: () => { let given = false; return { readEntries: (res) => { res(given ? [] : kids); given = true; } }; } });
    const tree = new Map();
    for (const [f, b] of blobs) { const d = f.path.split('/').slice(0, -1).join('/'); if (!tree.has(d)) tree.set(d, []); tree.get(d).push(fileEntry(f, b)); }
    const root = dirEntry('Dropped', [...tree].map(([d, kids]) => dirEntry(d, kids)));
    const ev = new Event('drop', { bubbles: true, cancelable: true });
    Object.defineProperty(ev, 'dataTransfer', { value: { items: [{ webkitGetAsEntry: () => root }], types: ['Files'], files: [] } });
    document.querySelector('.dp-drop').dispatchEvent(ev);
  }, PHOTOS);
  await fp.waitForFunction(() => [...document.querySelectorAll('.dp-where')].some((w) => w.textContent.startsWith('Dropped/')), null, { timeout: 60000 });
  await done(fp);
  bad = against(await groupsOf(fp), truth.groups, 'Dropped/');
  ok(!bad.length, `a folder dropped on the tab: every group, its folders ${bad.join(' | ')}${bad.length ? ` — the tab said: ${await status(fp)}` : ''}`);
  ok(!fp.errors.length, `folders: no page errors ${fp.errors.join(' | ')}`);
  await fp.close();

  // ------------------------------------------------------------------ WCAG 2.2 A / AA, both themes: the groups, the side-by-side view
  for (const scheme of ['light', 'dark']) {
    const ax = await newPage({ viewport: { width: 1366, height: 900 }, colorScheme: scheme, bypassCSP: true });
    await ax.goto(`${base}#/dupphotos`);
    await ax.waitForSelector('.dp-drop');
    const some = truth.groups.filter((x) => x.name === 'cat' || x.name === 'astronaut').flatMap((x) => [x.keeper, ...Object.keys(x.members)]);
    await ax.locator('.dp-drop input[type=file]').setInputFiles([...some, truth.broken[0]].map((p) => join(GAL, p)));
    await done(ax);
    await ax.addScriptTag({ content: AXE });
    const run = () => ax.evaluate(async (tags) => (await window.axe.run(document, { runOnly: { type: 'tag', values: tags }, resultTypes: ['violations'] })).violations.map((x) => `${x.id}: ${x.nodes.slice(0, 2).map((n) => n.target.join(' ')).join(', ')}`), TAGS);
    let vv = await run();
    ok(!vv.length, `${scheme}: no WCAG 2.2 A / AA violations with the groups shown ${vv.join(' | ')}`);
    await ax.locator('.dp-tile', { has: ax.locator('.dp-name', { hasText: 'cat-sticker.jpg' }) }).getByRole('button', { name: 'Compare' }).click();
    await ax.waitForFunction(() => /differ|alike/.test(document.querySelector('.dp-diff')?.textContent || ''), null, { timeout: 30000 });
    vv = await run();
    ok(!vv.length, `${scheme}: none with the side-by-side view open ${vv.join(' | ')}`);
    await ax.close();
  }

  // ------------------------------------------------------------------ the phone
  const ph = await phoneLayout(ctx, 'dupphotos', { ready: '.dp-drop', before: async (p) => {
    await p.addInitScript(watchWorkers);
    await p.addInitScript(() => Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 8 }));
    await p.reload(); await p.waitForSelector('.dp-drop');
    const some = [truth.groups[0], truth.groups[2]].flatMap((x) => [x.keeper, ...Object.keys(x.members)]);
    await p.locator('.dp-drop input[type=file]').setInputFiles(some.map((pth) => join(GAL, pth)));
    await done(p);
  } });
  ok(await ph.getByRole('button', { name: 'Choose a folder' }).count() === 0, 'phone: no folder button (a phone\'s picker chooses many photos)');
  ok((await ph.evaluate(() => window.__dw.made)) === 2, `phone: two workers (${await ph.evaluate(() => window.__dw.made)})`);
  ok(await ph.getByRole('button', { name: /^Move the/ }).isHidden() && (await ph.locator('.dp-movenote').textContent()).includes('Photos app'), 'phone: no moving — remove the marked ones in the Photos app, said');
  const cols = await ph.$$eval('.dp-group:first-child .dp-tile', (els) => [...new Set(els.map((e) => Math.round(e.getBoundingClientRect().left)))].length);
  ok(cols === 2, `phone: the photos of a group in two columns (${cols})`);
  const small = await ph.$$eval('.dp-check, .dp-tile .btn, .dp-chips [role=radio]', (bs) => bs.filter((b) => b.getBoundingClientRect().width).map((b) => { const r = b.getBoundingClientRect(); return [(b.textContent || '').trim(), Math.round(r.width), Math.round(r.height)]; }).filter(([, w, h]) => w < 44 || h < 44));
  ok(!small.length, `phone: Remove, Keep this one, Compare and the filters 44 px and more (${JSON.stringify(small.slice(0, 4))})`);
  await ph.locator('.dp-tile .btn', { hasText: 'Compare' }).first().click();
  await ph.locator('.dp-dlg[open]').waitFor();
  const full = await ph.evaluate(() => { const r = document.querySelector('.dp-dlg').getBoundingClientRect(); return Math.round(r.width) === innerWidth && Math.round(r.height) === innerHeight; });
  ok(full, 'phone: the side-by-side view fills the screen, one photo above the other');
  ok(!ph.errors.length, `phone: no page errors ${ph.errors.join(' | ')}`);
  await ph.close();
};
