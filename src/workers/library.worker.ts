// PDF Library Search's worker (potentials #91): MuPDF reads the files one after another, page by page, and SQLite's FTS5
// index (src/lib/libindex.ts) keeps their text; searches, snippets and pages drawn with the words marked are answered
// between two steps of the reading (a step is about 40 ms of it). Everything lives in this worker's memory: the tab ends
// the worker when it is left, and the index with it (nothing is stored).
import sqlite3InitModule from '@sqlite.org/sqlite-wasm';
import wasmUrl from '@sqlite.org/sqlite-wasm/sqlite3.wasm?url';
import { makeIndex, openLib, NeedsPassword, Refused, type LibDoc, type LibIndex } from '../lib/libindex';
import { parseQuery, vocabulary, pageIndexText, groupHits, markedRuns, pageWords, marksOn, rowOf, type Vocabulary } from '../lib/library';
import type { Entry } from '../lib/ebook';

(globalThis as any).sqlite3ApiConfig = { warn: () => {}, error: () => {}, log: () => {}, debug: () => {} };
const post = (m: unknown, transfer: Transferable[] = []) => (self as any).postMessage(m, transfer);
// MuPDF is imported here, not at the top: its module waits for its WebAssembly (a top-level await), and a message that
// reaches a module worker while it waits finds no handler and is lost
let mupdf: typeof import('mupdf');
const ready = import('mupdf').then((m) => { mupdf = m; m.setLog({ warning: () => {}, error: () => {} }); });
let index: LibIndex | null = null;
let indexing: Promise<LibIndex> | null = null;
const getIndex = () => (indexing ||= (sqlite3InitModule as any)({ locateFile: () => wasmUrl, print: () => {}, printErr: () => {} }).then((S: any) => (index = makeIndex(S))));

export type State = 'queued' | 'reading' | 'done' | 'password' | 'wrong' | 'refused' | 'full';
interface F {
  id: number; file: File; name: string; path: string; password?: string; state: State; removed?: boolean;
  doc?: LibDoc; voc?: Vocabulary; pages: number; read: number; empty: number; chars: number; labels: Record<number, string>;
}
const files = new Map<number, F>();
const queue: F[] = [];
let paused = false, pumping = false, limit = 600e6, total = 0;

/** a turn of the event loop (searches and draws are answered in it) — a MessageChannel's message, not a timer: timers of a
 *  hidden tab's worker may be slowed down */
const chan = new MessageChannel();
let wake: (() => void) | null = null;
chan.port1.onmessage = () => { const w = wake; wake = null; w?.(); };
const tick = () => new Promise<void>((r) => { wake = r; chan.port2.postMessage(0); });

const say = (f: F, extra: Record<string, unknown> = {}) => post({ ev: 'state', id: f.id, state: f.state, pages: f.pages, read: f.read, empty: f.empty, chars: f.chars, ...extra });

async function pump() {
  if (pumping) return;
  pumping = true;
  try {
    while (!paused) {
      const f = queue[0];
      if (!f) break;
      if (f.removed || f.state !== 'queued' && f.state !== 'reading') { queue.shift(); continue; }
      if (await step(f)) queue.shift();
      await tick();
    }
  } finally {
    pumping = false;
    post({ ev: 'idle', paused, left: queue.filter((f) => !f.removed && (f.state === 'queued' || f.state === 'reading')).length, total });
  }
}

/** about 40 ms of reading one file: true when the file is done with (read, refused, waiting for a password) */
async function step(f: F): Promise<boolean> {
  const idx = await getIndex();
  await ready;
  if (!f.doc) {
    f.state = 'reading';
    say(f);
    let bytes: Uint8Array;
    try {
      if (f.file.size > 1.5e9) throw new Refused(`${f.name} is larger than a browser can read at once (${(f.file.size / 1e9).toFixed(1)} GB).`);
      bytes = new Uint8Array(await f.file.arrayBuffer());
    } catch (e: any) { f.state = 'refused'; say(f, { message: e instanceof Refused ? e.message : `${f.name} could not be read (${String(e?.message || e)}) — it may have been moved or deleted.` }); return true; }
    if (f.removed) return true;
    try { f.doc = openLib(mupdf, bytes, f.name, f.password); }
    catch (e: any) {
      if (e instanceof NeedsPassword) { f.state = e.wrong ? 'wrong' : 'password'; say(f); return true; }
      f.state = 'refused';
      say(f, { message: e instanceof Refused ? e.message : `${f.name} could not be opened (${String(e?.message || e)}).` });
      return true;
    }
    const d = f.doc;
    f.pages = d.pages; f.read = 0; f.empty = 0; f.chars = 0; f.voc = { compounds: new Set(), words: new Set() };
    idx.addName(f.id, f.path, d.title, d.author);
    say(f, { format: d.format, flow: d.flow, title: d.title, author: d.author, contents: d.contents.slice(0, 3000) as Entry[] });
  }
  const d = f.doc!, t0 = performance.now(), batch: Array<{ page: number; text: string }> = [];
  while (f.read < d.pages && performance.now() - t0 < 40) {
    const i = f.read++;
    let text = '';
    try { text = d.text(i); } catch { text = ''; }
    if (text.replace(/\s+/g, '').length < 20) f.empty++;
    if (!d.flow) { const l = d.label(i); if (l !== String(i + 1)) f.labels[i] = l; }
    batch.push({ page: i, text });
  }
  // the words broken at a line's end are decided by what the document has written so far
  const v = vocabulary(batch.map((b) => b.text));
  for (const c of v.compounds) f.voc!.compounds.add(c);
  for (const w of v.words) f.voc!.words.add(w);
  const rows = batch.map((b) => ({ page: b.page, ...pageIndexText(b.text, f.voc!) }));
  const chars = rows.reduce((s, r) => s + r.body.length, 0);
  if (f.removed) { d.destroy(); f.doc = undefined; return true; }
  try { idx.addPages(f.id, rows); }
  catch (e: any) {
    // the index is as large as this device's memory lets it be
    f.state = 'full'; paused = true;
    say(f, { message: String(e?.message || e) });
    return true;
  }
  f.chars += chars; total += chars;
  post({ ev: 'progress', id: f.id, read: f.read, pages: f.pages, total });
  if (f.read < d.pages) {
    if (total > limit) { f.state = 'full'; paused = true; say(f); return true; }
    return false;
  }
  f.state = 'done';
  say(f, { labels: f.labels });
  d.destroy(); f.doc = undefined; f.voc = undefined;
  return true;
}

