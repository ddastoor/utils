// GIF Maker's plan (no DOM: the unit suite runs it in Node): which moments of a video become the GIF's frames and how long each is shown, a
// photo slideshow's frames with their fades, the GIF's size, and how much a device can hold. The pictures are drawn by the browser (the
// video's frames by mediabunny's CanvasSink and WebCodecs, photos by a canvas); the GIF is gifski's (gifski-wasm, in src/workers/gif.worker.ts).

export type Play = 'forward' | 'backward' | 'boomerang';
export type Shape = 'as-is' | '1:1' | '4:5' | '9:16' | '16:9';

/** frames a second a GIF can keep: a browser shows a delay under 2 centiseconds as 10 — 50 is the most */
export const FPS = [5, 8, 10, 12, 15, 20, 25, 30, 50];
export const WIDTHS = [240, 320, 480, 640, 800, 1080];
export const SPEEDS = [0.25, 0.5, 1, 1.5, 2, 4];
export const SHAPES: Array<[Shape, string]> = [['as-is', 'As it is'], ['1:1', 'Square'], ['4:5', '4 : 5'], ['9:16', '9 : 16 (a story)'], ['16:9', '16 : 9']];
/** gifski holds about this many times the frames handed to it while it works (measured: 92 MB of frames → 602 MB of memory) */
export const GIFSKI_FACTOR = 6.5;
/** the frames' bytes a GIF may take: about 1 GB of gifski's memory on a PC, 420 MB on a phone */
export const MAX_BYTES = { pc: 160e6, phone: 64e6 };

/** How long each of n frames is shown at `fps`, in centiseconds (a GIF's unit), rounded so that the whole keeps time: 30 fps → 3, 4, 3, … */
export function centis(fps: number, n: number): number[] {
  const out: number[] = [];
  for (let k = 0; k < n; k++) out.push(Math.round(((k + 1) * 100) / fps) - Math.round((k * 100) / fps));
  return out;
}

/** a moment is read a tenth of a millisecond after it: a moment worked out as 0.19999999 s would otherwise give the frame before the
 *  one that begins at 0.2 s (far below any frame's length — 4 ms at 240 frames a second) */
export const NUDGE = 1e-4;

export interface VideoPlan {
  /** seconds of the video */ start: number; end: number;
  /** the GIF's frames a second */ fps: number;
  /** 2 = twice as fast as the video */ speed: number;
  play: Play;
}
/** The moments of the video to read (ascending), the GIF's frames as indices into them (in the order they play), and how long each GIF
 *  frame is shown (centiseconds). A GIF frame is the video's frame shown at its moment; at least 2 frames. */
export function videoPlan(p: VideoPlan): { times: number[]; order: number[]; cs: number[] } {
  const step = p.speed / p.fps, span = Math.max(0, p.end - p.start);
  const n = Math.max(2, Math.floor(span / step + 1e-9));
  const times = Array.from({ length: n }, (_, k) => p.start + k * step + NUDGE);
  const fwd = times.map((_, k) => k);
  const order = p.play === 'forward' ? fwd : p.play === 'backward' ? fwd.slice().reverse() : n > 2 ? [...fwd, ...fwd.slice(1, -1).reverse()] : fwd;
  return { times, order, cs: centis(p.fps, order.length) };
}

/** A GIF frame and how long it is shown: `id` the picture (a video frame's timestamp, a photo), `cs` centiseconds */
export interface Shown { id: number; cs: number }
/** Runs of one picture merged into one frame shown for all their time: a video with fewer frames than the GIF asks for (a slow motion, a
 *  GIF faster than the video) would otherwise repeat a frame — the same picture, once, for longer */
export function mergeRepeats(ids: number[], cs: number[]): Shown[] {
  const out: Shown[] = [];
  ids.forEach((id, k) => { const l = out[out.length - 1]; if (l && l.id === id) l.cs += cs[k]; else out.push({ id, cs: cs[k] }); });
  return out;
}

export interface PhotoFrame {
  /** the photo shown (index), and the one faded into (`b`, with `mix` of it: 0 < mix < 1) */
  a: number; b: number; mix: number;
  /** centiseconds */ cs: number;
}
/** A slideshow of `count` photos, each `each` seconds; with a fade, `fade` seconds of it go into the next photo at `fps` (a looping GIF also
 *  fades from the last photo back to the first). At least 2 frames. */
export function photoPlan(count: number, each: number, fade: number, fps: number, loop: boolean): PhotoFrame[] {
  const out: PhotoFrame[] = [];
  const total = (s: number) => Math.max(2, Math.round(s * 100));
  const nf = fade > 0 && count > 1 ? Math.max(1, Math.round(fade * fps)) : 0;
  const fadeCs = nf ? centis(fps, nf) : [];
  const fadeSum = fadeCs.reduce((a, b) => a + b, 0);
  for (let i = 0; i < count; i++) {
    const into = i + 1 < count ? i + 1 : loop && count > 1 ? 0 : -1;
    const fades = nf && into >= 0;
    out.push({ a: i, b: i, mix: 0, cs: Math.max(2, total(each) - (fades ? fadeSum : 0)) });
    if (fades) for (let k = 0; k < nf; k++) out.push({ a: i, b: into, mix: (k + 1) / (nf + 1), cs: fadeCs[k] });
  }
  if (out.length === 1) out.push({ ...out[0] }); // gifski needs 2 frames: one photo is shown in two halves
  if (count === 1) { const c = out[0].cs; out[0].cs = Math.max(2, Math.floor(c / 2)); out[1].cs = Math.max(2, c - out[0].cs); }
  return out;
}

/** The GIF's size for a picture of w × h: the shape cut from its middle, then `width` wide (never wider than the picture), even sides */
export function outSize(w: number, h: number, shape: Shape, width: number): { w: number; h: number } {
  const ar = shape === 'as-is' ? w / h : shape === '1:1' ? 1 : shape === '4:5' ? 4 / 5 : shape === '9:16' ? 9 / 16 : 16 / 9;
  const cw = Math.min(w, h * ar); // the crop's width in the picture's pixels
  const W = Math.max(2, Math.floor(Math.min(width, cw) / 2) * 2);
  return { w: W, h: Math.max(2, Math.round(W / ar / 2) * 2) };
}

/** Whether `frames` of w × h fit what this device can hold; the bytes, and in words when they do not */
export function budget(frames: number, w: number, h: number, phone: boolean): { bytes: number; ok: boolean; words: string } {
  const bytes = frames * w * h * 4, max = phone ? MAX_BYTES.phone : MAX_BYTES.pc;
  const mb = (b: number) => `${Math.round(b / 1e6)} MB`;
  return {
    bytes, ok: bytes <= max,
    words: bytes <= max ? '' : `That is ${frames.toLocaleString('en-GB')} frames of ${w} × ${h} — ${mb(bytes)} of pictures, more than this ${phone ? 'phone' : 'computer'} can turn into a GIF (${mb(max)}): make it shorter, smaller or fewer frames a second.`,
  };
}

/** About how long gifski takes (seconds): about a microsecond a pixel here — a busy picture takes longer */
export const estimateSeconds = (frames: number, w: number, h: number) => (frames * w * h) / 1e6;

/** The GIF's length in seconds */
export const lengthOf = (cs: number[]) => cs.reduce((a, b) => a + b, 0) / 100;
