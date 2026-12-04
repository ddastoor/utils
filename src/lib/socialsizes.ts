// Social Media Sizer (potentials #92): the sizes each platform asks for, and where each crop of one photo goes — on the faces (BlazeFace, the
// Blur & Redact tab's), else on the busiest part (imgproc.wasm's p_busy_window), else the middle; a carousel's slides and a profile grid's tiles
// cut so that they join. No DOM: the unit suite runs it in Node.
//
// The sizes (Dec 2026; the platforms' help pages and the usual guides agree on these): WhatsApp keeps a profile photo of 640 × 640 and
// shows it in a circle; Instagram's feed takes 1 : 1, 4 : 5 and 3 : 4 (1080 px wide), its profile grid shows posts at 3 : 4 since January
// 2025, a story or reel is 1080 × 1920; YouTube's thumbnail 1280 × 720 under 2 MB; LinkedIn's background 1584 × 396; X's header 1500 × 500;
// Facebook's cover 851 × 315; profile photos in circles.
import { frameAt, type Box } from './wallpapers';

export type { Box };
export type PlatformId = 'whatsapp' | 'instagram' | 'youtube' | 'linkedin' | 'x' | 'facebook';
export const PLATFORMS: Array<{ id: PlatformId; name: string }> = [
  { id: 'whatsapp', name: 'WhatsApp' }, { id: 'instagram', name: 'Instagram' }, { id: 'youtube', name: 'YouTube' },
  { id: 'linkedin', name: 'LinkedIn' }, { id: 'x', name: 'X' }, { id: 'facebook', name: 'Facebook' },
];
/** photo: a picture of its shape; round: a profile photo (a square shown in a circle — head and shoulders); story: 9 : 16 with the app's
 *  buttons over its top and bottom; banner: a wide header; carousel: one picture across slides; grid: one picture across a profile's tiles */
export type Kind = 'photo' | 'round' | 'story' | 'banner' | 'carousel' | 'grid';
export interface Size {
  id: string; platform: PlatformId; name: string;
  /** a picture's pixels (a carousel's slide, a grid's tile) */ w: number; h: number;
  kind: Kind; note: string;
  /** the file's limit (bytes), where the platform has one a photo can reach */ maxBytes?: number;
  /** in the file's name */ slug: string;
  /** where the profile photo covers a banner, roughly: its middle (cx of the width, cy of the height) and radius (of the width) */
  avatar?: { cx: number; cy: number; r: number };
}
export const SIZES: Size[] = [
  { id: 'wa-dp', platform: 'whatsapp', name: 'Profile photo (DP)', w: 640, h: 640, kind: 'round', slug: 'whatsapp-dp', note: 'Shown in a circle; WhatsApp keeps 640 × 640.' },
  { id: 'wa-status', platform: 'whatsapp', name: 'Status', w: 1080, h: 1920, kind: 'story', slug: 'whatsapp-status', note: 'The app’s buttons cover its top and bottom: the faces are kept in the middle.' },
  { id: 'ig-square', platform: 'instagram', name: 'Post — square', w: 1080, h: 1080, kind: 'photo', slug: 'instagram-square', note: '1 : 1.' },
  { id: 'ig-portrait', platform: 'instagram', name: 'Post — portrait 4 : 5', w: 1080, h: 1350, kind: 'photo', slug: 'instagram-4x5', note: 'Fills the most of the feed.' },
  { id: 'ig-34', platform: 'instagram', name: 'Post — 3 : 4', w: 1080, h: 1440, kind: 'photo', slug: 'instagram-3x4', note: 'The profile grid’s own shape: shown there uncut.' },
  { id: 'ig-story', platform: 'instagram', name: 'Story / Reel', w: 1080, h: 1920, kind: 'story', slug: 'instagram-story', note: 'The app’s buttons cover its top and bottom: the faces are kept in the middle.' },
  { id: 'ig-profile', platform: 'instagram', name: 'Profile photo', w: 320, h: 320, kind: 'round', slug: 'instagram-profile', note: 'Shown in a circle.' },
  { id: 'ig-carousel', platform: 'instagram', name: 'Carousel — one picture across slides', w: 1080, h: 1350, kind: 'carousel', slug: 'instagram-carousel', note: 'Post the slides in order: a swipe shows the picture whole.' },
  { id: 'ig-grid', platform: 'instagram', name: 'Profile grid — one picture across posts', w: 1080, h: 1440, kind: 'grid', slug: 'instagram-grid', note: 'Post the tiles in their numbers’ order — 1 first: the newest post shows at the top left.' },
  { id: 'yt-thumb', platform: 'youtube', name: 'Video thumbnail', w: 1280, h: 720, kind: 'photo', slug: 'youtube-thumbnail', maxBytes: 2_000_000, note: '16 : 9, under 2 MB.' },
  { id: 'li-banner', platform: 'linkedin', name: 'Profile background', w: 1584, h: 396, kind: 'banner', slug: 'linkedin-background', note: 'Your profile photo covers its lower left (shaded).', avatar: { cx: 0.124, cy: 0.85, r: 0.095 } },
  { id: 'li-post', platform: 'linkedin', name: 'Post — landscape', w: 1200, h: 627, kind: 'photo', slug: 'linkedin-post', note: '1.91 : 1, as a link’s picture.' },
  { id: 'li-profile', platform: 'linkedin', name: 'Profile photo', w: 400, h: 400, kind: 'round', slug: 'linkedin-profile', note: 'Shown in a circle.' },
  { id: 'x-header', platform: 'x', name: 'Header', w: 1500, h: 500, kind: 'banner', slug: 'x-header', note: 'Your profile photo covers its lower left (shaded).', avatar: { cx: 0.138, cy: 1, r: 0.112 } },
  { id: 'x-post', platform: 'x', name: 'Post — 16 : 9', w: 1600, h: 900, kind: 'photo', slug: 'x-post', note: 'Shown uncut in the timeline.' },
  { id: 'x-profile', platform: 'x', name: 'Profile photo', w: 400, h: 400, kind: 'round', slug: 'x-profile', note: 'Shown in a circle.' },
  { id: 'fb-cover', platform: 'facebook', name: 'Cover photo', w: 851, h: 315, kind: 'banner', slug: 'facebook-cover', note: 'Phones show its middle: the faces are kept there.' },
  { id: 'fb-profile', platform: 'facebook', name: 'Profile photo', w: 320, h: 320, kind: 'round', slug: 'facebook-profile', note: 'Shown in a circle.' },
];

