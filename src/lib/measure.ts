// Measure from a Photo (potentials #80) — the page's arithmetic, no DOM: the references of known size, which way round one lies, the
// order of tapped corners, units. The surface, the measurements and their spread are imgproc.wasm's (wasm/imgproc/measure.c).

export interface Ref { id: string; name: string; short: string; w: number; h: number; tol: [number, number]; note?: string }
/** References of known size: w ≤ h (mm), each side's tolerance (mm, taken as two standard deviations). */
export const REFS: Ref[] = [
  { id: 'a4', name: 'A4 sheet (210 × 297 mm)', short: 'A4 sheet', w: 210, h: 297, tol: [2, 2], note: 'paper may be up to 2 mm off its size (ISO 216)' },
  { id: 'card', name: 'Bank card, Aadhaar or PAN card, driving licence (85.6 × 54 mm)', short: 'card', w: 53.98, h: 85.6, tol: [0.06, 0.13], note: 'every bank card is this size, to a tenth of a millimetre (ISO/IEC 7810 ID-1)' },
  { id: 'letter', name: 'US Letter sheet (8½ × 11 in)', short: 'Letter sheet', w: 215.9, h: 279.4, tol: [2, 2] },
  { id: 'a5', name: 'A5 sheet (148 × 210 mm)', short: 'A5 sheet', w: 148, h: 210, tol: [1.5, 2] },
  { id: 'n500', name: '₹500 note (66 × 150 mm)', short: '₹500 note', w: 66, h: 150, tol: [1, 1], note: 'the notes of 2016 on; lay it flat' },
  { id: 'n200', name: '₹200 note (66 × 146 mm)', short: '₹200 note', w: 66, h: 146, tol: [1, 1], note: 'lay it flat' },
  { id: 'n100', name: '₹100 note, the new lavender one (66 × 142 mm)', short: '₹100 note', w: 66, h: 142, tol: [1, 1], note: 'the new series; lay it flat' },
  { id: 'n50', name: '₹50 note, the new one (66 × 135 mm)', short: '₹50 note', w: 66, h: 135, tol: [1, 1], note: 'the new series; lay it flat' },
  { id: 'n20', name: '₹20 note, the new one (63 × 129 mm)', short: '₹20 note', w: 63, h: 129, tol: [1, 1], note: 'the new series; lay it flat' },
  { id: 'n10', name: '₹10 note, the new one (63 × 123 mm)', short: '₹10 note', w: 63, h: 123, tol: [1, 1], note: 'the new series; lay it flat' },
  { id: 'tile600', name: 'Floor tile 600 × 600 mm (2 × 2 ft)', short: 'tile', w: 600, h: 600, tol: [1, 1], note: 'without the joints round it' },
  { id: 'tile300', name: 'Floor tile 300 × 300 mm (1 × 1 ft)', short: 'tile', w: 300, h: 300, tol: [1, 1], note: 'without the joints round it' },
];

/** Which way round a reference lies: the shape the photo shows (its first side TL → TR to its second TL → BL — p_rect_shape) and the
 *  reference's two sides → W (along the first side), H, and how far the photo's shape is from the reference's (0.02 = 2 %). */
export function orientRef(shape: { ratio: number } | null, a: number, b: number): { W: number; H: number; off: number } {
  const long = Math.max(a, b), short = Math.min(a, b);
  if (!shape || !(shape.ratio > 0)) return { W: short, H: long, off: NaN };
  const [W, H] = shape.ratio >= 1 ? [long, short] : [short, long];
  return { W, H, off: Math.abs(shape.ratio / (W / H) - 1) };
}

/** Four points tapped in any order → TL, TR, BR, BL (clockwise on the screen, from the one nearest the top left). */
export function orderCorners(p: number[][]): number[][] {
  const cx = p.reduce((s, q) => s + q[0], 0) / p.length, cy = p.reduce((s, q) => s + q[1], 0) / p.length;
  const round = [...p].sort((a, b) => Math.atan2(a[1] - cy, a[0] - cx) - Math.atan2(b[1] - cy, b[0] - cx)); // clockwise (y down)
  let first = 0;
  round.forEach((q, i) => { if (q[0] + q[1] < round[first][0] + round[first][1]) first = i; });
  return [...round.slice(first), ...round.slice(0, first)];
}
/** A convex four-sided shape, its corners clockwise on the screen (y down). */
export function isConvexQuad(q: number[][]): boolean {
  if (q.length !== 4 || !q.every((p) => p.every(Number.isFinite))) return false;
  for (let i = 0; i < 4; i++) {
    const a = q[i], b = q[(i + 1) % 4], c = q[(i + 2) % 4];
    if ((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) <= 0) return false;
  }
  return true;
}

