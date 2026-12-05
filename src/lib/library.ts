// PDF Library Search (potentials #91): what a typed search means to SQLite's full-text index (FTS5), the snippets and the
// words it marks, how a document's pages are made into the text it indexes (words broken at a line's end), the words of
// a page to mark, and the files the library reads. No DOM and no engine — the worker, the tab and the unit suite share it.

/** the files the library reads, by their names (what they are is told by their bytes when they are read; the old Office
 *  formats are taken to be said why they cannot be read — a .doc in a folder of reports is no surprise to leave out) */
export const LIB_EXT = /\.(pdf|epub|mobi|azw3?|prc|fb2|fbz|docx|xlsx|pptx|doc|xls|ppt|txt|md|htm|html|xhtml)$/i;
/** a file the library takes: one of those, not hidden (".…", a folder ".…/") */
export const isLibFile = (path: string) => LIB_EXT.test(path) && !/(^|\/)\./.test(path);

/** a search's term: a word (a beginning while it is being typed, or one with a * of one's own), a phrase in quotes, or one
 *  to leave out ("-word", "-"a phrase"") */
export interface Term { text: string; phrase: boolean; not: boolean; prefix: boolean }
export interface Query { terms: Term[]; match: string }

/** what a word is made of, as FTS5's unicode61 tokenizer cuts text (its default categories: letters, digits and private use)
 *  and as this file folds it (case, accents and other marks, compatibility forms: ﬁ → fi) — the marks on a page compare
 *  FTS5's marked words and the page's words both folded so */
export const fold = (s: string) => s.normalize('NFKD').replace(/\p{M}+/gu, '').toLowerCase();
export const tokens = (s: string) => fold(s).match(/[\p{L}\p{N}\p{Co}]+/gu) || [];
const quote = (s: string) => `"${s.replace(/"/g, '""')}"`;

/**
 * The search as typed → an FTS5 query. Words are all needed (`any`: one of them is enough); "a phrase in quotes" is those
 * words in that order; -word leaves out the pages that have it; word* takes every word that begins so. While the search is
 * being typed (`typing`), its last word is a beginning too ("invoi" finds "invoice"). Every term goes to FTS5 in quotes, as
 * typed: FTS5 cuts it into words with its own tokenizer (stemmed and folded as the pages were), and nothing typed is read as
 * its syntax (AND, OR, NEAR, a colon, a bracket). Null when nothing is left to look for (nothing typed, only signs, or only
 * words to leave out).
 */
export function parseQuery(q: string, o: { any?: boolean; typing?: boolean } = {}): Query | null {
  const src = q.replace(/[“”„‟″]/g, '"').slice(0, 500);
  const terms: Term[] = [];
  const re = /([-−]?)"([^"]*)"?|(\S+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src)) && terms.length < 32) {
    if (m[3] !== undefined) {
      let w = m[3], not = false, prefix = false;
      if (w.length > 1 && /^[-−]/.test(w)) { not = true; w = w.slice(1); }
      if (/\*$/.test(w)) { prefix = true; w = w.replace(/\*+$/, ''); }
      if (!tokens(w).length) continue;
      terms.push({ text: w, phrase: false, not, prefix });
    } else {
      const t = m[2].trim();
      if (!tokens(t).length) continue;
      terms.push({ text: t, phrase: true, not: !!m[1], prefix: false });
    }
  }
  if (o.typing && /\S$/.test(src) && !/"$/.test(src)) {
    const last = terms[terms.length - 1];
    if (last && !last.phrase && !last.not && !last.prefix && tokens(last.text).length === 1) last.prefix = true;
  }
  const want = terms.filter((t) => !t.not), leave = terms.filter((t) => t.not);
  if (!want.length) return null;
  const one = (t: Term) => quote(t.text) + (t.prefix ? '*' : '');
  let match = want.map(one).join(o.any ? ' OR ' : ' AND ');
  if (o.any && want.length > 1) match = `(${match})`;
  for (const t of leave) match += ` NOT ${one(t)}`;
  return { terms, match };
}

