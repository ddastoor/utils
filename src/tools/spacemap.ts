// Folder Space Map (potentials #102; PC only): what fills a folder, as nested boxes — each folder a box with its name and
// size, the folders and files inside it laid out in it (d3-hierarchy's squarified treemap, ported to devcore-folders.wasm),
// files coloured by kind — with its contents as a list, the biggest, oldest and newest files, the kinds and extensions, and
// duplicate files (same size first; then only those are read: XXH128 of the first 4 MB, then of the whole file in 4 MB
// slices, in the hash worker). The folder is chosen with the browser's folder picker (File System Access, read only) or
// dropped; only names, sizes and dates are read — never what is inside a file, except to compare files of one size when
// asked. Nothing is written to the folder, stored or sent; the list goes when the tab is left.
import './spacemap.css';
import { h, button, card, note, errMsg, clear, copy, fmtBytes, ic, downloadBlob, segmented } from '../ui';
import { onLeave } from '../lifecycle';
import { devcore } from '../wasm/devcore';
import { FolderList, KINDS, kindOfExt, spaceEngine, hexBytes, plural, dateText, shareText, csvOf, fileStem, type SpaceEngine, type Totals, type Box } from '../lib/spacemap';
import { hashData, stopHashing } from '../lib/hash-client';
import { folderPicker } from '../lib/folderwalk';

const MAX_FILES = 2_500_000, MAX_DEPTH = 128;
const DIRS = 8, GETS = 64;
const SLICE = 4 << 20;
const MAP = { hdr: 18, pad: 2, gap: 1, minw: 40, minh: 16, min: 1, max: 30000, ratio: 1 };
const ROWS = 200, LIST_STEP = 50, LIST_MAX = 1000;

type How = 'handle' | 'entry' | 'files';
interface Scan {
  list: FolderList; how: How; name: string;
  dirs: any[];                      // each folder's handle (File System Access) or entry (a drop without it)
  loose: Map<number, any>;          // files dropped beside folders: their handle, entry or File
  files: File[];                    // the webkitdirectory input's files, by id
  stopped: boolean; dead: boolean; capped: boolean;
  unreadFolders: number[]; unreadFiles: number; deep: number;
  t0: number; ms: number;
}

const bytesExact = (n: number) => `${n.toLocaleString('en-GB')} bytes`;

