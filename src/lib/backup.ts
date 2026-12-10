// The Backup Checker's glue (no DOM): the two folder lists packed for devcore-backup.wasm (wasm/devcore/src/backup.rs), its
// answers typed, the words for each kind of difference and each name the other system cannot hold, and the report (.txt
// and .csv). The folders are read by src/lib/folderscan.ts; the contents are hashed (BLAKE3) by the hash worker.
import type { Devcore } from '../wasm/devcore';
import { FolderList, plural, csvOf } from './spacemap';

const enc = new TextEncoder();

/** The bytes backup:load takes: each side's u32 folders, u32 files, i32 folder parents, i32 the files' folders, f64 sizes,
 *  f64 dates, u32 the names' ends (folders, then files), u32 the names' bytes, the names (UTF-8). */
export function packTrees(a: FolderList, b: FolderList): Uint8Array {
  const parts = [packSide(a), packSide(b)];
  const out = new Uint8Array(parts[0].length + parts[1].length);
  out.set(parts[0]); out.set(parts[1], parts[0].length);
  return out;
}
function packSide(L: FolderList): Uint8Array {
  const { nf, n } = L;
  let units = 0;
  for (const s of L.fName) units += s.length;
  for (const s of L.name) units += s.length;
  let names = new Uint8Array(Math.max(64, Math.ceil(units * 1.25)));
  const ends = new Uint32Array(nf + n);
  let at = 0, k = 0;
  const put = (s: string) => {
    for (;;) {
      const r = enc.encodeInto(s, names.subarray(at));
      if (r.read === s.length) { at += r.written; break; }
      const bigger = new Uint8Array(names.length * 2 + s.length * 3);
      bigger.set(names.subarray(0, at)); names = bigger;
    }
    ends[k++] = at;
  };
  for (let f = 0; f < nf; f++) put(L.fName[f]);
  for (let i = 0; i < n; i++) put(L.name[i]);
  const b = new Uint8Array(12 + nf * 4 + n * (4 + 8 + 8) + (nf + n) * 4 + at);
  const v = new DataView(b.buffer);
  v.setUint32(0, nf, true); v.setUint32(4, n, true);
  let p = 8;
  const copy = (x: ArrayBufferView, len: number) => { b.set(new Uint8Array(x.buffer, x.byteOffset, len), p); p += len; };
  copy(L.fParent, nf * 4);
  copy(L.parent, n * 4);
  copy(L.size, n * 8);
  copy(L.mtime, n * 8);
  copy(ends, (nf + n) * 4);
  v.setUint32(p, at, true); p += 4;
  b.set(names.subarray(0, at), p);
  return b;
}

export interface Totals { folders: number; files: number; bytes: number }
export interface Summary {
  a: Totals; b: Totals;
  same: number; sameBytes: number; dateSame: number;
  clock: { n: number; shift: number };
  date: { n: number; bytes: number; newerA: number; newerB: number };
  changed: { n: number; bytes: number; size: number; contents: number; hidden: number; newerA: number; newerB: number };
  missing: { n: number; bytes: number; folders: number; badName: number };
  extra: { n: number; bytes: number; folders: number };
  moved: { n: number; bytes: number }; maybe: number;
  renamed: { folders: number; files: number };
  checked: { equal: number; differ: number; unread: number };
  problems: { chars: number; reserved: number; end: number; case: number; longName: number; longPath: number; fat32: number; items: number };
}
export type Cat = 'missing' | 'extra' | 'changed' | 'date' | 'datesame' | 'clock' | 'unread' | 'moved' | 'maybe' | 'renamed' | 'problems';
export interface Page { total: number; items: any[] }
export interface Work { pairs: Int32Array; candA: Int32Array; candB: Int32Array; bytes: number }
export interface Options { tol?: number; clock?: boolean; maxPath?: number }
export const EQUAL = 1, DIFFER = 2, UNREAD = 3;

