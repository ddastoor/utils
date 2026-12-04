// One reading path for the OCR tab and the Photo Dictionary (to-do #18; owner, 26 Nov 2026: "can u make the ocr app's
// ocr capability the same quality as the Photo Dictionary's" — and: "One shared reading path is fine.. but make sure no
// functionality is compramised.. the high quality of the ocr is paramount !!!"). Every step either tab took is here, and
// each tab asks for its own (`ReadOptions`):
//   the picture turned as the reader turned it (OCR tab: the buttons) → at most 3000 px → with the clean-up: the page
//   found and straightened (src/lib/pagecrop.ts: the Kindle finder, the Doc Scanner's network where its outline is not a
//   page's) → the text set upright and level (src/lib/upright.ts; not when turned by hand) → with the clean-up: (OCR tab)
//   light text on a dark ground turned dark on light, (Photo Dictionary) a screen's moiré blurred (Photo Dictionary: "Photo of a screen"), the document
//   clean-up (imgproc docEnhance), a watermark taken out (p_clear_wash), ruled lines and list marks cleared (p_clear_marks: the owner — "no need to keep
//   bullets and indentation in the text;.. but the ocr should not get confused by them") → read → a page found that
//   gave fewer than 25 words: the whole photo read too, the better kept → (OCR tab) a poor reading tried the three other
//   ways round on a smaller copy, a way that reads clearly better taken.
// The engines are passed in (`ReadEngines`): the tabs use imgproc's worker and Tesseract.js; scripts/measure-ocr.mjs and
// the unit suite run exactly this code on imgproc.wasm and Tesseract in Node.
import { imgproc, type Img, type ListMark } from '../wasm/imgproc';
import { textcore } from '../wasm/textcore';
import { recognize, POOR, type OcrLang, type OcrResult, type Layout } from './ocr';
import { paddleResult, cutInput, type PaddleLine } from './paddle';
import type { PaddleProgress } from './paddle-client';
import { straighten, type PageOps } from './pagecrop';
import { uprightByReading, score, ROT, type TurnOps, type SecondReader } from './upright';
import { analyse, renderPage, focalFrom35, FIT_SIZE } from './bookflat';
import type { BookFit, BookPage } from '../wasm/imgproc';

