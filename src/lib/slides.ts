// Lecture Video → Slides (potentials #85; owner, 21 Nov 2026): a recorded class or webinar → each slide caught once, when it changes.
// The video is looked at twice a second; each frame looked at, made 512 px on its long side, is cut into cells of 8 px — a cell's mean
// brightness and its detail (imgproc.wasm's p_slide_sig). What changes on its own all through — a speaker's picture, a camera — is left
// out (`moving`), and so are black bars and a speaker's band along a side (`slideArea`); where the rest stands still is a slide, and
// where it changes a new one begins (`pieces`); a piece that only adds lines to the one before is a step of a slide that builds up, and
// a piece that looks like one seen before is that slide shown again (`slidesOf`); a slide's picture is the moment most like its own look
// — no pointer, no notification passing over it. The comparing is imgproc.wasm's; this is the bookkeeping round it. No DOM: the unit
// suite runs it in Node on the test videos' frames.

/** frames are looked at this big on their long side, cut into cells of CELL px */
export const SIZE = 512, CELL = 8;
/** a cell changed: its brightness moved by more than TL (of 255) or its detail by more than TD */
export const TL = 8, TD = 10;
/** two frames running with more than this share of the slide's cells changed: the slide changes between them (or is changing) */
export const EVENT = 0.01;
/** two looks with less than this share of their cells differing are one slide */
export const SAME = 0.01;
/** a frame this far from where its stretch began, and the next one too, begins a new piece — a slide drawn or written on slowly */
export const DRIFT = 0.02;
/** a piece of fewer frames is a transition (a fade, a slide flying in) */
export const MIN_RUN = 2;
/** a look that only adds to the one before — at least this share of the cells that changed gained detail on the slide's plain ground,
 *  hardly any lost it — is that slide built up a step */
export const BUILD = 0.75;
/** a look with detail in fewer than this share of the slide's cells is a blank screen, no slide */
export const BLANK = 0.003;
/** a stretch where the picture kept changing at least this long (s) is said: a video or a demonstration, not slides */
export const BUSY = 10;
/** a camera — the lecture cutting away to the speaker, a film: WILD_RUN pairs of frames running and more, each with over WILD of the
 *  whole picture changed */
export const WILD = 0.3, WILD_RUN = 3;

/** a video is read at most this long (s) */
export const MAX_SECONDS = 4 * 3600;
/** the seconds between frames looked at: twice a second up to an hour, once a second beyond */
export const stepOf = (duration: number): number => (duration <= 3600 ? 0.5 : 1);
/** the times to look at — the middle of each step — up to MAX_SECONDS */
export function lookTimes(duration: number, step = stepOf(duration)): number[] {
  const out: number[] = [];
  for (let i = 0; (i + 0.5) * step < Math.min(duration, MAX_SECONDS); i++) out.push((i + 0.5) * step);
  return out;
}

export interface Look { luma: Uint8Array; detail: Uint8Array }
export interface Box { x0: number; y0: number; x1: number; y1: number }
/** imgproc.wasm's slide functions (bindImgproc's) */
export interface Engine {
  slidePairs(L: Uint8Array, D: Uint8Array, k: number, n: number, skip: Uint8Array | null, tl: number, td: number): { out: Int32Array; all: Int32Array; run: Int32Array };
  slideDist(L: Uint8Array, D: Uint8Array, k: number, n: number, ref: Look, skip: Uint8Array | null, tl: number, td: number): Int32Array;
  slideRank(sigs: Uint8Array, k: number, n: number, need: number): Uint8Array;
  slideMoving(all: Int32Array, run: Int32Array, gw: number, gh: number, P: number): { mask: Uint8Array; marked: number };
  slideArea(maxL: Uint8Array, maxD: Uint8Array, moving: Uint8Array, gw: number, gh: number): Box | null;
  slideCmp(a: Look, b: Look, skip: Uint8Array | null, tl: number, td: number): { changed: number; gained: number; lost: number; seen: number };
}