export function backupEngine(dc: Devcore) {
  return {
    load: (a: FolderList, b: FolderList) => dc.bytesJson<{ a: Totals; b: Totals }>('backup:load', packTrees(a, b)),
    compare: (o: Options = {}) => dc.json<Summary>('backup:compare', o),
    summary: () => dc.json<Summary>('backup:summary', {}),
    list: (cat: Cat, from = 0, n = 200, o: { kind?: number; flat?: boolean } = {}) => dc.json<Page>('backup:list', { cat, from, n, ...o }),
    /** every item of a list, a page at a time */
    all(cat: Cat, o: { kind?: number; flat?: boolean } = {}): any[] {
      const out: any[] = [];
      for (let from = 0; ; from += 20000) {
        const p = dc.json<Page>('backup:list', { cat, from, n: 20000, ...o });
        out.push(...p.items);
        if (out.length >= p.total || !p.items.length) return out;
      }
    },
    work(mode: 'date' | 'all'): Work {
      const r = dc.raw('backup:work', enc.encode(JSON.stringify({ mode })));
      const v = new DataView(r.buffer, r.byteOffset, r.byteLength);
      let p = 0;
      const ints = (k: number) => { const a = new Int32Array(k); for (let i = 0; i < k; i++) a[i] = v.getInt32(p + i * 4, true); p += k * 4; return a; };
      const np = v.getUint32(p, true); p += 4;
      const pairs = ints(np * 2);
      const na = v.getUint32(p, true); p += 4;
      const candA = ints(na);
      const nb = v.getUint32(p, true); p += 4;
      const candB = ints(nb);
      return { pairs, candA, candB, bytes: v.getFloat64(p, true) };
    },
    /** the contents compared: [file of the original, EQUAL | DIFFER | UNREAD] */
    verdict(rows: Array<[number, number]>): Summary {
      const b = new Uint8Array(4 + rows.length * 5), v = new DataView(b.buffer);
      v.setUint32(0, rows.length, true);
      rows.forEach(([i, r], k) => { v.setInt32(4 + k * 5, i, true); v.setUint8(8 + k * 5, r); });
      return dc.bytesJson<Summary>('backup:verdict', b);
    },
    /** unmatched files' hashes: [0 the original | 1 the copy, file, 32 bytes] */
    moves(rows: Array<[number, number, Uint8Array]>): Summary {
      const b = new Uint8Array(4 + rows.length * 37), v = new DataView(b.buffer);
      v.setUint32(0, rows.length, true);
      rows.forEach(([side, id, h], k) => { v.setUint8(4 + k * 37, side); v.setInt32(5 + k * 37, id, true); b.set(h.subarray(0, 32), 9 + k * 37); });
      return dc.bytesJson<Summary>('backup:moves', b);
    },
  };
}
export type BackupEngine = ReturnType<typeof backupEngine>;

/** The names the other system cannot hold, by kind (the engine's numbers). */
export const PROBLEMS = [
  { key: 'chars', title: 'Characters Windows does not allow', why: 'A name on Windows — and on a FAT or exFAT pen drive anywhere — cannot hold < > : " \\ | ? * or a control character.' },
  { key: 'reserved', title: 'Names Windows keeps for devices', why: 'CON, PRN, AUX, NUL, COM0 – COM9 and LPT0 – LPT9 are devices on Windows, with any extension (aux.txt too).' },
  { key: 'end', title: 'Names that end with a space or a dot', why: 'Windows drops a space or a dot at the end of a name: the file cannot be made, or comes out under another name.' },
  { key: 'case', title: 'Names that differ only in case', why: 'Fine on Linux; Windows and a Mac keep one file for both names — one of them is lost or overwritten when copied there.' },
  { key: 'longName', title: 'Names longer than 255', why: 'Windows takes 255 characters (UTF-16) in a name, Linux 255 bytes — a letter of Hindi takes three.' },
  { key: 'longPath', title: 'Paths longer than 260 characters', why: 'Windows’ Explorer and many programs cannot reach a path beyond 260 characters (counted here from a drive’s top, as E:\\Folder\\…; deeper on the drive, more paths are too long).' },
  { key: 'fat32', title: 'Files of 4 GB and more', why: 'A FAT32 pen drive cannot hold a file of 4 GB or more; exFAT and NTFS can.' },
] as const;

/** A folder's path inside the folder chosen ("" for that folder), with the system's separator. */
export function relFolder(L: FolderList, f: number, sep = '/'): string {
  const parts: string[] = [];
  for (let g = f; g > 0; g = L.fParent[g]) parts.push(L.fName[g]);
  return parts.reverse().join(sep);
}
export const relFile = (L: FolderList, i: number, sep = '/') => { const d = relFolder(L, L.parent[i], sep); return d ? d + sep + L.name[i] : L.name[i]; };