/** What imgproc's p_clear_marks did (src/wasm/imgproc.ts clearMarks). */
type Cleared = { img: Img; lines: number; inner: number; marks: number; columns: number; xh?: number; list?: ListMark[]; labels?: number };
/** imgproc's operations the reading uses — the worker's in the tabs, the module's in Node. */
export interface ReadOps extends PageOps, TurnOps {
  histogram(img: Img): Uint32Array | Promise<Uint32Array>;
  invert(img: Img): Img | Promise<Img>;
  blur(img: Img, sigma: number): Img | Promise<Img>;
  docEnhance(img: Img, mode: 0 | 1 | 2): Img | Promise<Img>;
  clearMarks(img: Img, what: number): Cleared | Promise<Cleared>;
  /** A watermark washed over the page taken out (p_clear_wash): its broad strokes of a second, lighter level of ink. */
  clearWash?(img: Img): { img: Img; painted: number } | Promise<{ img: Img; painted: number }>;
  /** The Book Page Flattener (p_book_fit, p_book_render — wasm/imgproc/flatten.c): the pages of a photo of an open book
   *  fitted, and drawn flat (`book`). Absent: the step is left out. */
  bookFit?(img: Img, mode: 0 | 1 | 2, focal?: number): BookFit | Promise<BookFit>;
  bookRender?(img: Img, page: BookPage, w: number, h: number, fill?: number): Img | Promise<Img>;
}
export interface ReadEngines {
  ops: ReadOps;
  /** Tesseract: the picture read in the language(s) given, laid out as a page or as one block (src/lib/ocr.ts). */
  read(img: Img, lang: OcrLang, onProgress: ((p: number, status: string) => void) | undefined, layout: Layout): Promise<OcrResult>;
  /** PaddleOCR, the second reader for soft photos (src/lib/paddle.ts in src/workers/paddle.worker.ts): the lines of a
   *  picture (null: ended because `stale()` said so). */
  paddle?(img: Img, progress?: (p: PaddleProgress) => void, stale?: () => boolean, line?: boolean): Promise<PaddleLine[] | null>;
  /** textcore's XY-cut: the reading order of boxes (PaddleOCR's lines on a page of columns). */
  xycut?(boxes: number[][], gx: number, gy: number): Promise<number[]> | number[];
}
const op = <T>(name: string) => (...a: any[]) => imgproc(name as any, ...a) as Promise<T>;
export const browserEngines: ReadEngines = {
  ops: {
    resize: op('resize'), pageQuad: op('pageQuad'), flatShare: op('flatShare'), warp: op('warp'), quadSteps: op('quadSteps'), refineQuad: op('refineQuad'), quadText: op('quadText'), clearBorder: op('clearBorder'),
    // the Doc Scanner's network: its worker and ONNX Runtime are fetched the first time a photo needs them
    docCorners: async (small: Img) => (await import('./pagefind-client')).findPage((await imgproc('resizeArea', small, 224, 224)).data),
    textTurns: op('textTurns'), textLines: op('textLines'), orient: op('orient'), rotate: op('rotate'), crop: op('crop'), inkWindow: op('inkWindow'),
    histogram: op('histogram'), invert: op('invert'), blur: op('blur'), docEnhance: op('docEnhance'), clearMarks: op('clearMarks'), clearWash: op('clearWash'),
    bookFit: (img: Img, mode: 0 | 1 | 2, focal?: number) => imgproc('bookFit', img, mode, focal ?? 0), bookRender: op('bookRender'),
  } as ReadOps,
  read: (img, lang, onProgress, layout) => recognize(new ImageData(new Uint8ClampedArray(img.data), img.width, img.height), lang, onProgress, layout),
  // the worker and its 31.7 MB of models are fetched the first time a soft photo needs them
  paddle: (img, progress, stale, line) => import('./paddle-client').then((m) => m.paddleLines(img, progress, stale, line)),
  xycut: async (boxes, gx, gy) => (await textcore()).xycut(boxes, gx, gy).order,
};
/** How a page is read (to-do #18): Tesseract.js reads one block unless told — straight across a newsletter's two columns,
 *  "meaning helmsman or pilot. K8s as an Note. The TTS Handbook documents the". A page whose text stands in columns
 *  (imgproc counts the gutters: p_clear_marks) is read as a page — Tesseract's layout analysis finds the columns and
 *  reads each on its own; any other as one block, which reads a soft photo, a form and a table's rows better (measured:
 *  scripts/measure-ocr.mjs). The quick readings that decide which way up a page stands read one block: text lying
 *  sideways is garbage there (laid out as a page, Tesseract turns sideways lines by itself and a sideways copy can read as
 *  well as the upright one). */
export const layoutFor = (columns: number): Layout => (columns >= 2 ? 'page' : 'block');
export const GLANCE_LAYOUT: Layout = 'block';

