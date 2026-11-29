// The Old Photo Album Scanner's work off the page's main thread (potentials #98): the photos' pixels kept here (sent once, by id), the
// prints found in a photo, the shots of one print lined up and joined without their glare, a print drawn straight — src/lib/album.ts on
// imgproc.wasm (wasm/imgproc/album.c).
import { instantiateWasi } from '../wasm/wasi';
import { bindImgproc, type Img, type Imgproc } from '../wasm/imgproc';
import wasmUrl from '../wasm/bin/imgproc.wasm?url';
import { fuseShots, findPrintsIn, printSize, straighten, insetQuad, turnQuad, type Ip } from '../lib/album';

let ip: Promise<Imgproc> | null = null;
const photos = new Map<number, Img>();
const post = (m: any, t: Transferable[] = []) => (self as any).postMessage(m, t);
/** the picture turned clockwise `turns` quarter turns, colours stretched by `levels` (0 – 1) */
const finish = (p: Ip, img: Img, levels: number) => (levels > 0 ? p.autoLevels(img, levels) : img);

self.onmessage = async (ev: MessageEvent<any>) => {
  const { id, op } = ev.data;
  try {
    ip ||= instantiateWasi(wasmUrl).then((x) => bindImgproc(x.exports));
    const p = await ip;
    if (op === 'add') {
      const img: Img = ev.data.img;
      photos.set(ev.data.photo, img);
      return post({ id, op, result: { prints: findPrintsIn(p, img) } });
    }
    if (op === 'remove') { photos.delete(ev.data.photo); return post({ id, op, result: null }); }
    if (op === 'clear') { photos.clear(); return post({ id, op, result: null }); }
    if (op === 'find') return post({ id, op, result: { prints: findPrintsIn(p, need(ev.data.photo)) } });
    if (op === 'size') {
      const img = need(ev.data.photo);
      return post({ id, op, result: printSize(p, ev.data.corners, img.width, img.height, ev.data.focal, ev.data.max) });
    }
    if (op === 'snap') {
      const img = need(ev.data.photo), long = Math.max(img.width, img.height);
      const s = p.snapQuad(img, ev.data.corners, Math.min(40, Math.max(4, 0.012 * long)));
      return post({ id, op, result: { corners: s.edges === 4 ? s.corners : ev.data.corners, edges: s.edges } });
    }
    if (op === 'straight') {
      const img = need(ev.data.photo), { corners, max, focal, inset, turns, levels } = ev.data;
      const q = turnQuad(insetQuad(p, corners, inset ?? 0), turns ?? 0);
      const s = printSize(p, q, img.width, img.height, focal, max);
      const out = finish(p, straighten(p, img, q, s.W, s.H), levels ?? 0);
      return post({ id, op, result: { img: out, ratio: s.ratio, how: s.how } }, [out.data.buffer]);
    }
    if (op === 'fuse') {
      const { shots, max, inset, turns, levels } = ev.data as { shots: { photo: number; corners: number[]; focal: number }[]; max: number; inset: number; turns: number; levels: number };
      const r = fuseShots(p, shots.map((s) => ({ img: need(s.photo), corners: turnQuad(insetQuad(p, s.corners, inset ?? 0), turns ?? 0), focal: s.focal })), { max });
      const out = finish(p, r.img, levels ?? 0);
      return post({ id, op, result: { ...r, img: out } }, [out.data.buffer]);
    }
    throw new Error(`Unknown step: ${op}`);
  } catch (e: any) {
    post({ id, op, error: e?.message || String(e) });
  }
};
function need(photo: number): Img {
  const img = photos.get(photo);
  if (!img) throw new Error('That photo is no longer here — add it again.');
  return img;
}