/** The frames looked at, one after another: their times and their signatures (L: brightness, D: detail — k × n bytes, frame by frame) */
export class Samples {
  readonly n: number;
  t: number[] = [];
  k = 0;
  L: Uint8Array;
  D: Uint8Array;
  constructor(readonly gw: number, readonly gh: number, room = 256) {
    this.n = gw * gh;
    this.L = new Uint8Array(room * this.n); this.D = new Uint8Array(room * this.n);
  }
  add(t: number, look: Look): void {
    const n = this.n;
    if ((this.k + 1) * n > this.L.length) {
      const L = new Uint8Array(this.L.length * 2), D = new Uint8Array(this.D.length * 2);
      L.set(this.L); D.set(this.D); this.L = L; this.D = D;
    }
    this.L.set(look.luma, this.k * n); this.D.set(look.detail, this.k * n);
    this.t.push(t); this.k++;
  }
  /** frames a … b (inclusive): their signatures as views */
  range(a: number, b: number): { L: Uint8Array; D: Uint8Array; k: number } {
    const n = this.n;
    return { L: this.L.subarray(a * n, (b + 1) * n), D: this.D.subarray(a * n, (b + 1) * n), k: b - a + 1 };
  }
  look(j: number): Look { const n = this.n; return { luma: this.L.subarray(j * n, (j + 1) * n), detail: this.D.subarray(j * n, (j + 1) * n) }; }
}

/** a stretch of frames a … b that show one look */
export interface Piece { a: number; b: number; look: Look }
export interface Slide {
  /** the pieces that show it, in time (its build steps, and where it is shown again) */
  pieces: number[];
  /** the piece whose look it is: its last build step */
  show: number;
  /** build steps folded into it (0: none) */
  steps: number;
  /** the frame that shows it best */
  best: number;
  /** when it is on the screen (s): from – to, in time */
  shown: Array<[number, number]>;
}
export interface Analysis {
  /** cells: 1 changing on their own all through (or the rest of a speaker's box), 2 round them */
  moving: Uint8Array;
  /** where the slides are (cells), null when there is nothing there */
  area: Box | null;
  /** cells left out of the comparing: moving, or outside the area */
  skip: Uint8Array;
  pieces: Piece[];
  slides: Slide[];
  /** stretches (s) where the picture kept changing at least BUSY s: a video or a demonstration */
  busy: Array<[number, number]>;
  /** why no slide was found, when none was */
  none?: string;
}

/** the median of frames a … b of `s` */
function medianOf(s: Samples, a: number, b: number, e: Engine): Look {
  const r = s.range(a, b), need = (r.k + 1) >> 1;
  return { luma: e.slideRank(r.L, r.k, s.n, need), detail: e.slideRank(r.D, r.k, s.n, need) };
}

/** the share of the slide's cells that differ between two looks */
const differ = (a: Look, b: Look, skip: Uint8Array, e: Engine): number => {
  const r = e.slideCmp(a, b, skip, TL, TD);
  return r.seen ? r.changed / r.seen : 0;
};

/** b only adds to a: they differ, and what changed gained detail on a plain ground (a build's new line), next to nothing lost */
export function builds(a: Look, b: Look, skip: Uint8Array, e: Engine): boolean {
  const r = e.slideCmp(a, b, skip, TL, TD);
  return r.seen > 0 && r.changed / r.seen >= SAME && r.gained >= BUILD * r.changed && r.lost <= 0.05 * r.changed;
}

/** The slides of a video from its frames' signatures. `step`: the seconds between frames looked at (each stands for the time from half a
 *  step before it to half a step after); `end`: the video's length. */
