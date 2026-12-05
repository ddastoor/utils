// Label & Sticker Sheets (potentials #18): labels laid out on a standard sheet of labels — addresses and other text, QR codes,
// barcodes — as pages of vectors (src/lib/vecpage.ts) that the tab draws for its preview and MuPDF writes as the PDF to print.
// The codes come from zint (zxing-wasm: the QR Generator's engine) as rectangles of modules; the text is fitted in each label by
// Noto Sans's widths. No DOM here: the unit suite runs it in Node.
import { MM, textWidth, writable, type Layer, type Page, type Word } from './vecpage';
import { cellText, colName } from './sheetdata';
import type { Cell } from '../wasm/sheet';
import SHEETS_DATA from './labelsheets.json';

/** A sheet of labels, in millimetres: `across` × `down` labels of `w` × `h`, the first `left` from the page's left edge and `top` from
 *  its top, the next ones `hp` / `vp` further (pitch: one label's left edge to the next one's). */
export interface Sheet {
  id: string; name: string; codes: string; use?: string; page: 'a4' | 'letter';
  across: number; down: number; w: number; h: number; top: number; left: number; hp: number; vp: number;
  shape: 'rect' | 'round' | 'circle'; radius?: number;
  /** a layout of the same size and count by another maker, not confirmed identical: said, with a test print asked for */
  check?: string;
}
export const PAGES = { a4: { w: 210, h: 297, name: 'A4' }, letter: { w: 215.9, h: 279.4, name: 'US Letter' } } as const;
export const SHEETS: Sheet[] = SHEETS_DATA.sheets as Sheet[];
export const sheetById = (id: string) => SHEETS.find((s) => s.id === id);
export const perSheet = (s: Sheet) => s.across * s.down;
/** the sheet's first code ("Avery L7160"; "Avery L7120" for a sheet of its size) */
export const mainCode = (s: Sheet) => s.codes.split(/[,;]/)[0].trim().replace(/^the size of /, '');
export const MAX_LABELS = 5000;

/** What is wrong with a sheet of one's own (nothing: an empty list) */
export function sheetProblems(s: Sheet): string[] {
  const P = PAGES[s.page], out: string[] = [];
  const num = (v: number) => Number.isFinite(v);
  if (![s.across, s.down, s.w, s.h, s.top, s.left, s.hp, s.vp].every(num)) return ['Every box needs a number.'];
  if (!Number.isInteger(s.across) || !Number.isInteger(s.down) || s.across < 1 || s.down < 1) out.push('Labels across and down are whole numbers, 1 and more.');
  else if (s.across * s.down > 300) out.push('At most 300 labels a sheet.');
  if (s.w < 5 || s.h < 5) out.push('A label is at least 5 × 5 mm.');
  if (s.top < 0 || s.left < 0) out.push('The margins cannot be below 0.');
  if (s.across > 1 && s.hp < s.w - 0.01) out.push(`The labels would overlap side by side: from one label's left edge to the next is ${fmt(s.hp)} mm, less than a label's width (${fmt(s.w)} mm).`);
  if (s.down > 1 && s.vp < s.h - 0.01) out.push(`The labels would overlap: from one row's top to the next is ${fmt(s.vp)} mm, less than a label's height (${fmt(s.h)} mm).`);
  const right = s.left + (s.across - 1) * s.hp + s.w, bottom = s.top + (s.down - 1) * s.vp + s.h;
  if (right > P.w + 0.5) out.push(`The labels reach ${fmt(right)} mm from the left: wider than ${P.name} (${fmt(P.w)} mm).`);
  if (bottom > P.h + 0.5) out.push(`The labels reach ${fmt(bottom)} mm from the top: taller than ${P.name} (${fmt(P.h)} mm).`);
  return out;
}
const fmt = (v: number) => String(Math.round(v * 100) / 100);

