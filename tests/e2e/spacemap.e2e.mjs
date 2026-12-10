// Folder Space Map (#/spacemap, PC only; potentials #102): the tab end to end on made-up folders whose every size and date is
// known — File System Access handles (the folder picker and a drop), the FileSystemEntry API (a drop without handles) and the
// webkitdirectory input (a real folder). What the map shows is held to d3-hierarchy itself: its treemap of the same folder at
// the canvas's size, every box sampled in the canvas's pixels (the kind's colour, an open folder's header); opening a folder
// and going up; the contents list, the biggest, oldest and newest files, kinds, extensions, a kind shown alone, the tooltip,
// a file chosen; duplicates with real contents (same size, same first 4 MB, different tails, a file changed since it was
// read) and their CSV; Stop; folders and files that cannot be read; a picker refused; 60,000 files; leaving lets go of the
// engine and the hash worker; nothing fetched before a folder is chosen; WCAG 2.2 A / AA in both themes; phones are told
// it is for computers. The engine's boxes are held to d3 bit for bit in the unit suite (tests/unit/spacemap.test.mjs).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { readPng } from '../lib/png.mjs';
import { pcOnlyOnPhone } from './_pconly.mjs';
const d3 = createRequire(import.meta.url)('d3-hierarchy');
const AXE = readFileSync(new URL('../../node_modules/axe-core/axe.min.js', import.meta.url), 'utf8');
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa'];

// ---- the made-up home folder: sizes in bytes (no two files alike), days since each changed; `c` = real contents
const MB = 2 ** 20, GB = 2 ** 30;
let seed = 17;
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
let bump = 0;
const F = (name, size, days, more = {}) => ({ f: name, s: Math.floor(size) + (bump += 13), t: days, ...more });
const D = (name, kids, more = {}) => ({ d: name, k: kids, ...more });
const many = (n, mk) => Array.from({ length: n }, (_, i) => mk(i));
const A6 = 6 * MB + 123, B = 100001;
const TREE = D('Home', [
  D('Videos', [
    D('Family', many(10, (i) => F(`clip-${i + 1}.mp4`, (0.2 + rnd() * 2.3) * GB, 30 + i * 40))),
    D('Films', many(6, (i) => F(`film-${i + 1}.mkv`, (1 + rnd() * 3) * GB, 400 + i * 90))),
    F('wedding.mov', 6.4 * GB, 2200),
  ]),
  D('Pictures', [2023, 2024, 2025].map((y) => D(String(y), many(40, (i) => F(`IMG_${y}${String(i).padStart(4, '0')}.jpg`, (1.5 + rnd() * 5.5) * MB, (2026 - y) * 365 + i))))),
  D('Music', ['Album A', 'Album B'].map((a, j) => D(a, many(12, (i) => F(`${String(i + 1).padStart(2, '0')} Track.flac`, (20 + rnd() * 25) * MB, 900 + j * 30 + i))))),
  D('Documents', [...many(20, (i) => F(`report-${i + 1}.pdf`, (50 + rnd() * 4000) * 1024, 10 + i * 20)), ...many(10, (i) => F(`sheet-${i + 1}.xlsx`, (20 + rnd() * 900) * 1024, 5 + i * 30)),
    D('Old', many(15, (i) => F(`letter-${i + 1}.docx`, (15 + rnd() * 200) * 1024, 3000 + i * 50)))]),
  D('Downloads', [F('ubuntu-26.04-desktop-amd64.iso', 6.1 * GB, 60), F('setup.exe', 180 * MB, 200), F('archive.zip', 1.3 * GB, 400), ...many(12, (i) => F(`download-${i + 1}.pdf`, (100 + rnd() * 3000) * 1024, i * 9))]),
  D('Projects', [D('models', [F('llama-3-8b.gguf', 4.7 * GB, 120)]), D('site', [D('node_modules', many(10, (i) => D(`pkg-${i}`, many(15, (j) => F(`index-${j}.js`, (2 + rnd() * 60) * 1024, 100)))))])]),
  D('Dupes', [
    D('One', [{ f: 'dup-a1.bin', s: A6, t: 50, c: { seed: 11 } }, { f: 'b1.dat', s: B, t: 51, c: { seed: 21 } }, { f: 'e1.txt', s: 0, t: 52 }, { f: 'b4.dat', s: B + 1, t: 61, c: { seed: 24 } }]),
    D('Two', [{ f: 'copy of dup-a.bin', s: A6, t: 53, c: { seed: 11 } }, { f: 'b2.dat', s: B, t: 54, c: { seed: 21 } }, { f: 'e2.txt', s: 0, t: 55 }, D('Near', [{ f: 'near-a.bin', s: A6, t: 56, c: { seed: 11, tail: 12 } }, { f: 'readme.txt', s: 10, t: 56, c: { seed: 5 } }])]),
    { f: 'dup-a2.bin', s: A6, t: 57, c: { seed: 11 } }, { f: 'b3.dat', s: B, t: 58, c: { seed: 22 } }, { f: 'grows.log', s: B + 1, t: 59, c: { seed: 23 }, g: 'grow' }, { f: 'c.bin', s: 77777, t: 60, c: { seed: 31 } },
  ]),
  F('notes.txt', 4300, 2), F('.bashrc', 3800, 700),
]);
// the tab's map (src/tools/spacemap.ts: MAP) and the kinds' colours in the light theme (src/tools/spacemap.css)
const MAP = { hdr: 18, pad: 2, gap: 1, minw: 40, minh: 16, min: 1, ratio: 1 };
const COLOURS = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#8a93a3'], FOLDER = '#dde1ea', DIM = '#e4e7ee';
const KIND = { mp4: 0, mkv: 0, mov: 0, jpg: 1, flac: 2, pdf: 3, xlsx: 3, docx: 3, txt: 3, zip: 4, iso: 4, exe: 5, gguf: 6, js: 6, log: 6 };
const kindOf = (name) => { const m = /\.([^.]+)$/.exec(name); return m && m.index > 0 ? KIND[m[1].toLowerCase()] ?? 7 : 7; };
const NOW = Date.UTC(2026, 11, 1);