export interface ReadOptions {
  lang: OcrLang;
  /** The clean-up of a photographed page (the OCR tab's switch; always on in the Photo Dictionary): the page found and
   *  straightened, the document clean-up, ruled lines and list marks cleared. Off: the picture is read as it is. */
  clean: boolean;
  /** The page found and straightened, and a book's pages drawn flat, as part of the clean-up (default: on). Off — Make PDF
   *  Searchable: a scanned page's words must keep their places on the page as it is (the rest of the clean-up stays). */
  straighten?: boolean;
  /** A photo of a screen (Kindle, phone, monitor): its moiré blurred first (the Photo Dictionary's switch). */
  screen?: boolean;
  /** A dark picture (light text on a dark ground: a screenshot in dark mode, chalk on a board) turned dark on light
   *  before the clean-up — the OCR tab. The Photo Dictionary never did: a whole photo of a Kindle in its black body on a
   *  dark desk is as dark, and turned over it would not read. */
  invertDark?: boolean;
  /** Set the text upright and level first (off once the reader has turned the picture by hand). */
  auto: boolean;
  /** Quarter turns to the right the reader gave the picture (the OCR tab's buttons). */
  turns?: number;
  /** A poor reading tried the three other ways round (the OCR tab). */
  retryTurns?: boolean;
  /** An unsure reading of a page with rules, list marks or columns read again laid out the other way, the better kept
   *  (default: on). */
  again?: boolean;
  /** Tesseract's progress, for the main readings (not the quick ones that decide which way up). */
  onProgress?: (p: number, status: string) => void;
  /** Told when the poor reading is tried the other ways round. */
  onRetry?: () => void;
  /** A newer picture or the tab left: the reading stops (null). */
  stale?: () => boolean;
  /** A soft photo (Tesseract's reading unsure: `soft`) read by PaddleOCR too, the better reading kept (default: on). */
  second?: boolean;
  /** Told when PaddleOCR reads the photo again (null), and how far it has come (its models fetched, its lines read). */
  onSecond?: (p: PaddleProgress | null) => void;
  /** A photo of an open book flattened before it is read (`bookPages`): 'auto' when the flattener's fit finds a book's
   *  pages; 'always' — any page whose lines of print it finds — and 'never' are for measuring (scripts/measure-ocr.mjs).
   *  Not given: BOOK_DEFAULT. */
  flatten?: 'auto' | 'always' | 'never';
  /** The lens that took the photo, as on 35 mm film, where its EXIF says (FocalLengthIn35mmFilm — a phone writes it): the
   *  book step's camera. Not given: a phone's main camera. */
  f35?: number;
  /** Tesseract's layout for the main readings. Not given: by the columns found (`layoutFor`). 'both': read as one block and as
   *  a page, the reading with the better score kept — for a few lines of mixed sizes (the camera helpers: a visiting card, a
   *  router's label): read as one uniform block Tesseract dropped a card's name set larger than the rest, laid out as a page
   *  it read nothing of a label with a QR code on it and misread a receipt's total. */
  layout?: Layout | 'both';
  /** A photo of a small thing — a visiting card, a router's label, a receipt (the camera helpers): a page found that gave fewer
   *  than FEW words is still the thing, and the whole photo read too is kept only when it has clearly more words read surely
   *  (`sure`), not when it gives more words — a desk's grain read as letters gave more. */
  small?: boolean;
}
export interface PageReading {
  r: OcrResult;
  /** the picture as it was read (the words' boxes are on it) */
  img: Img;
  /** the same picture before the clean-up: the page straightened, set upright and level (the words' boxes fit it too) */
  pre: Img;
  /** the picture to show in place of the photo (the page straightened, levelled, turned) — null: the photo as it is */
  shown: Img | null;
  /** the page was found and straightened (and how) */
  page: boolean;
  by?: 'outline' | 'network';
  /** a photo of an open book: its pages (1 or 2) drawn flat, the curve near the spine taken out, and read (a spread's
   *  two pages one above the other, the left one first); 0: not a book */
  book: number;
  /** what was done to set the text upright */
  up: { turns: number; slant: number };
  /** the poor reading's retry: the quarter turns to the right (from the photo as given) that read clearly better; null:
   *  not turned */
  turned: number | null;
  /** what the clean-up cleared: pixels of ruled lines (`inner`: of those inside the page, not along its edges), list marks,
   *  pixels of a watermark; `labels`: a list's labels it kept where a mark would have been cleared (a soft "a.", "ii.") —
   *  they count with the marks wherever the marks tell of a list (`listSigns`) */
  cleared: { lines: number; inner: number; marks: number; wash: number; labels?: number };
  /** the list marks cleared — where each stood on the picture read and what it was (the OCR tab puts them back at the
   *  start of their lines: src/lib/listtext.ts, to-do #31) — and the letters' x-height there (0: not measured) */
  listMarks: ListMark[];
  xh: number;
  /** the columns of text found (2 and more: read as a page) */
  columns: number;
  /** how the reading kept was laid out */
  layout: Layout;
  /** the reader whose text was kept: Tesseract, or PaddleOCR (the photo was soft and PaddleOCR read it better) */
  engine: 'tesseract' | 'paddle';
  /** PaddleOCR read the photo too (it was soft); `secondError`: it could not (its models not fetched …) */
  second: boolean;
  secondError?: string;
}

/** Light text on a dark ground (a screenshot in dark mode, chalk on a board, a Kindle in dark mode): the clean-up expects
 *  dark text on paper. `luma`: the histogram's luma part (256 counts). */
export const isDark = (luma: ArrayLike<number>) => {
  let n = 0, sum = 0;
  for (let v = 0; v < 256; v++) { n += luma[v]; sum += v * luma[v]; }
  return n > 0 && sum / n < 110;
};
/**
 * The book step (potentials #96: the Book Page Flattener as a step of the OCR tab and the Photo Dictionary — "the OCR tab and
 * the Photo Dictionary then read printed books as well as a Kindle page"). A photo of an open book: the flattener's fit
 * (wasm/imgproc/flatten.c — the text lines found, a curled sheet and the camera fitted to them) on a copy of at most
 * FIT_SIZE px finds its pages, and each is drawn flat from the photo at the photo's resolution; a spread's two pages are read
 * one above the other, the left one first (one block of text, in order).
 */
/** How far a page of the fit bends: the largest gap between the paper's curve and its chord across the page, in page widths
 *  (the sheet's height z is a cubic of X with end slopes α = rec[6], β = rec[7], each held within ±0.5; the page spans X0 =
 *  rec[24] … X1 = rec[25]). */