const two = (n: number) => String(n).padStart(2, '0');
/** A date and time as a spreadsheet reads it, in local time: 2026-12-10 11:42:05. */
export const stamp = (ms: number) => {
  if (!Number.isFinite(ms)) return '';
  const d = new Date(ms);
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}`;
};
/** A date and time in words: 10 Dec 2026, 11:42. */
export const when = (ms: number) => (Number.isFinite(ms)
  ? new Date(ms).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
  : 'no date');
/** A time difference in words: 5 h 30 min. */
export function spanText(min: number): string {
  const m = Math.abs(Math.round(min)), h = Math.floor(m / 60), r = m % 60;
  return h && r ? `${h} h ${r} min` : h ? `${h} h` : `${r} min`;
}
/** Bytes in words, as the site writes them. */
export function bytesText(n: number): string {
  if (!Number.isFinite(n)) return '—';
  const u = ['B', 'KB', 'MB', 'GB', 'TB'];
  let i = 0;
  while (n >= 1024 && i < u.length - 1) { n /= 1024; i++; }
  return `${i ? n.toFixed(n < 10 ? 2 : n < 100 ? 1 : 0) : n} ${u[i]}`;
}

/** The answer in one sentence, and whether the copy holds the original. `contents`: what was compared beyond names, sizes
 *  and dates. */
export function verdictText(s: Summary, contents: 'none' | 'date' | 'all'): { ok: boolean; text: string } {
  const lacks: string[] = [];
  if (s.missing.n) lacks.push(`${plural(s.missing.n, 'file')} (${bytesText(s.missing.bytes)}) missing`);
  else if (s.missing.folders) lacks.push(`${plural(s.missing.folders, 'empty folder')} missing`);
  if (s.changed.n) lacks.push(`${plural(s.changed.n, 'file')} changed`);
  if (s.date.n) lacks.push(`${plural(s.date.n, 'file')} with another date`);
  if (s.checked.unread) lacks.push(`${plural(s.checked.unread, 'file')} that could not be read`);
  if (lacks.length) {
    const last = lacks.pop()!;
    return { ok: false, text: `The copy does not hold all of the original: ${lacks.length ? lacks.join(', ') + ' and ' : ''}${last}.` };
  }
  const how = contents === 'all' ? 'every file the same to the byte' : contents === 'date' ? 'names, sizes and dates, and the contents of the files whose dates differ' : 'by names, sizes and dates — compare the contents to be sure to the byte';
  let text = `The copy holds every file of the original (${plural(s.a.files, 'file')}, ${bytesText(s.a.bytes)}) — ${how}.`;
  if (s.extra.n) text += ` It also has ${plural(s.extra.n, 'file')} the original does not.`;
  return { ok: true, text };
}

export interface ReportSide { name: string; list: FolderList; notes: string[] }
export interface ReportInfo { a: ReportSide; b: ReportSide; at: Date; contents: 'none' | 'date' | 'all'; sep: string; options: string }

const CRLF = '\r\n';
const pad = (s: string, n: number) => (s + ' '.repeat(Math.max(0, n - s.length)));

/** The report as text: the two folders, the answer, the counts, then each list — a folder the other lacks as one line. */
export function reportText(eng: BackupEngine, s: Summary, info: ReportInfo): string {
  const { a: A, b: B, sep } = info, LA = A.list, LB = B.list;
  const out: string[] = [];
  const line = (t = '') => out.push(t);
  const side = (t: Totals) => `${plural(t.files, 'file')}, ${bytesText(t.bytes)} in ${plural(t.folders, 'folder')}`;
  line('Backup check — SuperUtils');
  line(`Original: ${A.name} (${side(s.a)})`);
  line(`Copy:     ${B.name} (${side(s.b)})`);
  line(`Checked:  ${info.at.toLocaleString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })}`);
  line(`Compared: ${info.contents === 'none' ? 'names, sizes and dates' : `names, sizes and dates; the contents (BLAKE3) of ${plural(s.checked.equal + s.checked.differ + s.checked.unread, 'file')}`}`);
  line(`Options:  ${info.options}`);
  for (const n of [...A.notes.map((t) => `The original: ${t}`), ...B.notes.map((t) => `The copy: ${t}`)]) line(`Note:     ${n}`);
  line();
  line(verdictText(s, info.contents).text);
  line();
  const rows: Array<[string, string]> = [
    ['The same', `${plural(s.same, 'file')} (${bytesText(s.sameBytes)})`],
    ['Missing from the copy', `${plural(s.missing.n, 'file')} (${bytesText(s.missing.bytes)})${s.missing.folders ? `, ${plural(s.missing.folders, 'whole folder')}` : ''}`],
    ['Changed', `${plural(s.changed.n, 'file')}${s.changed.n ? ` (another size: ${s.changed.size}, other contents: ${s.changed.contents})` : ''}`],
    ['Another date only', plural(s.date.n, 'file')],
    ['Extra in the copy', `${plural(s.extra.n, 'file')} (${bytesText(s.extra.bytes)})${s.extra.folders ? `, ${plural(s.extra.folders, 'whole folder')}` : ''}`],
    ['Moved in the copy', plural(s.moved.n, 'file')],
    ['Names written otherwise', plural(s.renamed.files + s.renamed.folders, 'name')],
    ['Names the other system cannot hold', plural(s.problems.items, 'name')],
  ];
  if (s.clock.n) rows.push(['Off by the drive’s clock', `${plural(s.clock.n, 'file')}${s.clock.shift ? ` (the copy ${s.clock.shift > 0 ? 'ahead' : 'behind'} by ${spanText(s.clock.shift)})` : ' (an hour: daylight saving)'}`]);
  if (s.checked.unread) rows.push(['Not read', plural(s.checked.unread, 'file')]);
  for (const [k, v] of rows) line(`  ${pad(k + ':', 38)}${v}`);
  const fa = (i: number) => relFile(LA, i, sep), fb = (j: number) => relFile(LB, j, sep);
  const fda = (f: number) => relFolder(LA, f, sep) + sep, fdb = (g: number) => relFolder(LB, g, sep) + sep;
  const meta = (L: FolderList, i: number) => `${bytesText(L.size[i])}, ${when(L.mtime[i])}`;
  const section = (title: string, items: any[], each: (x: any) => string) => {
    if (!items.length) return;
    line(); line(`${title} (${items.length.toLocaleString('en-GB')})`);
    for (const x of items) line(`  ${each(x)}`);
  };
  const probs = (m: number) => PROBLEMS.filter((_, k) => m & (1 << k)).map((p) => p.title.toLowerCase());
  section('Missing from the copy', eng.all('missing'), ([isF, id, x, y, z, m]) => isF
    ? `${fda(id)} — the whole folder: ${plural(x, 'file')}, ${bytesText(y)}${z ? ` (${z} of them found elsewhere in the copy)` : ''}${m ? ` — ${probs(m).join('; ')}` : ''}`
    : `${fa(id)} — ${meta(LA, id)}${x >= 0 ? ` (a file of this name and size is in the copy at ${fb(x)})` : ''}${y ? ` — ${probs(y).join('; ')}` : ''}`);
  section('Changed', eng.all('changed'), ([i, j, how, newer]) => `${fa(i)} — ${how === 1 ? 'another size' : 'other contents'}: original ${meta(LA, i)}; copy ${meta(LB, j)}${newer > 0 ? ' (newer in the original)' : newer < 0 ? ' (newer in the copy)' : ''}`);
  section('Another date only (the same size)', eng.all('date'), ([i, j, newer]) => `${fa(i)} — original ${when(LA.mtime[i])}; copy ${when(LB.mtime[j])}${newer > 0 ? ' (newer in the original)' : ' (newer in the copy)'}`);
  section('The same contents, another date', eng.all('datesame'), ([i, j]) => `${fa(i)} — original ${when(LA.mtime[i])}; copy ${when(LB.mtime[j])}`);
  section('Extra in the copy', eng.all('extra'), ([isF, id, x, y, z]) => isF
    ? `${fdb(id)} — the whole folder: ${plural(x, 'file')}, ${bytesText(y)}${z ? ` (${z} of them found in the original elsewhere)` : ''}`
    : `${fb(id)} — ${meta(LB, id)}${x >= 0 ? ` (a file of this name and size is in the original at ${fa(x)})` : ''}`);
  section('Moved in the copy (the same contents elsewhere)', eng.all('moved'), ([i, j]) => `${fa(i)} → ${fb(j)}`);
  section('Names written otherwise in the copy', eng.all('renamed'), ([isF, i, j]) => (isF ? `${fda(i)} → ${fdb(j)}` : `${fa(i)} → ${fb(j)}`));
  section('Names the other system cannot hold', eng.all('problems'), ([k, isF, id, d]) => `${PROBLEMS[k].title}: ${isF ? fda(id) : fa(id)}${detail(k, d)}`);
  section('Not read (the contents could not be compared)', eng.all('unread'), ([i]) => fa(i));
  if (s.clock.n) section('Off by the drive’s clock (the same size; counted as the same)', eng.all('clock'), ([i, j]) => `${fa(i)} — original ${when(LA.mtime[i])}; copy ${when(LB.mtime[j])}`);
  return out.join(CRLF) + CRLF;
}

/** A name problem's detail in words. */
export function detail(k: number, d: any): string {
  switch (k) {
    case 0: return ` (${d})`;
    case 1: return ` (${d})`;
    case 2: return d === 'space' ? ' (ends with a space)' : ' (ends with a dot)';
    case 3: return ` (and “${d}”)`;
    case 4: return ` (${d[0]} characters, ${d[1]} bytes)`;
    case 5: return ` (${d} characters)`;
    case 6: return ` (${bytesText(d)})`;
    default: return '';
  }
}

/** The report as CSV for a spreadsheet: one difference a row — every missing and extra file (not folded into its folder). */
export function reportCsv(eng: BackupEngine, info: ReportInfo): string {
  const { a: A, b: B, sep } = info, LA = A.list, LB = B.list;
  const rows: Array<Array<string | number>> = [['Status', 'Path in the original', 'Path in the copy', 'Size in the original', 'Size in the copy', 'Date in the original', 'Date in the copy', 'Note']];
  const fa = (i: number) => relFile(LA, i, sep), fb = (j: number) => relFile(LB, j, sep);
  const probs = (m: number) => PROBLEMS.filter((_, k) => m & (1 << k)).map((p) => p.title).join('; ');
  for (const r of eng.all('missing', { flat: true })) {
    if (r[0]) { rows.push(['Missing from the copy (empty folder)', relFolder(LA, r[1], sep) + sep, '', '', '', '', '', probs(r[5])]); continue; }
    const [, id, x, m] = r;
    rows.push(['Missing from the copy', fa(id), x >= 0 ? fb(x) : '', LA.size[id], x >= 0 ? LB.size[x] : '', stamp(LA.mtime[id]), x >= 0 ? stamp(LB.mtime[x]) : '',
      [x >= 0 ? 'A file of this name and size is in the copy elsewhere' : '', probs(m)].filter(Boolean).join('; ')]);
  }
  for (const [i, j, how, newer] of eng.all('changed')) rows.push([how === 1 ? 'Changed: another size' : 'Changed: other contents', fa(i), fb(j), LA.size[i], LB.size[j], stamp(LA.mtime[i]), stamp(LB.mtime[j]), newer > 0 ? 'Newer in the original' : newer < 0 ? 'Newer in the copy' : '']);
  for (const [i, j, newer] of eng.all('date')) rows.push(['Another date only', fa(i), fb(j), LA.size[i], LB.size[j], stamp(LA.mtime[i]), stamp(LB.mtime[j]), newer > 0 ? 'Newer in the original' : 'Newer in the copy']);
  for (const [i, j] of eng.all('datesame')) rows.push(['The same contents, another date', fa(i), fb(j), LA.size[i], LB.size[j], stamp(LA.mtime[i]), stamp(LB.mtime[j]), '']);
  for (const r of eng.all('extra', { flat: true })) {
    if (r[0]) rows.push(['Extra in the copy (empty folder)', '', relFolder(LB, r[1], sep) + sep, '', '', '', '', '']);
    else rows.push(['Extra in the copy', r[2] >= 0 ? fa(r[2]) : '', fb(r[1]), r[2] >= 0 ? LA.size[r[2]] : '', LB.size[r[1]], r[2] >= 0 ? stamp(LA.mtime[r[2]]) : '', stamp(LB.mtime[r[1]]), r[2] >= 0 ? 'A file of this name and size is in the original elsewhere' : '']);
  }
  for (const [i, j] of eng.all('moved')) rows.push(['Moved in the copy', fa(i), fb(j), LA.size[i], LB.size[j], stamp(LA.mtime[i]), stamp(LB.mtime[j]), 'The same contents (BLAKE3)']);
  for (const [isF, i, j] of eng.all('renamed')) rows.push(['Name written otherwise', isF ? relFolder(LA, i, sep) + sep : fa(i), isF ? relFolder(LB, j, sep) + sep : fb(j), '', '', '', '', '']);
  for (const [k, isF, id, d] of eng.all('problems')) rows.push([`Name: ${PROBLEMS[k].title}`, isF ? relFolder(LA, id, sep) + sep : fa(id), '', isF ? '' : LA.size[id], '', '', '', detail(k, d).trim().replace(/^\(|\)$/g, '')]);
  for (const [i, j] of eng.all('unread')) rows.push(['Not read', fa(i), fb(j), LA.size[i], LB.size[j], stamp(LA.mtime[i]), stamp(LB.mtime[j]), 'The contents could not be compared']);
  for (const [i, j] of eng.all('clock')) rows.push(['Off by the drive’s clock', fa(i), fb(j), LA.size[i], LB.size[j], stamp(LA.mtime[i]), stamp(LB.mtime[j]), 'Counted as the same']);
  return csvOf(rows);
}
