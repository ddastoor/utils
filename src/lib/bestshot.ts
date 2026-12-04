// Best Shot from a Video (potentials #99): which moments of a video make the best photos — no DOM: the unit suite runs it in Node.
// Each moment looked at (the sharpest frame of a short window) comes with how sharp it is and its faces — each face's box, how shut its
// eyes are and how much it smiles (MediaPipe Face Landmarker's blendshapes: eyeBlinkLeft / Right, mouthSmileLeft / Right, 0 – 1) and how
// sharp the face itself is. The best: every face there, every pair of eyes open, sharp — and smiling, when asked.

export interface Box { x: number; y: number; w: number; h: number }
export interface Face { box: Box; blink: number; smile: number; sharp: number }
export interface Moment { t: number; sharp: number; faces: Face[] }
export interface Scored extends Moment {
  /** the order: flawless moments (smiling, when asked) above every other, then by `base` */ score: number;
  /** how good a photo it is within its kind: how sharp, times what is wrong with it */ base: number;
  /** faces whose eyes are shut */ shut: number;
  /** every face smiling (smile ≥ SMILE) */ smiling: boolean;
  /** of the faces the video usually shows */ missing: number;
  /** its place among the video's moments by sharpness, 0 – 1 (the faces' own weighs most) */ sharpness: number;
  /** how sharp against the video's sharpest moments (its 90th percentile), 0 – 1 */ rel: number;
  /** every face the video usually shows there, every pair of eyes open, and not soft */ flawless: boolean;
}

/** eyes shut from this blink score on (open eyes read 0.0 – 0.3, a soft photo's up to 0.35, shut ones 0.6 – 0.9) */
export const BLINK = 0.5;
/** a smile from this score on (a neutral mouth reads 0.1 – 0.2, a smile 0.7 – 0.95) */
export const SMILE = 0.5;
/** soft below this share of the video's sharpest moments (the variance of the Laplacian falls fast with blur: a frame shaken or out of
 *  focus keeps 1 – 10 % of a sharp one's, a sharp one 60 – 100 %) */
export const SOFT = 0.3;
/** sharp from this share on */
export const SHARP = 0.6;

/** each value's place among all of them: 0 the least, 1 the most (ties share the mean of their places) */
export function ranks(v: number[]): number[] {
  const n = v.length;
  if (n <= 1) return v.map(() => 1);
  const order = v.map((x, i) => [x, i] as const).sort((a, b) => a[0] - b[0]), out = new Array<number>(n);
  for (let i = 0; i < n;) {
    let j = i; while (j + 1 < n && order[j + 1][0] === order[i][0]) j++;
    for (let k = i; k <= j; k++) out[order[k][1]] = (i + j) / 2 / (n - 1);
    i = j + 1;
  }
  return out;
}

/** how many faces the video usually shows: the most that at least a fifth of its moments have (one face seen once in a crowd of moments
 *  — a reflection, a poster — does not count) */
export function usualFaces(ms: Moment[]): number {
  if (!ms.length) return 0;
  const max = Math.max(...ms.map((m) => m.faces.length));
  for (let k = max; k >= 1; k--) if (ms.filter((m) => m.faces.length >= k).length >= 0.2 * ms.length) return k;
  return 0;
}

/** every moment scored. First come the flawless moments — every face the video usually shows there, every pair of eyes open, not soft
 *  (and, when smiles are asked for, those where every face smiles before the others) —, then the rest; within each, `base`: how sharp
 *  (the faces' own sharpness weighs most where there are faces), times what is wrong with it — eyes shut (each pair costs much), a face
 *  missing, no smile (when asked for). */
