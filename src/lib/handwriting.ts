// Handwriting Analysis (potentials #103; owner, 21 Nov 2026: "a new app … that scans a handwritten page by a human and then studies the
// handwriting and gives an analysis of the person's character. Basically, handwriting analysis."): what the engine measures
// (imgproc.wasm's p_hand_measure, wasm/imgproc/hand.c) turned into a profile — millimetres where the whole page is in the photo, else
// relative to the letters' height — and the character traits graphology traditionally reads into each measure. No DOM: the unit suite
// runs it in Node. The measurements are real; the character reading is entertainment (said with every reading — DISCLAIMER).

/** the engine's numbers, in the order of the feature enum in wasm/imgproc/hand.c (px unless said) */
export const FEATURES = [
  'lines', 'words', 'xh', 'xhCV', 'asc', 'desc', 'ascN', 'descN',
  'slant', 'slantSD', 'slRight', 'slUp', 'slLeft',
  'wgap', 'wgapCV', 'lgap', 'lgapN', 'joined', 'pieces',
  'spacing', 'spacingCV', 'base', 'baseSD', 'wave',
  'left', 'leftTrend', 'leftSD', 'right', 'rightSD', 'top', 'bottom',
  'stroke', 'strokeCV', 'dark', 'darkCV',
  'loopsUp', 'loopsUpW', 'loopsUpH', 'loopsLow', 'loopsLowW', 'loopsLowH', 'loopsMid', 'descLoops', 'ascLoops',
  'touch', 'gapCut', 'x0', 'y0', 'x1', 'y1', 'ink', 'rules', 'marginLine', 'pitch', 'inkT', 'inkD',
  'cpl', 'lpp', 'slantLineSD', 'samples', 'ascTops', 'descBots',
] as const;
export type Feature = (typeof FEATURES)[number];
export type Feats = Record<Feature, number>;

/** the engine's array → named numbers (NaN where it had none) */
export function named(feat: ArrayLike<number>): Feats {
  const out = {} as Feats;
  FEATURES.forEach((k, i) => { const v = feat[i]; out[k] = typeof v === 'number' ? v : NaN; });
  return out;
}

/** the page is straightened at this many pixels a millimetre (the engine's sizes were set for it; an A4 page is 1680 × 2376 px) */
export const PX_MM = 8;

export interface Paper { id: string; name: string; w: number; h: number }
/** paper sizes in mm (portrait) — 'part' (the page's edges not in the photo) and 'custom' are chosen in the tab */
export const PAPERS: Paper[] = [
  { id: 'a4', name: 'A4 (210 × 297 mm)', w: 210, h: 297 },
  { id: 'letter', name: 'US Letter (8.5 × 11 in)', w: 215.9, h: 279.4 },
  { id: 'a5', name: 'A5 (148 × 210 mm)', w: 148, h: 210 },
  { id: 'b5', name: 'B5, a notebook (176 × 250 mm)', w: 176, h: 250 },
  { id: 'legal', name: 'US Legal (8.5 × 14 in)', w: 215.9, h: 355.6 },
];

/** The paper a page's shape (long side ÷ short side) most likely is: the A and B series all have the shape √2 (A4, A5 and B5 cannot
 *  be told apart by it — A4 is taken, the tab says to choose), US Letter 1.29, US Legal 1.65; null when no paper is within 4 %. */
export function guessPaper(aspect: number): Paper | null {
  if (!(aspect > 0)) return null;
  const a = aspect < 1 ? 1 / aspect : aspect;
  let best: Paper | null = null, err = Infinity;
  for (const p of [PAPERS[0], PAPERS[1], PAPERS[4]]) {
    const e = Math.abs(a / (p.h / p.w) - 1);
    if (e < err) { err = e; best = p; }
  }
  return err < 0.04 ? best : null;
}

/** Which way up a page reads: English has far more ascenders (t h d l f b k and the capitals) than descenders (g y p j q) — upright the
 *  test pages show 2.7 – 4.2 ascenders a descender, upside down 0.27 – 1.26. True when the page should be measured turned over too. */
export function maybeUpsideDown(f: Feats): boolean {
  const a = f.ascTops || 0, d = f.descBots || 0;
  return a + d >= 20 && a < 1.5 * d;
}
/** of two readings of a page (as found and turned over), the one that reads the right way up */
export const uprightness = (f: Feats) => ((f.ascTops || 0) + 1) / ((f.descBots || 0) + 1);

