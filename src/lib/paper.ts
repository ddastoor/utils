// Printable Paper (potentials #97): every kind of page as lines, dots, shapes and words in millimetres, y down from the page's top
// left corner. The tab draws them on a canvas for its preview, and `paperPdf` writes the same list as a PDF page's content with
// MuPDF — lines at their exact places on a page of the exact size. No DOM here: the unit suite runs it in Node.
//
// The geometry is a few multiplications a line (a few thousand lines a page at most): layout glue around MuPDF, which writes the PDF
// (CLAUDE.md §3a). Words are set in Noto Sans (on the site) and placed by its widths (notowidths.json — MuPDF's /Widths are the same).
import { pdfString, winAnsi } from './pdf';
import NW from './notowidths.json';

export const MM = 72 / 25.4; // points in a millimetre

export type SizeId = 'a4' | 'a5' | 'a3' | 'b5' | 'letter' | 'legal' | 'half';
export const SIZES: Record<SizeId, { w: number; h: number; name: string }> = {
  a4: { w: 210, h: 297, name: 'A4' }, a5: { w: 148, h: 210, name: 'A5' }, a3: { w: 297, h: 420, name: 'A3' }, b5: { w: 176, h: 250, name: 'B5' },
  letter: { w: 215.9, h: 279.4, name: 'US Letter' }, legal: { w: 215.9, h: 355.6, name: 'US Legal' }, half: { w: 139.7, h: 215.9, name: 'Half Letter' },
};

/** What a page holds. Lines, dots and shapes in layers that share a colour, a width and a dash. */
export interface Layer {
  color: string; // #rrggbb
  width: number; // mm: a line's width, a dot's diameter
  dash?: number[]; // mm, on and off
  round?: boolean; // round ends and joins (dots and dotted lines need them)
  fill?: boolean; // rects and circles filled, not outlined
  lines?: number[]; // x1 y1 x2 y2 …
  polys?: number[][]; // open polylines: x0 y0 x1 y1 …
  dots?: number[]; // x y …: round dots `width` across
  rects?: number[]; // x y w h …
  circles?: number[]; // cx cy r …
}
/** A word or a phrase in Noto Sans: `y` is its baseline. */
export interface Word { x: number; y: number; size: number; text: string; bold?: boolean; color?: string; align?: 'l' | 'c' | 'r' }
export interface Page { w: number; h: number; layers: Layer[]; words: Word[] }
export interface Built { pages: Page[]; title: string; file: string; notes: string[] }

export type Kind = 'graph' | 'dots' | 'lined' | 'isometric' | 'hex' | 'music' | 'handwriting' | 'calligraphy' | 'tracing' | 'planner';
export type HandId = 'italic' | 'foundational' | 'gothic' | 'uncial' | 'roman' | 'copperplate' | 'spencerian' | 'brush';
export interface Opts {
  kind: Kind; size: SizeId; landscape: boolean;
  margin: number; // mm on every side
  binder: 'none' | 'left' | 'both'; // a wider margin to punch or bind: on the left, or on the left of odd pages and the right of even ones (two-sided)
  binderMm: number; // how much wider
  holes: 'none' | 'iso2' | 'iso4' | 'us3'; // where a hole punch's holes go, at the binding edge
  color: string; weight: number; // the lines' colour and width (mm)
  pages: number; // copies of a plain page
  header: 'none' | 'name' | 'title'; numbers: boolean; check: boolean;
  graph: { spacing: number; every: number };
  dots: { spacing: number; dot: number };
  lined: { spacing: number; style: 'plain' | 'margin' | 'cornell' };
  iso: { side: number; style: 'lines' | 'dots'; turn: 'vertical' | 'horizontal' };
  hex: { side: number; turn: 'flat' | 'pointy' };
  music: { kind: 'staff' | 'grand' | 'stafftab' | 'tab6' | 'tab4'; height: number; bars: number };
  hand: { style: 'three' | 'four' | 'india'; height: number };
  callig: { hand: HandId; nib: number; x: number; slant: boolean };
  trace: { content: 'caps' | 'small' | 'pairs' | 'digits' | 'words'; words: string; style: 'print' | 'cursive'; size: number; rows: number; look: 'dots' | 'dashes' | 'grey'; free: boolean };
  plan: { page: 'day' | 'week' | 'month' | 'todo'; start: string; count: number; monday: boolean; h24: boolean; from: number; to: number };
}

export const DEFAULTS: Opts = {
  kind: 'graph', size: 'a4', landscape: false, margin: 10, binder: 'none', binderMm: 15, holes: 'none', color: '#a9b4c2', weight: 0.15, pages: 1,
  header: 'none', numbers: false, check: false,
  graph: { spacing: 5, every: 0 }, dots: { spacing: 5, dot: 0.5 }, lined: { spacing: 8, style: 'margin' },
  iso: { side: 5, style: 'lines', turn: 'vertical' }, hex: { side: 5, turn: 'flat' },
  music: { kind: 'staff', height: 8, bars: 0 }, hand: { style: 'four', height: 12 },
  callig: { hand: 'italic', nib: 2, x: 6, slant: true },
  trace: { content: 'caps', words: '', style: 'print', size: 20, rows: 1, look: 'dots', free: false },
  plan: { page: 'month', start: '', count: 1, monday: true, h24: false, from: 6, to: 22 },
};

/** The calligraphy hands: heights in nib widths (broad-edged pens) or in parts of the x-height (pointed pens); slant from upright. */
export const HANDS: Record<HandId, { name: string; broad: boolean; asc: number; x: number; desc: number; cap?: number; slant: number }> = {
  italic: { name: 'Italic', broad: true, asc: 4, x: 5, desc: 4, cap: 7, slant: 7 },
  foundational: { name: 'Foundational', broad: true, asc: 3, x: 4, desc: 3, cap: 6, slant: 0 },
  gothic: { name: 'Gothic (Textura)', broad: true, asc: 2, x: 5, desc: 2, cap: 7, slant: 0 },
  uncial: { name: 'Uncial', broad: true, asc: 1.5, x: 4, desc: 1.5, slant: 0 },
  roman: { name: 'Roman capitals', broad: true, asc: 0, x: 7, desc: 0, slant: 0 },
  copperplate: { name: 'Copperplate', broad: false, asc: 3, x: 2, desc: 3, slant: 35 },
  spencerian: { name: 'Spencerian', broad: false, asc: 3, x: 1, desc: 3, slant: 38 },
  brush: { name: 'Brush lettering', broad: false, asc: 1, x: 1, desc: 1, slant: 0 },
};

