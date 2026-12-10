// Wrapper for imgproc.wasm (own C: wasm/imgproc/imgproc.c). `bindImgproc` is environment-neutral (Node tests);
// `imgproc()` runs it in a Web Worker so heavy filters never freeze the page.
import { instantiateWasi } from './wasi';
import wasmUrl from './bin/imgproc.wasm?url';
import { onLeave, trackWorker } from '../lifecycle';

export interface Img { data: Uint8ClampedArray; width: number; height: number }
/** A list mark p_clear_marks cleared (to-do #31): its ink's box on the picture and what it was (MARK). */
export interface ListMark { x0: number; y0: number; x1: number; y1: number; kind: number }
export const MARK = { DOT: 1, RING: 2, SQUARE: 3, DIAMOND: 4, TRIANGLE: 5, BOX: 6, TICKED: 7, CROSSED: 8, RADIO: 9 } as const;
/** At most this many marks are listed (a page of lists has a few dozen). */
export const MAX_MARKS = 1024;
export interface Adjust { bright?: number; contrast?: number; exposure?: number; gamma?: number; sat?: number; vib?: number; hue?: number; temp?: number; tint?: number; highlights?: number; shadows?: number }

export function bindImgproc(e: any) {
  const mem = () => e.memory.buffer as ArrayBuffer;
  const put = (d: ArrayLike<number>) => { const p = e.p_malloc(d.length); new Uint8Array(mem(), p, d.length).set(d as any); return p; };
  const take = (p: number, n: number) => new Uint8ClampedArray(mem().slice(p, p + n));
  /** Copy image in, run f(ptr), copy result out (same size). */
  const inplace = (img: Img, f: (p: number) => void): Img => {
    const p = put(img.data);
    try { f(p); return { data: take(p, img.data.length), width: img.width, height: img.height }; } finally { e.p_free(p); }
  };
  const into = (img: Img, w: number, h: number, f: (src: number, dst: number) => void): Img => {
    const s = put(img.data), d = e.p_malloc(w * h * 4);
    try { f(s, d); return { data: take(d, w * h * 4), width: w, height: h }; } finally { e.p_free(s); e.p_free(d); }
  };
  const n = (img: Img) => img.width * img.height;
  return {
    adjust: (img: Img, a: Adjust) => inplace(img, (p) => e.p_adjust(p, n(img), a.bright ?? 0, a.contrast ?? 0, a.exposure ?? 0, a.gamma ?? 1, a.sat ?? 0, a.vib ?? 0, a.hue ?? 0, a.temp ?? 0, a.tint ?? 0, a.highlights ?? 0, a.shadows ?? 0)),
    grayscale: (img: Img) => inplace(img, (p) => e.p_grayscale(p, n(img))),
    /** Boxes {x, y, w, h} of ink (luma < thr) outside the `skip` boxes, dilated by `dil` px, area ≥ minArea. */
    /** Regions of ink (darker than `thr`) after a dilation of `dil` px, at least `minArea` px²; the boxes of `skip` — each
     *  [x, y, width, height] in px, not two corners — are left out (the lines of text, when looking for figures). */
    inkRegions(img: Img, skip: Array<[number, number, number, number]>, o: { thr?: number; dil?: number; minArea?: number; max?: number } = {}) {
      const max = o.max ?? 256, s = put(img.data), k = e.p_malloc(Math.max(1, skip.length) * 16), out = e.p_malloc(max * 16);
      try {
        new Float32Array(mem(), k, skip.length * 4).set(skip.flat());
        const c = e.p_ink_regions(s, img.width, img.height, o.thr ?? 200, k, skip.length, o.dil ?? 6, o.minArea ?? 900, out, max);
        const r = new Int32Array(mem(), out, c * 4);
        return Array.from({ length: c }, (_, i) => ({ x: r[i * 4], y: r[i * 4 + 1], w: r[i * 4 + 2], h: r[i * 4 + 3] }));
      } finally { e.p_free(s); e.p_free(k); e.p_free(out); }
    },
    /** PDF for Kindle: the rows y0 … y1 − 1 of a drawing of a page, seen between columns x0 … x1 − 1, where a piece may end
     *  — 1: no pixel darker than `thr` there and outside every protected interval ([top, bottom) rows: a line's letters,
     *  a figure, a formula). wasm/imgproc/kindle.c. */
    blankRows(img: Img, x0: number, y0: number, x1: number, y1: number, thr: number, prot: Array<[number, number]>): Uint8Array {
      const s = put(img.data), k = e.p_malloc(Math.max(1, prot.length) * 8), h = Math.max(0, Math.min(img.height, Math.round(y1)) - Math.max(0, Math.round(y0))), out = e.p_malloc(Math.max(1, h));
      try {
        new Float32Array(mem(), k, prot.length * 2).set(prot.flat());
        const c = e.p_blank_rows(s, img.width, img.height, Math.round(x0), Math.round(y0), Math.round(x1), Math.round(y1), thr, k, prot.length, out);
        return new Uint8Array(mem().slice(out, out + Math.max(0, c)));
      } finally { e.p_free(s); e.p_free(k); e.p_free(out); }
    },
    /** PDF for Kindle: where the piece that starts at row `from` of a region (its rows from blankRows) ends, at most `maxh`
     *  rows further — the lowest gap of `wide` rows or more past `minfill` of the room (a paragraph's end), else the lowest
     *  gap — `cut` (n: the rest fits), or −1 with `over`, where a piece too tall for a screen ends (−1: the end). */
    nextCut(blank: Uint8Array, from: number, maxh: number, minfill: number, wide: number): { cut: number; over: number } {
      const b = put(blank), o = e.p_malloc(4);
      try { const cut = e.p_next_cut(b, blank.length, Math.round(from), Math.max(1, Math.floor(maxh)), minfill, Math.max(1, Math.round(wide)), o); return { cut, over: new Int32Array(mem(), o, 1)[0] }; } finally { e.p_free(b); e.p_free(o); }
    },
    /** PDF → EPUB, a formula's picture (wasm/imgproc/fpic.c): the dark pixels' (r + g + b < thr) 8-connected components of a
     *  drawing — w × h pixels of `nc` components (red, green, blue first) read from `src` at `off`, rows `st` apart (a MuPDF
     *  pixmap's samples) — each one's box [x0, y0, x1, y1] (inclusive), in the order a scan row by row meets them; then
     *  `out(keep, …)`: the picture of the components kept (keep[k] = 1) with the 2-px soft edge round them and no pixel of a
     *  component not kept, the rest white — RGBA of the box [qx0, qx1) × [qy0, qy1); `done()` lets the copy go. One formula
     *  at a time: the labels stay in the module between the two calls. */
    fpic(src: Uint8Array | Uint8ClampedArray, off: number, st: number, nc: number, w: number, h: number, thr = 600) {
      const rs = w * nc, p = e.p_malloc(Math.max(1, rs * h));
      let boxes: Int32Array;
      try {
        const H = new Uint8Array(mem(), p, rs * h);
        for (let y = 0; y < h; y++) H.set(src.subarray(off + y * st, off + y * st + rs), y * rs);
        let max = 4096, n = -1;
        for (;;) {
          const b = e.p_malloc(max * 16);
          try { n = e.p_fpic_label(p, w, h, rs, nc, thr, b, max); if (n >= 0) { boxes = new Int32Array(mem().slice(b, b + n * 16)); break; } } finally { e.p_free(b); }
          if (max >= 1 << 22) throw new Error('fpic: too many pieces of ink, or no memory');
          max *= 8;
        }
      } catch (err) { e.p_free(p); throw err; }
      return {
        boxes: boxes!, n: boxes!.length / 4,
        out: (keep: Uint8Array, qx0: number, qy0: number, qx1: number, qy1: number): Img => {
          const ow = Math.max(0, Math.min(w, qx1) - Math.max(0, qx0)), oh = Math.max(0, Math.min(h, qy1) - Math.max(0, qy0));
          const k = put(keep.length ? keep : [0]), o = e.p_malloc(Math.max(1, ow * oh * 4));
          try {
            if (e.p_fpic_out(p, rs, nc, k, qx0, qy0, qx1, qy1, o) < 0) throw new Error('fpic: no memory');
            return { data: take(o, ow * oh * 4), width: ow, height: oh };
          } finally { e.p_free(k); e.p_free(o); }
        },
        done: () => e.p_free(p),
      };
    },
    /** Grey / grey+alpha / RGB / RGBA samples (e.g. a MuPDF pixmap) → RGBA image. */
    expand: (samples: Uint8Array | Uint8ClampedArray, w: number, h: number, comps: number): Img => {
      const s = put(samples), d = e.p_malloc(w * h * 4);
      try { e.p_expand(s, w * h, comps, d); return { data: take(d, w * h * 4), width: w, height: h }; } finally { e.p_free(s); e.p_free(d); }
    },
    invert: (img: Img) => inplace(img, (p) => e.p_invert(p, n(img))),
    resize: (img: Img, w: number, h: number) => into(img, Math.max(1, Math.round(w)), Math.max(1, Math.round(h)), (s, d) => e.p_resize(s, img.width, img.height, d, Math.max(1, Math.round(w)), Math.max(1, Math.round(h)))),
    /** OpenCV's INTER_AREA (the mean of the covered pixels) — what the Doc Scanner's page model was trained on. Opaque pictures. */
    resizeArea: (img: Img, w: number, h: number) => into(img, Math.max(1, Math.round(w)), Math.max(1, Math.round(h)), (s, d) => e.p_resize_area(s, img.width, img.height, d, Math.max(1, Math.round(w)), Math.max(1, Math.round(h)))),
    /** Lossless EXIF-style orientation transform (1–8): 2 flip H, 3 180°, 4 flip V, 5 transpose, 6 90° CW, 7 transverse, 8 90° CCW. */
    orient: (img: Img, o: number): Img => (o >= 2 && o <= 8 ? into(img, o >= 5 ? img.height : img.width, o >= 5 ? img.width : img.height, (s, d) => e.p_orient(s, img.width, img.height, d, o)) : img),
    /** Exact pixel crop (clamped to the image). */
    crop(img: Img, x: number, y: number, w: number, h: number): Img {
      x = Math.min(img.width - 1, Math.max(0, Math.round(x))); y = Math.min(img.height - 1, Math.max(0, Math.round(y)));
      w = Math.max(1, Math.min(img.width - x, Math.round(w))); h = Math.max(1, Math.min(img.height - y, Math.round(h)));
      return into(img, w, h, (s, d) => e.p_crop(s, img.width, img.height, d, x, y, w, h));
    },
    /** Bounding box {x,y,w,h} of pixels whose alpha > thr (w = 0 if fully transparent). */
    alphaBBox(img: Img, thr = 8) { const s = put(img.data), o = e.p_malloc(16); try { e.p_alpha_bbox(s, img.width, img.height, thr, o); const r = new Int32Array(mem(), o, 4); return { x: r[0], y: r[1], w: r[2], h: r[3] }; } finally { e.p_free(s); e.p_free(o); } },
    /** Photo of ink on paper → transparent ink (colour rgb 0xRRGGBB, or keep the ink's own colour). */
    inkToAlpha: (img: Img, rgb = 0x0b2a8a, keepColor = false, strength = 1) => inplace(img, (p) => e.p_ink_to_alpha(p, img.width, img.height, rgb >>> 0, keepColor ? 1 : 0, strength)),
    /** Solid fill (r, g, b, a 0–255). */
    fillRect: (img: Img, x: number, y: number, w: number, h: number, rgba: [number, number, number, number] = [0, 0, 0, 255]) =>
      inplace(img, (p) => e.p_fill_rect(p, img.width, img.height, x | 0, y | 0, Math.ceil(w), Math.ceil(h), ((rgba[3] << 24) | (rgba[2] << 16) | (rgba[1] << 8) | rgba[0]) >>> 0)),
    /** Non-maximum suppression over [x, y, w, h, score] boxes → indices kept (highest score first). */
    nms(boxes: number[][], iou = 0.3, contain = 0.7): number[] {
      const n = boxes.length, bp = e.p_malloc(Math.max(1, n) * 20), kp = e.p_malloc(Math.max(1, n) * 4);
      try { new Float32Array(mem(), bp, n * 5).set(boxes.flatMap((b) => b.slice(0, 5))); const k = e.p_nms(bp, n, iou, contain, kp); return Array.from(new Int32Array(mem(), kp, k)); }
      finally { e.p_free(bp); e.p_free(kp); }
    },
    blur: (img: Img, sigma: number) => inplace(img, (p) => e.p_blur(p, img.width, img.height, sigma)),
    sharpen: (img: Img, amount: number, sigma = 1.2) => inplace(img, (p) => e.p_sharpen(p, img.width, img.height, amount, sigma)),
    /** Rotate by any angle into a w×h canvas (default: same size → crops corners). fill = 0xAABBGGRR little-endian RGBA. */
    rotate: (img: Img, deg: number, w = img.width, h = img.height, fill = 0) => into(img, w, h, (s, d) => e.p_rotate(s, img.width, img.height, d, w, h, deg, fill >>> 0)),
    bilateral: (img: Img, radius = 5, sigmaS = 4, sigmaR = 30, iters = 2) => inplace(img, (p) => e.p_bilateral(p, img.width, img.height, radius, sigmaS, sigmaR, iters)),
    cartoon: (img: Img, colors = 12, edge = 0.9, smooth = 2, scale = 1) => inplace(img, (p) => e.p_cartoon(p, img.width, img.height, colors, edge, smooth, scale)),
    kuwahara: (img: Img, r = 5) => inplace(img, (p) => e.p_kuwahara(p, img.width, img.height, r)),
    sketch: (img: Img, sigma = 8, color = false) => inplace(img, (p) => e.p_sketch(p, img.width, img.height, sigma, color ? 1 : 0)),
    watercolor: (img: Img, scale = 1) => inplace(img, (p) => e.p_watercolor(p, img.width, img.height, scale)),
    halftone: (img: Img, cell = 6, scale = 1) => inplace(img, (p) => e.p_halftone(p, img.width, img.height, cell, scale)),
    pixelateRect: (img: Img, x: number, y: number, w: number, h: number, block: number) => inplace(img, (p) => e.p_pixelate_rect(p, img.width, img.height, x | 0, y | 0, w | 0, h | 0, block | 0)),
    /** "Is This Screenshot Real?": each 8 × 8 block's brightness quantized again with JPEG's standard table at every quality
     *  q0 … q1 (p_jpeg_ghost): `err[(q − q0) · nb + b]` the error block b keeps, `variance[b]` its detail; blocks of ⌊w/8⌋ ×
     *  ⌊h/8⌋ in reading order on JPEG's grid. */
    jpegGhost(img: Img, q0: number, q1: number): { bw: number; bh: number; err: Float32Array; variance: Float32Array } {
      const bw = img.width >> 3, bh = img.height >> 3, nb = bw * bh, nq = q1 - q0 + 1;
      const s = put(img.data), o = e.p_malloc(Math.max(1, nb * nq) * 4), v = e.p_malloc(Math.max(1, nb) * 4);
      try {
        e.p_jpeg_ghost(s, img.width, img.height, q0, q1, o, v);
        return { bw, bh, err: new Float32Array(mem().slice(o, o + nb * nq * 4)), variance: new Float32Array(mem().slice(v, v + nb * 4)) };
      } finally { e.p_free(s); e.p_free(o); e.p_free(v); }
    },
    /** How closely each block's DCT coefficients sit on the standard table's grid at every quality q0 … q1 (p_jpeg_grid):
     *  `dist[(q − q0) · nb + b]` 0 … 0.5 (about 0.25 unrelated), −1 where the block says nothing. */
    jpegGrid(img: Img, q0: number, q1: number): { bw: number; bh: number; dist: Float32Array } {
      const bw = img.width >> 3, bh = img.height >> 3, nb = bw * bh, nq = q1 - q0 + 1;
      const s = put(img.data), o = e.p_malloc(Math.max(1, nb * nq) * 4);
      try { e.p_jpeg_grid(s, img.width, img.height, q0, q1, o); return { bw, bh, dist: new Float32Array(mem().slice(o, o + nb * nq * 4)) }; } finally { e.p_free(s); e.p_free(o); }
    },
    /** Error level analysis at quality q: the brightness's error on a heat scale (× gain), and its mean (p_ela). */
    ela(img: Img, q: number, gain: number): { img: Img; mean: number } {
      let mean = 0;
      const out = into(img, img.width, img.height, (src, dst) => { mean = e.p_ela(src, img.width, img.height, q, gain, dst); });
      return { img: out, mean };
    },
    /** Areas of a photo copied to another place in it (p_copy_move): each the shift between them, its size in cells of 4 × 4,
     *  and the two areas as [x0, y0, x1, y1]. */
    copyMove(img: Img, stride = 1, minBlocks = 200, cap = 4): Array<{ dx: number; dy: number; cells: number; a: number[]; b: number[] }> {
      const s = put(img.data), o = e.p_malloc((1 + cap * 11) * 4);
      try {
        const k = e.p_copy_move(s, img.width, img.height, stride, minBlocks, o, cap);
        const r = new Int32Array(mem().slice(o, o + (1 + k * 11) * 4));
        return Array.from({ length: k }, (_, i) => { const q = r.subarray(1 + i * 11, 12 + i * 11); return { dx: q[0], dy: q[1], cells: q[2], a: [q[3], q[4], q[5], q[6]], b: [q[7], q[8], q[9], q[10]] }; });
      } finally { e.p_free(s); e.p_free(o); }
    },
    /** Two pictures of one size compared on a grid of cells × cells: the mean brightness difference of each cell and of all (p_cell_diff). */
    cellDiff(a: Img, b: Img, cells: number): { mean: number; cells: Float32Array } {
      const pa = put(a.data), pb = put(b.data), o = e.p_malloc(cells * cells * 4);
      try { const mean = e.p_cell_diff(pa, pb, a.width, a.height, cells, o); return { mean, cells: new Float32Array(mem().slice(o, o + cells * cells * 4)) }; } finally { e.p_free(pa); e.p_free(pb); e.p_free(o); }
    },
    /** each 8 × 8 block's share of pixels with a colour clipped at 0 or 255, × 255 (p_block_clip; ⌈w/8⌉ × ⌈h/8⌉ blocks) */
    blockClip(img: Img): Uint8Array {
      const bw = (img.width + 7) >> 3, bh = (img.height + 7) >> 3, s = put(img.data), o = e.p_malloc(Math.max(1, bw * bh));
      try { e.p_block_clip(s, img.width, img.height, o); return new Uint8Array(mem().slice(o, o + bw * bh)); } finally { e.p_free(s); e.p_free(o); }
    },
    /** A mosaic with its grid at a random place and each block's colour moved by a random amount (p_mosaic_rect — the
     *  Screenshot Annotator's Pixelate: nothing to match candidate texts against). */
    mosaicRect: (img: Img, x: number, y: number, w: number, h: number, block: number, ox: number, oy: number, noise: number, seed: number) =>
      inplace(img, (p) => e.p_mosaic_rect(p, img.width, img.height, x | 0, y | 0, w | 0, h | 0, block | 0, ox | 0, oy | 0, noise | 0, seed >>> 0)),
    blurRect: (img: Img, x: number, y: number, w: number, h: number, sigma: number) => inplace(img, (p) => e.p_blur_rect(p, img.width, img.height, x | 0, y | 0, w | 0, h | 0, sigma)),
    /** Full-resolution alpha (Uint8Array w*h) from a low-res probability mask using a guided filter. */
    guidedAlpha(img: Img, mask: Uint8Array, mw: number, mh: number, r = 8, eps = 1e-3): Uint8Array {
      const s = put(img.data), m = put(mask), a = e.p_malloc(n(img));
      try { e.p_guided_alpha(s, img.width, img.height, m, mw, mh, a, r, eps); return new Uint8Array(mem().slice(a, a + n(img))); }
      finally { e.p_free(s); e.p_free(m); e.p_free(a); }
    },
    /** Composite over a colour (0xRRGGBB), a blurred copy (blur>0) or keep transparency. */
    composite(img: Img, alpha: Uint8Array, rgb: number, blur = 0, keepAlpha = false): Img {
      const a = put(alpha);
      try { return inplace(img, (p) => e.p_composite(p, img.width, img.height, a, rgb >>> 0, blur, keepAlpha ? 1 : 0)); } finally { e.p_free(a); }
    },
    /** First row (from the top) where the mask is set across ≥⅓ of columns x0..x1 (crown above a face), or -1. */
    maskTop(mask: Uint8Array, w: number, h: number, x0: number, x1: number, thr = 128): number {
      const mp = e.p_malloc(mask.length); try { new Uint8Array(mem(), mp, mask.length).set(mask); return e.p_mask_top(mp, w, h, Math.round(x0), Math.round(x1), thr); } finally { e.p_free(mp); }
    },
    /** warp() with a fill colour [r,g,b] outside the source. */
    warpFill(img: Img, corners: number[], w: number, h: number, rgb: [number, number, number]): Img {
      const qp = e.p_malloc(32); new Float32Array(mem(), qp, 8).set(corners.slice(0, 8));
      const fill = ((255 << 24) | (rgb[2] << 16) | (rgb[1] << 8) | rgb[0]) >>> 0;
      try { return into(img, w, h, (s, d) => { if (!e.p_warp_quad_fill(s, img.width, img.height, d, w, h, qp, fill)) throw new Error('Could not map the photo.'); }); } finally { e.p_free(qp); }
    },
    /** Person mask (0..255) from 6 selfie-multiclass confidence planes (concatenated Float32, w×h each). */
    personMask(cats: Float32Array, w: number, h: number, r = 6): Uint8Array {
      const cp = e.p_malloc(cats.length * 4), op = e.p_malloc(w * h);
      try { new Float32Array(mem(), cp, cats.length).set(cats); e.p_person_mask(cp, w, h, r, op); return new Uint8Array(mem().slice(op, op + w * h)); }
      finally { e.p_free(cp); e.p_free(op); }
    },
    /** Foreground over a same-size background image using an alpha mask. */
    compositeImg(img: Img, alpha: Uint8Array, bg: Img): Img {
      const a = put(alpha), b = put(bg.data);
      try { return inplace(img, (p) => e.p_composite_img(p, img.width, img.height, a, b)); } finally { e.p_free(a); e.p_free(b); }
    },
    detectQuad(img: Img): { corners: number[]; confidence: number } {
      const s = put(img.data), o = e.p_malloc(32);
      try { const c = e.p_detect_quad(s, img.width, img.height, o); return { corners: Array.from(new Float32Array(mem(), o, 8)), confidence: c }; }
      finally { e.p_free(s); e.p_free(o); }
    },
    /** The pages of a photo of an open book and the model of each (p_book_fit — the Book Page Flattener): mode 0 find out,
     *  1 one page, 2 two pages; focal: the camera's focal length in half the photo's longer side (focalFrom35 of
     *  src/lib/bookflat.ts — from the photo's EXIF), 0 the engine's default (1.45). The models are in normalised units, so a
     *  page is drawn from the photo at any size. */
    bookFit(img: Img, mode = 0, focal = 0): BookFit {
      const s = put(img.data), cap = 8 + 2 * BOOK_REC, o = e.p_malloc(cap * 4);
      try {
        e.p_book_fit(s, img.width, img.height, mode, focal, o, cap);
        const f = Array.from(new Float32Array(mem(), o, cap));
        const pages: BookPage[] = [];
        for (let i = 0; i < f[0]; i++) {
          const r = f.slice(8 + BOOK_REC * i, 8 + BOOK_REC * (i + 1));
          pages.push({ rec: r, rect: [r[8], r[9], r[10], r[11]], scale: r[13], rms: r[14], spans: r[15], samples: r[16], iterations: r[17], side: (['whole', 'left', 'right'] as const)[r[18]] ?? 'whole', rms0: r[19], pitch: r[20] });
        }
        // the samples it fitted to (normalised): what a picture of the fit draws
        const n = e.p_book_points(0, 0), q = e.p_malloc(Math.max(1, n) * 16), points: number[][] = [];
        try { e.p_book_points(q, n); const v = new Float32Array(mem(), q, n * 4); for (let i = 0; i < n; i++) points.push([v[4 * i], v[4 * i + 1], v[4 * i + 2], v[4 * i + 3]]); } finally { e.p_free(q); }
        return { pages, gutter: f[0] === 2 ? [f[1], f[2], f[3], f[4]] : null, spans: f[5], blobs: f[6], work: f[7], points };
      } finally { e.p_free(s); e.p_free(o); }
    },
    /** Where points of the photo (pixel indices in a picture of it w × h, any size) lie on a page of bookFit as bookRender
     *  draws it: [across, down], 0 – 1 inside the page; NaN where the model does not reach (p_book_locate). */
    bookLocate(page: BookPage, w: number, h: number, pts: number[][]): number[][] {
      const n = pts.length, r = e.p_malloc(BOOK_REC * 4), p = e.p_malloc(Math.max(1, n) * 8), o = e.p_malloc(Math.max(1, n) * 8);
      try {
        new Float32Array(mem(), r, BOOK_REC).set(page.rec); new Float32Array(mem(), p, 2 * n).set(pts.flat());
        e.p_book_locate(r, w, h, p, n, o);
        const f = new Float32Array(mem(), o, 2 * n); return pts.map((_, i) => [f[2 * i], f[2 * i + 1]]);
      } finally { e.p_free(r); e.p_free(p); e.p_free(o); }
    },
    /** Where places of a page of bookFit ([across, down], 0 – 1 as bookRender draws it) are in the photo: pixel indices in
     *  a picture of it w × h (p_book_project — the inverse of bookLocate; the tab outlines each page on the photo). */
    bookProject(page: BookPage, w: number, h: number, pts: number[][]): number[][] {
      const n = pts.length, r = e.p_malloc(BOOK_REC * 4), p = e.p_malloc(Math.max(1, n) * 8), o = e.p_malloc(Math.max(1, n) * 8);
      try {
        new Float32Array(mem(), r, BOOK_REC).set(page.rec); new Float32Array(mem(), p, 2 * n).set(pts.flat());
        e.p_book_project(r, w, h, p, n, o);
        const f = new Float32Array(mem(), o, 2 * n); return pts.map((_, i) => [f[2 * i], f[2 * i + 1]]);
      } finally { e.p_free(r); e.p_free(p); e.p_free(o); }
    },
    /** A page of bookFit drawn flat from the photo (any size of it) at w × h; what lies outside the photo is fill. */
    bookRender(img: Img, page: BookPage, w: number, h: number, fill = 0xffffffff): Img {
      const r = e.p_malloc(BOOK_REC * 4); new Float32Array(mem(), r, BOOK_REC).set(page.rec);
      try { return into(img, w, h, (s, d) => e.p_book_render(s, img.width, img.height, r, d, w, h, fill >>> 0)); } finally { e.p_free(r); }
    },
    /** The share of the picture that is exactly flat, 0 – 1 (p_flat_share): about 0 for a camera's photo. */
    flatShare(img: Img): number { const s = put(img.data); try { return e.p_flat_share(s, img.width, img.height) / 10000; } finally { e.p_free(s); } },
    /** The page of a photo for reading (p_page_quad): the bright quadrilateral most like a page, preferring one that does
     *  not run off the photo's edges — a Kindle's screen in its black body over a light desk. confidence 0: none. */
    pageQuad(img: Img): { corners: number[]; confidence: number } {
      const s = put(img.data), o = e.p_malloc(32);
      try { const c = e.p_page_quad(s, img.width, img.height, o); return { corners: Array.from(new Float32Array(mem(), o, 8)), confidence: c }; }
      finally { e.p_free(s); e.p_free(o); }
    },
    /** The brightness step across each edge of an outline (p_quad_steps; corners TL TR BR BL in px): inside − outside,
     *  the median along the edge; 9999 where the edge lies along the photo's border (nothing outside to compare). A page
     *  or a screen is lighter than what lies around it: a real edge steps by tens of levels, a wrong one by a few. */
    quadSteps(img: Img, corners: number[], dfrac = 0.015): number[] {
      const s = put(img.data), q = e.p_malloc(32), o = e.p_malloc(16);
      try { new Float32Array(mem(), q, 8).set(corners); e.p_quad_steps(s, img.width, img.height, q, dfrac, o); return Array.from(new Int32Array(mem(), o, 4)); }
      finally { e.p_free(s); e.p_free(q); e.p_free(o); }
    },
    /** The busiest part of a picture (p_busy_window): the top-left corner of the ww × wh window with the most detail, weighed a
     *  little towards the middle; `detail` 0 for a flat picture (then the middle). */
    busyWindow(img: Img, ww: number, wh: number): { x: number; y: number; detail: number } {
      const s = put(img.data), o = e.p_malloc(8);
      try { const v = e.p_busy_window(s, img.width, img.height, Math.round(ww), Math.round(wh), o), r = new Int32Array(mem(), o, 2); return { x: r[0], y: r[1], detail: v / 100 }; }
      finally { e.p_free(s); e.p_free(o); }
    },
    /** The Duplicate Photo Finder's hash (p_pdq, wasm/imgproc/pdq.c): Meta's PDQ of a picture — its eight dihedral hashes (32 bytes
     *  each: the picture as it is, turned a quarter anticlockwise, a half, a quarter clockwise, upside down, mirrored, transposed,
     *  anti-transposed) and PDQ's quality (0 – 100; under 5 px a side: 0 and no hash). */
    pdq(img: Img): { quality: number; hashes: Uint8Array } {
      const s = put(img.data), o = e.p_malloc(256);
      try { const q = e.p_pdq(s, img.width, img.height, o); return { quality: q, hashes: new Uint8Array(mem().slice(o, o + 256)) }; }
      finally { e.p_free(s); e.p_free(o); }
    },
    /** Hamming distance of two hashes of 32 bytes (p_pdq_dist). */
    pdqDist(a: Uint8Array, b: Uint8Array): number {
      const p = e.p_malloc(64);
      try { new Uint8Array(mem(), p, 64).set(a.subarray(0, 32)); new Uint8Array(mem(), p + 32, 32).set(b.subarray(0, 32)); return e.p_pdq_dist(p, p + 32); }
      finally { e.p_free(p); }
    },
    /** The k nearest pictures of pictures i0 … i1 − 1 within maxd bits (p_pdq_near): hashes n × 256 bytes (pdq's), quality n; for
     *  each i, k × [j, distance, turn] (j −1 where there are fewer) — picture j turned by `turn` looks like picture i. */
    pdqNear(hashes: Uint8Array, quality: Int32Array, i0: number, i1: number, maxd: number, turns: number, minq: number, k: number): Int32Array {
      const n = quality.length, hp = put(hashes), qp = e.p_malloc(Math.max(1, n) * 4), op = e.p_malloc(Math.max(1, (i1 - i0) * k) * 12);
      try {
        new Int32Array(mem(), qp, n).set(quality);
        e.p_pdq_near(hp, qp, n, i0, i1, maxd, turns, minq, k, op);
        return new Int32Array(mem().slice(op, op + (i1 - i0) * k * 12));
      } finally { e.p_free(hp); e.p_free(qp); e.p_free(op); }
    },
    /** A picture's grey levels as the Duplicate Photo Finder compares them (p_dup_grey): (299 R + 587 G + 114 B + 500) / 1000 of
     *  each RGBA pixel. */
    dupGrey(rgba: Uint8Array | Uint8ClampedArray): Uint8Array {
      const n = rgba.length >> 2, pa = put(rgba), po = e.p_malloc(Math.max(1, n));
      try { e.p_dup_grey(pa, n, po); return new Uint8Array(mem().slice(po, po + n)); }
      finally { e.p_free(pa); e.p_free(po); }
    },
    /** Two pictures compared pixel by pixel (p_dup_check, wasm/imgproc/dup.c): a and b n × n grey; b turned by `turn`, placed on a
     *  (wide: scales 0.88 – 1.14 and shifts of an eighth; else only round the same place), then block by block. stopped: the
     *  correlation at 64 × 64 was below `stop`. added: the small blocks (n / 32) where something was put on one of them — a
     *  sticker, a stamp — beyond a change of its tones. map: a's 16 × 16 blocks — 255 outside the overlap, 0 differ, 1 / 2 alike,
     *  3 something put on it there (`added`). */
    dupCheck(a: Uint8Array, b: Uint8Array, n: number, turn: number, wide: boolean, stop = -3) {
      const pa = put(a), pb = put(b), o = e.p_malloc(40 + 256);
      try {
        const r = e.p_dup_check(pa, pb, n, turn, wide ? 1 : 0, stop, o, o + 40), v = new Float32Array(mem(), o, 10);
        if (r < 0) throw new Error('The comparison ran out of memory');
        return { coarse: v[0], scale: v[1], dx: v[2], dy: v[3], fine: v[4], blocks: v[5], overlap: v[6], nblocks: v[7], detail: v[8], added: v[9], stopped: r === 1, map: new Uint8Array(mem().slice(o + 40, o + 40 + 256)) };
      } finally { e.p_free(pa); e.p_free(pb); e.p_free(o); }
    },
    /** A finer look at two pictures dupCheck found the same (p_dup_fine): a and b w × h grey at the smaller one's own
     *  resolution (at most 1024 px long), b turned to match a. unlike: the blocks where they differ — a few characters
     *  changed, something added — beyond what a re-save, a resize or a change of tones does. map: a's 16 × 16 cells, 0 where
     *  they differ, 1 alike, 255 not compared. */
    dupFine(a: Uint8Array, b: Uint8Array, w: number, h: number) {
      const pa = put(a), pb = put(b), o = e.p_malloc(16 + 256);
      try {
        const r = e.p_dup_fine(pa, pb, w, h, o, o + 16), v = new Float32Array(mem(), o, 4);
        if (r < 0) throw new Error('The pictures are too small, or the memory ran out');
        return { unlike: v[0], blocks: v[1], dx: v[2], dy: v[3], map: new Uint8Array(mem().slice(o + 16, o + 16 + 256)) };
      } finally { e.p_free(pa); e.p_free(pb); e.p_free(o); }
    },
    /** How sharp a picture, or a box of it, is (p_sharpness): the variance of the Laplacian of the luma over [x0, x1) × [y0, y1) —
     *  compare frames of one video with each other (noise adds the same to every frame of a video). */
    sharpness(img: Img, x0 = 0, y0 = 0, x1 = img.width, y1 = img.height): number {
      const s = put(img.data);
      try { return e.p_sharpness(s, img.width, img.height, Math.round(x0), Math.round(y0), Math.round(x1), Math.round(y1)); }
      finally { e.p_free(s); }
    },
    /** A frame's signature for finding slide changes (p_slide_sig): cells of `cell` px (gw × gh, a partial last row or column left
     *  out), each one's mean luma and its detail (the mean |dx| + |dy|, ×2) as bytes. */
    slideSig(img: Img, cell: number): { luma: Uint8Array; detail: Uint8Array; gw: number; gh: number } {
      const gw = Math.floor(img.width / cell), gh = Math.floor(img.height / cell), n = gw * gh;
      const s = put(img.data), o = e.p_malloc(Math.max(1, 2 * n));
      try {
        e.p_slide_sig(s, img.width, img.height, cell, o, o + n);
        return { luma: new Uint8Array(mem().slice(o, o + n)), detail: new Uint8Array(mem().slice(o + n, o + 2 * n)), gw, gh };
      } finally { e.p_free(s); e.p_free(o); }
    },
    /** Two looks compared cell by cell (p_slide_cmp), the cells of `skip` left out: those changed (luma by more than tl or detail by
     *  more than td), those that gained detail on a plain ground, those that lost it, those compared. */
    slideCmp(a: { luma: Uint8Array; detail: Uint8Array }, b: { luma: Uint8Array; detail: Uint8Array }, skip: Uint8Array | null, tl: number, td: number): { changed: number; gained: number; lost: number; seen: number } {
      const n = a.luma.length;
      const p = e.p_malloc(Math.max(1, 5 * n)), o = e.p_malloc(16);
      try {
        const m = new Uint8Array(mem(), p, 5 * n);
        m.set(a.luma, 0); m.set(a.detail, n); m.set(b.luma, 2 * n); m.set(b.detail, 3 * n);
        if (skip) m.set(skip, 4 * n);
        e.p_slide_cmp(p, p + n, p + 2 * n, p + 3 * n, skip ? p + 4 * n : 0, n, tl, td, o);
        const r = new Int32Array(mem(), o, 4);
        return { changed: r[0], gained: r[1], lost: r[2], seen: r[3] };
      } finally { e.p_free(p); e.p_free(o); }
    },
    /** A video's k samples one after another (L, D: k × n bytes, sample-major — their luma and detail) (p_slide_pairs): for each pair
     *  running (j − 1, j) the cells outside `skip` that changed (`out[j]`, out[0] = 0), and for every cell the pairs it changed in
     *  (`all`) and those it changed in right after changing in the pair before (`run`). */
    slidePairs(L: Uint8Array, D: Uint8Array, k: number, n: number, skip: Uint8Array | null, tl: number, td: number): { out: Int32Array; all: Int32Array; run: Int32Array } {
      const pl = put(L.subarray(0, k * n)), pd = put(D.subarray(0, k * n)), ps = skip ? put(skip) : 0;
      const po = e.p_malloc(4 * Math.max(1, k)), pa = e.p_malloc(4 * n), pr = e.p_malloc(4 * n);
      try {
        new Int32Array(mem(), pa, n).fill(0); new Int32Array(mem(), pr, n).fill(0);
        e.p_slide_pairs(pl, pd, k, n, ps, tl, td, po, pa, pr);
        return { out: new Int32Array(mem().slice(po, po + 4 * k)), all: new Int32Array(mem().slice(pa, pa + 4 * n)), run: new Int32Array(mem().slice(pr, pr + 4 * n)) };
      } finally { e.p_free(pl); e.p_free(pd); if (ps) e.p_free(ps); e.p_free(po); e.p_free(pa); e.p_free(pr); }
    },
    /** Each of k signatures (L, D: k × n bytes) against one look (p_slide_dist): the cells outside `skip` that differ. */
    slideDist(L: Uint8Array, D: Uint8Array, k: number, n: number, ref: { luma: Uint8Array; detail: Uint8Array }, skip: Uint8Array | null, tl: number, td: number): Int32Array {
      const pl = put(L.subarray(0, k * n)), pd = put(D.subarray(0, k * n)), rl = put(ref.luma), rd = put(ref.detail), ps = skip ? put(skip) : 0, po = e.p_malloc(4 * Math.max(1, k));
      try {
        e.p_slide_dist(pl, pd, k, n, rl, rd, ps, tl, td, po);
        return new Int32Array(mem().slice(po, po + 4 * k));
      } finally { e.p_free(pl); e.p_free(pd); e.p_free(rl); e.p_free(rd); if (ps) e.p_free(ps); e.p_free(po); }
    },
    /** The need-th smallest of k signatures' bytes (sigs: k × n, sample-major), cell by cell (p_slide_rank): need (k + 1) / 2 the median
     *  (a slide's look without what passed over it now and then), need k the largest. */
    slideRank(sigs: Uint8Array, k: number, n: number, need: number): Uint8Array {
      if (k <= 0) return new Uint8Array(n);
      const p = put(sigs.subarray(0, k * n)), o = e.p_malloc(Math.max(1, n));
      try { e.p_slide_rank(p, k, n, need, o); return new Uint8Array(mem().slice(o, o + n)); } finally { e.p_free(p); e.p_free(o); }
    },
    /** The cells that change on their own all through a video (p_slide_moving), from slidePairs's counts over P pairs: 1 a moving cell
     *  (or the rest of a speaker's box), 2 a cell round them; and how many are marked. */
    slideMoving(all: Int32Array, run: Int32Array, gw: number, gh: number, P: number): { mask: Uint8Array; marked: number } {
      const n = gw * gh, pa = put(new Uint8Array(all.buffer, all.byteOffset, 4 * n)), pr = put(new Uint8Array(run.buffer, run.byteOffset, 4 * n)), o = e.p_malloc(Math.max(1, n));
      try { const marked = e.p_slide_moving(pa, pr, gw, gh, P, o); return { mask: new Uint8Array(mem().slice(o, o + n)), marked }; }
      finally { e.p_free(pa); e.p_free(pr); e.p_free(o); }
    },
    /** Where the slides are, in cells (p_slide_area): the frame without black bars (maxL, maxD: the samples' largest luma and detail)
     *  and without a band of moving cells along a side; null when nothing is left. */
    slideArea(maxL: Uint8Array, maxD: Uint8Array, moving: Uint8Array, gw: number, gh: number): { x0: number; y0: number; x1: number; y1: number } | null {
      const pl = put(maxL), pd = put(maxD), pm = put(moving), o = e.p_malloc(16);
      try {
        const ok = e.p_slide_area(pl, pd, pm, gw, gh, o), r = new Int32Array(mem(), o, 4);
        return ok ? { x0: r[0], y0: r[1], x1: r[2], y1: r[3] } : null;
      } finally { e.p_free(pl); e.p_free(pd); e.p_free(pm); e.p_free(o); }
    },
    /** A rectangle of a picture shrunk past the dark rows and columns at its edges, each edge by at most `limit` px (p_trim_dark). */
    trimDark(img: Img, x0: number, y0: number, x1: number, y1: number, limit: number, th = 40): { x0: number; y0: number; x1: number; y1: number } {
      const s = put(img.data), o = e.p_malloc(16);
      try { e.p_trim_dark(s, img.width, img.height, x0, y0, x1, y1, limit, th, o); const r = new Int32Array(mem(), o, 4); return { x0: r[0], y0: r[1], x1: r[2], y1: r[3] }; }
      finally { e.p_free(s); e.p_free(o); }
    },
    /** A face covered for good, in place (p_face_cover): the ellipse (cx, cy, rx, ry) whole and a feathered rim outside it — mode 0 blur
     *  (sigma `amount` px, twice), 1 pixelate (blocks of `amount` px, a safe mosaic seeded by `seed`), 2 solid (rgba: [r, g, b, a]). */
    faceCover(img: Img, cx: number, cy: number, rx: number, ry: number, mode: 0 | 1 | 2, amount: number, rgba: [number, number, number, number] = [0, 0, 0, 255], seed = 1): Img {
      const c = ((rgba[3] & 255) << 24 | (rgba[2] & 255) << 16 | (rgba[1] & 255) << 8 | (rgba[0] & 255)) >>> 0;
      return inplace(img, (p) => e.p_face_cover(p, img.width, img.height, cx, cy, rx, ry, mode, amount, c, seed >>> 0));
    },
    /** Where the text of a picture is (p_ink_window): the top-left corner of the ww × wh window holding the most ink
     *  (the middle when nothing stands out), and the share of it that is ink. */
    inkWindow(img: Img, ww: number, wh: number): { x: number; y: number; ink: number } {
      const s = put(img.data), o = e.p_malloc(8);
      try { const v = e.p_ink_window(s, img.width, img.height, ww, wh, o), r = new Int32Array(mem(), o, 2); return { x: r[0], y: r[1], ink: v / 10000 }; }
      finally { e.p_free(s); e.p_free(o); }
    },
    /** A page's outline refined against the photo (p_refine_quad): each edge fitted to where the brightness steps from
     *  outside to inside within ±search px of it, the corners where the fitted lines meet — outside the photo where the
     *  page runs off it. `edges`: how many were refitted (0: the corners as they were). */
    refineQuad(img: Img, corners: number[], search: number): { corners: number[]; edges: number } {
      const s = put(img.data), q = e.p_malloc(32), o = e.p_malloc(32);
      try { new Float32Array(mem(), q, 8).set(corners); const n = e.p_refine_quad(s, img.width, img.height, q, search, o); return { corners: Array.from(new Float32Array(mem(), o, 8)), edges: n }; }
      finally { e.p_free(s); e.p_free(q); e.p_free(o); }
    },
    /** Points of a picture on the flat surface of a reference (p_plane_map; Measure from a Photo): mm, the reference's corner TL at
     *  0, 0 and x along its first side (TL → TR); NaN beyond the surface's horizon. null when the corners make no rectangle. */
    planeMap(quad: number[], W: number, H: number, pts: number[][]): number[][] | null {
      const k = Math.max(1, pts.length), q = e.p_malloc(32), p = e.p_malloc(8 * k), o = e.p_malloc(8 * k);
      try {
        new Float32Array(mem(), q, 8).set(quad); new Float32Array(mem(), p, 2 * pts.length).set(pts.flat());
        if (!e.p_plane_map(q, W, H, p, pts.length, o)) return null;
        const f = new Float32Array(mem(), o, 2 * pts.length); return pts.map((_, i) => [f[2 * i], f[2 * i + 1]]);
      } finally { e.p_free(q); e.p_free(p); e.p_free(o); }
    },
    /** The shape of the rectangle a quad shows (p_rect_shape: Zhang and He) — its first side (TL → TR) to its second (TL → BL) —,
     *  with the principal point (u0, v0); `focal` (px) where the photo says it, else 0 and it is found from the quad: `found` 0 when
     *  it cannot be (seen square on, or corners that fit no camera). null when the quad is degenerate. */
    rectShape(quad: number[], u0: number, v0: number, focal = 0): { ratio: number; focal: number; found: number } | null {
      const q = e.p_malloc(32), o = e.p_malloc(12);
      try {
        new Float32Array(mem(), q, 8).set(quad);
        if (!e.p_rect_shape(q, u0, v0, focal, o)) return null;
        const r = new Float32Array(mem(), o, 3); return { ratio: r[0], focal: r[1], found: r[2] };
      } finally { e.p_free(q); e.p_free(o); }
    },
    /** One measurement on a reference's surface and its spread (p_measure): kind 0 a line through the points (its length), 1 a closed
     *  shape (its area, its perimeter), 2 a rectangle by its four corners (its width, height, diagonal) — mm, mm²; the spread from the
     *  corners jittered by sigC px, the points by sigP px, the reference's sides by their tolerances (mm, two standard deviations):
     *  `lo` – `hi` the 95 % range, `sd` half the 16 – 84 % range, `lost` the share of jitters beyond the horizon. null when it cannot be
     *  measured (a point beyond the horizon, corners that make no rectangle). */
    measure(quad: number[], W: number, H: number, tol: [number, number], pts: number[][], kind: 0 | 1 | 2, sigC: number, sigP: number, iters = 400): { value: number[]; lo: number[]; hi: number[]; sd: number[]; lost: number } | null {
      const n = pts.length, q = e.p_malloc(32), p = e.p_malloc(8 * Math.max(1, n)), o = e.p_malloc(52);
      try {
        new Float32Array(mem(), q, 8).set(quad); new Float32Array(mem(), p, 2 * n).set(pts.flat());
        if (!e.p_measure(q, W, H, tol[0], tol[1], p, n, kind, sigC, sigP, iters, o)) return null;
        const r = Array.from(new Float32Array(mem(), o, 13));
        return { value: r.slice(0, 3), lo: r.slice(3, 6), hi: r.slice(6, 9), sd: r.slice(9, 12), lost: r[12] };
      } finally { e.p_free(q); e.p_free(p); e.p_free(o); }
    },
    /** A reference's corners snapped to its edges, whichever side is lighter (p_snap_quad): along each edge the strongest step of
     *  brightness within ±search px, a line through them, the corners where the lines meet. `inside`: the corners lie inside the
     *  reference (seedQuad's) — each sample takes the first edge outwards (p_snap_quad_in: a tile's own edge, not the far side of its
     *  joint). `edges` 0: the corners as they were; `rms` how far the edges' points lie from their lines (px), `points` how many an
     *  edge had — what cornerSigma reads how surely the corners were placed from. */
    snapQuad(img: Img, corners: number[], search: number, inside = false): { corners: number[]; edges: number; rms: number; points: number } {
      const s = put(img.data), q = e.p_malloc(32), o = e.p_malloc(40);
      try {
        new Float32Array(mem(), q, 8).set(corners);
        const n = (inside ? e.p_snap_quad_in : e.p_snap_quad)(s, img.width, img.height, q, search, o), r = new Float32Array(mem(), o, 10);
        return { corners: Array.from(r.subarray(0, 8)), edges: n, rms: r[8], points: r[9] };
      }
      finally { e.p_free(s); e.p_free(q); e.p_free(o); }
    },
    /** The reference from a tap inside it (p_seed_quad): the region of the tapped colour kept inside the edges round it, its holes
     *  filled, the largest quadrilateral on its outline (TL, TR, BR, BL in photo pixels — roughly: snap them) and how well the region
     *  fills it (0.88 – 1); null when nothing round the tap is a quadrilateral clear of the photo's edges. */
    seedQuad(img: Img, x: number, y: number): { corners: number[]; fill: number } | null {
      const s = put(img.data), o = e.p_malloc(32);
      try { const f = e.p_seed_quad(s, img.width, img.height, x, y, o); return f > 0 ? { corners: Array.from(new Float32Array(mem(), o, 8)), fill: f / 100 } : null; }
      finally { e.p_free(s); e.p_free(o); }
    },
    /** A picture w × h drawn from another through H (3 × 3, row by row): its point (x, y) is the other's H·(x, y) — pixel i's middle at
     *  i + ½ —, read bilinearly (p_warp_h); outside the other, or where it is see-through, see-through black. */
    warpH(img: Img, H: number[], w: number, h: number): Img {
      const m = e.p_malloc(36);
      try { new Float32Array(mem(), m, 9).set(H); return into(img, w, h, (s, d) => e.p_warp_h(s, img.width, img.height, m, d, w, h)); }
      finally { e.p_free(m); }
    },
    /** The homography for warpH that draws the output frame Wo × Ho from a shot (p_album_map): the frame's point to the small frame
     *  ws × hs the shots were lined up in, through A (the first shot's small frame → this shot's; null: none), to the shot's pixels
     *  through its corners (TL, TR, BR, BL). null when the corners make no quadrilateral. */
    albumMap(quad: number[], ws: number, hs: number, A: number[] | null, Wo: number, Ho: number): number[] | null {
      const q = e.p_malloc(32), a = e.p_malloc(36), o = e.p_malloc(36);
      try {
        new Float32Array(mem(), q, 8).set(quad);
        if (A) new Float32Array(mem(), a, 9).set(A);
        return e.p_album_map(q, ws, hs, A ? a : 0, Wo, Ho, o) ? Array.from(new Float32Array(mem(), o, 9)) : null;
      } finally { e.p_free(q); e.p_free(a); e.p_free(o); }
    },
    /** Two straightened shots of one print lined up (p_align_h: Lucas–Kanade on a pyramid — a homography with a gain and an offset of
     *  the brightness, Tukey's weights, glare left out): H takes T's pixels to I's; `sigma` the residual's robust scale (levels), `used`
     *  the share of T's pixels compared at the finest level, `settled` whether it settled. null when they cannot be lined up. */
    alignH(T: Img, I: Img): { H: number[]; sigma: number; used: number; settled: boolean; iterations: number } | null {
      const t = put(T.data), i = put(I.data), o = e.p_malloc(36), f = e.p_malloc(16);
      try {
        if (!e.p_align_h(t, i, T.width, T.height, o, f)) return null;
        const r = new Float32Array(mem(), f, 4);
        return { H: Array.from(new Float32Array(mem(), o, 9)), sigma: r[0], used: r[1], settled: r[2] > 0, iterations: r[3] };
      } finally { e.p_free(t); e.p_free(i); e.p_free(o); e.p_free(f); }
    },
    /** Shots of one print drawn into one frame joined (p_fuse): each shot's colours matched to the first's, at every pixel the shots
     *  weighted by exp(−(L − L_min) / tau) of their brightness above the darkest — glare only adds light. `moved` the share of the print
     *  taken from other shots where the first shone, `gains` each shot's (r, g, b), `shone` each shot's share of the print where it shone. */
    fuse(stack: Img[], tau = 10): { img: Img; moved: number; gains: number[][]; shone: number[] } {
      const K = stack.length, w = stack[0].width, h = stack[0].height, n = w * h * 4;
      const s = e.p_malloc(K * n), o = e.p_malloc(n), f = e.p_malloc((1 + 4 * K) * 4);
      try {
        stack.forEach((im, k) => new Uint8Array(mem(), s + k * n, n).set(im.data));
        if (!e.p_fuse(s, K, w, h, tau, o, f)) throw new Error('The shots could not be joined');
        const r = new Float32Array(mem(), f, 1 + 4 * K);
        return { img: { data: take(o, n), width: w, height: h }, moved: r[0], gains: stack.map((_, k) => Array.from(r.subarray(1 + 3 * k, 4 + 3 * k))), shone: Array.from(r.subarray(1 + 3 * K, 1 + 4 * K)) };
      } finally { e.p_free(s); e.p_free(o); e.p_free(f); }
    },
    /** The prints in one picture — on a scanner's glass, a table, an album's page (p_find_prints): each one's corners (TL, TR, BR, BL in
     *  the picture's pixels; top to bottom, then left to right) and how well it fills them (0.85 – 1). `minDiff`: how far a print's
     *  colour must lie from the background's at least. */
    /** Handwriting Analysis: a straightened page of handwriting measured (wasm/imgproc/hand.c) — `feat`: the page's numbers in the order of
     *  FEATURES in src/lib/handwriting.ts (px unless said); `geo`: what to draw, records of 10 floats (lines, words, gaps, loops, strokes,
     *  pieces). `lines`: the lines found (0: too little writing; −1: out of memory). */
    handMeasure(img: Img, o: { geocap?: number; mask?: boolean } = {}): { lines: number; feat: Float32Array; geo: Float32Array; mask?: Uint8Array } {
      const geocap = o.geocap ?? 12000, s = put(img.data), f = e.p_malloc(64 * 4), g = e.p_malloc(geocap * 40), ng = e.p_malloc(4), m = o.mask ? e.p_malloc(img.width * img.height) : 0;
      try {
        const lines = e.p_hand_measure(s, img.width, img.height, f, g, geocap, ng, m), n = new Int32Array(mem(), ng, 1)[0];
        return { lines, feat: new Float32Array(mem().slice(f, f + 64 * 4)), geo: new Float32Array(mem().slice(g, g + n * 40)), mask: m ? new Uint8Array(mem().slice(m, m + img.width * img.height)) : undefined };
      } finally { e.p_free(s); e.p_free(f); e.p_free(g); e.p_free(ng); if (m) e.p_free(m); }
    },
    findPrints(img: Img, minDiff = 18, max = 32): { corners: number[]; fill: number }[] {
      const s = put(img.data), o = e.p_malloc(max * 32), f = e.p_malloc(max * 4);
      try {
        const n = e.p_find_prints(s, img.width, img.height, minDiff, o, f, max), q = new Float32Array(mem(), o, 8 * n), fl = new Float32Array(mem(), f, n);
        return Array.from({ length: n }, (_, i) => ({ corners: Array.from(q.subarray(8 * i, 8 * i + 8)), fill: fl[i] }));
      } finally { e.p_free(s); e.p_free(o); e.p_free(f); }
    },
    /** A faded print's colours stretched, channel by channel, from their 0.5 % to their 99.5 % point (p_auto_levels; `strength` 0 – 1),
     *  the points read inside `margin` (a share off each side: a print's white border left out of them). */
    autoLevels: (img: Img, strength = 1, margin = 0.08) => inplace(img, (p) => e.p_auto_levels(p, img.width, img.height, strength, margin)),
    /** How alike two pictures of one size are (p_ncc): the correlation of their luma over the pixels both have (−1 – 1). */
    ncc(a: Img, b: Img): number {
      const p = put(a.data), q = put(b.data);
      try { return e.p_ncc(p, q, a.width, a.height); } finally { e.p_free(p); e.p_free(q); }
    },
    /** A reference's surface drawn straight (p_plane_warp): w × h px, pixel (x, y) the surface's point (x0 + (x + ½)·mpp,
     *  y0 + (y + ½)·mpp) mm read from the picture; outside it, or beyond the horizon, `fill` (0xAABBGGRR). null when the corners make
     *  no rectangle. */
    planeWarp(img: Img, quad: number[], W: number, H: number, x0: number, y0: number, mpp: number, w: number, h: number, fill = 0xffffffff): Img | null {
      const q = e.p_malloc(32); let ok = 0;
      try {
        new Float32Array(mem(), q, 8).set(quad);
        const out = into(img, w, h, (s, d) => { ok = e.p_plane_warp(s, img.width, img.height, q, W, H, x0, y0, mpp, d, w, h, fill >>> 0); });
        return ok ? out : null;
      } finally { e.p_free(q); }
    },
    /** The letters of a picture inside an outline (TL, TR, BR, BL, px) and outside it (p_quad_text): a page's outline
     *  holds nearly all of them. */
    quadText(img: Img, corners: number[]): { inside: number; outside: number } {
      const s = put(img.data), qp = e.p_malloc(32), o = e.p_malloc(8);
      try {
        new Float32Array(mem(), qp, 8).set(corners);
        e.p_quad_text(s, img.width, img.height, qp, o);
        const v = new Int32Array(mem(), o, 2);
        return { inside: v[0], outside: v[1] };
      } finally { e.p_free(s); e.p_free(qp); e.p_free(o); }
    },
    /** What lay round a straightened page along its edges (a strip of the desk, a screen's bezel) painted the paper's
     *  colour (p_clear_border): `maxfrac` of the page at most from each edge. */
    clearBorder(img: Img, maxfrac = 0.03): { img: Img; painted: number } {
      const p = put(img.data);
      try {
        const painted = e.p_clear_border(p, img.width, img.height, maxfrac);
        return { img: { width: img.width, height: img.height, data: new Uint8ClampedArray(mem().slice(p, p + img.data.length)) }, painted };
      } finally { e.p_free(p); }
    },
    /** A watermark washed over a page set upright and cleaned up (p_clear_wash; to-do #18): when the ink has a second,
     *  lighter level of its own, its broad strokes painted the paper's colour; `band` = the grey taken (luma), `painted` =
     *  pixels (0: no watermark found, the page as it was). */
    clearWash(img: Img): { img: Img; painted: number; band: [number, number] } {
      const p = put(img.data), o = e.p_malloc(12);
      try {
        e.p_clear_wash(p, img.width, img.height, o);
        const v = new Int32Array(mem(), o, 3);
        return { img: { width: img.width, height: img.height, data: new Uint8ClampedArray(mem().slice(p, p + img.data.length)) }, painted: v[0], band: [v[1], v[2]] };
      } finally { e.p_free(p); e.p_free(o); }
    },
    /** Ruled lines and list marks painted the paper's colour on a page set upright and cleaned up (p_clear_marks; to-do
     *  #18): what — bit 0 the lines (a table's grid, rules, underlines), bit 1 the marks (● ○ ■ □ ☐ ☑ … at a line's start
     *  before a gap wider than its word spaces), bit 2 count the columns of text; `lines` = pixels cleared (`inner`: of
     *  lines inside the page, not along its edges), `marks` = marks cleared, `xh` = the x-height found, `slant` in
     *  degrees, `columns` = the columns of text (1: one, or not counted); `list`: every mark cleared, where it stood and
     *  what it was (the OCR tab puts them back at the start of their lines — to-do #31); `labels`: a list's labels kept
     *  where a mark would have been cleared (a soft "a." or "ii.": letters, not marks). */
    clearMarks(img: Img, what = 3): { img: Img; lines: number; inner: number; marks: number; xh: number; slant: number; columns: number; list: ListMark[]; labels: number } {
      const p = put(img.data), o = e.p_malloc(32), L = e.p_malloc(MAX_MARKS * 20);
      try {
        new Int32Array(mem(), o, 8).fill(0); // an output a module does not write reads 0 (an older build has no labels: out[7])
        e.p_clear_marks(p, img.width, img.height, what, o, L, MAX_MARKS);
        const v = Array.from(new Int32Array(mem(), o, 8)), m = new Int32Array(mem(), L, v[6] * 5), list: ListMark[] = [];
        for (let k = 0; k < v[6]; k++) list.push({ x0: m[5 * k], y0: m[5 * k + 1], x1: m[5 * k + 2], y1: m[5 * k + 3], kind: m[5 * k + 4] });
        return { img: { width: img.width, height: img.height, data: new Uint8ClampedArray(mem().slice(p, p + img.data.length)) }, lines: v[0], inner: v[5], marks: v[1], xh: v[2], slant: v[3] / 100, columns: v[4], list, labels: v[7] };
      } finally { e.p_free(p); e.p_free(o); e.p_free(L); }
    },
    /** Which way up the text of a picture stands (p_text_turns): the quarter turns to the right that set it upright
     *  (0–3), -1 when there is too little text to say, -2 when the lines' axis is clear but not which end is up; with
     *  the evidence — neighbour votes along / across the lines, letters sticking out on the low / high side, letters,
     *  `across0`: the lines run across the picture (else up and down it), and `slant`: the lines' angle from the nearer
     *  axis in degrees, −45 … 45 (positive: falling to the right). */
    textTurns(img: Img): { turns: number; along: number; across: number; up: number; down: number; letters: number; across0: boolean; slant: number } {
      const s = put(img.data), o = e.p_malloc(32);
      try {
        const t = e.p_text_turns(s, img.width, img.height, o), v = new Int32Array(mem(), o, 8);
        return { turns: t, along: v[1], across: v[2], up: v[3], down: v[4], letters: v[5], across0: v[6] === 1, slant: v[7] / 100 };
      } finally { e.p_free(s); e.p_free(o); }
    },
    /** The lines' direction from projection profiles (p_text_lines): `turns` 0–3 (the quarter turns to the right that
     *  set the text upright once levelled), -1 when no direction stands out, -2 when it does but not which side is the
     *  top; `angle`: the lines' direction in degrees from the x axis toward y (−90 < angle ≤ 90); `contrast`: how much
     *  sharper the profile is along the lines than across them; `low` / `high`: the ink beside the x-height band on
     *  either side; `pitch` (px) and its `strength`; `ink`: the ink pixels used. */
    textLines(img: Img): { turns: number; angle: number; contrast: number; low: number; high: number; pitch: number; strength: number; ink: number } {
      const s = put(img.data), o = e.p_malloc(32);
      try {
        const t = e.p_text_lines(s, img.width, img.height, o), v = new Float32Array(mem(), o, 8);
        return { turns: t, angle: v[0], contrast: v[1], low: v[2], high: v[3], pitch: v[4], strength: v[5], ink: v[6] };
      } finally { e.p_free(s); e.p_free(o); }
    },
    /** Perspective-correct the quad (TL,TR,BR,BL in source px) into a w×h image. */
    warp(img: Img, corners: number[], w: number, h: number): Img {
      const qp = e.p_malloc(32); new Float32Array(mem(), qp, 8).set(corners.slice(0, 8));
      try { return into(img, w, h, (s, d) => { if (!e.p_warp_quad(s, img.width, img.height, d, w, h, qp)) throw new Error('Those corners do not form a usable page outline.'); }); } finally { e.p_free(qp); }
    },
    docEnhance: (img: Img, mode: 0 | 1 | 2) => inplace(img, (p) => e.p_doc_enhance(p, img.width, img.height, mode)),
    /** the Magnifier's looks (0 as it is, 1 grey with contrast, 2 white on black, 3 yellow on black, 4 black on yellow) — as CSS draws them */
    look: (img: Img, mode: 0 | 1 | 2 | 3 | 4, contrast: number) => inplace(img, (p) => e.p_look(p, n(img), mode, Math.round(contrast * 100))),
    // ---- PaddleOCR around its networks (the second reader for soft photos: src/lib/paddle.ts)
    /** cv2.resize with INTER_LINEAR (8-bit RGBA). */
    resizeLinear: (img: Img, w: number, h: number) => into(img, w, h, (s, d) => e.p_resize_linear(s, img.width, img.height, d, w, h)),
    /** A network's input (p_net_planes): the picture resized to w × h (INTER_LINEAR, 8-bit), as planes B, G, R of
     *  v / 127.5 − 1, `pw` wide (the columns from w on 0). */
    netPlanes(img: Img, w: number, h: number, pw = w): Float32Array {
      const s = put(img.data), o = e.p_malloc(pw * h * 12);
      try { e.p_net_planes(s, img.width, img.height, w, h, pw, o); return new Float32Array(mem().slice(o, o + pw * h * 12)); } finally { e.p_free(s); e.p_free(o); }
    },
    /** The boxes of text in the detector's w × h probability map, scaled to the dw × dh picture it was made from
     *  (p_db_boxes: RapidOCR's DBPostProcess): corners TL, TR, BR, BL and the mean probability inside. */
    dbBoxes(prob: Float32Array, w: number, h: number, dw: number, dh: number, o: { thresh?: number; boxThresh?: number; unclip?: number; maxCandidates?: number } = {}): Array<{ box: number[]; score: number }> {
      const max = o.maxCandidates ?? 1000, pp = e.p_malloc(prob.length * 4), op = e.p_malloc(max * 36);
      try {
        new Float32Array(mem(), pp, prob.length).set(prob);
        const k = e.p_db_boxes(pp, w, h, o.thresh ?? 0.3, o.boxThresh ?? 0.5, o.unclip ?? 1.6, max, dw, dh, op, max), v = new Float32Array(mem(), op, k * 9), r: Array<{ box: number[]; score: number }> = [];
        for (let i = 0; i < k; i++) r.push({ box: Array.from(v.subarray(i * 9, i * 9 + 8)), score: v[i * 9 + 8] });
        return r;
      } finally { e.p_free(pp); e.p_free(op); }
    },
    /** A line of text cut out and straightened (p_crop_quad: get_rotate_crop_image — bicubic, a tall crop turned a
     *  quarter to the left); null for a quad of no size. */
    cropQuad(img: Img, quad: number[]): Img | null {
      const s = put(img.data), qp = e.p_malloc(32), wp = e.p_malloc(8);
      try {
        new Float32Array(mem(), qp, 8).set(quad.slice(0, 8));
        if (!e.p_crop_quad(s, img.width, img.height, qp, 0, wp)) return null;
        const [w, h] = Array.from(new Int32Array(mem(), wp, 2)), d = e.p_malloc(w * h * 4);
        try { e.p_crop_quad(s, img.width, img.height, qp, d, wp); return { data: take(d, w * h * 4), width: w, height: h }; } finally { e.p_free(d); }
      } finally { e.p_free(s); e.p_free(qp); e.p_free(wp); }
    },
    /** CTC's greedy reading of one line of the recogniser's output (T steps × C classes): the classes kept, their
     *  probabilities and steps (p_ctc). */
    ctc(probs: Float32Array, T: number, C: number): { cls: Int32Array; prob: Float32Array; step: Int32Array } {
      const pp = e.p_malloc(T * C * 4), cp = e.p_malloc(T * 4), rp = e.p_malloc(T * 4), sp = e.p_malloc(T * 4);
      try {
        new Float32Array(mem(), pp, T * C).set(probs.subarray(0, T * C));
        const n = e.p_ctc(pp, T, C, cp, rp, sp);
        return { cls: new Int32Array(mem().slice(cp, cp + n * 4)), prob: new Float32Array(mem().slice(rp, rp + n * 4)), step: new Int32Array(mem().slice(sp, sp + n * 4)) };
      } finally { e.p_free(pp); e.p_free(cp); e.p_free(rp); e.p_free(sp); }
    },
    /** the picture's opaque pixels in k flat colours (k-means in CIE Lab; edges evened out `smooth` times; areas under `minArea` px
     *  taken in by their neighbours); pixels with alpha < 128 transparent. The palette: [r, g, b] of each colour used. */
    clipFlat(img: Img, k: number, minArea: number, smooth: number): { img: Img; palette: Array<[number, number, number]> } {
      const p = put(img.data), pal = e.p_malloc(64 * 4);
      try {
        e.p_clip_flat(p, img.width, img.height, k, minArea, smooth, pal);
        const pb = new Uint8Array(mem().slice(pal, pal + 64 * 4)), palette: Array<[number, number, number]> = [];
        for (let j = 0; j < 64; j++) if (pb[j * 4 + 3]) palette.push([pb[j * 4], pb[j * 4 + 1], pb[j * 4 + 2]]);
        return { img: { data: take(p, img.data.length), width: img.width, height: img.height }, palette };
      } finally { e.p_free(p); e.p_free(pal); }
    },
    /** a mask (0 / 255) with islands and holes under `minArea` px taken in and its edge evened out; and how many pixels are on */
    clipMask(mask: Uint8Array, w: number, h: number, minArea: number, smooth: number): { mask: Uint8Array; on: number } {
      const p = put(mask);
      try { const on = e.p_clip_mask(p, w, h, minArea, smooth); return { mask: new Uint8Array(mem().slice(p, p + w * h)), on }; } finally { e.p_free(p); }
    },
    /** a mask (0 … 255, w × h) as the picture's alpha */
    clipApply(img: Img, mask: Uint8Array): Img {
      const m = put(mask);
      try { return inplace(img, (p) => e.p_clip_apply(p, m, img.width, img.height)); } finally { e.p_free(m); }
    },
    /** `img` with the alpha of `from` (the same size) */
    clipAlpha(img: Img, from: Img): Img {
      if (from.width !== img.width || from.height !== img.height) throw new Error('clipAlpha: the two pictures differ in size');
      const fp = put(from.data);
      try { return inplace(img, (p) => e.p_clip_alpha(p, fp, img.width, img.height)); } finally { e.p_free(fp); }
    },
    /** black where the picture is opaque, white elsewhere */
    clipSilhouette: (img: Img) => inplace(img, (p) => e.p_clip_silhouette(p, img.width, img.height)),
    /** the clip art's ink lines (DoG at `sigma` px, darker than `thr` 0 … 1, specks under `minArea` px left out) as black on white */
    clipLines(img: Img, sigma: number, thr: number, minArea: number): { img: Img; on: number } {
      let on = 0;
      const out = inplace(img, (p) => { on = e.p_clip_lines(p, img.width, img.height, sigma, thr, Math.round(minArea)); });
      return { img: out, on };
    },
    /** black and white by luminance (on white where see-through) at threshold t (< 0: Otsu's); the threshold used */
    bw(img: Img, t = -1, invert = false): { img: Img; threshold: number } {
      let threshold = 0;
      const out = inplace(img, (p) => { threshold = e.p_bw(p, img.width, img.height, Math.round(t), invert ? 1 : 0); });
      return { img: out, threshold };
    },
    /** U²-Net's input planes (d × d, rembg's normalisation) */
    u2Planes(img: Img, d = 320): Float32Array {
      const s = put(img.data), o = e.p_malloc(d * d * 3 * 4);
      try { e.p_u2_planes(s, img.width, img.height, d, o); return new Float32Array(mem().slice(o, o + d * d * 3 * 4)); } finally { e.p_free(s); e.p_free(o); }
    },
    /** U²-Net's output stretched to 0 – 255 */
    u2Mask(prob: Float32Array): Uint8Array {
      const s = e.p_malloc(prob.length * 4), o = e.p_malloc(prob.length);
      try { new Float32Array(mem(), s, prob.length).set(prob); e.p_u2_mask(s, prob.length, o); return new Uint8Array(mem().slice(o, o + prob.length)); } finally { e.p_free(s); e.p_free(o); }
    },
    /** AnimeGAN v2's input (p_anime_in; the Cartoonizer's anime looks): RGB as v / 127.5 − 1, the last row and column repeated to
     *  W × H; NHWC, or planes R, G, B (`nchw`: the face portrait) */
    animeIn(img: Img, W: number, H: number, nchw: boolean): Float32Array {
      const s = put(img.data), o = e.p_malloc(W * H * 12);
      try { e.p_anime_in(s, img.width, img.height, W, H, nchw ? 1 : 0, o); return new Float32Array(mem().slice(o, o + W * H * 12)); } finally { e.p_free(s); e.p_free(o); }
    },
    /** its output (W × H, NHWC or planes) → the w × h picture (p_anime_out): (v + 1) × 127.5 held to 0 … 255, truncated */
    animeOut(out: Float32Array, W: number, H: number, nchw: boolean, w: number, h: number): Img {
      const s = e.p_malloc(out.length * 4), o = e.p_malloc(w * h * 4);
      try { new Float32Array(mem(), s, out.length).set(out); e.p_anime_out(s, W, H, nchw ? 1 : 0, w, h, o); return { data: new Uint8ClampedArray(mem().slice(o, o + w * h * 4)), width: w, height: h }; } finally { e.p_free(s); e.p_free(o); }
    },
    histogram(img: Img) { const s = put(img.data), o = e.p_malloc(4096); try { e.p_histogram(s, n(img), o); return new Uint32Array(mem().slice(o, o + 4096)); } finally { e.p_free(s); e.p_free(o); } },
    /** The views of a scrolling screenshot, w × h each, placed against the one kept before (p_scroll_match; to-do #28).
     *  Two frames and their row signatures stay in the module's memory: `first` and `keep` say which is the reference. */
    scrollMatcher(w: number, h: number) {
      const K = e.p_scroll_bands(w), bytes = w * h * 4;
      let pa = e.p_malloc(bytes), pb = e.p_malloc(bytes), sa = e.p_malloc(h * K * 4), sb = e.p_malloc(h * K * 4);
      const out = e.p_malloc(36);
      const load = (px: Uint8ClampedArray, to: number, sig: number) => { new Uint8Array(mem(), to, bytes).set(px.subarray(0, bytes)); e.p_scroll_sig(to, w, h, sig); };
      return {
        /** the first view: the reference of the next */
        first(px: Uint8ClampedArray) { load(px, pa, sa); },
        /** a new view against the reference; `prior` = the shift expected, if any; `cap` = the fewest rows that stayed put
         *  at the top and the bottom so far (−1: none known) */
        match(px: Uint8ClampedArray, prior?: number, cap: { top: number; bottom: number } = { top: -1, bottom: -1 }): ScrollFit {
          load(px, pb, sb);
          e.p_scroll_match(pa, sa, pb, sb, w, h, prior ?? 0, prior === undefined ? 0 : 1, cap.top, cap.bottom, out);
          const o = new Int32Array(mem(), out, 9);
          return { status: o[0], d: o[1], top: o[2], bottom: o[3], fit: o[4] / 1e4, other: o[5] / 1e4, mean: o[6] / 1000, bad: o[7] / 1e6, overlap: o[8] };
        },
        /** the view just matched becomes the reference */
        keep() { [pa, pb] = [pb, pa]; [sa, sb] = [sb, sa]; },
        /** rows y0 … y1 − 1 of the reference (`kept`) or of the view just matched — copies */
        rows(y0: number, y1: number, kept = false) { const p = kept ? pa : pb; return new Uint8ClampedArray(mem().slice(p + y0 * w * 4, p + y1 * w * 4)); },
        free() { for (const p of [pa, pb, sa, sb, out]) e.p_free(p); pa = pb = sa = sb = 0; },
      };
    },
    /** The Long Screenshot Stitcher's screenshots (potentials #87; wasm/imgproc/stitch.c): each one's row signatures stay in the
     *  module's memory under its id, so that every pair is compared without copying them again. */
    stitcher() {
      const shots = new Map<number, { h: number; K: number; s: number; t: number; m: number }>();
      const out = e.p_malloc(56);
      const get = (id: number) => { const x = shots.get(id); if (!x) throw new Error(`no screenshot ${id}`); return x; };
      return {
        /** a screenshot's rows (its pixels are not kept); returns the bands a row is known by. `smooth`: each band over
         *  three rows (a soft copy, sent through a chat app) */
        add(id: number, img: Img, smooth = false): number {
          const p = put(img.data), h = img.height, K = e.p_scroll_bands(img.width);
          const s = e.p_malloc(h * K * 4), t = e.p_malloc(h * 4), m = e.p_malloc(h * 4);
          try { e.p_st_rows(p, img.width, h, smooth ? 1 : 0, s, t, m); } finally { e.p_free(p); }
          shots.get(id) && this.remove(id);
          shots.set(id, { h, K, s, t, m });
          return K;
        },
        /** where b stands against a (p_st_pair): b's row y shows a's row y + shift */
        pair(ia: number, ib: number, tol = 64): StitchPair {
          const A = get(ia), B = get(ib);
          if (A.K !== B.K) throw new Error('screenshots of different widths');
          e.p_st_pair(A.s, A.t, A.m, A.h, B.s, B.t, B.m, B.h, A.K, tol, out);
          const o = new Int32Array(mem(), out, 14);
          return { found: o[0] === 1, d: o[1], f: o[2] / 4, shift: o[1] + o[2] / 4, score: o[3], other: o[4], y0: o[5], y1: o[6], matched: o[7], missed: o[8], same: o[9] / 1000, votes: o[10], otherShift: o[11] / 4, allMatched: o[12], allMissed: o[13] };
        },
        /** b's rows that match a's at the same place (p_st_same): 0 no, 1 yes, 2 yes and the row has detail */
        same(ia: number, ib: number, tol = 64): Uint8Array {
          const A = get(ia), B = get(ib);
          if (A.h !== B.h || A.K !== B.K) return new Uint8Array(B.h);
          const o = e.p_malloc(B.h);
          try { e.p_st_same(A.s, B.s, B.t, B.h, B.K, tol, o); return new Uint8Array(mem().slice(o, o + B.h)); } finally { e.p_free(o); }
        },
        remove(id: number) { const x = shots.get(id); if (x) { e.p_free(x.s); e.p_free(x.t); e.p_free(x.m); shots.delete(id); } },
        free() { for (const id of [...shots.keys()]) this.remove(id); e.p_free(out); },
      };
    },
    /** where to join a (above) and b (below; b's row y shows a's row y + d) between b's rows y0 and y1 (p_st_seam) */
    stitchSeam(a: Img, b: Img, d: number, y0: number, y1: number): { row: number; here: number; mean: number; off: number } {
      const pa = put(a.data), pb = put(b.data), o = e.p_malloc(16);
      try {
        e.p_st_seam(pa, a.height, pb, b.height, a.width, Math.round(d), Math.round(y0), Math.round(y1), o);
        const r = new Int32Array(mem(), o, 4);
        return { row: r[0], here: r[1] / 1000, mean: r[2] / 1000, off: r[3] / 1e6 };
      } finally { e.p_free(pa); e.p_free(pb); e.p_free(o); }
    },
  };
}
export type Imgproc = ReturnType<typeof bindImgproc>;
/** Where screenshot b stands against a (p_st_pair): `found` a shift; b's row y shows a's row y + shift (shift = d + f, f a
 *  quarter of a row at a time); the stretch they share (b's rows y0 … y1), its score and the best of any other shift; the
 *  rows with detail matched and not in it; `same` the share of b's rows with detail that match a's at the same place (a
 *  duplicate: near 1; −0.001 for other heights); the shift's votes; the best other shift (0: none) — where rows repeat; over
 *  all the rows the shift lays over each other, rows matched and not (a coincidence sits among rows that do not match). */