/** How far a reading looks like writing read across its lines rather than down them, or like no writing at all: how much the slant
 *  changes from word to word (degrees / 5) and the lines' direction from line to line (degrees / 0.5). Measured on the test pages: read
 *  the right way 1.0 – 2.1, turned a quarter 3.2 – 6.7 (the "lines" cut across the letters); photos without writing 6 – 19 (a cup of
 *  coffee, a flower, a cat, an astronaut). Of a page read both ways, the lower is the way it reads. */
export const crossness = (f: Feats) => (f.lines >= 1 && f.words >= 1 ? (f.slantSD || 0) / 5 + (f.baseSD || 0) / 0.5 : Infinity);
/** writing found: a few words, read the right way, as writing reads (CROSS at most), in strokes of a pen's steady width — the stroke
 *  width changes by 7 – 24 % (its coefficient of variation) on the test pages, by 46 – 114 % in photos without writing, whose few
 *  "words" can line up as well as writing does (a flower turned a quarter: one "line" of five) */
export const CROSS = 4, STROKE_CV = 0.42;
export const isWriting = (f: Feats) => f.lines >= 1 && f.words >= 4 && crossness(f) <= CROSS && (f.strokeCV || 0) <= STROKE_CV;

// ---------------------------------------------------------------- bands

export type Band = { key: string; label: string };
/** the bands each measure is put into (graphology's usual divisions; the numbers say where each starts) */
export const BANDS = {
  /** the middle zone's height (mm): graphology's "small" below 2.5 mm, "large" above 3.5 mm */
  size: [2.5, 3.5],
  /** the zones above and below the middle one, against it */
  upper: [0.6, 1.2],
  lower: [0.6, 1.3],
  /** the words' slant (degrees from upright, + to the right) */
  slant: [-15, -5, 5, 20],
  /** how much the slant varies from word to word (degrees, the robust spread) */
  slantSD: [3, 6],
  /** the lines' baselines (degrees, + rising) */
  base: [-1, 1],
  /** the words off their line's baseline (the root mean square, against the letters' height) */
  wave: [0.12, 0.2],
  /** the spaces between words, against the letters' height */
  wordGap: [0.75, 1.6],
  /** between neighbouring baselines, against the line's own height (ascender to descender) */
  lineGap: [1.1, 1.8],
  /** margins, as a share of the page's width */
  left: [0.07, 0.17],
  right: [0.05, 0.15],
  /** the left margin's drift from the first line to the last (mm; + widening) */
  drift: [-4, 4],
  /** the strokes' width (mm) and the ink's darkness (0 – 1) */
  stroke: [0.35, 0.55],
  dark: [0.6, 0.8],
  /** the share of a word's letters joined to the next */
  joined: [0.3, 0.7],
  /** how much the letters' size varies from word to word (its relative spread) */
  sizeCV: [0.12, 0.2],
} as const;

const inBand = (v: number, cuts: readonly number[]) => { let i = 0; while (i < cuts.length && v >= cuts[i]) i++; return i; };

// ---------------------------------------------------------------- the profile

export interface Row {
  /** what is measured */
  label: string;
  /** the measurement, as said (with its unit) */
  value: string;
  /** the band it falls in ("small", "rising" …), or '' */
  band: string;
  /** a word on how it was measured, or what to know */
  note?: string;
}
export interface Section { id: string; title: string; rows: Row[] }
export interface Profile {
  /** millimetres a pixel of the measured picture (null: no page edges — sizes relative to the letters' height) */
  mmPx: number | null;
  lines: number;
  words: number;
  sections: Section[];
  /** the bands each reading is drawn from (section id → band key) */
  bands: Record<string, string>;
  /** the numbers, in mm or as said (for the reading and the text report) */
  n: Record<string, number>;
}

const fmt = (v: number, d = 1) => (Number.isFinite(v) ? v.toFixed(d) : '—');
const pct = (v: number) => (Number.isFinite(v) ? `${Math.round(v * 100)} %` : '—');
const deg = (v: number) => (Number.isFinite(v) ? `${v > 0.05 ? '+' : v < -0.05 ? '−' : ''}${Math.abs(v).toFixed(1)}°` : '—');

/** The page's measures, made readable. `mmPx`: millimetres a pixel (null when the page's edges were not in the photo); `pageW`: the
 *  measured picture's width (px), for the margins as shares of it. */
