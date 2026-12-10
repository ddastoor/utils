// PDF Library Search (potentials #91): a folder of PDFs, e-books and Office files — chosen, dropped, or picked many at once
// on a phone — read on the device by MuPDF and kept in a full-text index (SQLite's FTS5) in a worker; searched as it is
// typed, each page found with its words marked in a snippet and a small picture of the page; a click shows the page large
// with the words marked, and a PDF opens in the browser at that page, a book in the EPUB Reader at that place. The index
// lives in the worker's memory and goes when the tab is left: nothing is stored or sent.
import './library.css';
import { h, button, card, note, toast, errMsg, clear, segmented, copy, shareOrDownload, downloadBlob, ic } from '../ui';
import { isMobile } from '../platform';
import { trackWorker, onLeave } from '../lifecycle';
import { droppedEntries, entryFiles, folderPicker, handleFiles, inputFiles, type Found } from '../lib/folderwalk';
import { isLibFile, snippetParts, rowOf, plural, type FileHits } from '../lib/library';
import { offer, withdraw } from '../lib/handoff';

type State = 'queued' | 'reading' | 'done' | 'password' | 'wrong' | 'refused' | 'full';
interface Entry { title: string; depth: number; page: number }
interface Rec {
  id: number; file: File; path: string; name: string; state: State; pages: number; read: number; empty: number; chars: number;
  format?: string; flow?: boolean; title?: string; author?: string; contents?: Entry[]; labels?: Record<number, string>; message?: string;
}
interface Answer {
  empty?: boolean; error?: string; match: string; count: number; files: FileHits[]; total: number;
  names: Array<{ file: number; name: string; title: string; author: string }>; snips: Record<string, string>;
}
const ACCEPT = '.pdf,.epub,.mobi,.azw,.azw3,.prc,.fb2,.fbz,.docx,.xlsx,.pptx,.doc,.xls,.ppt,.txt,.md,.htm,.html,.xhtml,application/pdf,application/epub+zip';
const MAX_FILES = 20000;
const FILES_SHOWN = 30, HITS_SHOWN = 3, PAGES_STEP = 100;

