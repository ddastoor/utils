// The Duplicate Photo Finder's worker: a photo decoded by the browser (its EXIF turn applied), squeezed whole to 320 × 320
// and hashed with Meta's PDQ (imgproc.wasm, pdq.c); the nearest photos of a few rows of photos (p_pdq_near, on hashes kept
// here); a pair of photos compared pixel by pixel (dup.c) — each photo's grey 320 × 320 kept for the next pairs (the last
// LRU photos); a thumbnail. Several of these run at once; each ends with the tab.
import { instantiateWasi } from '../wasm/wasi';
import { bindImgproc } from '../wasm/imgproc';
import wasmUrl from '../wasm/bin/imgproc.wasm?url';

const SIDE = 320, LRU = 48;
/** The long side of the stand-in kept for a photo the worker cannot decode (HEIC): see hashRgba (src/lib/dupphotos.ts STAND). */
const STAND = 640;
let ex: any = null, ip: ReturnType<typeof bindImgproc> | null = null;
const engine = async () => {
  if (!ip) { ex = (await instantiateWasi(wasmUrl)).exports; ip = bindImgproc(ex); }
  return ip!;
};

/** The photo decoded upright and squeezed to SIDE × SIDE (RGBA), and its own size. */
async function square(blob: Blob): Promise<{ rgba: Uint8ClampedArray; w: number; h: number }> {
  const bmp = await createImageBitmap(blob, { imageOrientation: 'from-image' } as any);
  try {
    const c = new OffscreenCanvas(SIDE, SIDE), g = c.getContext('2d', { willReadFrequently: true })!;
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    g.fillStyle = '#fff'; g.fillRect(0, 0, SIDE, SIDE); // a see-through picture on white, as it is seen
    g.drawImage(bmp, 0, 0, SIDE, SIDE);
    return { rgba: g.getImageData(0, 0, SIDE, SIDE).data, w: bmp.width, h: bmp.height };
  } finally { bmp.close(); }
}
const greyOf = (rgba: Uint8ClampedArray) => {
  const g = new Uint8Array(rgba.length / 4);
  for (let i = 0; i < g.length; i++) g[i] = (299 * rgba[4 * i] + 587 * rgba[4 * i + 1] + 114 * rgba[4 * i + 2] + 500) / 1000;
  return g;
};
// each turn as dup.c's dup_turn makes it, as a canvas transform in the source's own width and height (the tab's compare view
// draws with the same), and whether it swaps the sides
const XF: Array<(w: number, h: number) => [number, number, number, number, number, number]> = [
  () => [1, 0, 0, 1, 0, 0], (w) => [0, -1, 1, 0, 0, w], (w, h) => [-1, 0, 0, -1, w, h], (_w, h) => [0, 1, -1, 0, h, 0],
  (_w, h) => [1, 0, 0, -1, 0, h], (w) => [-1, 0, 0, 1, w, 0], () => [0, 1, 1, 0, 0, 0], (w, h) => [0, -1, -1, 0, h, w],
];
const SWAP = [false, true, false, true, false, false, true, true];
/** A photo decoded upright at the size that, turned by `turn`, is w × h, then turned — its grey levels. */
async function drawn(blob: Blob, turn: number, w: number, h: number): Promise<Uint8Array> {
  const bw = SWAP[turn] ? h : w, bh = SWAP[turn] ? w : h;
  const bmp = await createImageBitmap(blob, { imageOrientation: 'from-image', resizeWidth: bw, resizeHeight: bh, resizeQuality: 'high' } as any);
  try {
    const c = new OffscreenCanvas(w, h), g = c.getContext('2d', { willReadFrequently: true })!;
    g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
    g.setTransform(...XF[turn](bw, bh));
    g.drawImage(bmp, 0, 0);
    return greyOf(g.getImageData(0, 0, w, h).data);
  } finally { bmp.close(); }
}

// the photos' grey squares, the last LRU used (a Map keeps the order they were put in)
const greys = new Map<number, Uint8Array>();
async function grey(i: number, blob: Blob): Promise<Uint8Array> {
  let g = greys.get(i);
  if (g) { greys.delete(i); greys.set(i, g); return g; }
  g = greyOf((await square(blob)).rgba);
  greys.set(i, g);
  while (greys.size > LRU) greys.delete(greys.keys().next().value!);
  return g;
}

let hashes: Uint8Array | null = null, quality: Int32Array | null = null;

