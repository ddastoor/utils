// Subtitle Sync's helpers (no DOM: the unit suite runs them in Node): a cue's text without its markup, ffsubsync's rule for a
// line that is no dialogue, the cues as the engine lines them up, and the moves a person makes by hand (a shift, two points, a
// frame rate).
import type { SubFormat, SubInfo } from '../wasm/subsync';

export interface Cue {
  /** times as read (s) */
  start: number;
  end: number;
  /** the text without markup, lines apart by \n */
  text: string;
  /** shown (not an ASS comment) */
  shown: boolean;
  /** a line of dialogue (not a sound, music or a credit) */
  speech: boolean;
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', lrm: '', rlm: '' };

/** a cue's text as a reader sees it */
export function plainText(format: SubFormat, raw: string): string {
  let s = raw.replace(/\r/g, '');
  if (format === 'ass') {
    s = s.replace(/\{[^}]*\}/g, '').replace(/\\[Nn]/g, '\n').replace(/\\h/g, ' ');
  } else if (format === 'sub') {
    s = s.replace(/\{[a-zA-Z]:[^}]*\}/g, '').split('|').map((x) => x.replace(/^\//, '')).join('\n');
  } else {
    s = s.replace(/<[^>]*>/g, '').replace(/\{\\[^}]*\}/g, '');
    if (format === 'vtt') s = s.replace(/&(amp|lt|gt|quot|apos|nbsp|lrm|rlm);/g, (_, k) => ENTITIES[k]);
  }
  return s.split('\n').map((x) => x.trim()).filter(Boolean).join('\n');
}

const NESTER: Record<string, string> = { '(': ')', '{': '}', '[': ']', '（': '）', '【': '】', '「': '」' };
const NON_DIALOGUE = new Set([...'♪♫♬♩🎵🎶']);
/** ffsubsync's _is_metadata: a line that is no dialogue — empty, all in brackets ([Door slams], (laughs)), music signs alone,
 *  and at the very start or end a credit (one saying "English", or "… - …") */
export function isMetadata(text: string, atEdge: boolean): boolean {
  const c = text.replace(/<[^>]+>/g, '').trim();
  if (!c) return true;
  const chars = [...c];
  if (NESTER[chars[0]] && chars[chars.length - 1] === NESTER[chars[0]]) return true;
  if (chars.every((ch) => /\s/.test(ch) || NON_DIALOGUE.has(ch))) return true;
  if (atEdge && (c.toLowerCase().includes('english') || c.includes(' - '))) return true;
  return false;
}

/** the cues of a file as read, their text decoded and plain, each marked as dialogue or not */
export function cuesOf(info: SubInfo): Cue[] {
  const dec = new TextDecoder(info.label);
  const shown = info.cues.filter((c) => c.kind === 0);
  let k = 0;
  return info.cues.map((c) => {
    const text = plainText(info.format, dec.decode(info.buf.subarray(c.from, c.to)));
    const isShown = c.kind === 0;
    const edge = isShown && (k === 0 || k === shown.length - 1);
    if (isShown) k++;
    return { start: c.start, end: c.end, text, shown: isShown, speech: isShown && !isMetadata(text, edge) };
  });
}

/** A move of every cue's times: t → t·scale + offset, or one offset a cue (the split) */
export interface Move { scale: number; offset: number; offsets?: number[] }
export const IDENTITY: Move = { scale: 1, offset: 0 };
export function moved(cues: Cue[], m: Move): Array<[number, number]> {
  return cues.map((c, i) => {
    const o = m.offsets ? m.offsets[i] : m.offset;
    return [c.start * m.scale + o, c.end * m.scale + o];
  });
}
/** a move after another: first a, then b */
export function compose(a: Move, b: Move): Move {
  if (a.offsets || b.offsets) {
    const n = (a.offsets || b.offsets)!.length;
    return { scale: a.scale * b.scale, offset: 0, offsets: Array.from({ length: n }, (_, i) => (a.offsets ? a.offsets[i] : a.offset) * b.scale + (b.offsets ? b.offsets[i] : b.offset)) };
  }
  return { scale: a.scale * b.scale, offset: a.offset * b.scale + b.offset };
}
/** two points: the cue that starts at a1 should start at b1, the one at a2 at b2 (a straight line through both) */
export function twoPoints(a1: number, b1: number, a2: number, b2: number): Move | null {
  if (Math.abs(a2 - a1) < 0.001) return null;
  const scale = (b2 - b1) / (a2 - a1);
  if (!(scale > 0.5 && scale < 2)) return null;
  return { scale, offset: b1 - a1 * scale };
}
/** subtitles made for a video at `from` frames a second, for one at `to`: times × from / to */
export const fpsMove = (from: number, to: number): Move => ({ scale: from / to, offset: 0 });