// ---------------------------------------------------------------- the single-stroke fonts of the tracing sheets (strokefonts.json)
export interface StrokeFont { name: string; upm: number; adv: number; cap: number; x: number; asc: number; desc: number; glyphs: Record<string, [number, string]> }
export interface StrokeFonts { fonts: { print: StrokeFont; cursive: StrokeFont }; notice: string[] }
const parsedGlyphs = new WeakMap<StrokeFont, Map<string, number[][]>>();
/** A glyph's strokes as polylines in font units (y up); curves flattened to eight segments. Null when the font has no such letter. */
export function glyphStrokes(f: StrokeFont, ch: string): number[][] | null {
  let cache = parsedGlyphs.get(f);
  if (!cache) parsedGlyphs.set(f, (cache = new Map()));
  if (cache.has(ch)) return cache.get(ch)!;
  const g = f.glyphs[ch];
  if (!g) return null;
  const polys: number[][] = [];
  let cur: number[] | null = null;
  for (const m of g[1].matchAll(/([MLC])([^MLC]*)/g)) {
    const n = m[2].trim().split(/[\s,]+/).map(Number);
    if (m[1] === 'M') { cur = [n[0], n[1]]; polys.push(cur); continue; }
    if (!cur) continue;
    if (m[1] === 'L') { cur.push(n[0], n[1]); continue; }
    const x0 = cur[cur.length - 2], y0 = cur[cur.length - 1];
    for (let k = 1; k <= 8; k++) {
      const t = k / 8, u = 1 - t;
      cur.push(u * u * u * x0 + 3 * u * u * t * n[0] + 3 * u * t * t * n[2] + t * t * t * n[4], u * u * u * y0 + 3 * u * u * t * n[1] + 3 * u * t * t * n[3] + t * t * t * n[5]);
    }
  }
  const out = polys.filter((p) => p.length >= 4);
  cache.set(ch, out);
  return out;
}

// ---------------------------------------------------------------- words: Noto Sans's widths
const CP: Record<number, number> = { 0x20ac: 0x80, 0x201a: 0x82, 0x0192: 0x83, 0x201e: 0x84, 0x2026: 0x85, 0x2020: 0x86, 0x2021: 0x87, 0x02c6: 0x88, 0x2030: 0x89, 0x0160: 0x8a, 0x2039: 0x8b, 0x0152: 0x8c, 0x017d: 0x8e,
  0x2018: 0x91, 0x2019: 0x92, 0x201c: 0x93, 0x201d: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97, 0x02dc: 0x98, 0x2122: 0x99, 0x0161: 0x9a, 0x203a: 0x9b, 0x0153: 0x9c, 0x017e: 0x9e, 0x0178: 0x9f };
/** The Windows-1252 code a character is written with (63, "?", for one it lacks) */
export const winCode = (ch: string) => { const u = ch.charCodeAt(0); return u >= 0x20 && u < 0x7f ? u : u >= 0xa0 && u <= 0xff ? u : CP[u] ?? 0x3f; };
/** Whether Noto Sans's WinAnsi face can write every character of s */
export const writable = (s: string) => [...s].every((c) => c.length === 1 && winCode(c) !== 0x3f || c === '?');
/** A word's width in mm at `size` points */
export function textWidth(text: string, size: number, bold = false) {
  const w = bold ? NW.bold : NW.regular;
  let s = 0;
  for (const ch of text) s += w[winCode(ch) - NW.first] ?? w[0x3f - NW.first];
  return (s / 1000) * (size / MM);
}

// ---------------------------------------------------------------- shared pieces
interface Box { x0: number; y0: number; x1: number; y1: number }
const bw = (b: Box) => b.x1 - b.x0, bh = (b: Box) => b.y1 - b.y0;
const EPS = 1e-6;
const GREY = '#555555', INK = '#3a3a3a';
const RED = '#e06666', BLUE = '#6fa8dc';
/** A length as people say it: "5 mm", "¼ inch" */
export function lenLabel(mm: number) {
  for (const [n, s] of [[4, '¼'], [5, '⅕'], [8, '⅛'], [2, '½'], [1, '1']] as Array<[number, string]>) if (Math.abs(mm - 25.4 / n) < 0.005) return `${s} inch`;
  return `${+mm.toFixed(2)} mm`;
}
/** Clip the segment (x1, y1) – (x2, y2) to a box (Liang–Barsky); null when nothing of it is inside */
export function clip(x1: number, y1: number, x2: number, y2: number, b: Box): [number, number, number, number] | null {
  let t0 = 0, t1 = 1;
  const dx = x2 - x1, dy = y2 - y1;
  for (const [p, q] of [[-dx, x1 - b.x0], [dx, b.x1 - x1], [-dy, y1 - b.y0], [dy, b.y1 - y1]]) {
    if (Math.abs(p) < 1e-12) { if (q < -EPS) return null; continue; }
    const r = q / p;
    if (p < 0) { if (r > t1) return null; if (r > t0) t0 = r; } else { if (r < t0) return null; if (r < t1) t1 = r; }
  }
  if (t1 - t0 < 1e-9) return null;
  return [x1 + t0 * dx, y1 + t0 * dy, x1 + t1 * dx, y1 + t1 * dy];
}
const layer = (color: string, width: number, extra: Partial<Layer> = {}): Layer => ({ color, width, ...extra });
const dashed = (o: Opts) => [Math.max(1, o.weight * 8), Math.max(0.8, o.weight * 6)];

/** The page's size, its frame (holes, the header line, the footer) and the box its pattern goes in. The footer (page numbers, the
 *  check line) is kept apart in `foot` and put on the page only when the number of pages is known (`n` > 0). */