// ---- what is in it, worked out here
const files = [];
(function walk(n, path) { for (const k of n.k) { if (k.d !== undefined) walk(k, `${path}/${k.d}`); else files.push({ ...k, path: `${path}/${k.f}` }); } })(TREE, 'Home');
const folderCount = (function count(n) { return n.k.filter((k) => k.d !== undefined).reduce((s, k) => s + 1 + count(k), 0); })(TREE);
const total = files.reduce((s, f) => s + f.s, 0);
const sub = (name) => TREE.k.find((k) => k.d === name);
/** d3's boxes of a folder at the canvas's size (the tab's padding: no header on the folder shown, one on each folder that opens) */
function d3boxes(node, w, h) {
  const root = d3.hierarchy(node, (d) => (d.k && d.k.length ? d.k : null)).sum((d) => (d.f !== undefined ? d.s : 0)).sort((a, b) => b.value - a.value);
  const opens = (n) => !!n.children && n.x1 - n.x0 >= MAP.minw && n.y1 - n.y0 >= MAP.hdr + MAP.minh;
  d3.treemap().size([w, h]).tile(d3.treemapSquarify.ratio(MAP.ratio)).paddingInner(MAP.gap)
    .paddingTop((n) => (n.depth === 0 ? MAP.pad : opens(n) ? MAP.hdr : 0)).paddingLeft((n) => (n.depth === 0 || opens(n) ? MAP.pad : 0))
    .paddingRight((n) => (n.depth === 0 || opens(n) ? MAP.pad : 0)).paddingBottom((n) => (n.depth === 0 || opens(n) ? MAP.pad : 0))(root);
  const shown = [];
  const q = [root];
  while (q.length) {
    const n = q.shift();
    for (const c of n.children || []) {
      if (c.x1 - c.x0 < MAP.min || c.y1 - c.y0 < MAP.min) continue;
      const open = c.data.d !== undefined && opens(c);
      shown.push({ n: c, open });
      if (open) q.push(c);
    }
  }
  return { root, shown };
}
/** the tab's sizes (fmtBytes of src/ui.ts) */
const fmt = (n) => { const u = ['B', 'KB', 'MB', 'GB', 'TB']; let i = 0; while (n >= 1024 && i < u.length - 1) { n /= 1024; i++; } return `${i ? n.toFixed(n < 10 ? 2 : n < 100 ? 1 : 0) : n} ${u[i]}`; };
const dayText = (t) => new Date(NOW - t * 86400000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: process.env.E2E_TZ || 'UTC' });
const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const near = (px, c, tol = 3) => hex(c).every((v, i) => Math.abs(v - px[i]) <= tol);
// siblings of different sizes, so that their order is certain (the scan reads folders at once, in no set order)
(function distinct(n) { const v = n.k.map((k) => (k.d !== undefined ? (function sz(x) { return x.k.reduce((s, y) => s + (y.d !== undefined ? sz(y) : y.s), 0); })(k) : k.s)).filter((x) => x > 0); if (new Set(v).size !== v.length) throw new Error(`two items of one size in ${n.d}`); n.k.forEach((k) => k.d !== undefined && distinct(k)); })(TREE);