export const FPS = [23.976, 24, 25, 29.97, 30, 50, 59.94, 60];
/** a ratio as the frame rates people know it by ("25 → 23.976 fps"), or null */
export function ratioName(r: number): string | null {
  if (Math.abs(r - 1) < 1e-9) return null;
  for (const a of FPS) for (const b of FPS) if (a !== b && Math.abs(a / b - r) < 2e-6) return `${fmtFps(a)} → ${fmtFps(b)} fps`;
  return null;
}
const fmtFps = (x: number) => (Number.isInteger(x) ? String(x) : x.toFixed(3).replace(/0+$/, ''));

/** h:mm:ss.mmm (or mm:ss.mmm under an hour) */
export function clock(t: number, ms = true): string {
  const neg = t < 0, v = Math.abs(t), total = Math.round(v * 1000);
  const h = Math.floor(total / 3600000), m = Math.floor((total % 3600000) / 60000), s = Math.floor((total % 60000) / 1000), f = total % 1000;
  const core = `${h ? `${h}:${String(m).padStart(2, '0')}` : String(m)}:${String(s).padStart(2, '0')}${ms ? `.${String(f).padStart(3, '0')}` : ''}`;
  return (neg ? '−' : '') + core;
}
/** a time as people type it: 1:02:03.5, 62.5, 1m2.5s, 1:02,500 — or null */
export function readClock(text: string): number | null {
  const s = text.trim().replace(',', '.').replace(/^[−–]/, '-');
  if (!s) return null;
  let m = /^(-)?(?:(\d+):)?(\d{1,2}):(\d{1,2}(?:\.\d+)?)$/.exec(s);
  if (m) { const v = (+(m[2] || 0)) * 3600 + +m[3] * 60 + +m[4]; return m[1] ? -v : v; }
  m = /^(-)?(?:(\d+(?:\.\d+)?)h)?\s*(?:(\d+(?:\.\d+)?)m)?\s*(?:(\d+(?:\.\d+)?)s)?$/i.exec(s);
  if (m && (m[2] || m[3] || m[4])) { const v = (+(m[2] || 0)) * 3600 + (+(m[3] || 0)) * 60 + +(m[4] || 0); return m[1] ? -v : v; }
  m = /^([+-])?(\d+(?:\.\d+)?)$/.exec(s);
  if (m) return (m[1] === '-' ? -1 : 1) * +m[2];
  return null;
}
/** a shift said in words: "4.25 s later", "3.1 s earlier" */
export function shiftWords(o: number): string {
  const a = Math.abs(o);
  if (a < 0.0005) return 'not moved';
  const v = a >= 60 ? clock(a) : `${a.toFixed(a >= 10 ? 1 : 2).replace(/\.?0+$/, '')} s`;
  return `${v} ${o > 0 ? 'later' : 'earlier'}`;
}

/** runs of cues with one offset (the split): [first cue, last cue, offset] */
export function segments(offsets: number[]): Array<[number, number, number]> {
  const out: Array<[number, number, number]> = [];
  offsets.forEach((o, i) => { const l = out[out.length - 1]; if (l && Math.abs(l[2] - o) < 1e-9) l[1] = i; else out.push([i, i, o]); });
  return out;
}

// ------------------------------------------------------------------ the voice detector's signal
/** ffsubsync's signals: 100 samples a second */
export const RATE = 100;
/** Earshot's delay: its score of a 16-ms frame describes the sound about two frames earlier (its context is the frame and the
 *  two before it) — measured on the test episode against where its speech truly is (30 ms), taken off its signal */
export const VOICE_LAG = 0.032;
