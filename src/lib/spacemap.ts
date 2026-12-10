// The Folder Space Map's list of folders and files (no DOM): what the walk of a folder finds, kept as columns of numbers
// (a million files take about 70 MB), packed for the engine (devcore-folders.wasm, wasm/devcore/src/folders.rs), and the
// engine's answers read back. Only names, sizes and dates are kept — never what is inside a file.
import type { Devcore } from '../wasm/devcore';

/** The kinds of file, in the order of their colours (the categorical slots of the map; "Other" is the grey). */
export const KINDS = [
  { name: 'Videos', exts: 'mp4 m4v mkv mov avi wmv webm flv f4v mpg mpeg mpe m2v m2ts mts ts vob 3gp 3g2 ogv rm rmvb asf divx mxf dv insv lrv' },
  { name: 'Pictures', exts: 'jpg jpeg jpe jfif png gif bmp tif tiff webp heic heif avif jxl svg svgz ico icns psd psb xcf kra raw cr2 cr3 crw nef nrw arw srf sr2 dng orf rw2 raf pef srw x3f ai eps exr hdr tga dds' },
  { name: 'Music & sound', exts: 'mp3 m4a m4b aac flac wav wave aif aiff aifc ogg oga opus wma alac ape wv mid midi amr ac3 dts mka caf au snd' },
  { name: 'Documents', exts: 'pdf doc docx docm dot dotx odt ott rtf txt md markdown tex xls xlsx xlsm xlsb ods csv tsv ppt pptx pptm pps ppsx odp key pages numbers epub mobi azw azw3 fb2 djvu xps oxps one msg eml mbox vcf ics' },
  { name: 'Archives & disk images', exts: 'zip rar 7z tar gz tgz bz2 tbz tbz2 xz txz zst lz lzma lz4 z cab arj lzh ace iso img dmg vhd vhdx vmdk vdi qcow2 wim esd swm cpio sit sitx pkg' },
  { name: 'Programs', exts: 'exe msi msix msixbundle appx appxbundle dll sys drv ocx cpl scr com bat cmd ps1 so ko deb rpm apk xapk aab ipa appimage snap flatpakref jar bin run dylib app efi' },
  { name: 'Code & data', exts: 'js mjs cjs tsx jsx py pyc ipynb c h cc cpp cxx hpp hh cs java class kt kts go rs rb php pl pm swift m mm scala lua r dart sh bash zsh fish sql db sqlite sqlite3 json jsonl xml yaml yml toml ini cfg conf env html htm css scss less vue svelte wasm map log lock gradle cmake make mk o a obj lib pdb parquet arrow feather h5 hdf5 npy npz pt pth onnx tflite safetensors ckpt gguf' },
  { name: 'Other', exts: '' },
] as const;
export const OTHER = KINDS.length - 1;
const KIND_OF = new Map<string, number>();
KINDS.forEach((k, i) => { for (const e of k.exts.split(' ')) if (e) KIND_OF.set(e, i); });

/** A file name's extension, lower case ("" for none, for a name that starts with its only dot, or for one longer than 12). */
export function extOfName(name: string): string {
  const d = name.lastIndexOf('.');
  if (d <= 0 || d === name.length - 1 || name.length - d - 1 > 12) return '';
  return name.slice(d + 1).toLowerCase();
}
export const kindOfExt = (ext: string) => KIND_OF.get(ext) ?? OTHER;
const VIDEO = 0, CODE = 6;
/** A file's kind: by its extension — but ".ts" is a video stream (a TV recording, a camera's) or TypeScript: a .d.ts and
 *  any .ts under 1 MiB are code (TypeScript files are small; a video stream is not). */
export function kindOf(name: string, size: number): number {
  const e = extOfName(name);
  if (e === 'ts') return size >= 1048576 && !/\.d\.ts$/i.test(name) ? VIDEO : CODE;
  return kindOfExt(e);
}

const grow = <T extends Int32Array | Float64Array | Uint32Array | Uint8Array>(a: T, n: number): T => {
  if (n <= a.length) return a;
  const b = new (a.constructor as any)(Math.max(n, a.length * 2)) as T;
  b.set(a);
  return b;
};

/** Folders and files as columns. A folder's parent is always listed before it (the walk adds a folder when its parent
 *  is read), which is what the engine asks for. */