export type Unit = 'cm' | 'm' | 'mm' | 'in' | 'ftin';
export const UNITS: Array<[Unit, string]> = [['cm', 'cm'], ['m', 'm'], ['mm', 'mm'], ['ftin', 'ft + in'], ['in', 'in']];
const num = (v: number, d: number) => new Intl.NumberFormat('en', { minimumFractionDigits: d, maximumFractionDigits: d }).format(v);
const trim = (v: number, d: number) => new Intl.NumberFormat('en', { maximumFractionDigits: d }).format(v);
const QUARTER = ['', '¼', '½', '¾'];
/** a length in the unit chosen: cm with one decimal, m with two, whole mm, inches to a tenth, feet and inches to a quarter inch */
export function fmtLen(mm: number, u: Unit): string {
  if (!Number.isFinite(mm)) return '—';
  if (u === 'mm') return `${num(Math.round(mm), 0)} mm`;
  if (u === 'cm') return `${num(mm / 10, 1)} cm`;
  if (u === 'm') return `${num(mm / 1000, 2)} m`;
  if (u === 'in') return `${trim(mm / 25.4, 1)} in`;
  const q = Math.round((mm / 25.4) * 4), ft = Math.floor(q / 48), rest = q - ft * 48, inch = Math.floor(rest / 4), frac = QUARTER[rest % 4];
  const ins = `${inch || !frac ? inch : ''}${frac} in`;
  return ft ? `${ft} ft ${ins}` : ins;
}
/** an area: m² (cm² below 0.1 m²) for metric units, square feet (square inches below 1 sq ft) for inches */
export function fmtArea(mm2: number, u: Unit): string {
  if (!Number.isFinite(mm2)) return '—';
  if (u === 'in' || u === 'ftin') {
    const sqft = mm2 / 92903.04;
    return sqft >= 1 ? `${trim(sqft, 1)} sq ft` : `${trim(mm2 / 645.16, 1)} sq in`;
  }
  const m2 = mm2 / 1e6;
  return m2 >= 0.1 ? `${trim(m2, 2)} m²` : `${trim(mm2 / 100, 1)} cm²`;
}
/** a screen's size by its diagonal, as shops say it: whole inches */
export const tvSize = (diagMm: number) => `${Math.round(diagMm / 25.4)}″`;

export interface Measured { value: number[]; lo: number[]; hi: number[]; sd: number[]; lost: number }
/** half of a measurement's 95 % range (imgproc's p_measure: the jittered values' 2.5 % and 97.5 % points) */
export const halfRange = (m: Measured, k = 0) => (m.hi[k] - m.lo[k]) / 2;
/** too uncertain to give as a number: its 95 % range wider than a quarter of it, or the surface tipping past its horizon in more than
 *  one jitter in twenty (a small reference far from what is measured) */
export const tooUncertain = (m: Measured, k = 0) => m.lost > 0.05 || m.hi[k] - m.lo[k] > 0.25 * Math.abs(m.value[k]);
/** a measurement's spread as people read it: ± half its 95 % range, in the unit chosen */
export const fmtSpread = (m: Measured, k: number, u: Unit, area = false) => (area ? fmtArea(halfRange(m, k), u) : fmtLen(halfRange(m, k), u));

