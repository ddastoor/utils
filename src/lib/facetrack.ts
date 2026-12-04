// Video Face Blur (potentials #17): the faces found in a video's frames linked into tracks — one person moving through the video — and where
// each track's cover goes at any moment of it. No DOM: the unit suite runs it in Node.
//
// Faces are looked for in some frames (about 15 a second); between them a face's box is interpolated, and for a moment before a track's first
// sighting and after its last (a face coming into the frame, turning away, leaving) it is carried on along its move — measured over a quarter
// of a second, so that one box a little off does not throw it — and grown the longer it is carried: a privacy tool covers too much rather
// than too little. Boxes are fractions of the frame (0 – 1).

export interface Box { x: number; y: number; w: number; h: number }
export interface Det extends Box { score: number }
export interface Key { t: number; box: Box; score: number }
export interface Track { id: number; keys: Key[] }
export interface Cover { cx: number; cy: number; rx: number; ry: number }
export interface TrackOptions {
  /** frame width ÷ height: distances across and down compared in one unit */ aspect: number;
  /** a track not seen for this long (s) is ended; within it a face found again is the same face */ maxGap: number;
}
export interface SpanOptions {
  /** a face covered this long (s) before it was first seen, carried back along its first move */ lead: number;
  /** and this long after it was last seen */ trail: number;
  /** a gap in a track longer than this (s) is not bridged: the face is covered only `trail` after and `lead` before it */ maxGap: number;
  /** a face that comes in or goes out through the frame's edge (its box touching it) is covered this long before / after, carried along */
  edge: number;
}
export const SPAN: SpanOptions = { lead: 0.3, trail: 0.3, maxGap: 1, edge: 0.6 };
/** a box at the frame's edge (within 3 % of it) */
const atEdge = (b: Box) => b.x < 0.03 || b.y < 0.03 || b.x + b.w > 0.97 || b.y + b.h > 0.97;
/** a face's move is measured over at least this long (s) */
const BASE = 0.25;
/** a box carried on grows by this share of its size a second (where the face is grows less sure) */
const GROW = 0.5;

/** how much two boxes overlap: the intersection over the union */
export function iou(a: Box, b: Box): number {
  const x0 = Math.max(a.x, b.x), y0 = Math.max(a.y, b.y), x1 = Math.min(a.x + a.w, b.x + b.w), y1 = Math.min(a.y + a.h, b.y + b.h);
  const i = Math.max(0, x1 - x0) * Math.max(0, y1 - y0), u = a.w * a.h + b.w * b.h - i;
  return u > 0 ? i / u : 0;
}
const lerp = (a: Box, b: Box, k: number): Box => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, w: a.w + (b.w - a.w) * k, h: a.h + (b.h - a.h) * k });
/** a box moved along the move from key a to key b, `dt` seconds on from b (back from a when dt < 0 — `from` is then a) */
function carry(a: Key, b: Key, from: Key, dt: number): Box {
  const span = b.t - a.t;
  if (!(span > 0)) return { ...from.box };
  const k = dt / span, f = from.box;
  // the size changes as it was changing, but never below half or above twice what it was
  const w = Math.min(f.w * 2, Math.max(f.w / 2, f.w + (b.box.w - a.box.w) * k)), h = Math.min(f.h * 2, Math.max(f.h / 2, f.h + (b.box.h - a.box.h) * k));
  const cx = f.x + f.w / 2 + (b.box.x + b.box.w / 2 - (a.box.x + a.box.w / 2)) * k, cy = f.y + f.h / 2 + (b.box.y + b.box.h / 2 - (a.box.y + a.box.h / 2)) * k;
  return { x: cx - w / 2, y: cy - h / 2, w, h };
}

/** the sighting a move is measured from, to carry a track on from its key i — after it (dir 1: from the keys before) or before it (dir −1:
 *  from the keys after): the nearest at least BASE s away, or the furthest there is, never across a gap longer than maxGap; null when there
 *  is none */
function baseOf(k: Key[], i: number, dir: 1 | -1, maxGap: number): Key | null {
  let j = i;
  for (;;) {
    const nj = j - dir;
    if (nj < 0 || nj >= k.length || Math.abs(k[nj].t - k[j].t) > maxGap) break;
    j = nj;
    if (Math.abs(k[i].t - k[j].t) >= BASE) break;
  }
  return j === i ? null : k[j];
}
/** a box grown about its middle by GROW × dt */
function grown(b: Box, dt: number): Box {
  const f = 1 + GROW * Math.abs(dt), w = b.w * f, h = b.h * f;
  return { x: b.x + (b.w - w) / 2, y: b.y + (b.h - h) / 2, w, h };
}