export function mount(root: HTMLElement) {
  root.classList.add('sm');
  let alive = true;
  let scan: Scan | null = null;
  let eng: SpaceEngine | null = null;
  let totals: Totals | null = null;
  let current = 0;
  let sel: number | null = null;        // the file or folder chosen (file: −1 − id)
  let emph = -1;                        // a kind shown alone
  let boxes: Box[] = [], cut = false, hover = -1;
  let tick = 0;

  // ---------------------------------------------------------------- choosing a folder
  const pickB = button('Choose a folder', () => choose(), { variant: 'primary', icon: 'FolderOpen', title: 'Pick a folder: only the names, sizes and dates of its files are read' });
  const dirInput = h('input', { type: 'file', multiple: true, hidden: true }) as HTMLInputElement;
  dirInput.setAttribute('webkitdirectory', '');
  dirInput.addEventListener('change', () => { const fs = [...(dirInput.files || [])]; dirInput.value = ''; if (fs.length) fromInput(fs); });
  const drop = h('div', { class: 'drop sm-drop', tabindex: '0', role: 'button' },
    ic('FolderTree', 'drop-ic'),
    h('div', { class: 'drop-text' }, h('strong', null, 'Choose a folder, or drop one here'),
      h('span', { class: 'drop-hint' }, 'Documents, Downloads, Videos, a project, a data drive’s folders — the bigger the better')));
  drop.addEventListener('click', () => choose());
  drop.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(); } });
  drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  const status = h('p', { class: 'sm-status', role: 'status' });
  const stopB = button('Stop', () => { if (scan) scan.stopped = true; }, { small: true, variant: 'ghost', icon: 'Square', title: 'Stop reading: the map shows what was read so far' });
  stopB.hidden = true;
  const againB = button('Read it again', () => again(), { small: true, variant: 'ghost', icon: 'RefreshCw', title: 'Read the same folder again — after you have moved or deleted things' });
  againB.hidden = true;
  const intro = h('div', { class: 'stack' },
    h('p', null, 'See what fills a folder: every folder a box as large as the space it takes, the files inside it coloured by kind — the biggest things stand out at once. Open a box to look inside; the biggest, oldest and duplicate files are listed under the map.'),
    note(h('span', null, 'Only the names, sizes and dates of the files are read — never what is inside them (except to compare files of the same size, when you ask for duplicates). Nothing is written to the folder, stored or sent; the list is forgotten when you leave this app.')),
    note(h('span', null, 'Chrome and Edge do not let a page see a whole drive (C:\\ or /), your home folder itself or system folders: choose a folder inside them — Documents, Downloads, Videos, or a folder on another drive. A million files take a minute or two and about 100 MB of memory.'), 'info'));
  const pickCard = card('Choose a folder', h('div', { class: 'stack' }, intro, h('div', { class: 'row sm-pick' }, drop, pickB), dirInput,
    h('div', { class: 'row sm-status-row' }, status, stopB, againB)));

  // ---------------------------------------------------------------- the map
  const crumbs = h('nav', { class: 'sm-crumbs', 'aria-label': 'Folder shown' });
  const upB = button('Up', () => up(), { small: true, variant: 'ghost', icon: 'ArrowUp', title: 'The folder that holds this one (Backspace on the map)' });
  const head = h('p', { class: 'sm-head' });
  const canvas = h('canvas', { class: 'sm-canvas', role: 'img' }) as HTMLCanvasElement;
  const tip = h('div', { class: 'sm-tip', hidden: true, 'aria-hidden': 'true' });
  const mapBox = h('div', { class: 'sm-map' }, canvas, tip);
  const cutNote = h('p', { class: 'small muted sm-cut', hidden: true });
  const legend = h('div', { class: 'sm-legend', role: 'group', 'aria-label': 'Kinds of file — choose one to show it alone' });
  const extBox = h('details', { class: 'sm-exts' }, h('summary', null, 'Extensions that fill it most'), h('div', { class: 'sm-ext-body' }));
  const selBox = h('div', { class: 'sm-sel', hidden: true, 'aria-live': 'polite' });
  const mapCard = card(null, h('div', { class: 'stack' },
    h('div', { class: 'row sm-top' }, crumbs, upB), head, mapBox, cutNote, legend, selBox, extBox,
    h('p', { class: 'small muted' }, 'Hover over a box to see what it is; click a folder to open it, a file to choose it; right-click or Backspace goes up. The same, with the keyboard: the list under the map.')));
  mapCard.hidden = true;

  // ---------------------------------------------------------------- the contents
  const kidsTitle = h('h2', { class: 'sm-h2' });
  const kidsTable = h('table', { class: 'tbl sm-kids' });
  const kidsMore = button('Show more', () => { kidsShown += ROWS; drawKids(); }, { small: true, icon: 'ChevronsDown' });
  let kidsShown = ROWS;
  const kidsCard = card(null, h('div', { class: 'stack' }, kidsTitle, h('div', { class: 'sm-scroll' }, kidsTable), h('div', { class: 'row' }, kidsMore)));
  kidsCard.hidden = true;

  // ---------------------------------------------------------------- biggest / oldest / newest
  let by: 'size' | 'old' | 'new' = 'size', listShown = LIST_STEP;
  const byCtl = segmented<'size' | 'old' | 'new'>([['size', 'Biggest'], ['old', 'Oldest'], ['new', 'Newest']], 'size', (v) => { by = v; listShown = LIST_STEP; drawList(); });
  byCtl.setAttribute('aria-label', 'Files');
  const listTitle = h('h2', { class: 'sm-h2' });
  const listNote = h('p', { class: 'small muted' });
  const listTable = h('table', { class: 'tbl sm-files' });
  const listMore = button('Show more', () => { listShown = Math.min(LIST_MAX, listShown + LIST_STEP); drawList(); }, { small: true, icon: 'ChevronsDown' });
  const listCsv = button('Save the list (.csv)', () => saveList(), { small: true, variant: 'ghost', icon: 'Download' });
  const listCard = card(null, h('div', { class: 'stack' }, h('div', { class: 'row sm-list-top' }, listTitle, byCtl), listNote, h('div', { class: 'sm-scroll' }, listTable), h('div', { class: 'row' }, listMore, listCsv)));
  listCard.hidden = true;

  // ---------------------------------------------------------------- duplicates
  const dupTitle = h('h2', { class: 'sm-h2' });
  const dupB = button('Find duplicate files', () => findDupes(), { icon: 'Copy', title: 'Files of the same size are compared by their contents' });
  const dupStop = button('Stop', () => { dupStopped = true; stopHashing(); }, { small: true, variant: 'ghost', icon: 'Square' });
  dupStop.hidden = true;
  const dupBar = h('progress', { class: 'sm-bar', max: 1, value: 0, hidden: true, 'aria-label': 'Files compared' }) as HTMLProgressElement;
  const dupStatus = h('p', { class: 'sm-status', role: 'status' });
  const dupOut = h('div', { class: 'stack sm-dupes' });
  const dupCsv = button('Save the list (.csv)', () => saveDupes(), { small: true, variant: 'ghost', icon: 'Download' });
  dupCsv.hidden = true;
  let dupStopped = false, dupGroups: [number, number[]][] = [], dupNode = 0, dupShown = 50;
  const dupCard = card(null, h('div', { class: 'stack' }, dupTitle,
    h('p', { class: 'small muted' }, 'Files of the same size are the only ones that can be the same: only those are read — the first 4 MB of each, then the whole of those that still agree (XXH128, a 128-bit fingerprint). Two names for one file (a hard link) show as duplicates too. Files kept only in the cloud (OneDrive’s “online only”) are downloaded when they are read.'),
    h('div', { class: 'row' }, dupB, dupStop), dupBar, dupStatus, dupOut, h('div', { class: 'row' }, dupCsv)));
  dupCard.hidden = true;

  root.append(pickCard, mapCard, kidsCard, listCard, dupCard);

  const say = (t: string, kind?: 'warn' | 'err') => { status.textContent = t; status.dataset.kind = kind || ''; };

  // ---------------------------------------------------------------- reading a folder
  async function choose() {
    if (scan && !scan.stopped && !totals) return; // reading now
    const pick = folderPicker();
    if (!pick) { dirInput.click(); return; }
    let dir: any;
    try { dir = await pick({ mode: 'read', id: 'superutils-spacemap' }); }
    catch (err: any) { if (err?.name !== 'AbortError') say(`That folder cannot be opened: ${errMsg(err)} — Chrome keeps pages out of a whole drive, your home folder itself and system folders; choose a folder inside them.`, 'err'); return; }
    if (!alive) return;
    run('handle', dir.name, (sc) => walkHandles([dir], sc));
  }

  /** a folder dropped anywhere on the tab: its handle where the browser gives one (File System Access), else its entry */
  const onDrop = (e: DragEvent) => {
    const items = [...(e.dataTransfer?.items || [])].filter((it) => it.kind === 'file');
    if (!items.length) return;
    e.preventDefault(); e.stopPropagation();
    drop.classList.remove('over');
    if (scan && !scan.stopped && !totals) return;
    const handles = items.map((it: any) => it.getAsFileSystemHandle?.()).filter(Boolean) as Promise<any>[];
    if (handles.length === items.length) {
      Promise.all(handles).then((hs) => {
        hs = hs.filter(Boolean);
        if (!hs.length || !alive) return;
        const name = hs.length === 1 && hs[0].kind === 'directory' ? hs[0].name : 'Dropped';
        run('handle', name, (sc) => walkHandles(hs, sc));
      }, (err) => say(`What was dropped cannot be read: ${errMsg(err)}`, 'err'));
      return;
    }
    const entries = items.map((it) => (it as any).webkitGetAsEntry?.()).filter(Boolean);
    if (!entries.length) return;
    const name = entries.length === 1 && entries[0].isDirectory ? entries[0].name : 'Dropped';
    run('entry', name, (sc) => walkEntries(entries, sc));
  };
  root.addEventListener('drop', onDrop, true);
  root.addEventListener('dragover', (e) => { if ([...(e.dataTransfer?.types || [])].includes('Files')) e.preventDefault(); });

  let lastRun: { how: How; name: string; walk: (sc: Scan) => Promise<void> } | null = null;
  function again() {
    if (!lastRun) return;
    if (lastRun.how === 'files') { dirInput.click(); return; } // the input's files are as they were when chosen: choose the folder again
    run(lastRun.how, lastRun.name, lastRun.walk);
  }

  function fromInput(fs: File[]) {
    const name = ((fs[0] as any).webkitRelativePath || fs[0].name).split('/')[0] || 'Folder';
    run('files', name, async (sc) => {
      const L = sc.list, ids = new Map<string, number>();
      L.folder(-1, name);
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
    });
  }

  async function run(how: How, name: string, walk: (sc: Scan) => Promise<void>) {
    lastRun = { how, name, walk };
    resetDupes();
    const sc: Scan = { list: new FolderList(), how, name, dirs: [], loose: new Map(), files: [], stopped: false, dead: false, capped: false, unreadFolders: [], unreadFiles: 0, deep: 0, t0: performance.now(), ms: 0 };
    if (scan) scan.dead = scan.stopped = true;
    scan = sc; eng = null; totals = null; current = 0; sel = null; emph = -1; boxes = [];
    mapCard.hidden = kidsCard.hidden = listCard.hidden = dupCard.hidden = true;
    stopB.hidden = false; againB.hidden = true; pickB.disabled = true;
    const progress = () => {
      if (sc !== scan || !alive) return;
      const L = sc.list, s = ((performance.now() - sc.t0) / 1000) | 0;
      say(`Reading ${name}… ${plural(L.n, 'file')} · ${fmtBytes(L.bytes)} · ${plural(L.nf, 'folder')} · ${s} s`);
    };
    progress();
    window.clearInterval(tick);
    tick = window.setInterval(progress, 250);
    try { await walk(sc); }
    catch (err) { if (sc === scan && alive) say(`${name} could not be read: ${errMsg(err)}`, 'err'); }
    window.clearInterval(tick);
    if (sc !== scan || !alive) return;
    sc.ms = performance.now() - sc.t0;
    stopB.hidden = true; pickB.disabled = false; againB.hidden = false;
    if (!sc.list.nf) return;
    try { eng = spaceEngine(await devcore('folders')); totals = eng.load(sc.list); }
    catch (err) { if (sc === scan && alive) say(`The map could not be made: ${errMsg(err)} — check the connection and press “Read it again”.`, 'err'); return; }
    if (sc !== scan || !alive) return;
    intro.hidden = true; pickB.setLabel('Choose another folder');
    report(sc);
    open(0);
  }

  function report(sc: Scan) {
    const L = sc.list, parts: string[] = [];
    parts.push(`${sc.stopped && !sc.capped ? 'Stopped: read' : 'Read'} ${plural(L.n, 'file')} (${fmtBytes(L.bytes)}) in ${plural(L.nf, 'folder')} in ${(sc.ms / 1000).toFixed(sc.ms < 10000 ? 1 : 0)} s.`);
    if (sc.capped) parts.push(`It stopped at ${MAX_FILES.toLocaleString('en-GB')} files — choose a folder inside this one to see the rest.`);
    else if (sc.stopped) parts.push('The map shows what was read before you stopped.');
    if (sc.unreadFolders.length) parts.push(`${plural(sc.unreadFolders.length, 'folder')} could not be read (the system or the browser keeps them closed), for example ${L.folderPath(sc.unreadFolders[0])}.`);
    if (sc.unreadFiles) parts.push(`${plural(sc.unreadFiles, 'file')} could not be read.`);
    if (sc.deep) parts.push(`${plural(sc.deep, 'folder')} more than ${MAX_DEPTH} levels down ${sc.deep === 1 ? 'was' : 'were'} not read.`);
    if (!L.n) parts.push('There are no files in it.');
    say(parts.join(' '), sc.unreadFolders.length || sc.unreadFiles || sc.capped ? 'warn' : undefined);
  }

  /** File System Access: the folders and files under the handles given (one folder: it is the folder shown). */
  async function walkHandles(tops: any[], sc: Scan) {
    const L = sc.list, depth: number[] = [];
    const queue: number[] = [];
    let inflight = 0;
    const waiters: Array<() => void> = [];
    const gate = async () => { while (inflight >= GETS) await new Promise<void>((r) => waiters.push(r)); inflight++; };
    const ungate = () => { inflight--; waiters.shift()?.(); };
    const addFile = (f: number, name: string, fh: any, loose: boolean) => gate().then(() => fh.getFile()).then(
      (file: File) => { if (!sc.dead) { const id = L.file(f, name, file.size, file.lastModified); if (loose) sc.loose.set(id, fh); } },
      () => { sc.unreadFiles++; }).finally(ungate);
    if (tops.length === 1 && tops[0].kind === 'directory') { L.folder(-1, tops[0].name); sc.dirs[0] = tops[0]; depth[0] = 0; queue.push(0); }
    else {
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
  async function walkEntries(tops: any[], sc: Scan) {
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

  /** A file of the list, to read its contents (duplicates). */
  async function fileOf(sc: Scan, i: number): Promise<File> {
    if (sc.how === 'files') return sc.files[i];
    const loose = sc.loose.get(i);
    if (sc.how === 'handle') return (loose || await sc.dirs[sc.list.parent[i]].getFileHandle(sc.list.name[i])).getFile();
    const en = loose || await new Promise<any>((res, rej) => sc.dirs[sc.list.parent[i]].getFile(sc.list.name[i], {}, res, rej));
    return new Promise<File>((res, rej) => en.file(res, rej));
  }

  // ---------------------------------------------------------------- the map
  const style = getComputedStyle(root);
  let colours: string[] = [], inks: string[] = [], pal: Record<string, string> = {};
  const readColours = () => {
    const v = (k: string) => style.getPropertyValue(k).trim();
    colours = KINDS.map((_, k) => v(`--sm-k${k}`));
    inks = colours.map(inkOn);
    pal = { bg: v('--sm-bg'), folder: v('--sm-folder'), edge: v('--sm-edge'), dim: v('--sm-dim'), text: v('--text'), muted: v('--muted'), accent: v('--accent'), hover: v('--sm-hover') };
  };
  const dark = matchMedia('(prefers-color-scheme: dark)');
  const onScheme = () => { readColours(); paint(); drawLegend(); drawKids(); };
  dark.addEventListener('change', onScheme);
  let font = '12px sans-serif';

  function open(f: number) {
    if (!scan || !totals || !eng) return;
    current = f; hover = -1; kidsShown = ROWS; listShown = LIST_STEP;
    mapCard.hidden = kidsCard.hidden = listCard.hidden = dupCard.hidden = false;
    drawCrumbs(); drawHead(); layout(); drawLegend(); drawExts(); drawKids(); drawList(); drawDupHead();
  }
  function up() { if (scan && current > 0) open(scan.list.fParent[current]); }

  function drawCrumbs() {
    const L = scan!.list;
    clear(crumbs);
    const chain = L.chain(current);
    chain.forEach((f, i) => {
      if (i) crumbs.append(h('span', { class: 'sm-sep', 'aria-hidden': 'true' }, '›'));
      crumbs.append(i === chain.length - 1 ? h('span', { class: 'sm-crumb now', 'aria-current': 'location' }, L.fName[f]) : h('button', { type: 'button', class: 'sm-crumb', onclick: () => open(f) }, L.fName[f]));
    });
    upB.disabled = current === 0;
  }
  function drawHead() {
    const t = totals!;
    head.textContent = `${fmtBytes(t.size[current])} · ${plural(t.files[current], 'file')} · ${plural(t.folders[current], 'folder')} inside${Number.isFinite(t.newest[current]) ? ` · newest ${dateText(t.newest[current])}, oldest ${dateText(t.oldest[current])}` : ''}`;
  }

  let W = 0, H = 0, dpr = 1;
  function layout() {
    if (!eng || mapCard.hidden) return;
    W = Math.max(200, Math.round(mapBox.clientWidth));
    H = Math.max(360, Math.min(Math.round(W * 0.58), Math.round(innerHeight - 220)));
    dpr = Math.min(3, window.devicePixelRatio || 1);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    canvas.style.height = `${H}px`;
    if (!totals!.size[current]) { boxes = []; cut = false; }
    else ({ boxes, cut } = eng.layout(current, W, H, MAP));
    cutNote.hidden = !cut;
    cutNote.textContent = cut ? `The map shows the ${MAP.max.toLocaleString('en-GB')} largest boxes; open a folder to see the smaller ones.` : '';
    readColours();
    paint();
    describe();
  }
  const ro = new ResizeObserver(() => { if (Math.round(mapBox.clientWidth) !== W && !mapCard.hidden) requestAnimationFrame(layout); });
  ro.observe(mapBox);

  function describe() {
    const L = scan!.list, t = totals!;
    const k = eng!.kids(current, 5);
    const top = k.kids.map((r) => `${r >= 0 ? L.fName[r] : L.name[-1 - r]} ${shareText(r >= 0 ? t.size[r] : L.size[-1 - r], t.size[current])}`);
    canvas.setAttribute('aria-label', `Map of ${L.fName[current]}, ${fmtBytes(t.size[current])}${top.length ? ': ' + top.join(', ') : ''}. The list under the map has every item.`);
  }

  const snap = (v: number) => Math.round(v * dpr) / dpr;
  function paint() {
    const ctx = canvas.getContext('2d');
    if (!ctx || !scan) return;
    const L = scan.list;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, W, H);
    font = `12px ${getComputedStyle(document.body).fontFamily}`;
    ctx.font = font;
    ctx.textBaseline = 'middle';
    const selBox = selectedBox();
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      if (b.flag === 3) continue;
      const x0 = snap(b.x0), y0 = snap(b.y0), w = snap(b.x1) - x0, hh = snap(b.y1) - y0;
      if (w <= 0 || hh <= 0) continue;
      if (b.flag === 2) {
        ctx.fillStyle = pal.folder; ctx.fillRect(x0, y0, w, hh);
        label(ctx, `${L.fName[b.ref]}  ${fmtBytes(totals!.size[b.ref])}`, x0 + 4, y0 + MAP.hdr / 2, w - 8, pal.text, true);
      } else if (b.flag === 1) {
        const dim = emph >= 0 && b.kind !== emph;
        ctx.fillStyle = pal.folder; ctx.fillRect(x0, y0, w, hh);
        ctx.globalAlpha = dim ? 0.25 : 0.55;
        ctx.fillStyle = dim ? pal.dim : colours[b.kind]; ctx.fillRect(x0, y0, w, hh);
        ctx.globalAlpha = 1;
        ctx.strokeStyle = pal.edge; ctx.lineWidth = 1; ctx.strokeRect(x0 + 0.5, y0 + 0.5, w - 1, hh - 1);
        if (w >= 48 && hh >= 18) label(ctx, L.fName[b.ref], x0 + 4, y0 + Math.min(hh / 2, 10), w - 8, pal.text, false);
      } else {
        const dim = emph >= 0 && b.kind !== emph;
        ctx.fillStyle = dim ? pal.dim : colours[b.kind];
        ctx.fillRect(x0, y0, w, hh);
        if (!dim && w >= 56 && hh >= 18) {
          const id = -1 - b.ref;
          label(ctx, L.name[id], x0 + 4, y0 + (hh >= 34 ? 10 : hh / 2), w - 8, inks[b.kind], false);
          if (hh >= 34) label(ctx, fmtBytes(L.size[id]), x0 + 4, y0 + 24, w - 8, inks[b.kind], false);
        }
      }
    }
    if (hover >= 0 && boxes[hover]) ring(ctx, boxes[hover], pal.hover, 1.5);
    if (selBox >= 0) ring(ctx, boxes[selBox], pal.accent, 3);
  }
  function ring(ctx: CanvasRenderingContext2D, b: Box, colour: string, w: number) {
    ctx.strokeStyle = colour; ctx.lineWidth = w;
    ctx.strokeRect(snap(b.x0) + w / 2, snap(b.y0) + w / 2, Math.max(0, snap(b.x1) - snap(b.x0) - w), Math.max(0, snap(b.y1) - snap(b.y0) - w));
  }
  function label(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, max: number, colour: string, bold: boolean) {
    if (max < 12) return;
    ctx.font = bold ? `600 ${font}` : font;
    let s = text;
    if (ctx.measureText(s).width > max) {
      let lo = 0, hi = s.length;
      while (lo < hi) { const m = (lo + hi + 1) >> 1; if (ctx.measureText(s.slice(0, m) + '…').width <= max) lo = m; else hi = m - 1; }
      s = lo ? s.slice(0, lo) + '…' : '';
    }
    if (!s) return;
    ctx.fillStyle = colour;
    ctx.fillText(s, x, y);
  }
  /** the box of what is chosen, or of the deepest folder shown that holds it */
  function selectedBox(): number {
    if (sel === null || !scan) return -1;
    const L = scan.list;
    let folder = sel >= 0 ? sel : L.parent[-1 - sel];
    const at = new Map<number, number>();
    boxes.forEach((b, i) => at.set(b.ref, i));
    if (at.has(sel)) return at.get(sel)!;
    for (; folder >= 0; folder = L.fParent[folder]) { const i = at.get(folder); if (i !== undefined && boxes[i].flag !== 3) return i; if (folder === current) break; }
    return -1;
  }

  const boxAt = (x: number, y: number) => { for (let i = boxes.length - 1; i > 0; i--) { const b = boxes[i]; if (x >= b.x0 && x < b.x1 && y >= b.y0 && y < b.y1) return i; } return -1; };
  canvas.addEventListener('mousemove', (e) => {
    const r = canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    const i = boxAt(x, y);
    if (i !== hover) { hover = i; paint(); }
    if (i < 0) { tip.hidden = true; return; }
    showTip(boxes[i], x, y);
  });
  canvas.addEventListener('mouseleave', () => { hover = -1; tip.hidden = true; paint(); });
  canvas.addEventListener('click', (e) => {
    const r = canvas.getBoundingClientRect(), i = boxAt(e.clientX - r.left, e.clientY - r.top);
    if (i < 0) return;
    const b = boxes[i];
    tip.hidden = true;
    if (b.ref >= 0) open(b.ref); else choose_(b.ref);
  });
  canvas.addEventListener('contextmenu', (e) => { if (current > 0) { e.preventDefault(); up(); } });
  // Backspace goes up — from anywhere in the tab, or with nothing focused (a click on the canvas leaves the focus on the page)
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== 'Backspace' || e.ctrlKey || e.altKey || e.metaKey || mapCard.hidden || current === 0) return;
    const t = e.target as HTMLElement;
    if (t !== document.body && t !== document.documentElement && !root.contains(t)) return;
    if (t.closest?.('input, textarea, select, [contenteditable]')) return;
    e.preventDefault(); up();
  };
  document.addEventListener('keydown', onKey);

  function showTip(b: Box, x: number, y: number) {
    const L = scan!.list, t = totals!;
    clear(tip);
    if (b.ref >= 0) {
      tip.append(h('strong', null, L.fName[b.ref]), h('span', null, `Folder · ${fmtBytes(t.size[b.ref])} · ${shareText(t.size[b.ref], t.size[current])} of ${L.fName[current]}`),
        h('span', null, `${plural(t.files[b.ref], 'file')}${t.folders[b.ref] ? ` in ${plural(t.folders[b.ref], 'folder')}` : ''}`));
      if (Number.isFinite(t.newest[b.ref])) tip.append(h('span', null, `Changed ${dateText(t.oldest[b.ref])} – ${dateText(t.newest[b.ref])}`));
      tip.append(h('span', { class: 'sm-tip-hint' }, 'Click to open it'));
    } else {
      const id = -1 - b.ref;
      tip.append(h('strong', null, L.name[id]), h('span', null, `${KINDS[L.kind[id]].name} · ${fmtBytes(L.size[id])} · ${shareText(L.size[id], t.size[current])} of ${L.fName[current]}`),
        h('span', null, `Changed ${dateText(L.mtime[id])}`), h('span', { class: 'sm-tip-hint' }, L.folderPath(L.parent[id])));
    }
    tip.hidden = false;
    const bw = mapBox.clientWidth, tw = tip.offsetWidth, th = tip.offsetHeight;
    tip.style.left = `${Math.max(4, Math.min(bw - tw - 4, x + 14))}px`;
    tip.style.top = `${y + 18 + th > H ? Math.max(4, y - th - 10) : y + 18}px`;
  }

  // ---------------------------------------------------------------- kinds and extensions
  function drawLegend() {
    if (!eng || !scan) return;
    const k = eng.kinds(current), total = totals!.size[current];
    clear(legend);
    const order = KINDS.map((_, i) => i).filter((i) => k.files[i]).sort((a, b) => k.bytes[b] - k.bytes[a] || a - b);
    for (const i of order) {
      legend.append(h('button', {
        type: 'button', class: ['sm-kind', emph === i && 'on'], 'aria-pressed': String(emph === i),
        title: emph === i ? 'Show every kind again' : `Show only ${KINDS[i].name.toLowerCase()} on the map`,
        onclick: () => { emph = emph === i ? -1 : i; paint(); drawLegend(); },
      }, h('span', { class: 'sm-sw', style: { background: colours[i] } }), h('span', { class: 'sm-kind-name' }, KINDS[i].name),
      h('span', { class: 'sm-kind-size' }, `${fmtBytes(k.bytes[i])} · ${shareText(k.bytes[i], total)} · ${plural(k.files[i], 'file')}`)));
    }
    if (!order.length) legend.append(h('span', { class: 'small muted' }, 'No files here.'));
  }
  function drawExts() {
    const body = extBox.querySelector('.sm-ext-body')!;
    const L = scan!.list, x = eng!.exts(current, 25), total = totals!.size[current];
    clear(body);
    if (!x.exts.length) { body.append(h('p', { class: 'small muted' }, 'No files here.')); return; }
    body.append(h('table', { class: 'tbl sm-ext-table' },
      h('thead', null, h('tr', null, h('th', { scope: 'col' }, 'Extension'), h('th', { scope: 'col' }, 'Kind'), h('th', { scope: 'col', class: 'num' }, 'Size'), h('th', { scope: 'col', class: 'num' }, 'Share'), h('th', { scope: 'col', class: 'num' }, 'Files'))),
      h('tbody', null, ...x.exts.map(([e, b, n]) => { const ext = L.exts[e]; const kind = ext === 'ts' ? 'Videos or code' : KINDS[kindOfExt(ext)].name; return h('tr', null, h('td', null, ext ? `.${ext}` : '(none)'), h('td', null, kind), h('td', { class: 'num' }, fmtBytes(b)), h('td', { class: 'num' }, shareText(b, total)), h('td', { class: 'num' }, n.toLocaleString('en-GB'))); }))));
    if (x.total > x.exts.length) body.append(h('p', { class: 'small muted' }, `and ${plural(x.total - x.exts.length, 'other extension')}`));
  }

  // ---------------------------------------------------------------- choosing a file
  function choose_(ref: number) {
    sel = ref;
    paint();
    drawSel();
  }
  function drawSel() {
    clear(selBox);
    if (sel === null || !scan) { selBox.hidden = true; return; }
    const L = scan.list;
    if (sel >= 0) { selBox.hidden = true; return; }
    const id = -1 - sel, path = L.filePath(id);
    selBox.hidden = false;
    selBox.append(h('div', { class: 'sm-sel-main' }, h('span', { class: 'sm-sw', style: { background: colours[L.kind[id]] } }),
      h('div', null, h('strong', null, L.name[id]), h('div', { class: 'small muted sm-path' }, path))),
    h('p', { class: 'small' }, `${fmtBytes(L.size[id])} (${bytesExact(L.size[id])}) · ${KINDS[L.kind[id]].name} · changed ${dateText(L.mtime[id])}`),
    h('div', { class: 'row' },
      button('Copy the path', () => copy(path), { small: true, icon: 'Copy', title: 'The path inside the folder you chose (a page is not told where that folder is on the computer)' }),
      L.parent[id] !== current ? button('Open its folder', () => { const f = L.parent[id]; sel = -1 - id; open(f); drawSel(); }, { small: true, variant: 'ghost', icon: 'FolderOpen' }) : null,
      button('', () => { sel = null; drawSel(); paint(); }, { small: true, variant: 'ghost', icon: 'X', title: 'Let it go' })));
  }
  /** show a file of a list on the map: its folder opened, the file chosen */
  function showFile(id: number) {
    const L = scan!.list;
    sel = -1 - id;
    open(L.parent[id]);
    drawSel();
    mapCard.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }

  // ---------------------------------------------------------------- the contents list
  function drawKids() {
    if (!eng || !scan || kidsCard.hidden) return;
    const L = scan.list, t = totals!, total = t.size[current];
    const k = eng.kids(current, kidsShown);
    kidsTitle.textContent = `What fills ${L.fName[current]}`;
    clear(kidsTable);
    kidsTable.append(h('thead', null, h('tr', null, h('th', { scope: 'col' }, 'Name'), h('th', { scope: 'col', class: 'sm-col-bar' }, 'Share'), h('th', { scope: 'col', class: 'num' }, 'Size'), h('th', { scope: 'col', class: 'num' }, 'Files'), h('th', { scope: 'col', class: 'num' }, 'Changed'))));
    const body = h('tbody');
    for (const r of k.kids) {
      const folder = r >= 0, size = folder ? t.size[r] : L.size[-1 - r];
      const name = folder ? L.fName[r] : L.name[-1 - r];
      const pct = total > 0 ? (size / total) * 100 : 0;
      const sw = folder ? h('span', { class: 'sm-sw sm-sw-folder', 'aria-hidden': 'true' }, ic('Folder')) : h('span', { class: 'sm-sw', style: { background: colours[L.kind[-1 - r]] }, 'aria-hidden': 'true' });
      const nameB = h('button', { type: 'button', class: 'sm-link', title: folder ? 'Open it on the map' : 'Choose it on the map', onclick: () => { if (folder) open(r); else { choose_(r); mapCard.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } },
        onfocus: () => hi(r), onmouseenter: () => hi(r), onblur: () => hi(null), onmouseleave: () => hi(null) }, name);
      body.append(h('tr', null, h('td', { class: 'sm-name' }, sw, nameB, folder ? h('span', { class: 'sr-only' }, ' (folder)') : null),
        h('td', { class: 'sm-col-bar' }, h('span', { class: 'sm-meter', 'aria-hidden': 'true' }, h('span', { style: { width: `${Math.max(pct > 0 ? 0.5 : 0, pct).toFixed(2)}%` } })), h('span', { class: 'sm-pct' }, shareText(size, total))),
        h('td', { class: 'num' }, fmtBytes(size)),
        h('td', { class: 'num' }, folder ? t.files[r].toLocaleString('en-GB') : ''),
        h('td', { class: 'num' }, dateText(folder ? t.newest[r] : L.mtime[-1 - r]))));
    }
    if (!k.kids.length) body.append(h('tr', null, h('td', { colspan: '5', class: 'muted' }, 'This folder is empty.')));
    kidsTable.append(body);
    kidsMore.hidden = k.total <= kidsShown;
    kidsMore.setLabel(`Show more (${plural(k.total - Math.min(k.total, kidsShown), 'more item')})`);
  }
  /** an item of the list lit on the map */
  let lit: number | null = null;
  function hi(ref: number | null) {
    if (lit === ref) return;
    lit = ref;
    hover = ref === null ? -1 : boxes.findIndex((b) => b.ref === ref);
    paint();
  }

  // ---------------------------------------------------------------- biggest / oldest / newest
  let listIds: number[] = [];
  function drawList() {
    if (!eng || !scan || listCard.hidden) return;
    const L = scan.list;
    const r = eng.top(current, by, listShown);
    listIds = r.ids;
    listTitle.textContent = `${by === 'size' ? 'Biggest' : by === 'old' ? 'Oldest' : 'Newest'} files in ${L.fName[current]}`;
    if (by === 'old') {
      const cutoff = Date.now() - 2 * 365.25 * 86400000;
      let n = 0, bytes = 0;
      for (const id of r.ids) if (L.mtime[id] < cutoff) { n++; bytes += L.size[id]; }
      listNote.textContent = `By the date each file was last changed. ${r.ids.length && L.mtime[r.ids[0]] < cutoff ? `Of these ${r.ids.length}, ${plural(n, 'file')} (${fmtBytes(bytes)}) ${n === 1 ? 'has' : 'have'} not changed for over two years.` : ''}`;
    } else listNote.textContent = by === 'new' ? 'By the date each file was last changed — what has grown lately.' : `The largest of ${plural(r.total, 'file')}, in every folder inside it.`;
    clear(listTable);
    listTable.append(h('thead', null, h('tr', null, h('th', { scope: 'col' }, 'File'), h('th', { scope: 'col' }, 'Folder'), h('th', { scope: 'col', class: 'num' }, 'Size'), h('th', { scope: 'col', class: 'num' }, 'Changed'))));
    const body = h('tbody');
    for (const id of r.ids) {
      body.append(h('tr', null,
        h('td', { class: 'sm-name' }, h('span', { class: 'sm-sw', style: { background: colours[L.kind[id]] }, 'aria-hidden': 'true' }), h('button', { type: 'button', class: 'sm-link', title: 'Show it on the map', onclick: () => showFile(id) }, L.name[id])),
        h('td', { class: 'small muted sm-path' }, L.folderPath(L.parent[id])),
        h('td', { class: 'num' }, fmtBytes(L.size[id])),
        h('td', { class: 'num' }, dateText(L.mtime[id]))));
    }
    if (!r.ids.length) body.append(h('tr', null, h('td', { colspan: '4', class: 'muted' }, 'No files here.')));
    listTable.append(body);
    listMore.hidden = r.ids.length < listShown || listShown >= LIST_MAX || r.total <= listShown;
    listCsv.hidden = !r.ids.length;
  }
  function saveList() {
    const L = scan!.list;
    const rows: Array<Array<string | number>> = [['File', 'Folder', 'Bytes', 'Size', 'Changed']];
    for (const id of listIds) rows.push([L.name[id], L.folderPath(L.parent[id]), L.size[id], fmtBytes(L.size[id]), Number.isFinite(L.mtime[id]) ? new Date(L.mtime[id]).toISOString().slice(0, 19).replace('T', ' ') : '']);
    downloadBlob(new Blob([csvOf(rows)], { type: 'text/csv' }), `${fileStem(L.fName[current])}-${by === 'size' ? 'biggest' : by === 'old' ? 'oldest' : 'newest'}-files.csv`);
  }

  // ---------------------------------------------------------------- duplicates
  let dupFor: number | null = null;     // the folder whose duplicates are listed (or being looked for)
  function drawDupHead() {
    const L = scan!.list;
    dupTitle.textContent = `Duplicate files in ${L.fName[dupFor ?? current]}`;
    dupB.setLabel(`Find duplicate files in ${L.fName[current]}`);
  }
  function stopDupes() { dupStopped = true; stopHashing(); }
  function resetDupes() {
    stopDupes();
    dupGroups = []; dupFor = null;
    clear(dupOut); dupStatus.textContent = '';
    dupCsv.hidden = dupStop.hidden = dupBar.hidden = true; dupB.disabled = false;
  }
  async function findDupes() {
    if (!eng || !scan) return;
    const sc = scan, L = sc.list, node = current;
    dupStopped = false; dupGroups = []; dupNode = node; dupFor = node; dupShown = 50;
    clear(dupOut); dupCsv.hidden = true;
    drawDupHead();
    const same = eng.same(node, 1, SLICE);
    if (!same.groups.length) { dupStatus.textContent = `No two files in ${L.fName[node]} have the same size — so none is a duplicate.`; return; }
    dupStop.hidden = false; dupBar.hidden = false; dupB.disabled = true;
    const ids: number[] = [];
    for (const g of same.groups) ids.push(...g[1]);
    const firstRead = same.read;
    let done = 0, readBytes = 0, changed = 0, failed = 0;
    const t0 = performance.now();
    const say2 = (what: string) => { dupStatus.textContent = what; };
    const hashes = new Uint8Array(ids.length * 16), ok = new Uint8Array(ids.length);
    const step = async (part: number[], whole: boolean, total: number, out: Uint8Array, good: Uint8Array, label: string) => {
      let k = 0;
      const next = async (): Promise<void> => {
        while (k < part.length && !dupStopped && sc === scan && alive) {
          const j = k++, id = part[j];
          try {
            const file = await fileOf(sc, id);
            if (file.size !== L.size[id]) changed++;
            else {
              const blob = whole ? file : file.slice(0, Math.min(SLICE, file.size));
              const r = await hashData(blob, ['XXH128']);
              out.set(hexBytes(r.XXH128), j * 16); good[j] = 1;
              readBytes += blob.size;
            }
          } catch { if (!dupStopped) failed++; }
          done++;
          dupBar.value = Math.min(1, readBytes / Math.max(1, total));
          say2(`${label}: ${plural(done, 'file')} of ${part.length.toLocaleString('en-GB')} · ${fmtBytes(readBytes)} of ${fmtBytes(total)} read`);
        }
      };
      await Promise.all([next(), next(), next(), next()]);
    };
    say2(`Comparing ${plural(ids.length, 'file')} that share their size with another — reading the first 4 MB of each (${fmtBytes(firstRead)})…`);
    await step(ids, false, firstRead, hashes, ok, 'The first 4 MB');
    if (sc !== scan || !alive) return;
    const keep = (list: number[], hs: Uint8Array, good: Uint8Array) => {
      const a: number[] = [], b: number[] = [];
      list.forEach((id, j) => { if (good[j]) { a.push(id); b.push(j); } });
      const flat = new Uint8Array(a.length * 16);
      b.forEach((j, n) => flat.set(hs.subarray(j * 16, j * 16 + 16), n * 16));
      return eng!.dupes(a, flat).groups;
    };
    // files of up to 4 MB were read whole: their groups are certain; larger ones that still agree are read whole next
    let groups = keep(ids, hashes, ok);
    const big = groups.filter((g) => g[0] > SLICE);
    const small = groups.filter((g) => g[0] <= SLICE);
    let complete = !dupStopped;
    if (dupStopped) groups = small; // stopped: only what was compared whole counts
    else if (big.length) {
      done = 0; readBytes = 0;
      const ids2: number[] = [];
      for (const g of big) ids2.push(...g[1]);
      const total2 = ids2.reduce((s, id) => s + L.size[id], 0);
      dupBar.value = 0;
      const h2 = new Uint8Array(ids2.length * 16), ok2 = new Uint8Array(ids2.length);
      await step(ids2, true, total2, h2, ok2, 'Whole files');
      if (sc !== scan || !alive) return;
      groups = [...small, ...keep(ids2, h2, ok2)]; // stopped or not: only files read whole are in these
      complete = !dupStopped;
    }
    groups.sort((a, b) => b[0] * (b[1].length - 1) - a[0] * (a[1].length - 1) || b[0] - a[0]);
    dupGroups = groups;
    dupStop.hidden = true; dupBar.hidden = true; dupB.disabled = false;
    const free = groups.reduce((s, g) => s + g[0] * (g[1].length - 1), 0);
    const secs = ((performance.now() - t0) / 1000).toFixed(1);
    const extra = [changed ? `${plural(changed, 'file')} changed since the folder was read (left out)` : '', failed ? `${plural(failed, 'file')} could not be read` : ''].filter(Boolean).join('; ');
    dupStatus.textContent = (complete
      ? (groups.length
        ? `${plural(groups.length, 'group')} of identical files in ${L.fName[node]}: ${fmtBytes(free)} could be freed by keeping one of each (${secs} s).`
        : `No duplicates in ${L.fName[node]}: the files of the same size differ (${secs} s).`)
      : (groups.length
        ? `Stopped before every file was compared: ${plural(groups.length, 'group')} of identical files found so far in ${L.fName[node]} (${fmtBytes(free)} could be freed).`
        : `Stopped before every file was compared: no duplicates found so far in ${L.fName[node]}.`)) + (extra ? ` ${extra}.` : '');
    drawDupes();
  }
  function drawDupes() {
    const L = scan!.list;
    clear(dupOut);
    const list = h('ol', { class: 'sm-dup-list' });
    for (const [size, ids] of dupGroups.slice(0, dupShown)) {
      list.append(h('li', null,
        h('p', { class: 'sm-dup-head' }, h('strong', null, `${ids.length} copies of ${fmtBytes(size)}`), ` · ${fmtBytes(size * (ids.length - 1))} could be freed`),
        h('ul', { class: 'sm-dup-files' }, ...ids.map((id) => h('li', null, h('span', { class: 'sm-sw', style: { background: colours[L.kind[id]] }, 'aria-hidden': 'true' }),
          h('button', { type: 'button', class: 'sm-link', title: 'Show it on the map', onclick: () => showFile(id) }, L.filePath(id)))))));
    }
    dupOut.append(list);
    if (dupGroups.length > dupShown) dupOut.append(button(`Show more (${plural(dupGroups.length - dupShown, 'more group')})`, () => { dupShown += 50; drawDupes(); }, { small: true, icon: 'ChevronsDown' }));
    dupCsv.hidden = !dupGroups.length;
  }
  function saveDupes() {
    const L = scan!.list;
    const rows: Array<Array<string | number>> = [['Group', 'Copies', 'Bytes', 'Size', 'File', 'Changed']];
    dupGroups.forEach(([size, ids], g) => { for (const id of ids) rows.push([g + 1, ids.length, size, fmtBytes(size), L.filePath(id), Number.isFinite(L.mtime[id]) ? new Date(L.mtime[id]).toISOString().slice(0, 19).replace('T', ' ') : '']); });
    downloadBlob(new Blob([csvOf(rows)], { type: 'text/csv' }), `${fileStem(L.fName[dupNode])}-duplicates.csv`);
  }

  // ---------------------------------------------------------------- leaving
  onLeave('spacemap', () => {
    alive = false;
    if (scan) scan.dead = scan.stopped = true;
    scan = null; eng = null; totals = null; boxes = [];
    window.clearInterval(tick);
    stopDupes();
    ro.disconnect();
    dark.removeEventListener('change', onScheme);
    root.removeEventListener('drop', onDrop, true);
    document.removeEventListener('keydown', onKey);
  });
}

/** Black or white, whichever reads better on a fill. */
function inkOn(fill: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(fill.trim());
  if (!m) return '#0b0b0b';
  const n = parseInt(m[1], 16), lin = (c: number) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const L = 0.2126 * lin(n >> 16) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
  return 1.05 / (L + 0.05) >= (L + 0.05) / 0.05335 ? '#ffffff' : '#0b0b0b'; // #0b0b0b: luminance 0.00335
}
