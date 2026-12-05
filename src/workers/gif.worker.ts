// GIF Maker's encoder: gifski (pngquant's author's GIF encoder — a palette of its own for each frame, carried across frames, and temporal
// dithering: thousands of colours a frame) as jamsinclair's gifski-wasm 2.2.0 builds it (AGPL-3.0; the single-thread build — GitHub Pages
// cannot give a page shared memory). The frames arrive one picture at a time (each picture once, however often the GIF shows it), the GIF's
// order and each frame's time with "encode"; gifski takes them all in one buffer and gives the GIF back. Its call cannot be interrupted:
// Stop ends this worker.
import init, { encode } from '../../node_modules/gifski-wasm/pkg/gifski_wasm.js';
import wasmUrl from '../../node_modules/gifski-wasm/pkg/gifski_wasm_bg.wasm?url';

let ready: Promise<unknown> | null = null;
let w = 0, h = 0;
const pics = new Map<number, Uint8Array>();
const post = (m: any, t: Transferable[] = []) => (self as any).postMessage(m, t);

self.onmessage = async (ev: MessageEvent<any>) => {
  const d = ev.data;
  try {
    if (d.op === 'begin') { w = d.w; h = d.h; pics.clear(); ready ||= init(wasmUrl); return post({ id: d.id, op: 'begin', result: true }); }
    if (d.op === 'picture') { pics.set(d.key, new Uint8Array(d.rgba)); return; }
    if (d.op === 'encode') {
      await (ready ||= init(wasmUrl));
      const frames = d.frames as Array<{ key: number; cs: number }>, fs = w * h * 4;
      if (frames.length < 2) throw new Error('A GIF needs two frames at least.');
      let all: Uint8Array;
      try { all = new Uint8Array(frames.length * fs); } catch { throw new Error('This device has not the memory for so many frames: make the GIF shorter, smaller or with fewer frames a second.'); }
      frames.forEach((f, k) => {
        const p = pics.get(f.key);
        if (!p || p.length !== fs) throw new Error('A frame is missing.');
        all.set(p, k * fs);
      });
      pics.clear(); // gifski copies the frames: ours can go
      const t0 = performance.now();
      const gif = encode(all, frames.length, w, h, undefined, new Uint32Array(frames.map((f) => f.cs * 10)), d.quality, d.repeat, undefined, undefined);
      if (!gif || !gif.length) throw new Error('gifski made no GIF.');
      const out = gif.slice().buffer;
      return post({ id: d.id, op: 'encode', result: { gif: out, ms: performance.now() - t0 } }, [out]);
    }
    throw new Error(`Unknown step: ${d.op}`);
  } catch (e: any) {
    const msg = e instanceof RangeError || /memory|allocation/i.test(String(e?.message)) ? 'This device ran out of memory making the GIF: make it shorter, smaller or with fewer frames a second.' : e?.message || String(e);
    post({ id: d.id, op: d.op, error: msg });
  }
};