function frame(o: Opts, i: number, n: number): { page: Page; area: Box; foot: Pick<Page, 'layers' | 'words'> } {
  const s = SIZES[o.size], w = o.landscape ? s.h : s.w, h = o.landscape ? s.w : s.h;
  const page: Page = { w, h, layers: [], words: [] };
  const m = Math.max(0, o.margin), b = o.binder === 'none' ? 0 : Math.max(0, o.binderMm);
  const right = o.binder === 'both' && i % 2 === 1; // the binding edge of an even page printed on both sides
  const full: Box = { x0: m + (right ? 0 : b), y0: m, x1: w - m - (right ? b : 0), y1: h - m };
  const area = { ...full };
  if (o.holes !== 'none') {
    const d = o.holes === 'us3' ? 7.9 : 6, step = o.holes === 'us3' ? 108 : 80, k = o.holes === 'iso2' ? [-0.5, 0.5] : o.holes === 'iso4' ? [-1.5, -0.5, 0.5, 1.5] : [-1, 0, 1];
    const cx = right ? w - 12 : 12;
    page.layers.push(layer(o.color, Math.max(0.15, o.weight), { dash: [1, 1], circles: k.flatMap((f) => [cx, h / 2 + f * step, d / 2]) }));
  }
  if (o.header !== 'none' && o.kind !== 'planner') {
    const y = area.y0 + 7, lines: number[] = [];
    if (o.header === 'name') {
      const nx = area.x0 + textWidth('Name ', 10), dx = area.x0 + bw(area) * 0.66, dtx = dx + textWidth('Date ', 10);
      page.words.push({ x: area.x0, y, size: 10, text: 'Name', color: GREY }, { x: dx, y, size: 10, text: 'Date', color: GREY });
      lines.push(nx, y + 0.6, dx - 4, y + 0.6, dtx, y + 0.6, area.x1, y + 0.6);
    } else {
      const tx = area.x0 + textWidth('Title ', 10);
      page.words.push({ x: area.x0, y, size: 10, text: 'Title', color: GREY });
      lines.push(tx, y + 0.6, area.x1, y + 0.6);
    }
    page.layers.push(layer(GREY, 0.2, { lines }));
    area.y0 += 12;
  }
  const foot: Pick<Page, 'layers' | 'words'> = { layers: [], words: [] };
  if (o.numbers || o.check) {
    const y = area.y1 - 1.5;
    if (o.numbers && n > 1) foot.words.push({ x: area.x1, y, size: 8, text: `Page ${i + 1} of ${n}`, color: GREY, align: 'r' });
    if (o.check && bw(area) >= 100) {
      const x = area.x0, ly = y - 3.2;
      foot.layers.push(layer('#000000', 0.2, { lines: [x, ly, x + 100, ly, x, ly - 1.2, x, ly + 1.2, x + 100, ly - 1.2, x + 100, ly + 1.2] }));
      foot.words.push({ x, y, size: 7, text: 'This line is 100 mm long: print at 100 % ("Actual size"), not "Fit to page".', color: GREY });
    }
    area.y1 -= 8;
  }
  if (n > 0) { page.layers.push(...foot.layers); page.words.push(...foot.words); }
  return { page, area, foot };
}

// ---------------------------------------------------------------- the kinds
function graph(o: Opts, a: Box, p: Page) {
  const s = o.graph.spacing, every = Math.max(0, Math.round(o.graph.every));
  let nx = Math.floor(bw(a) / s + EPS), ny = Math.floor(bh(a) / s + EPS);
  if (every > 1) { if (nx >= every) nx -= nx % every; if (ny >= every) ny -= ny % every; }
  if (nx < 1 || ny < 1) return false;
  const gx = a.x0 + (bw(a) - nx * s) / 2, gy = a.y0 + (bh(a) - ny * s) / 2;
  const half = every >= 4 && every % 2 === 0 && every * s >= 8 ? every / 2 : 0;
  const cls = (i: number, n: number) => (every > 1 && (i % every === 0 || i === n) ? 2 : half && i % half === 0 ? 1 : 0);
  const sets: number[][] = [[], [], []];
  for (let i = 0; i <= nx; i++) sets[cls(i, nx)].push(gx + i * s, gy, gx + i * s, gy + ny * s);
  for (let j = 0; j <= ny; j++) sets[cls(j, ny)].push(gx, gy + j * s, gx + nx * s, gy + j * s);
  const widths = [o.weight, o.weight * 1.7, o.weight * 2.8];
  sets.forEach((lines, k) => { if (lines.length) p.layers.push(layer(o.color, widths[k], { lines })); });
  return true;
}

function dots(o: Opts, a: Box, p: Page) {
  const s = o.dots.spacing, nx = Math.floor(bw(a) / s + EPS), ny = Math.floor(bh(a) / s + EPS);
  if (nx < 1 || ny < 1) return false;
  const gx = a.x0 + (bw(a) - nx * s) / 2, gy = a.y0 + (bh(a) - ny * s) / 2, pts: number[] = [];
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) pts.push(gx + i * s, gy + j * s);
  p.layers.push(layer(o.color, o.dots.dot, { round: true, dots: pts }));
  return true;
}

function lined(o: Opts, a: Box, p: Page) {
  const s = o.lined.spacing, style = o.lined.style;
  const cue = style === 'cornell' ? Math.min(63.5, bw(a) * 0.3) : 0, sum = style === 'cornell' ? Math.min(50.8, bh(a) * 0.2) : 0;
  const lines: number[] = [], heavy: number[] = [], red: number[] = [];
  const end = a.y1 - sum;
  for (let y = a.y0 + s; y <= end - (sum ? s * 0.5 : 0) + EPS; y += s) lines.push(a.x0, y, a.x1, y);
  if (!lines.length) return false;
  if (style === 'margin') { const x = a.x0 + Math.min(25, bw(a) * 0.16); red.push(x, a.y0, x, a.y1); }
  if (style === 'cornell') {
    heavy.push(a.x0 + cue, a.y0, a.x0 + cue, end, a.x0, end, a.x1, end);
    for (let y = end + s; y <= a.y1 + EPS; y += s) lines.push(a.x0, y, a.x1, y);
    p.words.push({ x: a.x0 + 1, y: a.y0 + 3.6, size: 7, text: 'Cues', color: GREY }, { x: a.x0 + cue + 1.5, y: a.y0 + 3.6, size: 7, text: 'Notes', color: GREY },
      { x: a.x0 + 1, y: end + 3.6, size: 7, text: 'Summary', color: GREY });
  }
  p.layers.push(layer(o.color, o.weight, { lines }));
  if (heavy.length) p.layers.push(layer(o.color, o.weight * 2.5, { lines: heavy }));
  if (red.length) p.layers.push(layer(RED, Math.max(o.weight, 0.2), { lines: red }));
  return true;
}

const swapBox = (b: Box): Box => ({ x0: b.y0, y0: b.x0, x1: b.y1, y1: b.x1 });
const swapFlat = (v: number[]) => { for (let i = 0; i < v.length; i += 2) { const t = v[i]; v[i] = v[i + 1]; v[i + 1] = t; } return v; };

function isometric(o: Opts, a: Box, p: Page) {
  const turned = o.iso.turn === 'horizontal', B = turned ? swapBox(a) : a, s = o.iso.side, dx = (s * Math.sqrt(3)) / 2;
  const nx = Math.floor(bw(B) / dx + EPS);
  if (nx < 1 || bh(B) < s) return false;
  const xs = B.x0 + (bw(B) - nx * dx) / 2, X1 = xs + nx * dx, ys = B.y0 + (bh(B) - Math.floor(bh(B) / s + EPS) * s) / 2;
  const box = { x0: xs, y0: B.y0, x1: X1, y1: B.y1 };
  if (o.iso.style === 'dots') {
    const pts: number[] = [];
    for (let i = 0; i <= nx; i++) for (let y = ys + (i % 2 ? s / 2 : 0); y <= B.y1 + EPS; y += s) if (y >= B.y0 - EPS) pts.push(xs + i * dx, y);
    p.layers.push(layer(o.color, Math.max(0.35, o.weight * 3), { round: true, dots: turned ? swapFlat(pts) : pts }));
    return true;
  }
  const lines: number[] = [];
  for (let i = 0; i <= nx; i++) lines.push(xs + i * dx, B.y0, xs + i * dx, B.y1);
  const run = (X1 - xs) / Math.sqrt(3);
  for (const sign of [1, -1]) {
    const k0 = Math.ceil((B.y0 - ys - (sign > 0 ? run : 0)) / s - EPS), k1 = Math.floor((B.y1 - ys + (sign < 0 ? run : 0)) / s + EPS);
    for (let k = k0; k <= k1; k++) {
      const c = clip(xs, ys + k * s, X1, ys + k * s + sign * run, box);
      if (c && Math.hypot(c[2] - c[0], c[3] - c[1]) > 0.01) lines.push(...c);
    }
  }
  p.layers.push(layer(o.color, o.weight, { lines: turned ? swapFlat(lines) : lines }));
  return true;
}