export function bendOf(rec: ArrayLike<number>): number {
  const a = Math.max(-0.5, Math.min(0.5, rec[6])), b = Math.max(-0.5, Math.min(0.5, rec[7])), X0 = rec[24], X1 = rec[25];
  if (!(X1 > X0)) return 0;
  const Z = (X: number) => (((a + b) * X + (-2 * a - b)) * X + a) * X, z0 = Z(X0), z1 = Z(X1);
  let m = 0;
  for (let i = 1; i < 64; i++) { const t = i / 64, X = X0 + (X1 - X0) * t; m = Math.max(m, Math.abs(Z(X) - (z0 + (z1 - z0) * t))); }
  return m / (X1 - X0);
}
/** samples per line and the fit's error (normalised px) a book's page must have: lines of print, well fitted */
const BOOK_SAMPLES = 8, BOOK_RMS = 3;
/** One page drawn flat is kept when its reading scores (upright.ts score: words read surely) more than this many times the
 *  usual path's. */
export const BOOK_BY = 1.05;
/** The book step's setting when a tab does not choose one (measured on every photo set, 27 Nov 2026 — no photo reads worse:
 *  CLAUDE.md §3 OCR, "Books"). */
export const BOOK_DEFAULT: 'auto' | 'never' = 'auto';
/** A fit of a book's pages (`flatten` 'auto'). Measured (the fit of every photo of the sets of scripts/measure-ocr.mjs): a
 *  book's page bends by 1.2 – 9 % of its width, a flat page by 0.05 – 1.1 % — and a page under a strong watermark by up to
 *  4.6 % (its big diagonal letters bend the lines found: such a single page is read both ways, BOOK_BY). No flat photo
 *  gave the fit two pages. */
export const BOOK = { bend: 0.012, spans: 15, rms: 1.6 };
export function isBook(fit: Pick<BookFit, 'pages' | 'spans'>, mode: 'auto' | 'always'): boolean {
  if (!fit.pages.length || !fit.spans) return false;
  const samples = fit.pages.reduce((n, p) => n + p.samples, 0), rms = Math.max(...fit.pages.map((p) => p.rms));
  if (samples / fit.spans < BOOK_SAMPLES || rms >= BOOK_RMS) return false; // pieces that are no lines of print
  if (mode === 'always') return true;
  if (fit.pages.length === 2) return true; // a spread: the gutter between two pages of lines
  const p = fit.pages[0];
  return bendOf(p.rec) >= BOOK.bend && p.spans >= BOOK.spans && p.rms <= BOOK.rms;
}
/** Pages drawn flat, one above the other with a white gap, the first on top (a spread's left page). */
export function stackPages(pages: Img[], gap: number): Img {
  if (pages.length === 1) return pages[0];
  const width = Math.max(...pages.map((p) => p.width)), height = pages.reduce((n, p) => n + p.height, 0) + gap * (pages.length - 1);
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  let y0 = 0;
  for (const p of pages) {
    for (let y = 0; y < p.height; y++) data.set(p.data.subarray(y * p.width * 4, (y + 1) * p.width * 4), ((y0 + y) * width) * 4);
    y0 += p.height + gap;
  }
  return { width, height, data };
}
/** `f35`: the lens as on 35 mm film, where the photo's EXIF says it (0: a phone's main camera is taken) — a zoomed photo
 *  flattened as the main camera's comes out skewed (docs/WASM-AUDIT.md 179). */
async function bookPages(img: Img, ops: ReadOps, mode: 'auto' | 'always', f35 = 0): Promise<{ img: Img; pages: number } | null> {
  if (!ops.bookFit || !ops.bookRender) return null;
  const s = Math.max(img.width, img.height), k = Math.min(1, FIT_SIZE / s);
  const small = k < 1 ? await ops.resize(img, Math.max(1, Math.round(img.width * k)), Math.max(1, Math.round(img.height * k))) : img;
  const book = { bookFit: ops.bookFit, bookRender: ops.bookRender, orient: ops.orient };
  const a = await analyse(small, 'auto', book, 0, false, focalFrom35(f35 >= 8 && f35 <= 800 ? f35 : 0, img.width, img.height));
  if (!isBook(a.fit, mode)) return null;
  const from = a.turns ? await ops.orient(img, ROT[a.turns]) : img;
  const pages: Img[] = [];
  for (const pg of a.fit.pages) pages.push(await renderPage(from, pg, MAX_SIDE, book));
  return { img: stackPages(pages, Math.max(32, Math.round(0.03 * Math.max(...pages.map((p) => p.width))))), pages: pages.length };
}
/** Tesseract reads x-heights of 20 – 30 px best: a photo above this many pixels a side is made smaller first. */
export const MAX_SIDE = 3000;
/** A page found that gives fewer words than this was not the page: the whole photo is read too. */
export const FEW = 25;
/** A page with a structure — a table's or a form's rules, a list's marks, columns — read less surely than this
 *  (Tesseract's mean confidence) is read again laid out the other way — one block ⇄ a page — and the one that reads more
 *  words surely is kept (`score`, by at least AGAIN_BY): on a soft photo Tesseract laid out as one block can lose a whole
 *  line (a form's title, a table's row) that its layout analysis reads, and the other way round. Measured on the photos of
 *  scripts/measure-ocr.mjs: it read 4 document photos better, none worse — and never changed a page of plain text (a
 *  Kindle's), which is read once (a second reading costs a phone seconds). Sharp photos read at 87 – 95 %. */