// in the page: handles made of the specification above (File System Access), or entries (a drop without handles)
const BUILD = `
window.__smBytes = (c, size) => {
  const out = new Uint8Array(size), tailAt = c.tail ? size - 1048576 : size;
  let x = (Math.imul(c.seed, 2654435761) >>> 0) || 1;
  for (let i = 0; i < size; i++) {
    if (i === tailAt) x = (Math.imul(c.tail, 2654435761) >>> 0) || 1;
    x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0;
    out[i] = x & 255;
  }
  return out;
};
window.__smHandles = (spec, o = {}) => {
  const NOW = ${NOW};
  const mk = (n) => {
    if (n.d !== undefined) {
      const kids = n.k.map(mk);
      return { kind: 'directory', name: n.d,
        async *entries() {
          if (n.x === 'deny') throw new DOMException('The system keeps it closed.', 'NotAllowedError');
          for (const k of kids) { if (o.delay) await new Promise((r) => setTimeout(r, o.delay)); yield [k.name, k]; }
        },
        async getFileHandle(name) { const k = kids.find((x) => x.kind === 'file' && x.name === name); if (!k) throw new DOMException('gone', 'NotFoundError'); return k; } };
    }
    let calls = 0;
    return { kind: 'file', name: n.f, async getFile() {
      calls++;
      if (o.delay || o.fileDelay) await new Promise((r) => setTimeout(r, o.delay || o.fileDelay));
      if (n.x === 'fail') throw new DOMException('It cannot be read.', 'NotReadableError');
      const size = n.g === 'grow' && calls > 1 ? n.s + 10 : n.s, lm = NOW - n.t * 86400000;
      if (n.c) return new File([window.__smBytes(n.c, size)], n.f, { lastModified: lm });
      return { size, lastModified: lm, name: n.f }; // a large file: its size and date, no contents
    } };
  };
  return mk(spec);
};
window.__smEntries = (spec) => {
  const NOW = ${NOW};
  const mk = (n) => {
    if (n.d !== undefined) {
      const kids = n.k.map(mk);
      return { isFile: false, isDirectory: true, name: n.d,
        createReader() { let i = 0; return { readEntries(ok) { const part = kids.slice(i, i + 3); i += 3; setTimeout(() => ok(part), 0); } }; },
        getFile(name, _o, ok, bad) { const k = kids.find((x) => x.isFile && x.name === name); k ? ok(k) : bad(new DOMException('gone', 'NotFoundError')); } };
    }
    const lm = NOW - n.t * 86400000;
    return { isFile: true, isDirectory: false, name: n.f, file(ok) { ok(new File([n.c ? window.__smBytes(n.c, n.s) : new Uint8Array(n.s)], n.f, { lastModified: lm })); } };
  };
  return mk(spec);
};
window.__smBig = (folders, nfiles, seed) => {
  let s = seed;
  const r = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
  const dirs = [{ kind: 'directory', name: 'Big', kids: [] }];
  for (let i = 1; i < folders; i++) { const d = { kind: 'directory', name: 'd' + i, kids: [] }; dirs[Math.floor(r() * i)].kids.push(d); dirs.push(d); }
  for (let i = 0; i < nfiles; i++) { const size = 1 + Math.floor(r() * r() * 5e7), name = 'f' + i + '.jpg'; dirs[Math.floor(r() * folders)].kids.push({ kind: 'file', name, async getFile() { return { size, lastModified: 1.7e12 + i, name }; } }); }
  for (const d of dirs) { const kids = d.kids; d.entries = async function* () { for (const k of kids) yield [k.name, k]; }; }
  return dirs[0];
};`;