/** A code drawn by zint: its size in modules, its dark rectangles (x, y, w, h in modules) and its human-readable text. */
export interface Code { w: number; h: number; rects: number[]; texts: Array<{ x: number; y: number; anchor: 'start' | 'middle' | 'end'; size: number; text: string }>; quiet: number }
/** zint's SVG (zxing-wasm's `writeBarcode(…).svg`, scale 1) read as a Code: `M x y h w v h h -w Z` rectangles and its <text> lines. */
export function codeFromSvg(svg: string): Code {
  const size = /<svg[^>]*\swidth="([\d.]+)"[^>]*\sheight="([\d.]+)"/.exec(svg);
  if (!size) throw new Error('The code could not be drawn.');
  const rects: number[] = [];
  for (const m of svg.matchAll(/M([\d.]+) ([\d.]+)h([\d.]+)v([\d.]+)h-[\d.]+Z/g)) rects.push(+m[1], +m[2], +m[3], +m[4]);
  const texts: Code['texts'] = [];
  for (const m of svg.matchAll(/<text x="([\d.]+)" y="([\d.]+)" text-anchor="(start|middle|end)"[^>]*font-size="([\d.]+)"[^>]*>\s*([^<]*?)\s*<\/text>/g))
    texts.push({ x: +m[1], y: +m[2], anchor: m[3] as 'start' | 'middle' | 'end', size: +m[4], text: m[5] });
  return { w: +size[1], h: +size[2], rects, texts, quiet: 0 };
}

export type CodeKind = 'none' | 'QRCode' | 'DataMatrix' | 'Code128' | 'EAN13' | 'EAN8' | 'UPCA' | 'Code39' | 'ITF';
export const SQUARE: CodeKind[] = ['QRCode', 'DataMatrix'];
/** zint's options for a 2-D code's text: UTF-8, said by ECI 26, wherever the text is not plain ASCII. Left to itself zint writes a
 *  Latin letter or a dash in a single-byte character set (é in ISO-8859-1 with no ECI, — in Windows-1252 under ECI 22), which readers
 *  that assume UTF-8 — or ignore an ECI — read wrong (zbar showed U+0097 for "—"); UTF-8 with its ECI is read right by them all. */
export const utf8Opts = (text: string) => (/[^\x00-\x7f]/.test(text) ? 'eci=26' : '');
export interface Opts {
  sheet: Sheet;
  /** labels of the sheet already used: the first label is printed at index `start` (0 = the top left) of the first page */
  start: number;
  copies: number; // each label this many times
  code: CodeKind;
  place: 'beside' | 'above' | 'alone'; // the code beside the text (left), above it, or alone
  align: 'left' | 'center';
  boldFirst: boolean; // the first line of each label in bold
  maxSize: number; // points: the text's largest size; it is made smaller until it fits
  pad: number; // mm inside each label's edge
  outline: boolean; // each label's outline drawn (for a test print on plain paper)
  dx: number; dy: number; // mm: the whole layout moved (printers that print off by a little)
}
export const DEFAULTS: Omit<Opts, 'sheet'> = { start: 0, copies: 1, code: 'none', place: 'beside', align: 'left', boldFirst: false, maxSize: 12, pad: 2, outline: false, dx: 0, dy: 0 };
/** One label's content: its lines of text, and what its code holds (when there is a code). */
export interface Item { lines: string[]; code?: string }

// ---------------------------------------------------------------- what goes on the labels
export type Source = 'list' | 'same' | 'numbered' | 'table';
export type Holds = 'all' | 'first' | 'last' | 'own';
/** A spreadsheet's rows, and the label made of each: a template with its columns in braces — {Name}, {City} {PIN} — or {A}, {B} … */
export interface Table { name: string; rows: Cell[][]; header: boolean; template: string; codeTemplate: string }
export interface Content {
  source: Source;
  list: string; by: 'blocks' | 'lines';
  same: string; sheets: number;
  num: { prefix: string; start: number; count: number; step: number; digits: number; suffix: string; lines: string };
  holds: Holds; own: string; showCodeLine: boolean;
  table: Table | null;
}
export const SAMPLE = 'Ananya Iyer\n12, 4th Cross, Indiranagar\nBengaluru 560038\n\nRahul Mehta\nFlat 7B, Sea View Apartments\nBandra West, Mumbai 400050\n\nPriya Nair\n21 Park Street\nKolkata 700016';
export const CONTENT: Content = {
  source: 'list', list: SAMPLE, by: 'blocks', same: 'From: Ananya Iyer\n12, 4th Cross, Indiranagar\nBengaluru 560038', sheets: 1,
  num: { prefix: 'ASSET-', start: 1, count: 21, step: 1, digits: 4, suffix: '', lines: '' },
  holds: 'all', own: '', showCodeLine: true, table: null,
};
export const TWO_D: CodeKind[] = ['QRCode', 'DataMatrix'];