const ops: Record<string, (...a: any[]) => Promise<any>> = {
  /** a photo's PDQ hashes and size; null when the browser cannot decode it (HEIC: the page decodes it) */
  async hash(blob: Blob) {
    const e = await engine();
    let s;
    try { s = await square(blob); } catch { return null; }
    const r = e.pdq({ data: s.rgba, width: SIDE, height: SIDE });
    return { quality: r.quality, hashes: r.hashes, w: s.w, h: s.h };
  },
  /** the hashes of every photo, kept here for `near` */
  async setHashes(h: Uint8Array, q: Int32Array) { hashes = h; quality = q; return q.length; },
  /** each of photos i0 … i1 − 1: its k nearest within maxd bits (j, distance, turn) */
  async near(i0: number, i1: number, maxd: number, turns: number, k: number) {
    const e = await engine();
    if (!hashes || !quality) throw new Error('no hashes');
    return e.pdqNear(hashes, quality, i0, i1, maxd, turns, 0, k);
  },
  /** two photos compared: i's and j's blobs, j turned by `turn` */
  async check(i: number, a: Blob, j: number, b: Blob, turn: number, wide: boolean, stop: number) {
    const e = await engine();
    let ga: Uint8Array, gb: Uint8Array;
    try { ga = await grey(i, a); gb = await grey(j, b); } catch { return null; }
    return e.dupCheck(ga, gb, SIDE, turn, wide, stop);
  },
  /** a finer look at two photos the check found to be the same picture: both at w × h (the smaller one's own size, at most
   *  1024 px long), b turned by `turn` to match a (p_dup_fine); null when one cannot be decoded */
  async fine(a: Blob, b: Blob, turn: number, w: number, h: number) {
    const e = await engine();
    let ga: Uint8Array, gb: Uint8Array;
    try { ga = await drawn(a, 0, w, h); gb = await drawn(b, turn, w, h); } catch { return null; }
    return e.dupFine(ga, gb, w, h);
  },
  /** a thumbnail: the photo upright, its long side `max` px, as a JPEG */
  async thumb(blob: Blob, max: number) {
    let bmp: ImageBitmap;
    try { bmp = await createImageBitmap(blob, { imageOrientation: 'from-image' } as any); } catch { return null; }
    try {
      const s = Math.min(1, max / Math.max(bmp.width, bmp.height)), w = Math.max(1, Math.round(bmp.width * s)), h = Math.max(1, Math.round(bmp.height * s));
      const c = new OffscreenCanvas(w, h), g = c.getContext('2d')!;
      g.imageSmoothingQuality = 'high'; g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
      g.drawImage(bmp, 0, 0, w, h);
      return await c.convertToBlob({ type: 'image/jpeg', quality: 0.82 });
    } finally { bmp.close(); }
  },
  /** what a photo the page decoded (HEIC) hashes as: its RGBA squeezed here */
  async hashRgba(data: Uint8ClampedArray | Uint8Array, w: number, h: number, thumbMax: number) {
    const e = await engine();
    const src = new OffscreenCanvas(w, h);
    // the pixels as they came (handed over by the page): a view, not a copy — a 12-megapixel photo is 48 MB
    const px = data instanceof Uint8ClampedArray ? data : new Uint8ClampedArray(data.buffer, data.byteOffset, data.byteLength);
    src.getContext('2d')!.putImageData(new ImageData(px as Uint8ClampedArray<ArrayBuffer>, w, h), 0, 0);
    const c = new OffscreenCanvas(SIDE, SIDE), g = c.getContext('2d', { willReadFrequently: true })!;
    g.imageSmoothingQuality = 'high'; g.fillStyle = '#fff'; g.fillRect(0, 0, SIDE, SIDE);
    g.drawImage(src, 0, 0, SIDE, SIDE);
    const sq = g.getImageData(0, 0, SIDE, SIDE).data;
    const r = e.pdq({ data: sq, width: SIDE, height: SIDE });
    // a stand-in for the next looks at this photo (the worker cannot decode the original): the photo in its own shape, at most
    // STAND px long — the square is drawn from it as from the photo, and the finer look reads it — and its thumbnail
    const ss = Math.min(1, STAND / Math.max(w, h)), sw = Math.max(1, Math.round(w * ss)), sh = Math.max(1, Math.round(h * ss));
    const st = new OffscreenCanvas(sw, sh), sg = st.getContext('2d')!;
    sg.imageSmoothingQuality = 'high'; sg.fillStyle = '#fff'; sg.fillRect(0, 0, sw, sh); sg.drawImage(src, 0, 0, sw, sh);
    const standIn = await st.convertToBlob({ type: 'image/jpeg', quality: 0.92 });
    const s = Math.min(1, thumbMax / Math.max(w, h)), tw = Math.max(1, Math.round(w * s)), th = Math.max(1, Math.round(h * s));
    const tc = new OffscreenCanvas(tw, th), tg = tc.getContext('2d')!;
    tg.imageSmoothingQuality = 'high'; tg.fillStyle = '#fff'; tg.fillRect(0, 0, tw, th); tg.drawImage(src, 0, 0, tw, th);
    return { quality: r.quality, hashes: r.hashes, w, h, standIn, thumb: await tc.convertToBlob({ type: 'image/jpeg', quality: 0.82 }) };
  },
};

self.onmessage = async (ev: MessageEvent<{ id: number; op: string; args: any[] }>) => {
  const { id, op, args } = ev.data;
  try {
    const result = await ops[op](...args);
    const transfer: Transferable[] = [];
    if (result?.hashes?.buffer) transfer.push(result.hashes.buffer);
    else if (result instanceof Int32Array) transfer.push(result.buffer);
    (self as any).postMessage({ id, result }, transfer);
  } catch (e: any) {
    (self as any).postMessage({ id, error: e?.message || String(e) });
  }
};