export default async ({ base, page: newPage, ok, download, tmp, released, devices }) => {
  const page = await newPage({ viewport: { width: 1400, height: 1000 }, permissions: ['clipboard-read', 'clipboard-write'] });
  const asked = [];
  page.on('request', (r) => asked.push(r.url()));
  await page.addInitScript(BUILD);
  await page.goto(base + '#/spacemap');
  await page.getByRole('button', { name: 'Choose a folder', exact: true }).waitFor();
  await page.waitForTimeout(300);
  const engines = () => asked.filter((u) => /\.wasm(\?|$)|hash\.worker/.test(u));
  ok(!engines().length, `nothing but the tab's code before a folder is chosen (${engines().join(', ') || 'no engine'})`);

  // ------------------------------------------------------------------ a folder chosen with the picker
  await page.evaluate((spec) => { window.showDirectoryPicker = async () => window.__smHandles(spec); }, TREE);
  await page.getByRole('button', { name: 'Choose a folder', exact: true }).click();
  const status = page.locator('.sm-status').first();
  await page.locator('.sm-canvas').waitFor({ state: 'visible', timeout: 60000 });
  const st = await status.textContent();
  ok(st.includes(`Read ${files.length.toLocaleString('en-GB')} files`) && st.includes(`in ${folderCount + 1} folders`), `the folder read: ${files.length} files in ${folderCount + 1} folders (${st})`);
  const head = await page.locator('.sm-head').textContent();
  ok(head.includes(`${files.length.toLocaleString('en-GB')} files`) && head.includes(`${folderCount} folders inside`), `the folder's totals (${head})`);
  const ts = files.map((f) => f.t);
  ok(head.endsWith(`newest ${dayText(Math.min(...ts))}, oldest ${dayText(Math.max(...ts))}`), `its newest and oldest file (${head})`);
  ok(await page.locator('.sm-crumbs').textContent() === 'Home' && await page.getByRole('button', { name: 'Up', exact: true }).isDisabled(), 'the folder shown: Home, nothing above it');

  // the map put just under the sticky tab rows (whatever the page's scroll), its box on the screen
  const place = async (p = page) => {
    await p.evaluate(() => { const c = document.querySelector('.sm-canvas'), navh = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--navh')) || 160; window.scrollBy(0, c.getBoundingClientRect().top - navh - 12); });
    await p.waitForTimeout(50);
    return p.locator('.sm-canvas').boundingBox();
  };
  const shot = async (p = page) => { const bb = await place(p); return readPng(await p.screenshot({ clip: bb })); };
  // the map against d3's treemap of the same folder: each box's colour where d3 puts it
  const sample = async (node, label) => {
    await page.mouse.move(2, 2);
    await page.waitForTimeout(80);
    const cv = page.locator('.sm-canvas');
    const { w, h } = await cv.evaluate((c) => ({ w: c.clientWidth, h: c.clientHeight }));
    const png = await shot();
    const px = (x, y) => { const i = (Math.round(y) * png.width + Math.round(x)) * 4; return [png.data[i], png.data[i + 1], png.data[i + 2]]; };
    const { shown } = d3boxes(node, w, h);
    let filesOk = 0, filesSeen = 0, foldersOk = 0, foldersSeen = 0;
    const bad = [];
    for (const { n, open } of shown) {
      const x0 = Math.round(n.x0), x1 = Math.round(n.x1), y0 = Math.round(n.y0), y1 = Math.round(n.y1);
      if (n.data.f !== undefined && x1 - x0 >= 6 && y1 - y0 >= 40) {
        filesSeen++;
        const got = px(x1 - 2, y1 - 2), want = COLOURS[kindOf(n.data.f)];
        if (near(got, want)) filesOk++; else bad.push(`${n.data.f} ${got} ≠ ${want}`);
      } else if (open && x1 - x0 >= 60) {
        foldersSeen++;
        const got = px(x1 - 3, y0 + 2);
        if (near(got, FOLDER)) foldersOk++; else bad.push(`${n.data.d} header ${got}`);
      }
    }
    ok(filesSeen >= 5 && filesOk === filesSeen && foldersOk === foldersSeen && foldersSeen >= 2, `${label}: ${filesOk} of ${filesSeen} file boxes in their kind's colour and ${foldersOk} of ${foldersSeen} open folders' headers where d3-hierarchy puts them (${w} × ${h})${bad.length ? ' — ' + bad.slice(0, 4).join(' | ') : ''}`);
    return { w, h, shown };
  };
  const at = await sample(TREE, 'Home');

  // the contents, largest first
  const sizeOf = (n) => (n.d !== undefined ? n.k.reduce((s, k) => s + sizeOf(k), 0) : n.s);
  const kidsWant = [...TREE.k].sort((a, b) => sizeOf(b) - sizeOf(a)).map((k) => k.d ?? k.f);
  const kidsGot = await page.locator('.sm-kids tbody tr td.sm-name .sm-link').allTextContents();
  ok(JSON.stringify(kidsGot) === JSON.stringify(kidsWant), `what fills Home, largest first (${kidsGot.join(', ')})`);
  const sizesGot = await page.locator('.sm-kids tbody tr').evaluateAll((rows) => rows.map((r) => r.children[2].textContent));
  const sizesWant = [...TREE.k].sort((a, b) => sizeOf(b) - sizeOf(a)).map((k) => fmt(sizeOf(k)));
  ok(JSON.stringify(sizesGot) === JSON.stringify(sizesWant), `each one's size (${sizesGot.slice(0, 4).join(', ')} …)`);
  const pct = await page.locator('.sm-kids tbody tr').first().locator('.sm-pct').textContent();
  ok(pct === `${Math.round((sizeOf(TREE.k.find((k) => k.d === kidsWant[0])) / total) * 100)} %`, `its share of Home (${pct})`);

  // biggest, oldest, newest
  const listNames = () => page.locator('.sm-files tbody .sm-link').allTextContents();
  const sorted = [...files].sort((a, b) => b.s - a.s);
  ok(sorted.slice(0, 51).every((f, i, a) => !i || a[i - 1].s > f.s), 'the test folder: the 51 largest files of different sizes');
  const bySize = sorted.slice(0, 50).map((f) => f.f);
  ok(JSON.stringify(await listNames()) === JSON.stringify(bySize), `the 50 biggest files in order (${(await listNames()).slice(0, 3).join(', ')} …)`);
  await page.getByRole('radio', { name: 'Oldest' }).click();
  const byOld = [...files].sort((a, b) => b.t - a.t || 0).slice(0, 50).map((f) => f.f);
  const gotOld = await listNames();
  ok(gotOld.slice(0, 20).join() === byOld.slice(0, 20).join(), `the oldest files first (${gotOld.slice(0, 3).join(', ')} …)`);
  const oldNote = await page.getByText(/not changed for over two years/).textContent();
  ok(/Of these 50, 50 files \(/.test(oldNote), `the files not changed for over two years counted (${oldNote})`);
  await page.getByRole('radio', { name: 'Newest' }).click();
  const gotNew = await listNames();
  const byNew = [...files].sort((a, b) => a.t - b.t).slice(0, 7).map((f) => f.f); // days 0, 2, 5, 9, 10, 18, 27: no ties
  ok(gotNew.slice(0, 7).join() === byNew.join(), `the newest files first (${gotNew.slice(0, 4).join(', ')} …)`);
  const csv = readFileSync(await download(page, () => page.getByRole('button', { name: 'Save the list (.csv)' }).click()), 'utf8');
  const rows = csv.split('\r\n');
  ok(csv.startsWith('\ufeffFile,Folder,Bytes,Size,Changed\r\n') && rows.length === 52 && rows[1].startsWith(`${byNew[0]},Home/Downloads,${files.find((f) => f.f === byNew[0]).s},`) && rows.some((r) => r.startsWith('notes.txt,Home,')),
    `the list saved as CSV for Excel (${rows[1]})`);
  await page.getByRole('radio', { name: 'Biggest' }).click();

  // kinds: a kind shown alone
  const legend = await page.locator('.sm-kind .sm-kind-name').allTextContents();
  ok(legend[0] === 'Videos' && legend.includes('Pictures') && legend.includes('Archives & disk images'), `the kinds, largest first (${legend.join(', ')})`);
  await page.getByRole('button', { name: /Pictures/ }).first().click();
  ok(await page.getByRole('button', { name: /Pictures/ }).first().getAttribute('aria-pressed') === 'true', 'a kind chosen: pressed');
  {
    await page.mouse.move(2, 2);
    const png = await shot();
    const px = (x, y) => { const i = (Math.round(y) * png.width + Math.round(x)) * 4; return [png.data[i], png.data[i + 1], png.data[i + 2]]; };
    const vid = at.shown.find((b) => b.n.data.f === 'wedding.mov').n;
    ok(near(px(Math.round(vid.x1) - 2, Math.round(vid.y1) - 2), DIM), 'Pictures alone: a video\'s box greyed out');
  }
  await page.getByRole('button', { name: /Pictures/ }).first().click();
  ok(await page.getByRole('button', { name: /Pictures/ }).first().getAttribute('aria-pressed') === 'false', 'chosen again: every kind back');
  await page.locator('.sm-exts summary').click();
  const ext1 = await page.locator('.sm-ext-table tbody tr').first().locator('td').allTextContents();
  ok(ext1[0] === '.mkv' || ext1[0] === '.mp4', `the extensions that fill it most (${ext1.join(' | ')})`);

  // the tooltip, opening a folder, going up
  {
    const bb = await place();
    const wed = at.shown.find((b) => b.n.data.f === 'wedding.mov').n;
    await page.mouse.move(bb.x + (wed.x0 + wed.x1) / 2, bb.y + (wed.y0 + wed.y1) / 2);
    await page.locator('.sm-tip:not([hidden])').waitFor();
    const tipText = await page.locator('.sm-tip').textContent();
    ok(tipText.includes('wedding.mov') && tipText.includes('Videos ·') && tipText.includes('6.40 GB'), `hovering a file: what it is (${tipText})`);
    const vids = at.shown.find((b) => b.n.data.d === 'Videos').n;
    await page.mouse.move(bb.x + vids.x0 + 30, bb.y + vids.y0 + 8);
    await page.waitForTimeout(80);
    const tip2 = await page.locator('.sm-tip').textContent();
    ok(tip2.includes('Click to open it') && tip2.startsWith('Videos'), `hovering a folder's header: open it (${tip2})`);
    await page.mouse.click(bb.x + vids.x0 + 30, bb.y + vids.y0 + 8);
    await page.waitForFunction(() => document.querySelector('.sm-crumbs').textContent.replace(/\s/g, '') === 'Home›Videos');
    ok(await page.locator('.sm-kids h2, .sm-h2').first().textContent() === 'What fills Videos', 'a folder clicked: it is shown, its contents listed');
  }
  await sample(sub('Videos'), 'Videos opened');
  await page.getByRole('button', { name: 'Up', exact: true }).click();
  await page.waitForFunction(() => document.querySelector('.sm-crumbs').textContent === 'Home');
  ok(true, 'Up: back to Home');
  await page.getByRole('button', { name: 'Pictures', exact: true }).click();
  await page.waitForFunction(() => document.querySelector('.sm-crumbs').textContent.includes('Pictures'));
  await page.locator('.sm-canvas').click({ button: 'right', position: { x: 50, y: 50 } });
  await page.waitForFunction(() => document.querySelector('.sm-crumbs').textContent === 'Home');
  ok(true, 'a folder opened from the list; a right-click on the map goes up');
  await page.getByRole('button', { name: 'Music', exact: true }).click();
  await page.waitForFunction(() => document.querySelector('.sm-crumbs').textContent.includes('Music'));
  await page.locator('.sm-head').click(); // nothing focused: Backspace still goes up
  await page.keyboard.press('Backspace');
  await page.waitForFunction(() => document.querySelector('.sm-crumbs').textContent === 'Home');
  ok(true, 'Backspace goes up');

  // a file chosen from the list: its folder opened, the file chosen, its path copied
  await page.locator('.sm-files .sm-link', { hasText: 'film-1.mkv' }).click();
  await page.waitForFunction(() => document.querySelector('.sm-crumbs').textContent.includes('Films'));
  const selText = await page.locator('.sm-sel').textContent();
  const film1 = files.find((f) => f.f === 'film-1.mkv');
  ok(selText.includes('Home/Videos/Films/film-1.mkv') && selText.includes(`${film1.s.toLocaleString('en-GB')} bytes`) && /changed \d+ \w+ 20\d\d/.test(selText), `a file of the list shown on the map: its folder open, the file chosen (${selText.slice(0, 120)})`);
  await page.getByRole('button', { name: 'Copy the path' }).click();
  const clip = await page.evaluate(() => navigator.clipboard.readText());
  ok(clip === 'Home/Videos/Films/film-1.mkv', `the path copied (${clip})`);
  await page.locator('.sm-crumbs button', { hasText: 'Home' }).click();
  await page.waitForFunction(() => document.querySelector('.sm-crumbs').textContent === 'Home');

  // ------------------------------------------------------------------ duplicates
  await page.getByRole('button', { name: 'Find duplicate files in Home' }).click();
  await page.waitForFunction(() => /group|No duplicates/.test(document.querySelectorAll('.sm-status')[1]?.textContent || ''), null, { timeout: 120000 });
  const dupText = await page.locator('.sm-status').nth(1).textContent();
  const free = 2 * A6 + B;
  ok(/^2 groups of identical files in Home/.test(dupText), `duplicates: two groups (${dupText})`);
  ok(/1 file changed since the folder was read/.test(dupText), 'a file that changed since it was read is left out, and said');
  const groups = await page.locator('.sm-dup-list > li').evaluateAll((els) => els.map((e) => [...e.querySelectorAll('.sm-link')].map((b) => b.textContent).sort()));
  ok(JSON.stringify(groups) === JSON.stringify([['Home/Dupes/One/dup-a1.bin', 'Home/Dupes/Two/copy of dup-a.bin', 'Home/Dupes/dup-a2.bin'], ['Home/Dupes/One/b1.dat', 'Home/Dupes/Two/b2.dat']]),
    `the identical files, the group that frees the most first — not near-a.bin (same size and first 4 MB, another tail), not b3.dat (same size), not b4.dat (the one left of its size), not the empty files (${JSON.stringify(groups)})`);
  ok(dupText.includes('could be freed'), `what could be freed (${free} bytes)`);
  const dcsv = readFileSync(await download(page, () => page.locator('.sm-dupes ~ .row').getByRole('button', { name: 'Save the list (.csv)' }).click()), 'utf8');
  ok(dcsv.split('\r\n').filter(Boolean).length === 6 && dcsv.includes(`1,3,${A6},`) && dcsv.includes('Home/Dupes/Two/copy of dup-a.bin'), 'the duplicates saved as CSV');
  ok(asked.some((u) => /hash\.worker/.test(u)) && asked.some((u) => /devcore-folders/.test(u)), 'the engine and the hash worker fetched only now');
  // a duplicate shown on the map: its folder opened; the list stays, named for the folder it is of
  await page.locator('.sm-dup-list .sm-link', { hasText: 'Home/Dupes/One/dup-a1.bin' }).click();
  await page.waitForFunction(() => document.querySelector('.sm-crumbs').textContent.replace(/\s/g, '') === 'Home›Dupes›One');
  ok((await page.locator('.sm-sel').textContent()).includes('Home/Dupes/One/dup-a1.bin') && await page.locator('.sm-dup-list > li').count() === 2
    && await page.getByRole('heading', { name: 'Duplicate files in Home' }).isVisible() && await page.getByRole('button', { name: 'Find duplicate files in One' }).isVisible(),
    'a duplicate shown on the map: its folder open, the list still there under "Duplicate files in Home", the button for One');

  // Read it again: the same totals, the duplicates gone with the old list
  await page.getByRole('button', { name: 'Read it again' }).click();
  await page.waitForFunction(() => /^Read /.test(document.querySelector('.sm-status').textContent), null, { timeout: 60000 });
  ok((await status.textContent()).includes(`Read ${files.length.toLocaleString('en-GB')} files`), 'read again: the same files');
  ok(await page.locator('.sm-dup-list > li').count() === 0 && await page.locator('.sm-status').nth(1).textContent() === '' && await page.getByRole('heading', { name: 'Duplicate files in Home' }).isVisible(),
    'read again: the duplicates of the old list gone');
  ok(!page.errors.length, `no page errors ${page.errors.join(' | ')}`);

  // leaving lets go of the engine and the hash worker
  await page.goto(base + '#/zip');
  await page.waitForTimeout(300);
  const live = await page.evaluate(() => globalThis.__superutilsLive?.());
  ok(live && !live.workers && !(live.resources || []).some((r) => /devcore-folders|hash/.test(String(r))), `left: no worker, no engine kept (${JSON.stringify(live)})`);
  const held = await released(page, 'spacemap');
  ok(!held.length, `left: no picture or file kept (${held.length})`);

  // ------------------------------------------------------------------ Stop; what cannot be read; a picker refused
  const sp = await newPage({ viewport: { width: 1280, height: 900 } });
  await sp.addInitScript(BUILD);
  await sp.goto(base + '#/spacemap');
  await sp.getByRole('button', { name: 'Choose a folder', exact: true }).waitFor();
  const slow = D('Slow', many(20, (i) => D(`d${i}`, many(40, (j) => F(`f${i}-${j}.jpg`, 1000 + i * 100 + j, 3)))));
  await sp.evaluate((spec) => { window.showDirectoryPicker = async () => window.__smHandles(spec, { delay: 15 }); }, slow);
  await sp.getByRole('button', { name: 'Choose a folder', exact: true }).click();
  await sp.waitForFunction(() => /Reading Slow… [1-9]/.test(document.querySelector('.sm-status').textContent));
  await sp.getByRole('button', { name: 'Stop', exact: true }).click();
  await sp.locator('.sm-canvas').waitFor({ state: 'visible', timeout: 30000 });
  const stopped = await sp.locator('.sm-status').first().textContent();
  const n = +((/read ([\d,]+) files/.exec(stopped) || [])[1] || '0').replace(/,/g, '');
  ok(/^Stopped: read/.test(stopped) && n > 0 && n < 800 && /before you stopped/.test(stopped), `Stop: the map of what was read (${stopped})`);
  const locked = D('Locked', [F('a.txt', 10, 1)], { x: 'deny' });
  const odd = D('Mixed', [locked, F('ok.pdf', 2000, 4), { f: 'broken.jpg', s: 500, t: 3, x: 'fail' }, D('Fine', [F('b.pdf', 3000, 2)])]);
  await sp.evaluate((spec) => { window.showDirectoryPicker = async () => window.__smHandles(spec); }, odd);
  await sp.getByRole('button', { name: /Choose a folder/ }).first().click();
  await sp.waitForFunction(() => /^Read /.test(document.querySelector('.sm-status').textContent), null, { timeout: 30000 });
  const oddText = await sp.locator('.sm-status').first().textContent();
  ok(/Read 2 files/.test(oddText) && /1 folder could not be read .*for example Mixed\/Locked/.test(oddText) && /1 file could not be read/.test(oddText), `a folder and a file that cannot be read: said (${oddText})`);
  await sp.evaluate(() => { window.showDirectoryPicker = async () => { throw new DOMException('Blocked', 'SecurityError'); }; });
  await sp.getByRole('button', { name: /Choose a folder/ }).first().click();
  await sp.waitForFunction(() => /cannot be opened/.test(document.querySelector('.sm-status').textContent));
  ok(/choose a folder inside them/.test(await sp.locator('.sm-status').first().textContent()), 'a folder the browser keeps closed: said, with what to do');
  await sp.evaluate(() => { window.showDirectoryPicker = async () => { throw new DOMException('cancel', 'AbortError'); }; });
  const before = await sp.locator('.sm-status').first().textContent();
  await sp.getByRole('button', { name: /Choose a folder/ }).first().click();
  await sp.waitForTimeout(200);
  ok(await sp.locator('.sm-status').first().textContent() === before, 'the picker cancelled: nothing said');

  // Stop while duplicates are compared: only files compared whole are listed, and said so; then all of them
  const sameSpec = D('Same', many(120, (i) => ({ f: `s-${i}-${i % 40}.bin`, s: 200000, t: 5 + i, c: { seed: 100 + (i % 40) } })));
  await sp.evaluate((spec) => { window.showDirectoryPicker = async () => window.__smHandles(spec, { fileDelay: 150 }); }, sameSpec); // slow enough that Stop comes before the last file on a fast PC
  await sp.getByRole('button', { name: /Choose a folder/ }).first().click();
  await sp.waitForFunction(() => /^Read 120 files/.test(document.querySelector('.sm-status').textContent), null, { timeout: 60000 });
  await sp.getByRole('button', { name: 'Find duplicate files in Same' }).click();
  await sp.waitForFunction(() => +((/The first 4 MB: (\d+) files? of/.exec(document.querySelectorAll('.sm-status')[1].textContent) || [])[1] || 0) >= 60); // a file and its copy 40 further on: groups by now
  await sp.getByRole('button', { name: 'Stop', exact: true }).click();
  await sp.waitForFunction(() => /^Stopped/.test(document.querySelectorAll('.sm-status')[1].textContent), null, { timeout: 30000 });
  const sameGroups = await sp.locator('.sm-dup-list > li').evaluateAll((els) => els.map((e) => [...e.querySelectorAll('.sm-link')].map((b) => /-(\d+)\.bin$/.exec(b.textContent)[1])));
  const stoppedText = await sp.locator('.sm-status').nth(1).textContent();
  ok(/^Stopped before every file was compared: \d+ groups? of identical files found so far in Same/.test(stoppedText) && sameGroups.length >= 1 && sameGroups.length < 40 && sameGroups.every((g) => g.length >= 2 && g.every((x) => x === g[0])),
    `duplicates stopped: what was compared so far, each group truly identical (${stoppedText}; ${sameGroups.length} groups)`);
  await sp.getByRole('button', { name: 'Find duplicate files in Same' }).click();
  await sp.waitForFunction(() => /groups? of identical files in Same/.test(document.querySelectorAll('.sm-status')[1].textContent) && !/^Stopped/.test(document.querySelectorAll('.sm-status')[1].textContent), null, { timeout: 60000 });
  const allGroups = await sp.locator('.sm-dup-list > li').evaluateAll((els) => els.map((e) => [...e.querySelectorAll('.sm-link')].map((b) => /-(\d+)\.bin$/.exec(b.textContent)[1])));
  ok(/^40 groups of identical files in Same/.test(await sp.locator('.sm-status').nth(1).textContent()) && allGroups.length === 40 && allGroups.every((g) => g.length === 3 && g.every((x) => x === g[0])),
    `then all of them: 40 groups of three (${allGroups.length})`);

  // 60,000 files in 1,500 folders
  await sp.evaluate(() => { window.showDirectoryPicker = async () => window.__smBig(1500, 60000, 5); });
  const t0 = Date.now();
  await sp.getByRole('button', { name: /Choose a folder/ }).first().click();
  await sp.waitForFunction(() => /^Read 60,000 files/.test(document.querySelector('.sm-status').textContent), null, { timeout: 120000 });
  await sp.locator('.sm-canvas').waitFor({ state: 'visible' });
  ok(true, `60,000 files in 1,500 folders read and mapped in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  ok(!sp.errors.length, `Stop, errors, 60,000 files: no page errors ${sp.errors.join(' | ')}`);
  await sp.close();

  // ------------------------------------------------------------------ dropped (handles, entries) and the webkitdirectory input
  const dp = await newPage({ viewport: { width: 1280, height: 900 } });
  await dp.addInitScript(BUILD);
  await dp.goto(base + '#/spacemap');
  await dp.getByRole('button', { name: 'Choose a folder', exact: true }).waitFor();
  const small = sub('Dupes');
  const dropIt = (how) => dp.evaluate(([spec, how2]) => {
    const ev = new Event('drop', { bubbles: true, cancelable: true });
    const item = how2 === 'handle' ? { kind: 'file', getAsFileSystemHandle: () => Promise.resolve(window.__smHandles(spec)), webkitGetAsEntry: () => null } : { kind: 'file', webkitGetAsEntry: () => window.__smEntries(spec) };
    Object.defineProperty(ev, 'dataTransfer', { value: { items: [item], types: ['Files'], files: [] } });
    document.querySelector('.sm-drop').dispatchEvent(ev);
  }, [small, how]);
  const smallFiles = files.filter((f) => f.path.startsWith('Home/Dupes/'));
  await dropIt('handle');
  await dp.waitForFunction(() => /^Read /.test(document.querySelector('.sm-status').textContent), null, { timeout: 60000 });
  ok((await dp.locator('.sm-status').first().textContent()).startsWith(`Read ${smallFiles.length} files`) && await dp.locator('.sm-crumbs').textContent() === 'Dupes', 'a folder dropped (its handle): read');
  await dropIt('entry');
  await dp.waitForFunction(() => /^Read /.test(document.querySelector('.sm-status').textContent) && document.querySelector('.sm-crumbs').textContent === 'Dupes', null, { timeout: 60000 });
  ok((await dp.locator('.sm-status').first().textContent()).startsWith(`Read ${smallFiles.length} files`), 'a folder dropped where the browser gives no handle (its entries): read');
  await dp.getByRole('button', { name: 'Find duplicate files in Dupes' }).click();
  await dp.waitForFunction(() => /groups of identical files/.test(document.querySelectorAll('.sm-status')[1]?.textContent || ''), null, { timeout: 120000 });
  ok(/^2 groups of identical files in Dupes/.test(await dp.locator('.sm-status').nth(1).textContent()), 'duplicates of a dropped folder (read through its entries)');
  await dp.evaluate(() => { window.showDirectoryPicker = undefined; });
  const dirPath = join(tmp, 'Shelf');
  mkdirSync(join(dirPath, 'Inner'), { recursive: true });
  writeFileSync(join(dirPath, 'a.pdf'), Buffer.alloc(3000, 1));
  writeFileSync(join(dirPath, 'Inner', 'b.mp4'), Buffer.alloc(9000, 2));
  writeFileSync(join(dirPath, 'Inner', 'c.mp4'), Buffer.alloc(9000, 2));
  const chooser = dp.waitForEvent('filechooser');
  await dp.getByRole('button', { name: /Choose a folder/ }).first().click();
  await (await chooser).setFiles(dirPath);
  await dp.waitForFunction(() => /^Read 3 files/.test(document.querySelector('.sm-status').textContent), null, { timeout: 30000 });
  ok(await dp.locator('.sm-crumbs').textContent() === 'Shelf' && JSON.stringify(await dp.locator('.sm-kids .sm-link').allTextContents()) === '["Inner","a.pdf"]', 'a folder without File System Access (webkitdirectory): its folders kept');
  await dp.getByRole('button', { name: 'Find duplicate files in Shelf' }).click();
  await dp.waitForFunction(() => /group|No duplicates/.test(document.querySelectorAll('.sm-status')[1]?.textContent || ''), null, { timeout: 60000 });
  ok(/^1 group of identical files in Shelf/.test(await dp.locator('.sm-status').nth(1).textContent()), 'its duplicates (the input\'s files)');
  writeFileSync(join(dirPath, 'Inner', 'd.txt'), 'new');
  const chooser2 = dp.waitForEvent('filechooser');
  await dp.getByRole('button', { name: 'Read it again' }).click();
  await (await chooser2).setFiles(dirPath);
  await dp.waitForFunction(() => /^Read 4 files/.test(document.querySelector('.sm-status').textContent), null, { timeout: 30000 });
  ok(true, 'Read it again with the folder input: the folder chosen again, read as it is now (4 files)');
  ok(!dp.errors.length, `drops and the input: no page errors ${dp.errors.join(' | ')}`);

  // ------------------------------------------------------------------ WCAG 2.2 A / AA, both themes
  for (const scheme of ['light', 'dark']) {
    const ax = await newPage({ viewport: { width: 1280, height: 900 }, colorScheme: scheme, bypassCSP: true });
    await ax.addInitScript(BUILD);
    await ax.goto(base + '#/spacemap');
    await ax.getByRole('button', { name: 'Choose a folder', exact: true }).waitFor();
    await ax.evaluate((spec) => { window.showDirectoryPicker = async () => window.__smHandles(spec); }, sub('Documents'));
    await ax.getByRole('button', { name: 'Choose a folder', exact: true }).click();
    await ax.locator('.sm-canvas').waitFor({ state: 'visible' });
    await ax.locator('.sm-exts summary').click();
    await ax.addScriptTag({ content: AXE });
    const v = await ax.evaluate(async (tags) => (await window.axe.run(document, { runOnly: { type: 'tag', values: tags }, resultTypes: ['violations'] })).violations.map((x) => `${x.id}: ${x.nodes.slice(0, 2).map((n) => n.target.join(' ')).join(', ')}`), TAGS);
    ok(!v.length, `WCAG 2.2 A / AA, ${scheme}: ${v.join(' | ') || 'no violations'}`);
    await ax.close();
  }
  await pcOnlyOnPhone({ base, page: newPage, devices, ok }, 'spacemap');
};