const linesOf = (t: string) => t.replace(/\r\n?/g, '\n').split('\n');
/** A list typed or pasted: a block of lines a label (blank lines between them), or a line a label — where a line has tabs (a row
 *  pasted from a spreadsheet) each cell is a line of the label. */
export function listLabels(text: string, by: 'blocks' | 'lines'): string[][] {
  const lines = linesOf(text);
  if (by === 'lines') return lines.filter((l) => l.trim()).map((l) => (l.includes('\t') ? l.split('\t').map((x) => x.trim()).filter(Boolean) : [l.trim()]));
  const out: string[][] = [];
  let cur: string[] = [];
  for (const l of lines) {
    if (l.trim()) cur.push(l.replace(/\t+/g, '  ').trim());
    else if (cur.length) { out.push(cur); cur = []; }
  }
  if (cur.length) out.push(cur);
  return out;
}

/** What a label's code holds: all its text (a barcode: its lines on one line), its first or its last line (taken off the text when
 *  the code alone shows it), or a text of its own */
export function withCode(lines: string[], holds: Holds, own: string, show: boolean, code: CodeKind): Item {
  if (code === 'none') return { lines };
  const full = lines.map((l) => l.trim()).filter(Boolean);
  if (holds === 'own') return { lines, code: own.trim() };
  if (holds === 'all') return { lines, code: full.join(TWO_D.includes(code) ? '\n' : ' ') };
  if (!full.length) return { lines };
  const i = holds === 'first' ? lines.findIndex((l) => l.trim()) : lines.length - 1 - [...lines].reverse().findIndex((l) => l.trim());
  return { lines: show ? lines : lines.filter((_, k) => k !== i), code: lines[i].trim() };
}

/** Numbered labels: prefix + the number with leading zeros + suffix, the code holds it; lines of text above it on every label */
export function numberedLabels(n: Content['num']): { items: Item[]; notes: string[] } {
  const notes: string[] = [], extra = linesOf(n.lines).map((l) => l.trim());
  while (extra.length && !extra[extra.length - 1]) extra.pop();
  const count = Math.max(0, Math.min(MAX_LABELS, Math.round(n.count)));
  if (n.count > MAX_LABELS) notes.push(`At most ${MAX_LABELS.toLocaleString('en-GB')} labels at once: the first ${MAX_LABELS.toLocaleString('en-GB')} are made.`);
  const items: Item[] = [], digits = Math.max(0, Math.min(15, Math.round(n.digits)));
  for (let i = 0; i < count; i++) {
    const v = n.start + i * n.step;
    if (!Number.isSafeInteger(v)) { notes.push('The numbers grow beyond what can be counted exactly: they stop there.'); break; }
    const text = `${n.prefix}${v < 0 ? '-' : ''}${String(Math.abs(v)).padStart(digits, '0')}${n.suffix}`;
    items.push({ lines: [...extra, text], code: text });
  }
  return { items, notes };
}