// ---------------------------------------------------------------- the files' pages drawn (a few kept open)
const open = new Map<number, LibDoc>();
async function docFor(f: F): Promise<LibDoc> {
  await ready;
  if (f.doc) return f.doc;
  let d = open.get(f.id);
  if (d) { open.delete(f.id); open.set(f.id, d); return d; }
  d = openLib(mupdf, new Uint8Array(await f.file.arrayBuffer()), f.name, f.password);
  open.set(f.id, d);
  while (open.size > 3) { const [k, old] = open.entries().next().value as [number, LibDoc]; open.delete(k); old.destroy(); }
  return d;
}

const ops: Record<string, (...a: any[]) => any> = {
  limit(chars: number) { limit = chars; },
  add(list: Array<{ id: number; file: File; path: string }>) {
    for (const x of list) {
      const f: F = { id: x.id, file: x.file, name: x.file.name, path: x.path, state: 'queued', pages: 0, read: 0, empty: 0, chars: 0, labels: {} };
      files.set(f.id, f); queue.push(f);
    }
    void pump();
  },
  pause() { paused = true; },
  go() { paused = false; for (const f of files.values()) if (f.state === 'full' && !queue.includes(f)) { f.state = 'reading'; queue.unshift(f); } void pump(); },
  password(id: number, pw: string) {
    const f = files.get(id);
    if (!f) return;
    f.password = pw; f.state = 'queued';
    queue.unshift(f);
    void pump();
  },
  remove(id: number) {
    const f = files.get(id);
    if (!f) return;
    f.removed = true; files.delete(id);
    total -= f.chars;
    f.doc?.destroy(); f.doc = undefined;
    const o = open.get(id); if (o) { open.delete(id); o.destroy(); }
    index?.remove(id);
  },
  async search(q: string, o: { any?: boolean; typing?: boolean; first?: number }) {
    const pq = parseQuery(q, o);
    if (!pq) return { empty: true };
    const idx = await getIndex();
    let rows: Array<[number, number]>;
    try { rows = idx.search(pq.match, 20000); }
    catch (e: any) { return { error: String(e?.message || e), match: pq.match }; }
    const count = rows.length < 20000 ? rows.length : idx.count(pq.match);
    const groups = groupHits(rows);
    const names = idx.names(pq.match).filter((n) => files.has(n.file));
    // the snippets of the first files' best pages come with the answer (the first screen at once)
    const want: number[] = [];
    for (const g of groups.slice(0, o.first ?? 12)) for (const p of g.best) want.push(rowOf(g.file, p));
    const snips = Object.fromEntries(idx.snippets(pq.match, want, 24));
    return { match: pq.match, terms: pq.terms, count, files: groups, names, snips, total: idx.stats().pages };
  },
  async snippets(match: string, rows: number[], words = 24) {
    return Object.fromEntries((await getIndex()).snippets(match, rows, words));
  },
  /** a page drawn `width` pixels wide, with the boxes of the search's words (in the picture's pixels) */
  async draw(id: number, page: number, width: number, match?: string) {
    const f = files.get(id);
    if (!f) throw new Error('That file was removed.');
    const d = await docFor(f);
    const [pw, ph] = d.size(page);
    // as wide as asked, within 16 million pixels (an iPhone's canvas holds 16.7 million)
    const s = Math.max(0.02, Math.min(Math.min(width, 6000) / Math.max(1, pw), Math.sqrt(16e6 / Math.max(1, pw * ph))));
    const pic = d.draw(page, s);
    let marks: number[][] = [];
    if (match && index) {
      const row = rowOf(id, page);
      // the words FTS5 marked in the page's text; on a page found only through the parts of a word made whole at a line's end
      // ("self-evident" for "self-" / "evident"), those parts
      let runs = markedRuns(index.highlight(match, row, 0));
      if (!runs.length) runs = markedRuns(index.highlight(match, row, 1));
      if (runs.length) marks = marksOn(pageWords(d.chars(page)), runs).map((b) => b.map((v) => v * s));
    }
    return { w: pic.w, h: pic.h, rgba: pic.rgba, marks, scale: s };
  },
  /** a book's place, for the EPUB Reader: the first words of the page and its share of the book */
  async place(id: number, page: number) {
    const f = files.get(id);
    if (!f) throw new Error('That file was removed.');
    const d = await docFor(f);
    return { anchor: d.anchor(page), share: d.pages > 1 ? page / d.pages : 0 };
  },
  /** a page's text as it is searched (for "Copy the text of this page") */
  async text(id: number, page: number) {
    return (await getIndex()).body(rowOf(id, page));
  },
};

self.onmessage = async (e: MessageEvent<{ rid?: number; op: string; args: unknown[] }>) => {
  const { rid, op, args } = e.data;
  try {
    const result = await ops[op](...(args || []));
    if (rid !== undefined) post({ rid, result }, result?.rgba ? [result.rgba.buffer] : []);
  } catch (err: any) {
    if (rid !== undefined) post({ rid, error: String(err?.message || err) });
  }
};
