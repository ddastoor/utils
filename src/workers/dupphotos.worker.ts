// The Duplicate Photo Finder's worker: a photo decoded by the browser (its EXIF turn applied), squeezed whole to 320 × 320
// and hashed with Meta's PDQ (imgproc.wasm, pdq.c); the nearest photos of a few rows of photos (p_pdq_near, on hashes kept
// here); a pair of photos compared pixel by pixel (dup.c) — each photo's grey 320 × 320 kept for the next pairs (the last
// LRU photos); a thumbnail. Several of these run at once; each ends with the tab.
import { instantiateWasi } from '../wasm/wasi';
import { bindImgproc } from '../wasm/imgproc';
import wasmUrl from '../wasm/bin/imgproc.wasm?url';

const SIDE = 320, LRU = 48;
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
  const g = new Uint8Array(SIDE * SIDE);
  for (let i = 0; i < g.length; i++) g[i] = (299 * rgba[4 * i] + 587 * rgba[4 * i + 1] + 114 * rgba[4 * i + 2] + 500) / 1000;
  return g;
};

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
  async hashRgba(data: Uint8ClampedArray, w: number, h: number, thumbMax: number) {
    const e = await engine();
    const src = new OffscreenCanvas(w, h);
    src.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(data), w, h), 0, 0);
    const c = new OffscreenCanvas(SIDE, SIDE), g = c.getContext('2d', { willReadFrequently: true })!;
    g.imageSmoothingQuality = 'high'; g.fillStyle = '#fff'; g.fillRect(0, 0, SIDE, SIDE);
    g.drawImage(src, 0, 0, SIDE, SIDE);
    const sq = g.getImageData(0, 0, SIDE, SIDE).data;
    const r = e.pdq({ data: sq, width: SIDE, height: SIDE });
    // a lossless stand-in for the next looks at this photo (the worker cannot decode the original), and its thumbnail
    const standIn = await c.convertToBlob({ type: 'image/png' });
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