/** The columns' names a template can use: the header row's cells (when there is one) and the letters A, B, C … */
export function columnsOf(t: Table): Array<{ index: number; name: string; letter: string }> {
  const width = t.rows.reduce((m, r) => Math.max(m, r.length), 0), head = t.header ? t.rows[0] || [] : [];
  return Array.from({ length: width }, (_, i) => ({ index: i, name: cellText(head[i]).trim(), letter: colName(i) }));
}
/** Whether a first row reads as the columns' names: text in every cell (no number), and rows of data under it */
export function looksLikeHeader(rows: Cell[][]): boolean {
  if (rows.length < 2) return false;
  const first = rows[0].filter((c) => c !== null && c !== '');
  return first.length > 0 && first.every((c) => typeof c === 'string' && !/^[\d\s.,+-]+$/.test(c));
}
/** A first template: a column a line (the columns that hold something, at most eight) */
export function defaultTemplate(t: Table): string {
  const cols = columnsOf(t), body = t.header ? t.rows.slice(1) : t.rows;
  const used = cols.filter((c) => body.some((r) => cellText(r[c.index]).trim()));
  return used.slice(0, 8).map((c) => `{${c.name || c.letter}}`).join('\n');
}
const placeholder = /\{([^{}\n]+)\}/g;
/** Each row of a spreadsheet as a label: its template with every {column} replaced by the row's cell; a line left empty is dropped. */
export function tableLabels(t: Table, holdsCode: boolean): { items: Item[]; notes: string[] } {
  const notes: string[] = [], cols = columnsOf(t);
  const byName = new Map<string, number>();
  for (const c of cols) { if (c.name && !byName.has(c.name.toLowerCase())) byName.set(c.name.toLowerCase(), c.index); }
  for (const c of cols) if (!byName.has(c.letter.toLowerCase())) byName.set(c.letter.toLowerCase(), c.index);
  const unknown = new Set<string>();
  const fill = (tpl: string, row: Cell[]) => tpl.replace(placeholder, (m, k: string) => {
    const i = byName.get(k.trim().toLowerCase());
    if (i === undefined) { unknown.add(k.trim()); return m; }
    return cellText(row[i]).trim();
  });
  const body = (t.header ? t.rows.slice(1) : t.rows).filter((r) => r.some((c) => cellText(c).trim()));
  // a template line with columns in it is left out where they are all empty (only spaces, commas … remain): an address's second line
  const tpl = linesOf(t.template), hasCols = tpl.map((l) => /\{[^{}\n]+\}/.test(l));
  const items: Item[] = [];
  for (const row of body.slice(0, MAX_LABELS)) {
    const lines = tpl.map((l) => fill(l, row)).filter((l, i) => !hasCols[i] || l.replace(/[\s,;:|/–-]+/g, '') !== '');
    items.push(holdsCode ? { lines, code: fill(t.codeTemplate, row).trim() } : { lines });
  }
  if (body.length > MAX_LABELS) notes.push(`The sheet has ${body.length.toLocaleString('en-GB')} rows: the first ${MAX_LABELS.toLocaleString('en-GB')} are made.`);
  if (unknown.size) notes.push(`No column is named ${[...unknown].map((u) => `“${u}”`).join(', ')}: ${unknown.size === 1 ? 'it is' : 'they are'} printed as typed. The columns: ${cols.map((c) => (c.name ? `{${c.name}}` : `{${c.letter}}`)).join(' ')}.`);
  return { items, notes };
}

/** The labels to print, from what was chosen to go on them */
export function labelsOf(c: Content, s: Sheet, start: number, code: CodeKind): { items: Item[]; notes: string[] } {
  const per = perSheet(s);
  switch (c.source) {
    case 'list': return { items: listLabels(c.list, c.by).map((l) => withCode(l, c.holds === 'own' ? 'all' : c.holds, '', c.showCodeLine, code)), notes: [] };
    case 'same': {
      const n = Math.max(0, Math.min(MAX_LABELS, Math.max(1, Math.round(c.sheets)) * per - start));
      const lines = linesOf(c.same);
      const it = withCode(lines, c.holds, c.own, c.showCodeLine, code);
      return { items: c.same.trim() || it.code ? Array.from({ length: n }, () => it) : [], notes: [] };
    }
    case 'numbered': return numberedLabels(c.num);
    case 'table': return c.table ? tableLabels(c.table, code !== 'none') : { items: [], notes: [] };
  }
}

const MIN_SIZE = 5; // pt: below this, text is cut with "…" and said
export const LEAD = 1.18; // line height in sizes
export const ASC = 0.73, DESC = 0.27; // Noto Sans's cap-ish ascent and descent used to place a line inside its box (in sizes)

/** Labels' rectangles on a page, in reading order (left to right, top to bottom): x, y, w, h in mm (without the nudge) */
export function labelBoxes(s: Sheet): Array<[number, number, number, number]> {
  const out: Array<[number, number, number, number]> = [];
  for (let r = 0; r < s.down; r++) for (let c = 0; c < s.across; c++) out.push([s.left + c * s.hp, s.top + r * s.vp, s.w, s.h]);
  return out;
}

/** The characters a label can write (Noto Sans in WinAnsi: Latin and the common signs); ₹ as "Rs." — said by the caller */
export const writeable = (t: string) => t.replace(/₹\s?/g, 'Rs. ');

