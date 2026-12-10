// The Backup Checker's engine (devcore-backup.wasm, wasm/devcore/src/backup.rs) and its page-side glue (src/lib/backup.ts).
//  - A hand-made original and copy with every kind of difference: each file's place in each list, the summary, the order.
//  - The drive's clock: a copy read as UTC (5 h 30 min off), daylight saving (an hour), one file alone (no clock), off.
//  - Names the other system cannot hold, kind by kind, with the words the report gives them.
//  - Random trees with a known truth: a copy made by deleting, changing, re-dating, renaming the case of, moving and adding
//    files and folders, every file's fate recorded — the engine's lists against it; contents compared and moves found by
//    hashes (content ids through SHA-256), a file whose bytes changed at the same size and date found as changed.
//  - The report (.txt and .csv) read back; the errors in words; 300,000 files a side timed.
import { createHash } from 'node:crypto';

function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const H = 3600000, T0 = Date.UTC(2026, 10, 1, 9, 0, 0);
const sha = (s) => new Uint8Array(createHash('sha256').update(String(s)).digest());

export default async (t, { load, wasm }) => {
  const { bindDevcore } = await load('/src/wasm/devcore.ts');
  const S = await load('/src/lib/spacemap.ts');
  const B = await load('/src/lib/backup.ts');
  const fresh = async () => B.backupEngine(bindDevcore(await wasm('devcore-backup')));
  const eng = await fresh();

  /** A tree from a spec: { 'name/': { … } folder, 'name': [size, mtime, content] file }. */
  const tree = (rootName, spec) => {
    const L = new S.FolderList(), content = [];
    L.folder(-1, rootName);
    const add = (f, o) => {
      const folders = [];
      for (const [k, v] of Object.entries(o)) {
        if (k.endsWith('/')) folders.push([k.slice(0, -1), v]);
        else { const id = L.file(f, k, v[0], v[1]); content[id] = v[2] ?? `${k}:${v[0]}`; }
      }
      for (const [k, v] of folders) add(L.folder(f, k), v);
    };
    add(0, spec);
    return { L, content };
  };
  const fileId = (L, path) => { for (let i = 0; i < L.n; i++) if (B.relFile(L, i) === path) return i; return -1; };
  const folderId = (L, path) => { for (let f = 0; f < L.nf; f++) if (B.relFolder(L, f) === path) return f; return -1; };
  const names = (L, ids) => ids.map((i) => B.relFile(L, i));

  // ---- a hand-made pair
  const nfd = 'Café.txt', nfc = 'Café.txt';
  const orig = tree('Home', {
    'notes.txt': [100, T0], 'nodate.bin': [7, NaN],
    'aux.txt': [10, T0], 'what?.txt': [11, T0], 'trail ': [12, T0], 'dot.': [13, T0],
    'Report.doc': [300, T0], 'report.doc': [301, T0],
    ['x'.repeat(256)]: [14, T0], ['अ'.repeat(90)]: [15, T0], 'movie.mkv': [5e9, T0],
    'Docs/': {
      'a.pdf': [1000, T0], 'b.pdf': [2000, T0], 'c.pdf': [3000, T0], 'd.pdf': [4000, T0], 'e.pdf': [5000, T0],
      'README.TXT': [6000, T0], [nfc]: [7000, T0],
    },
    'Photos/': { 'p1.jpg': [10, T0], 'p2.jpg': [20, T0], 'Sub/': { 'p3.jpg': [30, T0] } },
    'Music/': { 'song.mp3': [800, T0, 'SONG'], 'x.mp3': [900, T0, 'X-MP3'] },
    'Empty/': {},
    'Deep/': {},
  });
  // a file whose path runs past Windows' limit: Deep/ddd…/ddd…/…/long.txt
  {
    const L = orig.L;
    let f = folderId(L, 'Deep');
    for (let k = 0; k < 5; k++) f = L.folder(f, 'd'.repeat(50));
    orig.content[L.file(f, 'long.txt', 16, T0)] = 'long';
  }
  const copy = tree('Backup', {
    'notes.txt': [100, T0], 'nodate.bin': [7, NaN],
    'Report.doc': [300, T0],
    'Docs/': {
      'a.pdf': [1000, T0], 'b.pdf': [2100, T0 + 60000], 'c.pdf': [3000, T0 + 10 * 60000], 'd.pdf': [4000, T0 - H], 'e.pdf': [5000, T0 + 1500],
      'readme.txt': [6000, T0], [nfd]: [7000, T0],
    },
    'Archive/': { 'song.mp3': [800, T0, 'SONG'] },
    'Music/': {},
    'Music2/': { 'y.mp3': [900, T0, 'Y-MP3'] },
    'extra.txt': [50, T0],
    'Old/': { 'o1.txt': [1, T0], 'o2.txt': [2, T0] },
    'Deep/': {},
  });
  const tot = eng.load(orig.L, copy.L);
  t.eq(tot.a.files, orig.L.n, 'the original\'s files counted');
  t.eq(tot.b.files, copy.L.n, 'the copy\'s files counted');
  t.eq(tot.a.folders, orig.L.nf - 1, 'the original\'s folders counted (without itself)');
  t.eq(tot.a.bytes, orig.L.bytes, 'the original\'s bytes');
  let s = eng.compare({});
  const A = orig.L, C = copy.L;
  const ids = (cat, o) => eng.all(cat, o);
  t.eq(s.same, 6 + 2, 'the same: notes, nodate, Report.doc, a, e (2 s apart), README (case), Café (NFD) — and d counted with the clock');
  t.eq(s.clock.n, 1, 'one file an hour off: daylight saving');
  t.eq(s.clock.shift, 0, 'one file an hour off is daylight saving, no clock of the drive\'s own');
  t.eq(s.date.n, 1, 'one file of the same size with another date');
  t.eq(s.date.newerB, 1, '… newer in the copy');
  t.eq(s.changed.n, 1, 'one file of another size');
  t.eq(s.changed.newerB, 1, '… newer in the copy');
  t.eq(s.renamed.files, 2, 'two names written otherwise (case, Unicode form)');
  t.eq(JSON.stringify(names(A, ids('renamed').map((r) => r[1]))), JSON.stringify(['Docs/' + nfc, 'Docs/README.TXT']), 'the names written otherwise, in path order');
  {
    const miss = ids('missing');
    const shown = miss.map((r) => (r[0] ? B.relFolder(A, r[1]) + '/' : B.relFile(A, r[1])));
    t.eq(JSON.stringify(shown), JSON.stringify([
      'aux.txt', 'dot.', 'movie.mkv', 'report.doc', 'trail ', 'what?.txt', 'x'.repeat(256), 'अ'.repeat(90),
      ...['d'.repeat(50)].map((d) => `Deep/${d}/`),
      'Empty/', 'Music/song.mp3', 'Music/x.mp3', 'Photos/',
    ]), 'missing, in path order: files of a folder by name (without regard to case), then its folders, a folder the copy lacks as one');
    const photos = miss.find((r) => r[0] && B.relFolder(A, r[1]) === 'Photos');
    t.eq(JSON.stringify(photos.slice(2, 5)), JSON.stringify([3, 60, 0]), 'a missing folder: its files and bytes at every level');
    const song = miss.find((r) => !r[0] && B.relFile(A, r[1]) === 'Music/song.mp3');
    t.eq(B.relFile(C, song[2]), 'Archive/song.mp3', 'a missing file with the name and size of an extra one: noted (moved?)');
    const aux = miss.find((r) => !r[0] && A.name[r[1]] === 'aux.txt');
    t.eq(aux[3], 1 << 1, 'a missing file\'s name problem goes with it (a reserved name)');
    t.eq(miss.find((r) => !r[0] && A.name[r[1]] === 'notes.txt'), undefined, 'a matched file is not missing');
  }
  t.eq(s.missing.n, 2 + 4 + 1 + 2 + 3 + 1 + 1, 'missing files counted: the songs, four problem names, report.doc, the two long names, the photos, the movie, long.txt');
  t.eq(s.missing.folders, 3, 'three folders the copy lacks: Photos, Empty, Deep/ddd…');
  t.eq(s.missing.badName, 2 + 4 + 1 + 1 + 1, 'missing files whose names may be why: aux, what?, trail, dot., report.doc, the long ones, the movie, long.txt');
  t.eq(s.extra.n, 1 + 2 + 2, 'extra: extra.txt, Old/ (two), Archive/song.mp3, Music2/y.mp3');
  t.eq(s.extra.folders, 3, 'three folders the original lacks: Archive, Music2, Old');
  t.eq(s.maybe, 1, 'one missing file noted as maybe moved');
  {
    const ch = ids('changed');
    t.eq(JSON.stringify(ch.map((r) => [B.relFile(A, r[0]), B.relFile(C, r[1]), r[2], r[3]])), JSON.stringify([['Docs/b.pdf', 'Docs/b.pdf', 1, -1]]), 'changed: another size, newer in the copy');
    t.eq(JSON.stringify(ids('date').map((r) => [B.relFile(A, r[0]), r[2]])), JSON.stringify([['Docs/c.pdf', -1]]), 'another date only: c.pdf, newer in the copy');
    t.eq(JSON.stringify(ids('clock').map((r) => B.relFile(A, r[0]))), JSON.stringify(['Docs/d.pdf']), 'off by the drive\'s clock: d.pdf');
  }
  {
    const pr = ids('problems');
    const got = pr.map(([k, isF, id, d]) => [k, isF ? B.relFolder(A, id) + '/' : B.relFile(A, id), d]);
    const want = [
      [1, 'aux.txt', 'AUX'], [2, 'dot.', 'dot'], [6, 'movie.mkv', 5e9], [3, 'Report.doc', 'report.doc'], [3, 'report.doc', 'Report.doc'],
      [2, 'trail ', 'space'], [0, 'what?.txt', '?'], [4, 'x'.repeat(256), [256, 256]], [4, 'अ'.repeat(90), [90, 270]],
    ];
    for (const w of want) t.ok(got.some((g) => JSON.stringify(g) === JSON.stringify(w)), `a name problem: ${JSON.stringify(w).slice(0, 80)}`);
    const long = got.filter((g) => g[0] === 5);
    t.eq(long.length, 2, 'two paths longer than Windows takes');
    t.eq(JSON.stringify(long[0]), JSON.stringify([5, 'x'.repeat(256), 4 + 1 + 256]), 'the long name\'s path too (Home\\xxx…: 261)');
    t.eq(long[1]?.[1], 'Deep/' + Array(5).fill('d'.repeat(50)).join('/') + '/long.txt', 'and long.txt, five folders down');
    t.eq(long[1]?.[2], 4 + 1 + 4 + 5 * 51 + 1 + 8, 'its length from the folder chosen (Home\\Deep\\…\\long.txt: 273)');
    t.eq(s.problems.case, 2, 'a case clash names both files');
    t.eq(s.problems.items, 9 + 1, 'ten names with a problem');
    t.eq(JSON.stringify(eng.list('problems', 0, 50, { kind: 4 }).items.map((r) => r[0])), '[4,4]', 'one kind of problem alone');
  }
  // words for each kind
  t.eq(B.PROBLEMS.length, 7, 'seven kinds of name problems have words');
  t.eq(B.detail(4, [256, 256]), ' (256 characters, 256 bytes)', 'a long name\'s detail in words');
  t.eq(B.detail(6, 5e9), ' (4.66 GB)', 'a large file\'s detail in words');

  // ---- contents: the pairs of one size and the candidates for moves
  {
    const w = eng.work('date');
    t.eq(w.pairs.length / 2, 1, 'files whose dates differ: one pair to compare (c.pdf)');
    t.eq(B.relFile(A, w.pairs[0]), 'Docs/c.pdf', '… c.pdf');
    t.eq(JSON.stringify([...w.candA].map((i) => B.relFile(A, i))), JSON.stringify(['Music/song.mp3', 'Music/x.mp3']), 'the original\'s unmatched files that share a size with the copy\'s');
    t.eq(JSON.stringify([...w.candB].map((j) => B.relFile(C, j))), JSON.stringify(['Archive/song.mp3', 'Music2/y.mp3']), 'the copy\'s that share one with the original\'s');
    const wa = eng.work('all');
    t.eq(wa.pairs.length / 2, 9, 'every pair of one size: notes, nodate, Report.doc, a, c, d, e, README, Café');
    s = eng.verdict([[w.pairs[0], B.EQUAL]]);
    t.eq(s.date.n, 0, 'c.pdf compared equal: no longer "another date"');
    t.eq(s.dateSame, 1, '… the same contents, another date');
    t.eq(JSON.stringify(ids('datesame').map((r) => B.relFile(A, r[0]))), JSON.stringify(['Docs/c.pdf']), 'listed under the same contents, another date');
    s = eng.verdict([[fileId(A, 'Docs/a.pdf'), B.DIFFER]]);
    t.eq(s.changed.contents, 1, 'a.pdf: the same size and date but other contents');
    t.eq(s.changed.hidden, 1, '… a change the size and date did not show');
    t.eq(JSON.stringify(ids('changed').map((r) => [B.relFile(A, r[0]), r[2]])), JSON.stringify([['Docs/a.pdf', 2], ['Docs/b.pdf', 1]]), 'changed lists it with "other contents"');
    s = eng.verdict([[fileId(A, 'Docs/e.pdf'), B.UNREAD]]);
    t.eq(s.checked.unread, 1, 'a file that could not be read is counted');
    const v = B.verdictText(s, 'date');
    t.ok(!v.ok && /could not be read/.test(v.text), `the verdict names what is missing: ${v.text}`);
    const rows = [...w.candA].map((i) => [0, i, sha(orig.content[i])]).concat([...w.candB].map((j) => [1, j, sha(copy.content[j])]));
    s = eng.moves(rows);
    t.eq(s.moved.n, 1, 'song.mp3 found moved by its contents');
    t.eq(JSON.stringify(ids('moved').map((r) => [B.relFile(A, r[0]), B.relFile(C, r[1])])), JSON.stringify([['Music/song.mp3', 'Archive/song.mp3']]), 'moved: Music/song.mp3 → Archive/song.mp3');
    t.eq(s.missing.n, 13, 'a file found moved is no longer missing');
    t.eq(s.extra.n, 4, '… nor its copy extra');
    t.eq(s.maybe, 0, 'and no longer "maybe moved"');
    t.ok(eng.all('missing').some((r) => !r[0] && A.name[r[1]] === 'x.mp3'), 'x.mp3 (other contents) is still missing');
    t.throws(() => eng.moves([[0, fileId(A, 'notes.txt'), sha('x')]]), 'a matched file is no candidate for a move');
    t.throws(() => eng.verdict([[fileId(A, 'aux.txt'), 1]]), 'a missing file has no copy to compare');
    t.throws(() => eng.verdict([[fileId(A, 'notes.txt'), 7]]), 'no such verdict');
  }

  // ---- the report
  {
    const info = { a: { name: 'Home', list: A, notes: [] }, b: { name: 'Backup', list: C, notes: ['1 file could not be read.'] }, at: new Date(T0), contents: 'date', sep: '\\', options: 'dates within 2 s are the same' };
    const txt = B.reportText(eng, eng.summary(), info);
    t.ok(txt.startsWith('Backup check — SuperUtils\r\n'), 'the report begins with its title, CRLF');
    t.ok(txt.includes('Original: Home (24 files'), 'it names the original and its totals');
    t.ok(txt.includes('Note:     The copy: 1 file could not be read.'), 'it carries the notes of a read');
    t.ok(txt.includes('  Photos\\ — the whole folder: 3 files, 60 B'), 'a missing folder as one line, with the system\'s separator');
    t.ok(txt.includes('  Docs\\b.pdf — another size: original 1.95 KB'), 'a changed file with both sizes');
    t.ok(txt.includes('Moved in the copy (the same contents elsewhere) (1)\r\n  Music\\song.mp3 → Archive\\song.mp3'), 'a move');
    t.ok(txt.includes('Names Windows keeps for devices: aux.txt (AUX)'), 'a name problem in words');
    t.ok(txt.includes('Off by the drive’s clock'), 'the drive\'s clock');
    const csv = B.reportCsv(eng, info);
    t.ok(csv.startsWith('﻿Status,Path in the original,Path in the copy,'), 'the CSV\'s header, with a BOM for Excel');
    const lines = csv.trim().split('\r\n');
    const st = (k) => lines.filter((l) => l.startsWith(k + ',')).length;
    t.eq(st('Missing from the copy'), 13, 'every missing file a row (a folder\'s files too)');
    t.eq(st('Missing from the copy (empty folder)'), 1, 'and the empty folder the copy lacks: Empty');
    t.eq(st('Extra in the copy'), 4, 'every extra file a row');
    t.eq(st('Extra in the copy (empty folder)'), 0, 'the copy\'s empty folders are the original\'s too: none extra');
    t.ok(lines.some((l) => l.startsWith('Moved in the copy,Music\\song.mp3,Archive\\song.mp3,800,800,')), 'a move a row, with both sizes');
    t.ok(lines.some((l) => l.startsWith('"Missing from the copy","x') || l.startsWith('Missing from the copy,' + 'x'.repeat(256))), 'a long name a row');
    t.ok(lines.some((l) => l.includes('"trail "')), 'a name with a space at its end is quoted');
  }

  // ---- the drive's clock
  {
    const n = 20, specA = {}, specB = {}, specC = {};
    for (let k = 0; k < n; k++) { specA[`f${k}.jpg`] = [1000 + k, T0 + k * 86400000]; specB[`f${k}.jpg`] = [1000 + k, T0 + k * 86400000 + 5.5 * H + (k % 3) * 900]; specC[`f${k}.jpg`] = [1000 + k, T0 + k * 86400000 + (k % 2 ? H : 0)]; }
    const a = tree('A', specA), b = tree('B', specB), c = tree('C', specC);
    const e = await fresh();
    e.load(a.L, b.L);
    let r = e.compare({});
    t.eq(r.clock.n, n, 'a drive read as UTC: every file 5 h 30 min off, the drive\'s clock');
    t.eq(r.clock.shift, 330, '… the copy 5 h 30 min ahead');
    t.eq(r.date.n, 0, '… and none "another date"');
    r = e.compare({ clock: false });
    t.eq(r.date.n, n, 'not allowing for the clock: every one another date');
    const nine = {};
    for (let k = 0; k < n; k++) nine[`f${k}.jpg`] = [1000 + k, T0 + k * 86400000 + (k < 9 ? 5.5 * H : 37 * 60000)];
    e.load(a.L, tree('B', nine).L);
    r = e.compare({});
    t.eq(r.clock.n, 0, 'fewer than half of the files that differ share the offset: no clock of the drive');
    t.eq(r.date.n, n, '… every one another date');
    e.load(a.L, c.L);
    r = e.compare({});
    t.eq(r.clock.n, n / 2, 'daylight saving: half the files an hour off');
    t.eq(r.same, n, '… all counted the same');
    const one = tree('B', { ...specA, 'f3.jpg': [1003, T0 + 3 * 86400000 + 5.5 * H] });
    e.load(a.L, one.L);
    r = e.compare({});
    t.eq(r.date.n, 1, 'one file alone 5 h 30 min off is no clock: another date');
    const mixed = {};
    for (let k = 0; k < n; k++) mixed[`f${k}.jpg`] = [1000 + k, T0 + k * 86400000 + (k < 12 ? 5.5 * H : k < 16 ? 6.5 * H : 37 * 60000)];
    e.load(a.L, tree('B', mixed).L);
    r = e.compare({});
    t.eq(r.clock.shift, 330, 'a drive read as UTC across daylight saving: 5 h 30 min');
    t.eq(r.clock.n, 16, '… and the files an hour from it are the clock too');
    t.eq(r.date.n, 4, '… the files 37 minutes off are not');
  }

  // ---- names written otherwise: only where the exact name is not there
  {
    const a = tree('A', { 'Doc.txt': [1, T0], 'DOC.TXT': [2, T0], 'x/': { 'y.txt': [3, T0] } });
    const b = tree('B', { 'doc.txt': [1, T0], 'X/': { 'Y.txt': [3, T0] } });
    const e = await fresh();
    e.load(a.L, b.L);
    const r = e.compare({});
    t.eq(r.renamed.folders, 1, 'a folder written otherwise is matched, and what is inside it');
    t.eq(r.same, 2, 'Doc.txt (as doc.txt) and x/y.txt (as X/Y.txt) the same');
    t.eq(r.missing.n, 1, 'of two names that differ only in case, a copy on Windows keeps one: the other is missing');
    t.eq(JSON.stringify(e.all('missing').map((x) => a.L.name[x[1]])), JSON.stringify(['DOC.TXT']), '… the one whose size is not the copy\'s (doc.txt is Doc.txt\'s copy)');
    t.eq(r.problems.case, 2, '… and both are named as a case clash');
  }

  // ---- random trees with a known truth
  const NAMES = ['report', 'photo', 'IMG_0042', 'notes', 'budget', 'Résumé', 'naïve', 'data', 'archive', 'song', 'video', 'readme', 'Ω-plan', 'テスト', 'हिन्दी'];
  const EXTS = ['.txt', '.jpg', '.pdf', '.mp4', '.zip', '', '.tar.gz'];
  const randomPair = (seed) => {
    const r = rng(seed);
    const pick = (a) => a[(r() * a.length) | 0];
    const A2 = new S.FolderList(), content = [];
    A2.folder(-1, 'Original');
    const used = new Map(); // folder → upper-case names
    const fresh = (f, isDir) => {
      const set = used.get(f) || used.set(f, new Set()).get(f);
      for (;;) {
        const nm = `${pick(NAMES)}${r() < 0.5 ? ' ' + ((r() * 100) | 0) : ''}${isDir ? '' : pick(EXTS)}`;
        if (!set.has(nm.toUpperCase()) && !set.has(nm.normalize('NFD').toUpperCase())) { set.add(nm.toUpperCase()); return nm; }
      }
    };
    const grow = (f, depth) => {
      const nfiles = (r() * 14) | 0, ndirs = depth < 4 ? (r() * 4) | 0 : 0;
      for (let k = 0; k < nfiles; k++) { const id = A2.file(f, fresh(f, false), 1 + ((r() * 1e6) | 0), T0 + ((r() * 1e9) | 0)); content[id] = `c${seed}-${id}`; }
      for (let k = 0; k < ndirs; k++) grow(A2.folder(f, fresh(f, true)), depth + 1);
    };
    grow(0, 0);
    // the copy: folder by folder, each file's fate drawn
    const C2 = new S.FolderList(), ccontent = [], truth = new Map(), extraTruth = new Set();
    C2.folder(-1, 'Copy');
    const fmap = new Map([[0, 0]]), dropped = new Set(), moved = [];
    const cased = (nm) => (r() < 0.5 ? nm.toUpperCase() : nm.normalize('NFD'));
    for (let f = 1; f < A2.nf; f++) {
      const p = A2.fParent[f];
      if (!fmap.has(p)) { dropped.add(f); continue; }
      if (r() < 0.06) { dropped.add(f); continue; }
      const nm = r() < 0.05 ? cased(A2.fName[f]) : A2.fName[f];
      fmap.set(f, C2.folder(fmap.get(p), nm));
    }
    for (let i = 0; i < A2.n; i++) {
      const f = A2.parent[i];
      if (!fmap.has(f)) { truth.set(i, 'missing'); continue; }
      const g = fmap.get(f), x = r();
      const name = A2.name[i], size = A2.size[i], mt = A2.mtime[i];
      let j = -1, fate;
      if (x < 0.08) fate = 'missing';
      else if (x < 0.13) { fate = 'size'; j = C2.file(g, name, size + 1 + ((r() * 100) | 0), mt + 5000 + ((r() * 1e6) | 0)); }
      else if (x < 0.18) { fate = 'date'; j = C2.file(g, name, size, mt - 450000 - 900000 * ((r() * 11) | 0)); }
      else if (x < 0.21) { fate = 'clock'; j = C2.file(g, name, size, mt + H * (r() < 0.5 ? 1 : -1)); }
      else if (x < 0.24) { fate = 'moved'; moved.push(i); }
      else if (x < 0.27) { fate = 'corrupt'; j = C2.file(g, name, size, mt); }
      else if (x < 0.30) { const nm = cased(name); fate = nm === name ? 'same' : 'renamed'; j = C2.file(g, nm, size, mt + ((r() * 1500) | 0)); }
      else { fate = 'same'; j = C2.file(g, name, size, mt + ((r() * 3000) | 0) - 1500); }
      truth.set(i, fate);
      if (j >= 0) ccontent[j] = fate === 'size' || fate === 'corrupt' ? `${content[i]}-changed` : content[i];
    }
    // the moved files: into a folder of their own in the copy, under their own name
    const mf = C2.folder(0, 'Moved here');
    const seen = new Set();
    let plain = 0;
    for (const i of moved) {
      let nm = A2.name[i];
      if (!seen.has(nm.toUpperCase())) plain++;
      while (seen.has(nm.toUpperCase())) nm = 'again ' + nm;
      seen.add(nm.toUpperCase());
      const j = C2.file(mf, nm, A2.size[i], A2.mtime[i]); ccontent[j] = content[i];
    }
    const nExtra = (r() * 10) | 0;
    for (let k = 0; k < nExtra; k++) { const j = C2.file(0, `extra ${k}.bin`, 7, T0); ccontent[j] = `extra-${seed}-${k}`; extraTruth.add(j); }
    return { A: A2, C: C2, content, ccontent, truth, moved, plain, extraTruth };
  };
  let checked = 0, bad = '';
  for (let seed = 1; seed <= 40; seed++) {
    const P = randomPair(seed);
    const e = await fresh();
    e.load(P.A, P.C);
    let r = e.compare({});
    const want = { missing: 0, size: 0, date: 0, clock: 0, moved: 0, corrupt: 0, renamed: 0, same: 0 };
    for (const v of P.truth.values()) want[v]++;
    const count = (cat) => e.all(cat).length;
    const missFiles = e.all('missing', { flat: true }).filter((x) => !x[0]).length;
    const exp = [
      ['missing (with the moved, before contents)', missFiles, want.missing + want.moved],
      ['changed', r.changed.n, want.size],
      ['another date', r.date.n, want.date],
      ['the clock', r.clock.n, want.clock],
      ['the same (the clock counted with them)', r.same, want.same + want.renamed + want.corrupt + want.clock],
      ['written otherwise', r.renamed.files, want.renamed],
      ['missing count', r.missing.n, want.missing + want.moved],
      ['extra (moved and added)', r.extra.n, P.moved.length + P.extraTruth.size],
      ['maybe moved (the same name and size)', r.maybe, P.plain],
    ];
    // each file's list agrees with its fate
    const inList = new Map();
    for (const x of e.all('missing', { flat: true })) if (!x[0]) inList.set(x[1], 'missing');
    for (const x of e.all('changed')) inList.set(x[0], 'size');
    for (const x of e.all('date')) inList.set(x[0], 'date');
    for (const x of e.all('clock')) inList.set(x[0], 'clock');
    for (const [i, fate] of P.truth) {
      const want2 = fate === 'moved' ? 'missing' : fate === 'corrupt' || fate === 'renamed' || fate === 'same' ? undefined : fate;
      if (inList.get(i) !== want2) { bad += ` seed ${seed}: ${B.relFile(P.A, i)} is ${inList.get(i)}, its fate ${fate};`; break; }
    }
    // the contents: every pair of one size, and the moves
    const w = e.work('all');
    const rows = [];
    for (let k = 0; k < w.pairs.length; k += 2) rows.push([w.pairs[k], P.content[w.pairs[k]] === P.ccontent[w.pairs[k + 1]] ? B.EQUAL : B.DIFFER]);
    r = e.verdict(rows);
    r = e.moves([...w.candA].map((i) => [0, i, sha(P.content[i])]).concat([...w.candB].map((j) => [1, j, sha(P.ccontent[j])])));
    exp.push(['changed after the contents (the corrupt ones too)', r.changed.n, want.size + want.corrupt]);
    exp.push(['… of which hidden by an equal size and date', r.changed.hidden, want.corrupt]);
    exp.push(['another date after the contents', r.date.n, 0]);
    exp.push(['the same contents, another date', r.dateSame, want.date]);
    exp.push(['moved, found by the contents', r.moved.n, want.moved]);
    exp.push(['missing after the moves', r.missing.n, want.missing]);
    exp.push(['extra after the moves', r.extra.n, P.extraTruth.size]);
    for (const [what, got, wanted] of exp) if (got !== wanted) { bad += ` seed ${seed}: ${what} ${got}, want ${wanted};`; }
    const movedTruth = new Set(P.moved);
    for (const [i, j] of e.all('moved')) if (!movedTruth.has(i) || P.ccontent[j] !== P.content[i]) { bad += ` seed ${seed}: a wrong move ${B.relFile(P.A, i)};`; break; }
    checked += P.A.n;
  }
  t.ok(!bad, `40 random pairs (${checked.toLocaleString('en-GB')} files): every file in its list, every count as made${bad ? ':' + bad.slice(0, 600) : ''}`);

  // ---- errors in words
  {
    const e = await fresh();
    t.throws(() => e.compare({}), 'comparing before anything is read is refused');
    const L = new S.FolderList(); L.folder(-1, 'x');
    const bytes = B.packTrees(L, L);
    const dc = bindDevcore(await wasm('devcore-backup'));
    const err = (op, b) => { try { dc.raw(op, b); return ''; } catch (x) { return String(x.message || x); } };
    t.ok(/cut short/.test(err('backup:load', bytes.subarray(0, 10))), 'in words: the folder lists are cut short');
    const bad2 = bytes.slice(); new DataView(bad2.buffer).setInt32(8, 0, true);
    t.ok(/has a parent/.test(err('backup:load', bad2)), 'in words: the first folder has a parent');
    t.ok(/there is no list/.test(err('backup:list', new TextEncoder().encode('{"cat":"nope"}'))), 'in words: no such list');
    t.ok(/not been compared|no folders/.test(err('backup:summary', new TextEncoder().encode('{}'))), 'in words: nothing compared yet');
  }

  // ---- packing keeps every name (any script, emoji, lone surrogates made U+FFFD)
  {
    const a = tree('Ä', { '😀 smile.txt': [1, T0], 'x\ud800y.txt': [2, T0], ['ß'.repeat(300)]: [3, T0] });
    const e = await fresh();
    e.load(a.L, a.L);
    const r = e.compare({});
    t.eq(r.same, 3, 'a folder against itself: every file the same, whatever its name');
    t.eq(e.all('problems', { kind: 4 }).length, 1, 'ß × 300: 300 characters, 600 bytes — a long name');
  }

  // ---- 300,000 files a side
  {
    const mk = (seed, change) => {
      const r = rng(seed), L = new S.FolderList();
      L.folder(-1, 'Big');
      for (let f = 1; f < 3000; f++) L.folder((r() * f) | 0, `folder ${f}`);
      for (let i = 0; i < 300000; i++) L.file(i % 3000, `file ${i}.dat`, 1000 + (i % 977), T0 + i * 1000 + (change && i % 97 === 0 ? 7 * H + 450000 : 0));
      return L;
    };
    const a = mk(5, false), b = mk(5, true);
    const e = await fresh();
    const t0 = performance.now();
    e.load(a, b);
    const t1 = performance.now();
    const r = e.compare({});
    const t2 = performance.now();
    const all = e.all('date');
    const t3 = performance.now();
    t.eq(r.date.n, Math.ceil(300000 / 97), 'every 97th file another date (7 h 7.5 min: no time zone)');
    t.eq(all.length, r.date.n, '… all listed');
    t.ok(t2 - t0 < 15000, `300,000 files a side loaded in ${(t1 - t0).toFixed(0)} ms and compared in ${(t2 - t1).toFixed(0)} ms, listed in ${(t3 - t2).toFixed(0)} ms`);
  }
};