export function mount(root: HTMLElement) {
  const phone = isMobile;
  let alive = true;
  const body = root.closest('.tool-body') as HTMLElement | null ?? root;
  const recs = new Map<number, Rec>();
  let nextId = 1;
  const blobUrls = new Set<string>();

  // ---------------------------------------------------------------- the worker
  let worker: Worker | null = null, rid = 0, paused = false, idle = true, total = 0, soon = 0;
  const pend = new Map<number, { res: (v: any) => void; rej: (e: Error) => void }>();
  const w = () => {
    if (!worker) {
      worker = trackWorker(new Worker(new URL('../workers/library.worker.ts', import.meta.url), { type: 'module' }), 'library-worker', () => {
        for (const p of pend.values()) p.rej(new Error('Stopped.'));
        pend.clear(); worker = null;
      });
      worker.onmessage = onMessage;
      worker.onerror = (e) => { e.preventDefault(); say(`The library could not start: ${e.message || 'its engine could not be fetched'}. Choose the files again to try once more.`, 'err'); for (const p of pend.values()) p.rej(new Error(e.message)); pend.clear(); worker?.terminate(); worker = null; };
      worker.postMessage({ op: 'limit', args: [phone ? 100e6 : 600e6] });
    }
    return worker;
  };
  const call = <T = any>(op: string, ...args: unknown[]) => new Promise<T>((res, rej) => { const id = ++rid; pend.set(id, { res, rej }); w().postMessage({ rid: id, op, args }); });
  const send = (op: string, ...args: unknown[]) => w().postMessage({ op, args });

  function onMessage(e: MessageEvent) {
    const m = e.data;
    if (m.rid !== undefined) { const p = pend.get(m.rid); pend.delete(m.rid); if (!p) return; if (m.error) p.rej(new Error(m.error)); else p.res(m.result); return; }
    if (!alive) return;
    if (m.ev === 'state') {
      const r = recs.get(m.id);
      if (!r) return;
      Object.assign(r, { state: m.state, pages: m.pages, read: m.read, empty: m.empty, chars: m.chars });
      for (const k of ['format', 'flow', 'title', 'author', 'contents', 'labels', 'message'] as const) if (m[k] !== undefined) (r as any)[k] = m[k];
      if (m.state === 'full') say(`The library holds ${mb(total)} of text — as much as ${phone ? 'a phone' : 'this computer'} can keep in a search here. The other files are not read.`, 'warn');
      drawFile(r); summary();
      if (m.state === 'done' || m.state === 'refused') grown();
    } else if (m.ev === 'progress') {
      const r = recs.get(m.id);
      if (r) { r.read = m.read; r.pages = m.pages; }
      total = m.total;
      if (!soon) soon = window.setTimeout(() => { soon = 0; if (!alive) return; const now = recs.get(m.id); if (now) drawFile(now); summary(); grown(); }, 150);
    } else if (m.ev === 'idle') {
      idle = true; paused = m.paused; total = m.total;
      summary(); grown(true);
    }
  }
  onLeave('library', () => {
    alive = false;
    withdraw();
    for (const u of blobUrls) URL.revokeObjectURL(u);
    blobUrls.clear();
    root.removeEventListener('drop', onDrop, true);
    view?.remove();
  });

  // ---------------------------------------------------------------- the page: files
  const status = h('p', { class: 'small lb-status', role: 'status' });
  const bar = h('progress', { class: 'lb-progress', max: 1, value: 0, hidden: true, 'aria-label': 'Pages read' }) as HTMLProgressElement;
  const stopB = button('Stop reading', () => { paused = true; send('pause'); summary(); }, { small: true, variant: 'ghost', icon: 'Pause', title: 'What is read so far can be searched; Go on reads the rest' });
  const goB = button('Go on reading', () => { paused = false; idle = false; send('go'); summary(); }, { small: true, icon: 'Play' });
  stopB.hidden = goB.hidden = true;
  const dirInput = h('input', { type: 'file', multiple: true, hidden: true }) as HTMLInputElement;
  dirInput.setAttribute('webkitdirectory', '');
  dirInput.addEventListener('change', () => { const wk = { accept: isLibFile, max: MAX_FILES, skipped: 0 }; add(inputFiles(dirInput, wk), wk.skipped); dirInput.value = ''; });
  const dirB = button('Choose a folder', () => chooseFolder(), { icon: 'FolderOpen', title: 'Every PDF, e-book and Office file in a folder and in the folders inside it' });
  const filesIn = h('input', { type: 'file', multiple: true, accept: ACCEPT, hidden: true }) as HTMLInputElement;
  filesIn.addEventListener('change', () => { add([...(filesIn.files || [])].map((f) => ({ file: f, path: f.name }))); filesIn.value = ''; });
  const dropTitle = h('strong', null, 'Choose PDFs, e-books or documents');
  const drop = h('div', { class: 'drop lb-drop', tabindex: '0', role: 'button' },
    ic('Library', 'drop-ic'),
    h('div', { class: 'drop-text' }, dropTitle,
      h('span', { class: 'drop-hint' }, phone ? 'as many as you like — read on this phone' : 'or drop files or a whole folder here — read on this computer')),
    filesIn);
  drop.addEventListener('click', () => filesIn.click());
  drop.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); filesIn.click(); } });
  drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop.addEventListener('drop', (e) => {
    e.preventDefault(); drop.classList.remove('over');
    const fs = [...(e.dataTransfer?.files || [])];
    if (fs.length) add(fs.map((f) => ({ file: f, path: f.name })));
  });
  const kinds = h('p', { class: 'small muted' }, 'PDFs · EPUB, MOBI and FictionBook books · Word, Excel and PowerPoint files (.docx, .xlsx, .pptx) · text and web pages.');
  const counts = h('p', { class: 'lb-counts', 'aria-live': 'polite' });
  const list = h('ul', { class: 'lb-files', 'aria-label': 'The files' });
  const listBox = h('details', { class: 'lb-filebox', hidden: true }, h('summary', null, 'The files'), list);
  const needs = h('div', { class: 'lb-needs stack' });
  const clearB = button('Start over', () => restart(), { small: true, variant: 'ghost', icon: 'RotateCcw', title: 'Forget these files and their index' });
  clearB.hidden = true;
  const filesCard = card('Your library', h('div', { class: 'stack' },
    h('div', { class: 'row lb-pick' }, drop, phone ? null : dirB), dirInput, kinds, bar, h('div', { class: 'row lb-status-row' }, status, stopB, goB),
    counts, needs, listBox, h('div', { class: 'row' }, clearB),
    note(phone ? 'Read on this phone and forgotten when you leave this tab — nothing is stored or sent anywhere. Large libraries are read faster on a computer.'
      : 'Read on this computer and forgotten when you leave this tab — nothing is stored or sent anywhere.')));

  // ---------------------------------------------------------------- the page: search
  const q = h('input', { class: 'input lb-q', type: 'search', placeholder: 'e.g. harbour ledger · "spring tides" · invoice -draft · photosynth*', 'aria-label': 'Search the library', autocomplete: 'off', spellcheck: 'false', enterkeyhint: 'search', maxlength: 300 }) as HTMLInputElement;
  let any = false;
  const mode = segmented<'all' | 'any'>([['all', 'All the words'], ['any', 'Any of them']], 'all', (v) => { any = v === 'any'; run(false); });
  mode.setAttribute('aria-label', 'Pages with');
  const help = h('p', { class: 'small muted lb-help' }, 'Words are found in any form (ledger finds ledgers), with or without accents · "a phrase in quotes" · -word leaves pages out · word* finds every word that begins so.');
  const found = h('p', { class: 'lb-found', role: 'status' });
  const update = button('Update the results', () => run(false), { small: true, icon: 'RefreshCw' });
  update.hidden = true;
  const namesBox = h('div', { class: 'lb-names', hidden: true });
  const results = h('ol', { class: 'lb-results', 'aria-label': 'Files with the words' });
  const moreFiles = button('Show more files', () => { shown += FILES_SHOWN; drawResults(); }, { small: true, icon: 'ChevronsDown' });
  moreFiles.hidden = true;
  const copyB = button('Copy the list', () => copyList(), { small: true, variant: 'ghost', icon: 'Copy', title: 'Every page found: the file, the page and the words around the search, as text' });
  copyB.hidden = true;
  const searchCard = card('Search the library', h('div', { class: 'stack' },
    h('div', { class: 'lb-qrow' }, q, mode), help, h('div', { class: 'row lb-found-row' }, found, update), namesBox, results, h('div', { class: 'row' }, moreFiles, copyB)));
  searchCard.hidden = true;
  root.append(filesCard, searchCard);

  const say = (t: string, kind?: 'warn' | 'err') => { status.textContent = t; status.dataset.kind = kind || ''; };
  const mb = (chars: number) => chars >= 1e6 ? `${(chars / 1e6).toFixed(chars >= 1e8 ? 0 : 1)} MB` : `${Math.max(1, Math.round(chars / 1e3))} KB`;

  // ---------------------------------------------------------------- files in
  /** a folder dropped anywhere on the tab (the file picker's own drop takes files) */
  const onDrop = async (e: DragEvent) => {
    const entries = droppedEntries(e.dataTransfer?.items);
    if (!entries) return;
    e.preventDefault(); e.stopPropagation();
    drop.classList.remove('over');
    say('Looking through the folder…');
    const wk = { accept: isLibFile, max: MAX_FILES, skipped: 0 };
    let out: Found[];
    try { out = await entryFiles(entries, wk); } catch (err) { say(`The folder could not be read: ${errMsg(err)}`, 'err'); return; }
    if (!alive) return;
    if (!out.length) { say(`No PDFs, e-books or documents in that folder${wk.skipped ? ` (${plural(wk.skipped, 'other file')})` : ''}.`); return; }
    add(out, wk.skipped);
  };
  root.addEventListener('drop', onDrop, true);
  root.addEventListener('dragover', (e) => { if ([...(e.dataTransfer?.types || [])].includes('Files')) e.preventDefault(); });

  async function chooseFolder() {
    const pick = folderPicker();
    if (!pick) { dirInput.click(); return; }
    let dir: any;
    try { dir = await pick({ mode: 'read', id: 'superutils-library' }); } catch (err: any) { if (err?.name !== 'AbortError') toast(errMsg(err), 'err'); return; }
    if (!alive) return;
    say(`Looking through ${dir.name}…`);
    const wk = { accept: isLibFile, max: MAX_FILES, skipped: 0 };
    let out: Found[];
    try { out = await handleFiles(dir, wk); } catch (err) { say(`${dir.name} could not be read: ${errMsg(err)}`, 'err'); return; }
    if (!alive) return;
    if (!out.length) { say(`No PDFs, e-books or documents in ${dir.name}${wk.skipped ? ` (${plural(wk.skipped, 'other file')})` : ''}.`); return; }
    add(out, wk.skipped);
  }

  function add(found: Found[], skipped = 0) {
    if (!alive) return;
    const key = (f: File, path: string) => `${path}|${f.size}|${f.lastModified}`;
    const have = new Set([...recs.values()].map((r) => key(r.file, r.path)));
    const fresh: Found[] = [];
    let other = skipped;
    for (const f of found) {
      if (!isLibFile(f.file.name)) { other++; continue; }
      if (have.has(key(f.file, f.path))) continue;
      have.add(key(f.file, f.path)); fresh.push(f);
    }
    if (!fresh.length) { say(found.length && !other ? 'Those files are in the library already.' : 'Those are no PDFs, e-books or documents the library reads.'); return; }
    const room = MAX_FILES - recs.size;
    if (fresh.length > room) toast(`At most ${MAX_FILES.toLocaleString('en-GB')} files at a time: ${(fresh.length - room).toLocaleString('en-GB')} left out.`, 'info', 5000);
    const list2 = fresh.slice(0, Math.max(0, room)).map((f) => {
      const r: Rec = { id: nextId++, file: f.file, path: f.path, name: f.file.name, state: 'queued', pages: 0, read: 0, empty: 0, chars: 0 };
      recs.set(r.id, r);
      return r;
    });
    send('add', list2.map((r) => ({ id: r.id, file: r.file, path: r.path })));
    idle = false; paused = false;
    if (other) toast(`${plural(other, 'other file')} left out (not PDFs, e-books or documents).`, 'info', 4000);
    searchCard.hidden = false; listBox.hidden = false; clearB.hidden = false;
    drop.classList.add('drop-compact'); dropTitle.textContent = 'Add more PDFs, e-books or documents';
    for (const r of list2) drawFile(r);
    summary();
    if (!q.value) q.focus({ preventScroll: true });
  }

  function restart() {
    if (worker) { worker.terminate(); worker = null; }
    for (const p of pend.values()) p.rej(new Error('Stopped.'));
    pend.clear();
    withdraw();
    for (const u of blobUrls) URL.revokeObjectURL(u);
    blobUrls.clear();
    recs.clear(); rows.clear(); total = 0; idle = true; paused = false; answer = null; needsKey = '';
    clear(list); clear(needs); clear(results); clear(namesBox); namesBox.hidden = true;
    found.textContent = ''; counts.textContent = ''; update.hidden = moreFiles.hidden = copyB.hidden = true;
    listBox.hidden = true; clearB.hidden = true; searchCard.hidden = true;
    drop.classList.remove('drop-compact'); dropTitle.textContent = 'Choose PDFs, e-books or documents';
    say(''); summary();
  }

  // ---------------------------------------------------------------- the files' list
  const rows = new Map<number, HTMLElement>();
  const words = (r: Rec) => r.state === 'done' ? (r.pages && r.empty === r.pages ? 'no text — a scan' : plural(r.pages, 'page')) : r.state === 'reading' ? `reading… ${r.pages ? `${r.read} of ${r.pages} pages` : ''}`
    : r.state === 'queued' ? 'waiting' : r.state === 'password' ? 'needs its password' : r.state === 'wrong' ? 'the password did not open it' : r.state === 'full' ? 'not read (the library is full)' : 'could not be read';
  function drawFile(r: Rec) {
    let li = rows.get(r.id);
    if (!li) { li = h('li', { class: 'lb-file-row' }); rows.set(r.id, li); list.append(li); }
    const dir = r.path.includes('/') ? r.path.replace(/\/[^/]*$/, '') : '';
    const rm = button('', () => { send('remove', r.id); recs.delete(r.id); li!.remove(); rows.delete(r.id); summary(); grown(true); }, { small: true, variant: 'ghost', icon: 'X', title: `Remove ${r.name} from the library` });
    li.replaceChildren(
      h('span', { class: 'lb-fname' }, r.name, dir ? h('span', { class: 'muted small' }, ` · ${dir}`) : null),
      h('span', { class: ['lb-fstate', `lb-${r.state}`] }, r.format && r.state === 'done' ? `${r.format} · ` : '', words(r)),
      rm);
    li.dataset.state = r.state;
    if (r.state === 'refused' && r.message) li.append(h('p', { class: 'small lb-msg' }, r.message));
    if (r.state === 'done' && r.empty && r.empty < r.pages) li.append(h('p', { class: 'small lb-msg' }, `${plural(r.empty, 'page')} of ${r.pages} without text (scanned pages?) — the Make PDF Searchable tab reads them.`));
    drawNeeds();
  }
  /** what needs the reader: passwords, scans, files that could not be read */
  let needsKey = '';
  function drawNeeds() {
    const key = [...recs.values()].filter((r) => r.state !== 'queued' && r.state !== 'reading').map((r) => `${r.id}:${r.state}:${r.empty === r.pages}`).join();
    if (key === needsKey) return;
    needsKey = key;
    clear(needs);
    const locked = [...recs.values()].filter((r) => r.state === 'password' || r.state === 'wrong');
    for (const r of locked) {
      const pw = h('input', { class: 'input lb-pw', type: 'password', autocomplete: 'off', 'aria-label': `Password of ${r.name}`, placeholder: 'Password' }) as HTMLInputElement;
      const go = () => { if (!pw.value) { pw.focus(); return; } send('password', r.id, pw.value); r.state = 'queued'; idle = false; drawFile(r); summary(); };
      pw.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
      needs.append(h('div', { class: 'lb-need', role: 'group', 'aria-label': `${r.name} is locked` },
        h('p', { class: 'small' }, ic('Lock'), ' ', h('strong', null, r.name), r.state === 'wrong' ? ' — that password did not open it. Try again:' : ' is locked with a password:'),
        h('div', { class: 'row' }, pw, button('Open', go, { small: true, icon: 'Unlock' }))));
    }
    const scans = [...recs.values()].filter((r) => r.state === 'done' && r.pages && r.empty === r.pages);
    if (scans.length) needs.append(note(h('span', null, `${plural(scans.length, 'file is a scan', 'files are scans')} without text to search (${scans.slice(0, 3).map((r) => r.name).join(', ')}${scans.length > 3 ? ' …' : ''}). `, h('a', { href: '#/pdf-ocr' }, 'Make PDF Searchable'), ' adds the text a scan shows.'), 'warn'));
    const bad = [...recs.values()].filter((r) => r.state === 'refused');
    if (bad.length) needs.append(note(`${plural(bad.length, 'file')} could not be read — see the list of files.`, 'warn'));
  }
  function summary() {
    if (!alive) return;
    const all = [...recs.values()];
    const done = all.filter((r) => r.state === 'done'), working = all.filter((r) => r.state === 'queued' || r.state === 'reading');
    const pages = done.reduce((s, r) => s + r.pages, 0) + all.filter((r) => r.state === 'reading').reduce((s, r) => s + r.read, 0);
    counts.textContent = all.length ? `${plural(all.length, 'file')} · ${plural(pages, 'page')} read · ${mb(total)} of text` : '';
    (listBox.firstElementChild as HTMLElement).textContent = `The files (${all.length.toLocaleString('en-GB')})`;
    const reading = working.length > 0 && !paused;
    bar.hidden = !working.length;
    const sum = all.reduce((s, r) => s + (r.state === 'done' || r.state === 'refused' ? 1 : r.state === 'reading' && r.pages ? r.read / r.pages : 0), 0);
    bar.max = Math.max(1, all.filter((r) => r.state !== 'password' && r.state !== 'wrong').length); bar.value = sum;
    stopB.hidden = !reading; goB.hidden = !(working.length && paused);
    const now = all.find((r) => r.state === 'reading');
    if (status.dataset.kind) return;
    const locked = all.filter((r) => r.state === 'password' || r.state === 'wrong').length, bad = all.filter((r) => r.state === 'refused').length;
    const left = [locked ? `${plural(locked, 'waits', 'wait')} for ${locked === 1 ? 'its' : 'their'} password` : '', bad ? `${bad.toLocaleString('en-GB')} could not be read` : '',
      all.some((r) => r.state === 'full') ? `${all.filter((r) => r.state === 'full').length.toLocaleString('en-GB')} not read (the library is full)` : ''].filter(Boolean);
    status.textContent = reading ? `Reading ${now ? now.name : '…'}${now?.pages ? ` (${now.read} of ${now.pages} pages)` : ''} — ${done.length} of ${all.length} files read. Search while it reads.`
      : working.length && paused ? `Stopped: ${plural(working.length, 'file')} not read yet. What is read can be searched.`
      : !all.length ? '' : done.length === all.length ? `All ${plural(all.length, 'file')} read.`
      : `${done.length.toLocaleString('en-GB')} of the ${plural(all.length, 'file')} read${left.length ? ` — ${left.join(', ')}` : ''}.`;
    body.dataset.read = String(done.length);
  }

  // ---------------------------------------------------------------- search
  let answer: Answer | null = null, seq = 0, shown = FILES_SHOWN, timer = 0, lastTotal = 0;
  const open = new Set<number>(), extra = new Map<number, number>();
  q.addEventListener('input', () => { clearTimeout(timer); timer = window.setTimeout(() => run(true), 140); });
  q.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault(); clearTimeout(timer);
    void run(false).then(() => {
      if (!alive || !answer) return;
      if (phone) q.blur();
      // the box near the window's foot: the results below it come into view
      if (found.getBoundingClientRect().bottom > window.innerHeight - 120) searchCard.scrollIntoView({ block: 'start' });
    });
  });
  /** new pages read since the results were shown: a button brings them in (the list does not jump while it is read) */
  function grown(now = false) {
    if (!answer || !q.value.trim()) return;
    if (total !== lastTotal) { update.hidden = false; update.setLabel(idle ? 'All files read — update the results' : 'More pages read — update the results'); }
    if (now && idle && total !== lastTotal && document.activeElement === q) run(false);
  }
  async function run(typing: boolean) {
    const text = q.value.trim();
    const my = ++seq;
    if (!text) { answer = null; clear(results); clear(namesBox); namesBox.hidden = true; found.textContent = ''; moreFiles.hidden = copyB.hidden = update.hidden = true; return; }
    if (!recs.size) return;
    let a: Answer;
    try { a = await call<Answer>('search', text, { any, typing, first: FILES_SHOWN }); }
    catch (e) { if (my === seq && alive) found.textContent = `The search failed: ${errMsg(e)}`; return; }
    if (my !== seq || !alive) return;
    lastTotal = total; update.hidden = true;
    if (a.empty) { answer = null; clear(results); found.textContent = 'Type a word to look for (signs alone are not searched).'; return; }
    if (a.error) { found.textContent = `That search could not be read: ${a.error}`; return; }
    answer = a; shown = FILES_SHOWN; open.clear(); extra.clear();
    drawResults();
  }
  const where = (r: Rec, page: number) => {
    if (!r.flow) { const l = r.labels?.[page]; return l ? `Page ${l} (${page + 1} of ${r.pages})` : `Page ${page + 1} of ${r.pages}`; }
    let ch: Entry | undefined;
    for (const e of r.contents || []) if (e.page >= 0 && e.page <= page && (!ch || e.page >= ch.page)) ch = e;
    const pct = r.pages > 1 ? Math.round((100 * page) / (r.pages - 1)) : 0;
    return `${ch ? `${ch.title} · ` : ''}${pct} % · page ${page + 1} of ${r.pages} as laid out here`;
  };
  function drawResults() {
    const a = answer;
    if (!a) return;
    const files = a.files.filter((g) => recs.has(g.file));
    const pagesN = files.reduce((s, g) => s + g.pages.length, 0);
    found.textContent = files.length ? `${plural(pagesN, 'page')} in ${plural(files.length, 'file')}${a.count > pagesN ? ` (the best ${pagesN.toLocaleString('en-GB')} of ${a.count.toLocaleString('en-GB')} shown)` : ''}.`
      : `No page has ${any ? 'any of these words' : 'these words'}${idle ? '' : ' yet — the library is still being read'}.`;
    body.dataset.found = String(pagesN);
    // files whose name, title or author has the words
    const names = a.names.filter((n) => recs.has(n.file));
    namesBox.hidden = !names.length;
    clear(namesBox);
    if (names.length) {
      namesBox.append(h('p', { class: 'small' }, `${plural(names.length, 'file has', 'files have')} the words in ${names.length === 1 ? 'its' : 'their'} name, title or author:`),
        h('ul', { class: 'lb-namelist' }, ...names.slice(0, 20).map((n) => {
          const r = recs.get(n.file)!;
          return h('li', null, h('button', { type: 'button', class: 'lb-namebtn', onclick: () => viewAt(n.file, 0) },
            marked(n.name || r.name), n.title ? h('span', { class: 'muted' }, ' · ', marked(n.title)) : null, n.author ? h('span', { class: 'muted' }, ' — ', marked(n.author)) : null));
        })));
    }
    clear(results);
    for (const g of files.slice(0, shown)) results.append(fileResult(g));
    moreFiles.hidden = files.length <= shown;
    copyB.hidden = !files.length;
    void fill();
  }
  /** text with FTS5's marked words in <mark> */
  const marked = (s: string) => h('span', null, ...snippetParts(s).map(([t, m]) => m ? h('mark', null, t) : t));
  function fileResult(g: FileHits): HTMLElement {
    const r = recs.get(g.file)!;
    const all = open.has(g.file);
    const pages = all ? g.pages.slice(0, extra.get(g.file) ?? PAGES_STEP) : [...g.best].sort((a, b) => a - b).slice(0, HITS_SHOWN);
    const dir = r.path.includes('/') ? r.path.replace(/\/[^/]*$/, '') : '';
    const li = h('li', { class: 'lb-result' },
      h('div', { class: 'lb-rhead' },
        h('strong', { class: 'lb-rname' }, r.name),
        h('span', { class: 'small muted' }, [dir, r.format, r.title && r.title !== r.name ? r.title : '', r.author].filter(Boolean).join(' · ')),
        h('span', { class: 'small lb-rcount' }, plural(g.pages.length, 'page'))),
      h('ul', { class: 'lb-hits' }, ...pages.map((p) => hitRow(r, p))));
    if (g.pages.length > pages.length) {
      li.append(button(all ? `Show ${Math.min(PAGES_STEP, g.pages.length - pages.length)} more pages` : `Show all ${plural(g.pages.length, 'page')}`, () => {
        open.add(g.file); extra.set(g.file, (extra.get(g.file) ?? (all ? PAGES_STEP : 0)) + PAGES_STEP);
        li.replaceWith(fileResult(g)); void fill();
      }, { small: true, variant: 'ghost', icon: 'ChevronDown' }));
    }
    return li;
  }
  function hitRow(r: Rec, page: number): HTMLElement {
    const row = rowOf(r.id, page);
    const snip = answer?.snips[row];
    const thumb = h('canvas', { class: 'lb-thumb', width: 1, height: 1, 'aria-hidden': 'true', 'data-file': r.id, 'data-page': page }) as HTMLCanvasElement;
    const text = h('span', { class: 'lb-snip', 'data-row': row }, snip !== undefined ? marked(snip) : '…');
    const btn = h('button', { type: 'button', class: 'lb-hit', onclick: () => viewAt(r.id, page) },
      thumb, h('span', { class: 'lb-hittext' }, h('span', { class: 'lb-where small' }, where(r, page)), text));
    thumbs.observe(thumb);
    return h('li', null, btn);
  }
  /** the snippets the answer did not bring (pages shown later) */
  async function fill() {
    const a = answer;
    if (!a) return;
    const need = [...results.querySelectorAll<HTMLElement>('.lb-snip[data-row]')].filter((el) => a.snips[el.dataset.row!] === undefined).map((el) => Number(el.dataset.row));
    for (let i = 0; i < need.length; i += 200) {
      let got: Record<string, string>;
      try { got = await call('snippets', a.match, need.slice(i, i + 200), 24); } catch { return; }
      if (answer !== a || !alive) return;
      Object.assign(a.snips, got);
      for (const el of results.querySelectorAll<HTMLElement>('.lb-snip[data-row]')) { const s = got[el.dataset.row!]; if (s !== undefined) el.replaceChildren(marked(s)); }
    }
  }

  // ---------------------------------------------------------------- small pictures of the pages, as they come into view
  const queue: HTMLCanvasElement[] = [];
  let drawing = false;
  const thumbs = new IntersectionObserver((es) => {
    for (const e of es) if (e.isIntersecting) { thumbs.unobserve(e.target); queue.push(e.target as HTMLCanvasElement); }
    void pumpThumbs();
  }, { rootMargin: '200px' });
  onLeave('library-thumbs', () => thumbs.disconnect());
  async function pumpThumbs() {
    if (drawing) return;
    drawing = true;
    try {
      while (queue.length && alive) {
        const c = queue.shift()!;
        if (!c.isConnected || !answer) continue;
        const id = Number(c.dataset.file), page = Number(c.dataset.page), r = recs.get(id);
        if (!r) continue;
        const cssW = phone ? 64 : 84, dpr = Math.min(2, window.devicePixelRatio || 1);
        let pic: { w: number; h: number; rgba: Uint8ClampedArray; marks: number[][] };
        try { pic = await call('draw', id, page, Math.round(cssW * dpr), answer.match); } catch { continue; }
        if (!c.isConnected) continue;
        paint(c, pic, cssW);
      }
    } finally { drawing = false; }
  }
  function paint(c: HTMLCanvasElement, pic: { w: number; h: number; rgba: Uint8ClampedArray; marks: number[][] }, cssW?: number) {
    c.width = pic.w; c.height = pic.h;
    if (cssW) { c.style.width = `${cssW}px`; c.style.height = `${Math.round((cssW * pic.h) / pic.w)}px`; }
    const ctx = c.getContext('2d')!;
    ctx.putImageData(new ImageData(pic.rgba as ImageDataArray, pic.w, pic.h), 0, 0);
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = 'rgb(255, 214, 10)';
    const pad = Math.max(1, pic.w / 300);
    for (const [x0, y0, x1, y1] of pic.marks) ctx.fillRect(x0 - pad, y0 - pad, x1 - x0 + 2 * pad, y1 - y0 + 2 * pad);
    ctx.globalCompositeOperation = 'source-over';
    c.dataset.marks = String(pic.marks.length);
  }

  // ---------------------------------------------------------------- the page, large
  let view: HTMLDialogElement | null = null;
  /** the page's width: the window's (1), then larger — kept from page to page while the tab is open */
  const ZOOMS = [1, 1.5, 2, 3, 4];
  let zoomAt = 0;
  /** a button's label in two parts, the second left out on phones; its name is always the whole */
  const twoPart = (b: HTMLButtonElement, first: string, rest: string) => {
    b.querySelector(':scope > span:not(.ic)')?.replaceChildren(first, rest ? h('span', { class: 'lb-more' }, rest) : '');
    b.setAttribute('aria-label', first + rest);
  };
  /** every page found, in the order shown: files in their order, each file's pages in order */
  const order = () => (answer?.files || []).filter((g) => recs.has(g.file)).flatMap((g) => g.pages.map((p) => [g.file, p] as [number, number]));
  async function viewAt(id: number, page: number) {
    const r = recs.get(id);
    if (!r) return;
    let cur = { id, page }, n = 0;
    const canvas = h('canvas', { class: 'lb-vcanvas', 'aria-label': 'The page' }) as HTMLCanvasElement;
    const title = h('div', { class: 'lb-vtitle' });
    const info = h('p', { class: 'small lb-vinfo', role: 'status' });
    const prevR = button('Previous result', () => stepResult(-1), { small: true, icon: 'ChevronUp', title: 'The page found before this one (P)' });
    const nextR = button('Next result', () => stepResult(1), { small: true, icon: 'ChevronDown', title: 'The next page found (N)' });
    twoPart(prevR, 'Previous', ' result'); twoPart(nextR, 'Next', ' result');
    // (the buttons do not wait for the page: a button busy while it is drawn would lose the focus, and the keys with it)
    const prevP = button('', () => { void go(cur.id, cur.page - 1); }, { small: true, icon: 'ChevronLeft', title: 'The page before (←)' });
    const nextP = button('', () => { void go(cur.id, cur.page + 1); }, { small: true, icon: 'ChevronRight', title: 'The page after (→)' });
    const zoomOut = button('', () => { void zoomTo(zoomAt - 1); }, { small: true, icon: 'ZoomOut', title: 'Smaller (−)' });
    const zoomIn = button('', () => { void zoomTo(zoomAt + 1); }, { small: true, icon: 'ZoomIn', title: 'Larger (+)' });
    /** a button switched off — the focus first moved to the page if it had it (else the keys would reach nothing) */
    const off = (b: HTMLButtonElement, v: boolean) => { if (v && document.activeElement === b) scroller.focus({ preventScroll: true }); b.disabled = v; };
    const openB = button('Open', () => openFile(), { small: true, icon: 'ExternalLink' });
    const copyT = button('Copy the page\'s text', async () => { const t = await call<string>('text', cur.id, cur.page); await copy(t); toast('The page\'s text is copied.', 'ok'); }, { small: true, variant: 'ghost', icon: 'Copy' });
    twoPart(copyT, 'Copy', ' the page\'s text');
    const closeB = button('Close', () => dlg.close(), { small: true, variant: 'ghost', icon: 'X' });
    const scroller = h('div', { class: 'lb-vscroll', tabindex: '0', 'aria-label': 'The page, with the words found marked' }, canvas);
    const dlg = h('dialog', { class: 'lb-view', 'aria-label': 'A page of the library' },
      h('div', { class: 'lb-vhead' }, title, closeB),
      h('div', { class: 'lb-vbar row' }, prevR, nextR, h('span', { class: 'lb-vsep' }), prevP, nextP, h('span', { class: 'lb-vsep' }), zoomOut, zoomIn, h('span', { class: 'lb-vsep' }), openB, copyT),
      info, scroller) as HTMLDialogElement;
    view?.remove();
    view = dlg;
    dlg.addEventListener('close', () => { dlg.remove(); if (view === dlg) view = null; });
    dlg.addEventListener('keydown', (e) => {
      if ((e.target as HTMLElement).closest('input, textarea')) return;
      if (e.key === 'ArrowLeft') { e.preventDefault(); go(cur.id, cur.page - 1); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); go(cur.id, cur.page + 1); }
      else if (e.key === 'n' || e.key === 'N' || e.altKey && e.key === 'ArrowDown') { e.preventDefault(); stepResult(1); }
      else if (e.key === 'p' || e.key === 'P' || e.altKey && e.key === 'ArrowUp') { e.preventDefault(); stepResult(-1); }
      else if (e.key === '+' || e.key === '=') { e.preventDefault(); void zoomTo(zoomAt + 1); }
      else if (e.key === '-' || e.key === '−') { e.preventDefault(); void zoomTo(zoomAt - 1); }
      else if (e.key === '0' && !e.ctrlKey && !e.metaKey) { e.preventDefault(); void zoomTo(0); }
    });
    document.body.append(dlg);
    dlg.showModal();
    function stepResult(d: number) {
      const o = order();
      if (!o.length) return;
      let k = o.findIndex(([f, p]) => f === cur.id && p === cur.page);
      if (k < 0) k = d > 0 ? -1 : 0;
      const [f, p] = o[(k + d + o.length) % o.length];
      go(f, p);
    }
    /** zoomed in or out about the middle of what is in view */
    async function zoomTo(i: number) {
      i = Math.max(0, Math.min(ZOOMS.length - 1, i));
      if (i === zoomAt) return;
      const cw = canvas.offsetWidth || 1, ch = canvas.offsetHeight || 1;
      const keep = { x: (scroller.scrollLeft + scroller.clientWidth / 2 - canvas.offsetLeft) / cw, y: (scroller.scrollTop + scroller.clientHeight / 2 - canvas.offsetTop) / ch };
      zoomAt = i;
      await go(cur.id, cur.page, keep);
    }
    async function go(id2: number, page2: number, keep?: { x: number; y: number }) {
      const r2 = recs.get(id2);
      if (!r2 || page2 < 0 || page2 >= r2.pages) return;
      cur = { id: id2, page: page2 };
      const my = ++n;
      const o = order(), k = o.findIndex(([f, p]) => f === id2 && p === page2);
      title.replaceChildren(h('strong', null, r2.name), h('span', { class: 'small muted' }, ` · ${where(r2, page2)}`));
      const zoomWords = ZOOMS[zoomAt] !== 1 ? ` · ${Math.round(ZOOMS[zoomAt] * 100)} %` : '';
      info.textContent = (k >= 0 ? `Result ${k + 1} of ${o.length}` : 'No word of the search on this page.') + zoomWords;
      off(prevP, page2 <= 0); off(nextP, page2 >= r2.pages - 1);
      off(prevR, !o.length); off(nextR, !o.length);
      off(zoomOut, zoomAt <= 0); off(zoomIn, zoomAt >= ZOOMS.length - 1);
      const book = /EPUB|MOBI|FictionBook|text|web page/.test(r2.format || '');
      if (r2.format === 'PDF') twoPart(openB, phone ? 'Share the PDF' : 'Open the PDF', phone ? '' : ' at this page');
      else if (book) twoPart(openB, 'Open', ' in the EPUB Reader');
      else twoPart(openB, 'Share the file', '');
      openB.hidden = !phone && r2.format !== 'PDF' && !book;
      // the page as wide as the window, times the zoom (the worker keeps the picture within what a phone's canvas holds)
      const cssW = Math.min(980, scroller.clientWidth - 16 || 600) * ZOOMS[zoomAt], dpr = Math.min(2, window.devicePixelRatio || 1);
      let pic;
      try { pic = await call('draw', id2, page2, Math.min(4096, Math.round(cssW * dpr)), answer?.match); }
      catch (e) { if (my === n) info.textContent = `The page could not be drawn: ${errMsg(e)}`; return; }
      if (my !== n || !dlg.open) return;
      paint(canvas, pic, Math.round(cssW));
      dlg.dataset.page = `${id2}:${page2}`;
      dlg.dataset.zoom = String(ZOOMS[zoomAt]);
      const css = cssW / pic.w, first = pic.marks[0];
      if (keep) {
        scroller.scrollLeft = keep.x * canvas.offsetWidth + canvas.offsetLeft - scroller.clientWidth / 2;
        scroller.scrollTop = keep.y * canvas.offsetHeight + canvas.offsetTop - scroller.clientHeight / 2;
      } else if (first) {
        scroller.scrollTop = Math.max(0, first[1] * css - scroller.clientHeight / 3);
        scroller.scrollLeft = Math.max(0, first[0] * css - scroller.clientWidth / 4);
      } else { scroller.scrollTop = 0; scroller.scrollLeft = 0; }
      if (k >= 0) info.textContent = `Result ${k + 1} of ${o.length}${pic.marks.length ? ` · ${plural(pic.marks.length, 'place')} marked` : ''}${zoomWords}`;
    }
    async function openFile() {
      const r2 = recs.get(cur.id);
      if (!r2) return;
      if (r2.format === 'PDF' && !phone) {
        const u = URL.createObjectURL(r2.file);
        blobUrls.add(u);
        window.open(`${u}#page=${cur.page + 1}`, '_blank', 'noopener');
        return;
      }
      if (/EPUB|MOBI|FictionBook|text|web page/.test(r2.format || '')) {
        let at: { anchor: string; share: number } | undefined;
        try { at = await call('place', cur.id, cur.page); } catch { at = undefined; }
        const token = offer({ file: r2.file, at });
        const win = window.open(`${location.pathname}#/ebook?take=${token}`, '_blank');
        if (!win) toast('The browser did not open a new tab: allow pop-ups for this site, or open the book in the EPUB Reader yourself.', 'err', 6000);
        return;
      }
      if (phone) await shareOrDownload(r2.file, r2.name); else downloadBlob(r2.file, r2.name);
    }
    await go(id, page);
    scroller.focus({ preventScroll: true });
  }

  function copyList() {
    const a = answer;
    if (!a) return;
    const lines: string[] = [];
    for (const g of a.files) {
      const r = recs.get(g.file);
      if (!r) continue;
      lines.push(r.path);
      for (const p of [...g.best].sort((x, y) => x - y)) {
        const s = a.snips[rowOf(g.file, p)];
        lines.push(`  ${where(r, p)}${s ? `: ${snippetParts(s).map(([t]) => t).join('')}` : ''}`);
      }
      if (g.pages.length > g.best.length) lines.push(`  … ${plural(g.pages.length, 'page')} in all: ${g.pages.map((p) => (r.flow ? p + 1 : r.labels?.[p] ?? p + 1)).join(', ')}`);
    }
    void copy(lines.join('\n')).then(() => toast('The list is copied.', 'ok'));
  }
}