/** Words of a line broken to fit `width` mm at `size` pt: by words, a word longer than the width by characters. */
export function wrapLine(line: string, width: number, size: number, bold: boolean): string[] {
  const out: string[] = [];
  let cur = '';
  const fits = (t: string) => textWidth(t, size, bold) <= width + 1e-9;
  for (const word of line.split(/(\s+)/)) {
    if (!word) continue;
    if (/^\s+$/.test(word)) { if (cur) cur += ' '; continue; }
    if (fits(cur + word)) { cur += word; continue; }
    if (cur.trim()) out.push(cur.trimEnd());
    cur = '';
    if (fits(word)) { cur = word; continue; }
    // a word wider than the line: cut between characters
    let piece = '';
    for (const ch of [...word]) { if (piece && !fits(piece + ch)) { out.push(piece); piece = ''; } piece += ch; }
    cur = piece;
  }
  if (cur.trim() || !out.length) out.push(cur.trimEnd());
  return out;
}

/** The text of a label fitted in a box. Its lines are kept whole while a size of at least 70 % of `max` (6 pt and more) holds them —
 *  an address keeps its shape; then they are wrapped at the largest size that fits, down to 5 pt; at 5 pt what does not fit is cut with
 *  "…" (`cut`). Lines: [text, bold]. */
export function fitText(lines: string[], width: number, height: number, max: number, boldFirst: boolean): { size: number; lines: Array<[string, boolean]>; cut: boolean } {
  const src = lines.map((l) => l.replace(/\s+/g, ' ').trim());
  while (src.length && !src[src.length - 1]) src.pop();
  if (!src.length || width <= 0 || height <= 0) return { size: max, lines: [], cut: false };
  const tall = (n: number, size: number) => n * size * LEAD / MM - (LEAD - 1) * size / MM;
  const steps = (from: number, to: number) => { const v: number[] = []; for (let x = from; x >= to - 1e-9; x = Math.round((x - 0.5) * 10) / 10) v.push(x); return v; };
  // whole lines
  for (const size of steps(max, Math.max(6, max * 0.7))) {
    if (tall(src.length, size) > height + 1e-9) continue;
    if (src.every((l, i) => textWidth(l, size, boldFirst && i === 0) <= width + 1e-9)) return { size, lines: src.map((l, i) => [l, boldFirst && i === 0]), cut: false };
  }
  // wrapped
  const wrapped = (size: number) => { const out: Array<[string, boolean]> = []; src.forEach((l, i) => { for (const w of wrapLine(l, width, size, boldFirst && i === 0)) out.push([w, boldFirst && i === 0]); }); return out; };
  for (const size of steps(max, MIN_SIZE)) {
    const out = wrapped(size);
    if (tall(out.length, size) <= height + 1e-9) return { size, lines: out, cut: false };
  }
  // the smallest size: as many lines as fit, the last one ending with "…"
  const size = MIN_SIZE, out = wrapped(size);
  const n = Math.max(1, Math.floor((height + (LEAD - 1) * size / MM) / (size * LEAD / MM)));
  const kept = out.slice(0, n);
  let [last, b] = kept[kept.length - 1];
  while (last && textWidth(`${last}…`, size, b) > width) last = [...last].slice(0, -1).join('');
  kept[kept.length - 1] = [`${last}…`, b];
  return { size, lines: kept, cut: true };
}

export interface Built { pages: Page[]; title: string; file: string; notes: string[]; labels: number; cut: number[] }