export const AGAIN = 85, AGAIN_BY = 1.03;
/** The words of two letters and more read surely (confidence 80 and up): a small thing's reading against the whole photo's —
 *  a desk's grain read as letters adds words, at low confidence. */
export const sure = (r: OcrResult) => r.words.filter((w) => w.conf >= 80 && /\p{L}.*\p{L}/u.test(w.text)).length;

/** PaddleOCR, the second reader for soft photos (owner, 26 Nov 2026: "Ok use PaddleOCR fallback for soft photos"; the
 *  rule measured on the photos of scripts/measure-ocr.mjs and checked on a second set made afresh — CLAUDE.md §3 OCR,
 *  "The second reader"):
 *  - a reading less sure than SOFT (Tesseract's mean confidence) is read by PaddleOCR too — the page Tesseract read, as
 *    it stands or cleaned up (secondPicture);
 *  - the reading kept is the one with more words read right as its reader's confidences say (`expectedRight`): each
 *    reader's confidences mean something else — Tesseract's words at 95 are right 97 times in 100, PaddleOCR's at 99.9
 *    only 91 (it is sure of words that are not there, a tiled watermark's) — so each word of three letters and more
 *    counts the share of words its reader gets right at its confidence (RIGHT: measured, made monotone). */
export const SECOND_ON = true;
/** A page whose clean-up cleared at least this many list marks is given to PaddleOCR cleaned (see secondPicture). */
export const SECOND_MARKS = 2;
/** Which picture PaddleOCR reads: the page as it stands (straightened, set upright and level — `pre`), or as Tesseract
 *  read it, cleaned up (`img`) when the clean-up cleared list marks (SECOND_MARKS or more: bullets, check boxes — and
 *  with them a form's or a table's rules) or turned a dark page over. The clean-up is made for Tesseract: on a Kindle's
 *  grey e-ink it cost PaddleOCR up to 10 points a photo (6 of 7 soft Kindle photos read better as they stood), while on
 *  formatted documents the marks and rules it clears are what PaddleOCR misread (a memo 51 → 77 %, a report 33 → 46 %).
 *  Measured on both sets of photos: either picture alone did worse than the choice. */
export const secondPicture = (p: { cleared: { marks: number; labels?: number }; inverted?: boolean }): 'pre' | 'img' => (p.inverted || listSigns(p.cleared) >= SECOND_MARKS ? 'img' : 'pre');
/** The signs of a list the clean-up saw at the lines' starts: the marks it cleared and the labels it kept where a mark
 *  would have been cleared (to-do #31: a soft "a." or "ii." is a label, kept — it tells of a list as a cleared one did). */
export const listSigns = (c: { marks: number; labels?: number }): number => c.marks + (c.labels ?? 0);
export const SOFT = 88;
export const soft = (r: OcrResult) => r.confidence < SOFT;
/** the confidences' bins (from … to the next) and the share of words of three letters and more read right in each */
export const CONF_EDGES = [0, 20, 40, 50, 60, 70, 80, 85, 90, 93, 95, 97, 98, 99, 99.5, 99.9];
export const RIGHT = {
  tesseract: [0.057, 0.136, 0.31, 0.517, 0.688, 0.835, 0.869, 0.903, 0.911, 0.955, 0.972, 0.972, 0.972, 0.972, 0.972, 0.972],
  paddle: [0.042, 0.042, 0.061, 0.061, 0.171, 0.298, 0.477, 0.604, 0.649, 0.788, 0.845, 0.856, 0.9, 0.907, 0.907, 0.907],
};
/** The words of a reading as the measuring counts them (letters, digits, apostrophes; case left aside) — each with the
 *  confidence of the word it came from. */
