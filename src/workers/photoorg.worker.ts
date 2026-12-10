// The Photo Organizer's ExifTool: zeroperl (the Perl the EXIF tab runs ExifTool on: public/vendor/exiftool/zeroperl.wasm) in a
// worker, one interpreter kept for the tab's life — a batch of photos' dates read in one run, a file's dates changed in another
// (src/lib/photoorg-perl.ts). One job at a time: two runs interleaved at the interpreter's awaits crashed the EXIF tab's page.
// zeroperl decides it runs in a browser by `window` and `document` (a worker has neither) and would otherwise reach for Node's
// file system; these two names and a fetch that finds the module where this site serves it are all it needs.
(self as any).window = self;
(self as any).document = {};
import { readBatch, writeDates, PERL_ENV, type PerlRun, type DateOp } from '../lib/photoorg-perl';

let base = '';
let made: Promise<PerlRun> | null = null;
const perl = () => {
  if (!made) {
    made = (async () => {
      const { ZeroPerl, MemoryFileSystem } = await import('@6over3/zeroperl-ts');
      const fs = new MemoryFileSystem({ '/': '' }), out = { text: '' }, dec = new TextDecoder();
      const p = await ZeroPerl.create({
        env: PERL_ENV, fileSystem: fs,
        stdout: (d: string | Uint8Array) => { out.text += typeof d === 'string' ? d : dec.decode(d, { stream: true }); },
        stderr: () => {},
        fetch: (() => fetch(new URL('vendor/exiftool/zeroperl.wasm', base))) as any,
      });
      return { perl: p as any, fs: fs as any, out };
    })();
    made.catch(() => { made = null; });
  }
  return made;
};

export type Job = { id: number; base: string } & (
  | { op: 'read'; files: Array<{ data: Blob; ext: string }>; start: number }
  | { op: 'write'; data: Blob | Uint8Array; ext: string; ops: DateOp[] }
);

async function handle(j: Job) {
  base = j.base;
  try {
    const run = await perl();
    if (j.op === 'read') (self as any).postMessage({ id: j.id, result: await readBatch(run, j.files, j.start) });
    else {
      const r = await writeDates(run, j.data, j.ext, j.ops);
      // the new file's bytes are a part of a buffer made a little larger: sent as a copy of their own, transferred
      if (r.bytes && (r.bytes.byteOffset || r.bytes.byteLength !== r.bytes.buffer.byteLength)) r.bytes = r.bytes.slice();
      (self as any).postMessage({ id: j.id, result: r }, r.bytes ? [r.bytes.buffer] : []);
    }
  } catch (err: any) {
    (self as any).postMessage({ id: j.id, error: err?.message || String(err) });
  }
}
let queue: Promise<void> = Promise.resolve();
self.onmessage = (e: MessageEvent<Job>) => { queue = queue.then(() => handle(e.data)); };