function hexes(o: Opts, a: Box, p: Page) {
  const turned = o.hex.turn === 'pointy', B = turned ? swapBox(a) : a, s = o.hex.side, hh = Math.sqrt(3) * s;
  const nc = Math.floor((bw(B) - 0.5 * s) / (1.5 * s) + EPS), extra = nc > 1 ? hh / 2 : 0, nr = Math.floor((bh(B) - extra) / hh + EPS);
  if (nc < 1 || nr < 1) return false;
  const gx = B.x0 + (bw(B) - (nc * 1.5 * s + 0.5 * s)) / 2, gy = B.y0 + (bh(B) - (nr * hh + extra)) / 2;
  const seen = new Set<string>(), lines: number[] = [];
  const key = (x: number, y: number) => `${Math.round(x * 1000)},${Math.round(y * 1000)}`;
  for (let c = 0; c < nc; c++) for (let r = 0; r < nr; r++) {
    const cx = gx + s + c * 1.5 * s, cy = gy + hh / 2 + r * hh + (c % 2 ? hh / 2 : 0);
    const v = Array.from({ length: 7 }, (_, k) => [cx + s * Math.cos((k * Math.PI) / 3), cy + s * Math.sin((k * Math.PI) / 3)]);
    for (let k = 0; k < 6; k++) {
      const [x1, y1] = v[k], [x2, y2] = v[k + 1], ka = key(x1, y1), kb = key(x2, y2), id = ka < kb ? ka + kb : kb + ka;
      if (!seen.has(id)) { seen.add(id); lines.push(x1, y1, x2, y2); }
    }
  }
  p.layers.push(layer(o.color, o.weight, { lines: turned ? swapFlat(lines) : lines, round: true }));
  return true;
}

function music(o: Opts, a: Box, p: Page) {
  const h = o.music.height, sp = h / 4, tsp = sp * 1.3, kind = o.music.kind;
  const blocks: Array<{ n: number; gap: number; tab: boolean }> =
    kind === 'staff' ? [{ n: 5, gap: sp, tab: false }] : kind === 'grand' ? [{ n: 5, gap: sp, tab: false }, { n: 5, gap: sp, tab: false }]
      : kind === 'stafftab' ? [{ n: 5, gap: sp, tab: false }, { n: 6, gap: tsp, tab: true }] : kind === 'tab6' ? [{ n: 6, gap: tsp, tab: true }] : [{ n: 4, gap: tsp, tab: true }];
  const inner = h * 1.5, unit = blocks.reduce((t, b) => t + (b.n - 1) * b.gap, 0) + inner * (blocks.length - 1);
  const minGap = h * (blocks.length > 1 ? 1.9 : 1.35);
  const n = Math.max(0, Math.floor((bh(a) + minGap) / (unit + minGap) + EPS));
  if (n < 1) return false;
  let gap = n > 1 ? (bh(a) - n * unit) / (n - 1) : 0, top = a.y0;
  if (gap > minGap * 2) { gap = minGap * 2; top = a.y0 + (bh(a) - (n * unit + (n - 1) * gap)) / 2; }
  const lines: number[] = [], joins: number[] = [], bars: number[] = [];
  for (let k = 0; k < n; k++) {
    let y = top + k * (unit + gap);
    const sysTop = y;
    for (const b of blocks) {
      for (let l = 0; l < b.n; l++) lines.push(a.x0, y + l * b.gap, a.x1, y + l * b.gap);
      if (b.tab) {
        const span = (b.n - 1) * b.gap, size = (span / 3.4) * MM;
        ['T', 'A', 'B'].forEach((c, i) => p.words.push({ x: a.x0 + 1.6, y: y + span * ((i + 0.85) / 3), size, text: c, bold: true, color: INK }));
      }
      y += (b.n - 1) * b.gap + inner;
    }
    const sysBottom = y - inner;
    if (blocks.length > 1) joins.push(a.x0, sysTop, a.x0, sysBottom);
    if (o.music.bars > 0) for (let i = 0; i <= o.music.bars; i++) { const x = a.x0 + (i * bw(a)) / o.music.bars; if (i || blocks.length === 1) bars.push(x, sysTop, x, sysBottom); }
  }
  p.layers.push(layer(INK, Math.max(o.weight, 0.12), { lines }));
  if (joins.length) p.layers.push(layer(INK, Math.max(o.weight * 2.5, 0.4), { lines: joins }));
  if (bars.length) p.layers.push(layer(INK, Math.max(o.weight * 1.4, 0.18), { lines: bars }));
  return true;
}

function handwriting(o: Opts, a: Box, p: Page) {
  const h = o.hand.height, style = o.hand.style, four = style !== 'three';
  // a set of four lines and the room under it: the copybook's sets stand a letter's height apart
  const rowH = four ? h * 1.5 : h, pitch = style === 'india' ? h * 2.5 : four ? h * 1.85 : h * 1.6;
  const n = Math.floor((bh(a) - rowH) / pitch + EPS) + 1;
  if (bh(a) < rowH) return false;
  const top = a.y0 + (bh(a) - (rowH + (n - 1) * pitch)) / 2;
  const solid: number[] = [], base: number[] = [], dash: number[] = [], red: number[] = [], blue: number[] = [];
  for (let r = 0; r < n; r++) {
    const y = top + r * pitch, at = (f: number) => [a.x0, y + f * h, a.x1, y + f * h];
    if (style === 'india') { red.push(...at(0), ...at(1.5)); blue.push(...at(0.5), ...at(1)); continue; }
    solid.push(...at(0)); dash.push(...at(0.5)); base.push(...at(1));
    if (four) solid.push(...at(1.5));
  }
  if (style === 'india') {
    p.layers.push(layer(RED, Math.max(0.2, o.weight * 1.3), { lines: red }), layer(BLUE, Math.max(0.2, o.weight * 1.3), { lines: blue }));
  } else {
    p.layers.push(layer(o.color, o.weight, { lines: solid }), layer(o.color, o.weight * 2, { lines: base }), layer(o.color, o.weight, { lines: dash, dash: dashed(o) }));
  }
  return true;
}