/** The pages: each item `copies` times, from label `start` of the first page on; `codes` gives each item's code (zint, already made). */
export function build(o: Opts, items: Item[], codes: Map<string, Code | Error>): Built {
  const s = o.sheet, P = PAGES[s.page], boxes = labelBoxes(s), per = boxes.length;
  const seq: Item[] = [];
  for (const it of items) for (let k = 0; k < Math.max(1, o.copies); k++) seq.push(it);
  const start = Math.max(0, Math.min(per - 1, Math.round(o.start)));
  const pages: Page[] = [], notes: string[] = [], cut: number[] = [], badCodes = new Map<string, number[]>(); // a reason → the labels
  let unwritable = false, rupee = false, minSquare = Infinity, minBar = Infinity;
  const newPage = (): Page => {
    const p: Page = { w: P.w, h: P.h, layers: [], words: [] };
    if (o.outline) p.layers.push(outlines(s, boxes, o));
    pages.push(p); return p;
  };
  let page: Page | null = null;
  seq.forEach((it, i) => {
    const slot = (start + i) % per;
    if (!page || slot === 0 && i > 0) page = newPage();
    const [bx, by, bw, bh] = boxes[slot];
    const x0 = bx + o.dx, y0 = by + o.dy;
    // the box the content may use: the label less its padding (a round label: the square inside its circle)
    let ix = x0 + o.pad, iy = y0 + o.pad, iw = bw - 2 * o.pad, ih = bh - 2 * o.pad;
    if (s.shape === 'circle') { const side = Math.min(bw, bh) / Math.SQRT2 - 2 * o.pad * 0.5; ix = x0 + (bw - side) / 2; iy = y0 + (bh - side) / 2; iw = side; ih = side; }
    if (it.lines.some((l) => /₹/.test(l))) rupee = true;
    const lines = it.lines.map(writeable);
    if (lines.some((l) => !writable(l.replace(/[\t ]/g, ' ')))) unwritable = true;
    // the code
    let code: Code | null = null;
    if (o.code !== 'none' && it.code?.trim()) {
      const c = codes.get(codeKey(o.code, it.code));
      if (c instanceof Error || !c) { const why = (c instanceof Error ? c.message : 'it could not be made').replace(/\.\s*$/, ''); badCodes.set(why, [...(badCodes.get(why) || []), i + 1]); }
      else code = c;
    }
    let tx = ix, ty = iy, tw = iw, th = ih;
    if (code) {
      const square = SQUARE.includes(o.code);
      const textToo = o.place !== 'alone' && lines.some((l) => l.trim());
      let cw: number, ch: number, cx: number, cy: number;
      if (o.place === 'beside' && textToo) {
        // the code on the left: as tall as the label allows, at most half its width (a barcode: its shape kept)
        ch = ih; cw = square ? Math.min(ih, iw * 0.45) : Math.min(iw * 0.55, ih * code.w / code.h);
        if (square) ch = cw; else ch = Math.min(ih, cw * code.h / code.w);
        cx = ix; cy = iy + (ih - ch) / 2;
        tx = ix + cw + Math.max(1.5, o.pad); tw = ix + iw - tx;
      } else if (o.place === 'above' && textToo) {
        const textShare = Math.min(0.42, Math.max(0.25, lines.length * 0.12));
        const room = ih * (1 - textShare);
        if (square) { cw = ch = Math.min(room, iw); } else { cw = Math.min(iw, room * code.w / code.h); ch = cw * code.h / code.w; }
        cx = ix + (iw - cw) / 2; cy = iy;
        ty = iy + ch + 1; th = iy + ih - ty;
      } else {
        if (square) { cw = ch = Math.min(iw, ih); } else { cw = Math.min(iw, ih * code.w / code.h); ch = cw * code.h / code.w; }
        cx = ix + (iw - cw) / 2; cy = iy + (ih - ch) / 2; tw = 0; th = 0;
      }
      drawCode(page!, code, cx, cy, cw / code.w, ch / code.h);
      const x = Math.min(cw / code.w, ch / code.h);
      if (square) minSquare = Math.min(minSquare, x); else minBar = Math.min(minBar, x);
    }
    if (tw > 2 && th > 2 && lines.some((l) => l.trim())) {
      const f = fitText(lines, tw, th, o.maxSize, o.boldFirst);
      if (f.cut) cut.push(i + 1);
      const lh = f.size * LEAD / MM, total = f.lines.length * lh - (LEAD - 1) * f.size / MM;
      let y = ty + (th - total) / 2 + ASC * f.size / MM;
      for (const [text, bold] of f.lines) {
        // under a code the text is centred, as the code is
        const w: Word = o.align === 'center' || code && o.place === 'above' ? { x: tx + tw / 2, y, size: f.size, text, bold, align: 'c' } : { x: tx, y, size: f.size, text, bold };
        page!.words.push(w);
        y += lh;
      }
    }
  });
  if (!seq.length) notes.push('Type the labels, open a spreadsheet, or fill a sheet with one label.');
  if (cut.length) notes.push(`${cut.length === 1 ? 'Label' : 'Labels'} ${listN(cut)} ${cut.length === 1 ? 'has' : 'have'} more text than fits even at ${MIN_SIZE} pt: the end is cut ("…").`);
  if (rupee) notes.push('₹ is written "Rs." (the labels\' font has no rupee sign in a PDF of this kind).');
  if (unwritable) notes.push('Some characters (another script, emoji) cannot be written on the labels: they print as "?". Latin letters and the common signs work.');
  // how small the codes come out: scanners need bars of about 0.25 mm and more (EAN's own is 0.33), a 2-D code's squares 0.3 mm
  if (minBar < 0.25) notes.push(`The barcodes come out small: their narrowest bar is ${minBar.toFixed(2)} mm — many scanners need 0.25 mm and more. A larger label, the code above the text or alone, or less in the code makes it larger.`);
  if (minSquare < 0.3) notes.push(`The codes come out small: their squares are ${minSquare.toFixed(2)} mm — a phone reads them up close, but 0.3 mm and more is safer. A larger label, the code above the text or alone, or less in the code makes them larger.`);
  for (const [why, at] of [...badCodes].slice(0, 3)) notes.push(`No code could be made for ${at.length === 1 ? 'label' : 'labels'} ${listN(at)}: ${why}.`);
  if (badCodes.size > 3) notes.push(`… and for ${[...badCodes].slice(3).reduce((n, [, at]) => n + at.length, 0)} labels more, for other reasons.`);
  const used = seq.length, maker = mainCode(s);
  return {
    pages, notes, cut, labels: used,
    title: `${used.toLocaleString('en-GB')} label${used === 1 ? '' : 's'} on ${maker || 'a sheet of your own'} (${per} a sheet)`,
    file: `labels-${(maker || 'own-sheet').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}.pdf`,
  };
}