export function analyse(s: Samples, e: Engine, o: { builds?: boolean; repeats?: boolean; step?: number; end?: number } = {}): Analysis {
  const { gw, gh, n, k } = s, step = o.step ?? 0.5, end = o.end ?? (k ? s.t[k - 1] + step / 2 : 0);
  const none = (why: string, moving: Uint8Array = new Uint8Array(n), area: Box | null = null): Analysis =>
    ({ moving, area, skip: new Uint8Array(n).fill(1), pieces: [], slides: [], busy: [], none: why });
  if (!k) return none('No frame of the video could be read.');
  // the camera's stretches — WILD_RUN pairs running and more with over WILD of the whole picture changed (the lecture cutting away to
  // the speaker, a film): left out of what is counted below, so that the slides' cells are not taken for a speaker's
  const whole = e.slidePairs(s.L, s.D, k, n, null, TL, TD).out;
  const calm: Array<[number, number]> = [];
  let from = 0;
  for (let j = 1; j < k;) {
    if (whole[j] <= WILD * n) { j++; continue; }
    let z = j;
    while (z < k && whole[z] > WILD * n) z++;
    if (z - j >= WILD_RUN) { if (j - 1 > from) calm.push([from, j - 1]); from = z - 1; }
    j = z;
  }
  if (k - 1 > from) calm.push([from, k - 1]);
  // what changes on its own all through, and where the slides are
  const all = new Int32Array(n), run = new Int32Array(n), maxL = new Uint8Array(n), maxD = new Uint8Array(n);
  let P = 0;
  for (const [a, b] of calm) {
    const r = s.range(a, b), c = e.slidePairs(r.L, r.D, r.k, n, null, TL, TD);
    const mL = e.slideRank(r.L, r.k, n, r.k), mD = e.slideRank(r.D, r.k, n, r.k);
    for (let i = 0; i < n; i++) {
      all[i] += c.all[i]; run[i] += c.run[i];
      if (mL[i] > maxL[i]) maxL[i] = mL[i];
      if (mD[i] > maxD[i]) maxD[i] = mD[i];
    }
    P += b - a;
  }
  const mv = e.slideMoving(all, run, gw, gh, P);
  const area = calm.length ? e.slideArea(maxL, maxD, mv.mask, gw, gh) : null;
  const film = 'The whole picture keeps changing — a camera or a film, not slides.';
  if (!area) return none(!calm.length || mv.marked > n / 2 ? film : 'The video is dark all through: there is nothing on it to read.', mv.mask);
  const skip = new Uint8Array(n);
  let seen = 0;
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
    const c = y * gw + x;
    if (mv.mask[c] || x < area.x0 || x >= area.x1 || y < area.y0 || y >= area.y1) skip[c] = 1; else seen++;
  }
  if (seen < 0.25 * n) return none(film, mv.mask, area);
  // where the slides change: frames running with more than EVENT of the cells changed
  const ch = e.slidePairs(s.L, s.D, k, n, skip, TL, TD).out;
  const runs: Array<[number, number]> = [];
  let a0 = 0;
  for (let j = 1; j < k; j++) if (ch[j] / seen >= EVENT) { runs.push([a0, j - 1]); a0 = j; }
  runs.push([a0, k - 1]);
  // each run split where it drifts away from how it began (a slide written on slowly); a run too short is a transition
  const spans: Array<[number, number]> = [];
  for (const [a, b] of runs) {
    if (b - a + 1 < MIN_RUN) continue;
    let p = a;
    while (p <= b) {
      const m = Math.min(3, b - p + 1), ref = medianOf(s, p, p + m - 1, e);
      const r = s.range(p, b), d = e.slideDist(r.L, r.D, r.k, n, ref, skip, TL, TD);
      let cut = -1;
      for (let j = m; j + MIN_RUN <= r.k; j++) if (d[j] / seen >= DRIFT && d[j + 1] / seen >= DRIFT) { cut = j; break; }
      if (cut < 0) { spans.push([p, b]); break; }
      spans.push([p, p + cut - 1]); p += cut;
    }
  }
  // pieces next to each other that look alike, with at most a moment between them (a flicker, a pointer's quick pass), are one; with
  // more between (the camera cutting away), the second is that slide shown again. A piece with next to no detail is a blank screen (black
  // between two parts, a white fade): no slide.
  const pieces: Piece[] = [], blank: Array<[number, number]> = [];
  for (const [a, b] of spans) {
    const look = medianOf(s, a, b, e), last = pieces[pieces.length - 1];
    let detailed = 0;
    for (let c = 0; c < n; c++) if (!skip[c] && look.detail[c] > TD) detailed++;
    if (detailed < BLANK * seen) { blank.push([a, b]); continue; }
    if (last && a - last.b <= MIN_RUN && differ(last.look, look, skip, e) < SAME) { last.b = b; last.look = medianOf(s, last.a, b, e); }
    else pieces.push({ a, b, look });
  }
  // stretches that kept changing (frames in no piece and no blank screen), at least BUSY s
  const busy: Array<[number, number]> = [];
  const held = new Uint8Array(k);
  for (const p of [...pieces, ...blank.map(([a, b]) => ({ a, b }))]) held.fill(1, p.a, p.b + 1);
  for (let j = 0; j < k;) {
    if (held[j]) { j++; continue; }
    let z = j;
    while (z < k && !held[z]) z++;
    const t0 = Math.max(0, s.t[j] - step / 2), t1 = Math.min(end, s.t[z - 1] + step / 2);
    if (t1 - t0 >= BUSY) busy.push([t0, t1]);
    j = z;
  }
  const slides = slidesOf(pieces, skip, e, { builds: o.builds ?? true, repeats: o.repeats ?? true });
  for (const sl of slides) {
    sl.best = bestOf(s, pieces, sl, skip, e);
    sl.shown = spansOf(s, pieces, sl.pieces, step, end);
  }
  return { moving: mv.mask, area, skip, pieces, slides, busy, ...(slides.length ? {} : { none: 'No slide stayed on the screen long enough to be caught.' }) };
}

