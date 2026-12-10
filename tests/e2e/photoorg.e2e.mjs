// Photo Organizer (potentials #63, PC): the test folder (scripts/make-photoorg-fixtures.py, tests/fixtures/photoorg/truth.json — a
// holiday's "Holiday" folder: a Canon whose clock was an hour behind, a RAW with its JPEG, a burst of two in one second, a Lightroom
// sidecar, a Pixel's photos and video (its date in UTC), an iPhone's Live Photo (HEIC + MOV), WhatsApp images and a screenshot with
// the date only in their names, a scan with only its last edit, a download with only the file's date, a text file named .jpg, a
// text file) read in a folder of File System Access stand-ins, in the zone Asia/Kolkata.
// Every file's date taken, where it came from and its camera as truth.json says; the summary; the renames (the default pattern; IMG_
// names into month folders with the dates in names; a swap through temporary names, copied where the browser has no move; stopped
// half way), each undone; a camera's clock put right by an hour — every date the camera wrote, the sidecar's too, read back by the
// native ExifTool, the GPS's left — and undone; the shift from a photo whose real time is known and from one zone to another; the
// date written into photos that have none (from their names) and taken out again; the list (.csv); leave to change refused; the
// webkitdirectory input and a dropped folder (read, not changed; the video's UTC date in another zone); Stop; the workers ended and
// the preview let go on leaving; nothing fetched at open; WCAG 2.2 A / AA in both themes; the phone's note.
import { readFileSync, mkdirSync, copyFileSync, utimesSync, writeFileSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, dirname, relative } from 'node:path';
import { execFileSync } from '../lib/child.mjs';
import { pcOnlyOnPhone } from './_pconly.mjs';

const AXE = readFileSync(new URL('../../node_modules/axe-core/axe.min.js', import.meta.url), 'utf8');
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa'];
const FX = fileURLToPath(new URL('../fixtures/', import.meta.url));
const truth = JSON.parse(readFileSync(join(FX, 'photoorg', 'truth.json'), 'utf8'));
const KINDS = /\.(jpe?g|heic|png|dng|mp4|mov|xmp)$/i; // the fixtures' kinds the tab takes (notes.txt is not one)
const MTIME = '2026-11-07T10:00:00Z';                 // every file's own date but where truth.json gives one

/** This tab's workers counted as they are made and ended; a read held back by `__pw.slow` ms (Stop). */
const watchWorkers = () => {
  const W = window.Worker; window.__pw = { made: 0, live: 0, slow: 0 };
  window.Worker = class extends W {
    constructor(u, o) {
      super(u, o);
      this.__po = /photoorg/.test(String(u));
      if (!this.__po) return;
      window.__pw.made++; window.__pw.live++;
      let ended = false; const end = this.terminate.bind(this);
      this.terminate = () => { if (!ended) { ended = true; window.__pw.live--; } end(); };
    }
    postMessage(m, t) { const d = this.__po && m?.op === 'read' && window.__pw.slow; if (d) setTimeout(() => super.postMessage(m, t), d); else super.postMessage(m, t); }
  };
};

/** A folder of File System Access stand-ins (Chrome's handles as the tab uses them): `move` where `__fs.useMove` (else the tab copies
 *  and removes), writes, a folder made, a folder removed only when empty, leave asked for (`__fs.deny`), a move held back `__fs.slow`
 *  ms (Stop). `window.__tree()` lists the files [path, size], `window.__dirs()` the folders, `window.__dump()` their bytes. */
const standIn = async ({ files, root }) => {
  window.__fs = { move: 0, writes: 0, useMove: true, deny: false, granted: false, slow: 0 };
  const exists = (n) => new DOMException(`${n} exists`, 'InvalidModificationError');
  class FH {
    constructor(n, file, parent) { this.kind = 'file'; this.name = n; this._file = file; this._parent = parent; }
    // a moved handle gives the file under its new name, as Chrome's does
    async getFile() { const f = this._file; return f.name === this.name ? f : (this._file = new File([f], this.name, { type: f.type, lastModified: f.lastModified })); }
    async createWritable() {
      const chunks = []; let gone = false;
      return { write: async (d) => { chunks.push(d); }, close: async () => { if (gone) return; window.__fs.writes++; this._file = new File(chunks, this.name, { type: this._file.type, lastModified: Date.now() }); }, abort: async () => { gone = true; } };
    }
    async isSameEntry(o) { return o === this; }
  }
  Object.defineProperty(FH.prototype, 'move', { configurable: true, get() {
    if (!window.__fs.useMove) return undefined;
    return async (a, b) => {
      const [dir, n] = typeof a === 'string' ? [this._parent, a] : [a, b];
      if (window.__fs.slow) await new Promise((r) => setTimeout(r, window.__fs.slow));
      window.__fs.move++;
      const there = dir._kids.get(n);
      if (there && there !== this) throw exists(n);
      this._parent._kids.delete(this.name); this.name = n; this._parent = dir; dir._kids.set(n, this);
    };
  } });
  class DH {
    constructor(n) { this.kind = 'directory'; this.name = n; this._kids = new Map(); }
    async *entries() { for (const e of [...this._kids]) yield e; }
    async *values() { for (const h of [...this._kids.values()]) yield h; }
    async getDirectoryHandle(n, o = {}) {
      let h = this._kids.get(n);
      if (h && h.kind !== 'directory') throw new DOMException(n, 'TypeMismatchError');
      if (!h) { if (!o.create) throw new DOMException(`${n} not found`, 'NotFoundError'); h = new DH(n); this._kids.set(n, h); }
      return h;
    }
    async getFileHandle(n, o = {}) {
      let h = this._kids.get(n);
      if (h && h.kind !== 'file') throw new DOMException(n, 'TypeMismatchError');
      if (!h) {
        if (!o.create) throw new DOMException(`${n} not found`, 'NotFoundError');
        if (window.__fs.slow) await new Promise((r) => setTimeout(r, window.__fs.slow));
        h = new FH(n, new File([], n), this); this._kids.set(n, h);
      }
      return h;
    }
    async removeEntry(n) {
      const h = this._kids.get(n);
      if (!h) throw new DOMException(`${n} not found`, 'NotFoundError');
      if (h.kind === 'directory' && h._kids.size) throw new DOMException(`${n} is not empty`, 'InvalidModificationError');
      this._kids.delete(n);
    }
    async isSameEntry(o) { return o === this; }
    async queryPermission() { return window.__fs.granted ? 'granted' : 'prompt'; }
    async requestPermission() { if (window.__fs.deny) return 'denied'; window.__fs.granted = true; return 'granted'; }
  }
  const top = new DH(root);
  for (const f of files) {
    const parts = f.path.split('/').slice(1); let d = top;
    for (const p of parts.slice(0, -1)) d = await d.getDirectoryHandle(p, { create: true });
    const b = await (await fetch(`__photos/${f.src.split('/').map(encodeURIComponent).join('/')}`)).blob();
    const n = parts.at(-1);
    d._kids.set(n, new FH(n, new File([b], n, { type: b.type, lastModified: Date.parse(f.mtime) }), d));
  }
  const walk = (d, pre, out, dirs) => { for (const [n, h] of d._kids) { if (h.kind === 'directory') { dirs.push(`${pre}${n}`); walk(h, `${pre}${n}/`, out, dirs); } else out.push([`${pre}${n}`, h]); } };
  const all = () => { const out = [], dirs = []; walk(top, `${root}/`, out, dirs); return { out, dirs }; };
  window.__tree = () => all().out.map(([p, h]) => [p, h._file.size]).sort((a, b) => a[0].localeCompare(b[0]));
  window.__dirs = () => all().dirs.sort();
  window.__dump = async () => Promise.all(all().out.map(async ([p, h]) => {
    const u = new Uint8Array(await h._file.arrayBuffer()); let s = '';
    for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
    return [p, btoa(s), h._file.lastModified];
  }));
  window.showDirectoryPicker = async () => top;
};

