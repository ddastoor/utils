// Reading a folder's tree — names, sizes and dates only, never a file's contents — for the tabs that look at whole folders
// on a PC (the Folder Space Map, the Backup Checker). Three ways in: File System Access (a folder chosen with the browser's
// folder picker, or dropped where the browser gives its handle), the FileSystemEntry API (a drop without handles) and a
// `webkitdirectory` input's files (where there is no picker). Eight folders and 64 files are read at a time; at most
// MAX_FILES files and MAX_DEPTH levels; folders the system keeps closed and files that cannot be read are counted.
import { FolderList, plural } from './spacemap';

export const MAX_FILES = 2_500_000, MAX_DEPTH = 128;
const DIRS = 8, GETS = 64;

export type How = 'handle' | 'entry' | 'files';
export interface Scan {
  list: FolderList; how: How; name: string;
  dirs: any[];                      // each folder's handle (File System Access) or entry (a drop without handles)
  loose: Map<number, any>;          // files dropped beside folders: their handle or entry
  files: File[];                    // the webkitdirectory input's files, by id
  stopped: boolean; dead: boolean; capped: boolean;
  unreadFolders: number[]; unreadFiles: number; deep: number;
  skipped: string;                  // a folder left out (the other folder of a comparison, found inside this one): its path
  t0: number; ms: number;
}

export function newScan(how: How, name: string): Scan {
  return { list: new FolderList(), how, name, dirs: [], loose: new Map(), files: [], stopped: false, dead: false, capped: false, unreadFolders: [], unreadFiles: 0, deep: 0, skipped: '', t0: performance.now(), ms: 0 };
}

/** File System Access: the folders and files under the handles given (one folder: it is the folder read). */
export async function walkHandles(tops: any[], sc: Scan) {
  const L = sc.list, depth: number[] = [];
  const queue: number[] = [];
  let inflight = 0;
  const waiters: Array<() => void> = [];
  const gate = async () => { while (inflight >= GETS) await new Promise<void>((r) => waiters.push(r)); inflight++; };
  const ungate = () => { inflight--; waiters.shift()?.(); };
  const addFile = (f: number, name: string, fh: any, loose: boolean) => gate().then(() => fh.getFile()).then(
    (file: File) => { if (!sc.dead) { const id = L.file(f, name, file.size, file.lastModified); if (loose) sc.loose.set(id, fh); } },
    () => { sc.unreadFiles++; }).finally(ungate);
  if (tops.length === 1 && tops[0].kind === 'directory') {
    L.folder(-1, tops[0].name); sc.dirs[0] = tops[0]; depth[0] = 0; queue.push(0);
  } else {
    L.folder(-1, sc.name); depth[0] = 0;
    const pend: Promise<void>[] = [];
    for (const t of tops) {
      if (t.kind === 'directory') { const id = L.folder(0, t.name); sc.dirs[id] = t; depth[id] = 1; queue.push(id); }
      else pend.push(addFile(0, t.name, t, true));
    }
    await Promise.all(pend);
  }
  await new Promise<void>((done) => {
    let active = 0;
    const finish = () => { if (!active && (!queue.length || sc.stopped)) done(); };
    const pump = () => {
      while (!sc.stopped && active < DIRS && queue.length) {
        const f = queue.shift()!;
        active++;
        read(f).finally(() => { active--; pump(); finish(); });
      }
      finish();
    };
    const read = async (f: number) => {
      const pend: Promise<void>[] = [];
      try {
        for await (const [name, hd] of sc.dirs[f].entries()) {
          if (sc.stopped) break;
          if (hd.kind === 'directory') {
            if (depth[f] + 1 > MAX_DEPTH) { sc.deep++; continue; }
            const id = L.folder(f, name);
            sc.dirs[id] = hd; depth[id] = depth[f] + 1;
            queue.push(id); pump();
          } else {
            if (L.n + inflight >= MAX_FILES) { sc.capped = sc.stopped = true; break; }
            pend.push(addFile(f, name, hd, false));
          }
        }
      } catch { sc.unreadFolders.push(f); }
      await Promise.all(pend);
    };
    pump();
  });
}

/** A drop where the browser gives no handles: the FileSystemEntry API. */
export async function walkEntries(tops: any[], sc: Scan) {
  const L = sc.list, depth: number[] = [];
  const fileOfEntry = (en: any) => new Promise<File>((res, rej) => en.file(res, rej));
  const queue: number[] = [];
  if (tops.length === 1 && tops[0].isDirectory) { L.folder(-1, tops[0].name); sc.dirs[0] = tops[0]; depth[0] = 0; queue.push(0); }
  else {
    L.folder(-1, sc.name); depth[0] = 0;
    for (const t of tops) {
      if (t.isDirectory) { const id = L.folder(0, t.name); sc.dirs[id] = t; depth[id] = 1; queue.push(id); }
      else { try { const file = await fileOfEntry(t); sc.loose.set(L.file(0, t.name, file.size, file.lastModified), t); } catch { sc.unreadFiles++; } }
    }
  }
  while (queue.length && !sc.stopped) {
    const batch = queue.splice(0, DIRS);
    await Promise.all(batch.map(async (f) => {
      const reader = sc.dirs[f].createReader(), pend: Promise<void>[] = [];
      try {
        for (;;) {
          const got: any[] = await new Promise((res, rej) => reader.readEntries(res, rej));
          if (!got.length || sc.stopped) break;
          for (const en of got) {
            if (en.isDirectory) {
              if (depth[f] + 1 > MAX_DEPTH) { sc.deep++; continue; }
              const id = L.folder(f, en.name); sc.dirs[id] = en; depth[id] = depth[f] + 1; queue.push(id);
            } else {
              if (L.n >= MAX_FILES) { sc.capped = sc.stopped = true; break; }
              pend.push(fileOfEntry(en).then((file) => { if (!sc.dead) L.file(f, en.name, file.size, file.lastModified); }, () => { sc.unreadFiles++; }));
            }
          }
          if (pend.length > GETS) { await Promise.all(pend); pend.length = 0; }
        }
      } catch { sc.unreadFolders.push(f); }
      await Promise.all(pend);
    }));
  }
  if (queue.length) sc.stopped = true;
}

