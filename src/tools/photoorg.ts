// Photo Organizer (potentials #63, PC): a folder of photos and videos — every file's date taken read by ExifTool (the EXIF tab's,
// Perl on zeroperl, in a worker: src/lib/photoorg-perl.ts) — renamed by that date (a pattern; folders by year, month or day; a
// RAW and its JPEG, a Live Photo's picture and video and a photo's sidecar kept together), a camera's wrong clock put right in
// its files (by an amount, from a photo whose real time is known, or from one time zone to another), the date written into
// photos and videos that have none; every change can be undone while the tab is open; the list (.csv). The files are changed in
// the folder itself (File System Access: Chrome and Edge on a PC). Nothing is sent anywhere.
import './photoorg.css';
import { h, button, card, note, toast, errMsg, clear, ic, select, segmented, toggle, field, input, downloadBlob, type Child } from '../ui';
import { trackWorker, onLeave } from '../lifecycle';
import { folderPicker, handleFiles, entryFiles, inputFiles, type Found } from '../lib/folderwalk';
import { dropped } from '../lib/folderscan';
import * as L from '../lib/photoorg';
import type { DateOp, Tags } from '../lib/photoorg-perl';
import { plural, fileStem } from '../lib/spacemap';
import { bytesText } from '../lib/backup';

interface Rec extends L.Item {
  name: string;           // its name now
  file: File;
  handle?: any; dir?: any; // its handle and its folder's (chosen with the folder picker, or a folder dropped)
  camera: string; ckey: string;
  changed?: string;       // what this tab did to it ("renamed", "dates 1 hour later", "date written")
}
type Filter = 'all' | 'inside' | 'name' | 'none' | 'unread';

const MAX = 20000, BATCH = 40, SHOWN = 200;
/** Files above this are not rewritten here: ExifTool copies a file whole to change its dates, in the page's memory. */
const MAX_WRITE = 1.5e9;
const TEMP = '.~photoorg-';