export interface StitchPair { found: boolean; d: number; f: number; shift: number; score: number; other: number; y0: number; y1: number; matched: number; missed: number; same: number; votes: number; otherShift: number; allMatched: number; allMissed: number }
/** Floats per page in p_book_fit's answer (wasm/imgproc/flatten.c, FB_REC). */
export const BOOK_REC = 26;
/** A page bookFit found: its model (rec, as p_book_render takes it), the flat page in model units (x0, y0, x1, y1), the
 *  photo's scale there (normalised units per model unit: × half a photo's longer side = its pixels per unit), the fit's
 *  error in px of the working picture (after and before), the lines and samples it was fitted to, which page. */
export interface BookPage { rec: number[]; rect: number[]; scale: number; rms: number; rms0: number; spans: number; samples: number; iterations: number; side: 'whole' | 'left' | 'right'; pitch: number }
/** bookFit's answer: the pages (none when no lines of text were found), the gutter of a spread (x, y at the text's top and
 *  bottom, in the given picture's pixels), the spans and blobs found, the working scale, and the samples fitted to (u, v
 *  normalised — half the picture's longer side = 1, from its middle; the line; the page: 0 whole, 1 left, 2 right). */
export interface BookFit { pages: BookPage[]; gutter: number[] | null; spans: number; blobs: number; work: number; points: number[][] }
/** What p_scroll_match found (see imgproc.c): status 0 nothing moved, 1 a shift, 2 nothing fits, 3 more than one fits
 *  (the nearest the expected one given), 4 too little in the overlap to tell; d the shift in rows; the rows that stay put
 *  at the top and the bottom; the fit (0 = the same) and the best other; the overlap's pixels: mean |Δ| of a channel and
 *  the share of pixels off by more than 24; its rows. */