/** a snippet as FTS5 gives it (the matched words between \u0002 and \u0003) → pieces, marked or not; white space evened out */
export function snippetParts(s: string): Array<[string, boolean]> {
  const out: Array<[string, boolean]> = [];
  for (const part of String(s || '').replace(/\s+/g, ' ').split(/(\u0002[^\u0003]*\u0003)/)) {
    if (!part) continue;
    if (part[0] === '\u0002') out.push([part.slice(1, -1), true]); else out.push([part, false]);
  }
  return out;
}
/** the runs of words FTS5's highlight() marked (a phrase or words side by side are one run), each as folded words */
export const markedRuns = (s: string): string[][] => [...String(s || '').matchAll(/\u0002([^\u0003]*)\u0003/g)].map((x) => tokens(x[1])).filter((r) => r.length);

// --------------------------------------------------------------------------------------------- the text a page is indexed by
const HY = '-‐­';
/** a word broken at a line's end: its last letters, the hyphen, the line break (MuPDF puts a blank line between two of its
 *  blocks: "Si-" / "" / "multaneous" in a list of references) and the next line's first letters */
const BROKEN = new RegExp(`([\\p{L}\\p{M}]+)([${HY}])[ \\t]*(?:\\r?\\n[ \\t]*){1,2}([\\p{L}][\\p{L}\\p{M}]*)`, 'gu');
/** compounds written with a hyphen inside a line, and words written whole, of a document: what decides a broken word */
export interface Vocabulary { compounds: Set<string>; words: Set<string> }
export function vocabulary(pages: string[]): Vocabulary {
  const compounds = new Set<string>(), words = new Set<string>();
  for (const p of pages) {
    for (const line of p.split('\n')) {
      for (const m of line.matchAll(/([\p{L}\p{M}]+)[-‐]([\p{L}\p{M}]+)/gu)) compounds.add(fold(`${m[1]}-${m[2]}`));
      for (const w of line.matchAll(/[\p{L}\p{M}]{3,}/gu)) words.add(fold(w[0]));
    }
  }
  return { compounds, words };
}
/**
 * A page's text as it is indexed: words broken at a line's end made whole ("process-" / "ing" → "processing"), as most
 * hyphens at a line's end are TeX's or a word processor's — a soft hyphen always; a hyphen before a capital letter stays
 * ("Ortiz-" / "León" → "Ortiz-León"), as does one the document writes inside a line too ("well-known"). `alt` holds the
 * parts of each word made whole ("self evident"), so that a search for the two words — or for a compound the document never
 * writes inside a line — finds it too. MuPDF's own "dehyphenate" joins every such word, names too ("OrtizLeón").
 */
export function pageIndexText(text: string, voc: Vocabulary): { body: string; alt: string } {
  const alt: string[] = [];
  const body = text.normalize('NFC').replace(BROKEN, (all, a: string, hy: string, b: string) => {
    if (hy === '­') return a + b;
    if (/^\p{Lu}/u.test(b)) return `${a}${hy}${b}`;
    const whole = fold(a + b), comp = fold(`${a}-${b}`);
    if (voc.compounds.has(comp) && !voc.words.has(whole)) return `${a}${hy}${b}`;
    alt.push(`${a} ${b}`);
    return a + b;
  });
  return { body, alt: alt.join('\n') };
}

// --------------------------------------------------------------------------------------------- the words of a page, to mark
/** a character of a page as MuPDF's structured text gives it: the character, its quad (8 numbers) and its line */
export interface Ch { c: string; quad: number[]; line: number }
/** a word of a page: folded, its characters' quads, and — for a word broken at its line's end — the next line's part */
export interface PageWord { norm: string; quads: number[][]; broken?: boolean }
/** the page's words as FTS5 cuts them (letters, digits and their marks), each word inside one line; `broken` on a word whose
 *  line ends with a hyphen right after it while the next line begins with a letter (the word goes on there) */
export function pageWords(chars: Ch[]): PageWord[] {
  const out: PageWord[] = [];
  let cur: PageWord | null = null, line = -1;
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    if (ch.line !== line) { cur = null; line = ch.line; }
    if (!/[\p{L}\p{N}\p{M}\p{Co}]/u.test(ch.c)) {
      if (cur && HY.includes(ch.c)) {
        let j = i + 1;
        while (chars[j] && chars[j].line === ch.line && /\s/.test(chars[j].c)) j++;
        const next = chars[j];
        if (next && next.line !== ch.line && /\p{L}/u.test(next.c)) cur.broken = true;
      }
      cur = null;
      continue;
    }
    if (!cur) { cur = { norm: '', quads: [] }; out.push(cur); }
    cur.norm += fold(ch.c);
    cur.quads.push(ch.quad);
  }
  return out.filter((w) => w.norm);
}

