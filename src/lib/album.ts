// Old Photo Album Scanner (potentials #98): the steps of the tab, no DOM — the engine passed in (the bound imgproc.wasm), so that the unit suite
// runs them in Node. The pixel work is imgproc's (wasm/imgproc/album.c, measure.c); this file chooses sizes, orders the shots and says what
// happened.
import type { Img } from '../wasm/imgproc';
import type { bindImgproc } from '../wasm/imgproc';

export type Ip = ReturnType<typeof bindImgproc>;

/** The shots and the output are made at most this long (px) — a 6 × 4 in print at 400 dpi. */
export const MAX_SIDE = 2400;
/** The shots are lined up in copies at most this long (px). */
export const ALIGN_SIDE = 800;
/** How much darker a pixel must be in a shot for it to win over a brighter one there (p_fuse's tau, levels). */
export const TAU = 10;
/** A shot lined up worse than this (the residual's robust scale, levels) is left out. */
export const MAX_SIGMA = 18;
/** A shot whose pixels could be compared over less than this share of the print is left out. */
export const MIN_USED = 0.35;

/** The focal length (px) to read a print's shape with: the photo's own (from its EXIF, 35 mm equivalent), else the one its corners
 *  imply where it is a camera's, else a phone's main camera (26 mm). 0 for a scan (no lens: the sides' own lengths). */
export function lensFor(f35: number | undefined, w: number, h: number, scan = false): number {
  if (scan) return 0;
  const diag = Math.hypot(w, h);
  if (f35 && f35 > 0) return (f35 * diag) / 43.267;
  return -1; // found from the corners where it can be (see printSize)
}

/** A quad's sides: top (TL → TR), right, bottom, left (px). */
export function sides(q: number[]): number[] {
  return [0, 1, 2, 3].map((k) => Math.hypot(q[2 * ((k + 1) % 4)] - q[2 * k], q[2 * ((k + 1) % 4) + 1] - q[2 * k + 1]));
}

/** The print's size in the output (px) and its shape (width ÷ height as it stands): the shape from its corners and the lens
 *  (p_rect_shape; on a scan the sides' own lengths), the size from its longest sides in the photo — so the print is drawn at the best
 *  resolution the photo has of it —, at most `max` px long. */
export function printSize(ip: Ip, corners: number[], w: number, h: number, focal: number, max = MAX_SIDE): { W: number; H: number; ratio: number; how: 'lens' | 'corners' | 'sides' } {
  const [top, right, bottom, left] = sides(corners);
  let ratio = (top + bottom) / Math.max(1e-6, right + left), how: 'lens' | 'corners' | 'sides' = 'sides';
  if (focal !== 0) {
    const diag = Math.hypot(w, h), found = ip.rectShape(corners, w / 2, h / 2, 0);
    let f = focal > 0 ? focal : 0;
    if (f === 0 && found && found.found >= 0.35 * diag && found.found <= 3.5 * diag) f = found.found;
    if (f === 0) f = (26 * diag) / 43.267;
    const s = ip.rectShape(corners, w / 2, h / 2, f);
    if (s && s.ratio > 0.1 && s.ratio < 10) { ratio = s.ratio; how = focal > 0 ? 'lens' : 'corners'; }
  }
  let W = Math.max(top, bottom, Math.max(left, right) * ratio), H = W / ratio;
  const k = Math.min(1, max / Math.max(W, H));
  W = Math.max(8, Math.round(W * k)); H = Math.max(8, Math.round(H * k));
  return { W, H, ratio, how };
}

/** A quad's corners in another order, so that the print is drawn turned `quarters` quarter turns clockwise: once, its bottom-left corner
 *  becomes the top-left. */
export const turnQuad = (q: number[], quarters = 1): number[] => {
  const r = (((-quarters) % 4) + 4) % 4;
  return [...q.slice(2 * r), ...q.slice(0, 2 * r)];
};

/** A quad's corners moved inwards by a share `t` of its width and height (measured on the print, not on the photo): an edge's sliver of
 *  the background or a scanner's shadow left out. */
export function insetQuad(ip: Ip, q: number[], t: number): number[] {
  if (!(t > 0)) return q.slice();
  const G = ip.albumMap(q, 1, 1, null, 1, 1);
  if (!G) return q.slice();
  return [[t, t], [1 - t, t], [1 - t, 1 - t], [t, 1 - t]].flatMap(([u, v]) => {
    const w = G[6] * u + G[7] * v + G[8];
    return [(G[0] * u + G[1] * v + G[2]) / w, (G[3] * u + G[4] * v + G[5]) / w];
  });
}

/** A picture drawn straight from its corners (TL, TR, BR, BL) at W × H. */
export function straighten(ip: Ip, img: Img, corners: number[], W: number, H: number): Img {
  const G = ip.albumMap(corners, W, H, null, W, H);
  if (!G) throw new Error('These corners make no four-sided shape');
  return ip.warpH(img, G, W, H);
}