export function score(ms: Moment[], o: { smiles?: boolean } = {}): Scored[] {
  const N = usualFaces(ms);
  const faceMean = (m: Moment) => (m.faces.length ? m.faces.reduce((a, f) => a + f.sharp, 0) / m.faces.length : -1);
  const g = ranks(ms.map((m) => m.sharp));
  const fs = ranks(ms.map(faceMean));
  // how sharp against the video's sharpest moments (their 90th percentile: one noisy frame does not set the scale): by the faces' own
  // sharpness (measured at one scale) where the video has faces and the moment has some, else by the frame's
  const p90 = (v: number[]) => { const a = v.filter((x) => x > 0).sort((x, y) => x - y); return a.length ? a[Math.floor(0.9 * (a.length - 1))] : 0; };
  const byFace = (m: Moment) => N > 0 && m.faces.length > 0;
  const refFace = p90(ms.filter(byFace).map(faceMean)), refFrame = p90(ms.map((m) => m.sharp));
  return ms.map((m, i) => {
    const n = m.faces.length, shut = m.faces.filter((f) => f.blink >= BLINK).length;
    const sharpness = N && n ? 0.7 * fs[i] + 0.3 * g[i] : g[i];
    const [v, ref] = byFace(m) ? [faceMean(m), refFace] : [m.sharp, refFrame];
    const rel = ref > 0 ? Math.min(1, Math.max(0, v) / ref) : 1;
    let s = 0.15 + 0.85 * sharpness;
    const missing = Math.max(0, N - n);
    if (N) s *= n >= N ? 1 : Math.pow(n / N, 1.5);
    if (shut) s *= 0.3 / shut;
    if (n) s *= 1 - 0.2 * (m.faces.reduce((a, f) => a + Math.min(1, f.blink), 0) / n);     // the more open, the better (a tie-breaker)
    const smileMean = n ? m.faces.reduce((a, f) => a + f.smile, 0) / n : 0;
    if (o.smiles && N) s *= 0.4 + 0.6 * smileMean;
    const smiling = n > 0 && m.faces.every((f) => f.smile >= SMILE);
    const flawless = !missing && !shut && rel >= SOFT;
    const tier = (flawless ? 1 : 0) + (flawless && o.smiles && N && smiling ? 1 : 0);
    return { ...m, score: tier + s, base: s, shut, smiling, missing, sharpness, rel, flawless };
  });
}

/** the best `n`, at least `gap` seconds apart (a moment and the frame next to it are one photo), best first — frames' times are
 *  decimals a double cannot hold (3.3 − 2.7 is 0.5999…): apart by the gap within a microsecond is apart */
export function pick(sc: Scored[], n: number, gap: number): Scored[] {
  const out: Scored[] = [];
  for (const m of [...sc].sort((a, b) => b.score - a.score || a.t - b.t)) {
    if (out.length >= n) break;
    if (out.every((p) => Math.abs(p.t - m.t) >= gap - 1e-6)) out.push(m);
  }
  return out;
}

/** the window each moment is the best frame of: about 4 a second, at most `most` in all (a long video: longer windows) */
export const windowOf = (duration: number, most = 240) => Math.max(0.25, duration / most);
/** moments of one photo apart: at least 0.6 s, longer in a long video so that the picks spread over it */
export const gapOf = (duration: number, n: number) => Math.max(0.6, Math.min(5, duration / (n * 3)));

/** a name for files: the video's own, without the characters Windows, macOS or Linux refuse, nor dots or dashes at its ends */
export const safeBase = (name: string) => name.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '-').replace(/^[-.\s]+|[-.\s]+$/g, '') || 'video';
/** a photo's file name: the video's and the moment's, to the tenth — "beach-0m02.4s.jpg", "beach-1m00.0s.jpg" */
export function photoName(video: string, t: number): string {
  const r = Math.round(t * 10) / 10, m = Math.floor(r / 60), s = r - m * 60;
  return `${safeBase(video)}-${m}m${s.toFixed(1).padStart(4, '0')}s.jpg`;
}

/** what a moment is, in a few words */
export function words(m: Scored, usual: number): string[] {
  const out: string[] = [];
  const n = m.faces.length;
  if (usual) {
    const all = (k: number) => (k === 2 ? 'Both' : `All ${k}`);
    out.push(m.shut ? (m.shut === 1 ? (n === 1 ? 'Eyes shut' : '1 pair of eyes shut') : m.shut === n ? `${all(n)} pairs of eyes shut` : `${m.shut} pairs of eyes shut`) : n === 1 ? 'Eyes open' : `${all(n)} pairs of eyes open`);
    if (m.missing) out.push(`${n} of ${usual} faces`);
    if (m.smiling) out.push(n === 1 ? 'Smiling' : n === 2 ? 'Both smiling' : 'All smiling');
  }
  out.push(m.rel >= SHARP ? 'Sharp' : m.rel >= SOFT ? 'Fairly sharp' : 'Soft');
  return out;
}