/** The folder a `webkitdirectory` input's files were chosen from (its name). */
export const inputName = (fs: File[]) => (((fs[0] as any).webkitRelativePath || fs[0].name).split('/')[0] || 'Folder');
/** A `webkitdirectory` input's files: their folders from their paths. */
export async function walkFiles(fs: File[], sc: Scan) {
  const L = sc.list, ids = new Map<string, number>();
  L.folder(-1, sc.name);
  const folderOf = (parts: string[]) => {
    let f = 0, key = '';
    for (let i = 1; i < parts.length - 1; i++) {
      key += '/' + parts[i];
      let g = ids.get(key);
      if (g === undefined) { g = L.folder(f, parts[i]); ids.set(key, g); }
      f = g;
    }
    return f;
  };
  let k = 0;
  for (const f of fs) {
    if (sc.stopped) break;
    if (L.n >= MAX_FILES) { sc.capped = true; break; }
    const parts = ((f as any).webkitRelativePath || f.name).split('/');
    const id = L.file(folderOf(parts), f.name, f.size, f.lastModified);
    sc.files[id] = f;
    if (++k % 20000 === 0) await new Promise((r) => setTimeout(r, 0));
  }
}

/** A file of the list, to read its contents. */
export async function fileOf(sc: Scan, i: number): Promise<File> {
  if (sc.how === 'files') return sc.files[i];
  const loose = sc.loose.get(i);
  if (sc.how === 'handle') return (loose || await sc.dirs[sc.list.parent[i]].getFileHandle(sc.list.name[i])).getFile();
  const en = loose || await new Promise<any>((res, rej) => sc.dirs[sc.list.parent[i]].getFile(sc.list.name[i], {}, res, rej));
  return new Promise<File>((res, rej) => en.file(res, rej));
}

/** A read made anew from part of one: `root` (a folder of it) as its folder, without `cut` (a folder inside it and all it
 *  holds; −1: none) — the copy found inside the original is left out of it; a comparison made one level down. */
export function reScan(sc: Scan, root: number, cut = -1): Scan {
  const L = sc.list, out = newScan(sc.how, root === 0 ? sc.name : L.fName[root]), N = out.list;
  Object.assign(out, { stopped: sc.stopped, capped: sc.capped, deep: sc.deep, t0: sc.t0, ms: sc.ms });
  const map = new Int32Array(L.nf).fill(-1);
  map[root] = N.folder(-1, out.name);
  out.dirs[0] = sc.dirs[root];
  for (let f = root + 1; f < L.nf; f++) {
    const p = map[L.fParent[f]];
    if (p < 0 || f === cut) continue;
    map[f] = N.folder(p, L.fName[f]);
    out.dirs[map[f]] = sc.dirs[f];
  }
  for (let i = 0; i < L.n; i++) {
    const g = map[L.parent[i]];
    if (g < 0) continue;
    const id = N.file(g, L.name[i], L.size[i], L.mtime[i]);
    if (sc.loose.has(i)) out.loose.set(id, sc.loose.get(i));
    if (sc.files[i]) out.files[id] = sc.files[i];
  }
  out.unreadFolders = sc.unreadFolders.map((f) => map[f]).filter((f) => f >= 0);
  if (cut >= 0) out.skipped = L.folderPath(cut);
  return out;
}

/** What was dropped: handles where the browser gives them for every item, else entries. Taken in the drop event (the
 *  items cannot be read after it). Null when nothing that is a file or folder was dropped. */
export function dropped(e: DragEvent): { handles?: Promise<any[]>; entries?: any[] } | null {
  const items = [...(e.dataTransfer?.items || [])].filter((it) => it.kind === 'file');
  if (!items.length) return null;
  const hs = items.map((it: any) => it.getAsFileSystemHandle?.()).filter(Boolean) as Promise<any>[];
  if (hs.length === items.length) return { handles: Promise.all(hs).then((x) => x.filter(Boolean)) };
  const entries = items.map((it) => (it as any).webkitGetAsEntry?.()).filter(Boolean);
  return entries.length ? { entries } : null;
}

/** What a read left out, in words: closed folders, unreadable files, the limits, a folder left out. */
export function scanNotes(sc: Scan): string[] {
  const L = sc.list, parts: string[] = [];
  if (sc.capped) parts.push(`It stopped at ${MAX_FILES.toLocaleString('en-GB')} files — choose a folder inside this one.`);
  if (sc.unreadFolders.length) parts.push(`${plural(sc.unreadFolders.length, 'folder')} could not be read (the system or the browser keeps them closed), for example ${L.folderPath(sc.unreadFolders[0])}.`);
  if (sc.unreadFiles) parts.push(`${plural(sc.unreadFiles, 'file')} could not be read.`);
  if (sc.deep) parts.push(`${plural(sc.deep, 'folder')} more than ${MAX_DEPTH} levels down ${sc.deep === 1 ? 'was' : 'were'} not read.`);
  return parts;
}