export function profile(f: Feats, mmPx: number | null, pageW: number): Profile {
  const mm = (px: number) => (mmPx ? px * mmPx : NaN);
  const xh = f.xh, n: Record<string, number> = {}, bands: Record<string, string> = {};
  const len = (px: number, d = 1) => (mmPx ? `${fmt(mm(px), d)} mm` : `${fmt(px / xh, 2)} × the letters' height`);
  const sections: Section[] = [];
  const put = (id: string, b: string) => { bands[id] = b; return b; };

  // size and zones
  {
    const rows: Row[] = [];
    n.xhMm = mm(xh); n.upper = Number.isFinite(f.asc) ? (f.asc - xh) / xh : NaN; n.lower = Number.isFinite(f.desc) ? f.desc / xh : NaN;
    n.sizeCV = f.xhCV;
    if (mmPx) {
      const b = put('size', ['small', 'medium', 'large'][inBand(n.xhMm, BANDS.size)]);
      rows.push({ label: 'Letter height (the small letters: a, e, m, o …)', value: `${fmt(n.xhMm, 2)} mm`, band: b, note: 'graphology calls under 2.5 mm small, over 3.5 mm large' });
    } else rows.push({ label: 'Letter height', value: `${fmt(xh, 0)} px in the photo`, band: '', note: 'in millimetres only when the whole page is in the photo' });
    if (Number.isFinite(n.upper)) rows.push({ label: 'Tall letters (b, d, h, k, l) above the small ones', value: `${fmt(n.upper, 2)} × the letters' height`, band: put('upper', ['short', 'balanced', 'tall'][inBand(n.upper, BANDS.upper)]) });
    if (Number.isFinite(n.lower)) rows.push({ label: 'Tails (g, j, p, q, y) below the line', value: `${fmt(n.lower, 2)} × the letters' height`, band: put('lower', ['short', 'balanced', 'long'][inBand(n.lower, BANDS.lower)]) });
    rows.push({ label: 'How even the size is from word to word', value: `varies by ${pct(n.sizeCV)}`, band: put('sizeCV', ['steady', 'fairly steady', 'changing'][inBand(n.sizeCV, BANDS.sizeCV)]) });
    sections.push({ id: 'size', title: 'Size and zones', rows });
  }
  // slant
  {
    n.slant = f.slant; n.slantSD = f.slantSD;
    const b = put('slant', ['far to the left', 'to the left', 'upright', 'to the right', 'far to the right'][inBand(f.slant, BANDS.slant)]);
    sections.push({ id: 'slant', title: 'Slant', rows: [
      { label: 'The letters lean', value: deg(f.slant), band: b, note: '+ to the right, − to the left, from upright' },
      { label: 'Words leaning right / upright / left', value: `${pct(f.slRight)} / ${pct(f.slUp)} / ${pct(f.slLeft)}`, band: '' },
      { label: 'How much it changes from word to word', value: `± ${fmt(f.slantSD, 1)}°`, band: put('slantSD', ['steady', 'fairly steady', 'changing'][inBand(f.slantSD, BANDS.slantSD)]) },
    ] });
  }
  // baseline
  {
    n.base = f.base; n.wave = f.wave / xh;
    sections.push({ id: 'base', title: 'The lines', rows: [
      { label: 'The lines run', value: deg(f.base), band: put('base', ['downhill', 'level', 'uphill'][inBand(f.base, BANDS.base)]), note: '+ rising to the right' },
      { label: 'Words off their line', value: `${fmt(n.wave, 2)} × the letters' height`, band: put('wave', ['straight', 'slightly wavy', 'wavy'][inBand(n.wave, BANDS.wave)]) },
      { label: 'From line to line', value: `± ${fmt(f.baseSD, 1)}°`, band: '' },
    ] });
  }
  // spacing
  {
    const rows: Row[] = [];
    n.wordGap = f.wgap / xh; n.wordGapMm = mm(f.wgap);
    rows.push({ label: 'Between words', value: mmPx ? `${fmt(n.wordGapMm, 1)} mm (${fmt(n.wordGap, 2)} × the letters' height)` : `${fmt(n.wordGap, 2)} × the letters' height`, band: put('wordGap', ['narrow', 'even', 'wide'][inBand(n.wordGap, BANDS.wordGap)]) });
    if (f.lgapN >= 5) rows.push({ label: 'Between letters that are not joined', value: len(f.lgap, 2), band: '' });
    const lineH = (Number.isFinite(f.asc) ? f.asc : 1.9 * xh) + (Number.isFinite(f.desc) ? f.desc : 0.8 * xh);
    n.lineGap = f.spacing / lineH; n.lineGapMm = mm(f.spacing);
    if (f.lines >= 2) rows.push({ label: 'Between lines', value: mmPx ? `${fmt(n.lineGapMm, 1)} mm (${fmt(n.lineGap, 2)} × a line's height)` : `${fmt(n.lineGap, 2)} × a line's height`, band: put('lineGap', ['crowded', 'even', 'wide'][inBand(n.lineGap, BANDS.lineGap)]), note: f.touch > 0 ? `${f.touch} ${f.touch === 1 ? 'stroke runs' : 'strokes run'} into the next line` : undefined });
    sections.push({ id: 'spacing', title: 'Spacing', rows });
  }
  // margins (only with the page's edges)
  if (mmPx) {
    n.left = f.left / pageW; n.right = f.right / pageW; n.leftMm = mm(f.left); n.rightMm = mm(f.right); n.topMm = mm(f.top); n.bottomMm = mm(f.bottom);
    n.drift = mm(f.leftTrend * Math.max(0, f.lines - 1));
    sections.push({ id: 'margins', title: 'Margins', rows: [
      { label: 'Left', value: `${fmt(n.leftMm, 0)} mm (${pct(n.left)} of the width)`, band: put('left', ['narrow', 'medium', 'wide'][inBand(n.left, BANDS.left)]) },
      { label: 'Left margin down the page', value: `${n.drift >= 0 ? '+' : '−'}${fmt(Math.abs(n.drift), 0)} mm from the first line to the last`, band: put('drift', ['narrowing', 'steady', 'widening'][inBand(n.drift, BANDS.drift)]) },
      { label: 'Right', value: `${fmt(n.rightMm, 0)} mm (${pct(n.right)} of the width)`, band: put('right', ['narrow', 'medium', 'wide'][inBand(n.right, BANDS.right)]), note: 'the last line left out' },
      { label: 'Top / bottom', value: `${fmt(n.topMm, 0)} mm / ${fmt(n.bottomMm, 0)} mm`, band: '' },
    ] });
  }
  // the pen
  {
    n.strokeMm = mm(f.stroke); n.dark = f.dark;
    const rows: Row[] = [];
    if (mmPx) rows.push({ label: 'Stroke width', value: `${fmt(n.strokeMm, 2)} mm`, band: put('stroke', ['fine', 'medium', 'heavy'][inBand(n.strokeMm, BANDS.stroke)]) });
    rows.push({ label: 'Darkness of the ink', value: pct(f.dark), band: put('dark', ['light', 'medium', 'dark'][inBand(f.dark, BANDS.dark)]), note: 'with the width, what pen pressure is read from — the pen and the light change it too' });
    sections.push({ id: 'pen', title: 'The pen', rows });
  }
  // connection
  {
    n.joined = f.joined;
    const rows: Row[] = [];
    if (f.joined >= 0) rows.push({ label: 'Letters joined to the next', value: pct(f.joined), band: put('joined', ['printed', 'partly joined', 'joined'][inBand(f.joined, BANDS.joined)]), note: 'within a word, counted from the strokes through the middle of the letters' });
    rows.push({ label: 'Pieces of ink a word', value: fmt(f.pieces, 0), band: '' });
    sections.push({ id: 'connection', title: 'Joining', rows });
  }
  // loops
  {
    const rows: Row[] = [];
    if (f.ascLoops >= 0) rows.push({ label: 'Tall letters with a loop', value: pct(f.ascLoops), band: put('ascLoops', f.ascLoops >= 0.5 ? 'looped' : f.ascLoops >= 0.15 ? 'some' : 'plain') });
    if (f.descLoops >= 0) rows.push({ label: 'Tails with a loop', value: pct(f.descLoops), band: put('descLoops', f.descLoops >= 0.5 ? 'looped' : f.descLoops >= 0.15 ? 'some' : 'plain') });
    rows.push({ label: 'Closed loops in the small letters (a, o, e …)', value: String(Math.round(f.loopsMid)), band: '' });
    sections.push({ id: 'loops', title: 'Loops', rows });
  }
  return { mmPx, lines: Math.round(f.lines), words: Math.round(f.words), sections, bands, n };
}