export class FolderList {
  nf = 0;
  fParent = new Int32Array(256);
  fName: string[] = [];
  n = 0;
  parent = new Int32Array(1024);
  size = new Float64Array(1024);
  mtime = new Float64Array(1024);
  ext = new Uint32Array(1024);
  kind = new Uint8Array(1024);
  name: string[] = [];
  exts: string[] = [''];
  private extIds = new Map<string, number>([['', 0]]);
  bytes = 0;

  folder(parent: number, name: string): number {
    if (this.nf ? parent < 0 || parent >= this.nf : parent !== -1) throw new Error(`a folder's parent comes first (${parent})`);
    this.fParent = grow(this.fParent, this.nf + 1);
    this.fParent[this.nf] = parent;
    this.fName.push(name);
    return this.nf++;
  }
  file(parent: number, name: string, size: number, mtime: number): number {
    if (parent < 0 || parent >= this.nf) throw new Error(`a file's folder comes first (${parent})`);
    const i = this.n, need = i + 1;
    this.parent = grow(this.parent, need); this.size = grow(this.size, need); this.mtime = grow(this.mtime, need);
    this.ext = grow(this.ext, need); this.kind = grow(this.kind, need);
    const e = extOfName(name);
    let id = this.extIds.get(e);
    if (id === undefined) { id = this.exts.length; this.exts.push(e); this.extIds.set(e, id); }
    const s = Number.isFinite(size) && size > 0 ? Math.floor(size) : 0;
    this.parent[i] = parent; this.size[i] = s; this.mtime[i] = Number.isFinite(mtime) ? mtime : NaN;
    this.ext[i] = id; this.kind[i] = kindOf(name, s);
    this.name.push(name);
    this.bytes += s;
    this.n = need;
    return i;
  }
  /** The folder's path from the folder chosen ("Videos/2024/Trip"). */
  folderPath(f: number, sep = '/'): string {
    const parts: string[] = [];
    for (let g = f; g >= 0; g = this.fParent[g]) parts.push(this.fName[g]);
    return parts.reverse().join(sep);
  }
  filePath(i: number, sep = '/'): string { return this.folderPath(this.parent[i], sep) + sep + this.name[i]; }
  /** The folders from the one chosen down to `f`. */
  chain(f: number): number[] {
    const out: number[] = [];
    for (let g = f; g >= 0; g = this.fParent[g]) out.push(g);
    return out.reverse();
  }
  /** Whether folder `f` is `top` or inside it. */
  within(f: number, top: number): boolean {
    for (let g = f; g >= 0; g = this.fParent[g]) if (g === top) return true;
    return false;
  }
  /** The bytes folders:load takes: u32 folders, u32 files, i32 folder parents, i32 the files' folders, f64 sizes, f64
   *  dates, u32 extensions, u8 kinds (little-endian). */
  pack(): Uint8Array {
    const { nf, n } = this;
    const b = new Uint8Array(8 + nf * 4 + n * (4 + 8 + 8 + 4 + 1));
    const v = new DataView(b.buffer);
    v.setUint32(0, nf, true); v.setUint32(4, n, true);
    let at = 8;
    const put = (a: ArrayBufferView, len: number) => { b.set(new Uint8Array(a.buffer, a.byteOffset, len), at); at += len; };
    put(this.fParent, nf * 4);
    put(this.parent, n * 4);
    put(this.size, n * 8);
    put(this.mtime, n * 8);
    put(this.ext, n * 4);
    put(this.kind, n);
    return b;
  }
}

/** Each folder's totals: bytes, files and folders in it at every level, its newest and oldest file's date (NaN: none). */
export interface Totals { size: Float64Array; files: Float64Array; folders: Float64Array; newest: Float64Array; oldest: Float64Array }
/** A box of the map: the folder (ref ≥ 0) or the file −1 − ref; flag 0 file, 1 folder too small to open, 2 open folder
 *  (a header and its contents), 3 the folder the map shows; depth below it; kind (a folder's: the kind that fills it most). */
export interface Box { x0: number; y0: number; x1: number; y1: number; ref: number; flag: number; depth: number; kind: number }
export interface LayoutOpts { hdr?: number; pad?: number; gap?: number; minw?: number; minh?: number; min?: number; max?: number; ratio?: number }