export function mount(root: HTMLElement) {
  let alive = true, run = 0;
  let recs: Rec[] = [], folder: any = null, rootName = '', canWrite = false;
  let reading = false, stopRead = false, busy = false, stopApply = false;
  let plan: L.Move[] = [];
  const opts: L.RenameOpts = { pattern: L.PRESETS[0].pattern, keepName: false, lowerExt: false, folders: 'none', undated: 'leave' };
  let filter: Filter = 'all', camFilter = '*', shown = SHOWN;
  const undos: Array<{ words: string; undo: () => Promise<string> }> = [];
  const log: string[] = [];
  const dirs = new Map<string, any>();           // a folder's path (in small letters) → its handle
  let previewUrl = '';

  // ---------------------------------------------------------------- ExifTool's workers (two on a PC with eight cores and more)
  const W = (navigator.hardwareConcurrency || 4) >= 8 ? 2 : 1;
  const pool: Array<{ w: Worker; pend: Map<number, { res: (v: any) => void; rej: (e: Error) => void }> } | null> = Array(W).fill(null);
  let rid = 0;
  const worker = (k: number) => {
    let p = pool[k];
    if (!p) {
      const pend = new Map<number, { res: (v: any) => void; rej: (e: Error) => void }>();
      const w = trackWorker(new Worker(new URL('../workers/photoorg.worker.ts', import.meta.url), { type: 'module' }), `photoorg-${k}`, () => {
        for (const x of pend.values()) x.rej(new Error('Stopped.'));
        pend.clear(); pool[k] = null;
      });
      w.onmessage = (e) => { const x = pend.get(e.data.id); if (!x) return; pend.delete(e.data.id); e.data.error ? x.rej(new Error(e.data.error)) : x.res(e.data.result); };
      w.onerror = (e) => { e.preventDefault(); for (const x of pend.values()) x.rej(new Error(e.message || 'ExifTool could not be loaded')); pend.clear(); w.terminate(); pool[k] = null; };
      p = pool[k] = { w, pend };
    }
    return p;
  };
  const call = <T = any>(k: number, job: Record<string, unknown>) => new Promise<T>((res, rej) => {
    const p = worker(k), id = ++rid;
    p.pend.set(id, { res, rej });
    p.w.postMessage({ ...job, id, base: document.baseURI });
  });
  const endWorkers = () => { for (let k = 0; k < W; k++) { const p = pool[k]; if (p) { p.w.terminate(); for (const x of p.pend.values()) x.rej(new Error('Stopped.')); pool[k] = null; } } };
  const live = (me: number) => alive && me === run;

  onLeave('photoorg', () => {
    alive = false; stopRead = stopApply = true;
    endWorkers();
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    root.removeEventListener('drop', onDrop, true);
  });

  // ---------------------------------------------------------------- the folder
  const status = h('p', { class: 'po-status', role: 'status' });
  const bar = h('progress', { class: 'po-bar', max: 1, value: 0, hidden: true, 'aria-label': 'Progress' }) as HTMLProgressElement;
  const stopB = button('Stop', () => { if (reading) stopRead = true; else stopApply = true; say('Stopping…'); }, { small: true, variant: 'ghost', icon: 'Square', title: 'What is done so far is kept' });
  stopB.hidden = true;
  const dirInput = h('input', { type: 'file', multiple: true, hidden: true }) as HTMLInputElement;
  dirInput.setAttribute('webkitdirectory', '');
  dirInput.addEventListener('change', () => { const wk = walk(); start(inputFiles(dirInput, wk), null, wk.skipped); dirInput.value = ''; });
  const pickB = button('Choose a folder', () => chooseFolder(), { variant: 'primary', icon: 'FolderOpen', title: 'Its photos and videos, and those of the folders inside it' });
  const againB = button('Read it again', () => again(), { icon: 'RotateCw', title: 'Read the folder afresh (after changes made elsewhere)' });
  againB.hidden = true;
  const drop = h('div', { class: 'drop po-drop', tabindex: '0', role: 'button' },
    ic('FolderOpen', 'drop-ic'),
    h('div', { class: 'drop-text' }, h('strong', null, 'Choose a folder of photos'), h('span', { class: 'drop-hint' }, 'or drop one here — its photos and videos, and those in the folders inside it')));
  drop.addEventListener('click', () => chooseFolder());
  drop.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); chooseFolder(); } });
  drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  const notes = h('div', { class: 'po-notes stack' });
  const pickCard = card('Your photos', h('div', { class: 'stack' }, drop, h('div', { class: 'row po-pick' }, pickB, againB, stopB), dirInput,
    h('div', { class: 'po-status-row' }, status), bar, notes,
    note('Read on this computer: nothing is sent anywhere. Renaming and changing dates change the files in the folder itself — each change can be undone while this tab is open. Files are not deleted.')));

  const say = (text: string, kind: 'info' | 'warn' | 'err' | 'ok' = 'info') => { status.textContent = text; status.dataset.kind = kind; };
  const progress = (done: number, total: number, text: string) => { bar.hidden = false; bar.max = Math.max(1, total); bar.value = done; say(text); };
  const walk = () => ({ accept: (n: string) => !!L.kindOf(n), max: MAX + 1, skipped: 0 });

  const onDrop = async (e: DragEvent) => {
    const got = dropped(e);
    if (!got) return;
    e.preventDefault(); e.stopPropagation();
    drop.classList.remove('over');
    if (busy || reading) return;
    if (got.handles) {
      let hs: any[];
      try { hs = await got.handles; } catch (err) { say(`What was dropped cannot be read: ${errMsg(err)}`, 'err'); return; }
      const dir = hs.length === 1 && hs[0].kind === 'directory' ? hs[0] : null;
      if (!dir) { say('Drop a folder (or choose one): the photos are renamed and changed in their folder.', 'warn'); return; }
      await readFolder(dir);
      return;
    }
    const entries = got.entries!;
    if (!(entries.length === 1 && entries[0].isDirectory)) { say('Drop a folder (or choose one): the photos are renamed and changed in their folder.', 'warn'); return; }
    const wk = walk();
    let out: Found[];
    try { out = await entryFiles(entries, wk); } catch (err) { say(`The folder could not be read: ${errMsg(err)}`, 'err'); return; }
    if (alive) start(out, null, wk.skipped);
  };
  root.addEventListener('drop', onDrop, true);
  root.addEventListener('dragover', (e) => { if ([...(e.dataTransfer?.types || [])].includes('Files')) e.preventDefault(); });

  async function chooseFolder() {
    if (busy || reading) return;
    const pick = folderPicker();
    if (!pick) { dirInput.click(); return; }
    let dir: any;
    try { dir = await pick({ mode: 'read', id: 'superutils-photoorg' }); } catch (err: any) { if (err?.name !== 'AbortError') toast(errMsg(err), 'err'); return; }
    if (alive) await readFolder(dir);
  }
  async function readFolder(dir: any) {
    say(`Looking through ${dir.name}…`);
    const wk = walk();
    let out: Found[];
    try { out = await handleFiles(dir, wk); } catch (err) { say(`${dir.name} could not be read: ${errMsg(err)}`, 'err'); return; }
    if (alive) start(out, dir, wk.skipped);
  }
  let lastDir: any = null;
  async function again() {
    if (busy || reading) return;
    if (lastDir) { await readFolder(lastDir); return; }
    chooseFolder();
  }

  // ---------------------------------------------------------------- reading the dates
  const extOf = (name: string) => (name.match(/\.([^.]+)$/)?.[1] || '').toLowerCase();
  const rel = (p: string) => p.slice(p.indexOf('/') + 1);
  function setTags(r: Rec, t: Tags | null) {
    let err = t && t.Error ? String(t.Error) : undefined;
    // a file ExifTool reads as something else (text named .jpg): not a photo or a video
    const mime = t ? String(t['File:MIMEType'] ?? '') : '';
    if (!err && t && r.kind !== 'sidecar' && mime && !/^(image|video)\//.test(mime)) err = `not a photo or a video (ExifTool reads it as ${t['File:FileType'] ?? mime})`;
    r.error = err;
    r.tags = t && !err ? t : null;
    r.taken = r.kind === 'sidecar' && !r.tags ? null : L.dateTaken(r.tags ?? {}, r.name, r.lastModified);
    r.camera = r.tags ? L.cameraOf(r.tags) : '';
    r.ckey = r.tags ? L.cameraKey(r.tags) : '';
  }

  async function start(found: Found[], dir: any, skipped = 0) {
    if (!alive) return;
    found = found.filter((f) => !f.path.split('/').some((s) => s.startsWith(TEMP)));
    if (!found.length) { say(skipped ? `No photos or videos there (${plural(skipped, 'other file')}).` : 'No photos or videos there.', 'warn'); return; }
    run++; const me = run;
    endWorkers();
    recs = []; plan = []; undos.length = 0; log.length = 0; dirs.clear(); shown = SHOWN; filter = 'all'; camFilter = '*'; camChosen = false; clockKeys = [];
    clear(notes);
    folder = dir && typeof dir.getDirectoryHandle === 'function' ? dir : null;
    lastDir = folder;
    rootName = found[0].path.split('/')[0];
    const extra: string[] = [];
    if (found.length > MAX) extra.push(`At most ${MAX.toLocaleString('en-GB')} files at a time: the first ${MAX.toLocaleString('en-GB')} are read.`);
    recs = found.slice(0, MAX).map((f) => {
      const r: Rec = { path: f.path, name: f.file.name, size: f.file.size, lastModified: f.file.lastModified, kind: L.kindOf(f.file.name)!, tags: null, taken: null, file: f.file, handle: f.handle, dir: f.dir, camera: '', ckey: '' };
      if (f.dir) dirs.set(L.dirOf(f.path).toLowerCase(), f.dir);
      return r;
    });
    canWrite = !!folder && recs.every((r) => r.handle && r.dir);
    if (skipped) extra.push(`${plural(skipped, 'other file')} left out (not photos or videos).`);
    if (!canWrite) extra.push(folderPicker()
      ? 'This folder was given to the page as copies of its files: to rename or change them, choose it with “Choose a folder”. The list (.csv) holds the new names.'
      : 'This browser lets a page read a folder but not change it: the new names are in the list (.csv). Chrome or Edge on a PC can rename and change the files.');
    for (const t of extra) notes.append(h('p', { class: 'small muted' }, t));
    againB.hidden = false;
    results.hidden = true;
    reading = true; stopRead = false; stopB.hidden = false;
    const t0 = performance.now();
    let readN = 0;
    const todo = recs.map((_, i) => i);
    let next = 0;
    const one = async (k: number) => {
      while (next < todo.length && live(me) && !stopRead) {
        const batch = todo.slice(next, next + BATCH); next += BATCH;
        let tags: Tags[];
        try {
          tags = await call<Tags[]>(k, { op: 'read', files: batch.map((i) => ({ data: recs[i].file, ext: extOf(recs[i].name) })), start: batch[0] });
        } catch (err) {
          if (!live(me)) return;
          if (/could not be loaded|Failed to fetch|NetworkError/i.test(errMsg(err))) throw err;
          // one by one, so that one file that stops ExifTool does not take its batch with it
          tags = [];
          for (const i of batch) {
            try { tags.push((await call<Tags[]>(k, { op: 'read', files: [{ data: recs[i].file, ext: extOf(recs[i].name) }], start: i }))[0]); } catch (e) { tags.push({ Error: errMsg(e) }); }
            if (!live(me)) return;
          }
        }
        if (!live(me)) return;
        batch.forEach((i, j) => setTags(recs[i], tags[j] ?? { Error: 'not read' }));
        readN += batch.length;
        progress(readN, recs.length, `Reading the dates: ${readN.toLocaleString('en-GB')} of ${plural(recs.length, 'file')}…`);
      }
    };
    try {
      progress(0, recs.length, `Reading the dates of ${plural(recs.length, 'file')} (ExifTool is loaded the first time)…`);
      await Promise.all(Array.from({ length: W }, (_, k) => one(k)));
    } catch (err) {
      if (live(me)) { reading = false; stopB.hidden = true; bar.hidden = true; say(`ExifTool could not be loaded: ${errMsg(err)}. Try again.`, 'err'); }
      return;
    }
    if (!live(me)) return;
    reading = false; stopB.hidden = true; bar.hidden = true;
    const unread = recs.filter((r) => !r.tags && !r.error);
    for (const r of unread) if (r.kind !== 'sidecar') r.taken = L.dateTaken({}, r.name, r.lastModified);
    say(`${plural(recs.length - unread.length, 'file')} read in ${((performance.now() - t0) / 1000).toFixed(1)} s${unread.length ? ` — stopped: ${plural(unread.length, 'file')} not read (their dates from their names or the files’ dates)` : ''}.`, unread.length ? 'warn' : 'ok');
    refresh();
  }

  // ---------------------------------------------------------------- the results
  const sumLine = h('p', { class: 'po-sum' });
  const camList = h('ul', { class: 'po-cams' });
  const logBox = h('div', { class: 'po-log', hidden: true });
  // the buttons that change files keep no promise: the button helper would enable them again when it settles, and the tab
  // decides when they may be pressed (refresh())
  const undoB = button('Undo', () => { void undoLast(); }, { icon: 'Undo2', title: 'Undo the last change' });
  const csvB = button('Save the list (.csv)', () => saveCsv(), { icon: 'FileSpreadsheet', title: 'Every file: its date taken, where it came from, its camera, its new name' });
  const sumCard = card('What is in the folder', h('div', { class: 'stack' }, sumLine, camList, logBox, h('div', { class: 'row' }, undoB, csvB)));

  // rename
  const presetSel = select([...L.PRESETS.map((p) => [p.id, p.words] as [string, string]), ['own', 'A pattern of your own']], 'dots', (v) => {
    const p = L.PRESETS.find((x) => x.id === v);
    patIn.disabled = !!p;
    if (p) { patIn.value = p.pattern; opts.pattern = p.pattern; }
    else patIn.focus();
    patNote.textContent = L.patternProblem(patIn.value) || '';
    refresh();
  }, 'New names');
  const patIn = input({ value: L.PRESETS[0].pattern, attrs: { 'aria-label': 'Pattern of the new names', spellcheck: 'false', autocomplete: 'off' }, onInput: (v) => {
    const bad = L.patternProblem(v);
    patNote.textContent = bad || '';
    if (!bad) { opts.pattern = v; refresh(); }
  } });
  patIn.disabled = true;
  const patNote = h('p', { class: 'po-flag', role: 'alert' });
  const keepT = toggle('Keep the old name after the date (2026-11-02 19.07.12 IMG_4471.jpg)', false, (v) => { opts.keepName = v; refresh(); });
  const lowerT = toggle('Extensions in small letters (.JPG → .jpg)', false, (v) => { opts.lowerExt = v; refresh(); });
  const foldSeg = segmented<L.RenameOpts['folders']>([['none', 'Where they are'], ['year', 'Into year folders'], ['month', 'Into month folders'], ['day', 'Into day folders']], 'none', (v) => { opts.folders = v; refresh(); });
  foldSeg.setAttribute('aria-label', 'Folders');
  const undatedSel = select<L.RenameOpts['undated']>([['leave', 'Leave their names as they are'], ['name', 'Name them by the date in their name'], ['file', 'Name them by the file’s date']], 'leave', (v) => { opts.undated = v; refresh(); }, 'Photos without a date taken inside');
  const renLine = h('p', { class: 'po-line', role: 'status' });
  const renList = h('ul', { class: 'po-moves' });
  const renB = button('Rename', () => { void applyRenames(); }, { variant: 'primary', icon: 'PenLine' });
  const renCard = card('Rename by the date taken', h('div', { class: 'stack' },
    field('New names', presetSel), field('Pattern', patIn, h('span', null, 'The year {YYYY} or {YY}, month {MM} or {MMM}, day {DD}, time {hh} {mm} {ss}; the old name {name}, the camera {camera}, IMG or VID {type}.')), patNote,
    keepT, lowerT, field('Folders', foldSeg), field('Photos without a date taken inside', undatedSel,
      'A WhatsApp image or a screenshot often has the day in its name; a file’s date is when it was copied or saved, not always when it was taken.'),
    renLine, renList, h('div', { class: 'row' }, renB),
    h('p', { class: 'small muted' }, 'A RAW and its JPEG, a Live Photo’s picture and video and a photo’s sidecar keep one name. Names that would be the same are numbered " (2)" in the order the photos were taken. Each file keeps its own date modified (where the browser moves it; a copy would get today’s).')));

  // a camera's clock
  let camChosen = false; // the camera chosen by the reader (else the one with the most photos)
  const camSel = select<string>([['*', 'All photos and videos']], '*', () => { camChosen = true; refFill(); clockRefresh(); }, 'Which photos');
  const howSeg = segmented<'amount' | 'photo' | 'zones'>([['amount', 'By an amount'], ['photo', 'From a photo whose real time you know'], ['zones', 'From one time zone to another']], 'amount', () => clockRefresh());
  howSeg.setAttribute('aria-label', 'How');
  const dirSeg = segmented<'later' | 'earlier'>([['later', 'Later'], ['earlier', 'Earlier']], 'later', () => clockRefresh());
  dirSeg.setAttribute('aria-label', 'Later or earlier');
  const num = (label: string, max: number) => input({ type: 'number', value: 0, min: 0, max, step: 1, attrs: { 'aria-label': label, class: 'input po-num' }, onInput: () => clockRefresh() });
  const dIn = num('Days', 3650), hIn = num('Hours', 23), mIn = num('Minutes', 59), sIn = num('Seconds', 59);
  const amountBox = h('div', { class: 'stack' }, dirSeg, h('div', { class: 'row po-amount' }, field('Days', dIn), field('Hours', hIn), field('Minutes', mIn), field('Seconds', sIn)));
  const refSel = select<string>([['', '—']], '', () => { refTrue.value = ''; refShow(); clockRefresh(); }, 'The photo');
  const refImg = h('img', { class: 'po-ref', alt: '' }) as HTMLImageElement;
  const refNoPic = h('p', { class: 'small muted', hidden: true }, 'No picture of it here: the browser does not show this kind of file.');
  const refTrue = input({ type: 'datetime-local', attrs: { step: '1', 'aria-label': 'Its real time' }, onInput: () => clockRefresh(), onChange: () => clockRefresh() });
  const refSaid = h('p', { class: 'small muted' });
  const photoBox = h('div', { class: 'stack po-refbox' }, field('A photo of a clock, a phone or a screen that shows the time', refSel), refImg, refNoPic, refSaid, field('Its real time', refTrue));
  const zoneOpt = (m: number): [string, string] => [String(m), `UTC${L.zoneText(m)}`];
  const here = L.localOffset(L.localWall(Date.now()));
  const zFrom = select<string>(L.ZONES.map(zoneOpt), String(L.ZONES.includes(here) ? here : 0), () => clockRefresh(), 'The camera’s clock was set to');
  const zTo = select<string>(L.ZONES.map(zoneOpt), String(L.ZONES.includes(here) ? here : 0), () => clockRefresh(), 'The time where they were taken');
  const zonesBox = h('div', { class: 'row po-zones' }, field('The camera’s clock was set to', zFrom), field('The time where they were taken', zTo));
  const clockLine = h('p', { class: 'po-line', role: 'status' });
  const shiftB = button('Shift the dates', () => { void applyShift(); }, { variant: 'primary', icon: 'Clock' });
  const clockCard = card('Put a camera’s clock right', h('div', { class: 'stack' },
    h('p', { class: 'small muted' }, 'A camera an hour behind after the clocks changed, or still on home time abroad: every date it wrote into its photos is moved by the same amount — EXIF’s, XMP’s, a video’s, a sidecar’s. The time the GPS wrote is left as it is (the satellites’ clock is right).'),
    field('Which photos', camSel), field('How', howSeg), amountBox, photoBox, zonesBox, clockLine, h('div', { class: 'row' }, shiftB)));

  // photos without a date
  const fromSeg = segmented<'name' | 'file' | 'typed'>([['name', 'The date in its name'], ['file', 'Its file’s date'], ['typed', 'A date I type']], 'name', () => undatedRefresh());
  fromSeg.setAttribute('aria-label', 'The date written');
  const typedIn = input({ type: 'datetime-local', attrs: { step: '1', 'aria-label': 'The date to write' }, onInput: () => undatedRefresh(), onChange: () => undatedRefresh() });
  const typedBox = h('div', { hidden: true }, field('The date to write', typedIn));
  const undLine = h('p', { class: 'po-line', role: 'status' });
  const undList = h('ul', { class: 'po-moves' });
  const setB = button('Write the dates', () => { void applySet(); }, { variant: 'primary', icon: 'CalendarPlus' });
  const undCard = card('Photos and videos without a date taken', h('div', { class: 'stack' },
    h('p', { class: 'small muted' }, 'Written into the file as the date it was taken (EXIF; a video’s own date), in this computer’s time zone — photo programs and phones then sort it where it belongs.'),
    field('The date written', fromSeg), typedBox, undLine, undList, h('div', { class: 'row' }, setB)));

  // the table
  const chips = h('div', { class: 'seg po-chips', role: 'radiogroup', 'aria-label': 'Show' });
  const camF = select<string>([['*', 'Every camera']], '*', (v) => { camFilter = v; shown = SHOWN; drawTable(); }, 'Camera');
  const tbody = h('tbody');
  const table = h('table', { class: 'po-table' },
    h('thead', null, h('tr', null, h('th', { scope: 'col' }, 'File'), h('th', { scope: 'col' }, 'Taken'), h('th', { scope: 'col' }, 'From'), h('th', { scope: 'col' }, 'Camera'), h('th', { scope: 'col' }, 'New name'))), tbody);
  const moreB = button(`Show ${SHOWN} more`, () => { shown += SHOWN; drawTable(); }, { small: true, icon: 'ChevronsDown' });
  const tableCard = card('The photos and videos', h('div', { class: 'stack' }, h('div', { class: 'row po-filters' }, chips, camF), h('div', { class: 'po-scroll', tabindex: '0', role: 'region', 'aria-label': 'The photos and videos (scrolls)' }, table), moreB));
  const results = h('div', { class: 'stack', hidden: true }, sumCard, renCard, clockCard, undCard, tableCard);
  root.append(pickCard, results);

  // ---------------------------------------------------------------- what is shown
  const inside = (r: Rec) => !!r.taken && L.INSIDE[r.taken.src];
  const takenText = (r: Rec) => (r.taken ? `${L.isoText(r.taken.wall).slice(0, r.taken.timed ? 19 : 10)}` : '—');
  const groupsOf = () => {
    const g = new Map<string, Rec[]>();
    for (const r of recs) if (r.tags && L.shiftOps(r.tags, 1).length && r.kind !== 'sidecar') { const k = r.ckey || '|'; if (!g.has(k)) g.set(k, []); g.get(k)!.push(r); }
    return g;
  };
  const camName = (k: string, list: Rec[]) => {
    const name = list[0].camera || 'No camera named';
    const same = [...groupsOf().keys()].filter((x) => x.split('|')[0] === k.split('|')[0]).length > 1;
    const serial = k.split('|')[1];
    return same && serial ? `${name} (no. ${serial})` : name;
  };
  const range = (list: Rec[]) => {
    const ks = list.filter((r) => r.taken).map((r) => L.keyOf(r.taken!.wall)).sort((a, b) => a - b);
    if (!ks.length) return '';
    const a = L.wallWords(L.wallOf(ks[0]), false), b = L.wallWords(L.wallOf(ks[ks.length - 1]), false);
    return a === b ? a : `${a} – ${b}`;
  };

  function refresh() {
    if (!recs.length) return;
    plan = L.planRenames(recs, opts, recs.map((r) => r.path), recs.map((r) => r.camera));
    results.hidden = false;
    // summary
    const media = recs.filter((r) => r.kind !== 'sidecar');
    const nIn = media.filter((r) => !r.error && inside(r)).length, nName = media.filter((r) => !r.error && r.taken?.src === 'name').length;
    const nNone = media.filter((r) => !r.error && r.taken && !inside(r) && r.taken.src !== 'name').length, nErr = recs.filter((r) => r.error).length;
    const folders = new Set(recs.map((r) => L.dirOf(r.path))).size;
    const g = groupsOf();
    const named = [...g.keys()].filter((k) => k.split('|')[0]).length;
    sumLine.textContent = `${plural(media.length, 'photo or video', 'photos and videos')} in ${plural(folders, 'folder')}${recs.length > media.length ? ` (and ${plural(recs.length - media.length, 'sidecar')})` : ''}: ${nIn.toLocaleString('en-GB')} with the date taken inside, ${nName.toLocaleString('en-GB')} with a date only in their name, ${nNone.toLocaleString('en-GB')} without one${nErr ? ` · ${plural(nErr, 'file')} ExifTool could not read` : ''} · ${plural(named, 'camera')}.`;
    clear(camList);
    for (const [k, list] of [...g.entries()].sort((a, b) => b[1].length - a[1].length)) camList.append(h('li', null, h('strong', null, camName(k, list)), ` — ${plural(list.length, 'file')}, ${range(list)}`));
    // the log
    logBox.hidden = !log.length;
    clear(logBox).append(h('p', { class: 'po-logtitle' }, 'Done here'), h('ul', null, log.slice(-8).map((x) => h('li', null, x))));
    undoB.hidden = !undos.length;
    if (undos.length) undoB.setLabel(`Undo: ${undos[undos.length - 1].words}`);
    renRefresh(); clockFill(); undatedRefresh(); drawTable();
  }

  function renRefresh() {
    const moving = plan.filter((m) => !m.same);
    const already = plan.filter((m) => m.same && !m.why).length, left = plan.filter((m) => m.why && recs[m.i].kind !== 'sidecar').length;
    renLine.textContent = `${plural(moving.length, 'file')} to rename · ${already.toLocaleString('en-GB')} named so already · ${left.toLocaleString('en-GB')} left as they are (no date taken inside)`;
    clear(renList);
    for (const m of moving.slice(0, 6)) renList.append(h('li', null, h('span', { class: 'po-path' }, rel(m.from)), ' → ', h('span', { class: 'po-path po-new' }, rel(m.to))));
    if (moving.length > 6) renList.append(h('li', { class: 'muted' }, `and ${plural(moving.length - 6, 'more')} — every new name is in the table below`));
    renB.setLabel(moving.length ? `Rename ${plural(moving.length, 'file')}` : 'Rename');
    renB.disabled = !moving.length || !canWrite || busy || !!L.patternProblem(opts.pattern);
  }

  // the clock card
  let clockKeys: string[] = [];
  function clockFill() {
    const g = groupsOf();
    const keys = [...g.keys()].sort((a, b) => g.get(b)!.length - g.get(a)!.length);
    const old = camSel.value;
    if (keys.join('\n') !== clockKeys.join('\n')) {
      clockKeys = keys;
      const all = [...g.values()].reduce((n, l) => n + l.length, 0);
      clear(camSel).append(...keys.map((k) => h('option', { value: k }, `${camName(k, g.get(k)!)} — ${plural(g.get(k)!.length, 'file')}, ${range(g.get(k)!)}`)),
        h('option', { value: '*' }, `All the photos and videos with a date inside (${all.toLocaleString('en-GB')})`));
      camSel.value = camChosen && (keys.includes(old) || old === '*') ? old : (keys[0] ?? '*');
      refFill();
    }
    clockRefresh();
  }
  const clockFiles = () => { const g = groupsOf(); return camSel.value === '*' ? [...g.values()].flat() : g.get(camSel.value) ?? []; };
  function refFill() {
    const list = clockFiles().filter((r) => r.taken).sort((a, b) => L.keyOf(a.taken!.wall) - L.keyOf(b.taken!.wall));
    const old = refSel.value;
    clear(refSel).append(...list.slice(0, 2000).map((r) => h('option', { value: r.path }, `${rel(r.path)} — ${L.wallWords(r.taken!.wall)}`)));
    if (list.some((r) => r.path === old)) refSel.value = old;
    refShow();
  }
  function refShow() {
    if (previewUrl) { URL.revokeObjectURL(previewUrl); previewUrl = ''; }
    const r = recs.find((x) => x.path === refSel.value);
    refImg.hidden = true; refNoPic.hidden = true;
    refSaid.textContent = r?.taken ? `The camera says ${L.wallWords(r.taken.wall)}.` : '';
    if (!r) return;
    if (/\.(jpe?g|png|webp|avif|gif|bmp)$/i.test(r.name)) {
      previewUrl = URL.createObjectURL(r.file);
      refImg.src = previewUrl; refImg.alt = `The photo ${r.name}`; refImg.hidden = false;
    } else refNoPic.hidden = false;
    if (r.taken && !refTrue.value) refTrue.value = L.localInputValue(r.taken.wall);
  }
  /** The shift asked for, in seconds (null: none can be worked out yet, with the reason). */
  function shiftAsked(): { s: number | null; why?: string } {
    const how = howSeg.value;
    if (how === 'amount') {
      const v = [dIn, hIn, mIn, sIn].map((x) => x.value.trim() === '' ? 0 : Number(x.value));
      if (v.some((x) => !Number.isInteger(x) || x < 0)) return { s: null, why: 'Whole numbers, 0 or more.' };
      const s = ((v[0] * 24 + v[1]) * 60 + v[2]) * 60 + v[3];
      return { s: dirSeg.value === 'earlier' ? -s : s };
    }
    if (how === 'photo') {
      const r = recs.find((x) => x.path === refSel.value);
      if (!r?.taken) return { s: null, why: 'Choose the photo.' };
      const truth = L.readLocalInput(refTrue.value);
      if (!truth) return { s: null, why: 'Type its real time, to the second.' };
      return { s: L.shiftFor({ ...r.taken.wall, ms: 0 }, truth) };
    }
    return { s: (Number(zTo.value) - Number(zFrom.value)) * 60 };
  }
  function clockRefresh() {
    amountBox.hidden = howSeg.value !== 'amount'; photoBox.hidden = howSeg.value !== 'photo'; zonesBox.hidden = howSeg.value !== 'zones';
    if (howSeg.value === 'photo' && !refSel.options.length) refFill();
    const files = clockFiles();
    const { s, why } = shiftAsked();
    const first = files.filter((r) => r.taken).sort((a, b) => L.keyOf(a.taken!.wall) - L.keyOf(b.taken!.wall))[0];
    if (s == null) clockLine.textContent = why || '';
    else if (!s) clockLine.textContent = `${plural(files.length, 'file')}: no change.`;
    else clockLine.textContent = `${plural(files.length, 'file')} ${L.shiftWords(s)}${first ? ` — the first, ${L.wallWords(first.taken!.wall)}, becomes ${L.wallWords(L.wallOf(L.keyOf({ ...first.taken!.wall, ms: 0 }) + s * 1000))}` : ''}.`;
    shiftB.setLabel(files.length && s ? `Shift the dates of ${plural(files.length, 'file')} ${L.shiftWords(s)}` : 'Shift the dates');
    shiftB.disabled = !files.length || !s || !canWrite || busy;
  }

  // the photos without a date
  const undated = () => recs.filter((r) => r.kind !== 'sidecar' && !r.error && r.tags && !inside(r));
  const dateFor = (r: Rec): { w: L.Wall; timed: boolean; from: string } | null => {
    const how = fromSeg.value;
    if (how === 'name') { const n = L.nameDate(r.name); return n ? { w: n.wall, timed: n.timed, from: 'its name' } : null; }
    if (how === 'file') return { w: L.localWall(r.lastModified), timed: true, from: 'its file’s date' };
    const t = L.readLocalInput(typedIn.value);
    return t ? { w: t, timed: true, from: 'typed' } : null;
  };
  function undatedRefresh() {
    const list = undated();
    undCard.hidden = !list.length;
    typedBox.hidden = fromSeg.value !== 'typed';
    const can = list.map((r) => [r, dateFor(r)] as const).filter(([, d]) => d);
    undLine.textContent = !list.length ? '' : fromSeg.value === 'typed' && !L.readLocalInput(typedIn.value)
      ? `${plural(list.length, 'file')} without a date taken: type the date to write.`
      : `${plural(can.length, 'file')} of the ${plural(list.length, 'file')} without a date taken get one${can.length < list.length ? ` (${plural(list.length - can.length, 'file')} without a date in its name are left)` : ''}.`;
    clear(undList);
    for (const [r, d] of can.slice(0, 6)) undList.append(h('li', null, h('span', { class: 'po-path' }, rel(r.path)), ` → ${L.wallWords(d!.w, d!.timed)}${d!.timed ? '' : ' (the day alone: 00:00 is written)'}`));
    if (can.length > 6) undList.append(h('li', { class: 'muted' }, `and ${plural(can.length - 6, 'more')}`));
    setB.setLabel(can.length ? `Write the date into ${plural(can.length, 'file')}` : 'Write the dates');
    setB.disabled = !can.length || !canWrite || busy;
  }

  // the table
  function drawChips() {
    const media = recs;
    const counts: Record<Filter, number> = {
      all: media.length, inside: media.filter((r) => !r.error && inside(r)).length, name: media.filter((r) => !r.error && r.taken?.src === 'name').length,
      none: media.filter((r) => !r.error && r.taken && !inside(r) && r.taken.src !== 'name').length, unread: media.filter((r) => r.error).length,
    };
    const words: Record<Filter, string> = { all: 'All', inside: 'Date taken inside', name: 'Date in the name', none: 'No date', unread: 'Not read' };
    clear(chips).append(...(Object.keys(words) as Filter[]).filter((f) => f === 'all' || counts[f]).map((f) => h('button', {
      type: 'button', role: 'radio', 'aria-checked': String(f === filter), class: ['seg-btn', f === filter && 'on'],
      onclick: () => { filter = f; shown = SHOWN; drawTable(); },
    }, `${words[f]} (${counts[f].toLocaleString('en-GB')})`)));
    const cams = [...new Set(recs.map((r) => r.camera))].sort((a, b) => (a ? a.localeCompare(b) : 1));
    const old = camFilter;
    clear(camF).append(h('option', { value: '*' }, 'Every camera'), ...cams.map((c) => h('option', { value: c }, c || 'No camera named')));
    camF.value = cams.includes(old) || old === '*' ? old : '*';
    camFilter = camF.value;
  }
  function drawTable() {
    drawChips();
    const pass = (r: Rec) => (filter === 'all' || (filter === 'inside' ? !r.error && inside(r) : filter === 'name' ? !r.error && r.taken?.src === 'name' : filter === 'none' ? !r.error && !!r.taken && !inside(r) && r.taken.src !== 'name' : !!r.error))
      && (camFilter === '*' || r.camera === camFilter);
    const order = recs.map((r, i) => i).filter((i) => pass(recs[i]))
      .sort((a, b) => (recs[a].taken ? L.keyOf(recs[a].taken!.wall) : Infinity) - (recs[b].taken ? L.keyOf(recs[b].taken!.wall) : Infinity) || recs[a].path.localeCompare(recs[b].path));
    clear(tbody);
    for (const i of order.slice(0, shown)) {
      const r = recs[i], m = plan[i];
      const from = r.error ? h('span', { class: 'po-flag' }, `Could not be read: ${r.error}`) : r.taken ? h('span', { title: L.SOURCE_WORDS[r.taken.src] }, L.SOURCE_SHORT[r.taken.src]) : '—';
      const newName: Child = m && !m.same ? h('span', { class: 'po-path po-new' }, rel(m.to)) : h('span', { class: 'muted' }, r.error ? 'stays (not read)' : m?.why === 'no date inside' ? 'stays (no date inside)' : m?.why ? 'stays' : 'named so');
      tbody.append(h('tr', { 'data-path': r.path },
        h('td', null, h('span', { class: 'po-path' }, rel(r.path)), r.changed ? h('span', { class: 'po-done' }, r.changed) : null),
        h('td', { class: 'po-when' }, takenText(r)), h('td', null, from), h('td', null, r.camera || '—'), h('td', null, newName)));
    }
    moreB.hidden = order.length <= shown;
  }

  // ---------------------------------------------------------------- changing the files
  async function writable(): Promise<boolean> {
    if (!folder) return false;
    if ((await folder.queryPermission?.({ mode: 'readwrite' })) === 'granted') return true;
    return (await folder.requestPermission?.({ mode: 'readwrite' })) === 'granted';
  }
  const lower = (p: string) => p.toLowerCase();
  const madeDirs: Array<{ parent: any; name: string; path: string }> = [];
  /** The handle of a folder inside the one chosen ("Holiday/2026/2026-11"), made where `make` and missing. */
  async function dirAt(path: string, make: boolean): Promise<any> {
    const parts = path.split('/');
    let d = folder, p = parts[0];
    for (const s of parts.slice(1)) {
      p += `/${s}`;
      let c = dirs.get(lower(p));
      if (!c) {
        try { c = await d.getDirectoryHandle(s); } catch (e: any) {
          if (e?.name !== 'NotFoundError' || !make) throw e;
          c = await d.getDirectoryHandle(s, { create: true });
          madeDirs.push({ parent: d, name: s, path: p });
        }
        dirs.set(lower(p), c);
      }
      d = c;
    }
    return d;
  }
  async function exists(dir: any, name: string) {
    try { await dir.getFileHandle(name); return true; } catch (e: any) { if (e?.name === 'NotFoundError') return false; if (e?.name === 'TypeMismatchError') return true; throw e; }
  }
  /** A file moved (renamed): the browser's own move where it has one, else copied whole, checked, and the old one removed. */
  async function moveRec(r: Rec, toPath: string) {
    const to = await dirAt(L.dirOf(toPath), true);
    const name = L.baseOf(toPath);
    if (await exists(to, name)) throw new Error(`a file named “${name}” is there already`);
    let moved = false;
    if (typeof r.handle.move === 'function') {
      try {
        if (await r.dir.isSameEntry(to)) await r.handle.move(name); else await r.handle.move(to, name);
        moved = true;
      } catch (e: any) { if (e?.name === 'NotAllowedError' || e?.name === 'NoModificationAllowedError') throw e; }
    }
    if (!moved) {
      const file: File = await r.handle.getFile();
      const nh = await to.getFileHandle(name, { create: true });
      const w = await nh.createWritable();
      await w.write(file); await w.close();
      if ((await nh.getFile()).size !== file.size) { await to.removeEntry(name).catch(() => {}); throw new Error('the copy is not whole'); }
      await r.dir.removeEntry(r.name);
      r.handle = nh;
    }
    r.dir = to; r.path = toPath; r.name = name;
    r.file = await r.handle.getFile();
    r.size = r.file.size; r.lastModified = r.file.lastModified;
  }
  /** Files moved to new paths. Those whose present names others of the list take — or that change only the capitals of their
   *  own — first go through a temporary name, so that no file is ever moved onto another. */
  async function moveAll(list: Array<{ i: number; to: string }>, verb: string): Promise<{ done: Array<{ i: number; from: string }>; fails: string[] }> {
    const done: Array<{ i: number; from: string }> = [], fails: string[] = [];
    const targets = new Set(list.map((x) => lower(x.to)));
    const from = new Map(list.map((x) => [x.i, recs[x.i].path]));
    const temps = list.filter((x) => targets.has(lower(recs[x.i].path)));
    let k = 0, n = 0;
    const tag = Date.now().toString(36);
    for (const x of temps) {
      if (stopApply) break;
      const r = recs[x.i];
      try { await moveRec(r, `${L.dirOf(r.path)}/${TEMP}${tag}-${k++}${L.extOf(r.name)}`); } catch (err) { fails.push(`${L.baseOf(from.get(x.i)!)}: ${errMsg(err)}`); }
    }
    for (const x of list) {
      if (stopApply) break;
      const r = recs[x.i];
      if (lower(r.path) === lower(x.to) && r.path === x.to) { n++; continue; }
      try { await moveRec(r, x.to); done.push({ i: x.i, from: from.get(x.i)! }); } catch (err) { fails.push(`${rel(from.get(x.i)!)}: ${errMsg(err)}`); }
      n++;
      if (n % 10 === 0 || n === list.length) progress(n, list.length, `${verb}: ${n.toLocaleString('en-GB')} of ${plural(list.length, 'file')}…`);
      if (!alive) break;
    }
    // a file left at a temporary name (stopped, or its new name taken): back to its own name where that is free
    for (const x of temps) {
      const r = recs[x.i];
      if (!L.baseOf(r.path).startsWith(TEMP)) continue;
      try { await moveRec(r, from.get(x.i)!); } catch (err) { fails.push(`${L.baseOf(from.get(x.i)!)} is now called ${L.baseOf(r.path)}: ${errMsg(err)}`); }
    }
    return { done, fails };
  }
  async function removeMadeDirs() {
    for (const m of madeDirs.splice(0).reverse()) {
      try { await m.parent.removeEntry(m.name); dirs.delete(lower(m.path)); } catch { madeDirs.unshift(m); /* not empty: kept */ }
    }
  }
  /** A file's bytes replaced: written whole, then the new file read back (its size checked). */
  async function writeRec(r: Rec, bytes: Uint8Array) {
    const w = await r.handle.createWritable();
    try { await w.write(bytes); await w.close(); } catch (e) { try { await w.abort(); } catch { /* gone */ } throw e; }
    const now: File = await r.handle.getFile();
    if (now.size !== bytes.length) throw new Error('the new file is not whole');
    r.file = now; r.size = now.size; r.lastModified = now.lastModified;
  }
  /** Each file's dates changed by ExifTool and written back. */
  async function dateAll(list: Array<{ i: number; ops: DateOp[] }>, verb: string): Promise<{ done: Array<{ i: number; ops: DateOp[] }>; fails: string[]; same: number }> {
    const done: Array<{ i: number; ops: DateOp[] }> = [], fails: string[] = [];
    let same = 0, n = 0;
    for (const x of list) {
      if (stopApply || !alive) break;
      const r = recs[x.i];
      try {
        const file: File = await r.handle.getFile();
        if (file.size !== r.size || file.lastModified !== r.lastModified) throw new Error('changed since it was read — read the folder again');
        if (file.size > MAX_WRITE) throw new Error(`${bytesText(file.size)} — too large to rewrite here`);
        const res = await call<{ bytes?: Uint8Array; unchanged?: boolean; tags?: Tags; error?: string }>(0, { op: 'write', data: file, ext: extOf(r.name), ops: x.ops });
        if (res.error) throw new Error(res.error);
        if (res.unchanged) { same++; }
        else {
          await writeRec(r, res.bytes!);
          setTags(r, res.tags!);
          done.push(x);
        }
      } catch (err) { fails.push(`${rel(r.path)}: ${errMsg(err)}`); }
      n++;
      progress(n, list.length, `${verb}: ${n.toLocaleString('en-GB')} of ${plural(list.length, 'file')}…`);
    }
    return { done, fails, same };
  }
  async function busyRun(f: () => Promise<void>) {
    if (busy || reading) return;
    if (!(await writable())) { say(`The browser did not allow changes to ${folder?.name ?? 'the folder'}: nothing was changed.`, 'err'); return; }
    busy = true; stopApply = false; stopB.hidden = false;
    pickB.disabled = againB.disabled = true;
    refresh();
    try { await f(); } catch (err) { say(errMsg(err), 'err'); }
    busy = false; stopB.hidden = true; bar.hidden = true;
    pickB.disabled = againB.disabled = false;
    if (alive) refresh();
  }
  const failNote = (fails: string[]) => {
    if (!fails.length) return;
    notes.append(h('details', { class: 'po-failed', open: true }, h('summary', null, `${plural(fails.length, 'file')} not changed`), h('ul', null, fails.slice(0, 100).map((x) => h('li', null, x)))));
  };
  const said = (words: string, fails: string[], stopped: boolean) => {
    say(`${words}${stopped ? ' — stopped.' : '.'}${fails.length ? ` ${plural(fails.length, 'file')} could not be changed (listed above).` : ''}`, fails.length ? 'warn' : 'ok');
    failNote(fails);
  };

  async function applyRenames() {
    await busyRun(async () => {
      const list = plan.filter((m) => !m.same && !recs[m.i].error).map((m) => ({ i: m.i, to: m.to }));
      if (!list.length) return;
      const made0 = madeDirs.length;
      const { done, fails } = await moveAll(list, 'Renaming');
      const made = madeDirs.slice(made0);
      for (const d of done) recs[d.i].changed = 'renamed';
      const words = `Renamed ${plural(done.length, 'file')}`;
      log.push(`${words}.`);
      if (done.length) undos.push({ words: `the names of ${plural(done.length, 'file')}`, undo: async () => {
        const back = await moveAll(done.map((d) => ({ i: d.i, to: d.from })), 'Putting the names back');
        for (const d of back.done) recs[d.i].changed = undefined;
        madeDirs.push(...made.filter((m) => !madeDirs.includes(m)));
        await removeMadeDirs();
        failNote(back.fails);
        return `${plural(back.done.length, 'file')} given back ${back.done.length === 1 ? 'its' : 'their'} old name${back.done.length === 1 ? '' : 's'}`;
      } });
      said(words, fails, stopApply);
    });
  }

  async function applyShift() {
    const { s } = shiftAsked();
    if (!s) return;
    await busyRun(async () => {
      const files = clockFiles();
      // the sidecars of those photos (Lightroom's .xmp, a Canon video's .thm) move with them
      const groups = L.companions(recs);
      const chosen = new Set(files.map((r) => recs.indexOf(r)));
      const list: Array<{ i: number; ops: DateOp[] }> = [];
      for (const g of groups) {
        if (!g.some((i) => chosen.has(i))) continue;
        for (const i of g) {
          const r = recs[i];
          if (!r.tags || (!chosen.has(i) && r.kind !== 'sidecar')) continue;
          const ops = L.shiftOps(r.tags, s);
          if (ops.length) list.push({ i, ops });
        }
      }
      const { done, fails, same } = await dateAll(list, 'Shifting the dates');
      const w = L.shiftWords(s);
      for (const d of done) recs[d.i].changed = `dates ${w}`;
      const words = `The dates of ${plural(done.length, 'file')} shifted ${w}${same ? ` (${plural(same, 'file')} had none to shift)` : ''}`;
      log.push(`${words}.`);
      if (done.length) undos.push({ words: `the shift of ${plural(done.length, 'file')}`, undo: async () => {
        const back = await dateAll(done.filter((d) => recs[d.i].tags).map((d) => ({ i: d.i, ops: L.shiftOps(recs[d.i].tags!, -s) })), 'Shifting the dates back');
        for (const d of back.done) recs[d.i].changed = undefined;
        failNote(back.fails);
        return `the dates of ${plural(back.done.length, 'file')} shifted back`;
      } });
      said(words, fails, stopApply);
    });
  }

  async function applySet() {
    await busyRun(async () => {
      const list = undated().map((r) => [recs.indexOf(r), dateFor(r)] as const).filter(([, d]) => d)
        .map(([i, d]) => ({ i, ops: L.setOps(recs[i].kind, { ...d!.w, ms: 0 }, L.localOffset(d!.w)) }));
      const { done, fails } = await dateAll(list, 'Writing the dates');
      for (const d of done) recs[d.i].changed = 'date written';
      const words = `The date written into ${plural(done.length, 'file')}`;
      log.push(`${words}.`);
      if (done.length) undos.push({ words: `the dates written into ${plural(done.length, 'file')}`, undo: async () => {
        const back = await dateAll(done.map((d) => ({ i: d.i, ops: L.unsetOps(d.ops) })), 'Taking the dates out again');
        for (const d of back.done) recs[d.i].changed = undefined;
        failNote(back.fails);
        return `the dates taken out of ${plural(back.done.length, 'file')} again`;
      } });
      said(words, fails, stopApply);
    });
  }

  async function undoLast() {
    const u = undos[undos.length - 1];
    if (!u) return;
    await busyRun(async () => {
      undos.pop();
      const words = await u.undo();
      log.push(`Undone: ${words}.`);
      say(`Undone: ${words}.`, 'ok');
    });
  }

  function saveCsv() {
    const rows = L.csvRows(recs, plan, recs.map((r) => r.camera), new Map(recs.map((r, i) => [i, r.changed ?? ''])));
    const day = new Date(), z = (v: number) => String(v).padStart(2, '0');
    downloadBlob(new Blob([L.csvText(rows)], { type: 'text/csv' }), `photos-${fileStem(rootName || 'folder')}-${day.getFullYear()}-${z(day.getMonth() + 1)}-${z(day.getDate())}.csv`);
  }
}