/** a carousel's slide shapes (the feed takes 1 : 1 to 3 : 4) */
export const SLIDES: Array<{ id: string; name: string; w: number; h: number }> = [
  { id: '4x5', name: '4 : 5', w: 1080, h: 1350 }, { id: '1x1', name: '1 : 1', w: 1080, h: 1080 }, { id: '3x4', name: '3 : 4', w: 1080, h: 1440 },
];
export const MIN_SLIDES = 2, MAX_SLIDES = 10, GRID_COLS = 3;
export interface Layout { slides: number; slide: string; rows: number }
/** the pictures a size makes: its tiles' pixels and how many across and down (one for every size but a carousel's and a grid's) */
export function partsOf(s: Size, o: Layout): { w: number; h: number; cols: number; rows: number } {
  if (s.kind === 'carousel') { const sl = SLIDES.find((x) => x.id === o.slide) ?? SLIDES[0]; return { w: sl.w, h: sl.h, cols: clampInt(o.slides, MIN_SLIDES, MAX_SLIDES), rows: 1 }; }
  if (s.kind === 'grid') return { w: s.w, h: s.h, cols: GRID_COLS, rows: clampInt(o.rows, 1, 3) };
  return { w: s.w, h: s.h, cols: 1, rows: 1 };
}
const clampInt = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(Number.isFinite(v) ? v : lo)));
/** the whole picture's pixels (a carousel's slides side by side, a grid's tiles) */
export function outSize(s: Size, o: Layout): { w: number; h: number } { const p = partsOf(s, o); return { w: p.w * p.cols, h: p.h * p.rows }; }
/** slides for a picture of w × h: as many of the slide's shape as fit across its height (a panorama: more) */
export function suggestSlides(w: number, h: number, slide: string): number {
  const sl = SLIDES.find((x) => x.id === slide) ?? SLIDES[0];
  return clampInt((w / h) / (sl.w / sl.h), MIN_SLIDES, MAX_SLIDES);
}

/** the faces' box with their hair and chins (BlazeFace's boxes hold the eyebrows to the chin) */
function facesBox(faces: Box[]): Box {
  const x0 = Math.min(...faces.map((f) => f.x - f.w * 0.15)), x1 = Math.max(...faces.map((f) => f.x + f.w * 1.15));
  const y0 = Math.min(...faces.map((f) => f.y - f.h * 0.45)), y1 = Math.max(...faces.map((f) => f.y + f.h * 1.15));
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}
/** A profile photo's square — head and shoulders: 3 face boxes of the largest face (BlazeFace's box holds the eyebrows to the chin, about
 *  0.6 of a head: the head about half the square), or the faces with room round them, the faces a little above the middle (a circle cuts
 *  the corners) — kept inside the picture, at most its shorter side. */
export const ROUND_FACES = 3;
export function roundFrame(w: number, h: number, faces: Box[]): Box {
  const side = Math.min(w, h);
  if (!faces.length) return { x: (w - side) / 2, y: (h - side) / 2, w: side, h: side };
  const big = faces.reduce((a, b) => (b.w * b.h > a.w * a.h ? b : a)), all = facesBox(faces);
  const s = Math.min(side, Math.max(ROUND_FACES * Math.max(big.w, big.h), 1.25 * Math.max(all.w, all.h)));
  const cx = all.x + all.w / 2, cy = all.y + all.h / 2 + 0.06 * s;
  return { x: Math.min(w - s, Math.max(0, cx - s / 2)), y: Math.min(h - s, Math.max(0, cy - s / 2)), w: s, h: s };
}
/** The largest crop of a shape (W : H) on the faces: across, their middle; down, a little low, so that the faces stand a little above the
 *  crop's middle as a portrait is framed (their middle 8 % of the crop above it) — but never so low that the top face's hair is cut where
 *  the crop could hold the faces with their hair, and never so that a face or a chin is cut where it could hold them without (the Wallpapers'
 *  framing cut the top face of a group in a wide banner). */