export default async (ctx) => {
  const { base, page: newPage, ok, info, download, released, tmp, devices } = ctx;
  // the folder: the fixtures (the iPhone's HEIC from images/), each with its own date
  const GAL = join(tmp, 'gallery');
  const FILES = truth.files.map((f) => ({ path: f.path, src: f.path, from: f.from, mtime: f.mtime || MTIME }));
  for (const f of FILES) {
    const to = join(GAL, f.path); mkdirSync(dirname(to), { recursive: true });
    copyFileSync(join(FX, f.from || join('photoorg', f.path)), to);
    const t = new Date(f.mtime); utimesSync(to, t, t);
  }
  const MEDIA = FILES.filter((f) => KINDS.test(f.path));
  const ORIG = MEDIA.map((f) => f.path).concat('Holiday/Downloads/notes.txt').sort();
  // four copies of it: more files than one batch
  const MANY = join(tmp, 'many');
  for (let i = 1; i <= 4; i++) for (const f of MEDIA) { const to = join(MANY, 'Holiday', `Copy ${i}`, f.path.slice('Holiday/'.length)); mkdirSync(dirname(to), { recursive: true }); copyFileSync(join(GAL, f.path), to); }

  // ------------------------------------------------------------------ the native ExifTool, the reference
  let haveExif = true;
  try { execFileSync('exiftool', ['-ver'], { stdio: ['ignore', 'pipe', 'ignore'] }); } catch { haveExif = false; info('native exiftool not installed — the dates written are not read back by it'); }
  const native = (dir) => {
    let out;
    try { out = execFileSync('exiftool', ['-j', '-G1', '-a', '-r', '-time:all', '-Make', '-Model', '-ImageWidth', '-ImageHeight', '-Error', '-Warning', dir], { stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 1 << 26 }); }
    catch (e) { out = e.stdout; }
    const m = {};
    for (const o of JSON.parse(String(out || '[]'))) m[relative(dir, o.SourceFile).split(/[\\/]/).join('/')] = o;
    return m;
  };
  let round = 0;
  /** The stand-in folder written out and read by the native ExifTool: path → its tags. */
  const nativeOf = async (p) => {
    const dir = join(tmp, `out-${++round}`);
    rmSync(dir, { recursive: true, force: true });
    for (const [path, b64, mt] of await p.evaluate(() => window.__dump())) {
      const to = join(dir, path); mkdirSync(dirname(to), { recursive: true });
      writeFileSync(to, Buffer.from(b64, 'base64')); const t = new Date(mt); utimesSync(to, t, t);
    }
    return native(dir);
  };
  const ORIG_TAGS = haveExif ? native(GAL) : {};
  // the dates a camera writes (the clock shift moves them); a GPS's, an ICC profile's and the file system's stay
  const CAMERA_DATE = /^(IFD0|ExifIFD|XMP-[a-z]+|QuickTime|Keys|Track\d+|UserData|ItemList):/;
  const isDate = (v) => typeof v === 'string' && /^\d{4}:\d\d:\d\d \d\d:\d\d:\d\d/.test(v);
  const plus = (v, s) => { // ExifTool's date moved by s seconds (its sub-seconds and zone kept)
    const m = v.match(/^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d):(\d\d)(.*)$/);
    const t = new Date(Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6]) + s * 1000);
    const z = (x) => String(x).padStart(2, '0');
    return `${t.getUTCFullYear()}:${z(t.getUTCMonth() + 1)}:${z(t.getUTCDate())} ${z(t.getUTCHours())}:${z(t.getUTCMinutes())}:${z(t.getUTCSeconds())}${m[7]}`;
  };
  /** [problems] of a file's dates after a shift of s seconds against the original's (each camera date moved; the others kept). */
  const shifted = (now, was, s) => {
    const bad = [];
    for (const [k, v] of Object.entries(was)) {
      if (!isDate(v) || /^(System|File|Composite):/.test(k)) continue;
      const want = CAMERA_DATE.test(k) && s && !/^0000:/.test(v) ? plus(v, s) : v; // a camera's "0000:00:00" (no clock) is no date to shift
      if (now[k] !== want) bad.push(`${k} ${now[k]} (want ${want})`);
    }
    for (const k of ['ExifTool:Error', 'ExifTool:Warning']) if (now[k]) bad.push(`${k}: ${now[k]}`);
    return bad;
  };

  // ------------------------------------------------------------------ what the table must show (Asia/Kolkata: UTC + 5:30)
  const KOLKATA = 330;
  const wallText = (ms) => new Date(ms + KOLKATA * 60000).toISOString().slice(0, 19).replace('T', ' ');
  const SHORT = { original: 'Camera', xmp: 'Photo program', video: 'Video', 'video-utc': 'Video (UTC)', name: 'File name', edited: 'Last edit', file: 'File date' };
  const expected = (path, zone = KOLKATA) => {
    const t = truth.truth[path];
    if (path.endsWith('.xmp')) return { taken: '2026-11-02 18:08:41', from: 'Photo program', camera: '—' }; // Lightroom's sidecar holds the dates
    if (path.endsWith('broken.jpg')) return { taken: new Date(Date.parse(MTIME) + zone * 60000).toISOString().slice(0, 19).replace('T', ' '), from: 'Could not be read: not a photo or a video (ExifTool reads it as TXT)', camera: '—' };
    let taken = t.date;
    if (taken.startsWith('utc ')) taken = new Date(Date.parse(`${taken.slice(4).replace(' ', 'T')}Z`) + zone * 60000).toISOString().slice(0, 19).replace('T', ' ');
    else if (taken.startsWith('file ')) taken = new Date(Date.parse(taken.slice(5)) + zone * 60000).toISOString().slice(0, 19).replace('T', ' ');
    else if (t.src === 'name' && / 00:00:00$/.test(taken)) taken = taken.slice(0, 10); // the day alone
    else taken = taken.slice(0, 19);
    return { taken, from: SHORT[t.src], camera: t.camera || '—' };
  };
  const rows = (p) => p.$$eval('.po-table tbody tr', (trs) => trs.map((tr) => ({ path: tr.dataset.path, cells: [...tr.cells].map((td) => td.textContent.trim()) })));
  const tableBad = async (p, zone = KOLKATA) => {
    const bad = [];
    const rs = await rows(p);
    if (rs.length !== MEDIA.length) bad.push(`${rs.length} rows, not ${MEDIA.length}`);
    for (const f of MEDIA) {
      const r = rs.find((x) => x.path === f.path);
      if (!r) { bad.push(`no row for ${f.path}`); continue; }
      const e = expected(f.path, zone);
      const [, taken, from, camera] = r.cells;
      if (taken !== e.taken || from !== e.from || camera !== e.camera) bad.push(`${f.path}: ${taken} / ${from} / ${camera} (want ${e.taken} / ${e.from} / ${e.camera})`);
    }
    return bad;
  };
  const status = (p) => p.locator('.po-status').textContent();
  const readDone = (p) => p.waitForFunction(() => /read in [\d.]+ s/.test(document.querySelector('.po-status')?.textContent || ''), null, { timeout: 120000 });
  const settled = (p, re) => p.waitForFunction((src) => new RegExp(src).test(document.querySelector('.po-status')?.textContent || '') && document.querySelector('.po-bar')?.hidden, re.source, { timeout: 60000 });
  const tree = async (p) => (await p.evaluate(() => window.__tree().map(([x]) => x))).sort();
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const diff = (a, b) => `${a.filter((x) => !b.includes(x)).join(', ')} ⇄ ${b.filter((x) => !a.includes(x)).join(', ')}`;
  const renamed = (map) => ORIG.map((p) => map[p] || p).sort();

  // ------------------------------------------------------------------ the folder: read
  const page = await newPage({ viewport: { width: 1366, height: 900 }, timezoneId: 'Asia/Kolkata' });
  await page.addInitScript(watchWorkers);
  await page.addInitScript(() => Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 8 })); // two workers
  const asked = [];
  page.on('request', (r) => { const u = r.url(); if (/zeroperl|photoorg\.worker|\.wasm/.test(u)) asked.push(u.replace(/^.*\//, '')); });
  await page.route('**/__photos/**', (r) => r.fulfill({ path: join(GAL, decodeURIComponent(new URL(r.request().url()).pathname.replace(/^.*\/__photos\//, ''))) }));
  await page.goto(`${base}#/photoorg`);
  await page.waitForSelector('.po-drop');
  await page.evaluate(standIn, { files: FILES, root: 'Holiday' });
  await page.waitForTimeout(300);
  ok(!asked.length, `nothing of ExifTool is fetched before a folder is chosen (${asked.join(', ')})`);
  ok(await page.locator('.po-table').isHidden(), 'no results before a folder is chosen');
  const t0 = Date.now();
  await page.getByRole('button', { name: 'Choose a folder', exact: true }).click();
  await readDone(page);
  const ms = Date.now() - t0;
  ok(asked.some((u) => /zeroperl\.wasm$/.test(u)), `ExifTool (zeroperl.wasm) fetched from this site with the first folder (${[...new Set(asked)].join(', ')})`);
  ok((await status(page)).startsWith(`${MEDIA.length} files read in`), `the status: ${await status(page)} (${ms} ms)`);
  ok((await page.locator('.po-notes').textContent()).includes('1 other file left out (not photos or videos).'), `the text file left out, and said (${await page.locator('.po-notes').textContent()})`);
  let bad = await tableBad(page);
  ok(!bad.length, `every file's date taken, where it came from and its camera as truth.json says ${bad.join(' | ')}`);
  const sum = await page.locator('.po-sum').textContent();
  ok(sum === '16 photos and videos in 7 folders (and 1 sidecar): 10 with the date taken inside, 3 with a date only in their name, 2 without one · 1 file ExifTool could not read · 3 cameras.', `the summary: ${sum}`);
  const cams = await page.locator('.po-cams li').allTextContents();
  ok(same(cams, ['Canon EOS 600D — 5 files, 2 Nov 2026', 'Google Pixel 8 — 3 files, 2 Nov 2026', 'Apple iPhone 13 Pro — 2 files, 21 Feb 2023', 'No camera named — 1 file, 1 Oct 2026']), `the cameras, largest first, with their days (${cams.join(' | ')})`);
  ok((await page.evaluate(() => window.__pw.made)) === 1, `one ExifTool worker for a folder of one batch (${await page.evaluate(() => window.__pw.made)})`);

  // ------------------------------------------------------------------ renaming: the default pattern, then undone
  const ORIG_TREE = await tree(page);
  ok(same(ORIG_TREE, ORIG), `the stand-in holds the folder (${diff(ORIG_TREE, ORIG)})`);
  const RENAME1 = {
    'Holiday/Canon/IMG_0001.JPG': 'Holiday/Canon/2026-11-02 18.07.12.JPG',
    'Holiday/Canon/IMG_0002.JPG': 'Holiday/Canon/2026-11-02 18.08.41.JPG', 'Holiday/Canon/IMG_0002.xmp': 'Holiday/Canon/2026-11-02 18.08.41.xmp',
    'Holiday/Canon/IMG_0003.JPG': 'Holiday/Canon/2026-11-02 18.09.30.JPG', 'Holiday/Canon/IMG_0003.DNG': 'Holiday/Canon/2026-11-02 18.09.30.DNG',
    'Holiday/Canon/IMG_0004.JPG': 'Holiday/Canon/2026-11-02 18.09.30 (2).JPG', // the burst's second photo, the same second
    'Holiday/Phone/PXL_20261102_190912345.jpg': 'Holiday/Phone/2026-11-02 19.09.12.jpg',
    'Holiday/Phone/PXL_20261102_191500123.mp4': 'Holiday/Phone/2026-11-02 19.15.00.mp4', // UTC 13:45 in Kolkata
    'Holiday/iPhone/IMG_4471.HEIC': 'Holiday/iPhone/2023-02-21 14.33.08.HEIC', 'Holiday/iPhone/IMG_4471.MOV': 'Holiday/iPhone/2023-02-21 14.33.08.MOV',
  };
  ok((await page.locator('.po-line').first().textContent()) === '10 files to rename · 1 named so already · 6 left as they are (no date taken inside)', `the plan: ${await page.locator('.po-line').first().textContent()}`);
  const newNames = Object.fromEntries((await rows(page)).map((r) => [r.path, r.cells[4]]));
  bad = Object.entries(RENAME1).filter(([f, t]) => newNames[f] !== t.slice('Holiday/'.length)).map(([f, t]) => `${f}: ${newNames[f]} (want ${t})`);
  ok(!bad.length && newNames['Holiday/Phone/2026-11-02 19.10.00.jpg'] === 'named so' && newNames['Holiday/WhatsApp/IMG-20261103-WA0007.jpg'] === 'stays (no date inside)' && newNames['Holiday/Canon/broken.jpg'] === 'stays (not read)', `the table's new names ${bad.join(' | ')}`);
  const renB = page.getByRole('button', { name: 'Rename 10 files' });
  await renB.click();
  await settled(page, /^Renamed 10 files\./);
  let tr = await tree(page);
  ok(same(tr, renamed(RENAME1)), `renamed: a RAW and its JPEG, the sidecar with its photo, the Live Photo's two, the burst numbered (${diff(tr, renamed(RENAME1))})`);
  ok((await page.evaluate(() => window.__fs.move)) === 10, `each by the browser's move (${await page.evaluate(() => window.__fs.move)})`);
  const r2 = await rows(page);
  ok(r2.find((r) => r.path === 'Holiday/Canon/2026-11-02 18.07.12.JPG')?.cells[0].endsWith('renamed') && (await page.locator('.po-line').first().textContent()).startsWith('0 files to rename · 11 named so already'), `the table follows: the new paths marked "renamed", nothing left to rename (${await page.locator('.po-line').first().textContent()})`);
  ok((await page.locator('.po-log').textContent()).includes('Renamed 10 files.'), 'the log says what was done');
  const undo = page.locator('button', { hasText: /^Undo: / });
  ok((await undo.textContent()) === 'Undo: the names of 10 files', `Undo names what it undoes (${await undo.textContent()})`);
  await undo.click();
  await settled(page, /^Undone: 10 files given back their old names\./);
  tr = await tree(page);
  ok(same(tr, ORIG), `undone: every file under its old name (${diff(tr, ORIG)})`);

  // ------------------------------------------------------------------ IMG_ names in month folders, the dates in names too; undone
  await page.getByLabel('New names', { exact: true }).selectOption('img');
  await page.getByRole('radio', { name: 'Into month folders' }).click();
  await page.getByLabel('Photos without a date taken inside', { exact: true }).selectOption('name');
  const M = 'Holiday/2026/2026-11/';
  const RENAME2 = {
    'Holiday/Canon/IMG_0001.JPG': `${M}IMG_20261102_180712.JPG`,
    'Holiday/Canon/IMG_0002.JPG': `${M}IMG_20261102_180841.JPG`, 'Holiday/Canon/IMG_0002.xmp': `${M}IMG_20261102_180841.xmp`,
    'Holiday/Canon/IMG_0003.JPG': `${M}IMG_20261102_180930.JPG`, 'Holiday/Canon/IMG_0003.DNG': `${M}IMG_20261102_180930.DNG`,
    'Holiday/Canon/IMG_0004.JPG': `${M}IMG_20261102_180930 (2).JPG`,
    'Holiday/Phone/PXL_20261102_190912345.jpg': `${M}IMG_20261102_190912.jpg`, 'Holiday/Phone/PXL_20261102_191500123.mp4': `${M}VID_20261102_191500.mp4`,
    'Holiday/Phone/2026-11-02 19.10.00.jpg': `${M}IMG_20261102_191000.jpg`,
    'Holiday/iPhone/IMG_4471.HEIC': 'Holiday/2023/2023-02/IMG_20230221_143308.HEIC', 'Holiday/iPhone/IMG_4471.MOV': 'Holiday/2023/2023-02/IMG_20230221_143308.MOV',
    'Holiday/WhatsApp/IMG-20261103-WA0007.jpg': `${M}IMG_20261103.jpg`, 'Holiday/WhatsApp/IMG-20261103-WA0008.jpg': `${M}IMG_20261103 (2).jpg`, // the day alone
    'Holiday/Screenshots/Screenshot_20261104-101244_Maps.png': `${M}IMG_20261104_101244.png`,
  };
  ok((await page.locator('.po-line').first().textContent()) === '14 files to rename · 0 named so already · 3 left as they are (no date taken inside)', `the plan with the dates in names: ${await page.locator('.po-line').first().textContent()}`);
  await page.getByRole('button', { name: 'Rename 14 files' }).click();
  await settled(page, /^Renamed 14 files\./);
  tr = await tree(page);
  ok(same(tr, renamed(RENAME2)), `into month folders: IMG_ and VID_ names, the WhatsApp images by the day in their names (${diff(tr, renamed(RENAME2))})`);
  ok(same(await page.evaluate(() => window.__dirs()), ['Holiday/2023', 'Holiday/2023/2023-02', 'Holiday/2026', 'Holiday/2026/2026-11', 'Holiday/Canon', 'Holiday/Downloads', 'Holiday/Phone', 'Holiday/Scans', 'Holiday/Screenshots', 'Holiday/WhatsApp', 'Holiday/iPhone']), `the year and month folders made (${await page.evaluate(() => window.__dirs())})`);
  await undo.click();
  await settled(page, /^Undone: 14 files given back their old names\./);
  tr = await tree(page);
  const dirs = await page.evaluate(() => window.__dirs());
  ok(same(tr, ORIG) && !dirs.some((d) => /\/20(23|26)$/.test(d)), `undone: every file back, the folders it made removed (${diff(tr, ORIG)}; ${dirs.join(', ')})`);
  await page.getByLabel('New names', { exact: true }).selectOption('dots');
  await page.getByRole('radio', { name: 'Where they are' }).click();
  await page.getByLabel('Photos without a date taken inside', { exact: true }).selectOption('leave');

  // ------------------------------------------------------------------ Stop half way: what was renamed kept, nothing at a temporary name
  await page.evaluate(() => { window.__fs.slow = 250; });
  const m0 = await page.evaluate(() => window.__fs.move);
  await renB.click();
  await page.waitForFunction((n) => window.__fs.move >= n + 3, m0, { timeout: 30000 });
  await page.getByRole('button', { name: 'Stop' }).click();
  await settled(page, /— stopped\./);
  await page.evaluate(() => { window.__fs.slow = 0; });
  const st = await status(page);
  const k = Number(st.match(/^Renamed (\d+) files? — stopped\./)?.[1] ?? -1);
  tr = await tree(page);
  ok(k >= 3 && k < 10 && tr.filter((p) => !ORIG.includes(p)).length === k && !tr.some((p) => p.includes('.~photoorg')), `stopped: ${k} renamed, the rest as they were, none at a temporary name (${st})`);
  await undo.click();
  await settled(page, /^Undone: /);
  ok(same(await tree(page), ORIG), 'the stopped renaming undone');

  // ------------------------------------------------------------------ a camera's clock: an hour behind
  const camSel = page.getByLabel('Which photos', { exact: true });
  ok((await camSel.locator('option').first().textContent()) === 'Canon EOS 600D — 5 files, 2 Nov 2026' && (await camSel.inputValue()).startsWith('Canon EOS 600D|'), `the camera with the most photos chosen first (${await camSel.locator('option').first().textContent()})`);
  await page.getByLabel('Hours', { exact: true }).fill('1');
  const line = (await page.locator('.po-line').nth(1).textContent());
  ok(line === '5 files 1 hour later — the first, 2 Nov 2026, 18:07:12, becomes 2 Nov 2026, 19:07:12.', `the shift said before it is made: ${line}`);
  await page.getByRole('radio', { name: 'From a photo whose real time you know' }).click();
  await page.getByLabel('The photo', { exact: true }).selectOption({ index: 0 });
  await page.waitForFunction(() => { const i = document.querySelector('.po-ref'); return i && !i.hidden && i.complete && i.naturalWidth > 0; }, null, { timeout: 10000 });
  ok((await page.locator('.po-refbox').textContent()).includes('The camera says 2 Nov 2026, 18:07:12.') && (await page.getByLabel('Its real time', { exact: true }).inputValue()) === '2026-11-02T18:07:12', 'the reference photo shown, its time as the camera says it filled in');
  ok((await page.locator('.po-line').nth(1).textContent()) === '5 files: no change.', 'the real time not changed yet: no change');
  await page.getByLabel('Its real time', { exact: true }).fill('2026-11-02T19:07:12');
  ok((await page.locator('.po-line').nth(1).textContent()) === line, `the same shift from the photo's real time (${await page.locator('.po-line').nth(1).textContent()})`);
  await page.getByRole('radio', { name: 'From one time zone to another' }).click();
  await page.getByLabel('The camera’s clock was set to', { exact: true }).selectOption('0');
  await page.getByLabel('The time where they were taken', { exact: true }).selectOption('330');
  ok((await page.locator('.po-line').nth(1).textContent()).startsWith('5 files 5 hours 30 minutes later — the first, 2 Nov 2026, 18:07:12, becomes 2 Nov 2026, 23:37:12.'), `from UTC to India: ${await page.locator('.po-line').nth(1).textContent()}`);
  await page.getByRole('radio', { name: 'By an amount' }).click();
  const shiftB = page.getByRole('button', { name: 'Shift the dates of 5 files 1 hour later' });
  await shiftB.click();
  await settled(page, /^The dates of 6 files shifted 1 hour later\./);
  const CANON = ['Holiday/Canon/IMG_0001.JPG', 'Holiday/Canon/IMG_0002.JPG', 'Holiday/Canon/IMG_0002.xmp', 'Holiday/Canon/IMG_0003.JPG', 'Holiday/Canon/IMG_0003.DNG', 'Holiday/Canon/IMG_0004.JPG'];
  const want1 = Object.fromEntries(CANON.map((p) => [p, expected(p).taken]));
  const after = Object.fromEntries((await rows(page)).map((r) => [r.path, r.cells[1]]));
  bad = CANON.filter((p) => after[p] !== plus(want1[p].replace(/-/g, ':').replace(/^(\d{4}):(\d\d):(\d\d)/, '$1:$2:$3'), 3600).replace(/^(\d{4}):(\d\d):(\d\d)/, '$1-$2-$3'));
  ok(!bad.length && after['Holiday/Phone/PXL_20261102_190912345.jpg'] === expected('Holiday/Phone/PXL_20261102_190912345.jpg').taken, `the table: the Canon's five and the sidecar an hour later, the Pixel's as they were ${bad.map((p) => `${p} ${after[p]}`).join(' | ')}`);
  ok((await tree(page)).length === ORIG.length && (await page.evaluate(() => window.__fs.writes)) === 6, `six files written in place, none added or removed (${await page.evaluate(() => window.__fs.writes)} writes)`);
  if (haveExif) {
    const now = await nativeOf(page);
    bad = CANON.flatMap((p) => shifted(now[p] || {}, ORIG_TAGS[p] || {}, 3600).map((x) => `${p}: ${x}`));
    const others = MEDIA.map((f) => f.path).filter((p) => !CANON.includes(p) && !p.endsWith('broken.jpg')).flatMap((p) => shifted(now[p] || {}, ORIG_TAGS[p] || {}, 0).map((x) => `${p}: ${x}`));
    ok(!bad.length, `native ExifTool: every date the Canon wrote an hour later — EXIF's, the DNG's, the sidecar's XMP — its sub-seconds and the GPS's time as they were ${bad.slice(0, 6).join(' | ')}`);
    ok(!others.length, `native ExifTool: every other file's dates untouched ${others.slice(0, 4).join(' | ')}`);
  }
  ok((await undo.textContent()) === 'Undo: the shift of 6 files', `Undo: ${await undo.textContent()}`);
  await undo.click();
  await settled(page, /^Undone: the dates of 6 files shifted back\./);
  bad = await tableBad(page);
  ok(!bad.length, `undone: the table as truth.json says again ${bad.join(' | ')}`);
  if (haveExif) {
    const now = await nativeOf(page);
    bad = CANON.flatMap((p) => shifted(now[p] || {}, ORIG_TAGS[p] || {}, 0).map((x) => `${p}: ${x}`));
    ok(!bad.length, `native ExifTool: the Canon's dates as they were ${bad.slice(0, 6).join(' | ')}`);
  }

  // ------------------------------------------------------------------ the photos without a date taken: from their names; taken out again
  const undCard = page.locator('.card', { hasText: 'Photos and videos without a date taken' });
  ok((await undCard.locator('.po-line').textContent()) === '3 files of the 5 files without a date taken get one (2 files without a date in its name are left).', `the photos without a date: ${await undCard.locator('.po-line').textContent()}`);
  const undList = await undCard.locator('.po-moves li').allTextContents();
  ok(same(undList, ['WhatsApp/IMG-20261103-WA0007.jpg → 3 Nov 2026 (the day alone: 00:00 is written)', 'WhatsApp/IMG-20261103-WA0008.jpg → 3 Nov 2026 (the day alone: 00:00 is written)', 'Screenshots/Screenshot_20261104-101244_Maps.png → 4 Nov 2026, 10:12:44']), `each with the date it gets (${undList.join(' | ')})`);
  await page.getByRole('radio', { name: 'A date I type' }).click();
  ok((await undCard.locator('.po-line').textContent()) === '5 files without a date taken: type the date to write.', 'a typed date asked for');
  await page.getByLabel('The date to write', { exact: true }).fill('2026-11-05T12:00');
  ok((await undCard.locator('.po-line').textContent()).startsWith('5 files of the 5 files without a date taken get one'), `a typed date for all five (${await undCard.locator('.po-line').textContent()})`);
  await page.getByRole('radio', { name: 'The date in its name' }).click();
  await page.getByRole('button', { name: 'Write the date into 3 files' }).click();
  await settled(page, /^The date written into 3 files\./);
  const WROTE = { 'Holiday/WhatsApp/IMG-20261103-WA0007.jpg': '2026:11:03 00:00:00', 'Holiday/WhatsApp/IMG-20261103-WA0008.jpg': '2026:11:03 00:00:00', 'Holiday/Screenshots/Screenshot_20261104-101244_Maps.png': '2026:11:04 10:12:44' };
  const r3 = Object.fromEntries((await rows(page)).map((r) => [r.path, r.cells]));
  bad = Object.entries(WROTE).filter(([p, v]) => r3[p]?.[1] !== v.replace(/^(\d{4}):(\d\d):(\d\d)/, '$1-$2-$3') || r3[p]?.[2] !== 'Camera').map(([p]) => `${p}: ${r3[p]?.slice(1, 3)}`);
  ok(!bad.length, `the table: their date taken now the camera's ${bad.join(' | ')}`);
  ok((await page.locator('.po-line').first().textContent()).startsWith('13 files to rename'), `…and they are renamed with the others now (${await page.locator('.po-line').first().textContent()})`);
  if (haveExif) {
    const now = await nativeOf(page);
    bad = Object.entries(WROTE).filter(([p, v]) => now[p]?.['ExifIFD:DateTimeOriginal'] !== v || now[p]?.['ExifIFD:CreateDate'] !== v || now[p]?.['ExifIFD:OffsetTimeOriginal'] !== '+05:30' || now[p]?.['ExifTool:Error']).map(([p]) => `${p}: ${JSON.stringify(now[p])}`);
    ok(!bad.length, `native ExifTool: DateTimeOriginal, CreateDate and the zone (+05:30) written into the JPEGs and the PNG ${bad.join(' | ')}`);
  }
  await undo.click();
  await settled(page, /^Undone: the dates taken out of 3 files again\./);
  bad = await tableBad(page);
  ok(!bad.length, `undone: the dates from their names again ${bad.join(' | ')}`);
  if (haveExif) {
    const now = await nativeOf(page);
    bad = Object.keys(WROTE).filter((p) => now[p]?.['ExifIFD:DateTimeOriginal'] || now[p]?.['ExifIFD:CreateDate'] || now[p]?.['ExifIFD:OffsetTimeOriginal'] || now[p]?.['ExifTool:Error'] || now[p]?.['File:ImageWidth'] !== ORIG_TAGS[p]?.['File:ImageWidth']);
    ok(!bad.length, `native ExifTool: the dates taken out again, the pictures whole ${bad.join(' | ')}`);
  }

  // ------------------------------------------------------------------ the list
  const csvPath = await download(page, () => page.getByRole('button', { name: 'Save the list (.csv)' }).click());
  const csv = readFileSync(csvPath, 'utf8');
  const lines = csv.replace(/^\uFEFF/, '').trimEnd().split('\r\n');
  const today = new Date(); const z = (v) => String(v).padStart(2, '0');
  ok(/photos-Holiday-\d{4}-\d\d-\d\d\.csv$/.test(csvPath) && csv.startsWith('\uFEFF') && lines.length === MEDIA.length + 1 && lines[0] === 'File,Kind,Date taken,From,Camera,New name,Done', `the list: a header and a row a file, CRLF, a BOM (${lines.length} lines; ${csvPath.replace(/^.*[\\/]/, '')}; ${today.getFullYear()}-${z(today.getMonth() + 1)})`);
  ok(lines.includes('Holiday/Canon/IMG_0001.JPG,photo,2026-11-02 18:07:12,taken (the camera’s date),Canon EOS 600D,Holiday/Canon/2026-11-02 18.07.12.JPG,') && lines.includes('Holiday/WhatsApp/IMG-20261103-WA0007.jpg,photo,2026-11-03 00:00:00,from the file’s name,,,'), `its rows (${lines.slice(1, 3).join(' | ')})`);

  // ------------------------------------------------------------------ leave to change the folder refused
  await page.evaluate(() => { window.__fs.granted = false; window.__fs.deny = true; });
  await renB.click();
  await page.waitForFunction(() => /did not allow changes to Holiday: nothing was changed/.test(document.querySelector('.po-status')?.textContent || ''), null, { timeout: 10000 }).catch(() => {});
  ok(/did not allow changes to Holiday: nothing was changed/.test(await status(page)) && same(await tree(page), ORIG), `leave refused: nothing renamed, and said (${await status(page)})`);
  ok(!page.errors.length, `no page errors ${page.errors.join(' | ')}`);

  // ------------------------------------------------------------------ leaving the tab
  const live = await page.evaluate(() => window.__pw.live);
  const kept = await released(page, 'photoorg');
  ok(live >= 1 && (await page.evaluate(() => window.__pw.live)) === 0, `leaving the tab ends its workers (${live} → ${await page.evaluate(() => window.__pw.live)})`);
  ok(!kept.length, `leaving the tab lets the reference photo's preview go (${kept.map((b) => b.from).join(', ')})`);
  await page.close();

  // ------------------------------------------------------------------ names swapped, no browser's move: through temporary names, copied
  const sw = await newPage({ viewport: { width: 1366, height: 900 }, timezoneId: 'Asia/Kolkata' });
  await sw.route('**/__photos/**', (r) => r.fulfill({ path: join(GAL, decodeURIComponent(new URL(r.request().url()).pathname.replace(/^.*\/__photos\//, ''))) }));
  await sw.goto(`${base}#/photoorg`);
  await sw.waitForSelector('.po-drop');
  const SWAP = [ // two photos each named by the other's time, the sidecar by its photo's old name; one only a case away from its name
    { path: 'Holiday/Canon/2026-11-02 18.08.41.JPG', src: 'Holiday/Canon/IMG_0001.JPG', mtime: MTIME },
    { path: 'Holiday/Canon/2026-11-02 18.07.12.JPG', src: 'Holiday/Canon/IMG_0002.JPG', mtime: MTIME },
    { path: 'Holiday/Canon/2026-11-02 18.07.12.xmp', src: 'Holiday/Canon/IMG_0002.xmp', mtime: MTIME },
    { path: 'Holiday/Canon/2026-11-02 18.09.30.jpg', src: 'Holiday/Canon/IMG_0003.JPG', mtime: MTIME },
  ];
  await sw.evaluate(standIn, { files: SWAP, root: 'Holiday' });
  await sw.evaluate(() => { window.__fs.useMove = false; });
  const sizes0 = Object.fromEntries(await sw.evaluate(() => window.__tree()));
  await sw.getByRole('button', { name: 'Choose a folder', exact: true }).click();
  await readDone(sw);
  await sw.locator('label.switch', { hasText: 'Extensions in small letters' }).click();
  ok((await sw.locator('.po-line').first().textContent()) === '3 files to rename · 1 named so already · 0 left as they are (no date taken inside)', `the swap's plan: ${await sw.locator('.po-line').first().textContent()}`);
  await sw.getByRole('button', { name: 'Rename 3 files' }).click();
  await settled(sw, /^Renamed 3 files\./);
  const sizes1 = Object.fromEntries(await sw.evaluate(() => window.__tree()));
  const WANT = { 'Holiday/Canon/2026-11-02 18.07.12.jpg': 'Holiday/Canon/2026-11-02 18.08.41.JPG', 'Holiday/Canon/2026-11-02 18.08.41.jpg': 'Holiday/Canon/2026-11-02 18.07.12.JPG', 'Holiday/Canon/2026-11-02 18.08.41.xmp': 'Holiday/Canon/2026-11-02 18.07.12.xmp', 'Holiday/Canon/2026-11-02 18.09.30.jpg': 'Holiday/Canon/2026-11-02 18.09.30.jpg' };
  bad = Object.entries(WANT).filter(([to, from]) => sizes1[to] !== sizes0[from]).map(([to, from]) => `${to} ${sizes1[to]} (want ${from}'s ${sizes0[from]})`);
  ok(!bad.length && Object.keys(sizes1).length === 4 && !Object.keys(sizes1).some((p) => p.includes('.~photoorg')), `swapped through temporary names: each photo under its own time, whole, nothing left at a temporary name (${Object.keys(sizes1).join(', ')}) ${bad.join(' | ')}`);
  ok((await sw.evaluate(() => window.__fs.move)) === 0 && (await sw.evaluate(() => window.__fs.writes)) >= 3, `without the browser's move: copied, then the old removed (${await sw.evaluate(() => window.__fs.writes)} copies)`);
  if (haveExif) {
    const now = await nativeOf(sw);
    ok(now['Holiday/Canon/2026-11-02 18.07.12.jpg']?.['ExifIFD:DateTimeOriginal'] === '2026:11:02 18:07:12' && now['Holiday/Canon/2026-11-02 18.08.41.jpg']?.['ExifIFD:DateTimeOriginal'] === '2026:11:02 18:08:41', 'native ExifTool: each name its photo\'s own time');
  }
  await sw.locator('button', { hasText: /^Undo: / }).click();
  await settled(sw, /^Undone: 3 files given back their old names\./);
  ok(same(Object.fromEntries(await sw.evaluate(() => window.__tree())), sizes0), 'the swap undone: each photo under its old name');
  ok(!sw.errors.length, `swap: no page errors ${sw.errors.join(' | ')}`);
  await sw.close();

  // ------------------------------------------------------------------ read only: the webkitdirectory input (no File System Access), UTC
  const ro = await newPage({ viewport: { width: 1366, height: 900 }, timezoneId: 'UTC' });
  await ro.addInitScript(watchWorkers);
  await ro.addInitScript(() => Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 4 })); // one worker
  await ro.addInitScript(() => { delete window.showDirectoryPicker; window.showDirectoryPicker = undefined; });
  await ro.goto(`${base}#/photoorg`);
  await ro.waitForSelector('.po-drop');
  const chooser = ro.waitForEvent('filechooser');
  await ro.getByRole('button', { name: 'Choose a folder', exact: true }).click();
  await (await chooser).setFiles(join(GAL, 'Holiday'));
  await readDone(ro);
  bad = await tableBad(ro, 0);
  ok(!bad.length, `a folder by the webkitdirectory input: every date as truth.json says — the video's UTC date in this computer's zone (UTC) ${bad.join(' | ')}`);
  ok((await ro.locator('.po-notes').textContent()).includes('This browser lets a page read a folder but not change it') && await ro.getByRole('button', { name: /^Rename/ }).isDisabled() && await ro.getByRole('button', { name: /^Shift the dates/ }).isDisabled(), `read, not changed: the buttons off, and said (${await ro.locator('.po-notes').textContent()})`);
  // Stop while reading: the many-files folder, two batches one after the other; the first held back, Stop pressed meanwhile
  await ro.evaluate(() => { window.__pw.slow = 1500; });
  const ch2 = ro.waitForEvent('filechooser');
  await ro.getByRole('button', { name: 'Read it again' }).click();
  await (await ch2).setFiles(join(MANY, 'Holiday'));
  await ro.waitForFunction(() => /Reading the dates/.test(document.querySelector('.po-status')?.textContent || ''), null, { timeout: 30000 });
  await ro.getByRole('button', { name: 'Stop' }).click();
  await ro.waitForFunction(() => /stopped: \d+ files? not read/.test(document.querySelector('.po-status')?.textContent || ''), null, { timeout: 60000 });
  const N4 = MEDIA.length * 4;
  ok(new RegExp(`^40 files read in [\\d.]+ s — stopped: ${N4 - 40} files not read \\(their dates from their names or the files’ dates\\)\\.$`).test(await status(ro)), `Stop while reading: the batch under way kept, the rest not read, said (${await status(ro)})`);
  const rr = await rows(ro);
  const unread = rr.filter((r) => r.cells[3] === '—' && /^(File name|File date|Last edit)$/.test(r.cells[2])).length;
  ok(rr.length === N4 && unread >= N4 - 40, `…every file listed, those not read by their names or the files' dates (${rr.length} rows, ${unread} without a camera)`);
  await ro.evaluate(() => { window.__pw.slow = 0; });
  ok(!ro.errors.length, `read only: no page errors ${ro.errors.join(' | ')}`);
  await ro.close();

  // ------------------------------------------------------------------ many files: read in batches by two workers
  const mp = await newPage({ viewport: { width: 1366, height: 900 }, timezoneId: 'Asia/Kolkata' });
  await mp.addInitScript(watchWorkers);
  await mp.addInitScript(() => Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 8 }));
  await mp.addInitScript(() => { window.showDirectoryPicker = undefined; });
  await mp.goto(`${base}#/photoorg`);
  await mp.waitForSelector('.po-drop');
  const ch3 = mp.waitForEvent('filechooser');
  await mp.getByRole('button', { name: 'Choose a folder', exact: true }).click();
  await (await ch3).setFiles(join(MANY, 'Holiday'));
  await readDone(mp);
  const mrows = await rows(mp);
  const firsts = mrows.filter((r) => /\/Canon\/IMG_0001\.JPG$/.test(r.path)).map((r) => r.cells[1]);
  ok((await status(mp)).startsWith(`${MEDIA.length * 4} files read in`) && (await mp.evaluate(() => window.__pw.made)) === 2, `${MEDIA.length * 4} files read in batches by two workers (${await status(mp)}; ${await mp.evaluate(() => window.__pw.made)} workers)`);
  ok(mrows.length === MEDIA.length * 4 && firsts.length === 4 && firsts.every((x) => x === '2026-11-02 18:07:12'), `every copy read alike (${mrows.length} rows; ${firsts.join(', ')})`);
  ok((await mp.locator('.po-sum').textContent()).startsWith('64 photos and videos in 28 folders (and 4 sidecars): 40 with the date taken inside, 12 with a date only in their name, 8 without one · 4 files ExifTool could not read'), `the summary counts the copies (${await mp.locator('.po-sum').textContent()})`);
  ok(!mp.errors.length, `many files: no page errors ${mp.errors.join(' | ')}`);
  await mp.close();

  // ------------------------------------------------------------------ a folder dropped on the tab (its entries: read, not changed)
  const dp = await newPage({ viewport: { width: 1366, height: 900 }, timezoneId: 'Asia/Kolkata' });
  await dp.route('**/__photos/**', (r) => r.fulfill({ path: join(GAL, decodeURIComponent(new URL(r.request().url()).pathname.replace(/^.*\/__photos\//, ''))) }));
  await dp.goto(`${base}#/photoorg`);
  await dp.waitForSelector('.po-drop');
  await dp.evaluate(async (files) => {
    const blobs = await Promise.all(files.map(async (f) => [f, await (await fetch(`__photos/${f.src.split('/').map(encodeURIComponent).join('/')}`)).blob()]));
    const fileEntry = (f, b) => { const n = f.path.split('/').at(-1); return { isFile: true, isDirectory: false, name: n, file: (res) => res(new File([b], n, { type: b.type, lastModified: Date.parse(f.mtime) })) }; };
    const dirEntry = (n, kids) => ({ isFile: false, isDirectory: true, name: n, createReader: () => { let given = false; return { readEntries: (res) => { res(given ? [] : kids); given = true; } }; } });
    const sub = new Map();
    for (const [f, b] of blobs) { const d = f.path.split('/')[1]; if (!sub.has(d)) sub.set(d, []); sub.get(d).push(fileEntry(f, b)); }
    const root = dirEntry('Holiday', [...sub].map(([d, kids]) => dirEntry(d, kids)));
    const ev = new Event('drop', { bubbles: true, cancelable: true });
    Object.defineProperty(ev, 'dataTransfer', { value: { items: [{ kind: 'file', webkitGetAsEntry: () => root }], types: ['Files'], files: [] } });
    document.querySelector('.po-drop').dispatchEvent(ev);
  }, FILES);
  await readDone(dp);
  bad = await tableBad(dp);
  ok(!bad.length, `a folder dropped: every date as truth.json says ${bad.join(' | ')}`);
  ok((await dp.locator('.po-notes').textContent()).includes('This folder was given to the page as copies of its files') && await dp.getByRole('button', { name: /^Rename/ }).isDisabled(), 'dropped: read, not changed — choose it with “Choose a folder” to change it, said');
  ok(!dp.errors.length, `dropped: no page errors ${dp.errors.join(' | ')}`);
  await dp.close();

  // ------------------------------------------------------------------ WCAG 2.2 A / AA, both themes, the results shown
  for (const scheme of ['light', 'dark']) {
    const ax = await newPage({ viewport: { width: 1366, height: 900 }, colorScheme: scheme, bypassCSP: true, timezoneId: 'Asia/Kolkata' });
    await ax.route('**/__photos/**', (r) => r.fulfill({ path: join(GAL, decodeURIComponent(new URL(r.request().url()).pathname.replace(/^.*\/__photos\//, ''))) }));
    await ax.goto(`${base}#/photoorg`);
    await ax.waitForSelector('.po-drop');
    await ax.evaluate(standIn, { files: FILES, root: 'Holiday' });
    await ax.getByRole('button', { name: 'Choose a folder', exact: true }).click();
    await readDone(ax);
    await ax.getByRole('radio', { name: 'From a photo whose real time you know' }).click();
    await ax.addScriptTag({ content: AXE });
    const vv = await ax.evaluate(async (tags) => (await window.axe.run(document, { runOnly: { type: 'tag', values: tags }, resultTypes: ['violations'] })).violations.map((x) => `${x.id}: ${x.nodes.slice(0, 2).map((n) => n.target.join(' ')).join(', ')}`), TAGS);
    ok(!vv.length, `${scheme}: no WCAG 2.2 A / AA violations with the results shown ${vv.join(' | ')}`);
    await ax.close();
  }

  // ------------------------------------------------------------------ the phone
  await pcOnlyOnPhone({ base, page: newPage, devices, ok }, 'photoorg');
};