// ---------------------------------------------------------------- the reading (entertainment)

export const DISCLAIMER = 'For fun only. The measurements above are real; the reading below is what graphology traditionally says about them — and ' +
  'controlled studies have not shown that graphology can read character (G. Dean\'s review of some 200 studies, 1992); the British ' +
  'Psychological Society advised against using it to choose people (1993). Nothing here is a way to judge a person — not for a job, ' +
  'a match or a friendship.';

/** graphology's traditional reading of each band (one sentence each; none for a band that has no traditional meaning) */
export const READINGS: Record<string, Record<string, string>> = {
  size: {
    small: 'Small writing is traditionally read as concentration and an eye for detail — someone who works quietly and does not need the spotlight.',
    medium: 'Middle-sized writing is read as a balance between practical sense and the wish to be seen.',
    large: 'Large writing is read as an outgoing nature that likes room, people and attention.',
  },
  upper: {
    tall: 'Tall upper loops and stems are read as ideals, ambition and a mind that reaches beyond the everyday.',
    short: 'Short upper letters are read as a practical, down-to-earth outlook.',
  },
  lower: {
    long: 'Long tails below the line are read as physical energy and a love of activity and the material world.',
    short: 'Short tails are read as energy spent on the present more than on the body\'s pleasures.',
  },
  sizeCV: {
    steady: 'Letters of a steady size are read as self-control and consistency.',
    changing: 'Letters that change size are read as a lively, changeable mood.',
  },
  slant: {
    'far to the right': 'A strong right slant is read as feelings that run ahead — impulsive, warm, quick to react.',
    'to the right': 'A right slant is read as openness to others and readiness to show feelings.',
    upright: 'Upright writing is read as the head ruling the heart — composed and independent.',
    'to the left': 'A left slant is read as reserve: feelings kept in, or a look back to the past.',
    'far to the left': 'A strong left slant is read as strong reserve and guarding one\'s inner life.',
  },
  slantSD: {
    steady: 'An even slant is read as an even temper.',
    changing: 'A slant that keeps changing is read as moods that swing.',
  },
  base: {
    uphill: 'Lines that climb are traditionally read as optimism and high spirits.',
    level: 'Level lines are read as a steady, reliable temper.',
    downhill: 'Lines that fall are read as tiredness or low spirits at the time of writing.',
  },
  wave: {
    wavy: 'A wavy baseline is read as a flexible, easily moved mood.',
    straight: 'A firm, straight baseline is read as self-discipline.',
  },
  wordGap: {
    narrow: 'Words close together are read as a wish for company and closeness.',
    even: 'Even spaces between words are read as a comfortable balance of company and room.',
    wide: 'Wide spaces between words are read as a need for room of one\'s own and a careful, clear mind.',
  },
  lineGap: {
    crowded: 'Lines close together (or touching) are read as a busy mind with many things at once.',
    even: 'Evenly spaced lines are read as orderly thinking.',
    wide: 'Lines far apart are read as a need to stand back and see clearly.',
  },
  left: {
    narrow: 'A narrow left margin is read as warmth to the familiar and the past.',
    wide: 'A wide left margin is read as reserve with strangers and a sense of form.',
  },
  drift: {
    widening: 'A left margin that widens down the page is read as enthusiasm that speeds up as it goes.',
    narrowing: 'A left margin that narrows down the page is read as caution that grows as it goes.',
  },
  right: {
    narrow: 'Writing close to the right edge is read as eagerness to meet what comes.',
    wide: 'A wide right margin is read as caution about the future.',
  },
  stroke: {
    heavy: 'Heavy strokes are read as energy, determination and strong feelings that last.',
    fine: 'Fine strokes are read as sensitivity and a light touch.',
  },
  dark: {
    dark: 'Dark, firm ink is read as commitment and vigour (though a soft pencil or a thick pen gives it too).',
    light: 'Light ink is read as sensitivity and tact (though a hard pencil or a dry pen gives it too).',
  },
  joined: {
    joined: 'Letters joined up are read as logical, step-by-step thinking.',
    'partly joined': 'Letters partly joined are read as logic mixed with flashes of intuition.',
    printed: 'Printed, separate letters are read as intuition, independence and a taste for clarity.',
  },
  ascLoops: { looped: 'Looped tall letters are read as imagination and a rich inner life.' },
  descLoops: { looped: 'Full loops below the line are read as warmth and a wish for the good things of life.' },
};

export interface Reading { section: string; band: string; text: string }
/** the traditional readings of a profile, section by section (only bands that have one) */
export function readings(p: Profile): Reading[] {
  const out: Reading[] = [];
  for (const [id, band] of Object.entries(p.bands)) {
    const t = READINGS[id]?.[band];
    if (t) out.push({ section: id, band, text: t });
  }
  return out;
}

/** the report as text (Copy): the measurements, then the reading with the disclaimer */
export function reportText(p: Profile, r: Reading[], paper: string): string {
  const lines: string[] = [`Handwriting measured — ${p.lines} lines, ${p.words} words${paper ? ` (${paper})` : ''}`];
  for (const s of p.sections) {
    lines.push('', s.title);
    for (const row of s.rows) lines.push(`  ${row.label}: ${row.value}${row.band ? ` — ${row.band}` : ''}`);
  }
  lines.push('', 'What graphology reads into it (for fun only)', DISCLAIMER);
  for (const x of r) lines.push(`  • ${x.text}`);
  return lines.join('\n');
}