export function onFaces(w: number, h: number, W: number, H: number, faces: Box[]): Box {
  const fb = facesBox(faces), full = frameAt(w, h, W, H, 1, w / 2, h / 2);
  const y0 = Math.min(...faces.map((f) => f.y)), y1 = Math.max(...faces.map((f) => f.y + f.h * 1.15)); // the faces to their chins
  let cy = fb.y + fb.h / 2;
  if (fb.h <= full.h) cy = Math.min(cy + 0.08 * full.h, fb.y + full.h / 2);
  if (y1 - y0 <= full.h) cy = Math.min(Math.max(cy, y1 - full.h / 2), y0 + full.h / 2);
  return frameAt(w, h, W, H, 1, fb.x + fb.w / 2, cy);
}
/** where a crop of a size's shape goes: `faces` (px of the picture), else `busy` (the corner of the busiest window of the largest frame of that
 *  shape: imgproc's p_busy_window), else the middle */
export function cropFor(s: Size, o: Layout, w: number, h: number, faces: Box[], busy?: { x: number; y: number } | null): { box: Box; how: 'faces' | 'busy' | 'middle' } {
  if (s.kind === 'round') return { box: roundFrame(w, h, faces), how: faces.length ? 'faces' : 'middle' };
  const t = outSize(s, o);
  if (faces.length) return { box: onFaces(w, h, t.w, t.h, faces), how: 'faces' };
  const big = frameAt(w, h, t.w, t.h, 1, w / 2, h / 2);
  if (busy) return { box: frameAt(w, h, t.w, t.h, 1, busy.x + big.w / 2, busy.y + big.h / 2), how: 'busy' };
  return { box: big, how: 'middle' };
}
/** a crop moved and zoomed by hand: its middle at (cx, cy), `zoom` of the largest frame of its shape (0.2 – 1; a profile photo's from 0.1) */
export function cropAt(s: Size, o: Layout, w: number, h: number, zoom: number, cx: number, cy: number): Box {
  const t = s.kind === 'round' ? { w: 1, h: 1 } : outSize(s, o);
  const big = frameAt(w, h, t.w, t.h, 1, w / 2, h / 2);
  const z = Math.min(1, Math.max(s.kind === 'round' ? 0.1 : 0.2, zoom));
  const fw = big.w * z, fh = big.h * z;
  return { x: Math.min(w - fw, Math.max(0, cx - fw / 2)), y: Math.min(h - fh, Math.max(0, cy - fh / 2)), w: fw, h: fh };
}
/** the zoom of a crop: its width against the largest frame of its shape */
export function zoomOf(s: Size, o: Layout, w: number, h: number, box: Box): number {
  const t = s.kind === 'round' ? { w: 1, h: 1 } : outSize(s, o);
  return box.w / frameAt(w, h, t.w, t.h, 1, w / 2, h / 2).w;
}
/** a crop cut into cols × rows tiles that join: whole pixels of the picture, each tile's edges where its neighbour's begin (row-major from the
 *  top left) */
export function tiles(box: Box, cols: number, rows: number): Box[] {
  const xs = Array.from({ length: cols + 1 }, (_, i) => Math.round(box.x + (box.w * i) / cols));
  const ys = Array.from({ length: rows + 1 }, (_, j) => Math.round(box.y + (box.h * j) / rows));
  const out: Box[] = [];
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) out.push({ x: xs[i], y: ys[j], w: Math.max(1, xs[i + 1] - xs[i]), h: Math.max(1, ys[j + 1] - ys[j]) });
  return out;
}
/** the order a grid's tiles are posted in (1 first): Instagram puts the newest post at the top left, so the last tile — the bottom right — is
 *  posted first and the top left last. `i` row-major from the top left, of n. */
export const postNumber = (i: number, n: number) => n - i;
/** how much a crop is enlarged to its pixels (1: not; 1.5: the picture had two thirds of the pixels there) */
export const enlargement = (box: Box, outW: number) => Math.max(1, outW / Math.max(1, box.w));
/** a picture's file name: the photo's name, the size's, its pixels, its part ("-2-of-3"; a grid's tile by its posting number) */
export function fileName(base: string, s: Size, w: number, h: number, part = 0, of = 0): string {
  // no characters a system refuses, no dot at the start (a hidden file) or the end (Windows drops it)
  const b = (base.replace(/\.[^.]+$/, '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '-').replace(/\s+/g, '-').replace(/-+/g, '-').replace(/^[-.]+|[-.]+$/g, '') || 'photo').slice(0, 60);
  const p = of > 1 ? (s.kind === 'grid' ? `-post-${part}-of-${of}` : `-${part}-of-${of}`) : '';
  return `${b}-${s.slug}${p}-${w}x${h}.jpg`;
}
