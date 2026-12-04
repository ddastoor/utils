// The frames of a video, for the tabs that read them (Best Shot from a Video first): mediabunny (MPL-2.0, on the site) takes the file
// apart, the browser's own decoders (WebCodecs — compiled C++, the graphics card's where there is one) decode it, and mediabunny's
// CanvasSink draws each frame upright (a phone's rotation applied) at the size asked for.
import type { Input, InputVideoTrack, WrappedCanvas } from 'mediabunny';

export interface VideoInfo {
  /** seconds */ duration: number;
  /** as shown (a phone's rotation applied) */ width: number; height: number;
  /** frames a second (the packets' average) */ fps: number;
  codec: string;
  /** how far the stored picture is turned when shown (0, 90, 180, 270, clockwise) */ rotation: number;
}
export interface OpenVideo { info: VideoInfo; track: InputVideoTrack; input: Input; mb: typeof import('mediabunny') }

/** A video file opened: its first video track and what it is — refused in words when it is no video, has none, or this browser cannot
 *  decode it. `dispose()` the input when done with it. */
export async function openVideo(file: Blob): Promise<OpenVideo> {
  const mb = await import('mediabunny');
  const input = new mb.Input({ source: new mb.BlobSource(file), formats: mb.ALL_FORMATS });
  let track: InputVideoTrack | null;
  try { track = await input.getPrimaryVideoTrack(); } catch {
    input.dispose();
    throw new Error('This file is no video this browser can read — MP4, MOV, WebM and MKV are.');
  }
  if (!track) { input.dispose(); throw new Error('This file has no video in it.'); }
  if (!(await track.canDecode())) {
    const codec = track.codec || 'this kind of';
    input.dispose();
    throw new Error(`This browser cannot decode ${codec} video — Chrome and Edge decode the most kinds; or make it an MP4 (H.264) with the FFmpeg tab.`);
  }
  const [duration, stats] = await Promise.all([input.computeDuration(), track.computePacketStats(150)]);
  return { info: { duration, width: track.displayWidth, height: track.displayHeight, fps: stats.averagePacketRate || 0, codec: track.codec || '', rotation: track.rotation }, track, input, mb };
}

/** w × h made at most `max` on its long side (whole pixels, even — what encoders like — and never larger than the video) */
export function fitSize(w: number, h: number, max: number): { w: number; h: number } {
  const s = Math.min(1, max / Math.max(w, h));
  return { w: Math.max(2, Math.floor((w * s) / 2) * 2), h: Math.max(2, Math.floor((h * s) / 2) * 2) };
}

/** The times to look at in each window of `win` seconds: every frame (when the video has few in a window: null — read them all),
 *  or `per` times spread evenly across each window (a long video: the frames between them are not decoded for nothing). */
export function sampleTimes(duration: number, fps: number, win: number, per = 10): number[] | null {
  if (!(fps > 0) || fps * win <= per * 1.2) return null;
  const out: number[] = [];
  for (let w0 = 0; w0 < duration; w0 += win) for (let k = 0; k < per; k++) { const t = w0 + ((k + 0.5) * Math.min(win, duration - w0)) / per; if (t < duration) out.push(t); }
  return out;
}

/** Each frame (or the frames at `times`) drawn upright at w × h, in order — the canvas is reused: read it before the next one comes. */
export async function* framesOf(v: OpenVideo, w: number, h: number, times: number[] | null): AsyncGenerator<WrappedCanvas> {
  const sink = new v.mb.CanvasSink(v.track, { width: w, height: h, fit: 'fill', poolSize: 2 });
  if (!times) { yield* sink.canvases(); return; }
  let last = -1;
  for await (const c of sink.canvasesAtTimestamps(times)) {
    if (!c || c.timestamp === last) continue; // two times in one frame: once
    last = c.timestamp;
    yield c;
  }
}

/** One frame at its full size, upright: the frame shown at `t` seconds (its pixels) */
export async function frameAt(v: OpenVideo, t: number): Promise<{ data: Uint8ClampedArray; width: number; height: number }> {
  const c = await new v.mb.CanvasSink(v.track).getCanvas(t);
  if (!c) throw new Error('That moment of the video could not be decoded.');
  const g = (c.canvas as OffscreenCanvas).getContext('2d', { willReadFrequently: true }) as OffscreenCanvasRenderingContext2D;
  const d = g.getImageData(0, 0, c.canvas.width, c.canvas.height);
  return { data: d.data, width: d.width, height: d.height };
}

/** "1:02.4" — a time in a video (rounded to the tenth first: 59.97 s is "1:00.0", never "0:60.0") */
export function clock(t: number, tenths = true): string {
  const r = tenths ? Math.round(t * 10) / 10 : Math.floor(t), m = Math.floor(r / 60), s = r - m * 60;
  return `${m}:${(tenths ? s.toFixed(1) : String(Math.floor(s))).padStart(tenths ? 4 : 2, '0')}`;
}