/** the boxes to mark on a page: every place where one of FTS5's marked runs stands as the page's words in a row — a word
 *  broken at a line's end matching as a whole ("processing") or as its two parts ("ortiz" "leon") */
export function marksOn(words: PageWord[], runs: string[][]): number[][] {
  const out: number[][] = [];
  const seen = new Set<string>();
  // the words from i on that read `run`: the quads of the words taken, or null
  const at = (i: number, run: string[], k: number): number[][] | null => {
    if (k === run.length) return [];
    const w = words[i];
    if (!w) return null;
    if (w.norm === run[k]) { const rest = at(i + 1, run, k + 1); if (rest) return [...w.quads, ...rest]; }
    if (w.broken && words[i + 1] && w.norm + words[i + 1].norm === run[k]) {
      const rest = at(i + 2, run, k + 1);
      if (rest) return [...w.quads, ...words[i + 1].quads, ...rest];
    }
    return null;
  };
  const placed = new Set<string>();
  for (const run of runs) {
    const key = run.join(' ');
    if (seen.has(key)) continue;
    seen.add(key);
    for (let i = 0; i < words.length; i++) {
      const q = at(i, run, 0);
      // a place once, though two runs find it ("process" inside "processing" broken over two lines)
      if (q) for (const b of boxes(q)) { const k = b.map((v) => v.toFixed(1)).join(); if (!placed.has(k)) { placed.add(k); out.push(b); } }
    }
  }
  return out;
}
/** characters' quads → one box for each run of them on one line ([x0, y0, x1, y1]) */
export function boxes(quads: number[][]): number[][] {
  const out: number[][] = [];
  for (const q of quads) {
    const x0 = Math.min(q[0], q[2], q[4], q[6]), x1 = Math.max(q[0], q[2], q[4], q[6]);
    const y0 = Math.min(q[1], q[3], q[5], q[7]), y1 = Math.max(q[1], q[3], q[5], q[7]);
    const b = out[out.length - 1];
    if (b && Math.min(b[3], y1) - Math.max(b[1], y0) > 0.5 * Math.min(b[3] - b[1], y1 - y0) && x0 >= b[0] - 1 && x0 <= b[2] + (y1 - y0)) {
      b[0] = Math.min(b[0], x0); b[1] = Math.min(b[1], y0); b[2] = Math.max(b[2], x1); b[3] = Math.max(b[3], y1);
    } else out.push([x0, y0, x1, y1]);
  }
  return out;
}

// --------------------------------------------------------------------------------------------- results
/** a matching page: its file and page (FTS5's rowid: file × 65,536 + page) and its rank (bm25: lower is better) */
export const PAGE_BITS = 65536;
export const rowOf = (file: number, page: number) => file * PAGE_BITS + page;
export const fileOf = (row: number) => Math.floor(row / PAGE_BITS);
export const pageOf = (row: number) => row % PAGE_BITS;
export interface FileHits { file: number; score: number; pages: number[]; best: number[] }
/** matching pages → files, the best first (the sum of the ranks of a file's three best pages: one page dense with the words,
 *  or many pages with them), each file's pages in order and its best three by rank */
export function groupHits(rows: Array<[number, number]>): FileHits[] {
  const by = new Map<number, Array<[number, number]>>();
  for (const [row, rank] of rows) {
    const f = fileOf(row);
    let l = by.get(f);
    if (!l) by.set(f, (l = []));
    l.push([pageOf(row), rank]);
  }
  const out: FileHits[] = [];
  for (const [file, l] of by) {
    const ranked = [...l].sort((a, b) => a[1] - b[1] || a[0] - b[0]);
    const best = ranked.slice(0, 3);
    out.push({ file, score: best.reduce((s, x) => s + x[1], 0), pages: l.map((x) => x[0]).sort((a, b) => a - b), best: best.map((x) => x[0]) });
  }
  return out.sort((a, b) => a.score - b.score || a.file - b.file);
}

/** a count in words: 1 page, 12 pages, 1,204 pages */
export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-GB')} ${n === 1 ? one : many}`;
