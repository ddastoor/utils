// PDF Library Search's engines (potentials #91): MuPDF (Artifex's official WebAssembly build, on the site for every PDF tab)
// reads each file's pages — PDFs, e-books (EPUB, MOBI, FictionBook, text, web pages: laid out on pages of one size) and
// Word, Excel and PowerPoint files (MuPDF lays them out itself) —, and SQLite's official WebAssembly build (on the site for
// the SQLite Playground) keeps them in a full-text index (FTS5: words cut by its unicode61 tokenizer, accents folded,
// English endings stemmed by Porter's algorithm, bm25 ranking, snippets). No DOM: it runs in the library's worker
// (src/workers/library.worker.ts) and under Node in the unit suite.
import { openFile, openDoc, layOut, metaOf, contents as bookContents, drawPage, anchorOf, use, zipFile, Refused, NeedsUnpacking, type Entry, type Look } from './ebook';
import { PAGE_BITS, rowOf, type Ch } from './library';

type Mu = typeof import('mupdf');

/** what kind of file it is, from its first bytes and, for a zip, the files in it */
export type Format = 'PDF' | 'EPUB' | 'MOBI' | 'FictionBook' | 'Word' | 'Excel' | 'PowerPoint' | 'text' | 'web page';
const OFFICE: Array<[RegExp, Format, string]> = [
  [/^word\/document\.xml$/i, 'Word', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
  [/^xl\/workbook\.xml$/i, 'Excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
  [/^ppt\/presentation\.xml$/i, 'PowerPoint', 'application/vnd.openxmlformats-officedocument.presentationml.presentation'],
];
/** the names of a zip's files, from its central directory (without inflating anything) */
function zipNames(b: Uint8Array): string[] {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength), out: string[] = [];
  let eocd = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) return out;
  let at = dv.getUint32(eocd + 16, true);
  const n = dv.getUint16(eocd + 10, true), td = new TextDecoder();
  for (let k = 0; k < n && at + 46 <= b.length && dv.getUint32(at, true) === 0x02014b50; k++) {
    const nl = dv.getUint16(at + 28, true), xl = dv.getUint16(at + 30, true), cl = dv.getUint16(at + 32, true);
    out.push(td.decode(b.subarray(at + 46, at + 46 + nl)));
    at += 46 + nl + xl + cl;
  }
  return out;
}

/** an Office file's title and author, from its docProps/core.xml (MuPDF gives a Word file's title, not its author) */
export function coreProps(bytes: Uint8Array): { title: string; creator: string } {
  let xml = '';
  try { const c = zipFile(bytes, 'docProps/core.xml'); xml = c ? new TextDecoder().decode(c) : ''; } catch { xml = ''; }
  const tag = (n: string) => {
    const r = new RegExp(`<dc:${n}\\b[^>]*>([\\s\\S]*?)</dc:${n}>`).exec(xml);
    return r ? r[1].replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'").replace(/&amp;/g, '&').trim() : '';
  };
  return { title: tag('title'), creator: tag('creator') };
}

/** a book's pages, as the library lays them out: wide enough for a page of text of a printed book (about 1,800 characters),
 *  in MuPDF's serif (its own Times: no font to fetch), the book's own styles left out (all its text, nothing hidden) */
export const BOOK_PAGE = { w: 520, h: 720 };
export const BOOK_LOOK: Look = { font: 'serif', size: 16, line: 0, justify: false, theme: 'light', publisher: false };

export interface LibDoc {
  format: Format;
  /** reflowable (a book, a Word file …): its pages are the library's layout, not printed pages */
  flow: boolean;
  pages: number;
  title: string;
  author: string;
  /** the contents with each entry's page (-1: nowhere) */
  contents: Entry[];
  /** what a page is called: a PDF's own page label ("xii"), else its number */
  label(i: number): string;
  text(i: number): string;
  chars(i: number): Ch[];
  size(i: number): [number, number];
  draw(i: number, scale: number): { w: number; h: number; rgba: Uint8ClampedArray };
  /** a book's place, for the EPUB Reader: the first words of the page */
  anchor(i: number): string;
  destroy(): void;
}
export class NeedsPassword extends Error { constructor(public wrong: boolean) { super(wrong ? 'wrong password' : 'password'); } }
export { Refused };