export interface ScrollFit { status: number; d: number; top: number; bottom: number; fit: number; other: number; mean: number; bad: number; overlap: number }

// ------------------------------------------------------------------ worker client (browser)
let worker: Worker | null = null, seq = 0;
const pending = new Map<number, { resolve: (v: any) => void; reject: (e: Error) => void }>();
type Ops = Omit<Imgproc, never>;
/** Call any imgproc op in the worker: await imgproc('cartoon', img, 12, 0.9, 2) */
export function imgproc<K extends keyof Ops>(op: K, ...args: Parameters<Ops[K]>): Promise<ReturnType<Ops[K]>> {
  if (!worker) {
    worker = trackWorker(new Worker(new URL('../workers/imgproc.worker.ts', import.meta.url), { type: 'module' }), 'imgproc-worker', () => { pending.clear(); worker = null; });
    worker.onmessage = (e) => { const p = pending.get(e.data.id); if (!p) return; pending.delete(e.data.id); e.data.error ? p.reject(new Error(e.data.error)) : p.resolve(e.data.result); };
    worker.onerror = (e) => { for (const p of pending.values()) p.reject(new Error(e.message || 'Image worker failed')); pending.clear(); worker = null; };
  }
  const id = ++seq;
  const plain = args.map((a: any) => (a && a.data instanceof Uint8ClampedArray && 'width' in a ? { data: a.data, width: a.width, height: a.height } : a));
  return new Promise((resolve, reject) => { pending.set(id, { resolve, reject }); worker!.postMessage({ id, op, args: plain }); });
}
let direct: Promise<Imgproc> | null = null;
/** Same-thread binding for tiny, latency-sensitive ops (e.g. live preview on small images). */
export const imgprocDirect = () => { if (!direct) { direct = instantiateWasi(wasmUrl).then((x) => bindImgproc(x.exports)); onLeave('imgproc-direct', () => (direct = null)); } return direct; };
export const toImageData = (img: Img) => new ImageData(new Uint8ClampedArray(img.data), img.width, img.height);