function calligraphy(o: Opts, a: Box, p: Page) {
  const H = HANDS[o.callig.hand], u = H.broad ? o.callig.nib : o.callig.x / H.x;
  const R = (H.asc + H.x + H.desc) * u, gap = Math.max(2, H.x * u * 0.5), pitch = R + gap;
  if (bh(a) < R || u <= 0) return false;
  const n = Math.floor((bh(a) - R) / pitch + EPS) + 1, top = a.y0 + (bh(a) - (R + (n - 1) * pitch)) / 2;
  const ladderW = H.broad ? 2 * u + 2 : 0, lx = a.x0 + ladderW;
  const thin: number[] = [], main: number[] = [], dash: number[] = [], slants: number[] = [], squares: number[] = [];
  for (let r = 0; r < n; r++) {
    const yA = top + r * pitch, yX = yA + H.asc * u, yB = yX + H.x * u, yD = yB + H.desc * u;
    if (H.asc > 0) thin.push(lx, yA, a.x1, yA);
    main.push(lx, yX, a.x1, yX, lx, yB, a.x1, yB);
    if (H.desc > 0) thin.push(lx, yD, a.x1, yD);
    if (H.cap && H.cap < H.asc + H.x) { const yc = yB - H.cap * u; dash.push(lx, yc, a.x1, yc); }
    if (H.name === 'Roman capitals') { const ym = yB - (H.x * u) / 2; dash.push(lx, ym, a.x1, ym); }
    if (H.broad) {
      // the nib-width ladder: a square a nib wide for every nib width of the row, from the descender line up, side by side in turn
      const steps = Math.ceil(H.asc + H.x + H.desc - EPS);
      for (let k = 0; k < steps; k++) {
        const y = yD - (k + 1) * u, hgt = Math.min(u, yD - k * u - yA);
        squares.push(a.x0 + (k % 2) * u, Math.max(yA, y), u, hgt);
      }
    }
    if (o.callig.slant && H.slant > 0) {
      const t = Math.tan((H.slant * Math.PI) / 180), step = Math.max(6, H.x * u * 1.6), run = (yD - yA) * t, band = { x0: lx, y0: yA, x1: a.x1, y1: yD };
      for (let x = lx - run; x < a.x1; x += step) { const c = clip(x, yD, x + run, yA, band); if (c) slants.push(...c); }
    }
  }
  p.layers.push(layer(o.color, o.weight, { lines: thin }), layer(o.color, o.weight * 1.8, { lines: main }));
  if (dash.length) p.layers.push(layer(o.color, o.weight, { lines: dash, dash: dashed(o) }));
  if (slants.length) p.layers.push(layer(o.color, o.weight * 0.7, { lines: slants }));
  if (squares.length) p.layers.push(layer(o.color, 0.1, { rects: squares, fill: true }));
  return true;
}

// ---------------------------------------------------------------- letter tracing
const ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
/** What the rows of a tracing sheet hold, one item a row (or `rows` rows) */
export function traceItems(o: Opts): string[] {
  const t = o.trace;
  if (t.content === 'caps') return [...ALPHA];
  if (t.content === 'small') return [...ALPHA.toLowerCase()];
  if (t.content === 'pairs') return [...ALPHA].map((c) => c + c.toLowerCase());
  if (t.content === 'digits') return [...'0123456789'];
  return t.words.split(/[\n,;]+/).map((w) => w.trim().replace(/\s+/g, ' ')).filter(Boolean).slice(0, 100);
}

function tracing(o: Opts, fonts: StrokeFonts | undefined, b: Built, mk: (i: number) => { page: Page; area: Box }) {
  if (!fonts) throw new Error('The letters’ shapes have not been loaded.');
  const t = o.trace, f = fonts.fonts[t.style], items = traceItems(o);
  if (!items.length) { b.notes.push('Type the words or names to trace — one a line.'); return; }
  const missing = new Set<string>(), shrunk: string[] = [];
  const top = Math.max(f.cap, f.asc), size = t.size;
  let cur = mk(0), y = cur.area.y0;
  const rowsOf = (sc: number) => (top - f.desc) * sc;
  const gapOf = size * 0.35;
  for (const item of items) {
    const chars = [...item].filter((c) => { if (c === ' ' || f.glyphs[c]) return true; missing.add(c); return false; });
    if (!chars.length) continue;
    const adv = chars.reduce((s, c) => s + (f.glyphs[c]?.[0] ?? f.adv), 0);
    const gap = item.length > 1 ? size * 0.9 : size * (t.style === 'cursive' ? 0.6 : 0.5);
    // a word that fits a row once: its model on the item's first row, the copy to trace on the next ones (at least one)
    const once = Math.floor((bw(cur.area) - 2 + gap) / ((adv * size) / f.cap + gap) + EPS) <= 1;
    const rows = Math.max(once ? 2 : 1, t.rows);
    for (let r = 0; r < rows; r++) {
      let sc = size / f.cap;
      const avail = bw(cur.area) - 2;
      if (adv * sc > avail) { sc = avail / adv; if (r === 0) shrunk.push(item); }
      const rowH = rowsOf(sc);
      if (y + rowH > cur.area.y1 + EPS && y > cur.area.y0 + EPS) {
        b.pages.push(cur.page);
        cur = mk(b.pages.length); y = cur.area.y0;
      }
      const base = y + top * sc;
      const x0 = cur.area.x0, x1 = cur.area.x1;
      // the guides: the capitals' line, the small letters' line (dashed), the baseline, the descenders' line
      cur.page.layers.push(
        layer(o.color, o.weight, { lines: [x0, base - f.cap * sc, x1, base - f.cap * sc, x0, base - f.desc * sc, x1, base - f.desc * sc] }),
        layer(o.color, o.weight * 2, { lines: [x0, base, x1, base] }),
        layer(o.color, o.weight, { lines: [x0, base - f.x * sc, x1, base - f.x * sc], dash: dashed(o) }));
      const w = adv * sc;
      const fit = Math.max(1, Math.floor((x1 - x0 - 2 + gap) / (w + gap) + EPS));
      const copies = t.free ? Math.min(fit, 3) : fit;
      const model: number[][] = [], trace: number[][] = [];
      const first = once && r > 0 ? 1 : 0; // a word a row: the model on the first row only
      for (let k = 0; k < copies; k++) {
        let pen = x0 + 1 + k * (w + gap);
        for (const c of chars) {
          for (const poly of glyphStrokes(f, c) || []) {
            const pts: number[] = [];
            for (let i = 0; i < poly.length; i += 2) pts.push(pen + poly[i] * sc, base - poly[i + 1] * sc);
            (k + first === 0 ? model : trace).push(pts);
          }
          pen += (f.glyphs[c]?.[0] ?? f.adv) * sc;
        }
      }
      const pen = Math.max(0.35, size * 0.05);
      cur.page.layers.push(layer(INK, pen, { polys: model, round: true }));
      if (trace.length) {
        if (t.look === 'dots') { const d = Math.max(0.4, size * 0.045); cur.page.layers.push(layer('#8a8a8a', d, { polys: trace, round: true, dash: [0, d * 2.3] })); }
        else if (t.look === 'dashes') cur.page.layers.push(layer('#8a8a8a', Math.max(0.3, size * 0.035), { polys: trace, round: true, dash: [size * 0.08, size * 0.07] }));
        else cur.page.layers.push(layer('#c4c4c4', pen, { polys: trace, round: true }));
      }
      y += rowH + gapOf;
    }
  }
  b.pages.push(cur.page);
  if (missing.size) b.notes.push(`The ${t.style === 'print' ? 'print' : 'cursive'} letters have no shape for ${[...missing].map((c) => `“${c}”`).join(' ')} — left out.`);
  if (shrunk.length) b.notes.push(`${shrunk.map((s) => `“${s}”`).join(', ')} ${shrunk.length > 1 ? 'are' : 'is'} set smaller to fit a row.`);
}