export interface Shot { img: Img; corners: number[]; focal?: number }
export interface ShotReport { index: number; used: boolean; why?: string; turn: number; sigma?: number; share?: number; shone?: number }
export interface FuseResult { img: Img; W: number; H: number; ratio: number; ref: number; shots: ShotReport[]; moved: number; how: 'lens' | 'corners' | 'sides' }

/** The area of a quad (px²). */
export const quadArea = (q: number[]) => Math.abs([0, 1, 2, 3].reduce((s, k) => s + q[2 * k] * q[2 * ((k + 1) % 4) + 1] - q[2 * ((k + 1) % 4)] * q[2 * k + 1], 0)) / 2;

/** Shots of one print joined into one picture without its glare: the first shot is the reference — unless another shows the print 1.3
 *  times as large — (its corners give the frame, its colours the colours); every other shot is drawn into a small frame by its own corners — the quarter turn that
 *  looks most like the reference's —, lined up with it (alignH), and left out when it cannot be; then every shot is drawn into the
 *  output frame and joined (fuse: at each pixel the darker shots win — glare only adds light). */
export function fuseShots(ip: Ip, shots: Shot[], o: { max?: number; alignSide?: number; tau?: number } = {}): FuseResult {
  if (!shots.length) throw new Error('No shots');
  // the first shot gives the frame — the way up the person chose —, unless another shows the print clearly larger (more of its detail)
  const ref = shots.reduce((b, s, i) => (quadArea(s.corners) > 1.3 * quadArea(shots[b].corners) ? i : b), 0);
  const r = shots[ref];
  const { W, H, ratio, how } = printSize(ip, r.corners, r.img.width, r.img.height, r.focal ?? -1, o.max ?? MAX_SIDE);
  const ks = Math.min(1, (o.alignSide ?? ALIGN_SIDE) / Math.max(W, H)), ws = Math.max(16, Math.round(W * ks)), hs = Math.max(16, Math.round(H * ks));
  const small = (s: Shot, q: number[]) => { const G = ip.albumMap(q, ws, hs, null, ws, hs); return G ? ip.warpH(s.img, G, ws, hs) : null; };
  const T = small(r, r.corners);
  if (!T) throw new Error('The corners of the reference shot make no four-sided shape');
  const reports: ShotReport[] = shots.map((_, i) => ({ index: i, used: i === ref, turn: 0 }));
  const kept: { shot: Shot; corners: number[]; A: number[] | null; i: number }[] = [{ shot: r, corners: r.corners, A: null, i: ref }];
  shots.forEach((s, i) => {
    if (i === ref) return;
    let best = -2, bq: number[] | null = null, bI: Img | null = null, bt = 0;
    for (let t = 0; t < 4; t++) {
      const q = turnQuad(s.corners, t), I = small(s, q);
      if (!I) continue;
      const c = ip.ncc(T, I);
      if (c <= 1 && c > best) { best = c; bq = q; bI = I; bt = t; }
    }
    const rep = reports[i];
    rep.turn = bt;
    if (!bq || !bI || best < 0.3) { rep.why = 'it does not look like the same print'; return; }
    const a = ip.alignH(T, bI);
    if (!a) { rep.why = 'it could not be lined up with the others'; return; }
    rep.sigma = a.sigma; rep.share = a.used;
    if (a.sigma > MAX_SIGMA || a.used < MIN_USED) { rep.why = a.used < MIN_USED ? 'too little of it could be compared with the others' : 'it could not be lined up closely enough'; return; }
    rep.used = true;
    kept.push({ shot: s, corners: bq, A: a.H, i });
  });
  const stack = kept.map((k) => {
    const G = ip.albumMap(k.corners, ws, hs, k.A, W, H);
    if (!G) throw new Error('A shot could not be drawn');
    return ip.warpH(k.shot.img, G, W, H);
  });
  const f = ip.fuse(stack, o.tau ?? TAU);
  kept.forEach((k, j) => { reports[k.i].shone = f.shone[j]; });
  return { img: f.img, W, H, ratio, ref, shots: reports, moved: f.moved, how };
}

export interface FoundPrint { corners: number[]; fill: number; snapped: boolean }
/** The prints in one picture (findPrints), their corners snapped to their edges at the picture's own resolution where that moves
 *  them little. */
export function findPrintsIn(ip: Ip, img: Img, o: { minDiff?: number; max?: number } = {}): FoundPrint[] {
  const long = Math.max(img.width, img.height), search = Math.min(24, Math.max(3, 0.004 * long));
  return ip.findPrints(img, o.minDiff ?? 18, o.max ?? 32).map((p) => {
    const s = ip.snapQuad(img, p.corners, search);
    let moved = 0;
    for (let k = 0; k < 4; k++) moved = Math.max(moved, Math.hypot(s.corners[2 * k] - p.corners[2 * k], s.corners[2 * k + 1] - p.corners[2 * k + 1]));
    const ok = s.edges === 4 && moved <= search * 1.5 && s.rms < 1.5;
    return { corners: ok ? s.corners : p.corners, fill: p.fill, snapped: ok };
  });
}