/** Faces linked into tracks as frames come: `add` the faces found at each time, in order. */
export class Tracker {
  tracks: Track[] = [];
  private next = 1;
  constructor(private o: TrackOptions) {}
  /** where a track's face should be at t: its move carried on (at most half a second of it) */
  predict(tr: Track, t: number): Box {
    const k = tr.keys, b = k[k.length - 1], a = baseOf(k, k.length - 1, 1, this.o.maxGap);
    return a ? carry(a, b, b, Math.min(t - b.t, 0.5)) : { ...b.box };
  }
  /** how alike a face found and a track's predicted box are (0: not the same face) */
  private like(p: Box, d: Box): number {
    const o = iou(p, d);
    if (o >= 0.15) return 1 + o;
    const A = this.o.aspect, dx = (p.x + p.w / 2 - (d.x + d.w / 2)) * A, dy = p.y + p.h / 2 - (d.y + d.h / 2);
    const size = Math.max(p.w * A, p.h, d.w * A, d.h), r = Math.sqrt(p.w * p.h / (d.w * d.h));
    const dist = Math.hypot(dx, dy) / size;
    return dist < 0.75 && r > 0.6 && r < 1 / 0.6 ? 1 - dist : 0;
  }
  /** the faces found at time t (seconds, in order): each joined to the track it continues — the best-matching first —, or a new track;
   *  returns each face's track id */
  add(t: number, dets: Det[]): number[] {
    const live = this.tracks.filter((tr) => t - tr.keys[tr.keys.length - 1].t <= this.o.maxGap && tr.keys[tr.keys.length - 1].t < t);
    const preds = live.map((tr) => this.predict(tr, t));
    const pairs: Array<[number, number, number]> = [];
    live.forEach((_, i) => dets.forEach((d, j) => { const q = this.like(preds[i], d); if (q > 0) pairs.push([q, i, j]); }));
    pairs.sort((a, b) => b[0] - a[0]);
    const usedT = new Set<number>(), ids = new Array<number>(dets.length).fill(0);
    for (const [, i, j] of pairs) {
      if (usedT.has(i) || ids[j]) continue;
      usedT.add(i); ids[j] = live[i].id;
      live[i].keys.push({ t, box: { x: dets[j].x, y: dets[j].y, w: dets[j].w, h: dets[j].h }, score: dets[j].score });
    }
    dets.forEach((d, j) => {
      if (ids[j]) return;
      const tr: Track = { id: this.next++, keys: [{ t, box: { x: d.x, y: d.y, w: d.w, h: d.h }, score: d.score }] };
      this.tracks.push(tr); ids[j] = tr.id;
    });
    return ids;
  }
}

/** where a track's face is at t — interpolated between sightings, carried on along its move (and grown) for `lead` before the first and
 *  `trail` after the last (`edge` where it comes or goes at the frame's edge), and around a gap too long to bridge — or null when the track
 *  is not there then */
export function boxAt(tr: Track, t: number, o: SpanOptions = SPAN): Box | null {
  const k = tr.keys, n = k.length;
  if (!n) return null;
  /** key i carried on by dt (after it: dt > 0, before it: dt < 0) */
  const from = (i: number, dt: number): Box => {
    const base = baseOf(k, i, dt > 0 ? 1 : -1, o.maxGap);
    return grown(!base ? { ...k[i].box } : dt > 0 ? carry(base, k[i], k[i], dt) : carry(k[i], base, k[i], dt), dt);
  };
  const first = k[0], last = k[n - 1];
  if (t < first.t) return first.t - t <= (atEdge(first.box) ? Math.max(o.lead, o.edge) : o.lead) ? from(0, t - first.t) : null;
  if (t > last.t) return t - last.t <= (atEdge(last.box) ? Math.max(o.trail, o.edge) : o.trail) ? from(n - 1, t - last.t) : null;
  let lo = 0, hi = n - 1;                                   // the keys either side of t
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (k[m].t <= t) lo = m; else hi = m; }
  const a = k[lo], b = k[hi];
  if (b.t === a.t || t === a.t) return { ...a.box };
  if (b.t - a.t <= o.maxGap) return lerp(a.box, b.box, (t - a.t) / (b.t - a.t));
  if (t - a.t <= o.trail) return from(lo, t - a.t);
  if (b.t - t <= o.lead) return from(hi, t - b.t);
  return null;
}

/** The cover of a face's box, in pixels of a w × h frame: an ellipse through the box's corners (so the box is inside it whole), raised and
 *  grown upwards a little for the hair above the forehead (a face finder's box stops at the brow). */
export function coverOf(b: Box, w: number, h: number): Cover {
  const bw = b.w * w, bh = b.h * h;
  return { cx: (b.x + b.w / 2) * w, cy: (b.y + b.h / 2) * h - 0.1 * bh, rx: 0.75 * bw, ry: 0.85 * bh };
}

/** the times a track is covered: from `lead` before its first sighting to `trail` after its last (`edge` where it comes or goes at the frame's
 *  edge) */
export function spanOf(tr: Track, o: SpanOptions = SPAN): [number, number] {
  const first = tr.keys[0], last = tr.keys[tr.keys.length - 1];
  return [Math.max(0, first.t - (atEdge(first.box) ? Math.max(o.lead, o.edge) : o.lead)), last.t + (atEdge(last.box) ? Math.max(o.trail, o.edge) : o.trail)];
}