/**
 * A file opened for the library. Throws Refused (in words) for what it cannot read, NeedsPassword for a PDF locked with a
 * password (wrong: the one given did not open it).
 */
export function openLib(m: Mu, bytes: Uint8Array, name: string, password?: string): LibDoc {
  if (!bytes.length) throw new Refused(`${name} is empty.`);
  const head = String.fromCharCode(...bytes.subarray(0, 8));
  // a PDF begins with %PDF — or a little after (some writers put bytes before it, which readers allow in the first kilobyte)
  if (head.startsWith('%PDF') || String.fromCharCode(...bytes.subarray(0, 1024)).includes('%PDF-')) {
    let doc: any;
    try { doc = m.Document.openDocument(bytes, 'application/pdf'); } catch (e: any) { throw new Refused(`${name} is a damaged PDF (${String(e?.message || e).replace(/^.*?: /, '')}).`); }
    if (doc.needsPassword()) {
      if (!password) { doc.destroy?.(); throw new NeedsPassword(false); }
      if (!doc.authenticatePassword(password)) { doc.destroy?.(); throw new NeedsPassword(true); }
    }
    const meta = (k: string) => { try { return (doc.getMetaData(k) || '').trim(); } catch { return ''; } };
    return wrap(m, doc, 'PDF', false, meta('info:Title'), meta('info:Author'), pdfContents(doc));
  }
  if (head.startsWith('PK\x03\x04')) {
    const names = zipNames(bytes);
    for (const [re, format, mime] of OFFICE) {
      if (!names.some((n) => re.test(n))) continue;
      let doc: any;
      try { doc = m.Document.openDocument(bytes, mime); } catch (e: any) { throw new Refused(`${name} is a damaged ${format} file (${String(e?.message || e).replace(/^.*?: /, '')}).`); }
      const meta = metaOf(doc), props = coreProps(bytes);
      try { doc.layout(BOOK_PAGE.w, BOOK_PAGE.h, BOOK_LOOK.size); } catch { /* laid out as MuPDF likes */ }
      return wrap(m, doc, format, true, meta.title || props.title, meta.author || props.creator, bookContents(doc));
    }
    if (names.some((n) => /^(word|xl|ppt)\//i.test(n))) throw new Refused(`${name} is an Office file MuPDF cannot read.`);
  }
  if (head.startsWith('\xd0\xcf\x11\xe0')) throw new Refused(`${name} is an Office file locked with a password, or one in the old format (.doc, .xls, .ppt), which MuPDF cannot read: saved as .docx, .xlsx, .pptx or PDF it can be searched.`);
  let o;
  try { o = openFile(bytes, name); }
  catch (e: any) {
    if (e instanceof NeedsUnpacking) throw new Refused(`${name} is a comic (${e.format}): its pages are pictures, with no text to search.`);
    if (!(e instanceof Refused)) throw e;
    throw new Refused(e.message.replace(/ is not an e-book this tab can read \(.*\)\.$/, ' is not a file the library can read (PDF, EPUB, MOBI, FictionBook, Word, Excel, PowerPoint, text or a web page).').replace(/ opens here\.$/, ' can be searched here.'));
  }
  if (o.kind === 'cbz' || o.kind === 'cbt') throw new Refused(`${name} is a comic: its pages are pictures, with no text to search.`);
  const doc = openDoc(m, o);
  const meta = metaOf(doc);
  layOut(doc, o.kind, BOOK_LOOK, BOOK_PAGE.w, BOOK_PAGE.h);
  const format: Format = o.kind === 'epub' ? 'EPUB' : o.kind === 'mobi' ? 'MOBI' : o.kind === 'fb2' ? 'FictionBook' : o.kind === 'txt' ? 'text' : 'web page';
  return wrap(m, doc, format, true, meta.title || o.title || '', meta.author || o.author || '', bookContents(doc));
}

/** a PDF's bookmarks with their pages */
function pdfContents(doc: any): Entry[] {
  const out: Entry[] = [];
  let ol: any[] | null = null;
  try { ol = doc.loadOutline(); } catch { ol = null; }
  const walk = (items: any[] | undefined, depth: number) => {
    for (const it of items || []) {
      let page = typeof it.page === 'number' ? it.page : -1;
      if (page < 0 && it.uri) { try { page = doc.resolveLink(it.uri); } catch { page = -1; } }
      const title = (it.title || '').replace(/\s+/g, ' ').trim();
      if (title) out.push({ title, depth, page });
      if (out.length < 5000) walk(it.down, depth + 1);
    }
  };
  walk(ol || [], 0);
  return out;
}

function wrap(m: Mu, doc: any, format: Format, flow: boolean, title: string, author: string, contents: Entry[]): LibDoc {
  const pages = Math.min(PAGE_BITS - 1, doc.countPages());
  const labels: Array<string | undefined> = [];
  return {
    format, flow, pages, title, author, contents,
    label(i) {
      if (flow) return String(i + 1);
      let l = labels[i];
      if (l === undefined) {
        try { l = use(doc.loadPage(i), (p: any) => String(p.getLabel?.() || '')).trim(); } catch { l = ''; }
        labels[i] = l ||= String(i + 1);
      }
      return l;
    },
    text: (i) => use(doc.loadPage(i), (p: any) => use(p.toStructuredText('preserve-whitespace'), (st: any) => st.asText() as string)),
    chars(i) {
      const out: Ch[] = [];
      use(doc.loadPage(i), (p: any) => {
        // the quads from the page's top left corner, as the page is drawn (a PDF page's box need not start at 0, 0)
        const [x0, y0] = p.getBounds();
        use(p.toStructuredText('preserve-whitespace'), (st: any) => {
          let line = -1;
          st.walk({ beginLine() { line++; }, onChar(c: string, _o: unknown, _f: unknown, _s: unknown, q: number[]) { out.push({ c, quad: q.map((v, k) => v - (k % 2 ? y0 : x0)), line }); } });
        });
      });
      return out;
    },
    size: (i) => use(doc.loadPage(i), (p: any) => { const b = p.getBounds(); return [b[2] - b[0], b[3] - b[1]] as [number, number]; }),
    draw: (i, scale) => drawPage(m, doc, i, scale, '#ffffff'),
    anchor: (i) => anchorOf(doc, i),
    destroy: () => doc.destroy?.(),
  };
}

// --------------------------------------------------------------------------------------------- the index
export interface IndexPage { page: number; body: string; alt: string }
export interface NameHit { file: number; name: string; title: string; author: string }
/** a file's name made searchable: as written, and cut where letters meet digits or a small letter a capital
 *  ("Smith2021QuantumNotes.pdf" → "Smith 2021 Quantum Notes pdf") */
export const nameWords = (path: string) => {
  const base = path.replace(/^.*\//, '');
  return `${path}\n${base.replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2').replace(/(\p{L})(\p{N})|(\p{N})(\p{L})/gu, (_a, a, b, c, d) => a ? `${a} ${b}` : `${c} ${d}`)}`;
};

export function makeIndex(S: any) {
  const db = new S.oo1.DB(':memory:');
  const TOK = `tokenize='porter unicode61 remove_diacritics 2'`;
  db.exec(`CREATE VIRTUAL TABLE pages USING fts5(body, alt, ${TOK});
    INSERT INTO pages(pages, rank) VALUES('rank', 'bm25(1.0, 0.4)');
    CREATE VIRTUAL TABLE names USING fts5(name, title, author, ${TOK});`);
  const insPage = db.prepare('INSERT INTO pages(rowid, body, alt) VALUES (?, ?, ?)');
  const insName = db.prepare('INSERT INTO names(rowid, name, title, author) VALUES (?, ?, ?, ?)');
  const sel = (sql: string, bind: unknown[]) => db.selectArrays(sql, bind) as any[][];
  return {
    addPages(file: number, list: IndexPage[]) {
      db.exec('BEGIN');
      try { for (const p of list) insPage.bind([rowOf(file, p.page), p.body, p.alt]).stepReset(); db.exec('COMMIT'); }
      catch (e) { db.exec('ROLLBACK'); throw e; }
    },
    addName(file: number, path: string, title: string, author: string) {
      insName.bind([file, nameWords(path), title, author]).stepReset();
    },
    remove(file: number) {
      db.exec({ sql: 'DELETE FROM pages WHERE rowid >= ? AND rowid < ?', bind: [rowOf(file, 0), rowOf(file + 1, 0)] });
      db.exec({ sql: 'DELETE FROM names WHERE rowid = ?', bind: [file] });
    },
    /** every matching page, the best first: [rowid, rank] (at most `limit`) */
    search: (match: string, limit = 20000): Array<[number, number]> => sel('SELECT rowid, rank FROM pages WHERE pages MATCH ? ORDER BY rank LIMIT ?', [match, limit]) as Array<[number, number]>,
    /** how many pages match (all of them, past the limit) */
    count: (match: string): number => Number(sel('SELECT count(*) FROM pages WHERE pages MATCH ?', [match])[0][0]),
    /** files whose name, title or author has the words: the name, title and author with the words marked */
    names: (match: string): NameHit[] => sel(`SELECT rowid, highlight(names, 0, char(2), char(3)), highlight(names, 1, char(2), char(3)), highlight(names, 2, char(2), char(3)) FROM names WHERE names MATCH ? ORDER BY rank LIMIT 200`, [match])
      .map((r) => ({ file: Number(r[0]), name: String(r[1] || '').split('\n')[0], title: String(r[2] || ''), author: String(r[3] || '') })),
    /** the snippets of pages (FTS5 picks the stretch of the page with the most of the words), by rowid */
    snippets(match: string, rows: number[], words = 24): Map<number, string> {
      const out = new Map<number, string>();
      for (let i = 0; i < rows.length; i += 200) {
        const part = rows.slice(i, i + 200).filter((r) => Number.isSafeInteger(r));
        if (!part.length) continue;
        for (const r of sel(`SELECT rowid, snippet(pages, 0, char(2), char(3), '…', ?) FROM pages WHERE pages MATCH ? AND rowid IN (${part.join(',')})`, [Math.max(4, Math.min(64, words)), match]))
          out.set(Number(r[0]), String(r[1] ?? ''));
      }
      return out;
    },
    /** a page's whole text with the words marked (for the boxes on the page) — '' where it does not match; column 1: the parts
     *  of the words made whole at a line's end ("self evident"), for a page found through them */
    highlight(match: string, row: number, col: 0 | 1 = 0): string {
      const r = sel(`SELECT highlight(pages, ${col}, char(2), char(3)) FROM pages WHERE pages MATCH ? AND rowid = ?`, [match, row]);
      return r.length ? String(r[0][0] ?? '') : '';
    },
    /** the page's text as indexed (a page of a file that matched nothing in it: '') */
    body(row: number): string {
      const r = sel('SELECT body FROM pages WHERE rowid = ?', [row]);
      return r.length ? String(r[0][0] ?? '') : '';
    },
    stats() {
      const pages = Number(sel('SELECT count(*) FROM pages', [])[0][0]);
      const bytes = Number(sel('PRAGMA page_count', [])[0][0]) * Number(sel('PRAGMA page_size', [])[0][0]);
      return { pages, bytes };
    },
    close() { insPage.finalize(); insName.finalize(); db.close(); },
  };
}
export type LibIndex = ReturnType<typeof makeIndex>;
