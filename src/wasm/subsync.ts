// Wrapper for subsync.wasm (Rust, built by us — wasm/subsync): subtitle files read and their times rewritten in place (SRT,
// WebVTT, ASS / SSA, SBV, MicroDVD; every other byte kept), ffsubsync's alignment of subtitles to speech (ported), a streaming
// resampler (audio.wasm's kernel) and the voice detector Earshot 2.0 on a sound fed a piece at a time.
import { instantiateWasi } from './wasi';
import wasmUrl from './bin/subsync.wasm?url';
import { lazyEngine } from '../lifecycle';

export type SubFormat = 'srt' | 'vtt' | 'ass' | 'sbv' | 'sub';
/** A cue as read: its times (s), kind (0 shown, 1 not shown: an ASS comment), and its text's bytes in `buf` */
export interface RawCue { start: number; end: number; kind: number; from: number; to: number }
export interface SubInfo {
  format: SubFormat;
  /** the encoding of `buf`, for a TextDecoder (UTF-16 files are read as their UTF-8 copy) */
  label: string;
  /** the file's own encoding */
  fileLabel: string;
  bom: number;
  utf16: '' | 'le' | 'be';
  crlf: boolean;
  /** MicroDVD's frame rate (0 for the other formats); fpsDeclared: the file says it */
  fps: number;
  fpsDeclared: boolean;
  warnings: string[];
  cues: RawCue[];
  /** the text the cues' bytes point into */
  buf: Uint8Array;
}
export interface AlignResult {
  ratio: number;
  offset: number;
  score: number;
  /** every frame-rate ratio tried: [ratio, offset, score] */
  tried: Array<[number, number, number]>;
  /** the share of the dialogue's time on speech, as the subtitles were and as lined up */
  before: number;
  after: number;
  /** with cuts allowed: an offset for every cue (s) at the ratio found */
  split?: { ratio: number; score: number; offsets: number[]; after: number };
}
export interface AlignOptions {
  /** how far the subtitles may be off (s) */
  maxOffset: number;
  /** the reference is another subtitle file */
  subsRef?: boolean;
  /** try the usual frame-rate ratios */
  fixFps?: boolean;
  /** cuts: every cue its own offset, a penalty for each change */
  split?: boolean;
  /** read the reference as speech from 0.5 (else its probability as it is) */
  hard?: boolean;
  splitPenalty?: number;
  lengthPenalty?: number;
}