// ---------------------------------------------------------------- planners
export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** yyyy-mm-dd → a UTC date (null when it is no date) */
export function parseDay(s: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s.trim());
  if (!m) return null;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3] ? d : null;
}
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86400000);
export const dayText = (d: Date) => `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
/** ISO 8601's week number */
export function isoWeek(d: Date) {
  const t = addDays(d, 3 - ((d.getUTCDay() + 6) % 7)), y = t.getUTCFullYear(), j4 = new Date(Date.UTC(y, 0, 4));
  return { week: 1 + Math.round((t.getTime() - addDays(j4, 3 - ((j4.getUTCDay() + 6) % 7)).getTime()) / 604800000), year: y };
}
/** The span of a week as people write it: "7 – 13 December 2026", "28 December 2026 – 3 January 2027" */
export function weekText(d0: Date) {
  const d1 = addDays(d0, 6), [a, b] = [d0, d1].map((d) => [d.getUTCDate(), MONTHS[d.getUTCMonth()], d.getUTCFullYear()] as const);
  if (a[2] !== b[2]) return `${dayText(d0)} – ${dayText(d1)}`;
  if (a[1] !== b[1]) return `${a[0]} ${a[1]} – ${b[0]} ${b[1]} ${b[2]}`;
  return `${a[0]} – ${b[0]} ${b[1]} ${b[2]}`;
}
/** The weeks of a month as rows of seven days (null outside the month), weeks starting on Monday or Sunday */
export function monthGrid(y: number, m: number, monday: boolean): Array<Array<number | null>> {
  const first = new Date(Date.UTC(y, m, 1)), days = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const lead = (first.getUTCDay() - (monday ? 1 : 0) + 7) % 7, rows: Array<Array<number | null>> = [];
  for (let i = 0; i < lead + days; i += 7) rows.push(Array.from({ length: 7 }, (_, k) => { const d = i + k - lead + 1; return d >= 1 && d <= days ? d : null; }));
  return rows;
}
const hourText = (h: number, h24: boolean) => (h24 ? `${String(h % 24).padStart(2, '0')}:00` : `${h % 12 || 12} ${h % 24 < 12 ? 'am' : 'pm'}`);

function checkbox(L: number[], x: number, y: number, s = 3.6) { L.push(x, y, s, s); }

function dayPage(o: Opts, a: Box, p: Page, d: Date) {
  const box: number[] = [], lines: number[] = [], light: number[] = [];
  p.words.push({ x: a.x0, y: a.y0 + 7.5, size: 20, bold: true, text: WEEKDAYS[d.getUTCDay()] }, { x: a.x1, y: a.y0 + 7.5, size: 12, text: dayText(d), color: GREY, align: 'r' });
  lines.push(a.x0, a.y0 + 11, a.x1, a.y0 + 11);
  const top = a.y0 + 17, colW = bw(a) * 0.56, lx1 = a.x0 + colW, rx0 = lx1 + 7;
  p.words.push({ x: a.x0, y: top, size: 9, bold: true, text: 'Schedule', color: GREY });
  const from = Math.max(0, Math.min(23, Math.round(o.plan.from))), to = Math.max(from + 1, Math.min(24, Math.round(o.plan.to)));
  const n = to - from, rowTop = top + 3, rowH = (a.y1 - rowTop) / n;
  for (let k = 0; k <= n; k++) {
    const y = rowTop + k * rowH;
    lines.push(a.x0, y, lx1, y);
    if (k < n) { p.words.push({ x: a.x0, y: y + 3.6, size: 8, text: hourText(from + k, o.plan.h24), color: GREY }); light.push(a.x0 + 13, y + rowH / 2, lx1, y + rowH / 2); }
  }
  let y = top;
  const section = (title: string, rows: number, rh: number, boxes: boolean) => {
    p.words.push({ x: rx0, y, size: 9, bold: true, text: title, color: GREY });
    for (let r = 1; r <= rows; r++) {
      const ly = y + 1.5 + r * rh;
      if (ly > a.y1 + EPS) break;
      if (boxes) checkbox(box, rx0, ly - 4.6);
      lines.push(rx0 + (boxes ? 6 : 0), ly, a.x1, ly);
    }
    y += 1.5 + rows * rh + 9;
  };
  section('Top priorities', 3, 9, true);
  section('To do', 8, 8, true);
  const notes = Math.max(0, Math.floor((a.y1 - y - 1.5) / 7.5 + EPS));
  if (notes) section('Notes', notes, 7.5, false);
  p.layers.push(layer(o.color, o.weight, { lines }), layer(o.color, o.weight, { lines: light, dash: dashed(o) }), layer(o.color, Math.max(0.2, o.weight), { rects: box }));
}

function weekPage(o: Opts, a: Box, p: Page, d0: Date) {
  p.words.push({ x: a.x0, y: a.y0 + 7.5, size: 18, bold: true, text: weekText(d0) });
  if (o.plan.monday) { const w = isoWeek(d0); p.words.push({ x: a.x1, y: a.y0 + 7.5, size: 11, text: `Week ${w.week}`, color: GREY, align: 'r' }); }
  const cols = o.landscape ? 4 : 2, rows = 8 / cols, g = 3, top = a.y0 + 12;
  const cw = (bw(a) - (cols - 1) * g) / cols, ch = (a.y1 - top - (rows - 1) * g) / rows;
  const rects: number[] = [], lines: number[] = [];
  for (let k = 0; k < 8; k++) {
    const x = a.x0 + (k % cols) * (cw + g), y = top + Math.floor(k / cols) * (ch + g);
    rects.push(x, y, cw, ch);
    const d = addDays(d0, k);
    p.words.push({ x: x + 2, y: y + 5, size: 9.5, bold: true, text: k < 7 ? `${WEEKDAYS[d.getUTCDay()]} ${d.getUTCDate()}` : 'Notes', color: k < 7 ? INK : GREY });
    for (let ly = y + 11; ly < y + ch - 2; ly += 7) lines.push(x + 2, ly, x + cw - 2, ly);
  }
  p.layers.push(layer(o.color, o.weight * 0.8, { lines }), layer(o.color, Math.max(0.25, o.weight * 1.8), { rects }));
}

function monthPage(o: Opts, a: Box, p: Page, y: number, m: number) {
  p.words.push({ x: a.x0, y: a.y0 + 9, size: 22, bold: true, text: `${MONTHS[m]} ${y}` });
  const grid = monthGrid(y, m, o.plan.monday), names = o.plan.monday ? [1, 2, 3, 4, 5, 6, 0] : [0, 1, 2, 3, 4, 5, 6];
  const top = a.y0 + 19, cw = bw(a) / 7, ch = (a.y1 - top) / grid.length, lines: number[] = [];
  names.forEach((d, k) => p.words.push({ x: a.x0 + (k + 0.5) * cw, y: top - 2.5, size: 9, bold: true, text: WEEKDAYS[d].slice(0, 3), color: GREY, align: 'c' }));
  for (let r = 0; r <= grid.length; r++) lines.push(a.x0, top + r * ch, a.x1, top + r * ch);
  for (let c = 0; c <= 7; c++) lines.push(a.x0 + c * cw, top, a.x0 + c * cw, a.y1);
  grid.forEach((row, r) => row.forEach((d, c) => { if (d) p.words.push({ x: a.x0 + c * cw + 1.6, y: top + r * ch + 4.8, size: 10, text: String(d), color: INK }); }));
  p.layers.push(layer(o.color, Math.max(0.2, o.weight * 1.4), { lines }));
}

function todoPage(o: Opts, a: Box, p: Page) {
  p.words.push({ x: a.x0, y: a.y0 + 8, size: 20, bold: true, text: 'To do' });
  const dx = a.x1 - Math.min(60, bw(a) * 0.4);
  p.words.push({ x: dx, y: a.y0 + 8, size: 10, text: 'Date', color: GREY });
  const lines: number[] = [dx + textWidth('Date ', 10), a.y0 + 8.6, a.x1, a.y0 + 8.6], boxes: number[] = [];
  const cols = o.landscape ? 2 : 1, g = 10, cw = (bw(a) - (cols - 1) * g) / cols, top = a.y0 + 14;
  for (let c = 0; c < cols; c++) for (let y = top + 9; y <= a.y1 + EPS; y += 9) {
    const x = a.x0 + c * (cw + g);
    checkbox(boxes, x, y - 5, 4);
    lines.push(x + 7, y, x + cw, y);
  }
  p.layers.push(layer(o.color, o.weight, { lines }), layer(o.color, Math.max(0.25, o.weight * 1.6), { rects: boxes }));
}

// ---------------------------------------------------------------- the whole document
const KIND_NAME: Record<Kind, string> = {
  graph: 'Graph paper', dots: 'Dot grid paper', lined: 'Lined paper', isometric: 'Isometric paper', hex: 'Hexagonal paper', music: 'Music paper',
  handwriting: 'Handwriting paper', calligraphy: 'Calligraphy guide', tracing: 'Letter tracing', planner: 'Planner',
};
const slug = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^\w]+/g, '-').replace(/^-+|-+$/g, '');

/** Every page of the document the options describe. Throws with a sentence when they cannot make one. */
export function build(o: Opts, fonts?: StrokeFonts): Built {
  const size = SIZES[o.size], b: Built = { pages: [], title: '', file: '', notes: [] };
  const what = (() => {
    switch (o.kind) {
      case 'graph': return `${lenLabel(o.graph.spacing)} squares`;
      case 'dots': return `dots ${lenLabel(o.dots.spacing)} apart`;
      case 'lined': return `${o.lined.style === 'cornell' ? 'Cornell notes, ' : ''}lines ${lenLabel(o.lined.spacing)} apart`;
      case 'isometric': return `${o.iso.style === 'dots' ? 'dots' : 'triangles'}, ${lenLabel(o.iso.side)}`;
      case 'hex': return `hexagons with ${lenLabel(o.hex.side)} sides`;
      case 'music': return `${{ staff: 'staves', grand: 'grand staves', stafftab: 'staves with tablature', tab6: 'guitar tablature', tab4: 'bass tablature' }[o.music.kind]}, ${lenLabel(o.music.height)}`;
      case 'handwriting': return `${{ three: 'three lines', four: 'four lines', india: 'four-line copybook' }[o.hand.style]}, ${lenLabel(o.hand.height)}`;
      case 'calligraphy': return HANDS[o.callig.hand].broad ? `${HANDS[o.callig.hand].name}, a ${lenLabel(o.callig.nib)} nib` : `${HANDS[o.callig.hand].name}, x-height ${lenLabel(o.callig.x)}`;
      case 'tracing': return `${{ caps: 'A – Z', small: 'a – z', pairs: 'Aa – Zz', digits: '0 – 9', words: 'words' }[o.trace.content]}, ${o.trace.style}`;
      default: return { day: 'days', week: 'weeks', month: 'months', todo: 'to-do lists' }[o.plan.page];
    }
  })();
  b.title = `${KIND_NAME[o.kind]} — ${what} — ${size.name}${o.landscape ? ' landscape' : ''}`;
  const inch: Record<string, string> = { '¼': 'quarter', '⅕': 'fifth', '⅛': 'eighth', '½': 'half', '1': 'one' };
  b.file = `${slug(`${KIND_NAME[o.kind]} ${what.replace(/([¼⅕⅛½1]) inch/g, (_, c: string) => `${inch[c]}-inch`)} ${size.name}`)}.pdf`;

  if (o.kind === 'tracing') {
    // the pages are counted once they are made: the footer is written afterwards
    tracing(o, fonts, b, (i) => frame(o, i, 0));
    b.pages.forEach((p, i) => { const { foot } = frame(o, i, b.pages.length); p.layers.push(...foot.layers); p.words.push(...foot.words); });
    return b;
  }
  if (o.kind === 'planner') {
    const start = parseDay(o.plan.start);
    if (!start) throw new Error('Choose the first date of the planner.');
    const n = Math.max(1, Math.min(o.plan.page === 'day' ? 366 : o.plan.page === 'week' ? 106 : o.plan.page === 'month' ? 60 : 100, Math.round(o.plan.count)));
    for (let i = 0; i < n; i++) {
      const { page, area } = frame(o, i, n);
      if (o.plan.page === 'day') dayPage(o, area, page, addDays(start, i));
      else if (o.plan.page === 'week') {
        const back = (start.getUTCDay() - (o.plan.monday ? 1 : 0) + 7) % 7;
        weekPage(o, area, page, addDays(start, i * 7 - back));
      } else if (o.plan.page === 'month') { const m = start.getUTCMonth() + i; monthPage(o, area, page, start.getUTCFullYear() + Math.floor(m / 12), m % 12); }
      else todoPage(o, area, page);
      b.pages.push(page);
    }
    return b;
  }
  const draw = { graph, dots, lined, isometric, hex: hexes, music, handwriting, calligraphy }[o.kind];
  const n = Math.max(1, Math.min(200, Math.round(o.pages)));
  for (let i = 0; i < n; i++) {
    const { page, area } = frame(o, i, n);
    if (bw(area) < 5 || bh(area) < 5 || !draw(o, area, page)) throw new Error('Nothing fits: the margins leave too little of the page, or the squares, lines or letters are larger than it.');
    b.pages.push(page);
  }
  return b;
}

// ---------------------------------------------------------------- the PDF
const num = (v: number) => { const s = (Math.round(v * 1000) / 1000).toFixed(3).replace(/\.?0+$/, ''); return s === '-0' ? '0' : s; };
const rgb = (hex: string) => { const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex) || ['', '00', '00', '00']; return [1, 2, 3].map((i) => num(parseInt(m[i], 16) / 255)).join(' '); };

/** A page's content as PDF operators (points, y up). Fonts: /F1 regular, /F2 bold. */
export function pageOps(p: Page): string {
  const X = (x: number) => num(x * MM), Y = (y: number) => num((p.h - y) * MM), L = (v: number) => num(v * MM);
  const out: string[] = [];
  for (const l of p.layers) {
    const c = rgb(l.color);
    out.push(`q ${c} RG ${c} rg ${L(l.width)} w ${l.round ? '1 J 1 j' : '0 J 0 j'}${l.dash ? ` [${l.dash.map(L).join(' ')}] 0 d` : ''}`);
    const path: string[] = [];
    const v = l.lines || [];
    for (let i = 0; i + 3 < v.length; i += 4) path.push(`${X(v[i])} ${Y(v[i + 1])} m ${X(v[i + 2])} ${Y(v[i + 3])} l`);
    for (const poly of l.polys || []) { let s = `${X(poly[0])} ${Y(poly[1])} m`; for (let i = 2; i + 1 < poly.length; i += 2) s += ` ${X(poly[i])} ${Y(poly[i + 1])} l`; path.push(s); }
    const d = l.dots || [];
    for (let i = 0; i + 1 < d.length; i += 2) path.push(`${X(d[i])} ${Y(d[i + 1])} m ${X(d[i])} ${Y(d[i + 1])} l`);
    if (path.length) out.push(path.join('\n'), 'S');
    const shapes: string[] = [];
    const r = l.rects || [];
    for (let i = 0; i + 3 < r.length; i += 4) shapes.push(`${X(r[i])} ${Y(r[i + 1] + r[i + 3])} ${L(r[i + 2])} ${L(r[i + 3])} re`);
    const ci = l.circles || [];
    for (let i = 0; i + 2 < ci.length; i += 3) {
      const [cx, cy, rr] = [ci[i], ci[i + 1], ci[i + 2]], k = rr * 0.5523;
      shapes.push(`${X(cx + rr)} ${Y(cy)} m ${X(cx + rr)} ${Y(cy - k)} ${X(cx + k)} ${Y(cy - rr)} ${X(cx)} ${Y(cy - rr)} c ${X(cx - k)} ${Y(cy - rr)} ${X(cx - rr)} ${Y(cy - k)} ${X(cx - rr)} ${Y(cy)} c `
        + `${X(cx - rr)} ${Y(cy + k)} ${X(cx - k)} ${Y(cy + rr)} ${X(cx)} ${Y(cy + rr)} c ${X(cx + k)} ${Y(cy + rr)} ${X(cx + rr)} ${Y(cy + k)} ${X(cx + rr)} ${Y(cy)} c h`);
    }
    if (shapes.length) out.push(shapes.join('\n'), l.fill ? 'f' : 'S');
    out.push('Q');
  }
  for (const w of p.words) {
    const x = w.align === 'r' ? w.x - textWidth(w.text, w.size, w.bold) : w.align === 'c' ? w.x - textWidth(w.text, w.size, w.bold) / 2 : w.x;
    out.push(`BT /${w.bold ? 'F2' : 'F1'} ${num(w.size)} Tf ${rgb(w.color || '#000000')} rg 1 0 0 1 ${X(x)} ${Y(w.y)} Tm ${pdfString(w.text)} Tj ET`);
  }
  return out.join('\n');
}

type MuPDF = typeof import('mupdf');
/** The PDF: pages of the exact size; one content stream for pages drawn alike; Noto Sans embedded (subset) when there are words. */
export function paperPdf(m: MuPDF, b: Built, fonts?: { regular: Uint8Array; bold: Uint8Array }): Uint8Array<ArrayBuffer> {
  const doc = new m.PDFDocument();
  const words = b.pages.some((p) => p.words.length);
  if (words && !fonts) throw new Error('The words’ font has not been loaded.');
  const res = words
    ? doc.addObject({ Font: { F1: doc.addSimpleFont(new m.Font('NotoSans', fonts!.regular), 'Latin'), F2: doc.addSimpleFont(new m.Font('NotoSans-Bold', fonts!.bold), 'Latin') } })
    : doc.addObject({});
  const streams = new Map<string, any>();
  for (const p of b.pages) {
    const ops = pageOps(p), box: [number, number, number, number] = [0, 0, Math.round(p.w * MM * 1000) / 1000, Math.round(p.h * MM * 1000) / 1000];
    const had = streams.get(ops);
    const page = doc.addPage(box, 0, res, had ? '' : winAnsi(ops));
    if (had) page.put('Contents', had); else streams.set(ops, page.get('Contents'));
    doc.insertPage(-1, page);
  }
  doc.setMetaData('info:Title', b.title);
  doc.setMetaData('info:Creator', 'SuperUtils Printable Paper');
  // ask readers to print at the actual size (Acrobat follows it; the tab says so for the others)
  const root = doc.getTrailer().get('Root');
  root.put('ViewerPreferences', doc.addObject({ PrintScaling: doc.newName('None') }));
  if (words) { try { doc.subsetFonts(); } catch { /* the whole fonts stay */ } }
  return doc.saveToBuffer('compress,garbage=deduplicate').asUint8Array().slice();
}