const TOKENS = /[\p{L}\p{N}']+/gu;
export function expectedRight(r: { words: ArrayLike<{ text: string; conf: number }> }, table: number[]): number {
  let s = 0;
  for (const w of Array.from(r.words)) {
    const c = Math.max(0, Math.min(100, w.conf));
    let b = 0; while (b + 1 < CONF_EDGES.length && c >= CONF_EDGES[b + 1]) b++;
    for (const t of w.text.normalize('NFC').replace(/[’‘]/g, "'").match(TOKENS) || []) if (t.replace(/^'+|'+$/g, '').length >= 3) s += table[b];
  }
  return s;
}
export const secondBetter = (paddle: Pick<OcrResult, 'words'>, tess: Pick<OcrResult, 'words'>) => expectedRight(paddle, RIGHT.paddle) > expectedRight(tess, RIGHT.tesseract);

/** PaddleOCR's confidences run higher than Tesseract's (its characters' probabilities against a word's certainty): its
 *  reading reads poorly below PADDLE_POOR (measured: every one below it had most of its words wrong, as Tesseract's
 *  below POOR), and a word of it is unsure below PADDLE_UNSURE (its words there are right less than 6 times in 10, as
 *  Tesseract's below 60). */
export const PADDLE_POOR = 85, PADDLE_UNSURE = 85;
/** A reading that reads poorly: both tabs say a sharper photo would read better. */
export const readsPoorly = (res: Pick<PageReading, 'r' | 'engine'>) => res.r.confidence < (res.engine === 'paddle' ? PADDLE_POOR : POOR);
/** A word its reader is unsure of (the OCR tab marks it on the picture). */
export const unsureWord = (conf: number, engine: PageReading['engine']) => conf < (engine === 'paddle' ? PADDLE_UNSURE : 60);
/** What the second reader is doing, in words (both tabs' progress line): null = starting. */
export function secondWords(q: PaddleProgress | null): { p: number | null; text: string } {
  if (!q) return { p: null, text: 'The photo is soft — reading it again with PaddleOCR, the second reader…' };
  const mb = (n: number) => (n / 1e6).toFixed(1);
  if (q.phase === 'fetch') return { p: q.total ? q.done / q.total : null, text: `Fetching PaddleOCR, the second reader (${mb(q.done)} of ${mb(q.total)} MB, once a visit)…` };
  if (q.phase === 'upright') return { p: null, text: 'The photo is soft — PaddleOCR is finding which way up the text stands…' };
  return { p: q.total ? q.done / q.total : null, text: `PaddleOCR is reading the soft photo: line ${Math.min(q.done + 1, Math.max(1, q.total))} of ${q.total}…` };
}

export async function readPage(photo: Img, o: ReadOptions, eng: ReadEngines = browserEngines): Promise<PageReading | null> {
  const { ops } = eng, live = () => !o.stale?.();
  const lay = (columns: number): Layout => (o.layout && o.layout !== 'both' ? o.layout : layoutFor(columns));
  const cap = async (im: Img, L: number) => { const s = Math.max(im.width, im.height); return s > L ? ops.resize(im, Math.round((im.width * L) / s), Math.round((im.height * L) / s)) : im; };
  /** the clean-up for reading; `final`: the picture read in full — ruled lines and list marks cleared too */
  const enhance = async (im: Img, final: boolean) => {
    if (!o.clean) return { img: im, lines: 0, inner: 0, marks: 0, labels: 0, wash: 0, columns: 1, inverted: false, list: [] as ListMark[], xh: 0 };
    let x = im, inverted = false;
    if (o.invertDark && isDark((await ops.histogram(x)).subarray(768, 1024))) { x = await ops.invert(x); inverted = true; }
    if (o.screen) x = await ops.blur(x, 1.1);
    x = await ops.docEnhance(x, 1);
    if (!final) return { img: x, lines: 0, inner: 0, marks: 0, labels: 0, wash: 0, columns: 1, inverted, list: [] as ListMark[], xh: 0 };
    // a watermark washed over the page (a second, lighter level of ink in broad strokes): laid out as a page, Tesseract
    // took the text under CONFIDENTIAL's big letters for a picture and left a paragraph out
    const wsh = ops.clearWash ? await ops.clearWash(x) : null;
    if (wsh) x = wsh.img;
    const c = await ops.clearMarks(x, 7); // the lines, the marks, and the columns counted
    return { img: c.img, lines: c.lines, inner: c.inner, marks: c.marks, labels: c.labels ?? 0, wash: wsh?.painted ?? 0, columns: c.columns, inverted, list: c.list ?? [], xh: c.xh ?? 0 };
  };
  /** a quick reading, to decide which way up the text stands (the clean-up without clearing marks; no progress shown) */
  const glance = async (im: Img) => eng.read((await enhance(im, false)).img, o.lang, undefined, GLANCE_LAYOUT);
  /** the second reader of the quick readings' windows, where every way round reads unsurely (a soft photo: src/lib/upright.ts
   *  UNSURE) — the windows as they stand, and only the lines it reads across them: a line it finds running up or down it turns
   *  and reads, so a window lying sideways read as well as the one set upright (the document set's checklist: 145 against 157) */
  const upSecond: SecondReader | undefined = (o.second ?? SECOND_ON) && eng.paddle ? {
    read: async (im) => {
      const lines = await eng.paddle!(im, (q) => { if (live()) o.onSecond?.(q.phase === 'fetch' ? q : { ...q, phase: 'upright' }); }, () => !live());
      return lines && live() ? paddleResult(lines.filter((l) => !l.tall)) : null;
    },
    score: (r) => expectedRight(r, RIGHT.paddle),
  } : undefined;
  /** `straight`: 'book' — a photo of an open book's pages drawn flat, else the page found and straightened; 'page' — the
   *  page found and straightened; false — the photo as it is */
  const prepare = async (from: Img, t: number, straight: 'book' | 'page' | false, auto: boolean) => {
    let img = await cap(t ? await ops.orient(from, ROT[t]) : from, MAX_SIDE), page = false, by: PageReading['by'], book = 0;
    if (o.clean && straight && o.straighten !== false) {
      const mode = o.flatten ?? BOOK_DEFAULT;
      const flat = straight === 'book' && mode !== 'never' ? await bookPages(img, ops, mode, o.f35).catch(() => null) : null;
      if (flat) { img = flat.img; page = true; book = flat.pages; }
      else {
        const s = await straighten(img, ops).catch(() => null); // no page: the photo as it is
        if (s?.found) { img = s.img; page = true; by = s.by; }
      }
    }
    let up = { turns: 0, slant: 0 };
    if (auto) {
      const u = await uprightByReading(img, glance, ops, upSecond).catch(() => null);
      if (u && (u.turns || u.slant)) { img = u.img; up = { turns: u.turns, slant: u.slant }; }
    }
    const shown = page || up.turns || up.slant ? img : null;
    const e = await enhance(img, true);
    return { img: e.img, pre: img, shown, page, by, book, up, cleared: { lines: e.lines, inner: e.inner, marks: e.marks, labels: e.labels, wash: e.wash }, inverted: e.inverted, columns: e.columns, listMarks: e.list, xh: e.xh };
  };
  const t0 = ((o.turns ?? 0) % 4 + 4) % 4;
  let p = await prepare(photo, t0, 'book', o.auto);
  if (!live()) return null;
  let r = await eng.read(p.img, o.lang, o.onProgress, lay(p.columns));
  if (!live()) return null;
  // one page drawn flat — a page curled near the spine, or a flat page whose fit a strong watermark bent (its big diagonal
  // letters bend the lines it finds: measured, flattened such a page read 5 % of its words instead of 100 %): the page
  // found the usual way is read too, and the flat page kept only when it reads clearly better (BOOK_BY). A spread's two
  // flat pages (no flat photo of the measured sets gave the flattener two pages) are kept when they read surely; read
  // unsurely (a soft close-up taken with a zoom lens: 13 % of its words instead of 32 %), the usual way is read too and the
  // better kept — on a tie the flat pages, whose words stand in order (the confidences do not see the order)
  let usual: { p: typeof p; r: OcrResult; layout: Layout } | null = null;
  if (p.book && (o.flatten ?? BOOK_DEFAULT) === 'auto' && (p.book === 1 || soft(r))) {
    const w = await prepare(photo, t0, 'page', o.auto);
    if (!live()) return null;
    const r2 = await eng.read(w.img, o.lang, o.onProgress, lay(w.columns));
    if (!live()) return null;
    if (p.book === 2) usual = { p: w, r: r2, layout: lay(w.columns) }; // decided after the second reader (below)
    else if (!(score(r) > score(r2) * BOOK_BY)) { r = r2; p = w; }
  } else if (p.book && r.words.length < FEW) {
    // a book's pages drawn flat that gave little (it was no book): the page found the usual way is read too, the better kept
    const w = await prepare(photo, t0, 'page', o.auto);
    if (!live()) return null;
    const r2 = await eng.read(w.img, o.lang, o.onProgress, lay(w.columns));
    if (!live()) return null;
    if (r2.words.length > r.words.length) { r = r2; p = w; }
  }
  // a page found that gave little (it was not the page): the whole photo is read too, and the better reading kept
  if (p.page && !p.book && r.words.length < FEW) {
    const w = await prepare(photo, t0, false, o.auto);
    if (!live()) return null;
    const r2 = await eng.read(w.img, o.lang, o.onProgress, lay(w.columns));
    if (!live()) return null;
    if (o.small ? sure(r2) > sure(r) * AGAIN_BY + 1 : r2.words.length > r.words.length) { r = r2; p = w; }
  }
  let layout = lay(p.columns);
  if ((o.again ?? true) && (o.layout === 'both' || (r.confidence < AGAIN && (p.cleared.inner > 0 || listSigns(p.cleared) > 0 || p.columns >= 2)))) {
    const other: Layout = layout === 'block' ? 'page' : 'block', r2 = await eng.read(p.img, o.lang, o.onProgress, other);
    if (!live()) return null;
    if (score(r2) > score(r) * AGAIN_BY) { r = r2; layout = other; }
  }
  let turned: number | null = null;
  if (o.retryTurns && r.confidence < POOR) {
    // sideways or upside down after all? A smaller copy read each other way round; a way that reads clearly better is taken
    o.onRetry?.();
    const small = await cap(photo, 1200), cur = (t0 + p.up.turns) % 4;
    let best = { t: cur, conf: r.confidence };
    for (const k of [1, 3, 2]) {
      const tt = (cur + k) % 4, q = await eng.read((await prepare(small, tt, 'page', false)).img, o.lang, undefined, GLANCE_LAYOUT);
      if (!live()) return null;
      if (q.confidence > best.conf) best = { t: tt, conf: q.confidence };
    }
    if (best.t !== cur && best.conf >= POOR && best.conf >= r.confidence + 20) {
      p = await prepare(photo, best.t, 'page', false);
      if (!live()) return null;
      r = await eng.read(p.img, o.lang, o.onProgress, (layout = lay(p.columns)));
      if (!live()) return null;
      turned = best.t; usual = null;
    }
  }
  // a soft photo: PaddleOCR reads the page too (the page as Tesseract read it), and the reading with more words read
  // surely is kept (owner, 26 Nov 2026: "Ok use PaddleOCR fallback for soft photos")
  let second = false, secondError: string | undefined;
  const final = async (pp: typeof p, rr: OcrResult): Promise<{ r: OcrResult; engine: PageReading['engine'] } | null> => {
    if (!((o.second ?? SECOND_ON) && eng.paddle && soft(rr))) return { r: rr, engine: 'tesseract' };
    second = true;
    o.onSecond?.(null);
    const pic = secondPicture(pp) === 'pre' ? pp.pre : pp.img;
    const lines = await eng.paddle(pic, (q) => { if (live()) o.onSecond?.(q); }, () => !live()).catch((e) => { secondError = String((e as Error)?.message ?? e); return null; });
    if (!live()) return null;
    if (lines?.length) {
      let order: number[] | undefined;
      if (pp.columns >= 2 && lines.length > 1 && eng.xycut) { const c = cutInput(lines); order = await eng.xycut(c.boxes, c.gx, c.gy); }
      const r2 = paddleResult(lines, { order });
      if (secondBetter(r2, rr)) return { r: r2, engine: 'paddle' };
    }
    return { r: rr, engine: 'tesseract' };
  };
  let f = await final(p, r);
  if (!f) return null;
  // a spread read unsurely (a soft close-up: measured, flattened such a photo read 13 % of its words where the usual
  // path read 32 % — and another 56 % where the usual path read 31 %): the usual path's reading has its second reader too,
  // and the reading with more words read right as each reader's confidences say is kept — on a tie the flat pages
  if (usual) {
    const u = await final(usual.p, usual.r);
    if (!u) return null;
    if (expectedRight(u.r, RIGHT[u.engine]) > expectedRight(f.r, RIGHT[f.engine])) { f = u; p = usual.p; layout = usual.layout; }
  }
  r = f.r;
  const engine = f.engine;
  return { r, img: p.img, pre: p.pre, shown: p.shown, page: p.page, by: p.by, book: p.book, up: p.up, turned, cleared: p.cleared, listMarks: p.listMarks, xh: p.xh, columns: p.columns, layout, engine, second, secondError };
}