const dec = new TextDecoder();
export function bindSubsync(e: any) {
  const outBytes = () => new Uint8Array(e.memory.buffer, e.ss_out_ptr(), e.ss_out_len()).slice();
  const outText = () => dec.decode(new Uint8Array(e.memory.buffer, e.ss_out_ptr(), e.ss_out_len()));
  const withBytes = <T>(file: Uint8Array, f: (p: number, n: number) => T): T => {
    const n = file.length, p = e.ss_alloc(n);
    new Uint8Array(e.memory.buffer, p, n).set(file);
    try { return f(p, n); } finally { e.ss_free(p, n); }
  };
  return {
    /** A subtitle file read: its format, encoding and cues (an error: the reason in words) */
    parse(file: Uint8Array, fps = 0): SubInfo {
      return withBytes(file, (p, n) => {
        if (e.ss_parse(p, n, fps) !== 0) throw new Error(outText());
        const j = JSON.parse(outText());
        const buf = new Uint8Array(e.memory.buffer, e.ss_buf_ptr(), e.ss_buf_len()).slice();
        return { ...j, cues: (j.cues as number[][]).map(([start, end, kind, from, to]) => ({ start, end, kind, from, to })), buf };
      });
    },
    /** The file with every cue's times replaced (seconds, in the order parse gave the cues); clamped: times put at 0:00 */
    write(file: Uint8Array, times: Array<[number, number]>, fps = 0): { bytes: Uint8Array; clamped: number } {
      return withBytes(file, (p, n) => {
        const t = new Float64Array(times.length * 2);
        times.forEach(([a, b], i) => { t[2 * i] = a; t[2 * i + 1] = b; });
        const tp = e.ss_alloc(t.byteLength);
        new Float64Array(e.memory.buffer, tp, t.length).set(t);
        try {
          if (e.ss_write(p, n, fps, tp, t.length) !== 0) throw new Error(outText());
          return { bytes: outBytes(), clamped: e.ss_clamped() };
        } finally { e.ss_free(tp, t.byteLength); }
      });
    },
    /** ffsubsync's alignment: the reference (100 samples a second) against the cues (start, end, speech) */
    align(reference: Float32Array, cues: Array<{ start: number; end: number; speech: boolean }>, o: AlignOptions): AlignResult {
      const rp = e.ss_alloc(reference.byteLength || 4);
      new Float32Array(e.memory.buffer, rp, reference.length).set(reference);
      const c = new Float64Array(cues.length * 3);
      cues.forEach((x, i) => { c[3 * i] = x.start; c[3 * i + 1] = x.end; c[3 * i + 2] = x.speech ? 1 : 0; });
      const cp = e.ss_alloc(c.byteLength || 8);
      new Float64Array(e.memory.buffer, cp, c.length).set(c);
      const flags = (o.subsRef ? 1 : 0) | (o.fixFps ? 2 : 0) | (o.split ? 4 : 0) | (o.hard ? 8 : 0);
      try {
        if (e.ss_align(rp, reference.length, cp, cues.length, o.maxOffset, flags, o.splitPenalty ?? 5, o.lengthPenalty ?? 0.25) !== 0) throw new Error(outText());
        return JSON.parse(outText());
      } finally { e.ss_free(rp, reference.byteLength || 4); e.ss_free(cp, c.byteLength || 8); }
    },
    /** A resampler to 48 kHz (or any rate): push planar channels, get mono samples back (× gain: 32768 for the voice detector) */
    resampler(inRate: number, outRate = 48000, gain = 1) {
      const h = e.ss_rs_new(inRate, outRate, gain);
      let cap = 0, p = 0;
      return {
        push(planar: Float32Array, frames: number, ch: number, last = false): Float32Array {
          const need = frames * ch * 4;
          if (need > cap) { if (p) e.ss_free(p, cap); cap = Math.max(need, 4096); p = e.ss_alloc(cap); }
          if (need) new Float32Array(e.memory.buffer, p, frames * ch).set(planar.subarray(0, frames * ch));
          const n = e.ss_rs_push(h, p || 0, frames, ch, last ? 1 : 0);
          return n ? new Float32Array(e.memory.buffer, e.ss_rs_ptr(h), n).slice() : new Float32Array(0);
        },
        free() { if (p) e.ss_free(p, cap); p = 0; cap = 0; e.ss_rs_free(h); },
      };
    },
    /** Earshot's voice detector on a sound fed a piece at a time (planar channels at its own rate) */
    voice(inRate: number) {
      const h = e.ss_vad_new(inRate);
      let cap = 0, p = 0, freed = false;
      const f32 = (n: number) => new Float32Array(e.memory.buffer, e.ss_vad_ptr(h), n).slice();
      return {
        /** → the seconds of sound heard so far */
        push(planar: Float32Array, frames: number, ch: number, last = false): number {
          const need = frames * ch * 4;
          if (need > cap) { if (p) e.ss_free(p, cap); cap = Math.max(need, 4096); p = e.ss_alloc(cap); }
          if (need) new Float32Array(e.memory.buffer, p, frames * ch).set(planar.subarray(0, frames * ch));
          return e.ss_vad_push(h, p || 0, frames, ch, last ? 1 : 0);
        },
        /** one value every 10 ms (ffsubsync's signal); `lag`: the detector's delay, taken off */
        signal(lag = 0): Float32Array { return f32(e.ss_vad_signal(h, lag)); },
        /** the scores as the detector gave them, one a 16-ms frame */
        scores(): Float32Array { return f32(e.ss_vad_scores(h)); },
        free() { if (freed) return; freed = true; if (p) e.ss_free(p, cap); p = 0; cap = 0; e.ss_vad_free(h); },
      };
    },
    /** reference subtitles as a signal: 1 where a line of dialogue stands, 100 samples a second */
    refSignal(cues: Array<{ start: number; end: number; speech: boolean }>): Float32Array {
      const c = new Float64Array(cues.length * 3);
      cues.forEach((x, i) => { c[3 * i] = x.start; c[3 * i + 1] = x.end; c[3 * i + 2] = x.speech ? 1 : 0; });
      const p = e.ss_alloc(c.byteLength || 8);
      new Float64Array(e.memory.buffer, p, c.length).set(c);
      try { const n = e.ss_ref_signal(p, cues.length); return new Float32Array(e.memory.buffer, e.ss_f32_ptr(), n).slice(); }
      finally { e.ss_free(p, c.byteLength || 8); }
    },
    /** Earshot's scores of 16-kHz sound as it is, 256 samples a frame (the tests' way in) */
    voiceFrames(x: Float32Array): Float32Array {
      const p = e.ss_alloc(x.byteLength || 4);
      new Float32Array(e.memory.buffer, p, x.length).set(x);
      try { const n = e.ss_vad_frames(p, x.length); return new Float32Array(e.memory.buffer, e.ss_f32_ptr(), n).slice(); }
      finally { e.ss_free(p, x.byteLength || 4); }
    },
  };
}
export type Subsync = ReturnType<typeof bindSubsync>;
/** The engine, fetched on first use (a download that fails is not remembered: the next call tries again). */
export const subsync = lazyEngine('subsync', () => instantiateWasi(wasmUrl).then((x) => bindSubsync(x.exports)));