export type Kind = 'line' | 'rect' | 'area';
/** two lengths: "120.0 × 134.9 cm" (the unit once where both are a number in it), "3 ft 11¼ in × 4 ft 5 in" */
export function fmtPair(a: number, b: number, u: Unit): string {
  const A = fmtLen(a, u), B = fmtLen(b, u), m = /^[\d.,]+ (cm|m|mm|in)$/.exec(A);
  return m && B.endsWith(` ${m[1]}`) ? `${A.slice(0, -m[1].length - 1)} × ${B}` : `${A} × ${B}`;
}
/** the shapes screens are made in: 4 : 3, 3 : 2, 16 : 10, 16 : 9, a phone's 18 : 9 and 19.5 : 9, 21 : 9 (2.33 and 2.37) */
const SCREEN_RATIOS = [4 / 3, 3 / 2, 16 / 10, 16 / 9, 2, 19.5 / 9, 21 / 9, 64 / 27];
/** a screen's shape (one of those, within 3 %) and size (a diagonal of 3.1 m — 122 inches — at most): a window, a door or a rug is not one */
export const screenLike = (w: number, h: number) => {
  const r = Math.max(w, h) / Math.min(w, h);
  return Math.hypot(w, h) <= 3100 && SCREEN_RATIOS.some((s) => Math.abs(r / s - 1) <= 0.03);
};
const rangeNote = (lo: string, hi: string) => `too uncertain — it could be anything from ${lo} to ${hi}: put the reference nearer what you measure, come closer, or use a larger reference`;
export interface Said { short: string; main: string; detail: string; copy: string; unsure: boolean }
/** a measurement in words: beside its shape (`short`), in the list (`main`, `detail` under it), in the text copied (`copy`) */
export function describe(kind: Kind, m: Measured | null, u: Unit): Said {
  if (!m) return { short: 'not on the surface', main: 'Not on the reference’s surface', detail: 'a point lies where the surface cannot reach — beyond its horizon', copy: 'not on the reference’s surface', unsure: true };
  const exact = m.hi[0] === m.lo[0];
  const pm = (k: number, area = false) => (exact ? '' : ` ± ${fmtSpread(m, k, u, area)}`);
  if (kind === 'line') {
    const unsure = tooUncertain(m, 0), v = fmtLen(m.value[0], u);
    return { short: v, main: v, unsure, detail: unsure ? rangeNote(fmtLen(m.lo[0], u), fmtLen(m.hi[0], u)) : exact ? '' : `95 % sure it is within${pm(0)}`,
      copy: `Length: ${v}${unsure ? ' (too uncertain)' : pm(0)}` };
  }
  if (kind === 'area') {
    const unsure = tooUncertain(m, 0), v = fmtArea(m.value[0], u);
    return { short: v, main: v, unsure,
      detail: [unsure ? rangeNote(fmtArea(m.lo[0], u), fmtArea(m.hi[0], u)) : exact ? '' : `95 % sure it is within${pm(0, true)}`, `perimeter ${fmtLen(m.value[1], u)}`].filter(Boolean).join(' · '),
      copy: `Area: ${v}${unsure ? ' (too uncertain)' : pm(0, true)}, perimeter ${fmtLen(m.value[1], u)}` };
  }
  const unsure = tooUncertain(m, 0) || tooUncertain(m, 1), v = fmtPair(m.value[0], m.value[1], u);
  const diag = `diagonal ${fmtLen(m.value[2], u)}${screenLike(m.value[0], m.value[1]) ? ` — a ${tvSize(m.value[2])} screen` : ''}`;
  return { short: v, main: v, unsure,
    detail: [unsure ? rangeNote(fmtPair(m.lo[0], m.lo[1], u), fmtPair(m.hi[0], m.hi[1], u)) : exact ? '' : `95 % sure: width${pm(0)}, height${pm(1)}`, diag].filter(Boolean).join(' · '),
    copy: `Width × height: ${v}${unsure ? ' (too uncertain)' : exact ? '' : ` (width${pm(0)}, height${pm(1)})`}, ${diag}` };
}

/** How surely snapped corners are placed (one standard deviation, px), from the snap's own fit: its points' scatter about their lines
 *  (`rms`) over the square root of how many an edge had, five times — measured on rendered photos of a printed sheet, sharp and soft,
 *  with a phone's noise, the corners' real error was 0.8 – 2.5 times 2·rms/√points —, and never below a quarter pixel (a lens's own
 *  distortion, the JPEG). */
export const cornerSigma = (rms: number, points: number) => Math.max(0.25, (5 * rms) / Math.sqrt(Math.max(1, points)));
/** How surely a point can be placed, in the photo's pixels: about 0.4 of a screen pixel at the size it was shown (with the loupe),
 *  at least one pixel of the photo. */
export const placeSigma = (photoPxPerCssPx: number) => Math.max(1, 0.4 * photoPxPerCssPx);

/** the focal length in pixels from the photo's 35 mm-equivalent (EXIF FocalLengthIn35mmFilm; the diagonal of 35 mm film, 43.27 mm),
 *  0 when the photo does not say it */
export function focalPx(f35: number | undefined, w: number, h: number): number {
  if (!f35 || !(f35 > 0) || !(w > 0) || !(h > 0)) return 0;
  return (f35 * Math.hypot(w, h)) / 43.267;
}
/** How far round a corner found from a tap (seedQuad, which reads a copy at most 1,024 px long) its edges are looked for: four pixels
 *  of that copy, in the photo's pixels (at least 4, at most 40) — far enough for the copy's rounding, not so far as to reach the print
 *  on a sheet. */
export const seedSearch = (w: number, h: number) => Math.min(40, Math.max(4, 4 * Math.max(1, Math.max(w, h) / 1024)));
/** How far round corners found by the page finder or tapped by hand the edges are looked for: 0.8 % of the photo's longer side. */
export const snapSearch = (w: number, h: number) => Math.min(40, Math.max(4, 0.008 * Math.max(w, h)));
/** a round length for a scale bar (1, 2, 5 × a power of ten mm) near `mm` */
export function roundLen(mm: number): number {
  const p = 10 ** Math.floor(Math.log10(Math.max(mm, 1e-9)));
  return [1, 2, 5, 10].map((k) => k * p).reduce((best, v) => (Math.abs(v - mm) < Math.abs(best - mm) ? v : best), p);
}
/** the area of a polygon (any units), its corners in order */
export function polyArea(p: number[][]): number {
  let a = 0;
  for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; a += p[i][0] * q[1] - q[0] * p[i][1]; }
  return Math.abs(a) / 2;
}