/** Little-endian f64s of an engine answer (its bytes may sit at any offset). */
const f64s = (b: Uint8Array) => {
  const out = new Float64Array(b.length / 8), v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  for (let i = 0; i < out.length; i++) out[i] = v.getFloat64(i * 8, true);
  return out;
};

export function spaceEngine(dc: Devcore) {
  return {
    load(list: FolderList): Totals {
      const a = f64s(dc.raw('folders:load', list.pack())), nf = list.nf;
      return { size: a.subarray(0, nf), files: a.subarray(nf, 2 * nf), folders: a.subarray(2 * nf, 3 * nf), newest: a.subarray(3 * nf, 4 * nf), oldest: a.subarray(4 * nf, 5 * nf) };
    },
    /** Nested boxes of folder `node` in a w × h area. */
    layout(node: number, w: number, h: number, o: LayoutOpts = {}): { boxes: Box[]; cut: boolean } {
      const a = f64s(dc.raw('folders:layout', new TextEncoder().encode(JSON.stringify({ node, w, h, ...o }))));
      const count = a[0], boxes: Box[] = new Array(count);
      for (let i = 0; i < count; i++) {
        const p = 2 + i * 8;
        boxes[i] = { x0: a[p], y0: a[p + 1], x1: a[p + 2], y1: a[p + 3], ref: a[p + 4], flag: a[p + 5], depth: a[p + 6], kind: a[p + 7] };
      }
      return { boxes, cut: a[1] === 1 };
    },
    kids: (node: number, max = 500): { total: number; kids: number[] } => dc.json('folders:kids', { node, max }),
    top: (node: number, by: 'size' | 'old' | 'new', n = 100): { ids: number[]; total: number } => dc.json('folders:top', { node, by, n }),
    kinds: (node: number): { bytes: number[]; files: number[] } => dc.json('folders:kinds', { node }),
    exts: (node: number, n = 30): { exts: [number, number, number][]; total: number } => dc.json('folders:exts', { node, n }),
    same: (node: number, min = 1, slice = 4 << 20): { groups: [number, number[]][]; files: number; read: number } => dc.json('folders:same', { node, min, slice }),
    /** Groups of files whose size and hash agree; `hashes` holds 16 bytes for each id. */
    dupes(ids: number[], hashes: Uint8Array): { groups: [number, number[]][] } {
      const b = new Uint8Array(4 + ids.length * 4 + hashes.length), v = new DataView(b.buffer);
      v.setUint32(0, ids.length, true);
      ids.forEach((id, i) => v.setInt32(4 + i * 4, id, true));
      b.set(hashes, 4 + ids.length * 4);
      return dc.bytesJson('folders:dupes', b);
    },
  };
}
export type SpaceEngine = ReturnType<typeof spaceEngine>;

/** The 16 bytes of a hex digest (XXH128 gives 32 hex digits). */
export function hexBytes(hex: string): Uint8Array {
  const b = new Uint8Array(16);
  for (let i = 0; i < 16; i++) b[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16) || 0;
  return b;
}

/** "1,234 files" (one: "1 file"). */
export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-GB')} ${n === 1 ? one : many}`;
/** A date as "3 Dec 2026" ("—" for none). */
export const dateText = (ms: number) => (Number.isFinite(ms) ? new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
/** A share as "34 %", "0.4 %", "< 0.1 %". */
export function shareText(part: number, whole: number): string {
  if (!(whole > 0) || !(part > 0)) return '0 %';
  const p = (part / whole) * 100;
  return p >= 9.95 ? `${Math.round(p)} %` : p >= 0.05 ? `${p.toFixed(1)} %` : '< 0.1 %';
}
/** Rows as CSV for Excel: a byte-order mark, fields quoted where they need it, CRLF. */
export function csvOf(rows: Array<Array<string | number>>): string {
  const q = (v: string | number) => { const s = String(v); return /[",\r\n]/.test(s) || /^\s|\s$/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return '﻿' + rows.map((r) => r.map(q).join(',')).join('\r\n') + '\r\n';
}
/** A file name made of a folder's name for the lists saved ("Videos-biggest-files.csv"). */
export const fileStem = (name: string) => (name.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').trim().slice(0, 60) || 'folder');
