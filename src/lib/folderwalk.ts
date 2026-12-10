// The files of a folder, for the tabs that take a whole folder (the Screenshot Finder, PDF Library Search): one dropped on
// the page (a file picker's drop takes only files; a folder arrives as a FileSystemEntry) or chosen with the browser's
// folder picker (File System Access, Chrome and Edge on a PC). Hidden files and folders (a name that starts with a dot)
// are left out; the paths keep the folders ("Papers/2024/x.pdf").

/** A file found: its File, its path inside what was chosen, and — chosen with the folder picker — its handle and its folder's. */
export interface Found { file: File; path: string; handle?: any; dir?: any }
export interface Walk { accept: (name: string) => boolean; max: number; skipped?: number }

/** What was dropped (`DataTransfer.items`), when a folder is among it: its entries — taken at once, in the drop event (the
 *  items cannot be read after it); the caller then calls preventDefault and walks them with `entryFiles`. Null when no
 *  folder was dropped (the file picker's own drop takes files). */
export function droppedEntries(items: DataTransferItemList | undefined): any[] | null {
  const entries = [...(items || [])].map((it) => (it as any).webkitGetAsEntry?.()).filter(Boolean);
  return entries.some((x: any) => x.isDirectory) ? entries : null;
}
/** The files of dropped entries: those dropped and those in the folders (and the folders inside them). */
export async function entryFiles(entries: any[], w: Walk): Promise<Found[]> {
  const out: Found[] = [];
  const walk = async (en: any, path: string): Promise<void> => {
    if (out.length >= w.max || en.name.startsWith('.')) return;
    if (en.isFile) {
      if (w.accept(en.name)) out.push({ file: await new Promise<File>((res, rej) => en.file(res, rej)), path: path + en.name });
      else w.skipped = (w.skipped || 0) + 1;
      return;
    }
    const reader = en.createReader();
    for (;;) {
      const batch: any[] = await new Promise((res, rej) => reader.readEntries(res, rej));
      if (!batch.length) break;
      for (const c of batch) await walk(c, `${path}${en.name}/`);
    }
  };
  for (const en of entries) await walk(en, '');
  return out;
}

/** A folder chosen with File System Access (`showDirectoryPicker`): its files and those of the folders inside it. */
export async function handleFiles(dir: any, w: Walk): Promise<Found[]> {
  const out: Found[] = [];
  const walk = async (d: any, path: string): Promise<void> => {
    for await (const [name, handle] of d.entries()) {
      if (out.length >= w.max || name.startsWith('.')) continue;
      if (handle.kind === 'directory') await walk(handle, `${path}${name}/`);
      else if (w.accept(name)) out.push({ file: await handle.getFile(), path: path + name, handle, dir: d });
      else w.skipped = (w.skipped || 0) + 1;
    }
  };
  await walk(dir, `${dir.name}/`);
  return out;
}

/** The browser's folder picker where it has one (null where it does not: the `webkitdirectory` input does the job there). */
export const folderPicker = (): ((o: { mode: 'read'; id: string }) => Promise<any>) | null => {
  const f = (globalThis as any).showDirectoryPicker;
  return typeof f === 'function' ? (o) => f.call(globalThis, o) : null;
};

/** The files of a `webkitdirectory` input, with their paths inside the folder chosen. */
export const inputFiles = (input: HTMLInputElement, w: Walk): Found[] => {
  const out: Found[] = [];
  for (const f of input.files || []) {
    const path: string = (f as any).webkitRelativePath || f.name;
    if (/(^|\/)\./.test(path)) continue;
    if (!w.accept(f.name)) { w.skipped = (w.skipped || 0) + 1; continue; }
    if (out.length < w.max) out.push({ file: f, path });
  }
  return out;
};
