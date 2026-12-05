// Subtitle Sync's work off the page's main thread: a video's (or a sound's) audio read a piece at a time — mediabunny takes the file
// apart, the browser's own decoders (WebCodecs) decode it — and heard by the voice detector in subsync.wasm (Earshot), which leaves
// ffsubsync's signal, one value every 10 ms, kept here by id; and the alignment of the subtitles against that signal, or against
// reference subtitles (ffsubsync's method, ported — wasm/subsync/src/align.rs). Nothing of the file is kept but the signal.
import { instantiateWasi } from '../wasm/wasi';
import { bindSubsync, type Subsync, type AlignOptions } from '../wasm/subsync';
import wasmUrl from '../wasm/bin/subsync.wasm?url';
import { VOICE_LAG } from '../lib/subtitles';

let engine: Promise<Subsync> | null = null;
const signals = new Map<number, Float32Array>();
const stopped = new Set<number>();
const post = (m: any, t: Transferable[] = []) => (self as any).postMessage(m, t);
const ss = () => (engine ||= instantiateWasi(wasmUrl).then((x) => bindSubsync(x.exports)));

type Cue = { start: number; end: number; speech: boolean };

/** The sound of `file` heard: the signal, every 10 ms from the media's time 0 (a sound that starts later begins with silence; one
 *  that starts before 0 — an encoder's priming — loses what comes before). */
async function listen(id: number, file: Blob) {
  const s = await ss();
  const mb = await import('mediabunny');
  const input = new mb.Input({ source: new mb.BlobSource(file), formats: mb.ALL_FORMATS });
  try {
    let track: Awaited<ReturnType<typeof input.getPrimaryAudioTrack>>;
    try { track = await input.getPrimaryAudioTrack(); } catch { return post({ id, op: 'listen', error: 'This file is no video or sound this browser can read — MP4, MOV, WebM, MKV, MP3, M4A, WAV, OGG and FLAC are.' }); }
    if (!track) return post({ id, op: 'listen', error: 'This file has no sound in it — the speech is what the subtitles are lined up with.' });
    const codec = track.codec || '';
    if (!(await track.canDecode())) return post({ id, op: 'listen', cannotDecode: true, codec, error: `This browser cannot decode ${codec || 'this kind of'} sound in pieces.` });
    let duration = 0;
    try { duration = await input.computeDuration(); } catch { /* unknown: the progress shows the time heard */ }
    const sink = new mb.AudioSampleSink(track);
    let v: ReturnType<Subsync['voice']> | null = null, rate = 0, ch = 1, fed = 0, last = 0, buf = new Float32Array(0), heard = 0;
    try {
      for await (const sample of sink.samples()) {
        try {
          if (stopped.has(id)) break;
          if (!v) { rate = sample.sampleRate; ch = Math.max(1, sample.numberOfChannels); v = s.voice(rate); }
          let n = sample.numberOfFrames;
          if (sample.sampleRate !== rate || sample.numberOfChannels !== ch || n <= 0) continue; // a change of layout mid-stream: such a piece is left out
          // where this piece belongs on the media's timeline, in frames: a gap filled with silence, an overlap left out
          const at = Math.round(sample.timestamp * rate);
          let skip = 0;
          if (at > fed) {
            const gap = Math.min(at - fed, rate * 3600);
            const z = new Float32Array(Math.min(gap, 1 << 16) * ch);
            for (let left = gap; left > 0;) { const k = Math.min(left, z.length / ch); v.push(z, k, ch); left -= k; }
            fed += gap;
          } else if (at < fed) skip = Math.min(n, fed - at);
          if (skip >= n) continue;
          if (buf.length < n * ch) buf = new Float32Array(n * ch);
          for (let c = 0; c < ch; c++) sample.copyTo(buf.subarray(c * n, (c + 1) * n), { planeIndex: c, format: 'f32-planar' });
          if (skip) { for (let c = 0; c < ch; c++) buf.copyWithin(c * (n - skip), c * n + skip, (c + 1) * n); n -= skip; }
          heard = v.push(buf, n, ch);
          fed += n;
        } finally { sample.close(); }
        const now = Date.now();
        if (now - last > 250) {
          last = now; post({ id, op: 'progress', heard, duration });
          // a sound decoded without WebCodecs (PCM: a WAV, an AIFF) comes through promises alone, which never let a message in: a pause
          // here lets Stop through
          await new Promise((r) => setTimeout(r, 0));
        }
      }
      if (!v) return post({ id, op: 'listen', error: 'The sound could not be read: no part of it decoded.' });
      heard = v.push(new Float32Array(0), 0, ch, true);
      const sig = v.signal(VOICE_LAG);
      signals.set(id, sig);
      const copy = sig.slice();
      post({ id, op: 'listen', result: { signal: copy, heard, duration: duration || heard, rate, channels: ch, codec, stopped: stopped.has(id) } }, [copy.buffer]);
    } finally { v?.free(); }
  } finally { input.dispose(); stopped.delete(id); }
}

/** The sound handed over decoded (a browser that cannot decode it in pieces: the page decoded it whole), planar channels a piece at a time */
const feeds = new Map<number, ReturnType<Subsync['voice']>>();

self.onmessage = async (ev: MessageEvent<any>) => {
  const { id, op } = ev.data;
  try {
    if (op === 'listen') return await listen(id, ev.data.file);
    if (op === 'stop') { stopped.add(id); return; }
    if (op === 'forget') { signals.delete(id); return; }
    if (op === 'feed') {
      const s = await ss();
      let v = feeds.get(id);
      if (!v) { v = s.voice(ev.data.rate); feeds.set(id, v); }
      const { pcm, frames, channels, last } = ev.data as { pcm: Float32Array; frames: number; channels: number; last: boolean };
      const heard = v.push(pcm, frames, channels, last);
      if (!last) return post({ id, op: 'progress', heard, duration: ev.data.duration });
      const sig = v.signal(VOICE_LAG); v.free(); feeds.delete(id);
      signals.set(id, sig);
      const copy = sig.slice();
      return post({ id, op: 'listen', result: { signal: copy, heard, duration: ev.data.duration || heard, rate: ev.data.rate, channels, codec: ev.data.codec || '', stopped: !!ev.data.stopped } }, [copy.buffer]);
    }
    if (op === 'align') {
      const s = await ss();
      const { cues, opts, ref, refCues } = ev.data as { cues: Cue[]; opts: AlignOptions; ref?: number; refCues?: Cue[] };
      const reference = refCues ? s.refSignal(refCues) : signals.get(ref!);
      if (!reference) throw new Error('The sound heard before is gone — choose the video again.');
      return post({ id, op, result: s.align(reference, cues, { ...opts, subsRef: !!refCues }) });
    }
    throw new Error(`Unknown step: ${op}`);
  } catch (e: any) {
    post({ id, op, error: e?.message || String(e) });
  }
};
