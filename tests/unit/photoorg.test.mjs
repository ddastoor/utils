// The Photo Organizer (potentials #63): ExifTool's library on zeroperl (src/lib/photoorg-perl.ts) held to the native exiftool —
// every date tag of the test folder (tests/fixtures/photoorg, python3 scripts/make-photoorg-fixtures.py) as `exiftool -G1` reads
// it, files whose dates were shifted or written read back by it, the picture inside each file unchanged (the file stripped of its
// metadata by the native exiftool, byte for byte) and back as it was after the shift is undone —; the date each file is taken
// at (src/lib/photoorg.ts) against truth.json; the renames (patterns, companions, clashes, folders, the photos without a date).
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const FIX = new URL('../fixtures/', import.meta.url);
const haveExif = (() => { try { execFileSync('exiftool', ['-ver'], { stdio: 'pipe' }); return true; } catch { return false; } })();

export default async (t, { load }) => {
  const L = await load('/src/lib/photoorg.ts');
  const P = await load('/src/lib/photoorg-perl.ts');
  const truth = JSON.parse(readFileSync(new URL('photoorg/truth.json', FIX), 'utf8'));
  const tmp = mkdtempSync(join(tmpdir(), 'photoorg-'));
  try {
    // ---------------------------------------------------------------- dates as ExifTool and people write them
    const w = (s) => { const p = L.parseDate(s); return p ? L.isoText(p.wall) + (p.wall.ms ? `.${String(p.wall.ms).padStart(3, '0')}` : '') + (p.offset != null ? ` ${L.zoneText(p.offset)}` : '') : null; };
    t.eq([w('2026:11:02 19:07:12'), w('2026:11:02 19:07:12.345+05:30'), w('2026:11:02 19:07:12Z'), w('2026-11-02T19:07:12-04:00'), w('2026:11:02'),
      w('0000:00:00 00:00:00'), w('2026:02:30 10:00:00'), w('    :  :     :  :  '), w(12)],
    ['2026-11-02 19:07:12', '2026-11-02 19:07:12.345 +05:30', '2026-11-02 19:07:12 +00:00', '2026-11-02 19:07:12 -04:00', '2026-11-02 00:00:00', null, null, null, null],
    'dates as ExifTool prints them: sub-seconds and zones kept, the empty date of a camera without a clock and impossible days refused');
    const nd = (s) => { const r = L.nameDate(s); return r ? `${L.isoText(r.wall)}${r.wall.ms ? `.${r.wall.ms}` : ''}${r.timed ? '' : ' (day)'}` : null; };
    t.eq(['IMG_20261102_190712.jpg', 'PXL_20261102_190712345.jpg', 'Screenshot_20261102-190712_WhatsApp.png', 'IMG-20261103-WA0007.jpg', 'VID-20261103-WA0002.mp4',
      'WhatsApp Image 2026-11-02 at 19.07.12.jpeg', 'Screenshot 2026-11-03 at 10.12.44.png', 'Screenshot from 2026-11-03 10-12-44.png', '2026-11-02 19.07.12.jpg',
      'IMG_4471.HEIC', 'DSC_20261340.JPG', 'scan-001.jpg'].map(nd),
    ['2026-11-02 19:07:12', '2026-11-02 19:07:12.345', '2026-11-02 19:07:12', '2026-11-03 00:00:00 (day)', '2026-11-03 00:00:00 (day)', '2026-11-02 19:07:12',
      '2026-11-03 10:12:44', '2026-11-03 10:12:44', '2026-11-02 19:07:12', null, null, null],
    'the date in a file\'s name as phones, cameras and computers write it (a day alone said so); none in a camera\'s counter');

    // ---------------------------------------------------------------- the folder read in one run, against the native exiftool
    const { ZeroPerl, MemoryFileSystem } = await import('@6over3/zeroperl-ts');
    const fs = new MemoryFileSystem({ '/': '' }), out = { text: '' }, dec = new TextDecoder();
    const perl = await ZeroPerl.create({ env: P.PERL_ENV, fileSystem: fs, stdout: (d) => { out.text += typeof d === 'string' ? d : dec.decode(d, { stream: true }); }, stderr: () => {} });
    const run = { perl, fs, out };
    const files = truth.files.map((f) => {
      const bytes = readFileSync(new URL(f.from ? f.from : `photoorg/${f.path}`, FIX));
      const p = join(tmp, f.path); execFileSync('mkdir', ['-p', p.slice(0, p.lastIndexOf('/'))]); writeFileSync(p, bytes);
      return { ...f, bytes, disk: p, name: f.path.split('/').pop(), kind: L.kindOf(f.path), mtime: f.mtime ? Date.parse(f.mtime) : Date.parse('2026-12-01T00:00:00Z') };
    });
    const readable = files.filter((f) => f.kind);   // sidecars too: Lightroom's .xmp holds the dates (shifted with their photo)
    const t0 = performance.now();
    const tags = await P.readBatch(run, readable.map((f) => ({ data: new Uint8Array(f.bytes), ext: f.name.split('.').pop().toLowerCase() })));
    const ms = performance.now() - t0;
    t.ok(tags.length === readable.length, `${readable.length} files read in one run of ExifTool (${Math.round(ms)} ms, ${Math.round(ms / readable.length)} ms a file)`);
    const byPath = new Map(readable.map((f, i) => [f.path, tags[i]]));
    const native = (path) => {   // exiftool exits with 1 for a file it cannot read: its JSON is still on stdout
      let o; try { o = execFileSync('exiftool', ['-fast', '-j', '-G1', '-a', '-Error', '-Warning', ...P.READ_TAGS.map((x) => `-${x}`), path], { stdio: ['ignore', 'pipe', 'ignore'] }); } catch (e) { o = e.stdout; }
      return JSON.parse(o.toString())[0];
    };
    if (haveExif) {
      const bad = [];
      for (const f of readable) {
        const nat = native(f.disk);
        const ours = byPath.get(f.path);
        for (const w of ['Error', 'Warning']) if ((ours[w] ?? null) !== (nat[`ExifTool:${w}`] ?? null)) bad.push(`${f.name} ${w}: ${ours[w]} (native ${nat[`ExifTool:${w}`]})`);
        for (const [k, v] of Object.entries(nat)) {
          if (/^(SourceFile|System:|ExifTool:)/.test(k)) continue;
          if (JSON.stringify(ours[k]) !== JSON.stringify(v)) bad.push(`${f.name} ${k}: ${JSON.stringify(ours[k])} (native ${JSON.stringify(v)})`);
        }
        for (const k of Object.keys(ours)) if (!(k in nat) && !/^(Error|Warning)$/.test(k)) bad.push(`${f.name} ${k}: not read by the native exiftool`);
      }
      t.eq(bad, [], `every tag of every file read as the native exiftool -fast -j -G1 reads it — numbers as numbers, its errors and warnings (${readable.length} files)`);
    } else t.ok(true, 'the native exiftool is not installed: its reading is not compared (apt install libimage-exiftool-perl)');
    t.eq([byPath.get('Holiday/Canon/broken.jpg')['File:FileType'], byPath.get('Holiday/Canon/broken.jpg').Error], ['TXT', undefined], 'a ".jpg" that holds text is read as what it is: text, no date inside');
    // files ExifTool cannot read, in a second batch (their names numbered on from the first's)
    let seed = 7; const noise = (n) => Uint8Array.from({ length: n }, () => (seed = (seed * 1103515245 + 12345) >>> 0) >>> 24);
    const half = files.find((f) => f.path.endsWith('IMG_0001.JPG')).bytes;
    const odd = [['empty.jpg', new Uint8Array(0)], ['noise.jpg', noise(500)], ['noise.mp4', noise(500)], ['half.jpg', new Uint8Array(half.subarray(0, half.length >> 1))]];
    const oddTags = await P.readBatch(run, odd.map(([n, d]) => ({ data: d, ext: n.split('.').pop() })), readable.length);
    t.eq(oddTags.map((x) => [x.Error ?? null, x['ExifIFD:DateTimeOriginal'] ?? null]), [['File is empty', null], ['File format error', null], ['File format error', null], [null, '2026:11:02 18:07:12']],
      'an empty file and random bytes have ExifTool\'s error; half a photo still gives its date');
    if (haveExif) {
      const natOdd = odd.map(([n, d]) => { const p = join(tmp, n); writeFileSync(p, d); const o = native(p); return [o['ExifTool:Error'] ?? null, o['ExifIFD:DateTimeOriginal'] ?? null]; });
      t.eq(oddTags.map((x) => [x.Error ?? null, x['ExifIFD:DateTimeOriginal'] ?? null]), natOdd, 'the same as the native exiftool says of them');
    }

    // ---------------------------------------------------------------- the date taken, where from, the camera
    const items = files.filter((f) => f.kind).map((f) => {
      const tg = byPath.get(f.path) || null;
      const err = tg && tg.Error ? String(tg.Error) : undefined;
      return { path: f.path, size: f.bytes.length, lastModified: f.mtime, kind: f.kind, tags: err ? null : tg, error: err, taken: tg && !err ? L.dateTaken(tg, f.name, f.mtime) : f.kind === 'sidecar' ? null : L.dateTaken({}, f.name, f.mtime) };
    });
    const local = (ms) => { const x = L.localWall(ms); return L.isoText(x); };
    const bad = [];
    for (const it of items) {
      const want = truth.truth[it.path];
      if (!want || !want.date) { if (it.kind !== 'sidecar' && it.taken && it.taken.src !== 'file') bad.push(`${it.path}: a date (${L.isoText(it.taken.wall)}) where none was expected`); continue; }
      let exp = want.date;
      if (exp.startsWith('utc ')) exp = local(Date.parse(exp.slice(4).replace(' ', 'T') + 'Z'));
      if (exp.startsWith('file ')) exp = local(Date.parse(exp.slice(5)));
      const got = it.taken ? L.isoText(it.taken.wall) + (it.taken.wall.ms ? `.${String(it.taken.wall.ms).padStart(3, '0')}` : '') : null;
      if (got !== exp || it.taken.src !== want.src) bad.push(`${it.path}: ${got} from ${it.taken?.src} (expected ${exp} from ${want.src})`);
      const cam = it.tags ? L.cameraOf(it.tags) : '';
      if (cam !== want.camera) bad.push(`${it.path}: camera "${cam}" (expected "${want.camera}")`);
    }
    t.eq(bad, [], `each file's date taken, where it comes from and its camera as truth.json says (${items.length} files: the camera's date with its sub-seconds, a video's UTC date in this zone, Apple's Keys date, the name, the last edit, the file's date)`);
    const cams = items.map((it) => (it.tags ? L.cameraOf(it.tags) : ''));
    t.eq([L.cameraOf({ 'IFD0:Make': 'NIKON CORPORATION', 'IFD0:Model': 'NIKON D3500' }), L.cameraOf({ 'IFD0:Make': 'SONY', 'IFD0:Model': 'ILCE-7M3' }), L.cameraOf({ 'IFD0:Make': 'samsung', 'IFD0:Model': 'SM-G991B' }),
      L.cameraOf({ 'IFD0:Make': 'Canon', 'IFD0:Model': 'Canon EOS 600D' }), L.cameraOf({ 'IFD0:Make': 'HTC' }), L.cameraOf({})],
    ['NIKON D3500', 'Sony ILCE-7M3', 'Samsung SM-G991B', 'Canon EOS 600D', 'HTC', ''], 'cameras named as people say them');

    // ---------------------------------------------------------------- the files that belong together
    const groups = L.companions(items).filter((g) => g.length > 1).map((g) => g.map((i) => items[i].path.split('/').slice(1).join('/')).sort());
    t.eq(groups, [['Canon/IMG_0002.JPG', 'Canon/IMG_0002.xmp'], ['Canon/IMG_0003.DNG', 'Canon/IMG_0003.JPG'], ['iPhone/IMG_4471.HEIC', 'iPhone/IMG_4471.MOV']],
      'renamed together: a photo and its sidecar, a RAW and its JPEG, a Live Photo and its video');
    const lone = L.companions([
      { path: 'H/IMG_1234.JPG', kind: 'photo', taken: { wall: L.parseDate('2026:11:02 10:00:00').wall, src: 'original', timed: true } },
      { path: 'H/IMG_1234.MP4', kind: 'video', taken: { wall: L.parseDate('2026:08:15 10:00:00').wall, src: 'video', timed: true } },
    ]);
    t.eq(lone.length, 2, 'two cameras\' IMG_1234 months apart are not taken for one photo');

    // ---------------------------------------------------------------- renames
    const existing = files.map((f) => f.path);
    const plan = (o, ex = existing) => L.planRenames(items, { pattern: L.PRESETS[0].pattern, keepName: false, lowerExt: false, folders: 'none', undated: 'leave', ...o }, ex, cams);
    const view = (moves) => Object.fromEntries(moves.map((m) => [items[m.i].path.slice(8), m.same ? (m.why ? `= (${m.why})` : '=') : m.to.slice(8)]).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
    const vid = L.localWall(Date.parse('2026-11-02T13:45:00Z')), vidName = `${vid.y}-${String(vid.mo).padStart(2, '0')}-${String(vid.d).padStart(2, '0')} ${String(vid.h).padStart(2, '0')}.${String(vid.mi).padStart(2, '0')}.00`;
    t.eq(view(plan({})), {
      'Canon/IMG_0001.JPG': 'Canon/2026-11-02 18.07.12.JPG', 'Canon/IMG_0002.JPG': 'Canon/2026-11-02 18.08.41.JPG', 'Canon/IMG_0002.xmp': 'Canon/2026-11-02 18.08.41.xmp',
      'Canon/IMG_0003.DNG': 'Canon/2026-11-02 18.09.30.DNG', 'Canon/IMG_0003.JPG': 'Canon/2026-11-02 18.09.30.JPG', 'Canon/IMG_0004.JPG': 'Canon/2026-11-02 18.09.30 (2).JPG',
      'Canon/broken.jpg': '= (no date inside)', 'Downloads/sunset.jpg': '= (no date inside)', 'Phone/2026-11-02 19.10.00.jpg': '=',
      'Phone/PXL_20261102_190912345.jpg': 'Phone/2026-11-02 19.09.12.jpg', 'Phone/PXL_20261102_191500123.mp4': `Phone/${vidName}.mp4`,
      'Scans/scan-001.jpg': '= (no date inside)', 'Screenshots/Screenshot_20261104-101244_Maps.png': '= (no date inside)',
      'WhatsApp/IMG-20261103-WA0007.jpg': '= (no date inside)', 'WhatsApp/IMG-20261103-WA0008.jpg': '= (no date inside)',
      'iPhone/IMG_4471.HEIC': 'iPhone/2023-02-21 14.33.08.HEIC', 'iPhone/IMG_4471.MOV': 'iPhone/2023-02-21 14.33.08.MOV',
    }, 'renamed by the date taken (2026-11-02 18.07.12): the burst\'s second photo " (2)" by its sub-seconds, companions with their photos, a photo already so named kept, photos without a date inside left');
    const v2 = view(plan({ undated: 'name', lowerExt: true, keepName: true }));
    t.eq([v2['Canon/IMG_0001.JPG'], v2['Canon/IMG_0003.DNG'], v2['Canon/IMG_0002.xmp'], v2['WhatsApp/IMG-20261103-WA0007.jpg'], v2['WhatsApp/IMG-20261103-WA0008.jpg'], v2['Screenshots/Screenshot_20261104-101244_Maps.png'], v2['Scans/scan-001.jpg']],
      ['Canon/2026-11-02 18.07.12 IMG_0001.jpg', 'Canon/2026-11-02 18.09.30 IMG_0003.dng', 'Canon/2026-11-02 18.08.41 IMG_0002.xmp', 'WhatsApp/2026-11-03 IMG-20261103-WA0007.jpg',
        'WhatsApp/2026-11-03 IMG-20261103-WA0008.jpg', 'Screenshots/2026-11-04 10.12.44 Screenshot_20261104-101244_Maps.png', '= (no date inside)'],
      'the old name kept after the date, extensions in small letters, the date in a name used (a day alone without a time), the date of an edit not');
    const v3 = view(plan({ undated: 'file', folders: 'month', pattern: L.PRESETS[2].pattern }));
    t.eq([v3['Canon/IMG_0001.JPG'], v3['iPhone/IMG_4471.MOV'], v3['WhatsApp/IMG-20261103-WA0007.jpg'], v3['WhatsApp/IMG-20261103-WA0008.jpg'], v3['Scans/scan-001.jpg']],
      ['2026/2026-11/20261102_180712.JPG', '2023/2023-02/20230221_143308.MOV', '2026/2026-11/20261103.jpg', '2026/2026-11/20261103 (2).jpg', '2026/2026-10/20261001_090000.jpg'],
      'into folders by year and month, the phone\'s pattern, the day-only names numbered in their order, the scan by the date it was edited');
    const v4 = view(plan({}, [...existing, 'Holiday/Canon/2026-11-02 18.07.12.jpg']));
    t.eq(v4['Canon/IMG_0001.JPG'], 'Canon/2026-11-02 18.07.12 (2).JPG', 'a name another file of the folder holds (in other capitals) is not taken');
    const v5 = view(plan({ pattern: '{YYYY}-{MM}-{DD} {hh}.{mm}.{ss} {camera}' }));
    t.eq([v5['Canon/IMG_0001.JPG'], v5['Phone/PXL_20261102_190912345.jpg']], ['Canon/2026-11-02 18.07.12 Canon EOS 600D.JPG', 'Phone/2026-11-02 19.09.12 Google Pixel 8.jpg'], 'the camera in the name');
    t.eq([L.fillPattern('{YYYY}-{MM}-{DD} {camera}', L.parseDate('2026:11:02 10:00:00').wall, { name: 'a.jpg', camera: 'EOS 5D Mark IV/II: "x"', kind: 'photo' }),
      L.fillPattern('{type}_{YYYY}{MM}{DD}_{hh}{mm}{ss}', L.parseDate('2026:11:02 10:00:00').wall, { name: 'a.mp4', camera: '', kind: 'video' }, false),
      L.fillPattern('{DD} {MMM} {YY}', L.parseDate('2026:11:02 10:00:00').wall, { name: 'a.jpg', camera: '', kind: 'photo' })],
    ['2026-11-02 EOS 5D Mark IV-II- -x-', 'VID_20261102', '02 Nov 26'], 'a pattern filled: characters Windows does not take replaced, a video\'s VID_, a day alone');
    t.eq([L.patternProblem(''), L.patternProblem('{YYYY}-{MM}'), L.patternProblem('{YYYY}{MM}{DD} {hours}'), L.patternProblem('{DD}.{MM}.{YYYY}')],
      ['The pattern is empty.', 'A pattern needs the year, the month and the day: {YYYY}, {MM} and {DD}.', '{hours} is not one of the names a pattern takes.', null], 'patterns refused in words');

    // ---------------------------------------------------------------- a camera's clock: shifted in the files, and back
    t.eq([L.shiftText(3600), L.shiftText(-5400), L.shiftText(90061), L.shiftText(-19800)],
      [{ shift: '0:0:0 1:0:0', sign: 1 }, { shift: '0:0:0 1:30:0', sign: -1 }, { shift: '0:0:1 1:1:1', sign: 1 }, { shift: '0:0:0 5:30:0', sign: -1 }], 'shifts as ExifTool takes them');
    t.eq([L.shiftWords(3600), L.shiftWords(-5400), L.shiftWords(90061), L.shiftWords(0)], ['1 hour later', '1 hour 30 minutes earlier', '1 day 1 hour 1 minute 1 second later', 'no change'], 'shifts in words');
    t.eq(L.shiftFor(L.parseDate('2026:11:02 18:07:12').wall, L.readTyped('2026-11-02 19:07:12')), truth.canonShift, 'the shift from a photo whose true time is known');
    t.eq([L.readTyped('2026-11-02 19:07'), L.readTyped('02/11/2026 19:07:30'), L.readTyped('2026-11-02'), L.readTyped('31/02/2026 10:00')].map((x) => (x ? L.isoText(x) : null)),
      ['2026-11-02 19:07:00', '2026-11-02 19:07:30', null, null], 'a true time typed (day first), refused without its time or as an impossible day');
    const strip = (bytes, ext) => {
      const a = join(tmp, `s.${ext}`), b = join(tmp, `s-out.${ext}`);
      writeFileSync(a, bytes); try { rmSync(b); } catch { /* none */ }
      execFileSync('exiftool', ['-q', '-q', '-all=', '-o', b, a]);
      return readFileSync(b);
    };
    // a video's media data (its mdat boxes), and its streams' packets hashed by the native FFmpeg
    const mdat = (b) => {
      const buf = Buffer.from(b), parts = [];
      for (let p = 0; p + 8 <= buf.length;) {
        let size = buf.readUInt32BE(p), hdr = 8;
        if (size === 1) { size = Number(buf.readBigUInt64BE(p + 8)); hdr = 16; } else if (size === 0) size = buf.length - p;
        if (size < hdr) break;
        if (buf.toString('latin1', p + 4, p + 8) === 'mdat') parts.push(buf.subarray(p + hdr, p + size));
        p += size;
      }
      return Buffer.concat(parts);
    };
    const streams = (src, ext) => {
      let p = src; if (typeof src !== 'string') { p = join(tmp, `v.${ext}`); writeFileSync(p, src); }
      try { return execFileSync('ffmpeg', ['-v', 'error', '-i', p, '-map', '0', '-c', 'copy', '-f', 'streamhash', '-hash', 'sha256', '-'], { stdio: ['ignore', 'pipe', 'ignore'] }).toString(); } catch { return null; }
    };
    const dates = (bytes, ext) => {
      const p = join(tmp, `d.${ext}`); writeFileSync(p, bytes);
      const o = JSON.parse(execFileSync('exiftool', ['-j', '-G1', '-a', '-time:all', p], { stdio: ['ignore', 'pipe', 'ignore'] }).toString())[0];
      return Object.fromEntries(Object.entries(o).filter(([k]) => !/^(SourceFile|System:|Composite:|ICC)/.test(k)).sort(([a], [b]) => (a < b ? -1 : 1)));   // in name order: a rewritten XMP orders its properties otherwise
    };
    for (const name of ['Canon/IMG_0001.JPG', 'Canon/IMG_0003.DNG', 'Canon/IMG_0002.xmp', 'Phone/PXL_20261102_191500123.mp4', 'iPhone/IMG_4471.MOV']) {
      const f = files.find((x) => x.path === `Holiday/${name}`), ext = name.split('.').pop().toLowerCase(), tg = byPath.get(f.path);
      const ops = L.shiftOps(tg, 3600);
      const r = await P.writeDates(run, new Uint8Array(f.bytes), ext, ops);
      t.ok(r.bytes && !r.error, `${name}: shifted an hour later — ${ops.map((o) => o.tag).join(', ')} (${r.error || 'written'})`);
      if (!r.bytes) continue;
      const shiftedTags = Object.fromEntries(Object.entries(r.tags).filter(([k]) => L.SHIFTED.test(k)));
      const want = Object.fromEntries(Object.entries(tg).filter(([k]) => L.SHIFTED.test(k)).map(([k, v]) => { const p = L.parseDate(v); return [k, p ? L.exifText(L.wallOf(L.keyOf(p.wall) + 3600000)) + String(v).slice(19) : v]; }));
      t.eq(shiftedTags, want, `${name}: every date the camera wrote an hour later, as the engine reads it back`);
      if (haveExif) {
        const nat = dates(r.bytes, ext), orig = dates(f.bytes, ext);
        const moved = Object.keys(orig).filter((k) => orig[k] !== nat[k]);
        t.eq(moved.sort(), ops.map((o) => o.tag).sort(), `${name}: the native exiftool sees those dates moved and no other (${moved.join(', ')})`);
        if (ext === 'xmp') {
          const rating = (b) => { const p = join(tmp, 'r.xmp'); writeFileSync(p, b); return execFileSync('exiftool', ['-s3', '-XMP-xmp:Rating', p]).toString().trim(); };
          t.eq([rating(r.bytes), rating(f.bytes)], ['4', '4'], `${name}: the sidecar's other tags kept (its rating)`);
        } else if (/^(mp4|mov)$/.test(ext)) {
          t.ok(mdat(r.bytes).equals(mdat(f.bytes)), `${name}: the video's media data byte for byte the original's (${mdat(f.bytes).length} bytes)`);
          const sh = streams(f.disk); if (sh) t.eq(streams(r.bytes, ext), sh, `${name}: every stream's packets as the native FFmpeg reads them, the original's`);
        } else t.ok(strip(r.bytes, ext).equals(strip(f.bytes, ext)), `${name}: the picture inside unchanged (stripped of metadata, byte for byte the original's)`);
      }
      const back = await P.writeDates(run, r.bytes, ext, L.shiftOps(r.tags, -3600));
      if (haveExif) t.eq(dates(back.bytes, ext), dates(f.bytes, ext), `${name}: shifted back, every date as it was`);
    }
    // a date written into photos that have none (from their names), and taken out again
    for (const [name, wall, off] of [['Screenshots/Screenshot_20261104-101244_Maps.png', '2026:11:04 10:12:44', 330], ['WhatsApp/IMG-20261103-WA0007.jpg', '2026:11:03 00:00:00', 330], ['Downloads/sunset.jpg', '2026:11:06 08:00:00', 0]]) {
      const f = files.find((x) => x.path === `Holiday/${name}`), ext = name.split('.').pop().toLowerCase();
      const ops = L.setOps('photo', L.parseDate(wall).wall, off);
      const r = await P.writeDates(run, new Uint8Array(f.bytes), ext, ops);
      t.ok(r.bytes && r.tags['ExifIFD:DateTimeOriginal'] === wall && r.tags['ExifIFD:OffsetTimeOriginal'] === L.zoneText(off), `${name}: its date written — ${wall} ${L.zoneText(off)} (${r.error || 'read back'})`);
      if (haveExif && r.bytes) {
        const nat = dates(r.bytes, ext);
        t.ok(nat['ExifIFD:DateTimeOriginal'] === wall && nat['ExifIFD:CreateDate'] === wall, `${name}: the native exiftool reads it (${nat['ExifIFD:DateTimeOriginal']})`);
        const again = L.dateTaken(r.tags, 'x.' + ext, 0);
        t.ok(again.src === 'original' && L.exifText(again.wall) === wall, `${name}: now its date taken is the camera's kind (${again.src})`);
        const un = await P.writeDates(run, r.bytes, ext, L.unsetOps(ops));
        t.ok(!Object.keys(dates(un.bytes, ext)).some((k) => /DateTimeOriginal|ExifIFD:CreateDate|OffsetTimeOriginal/.test(k)), `${name}: taken out again (undo)`);
      }
    }
    const vf = files.find((x) => x.path.endsWith('PXL_20261102_191500123.mp4'));
    const vset = L.setOps('video', L.parseDate('2026:11:02 19:15:00').wall, 330);
    t.eq(vset, [{ tag: 'QuickTime:CreateDate', value: '2026:11:02 13:45:00' }], 'a video\'s date written as QuickTime\'s, in UTC');
    const vw = await P.writeDates(run, new Uint8Array(vf.bytes), 'mp4', vset);
    t.ok(vw.unchanged || vw.tags?.['QuickTime:CreateDate'] === '2026:11:02 13:45:00', `the video's date written (${vw.unchanged ? 'it had it already' : vw.tags?.['QuickTime:CreateDate']})`);
    const bad2 = await P.writeDates(run, new Uint8Array(files.find((x) => x.name === 'broken.jpg').bytes), 'jpg', L.shiftOps({ 'ExifIFD:DateTimeOriginal': '2026:11:02 10:00:00' }, 60));
    t.ok(!!bad2.error && !bad2.bytes, `a file that is no picture is not written (${bad2.error})`);

    // a large video: written into a file made ready for it, read through windows — in a second, Perl's memory as it was
    // (the first writer, through zeroperl's file system and then a Perl string, took 15 s and 3 GB for a 92 MB video)
    const bigP = join(tmp, 'big.mp4');
    let madeBig = false;
    try { execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=size=1280x720:rate=30', '-t', '6', '-c:v', 'libx264', '-b:v', '16M', '-preset', 'ultrafast', '-metadata', 'creation_time=2026-11-02T13:45:00Z', bigP], { stdio: 'ignore' }); madeBig = true; } catch { /* no ffmpeg */ }
    if (madeBig) {
      const { openAsBlob } = await import('node:fs');
      const big = await openAsBlob(bigP);
      const mem0 = perl.exports?.memory?.buffer?.byteLength ?? 0;
      const [bt] = await P.readBatch(run, [{ data: big, ext: 'mp4' }]);
      const t1 = performance.now();
      let cur = null, last = bt;
      for (let k = 0; k < 3; k++) { const r = await P.writeDates(run, cur ?? big, 'mp4', L.shiftOps(last, 600)); cur = r.bytes; last = r.tags; }
      const took = performance.now() - t1, mem1 = perl.exports?.memory?.buffer?.byteLength ?? 0;
      t.ok(last['QuickTime:CreateDate'] === '2026:11:02 14:15:00' && Buffer.from(mdat(cur)).equals(Buffer.from(mdat(readFileSync(bigP)))),
        `a ${(big.size / 1048576).toFixed(1)} MB video shifted three times by 10 minutes: ${last['QuickTime:CreateDate']}, its media data byte for byte the original's (${Math.round(took)} ms)`);
      t.ok(mem1 - mem0 < 64 << 20, `Perl's memory as it was (${Math.round(mem0 / 1048576)} → ${Math.round(mem1 / 1048576)} MB)`);
    }

    // ---------------------------------------------------------------- the list
    const rows = L.csvRows(items, plan({}), cams, new Map([[0, 'renamed']]));
    t.ok(rows.length === items.length + 1 && rows[1][0] === items[0].path && rows[1][6] === 'renamed', `the list: a row a file (${rows.length - 1})`);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
};