/** The slides of the pieces, in the order they first appear: a piece that looks like a slide seen before is that slide shown again
 *  (`repeats`), a piece that only adds to the piece before is that slide built up a step (`builds`) — else a new slide. */
export function slidesOf(pieces: Piece[], skip: Uint8Array, e: Engine, o: { builds: boolean; repeats: boolean }): Slide[] {
  const slides: Slide[] = [], of = new Map<number, Slide>();
  pieces.forEach((p, i) => {
    if (o.repeats) {
      const again = slides.find((sl) => differ(pieces[sl.show].look, p.look, skip, e) < SAME);
      if (again) { again.pieces.push(i); of.set(i, again); return; }
    }
    const prev = i ? of.get(i - 1) : undefined;
    if (o.builds && prev && prev.show === i - 1 && builds(pieces[i - 1].look, p.look, skip, e)) {
      prev.pieces.push(i); prev.show = i; prev.steps++; of.set(i, prev); return;
    }
    const sl: Slide = { pieces: [i], show: i, steps: 0, best: p.a, shown: [] };
    slides.push(sl); of.set(i, sl);
  });
  return slides;
}

/** the frame that shows a slide best: of the frames of the pieces with its final look, the one most like that look (no pointer, no
 *  notification over it) — on a tie the later one */
function bestOf(s: Samples, pieces: Piece[], sl: Slide, skip: Uint8Array, e: Engine): number {
  const look = pieces[sl.show].look;
  let best = pieces[sl.show].a, fewest = Infinity;
  for (const i of sl.pieces) {
    const p = pieces[i];
    if (i !== sl.show && differ(p.look, look, skip, e) >= SAME) continue;   // a build step before it
    const r = s.range(p.a, p.b), d = e.slideDist(r.L, r.D, r.k, s.n, look, skip, TL, TD);
    for (let j = 0; j < r.k; j++) if (d[j] <= fewest) { fewest = d[j]; best = p.a + j; }
  }
  return best;
}

/** when the pieces are on the screen (s) — a frame looked at stands for the time from half a step before it to half a step after —, the
 *  ones running into each other joined */
function spansOf(s: Samples, pieces: Piece[], ids: number[], step: number, end: number): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (const i of [...ids].sort((x, y) => x - y)) {
    const p = pieces[i], t0 = Math.max(0, s.t[p.a] - step / 2), t1 = Math.min(end, s.t[p.b] + step / 2), last = out[out.length - 1];
    if (last && t0 - last[1] <= step) last[1] = Math.max(last[1], t1); else out.push([t0, t1]);
  }
  return out;
}

/** The area (cells) as a rectangle of the frame in pixels (the frame w × h; the frames were looked at sw × sh) */
export function areaPixels(a: Box, gw: number, gh: number, sw: number, sh: number, w: number, h: number): Box {
  const fx = (x: number) => (x >= gw ? 1 : (x * CELL) / sw), fy = (y: number) => (y >= gh ? 1 : (y * CELL) / sh);
  return { x0: Math.round(fx(a.x0) * w), y0: Math.round(fy(a.y0) * h), x1: Math.round(fx(a.x1) * w), y1: Math.round(fy(a.y1) * h) };
}