const listN = (v: number[]) => (v.length > 6 ? `${v.slice(0, 6).join(', ')} and ${v.length - 6} more` : v.length > 1 ? `${v.slice(0, -1).join(', ')} and ${v[v.length - 1]}` : String(v[0]));
export const codeKey = (kind: CodeKind, text: string) => `${kind}\u0000${text}`;

function outlines(s: Sheet, boxes: Array<[number, number, number, number]>, o: Opts): Layer {
  const l: Layer = { color: '#9aa3ad', width: 0.15, dash: [1.2, 0.9] };
  if (s.shape === 'circle') { l.circles = []; for (const [x, y, w, h] of boxes) l.circles.push(x + o.dx + w / 2, y + o.dy + h / 2, Math.min(w, h) / 2); return l; }
  if (s.shape === 'round' && s.radius) {
    // a rounded rectangle as a closed polyline (corners as quarter circles in 6 steps)
    l.polys = boxes.map(([x, y, w, h]) => roundRect(x + o.dx, y + o.dy, w, h, Math.min(s.radius!, w / 2, h / 2)));
    return l;
  }
  l.rects = []; for (const [x, y, w, h] of boxes) l.rects.push(x + o.dx, y + o.dy, w, h);
  return l;
}
function roundRect(x: number, y: number, w: number, h: number, r: number): number[] {
  const p: number[] = [];
  const arc = (cx: number, cy: number, a0: number) => { for (let k = 0; k <= 6; k++) { const a = a0 + (k / 6) * (Math.PI / 2); p.push(cx + r * Math.cos(a), cy + r * Math.sin(a)); } };
  arc(x + w - r, y + r, -Math.PI / 2); arc(x + w - r, y + h - r, 0); arc(x + r, y + h - r, Math.PI / 2); arc(x + r, y + r, Math.PI);
  p.push(p[0], p[1]);
  return p;
}
/** A code's modules as filled rectangles, `kx` / `ky` mm a module; its human-readable text in Noto Sans where zint writes it */
export function drawCode(p: Page, c: Code, x: number, y: number, kx: number, ky: number) {
  const rects: number[] = [];
  for (let i = 0; i + 3 < c.rects.length; i += 4) rects.push(x + c.rects[i] * kx, y + c.rects[i + 1] * ky, c.rects[i + 2] * kx, c.rects[i + 3] * ky);
  p.layers.push({ color: '#000000', width: 0, fill: true, rects });
  for (const t of c.texts) {
    const size = t.size * ky * MM * 0.92; // zint's text size in modules → points (OCR-B is a little wider than Noto Sans)
    p.words.push({ x: x + t.x * kx, y: y + t.y * ky, size, text: t.text, align: t.anchor === 'middle' ? 'c' : t.anchor === 'end' ? 'r' : 'l' });
  }
}
