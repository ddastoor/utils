// Backup Checker (PC): the original folder and its copy (an external disk, a pen drive, a network share mounted on the PC)
// compared file by file — missing from the copy, extra in it, changed (size and date; the contents by BLAKE3 when asked),
// moved (found by its contents), names the other system cannot hold — with a report to save (.txt, .csv). Only names, sizes
// and dates are read unless the contents are compared; nothing is ever written to either folder. The folders are read by
// src/lib/folderscan.ts, compared by devcore-backup.wasm (wasm/devcore/src/backup.rs), hashed in the hash worker.
import './backup.css';
import { h, button, card, note, errMsg, clear, fmtBytes, ic, toggle, downloadBlob, type Child } from '../ui';
import { onLeave } from '../lifecycle';
import { devcore } from '../wasm/devcore';
import { isWindows } from '../platform';
import { plural, hexBytes, fileStem } from '../lib/spacemap';
import { folderPicker } from '../lib/folderwalk';
import { newScan, walkHandles, walkEntries, walkFiles, inputName, fileOf, dropped, scanNotes, reScan, type Scan, type How } from '../lib/folderscan';
import { hashData, stopHashing, Stopped } from '../lib/hash-client';
import { backupEngine, verdictText, reportText, reportCsv, relFile, relFolder, when, spanText, detail, PROBLEMS, EQUAL, DIFFER, UNREAD, type BackupEngine, type Summary, type Cat } from '../lib/backup';

const PAGE = 200;
const SEP = isWindows ? '\\' : '/';
type Side = 'a' | 'b';
interface Slot {
  side: Side; title: string;
  scan: Scan | null; handle: any; reading: boolean;
  last: { how: How; name: string; walk: (sc: Scan) => Promise<void>; handle: any } | null;
  status: HTMLElement; info: HTMLElement; stopB: HTMLButtonElement; againB: HTMLButtonElement; pickB: ReturnType<typeof button>; drop: HTMLElement; input: HTMLInputElement;
}

export function mount(root: HTMLElement) {
  let alive = true;
  let eng: BackupEngine | null = null, sum: Summary | null = null;
  let contents: 'none' | 'date' | 'all' = 'none';
  let A: Scan | null = null, B: Scan | null = null; // what is compared (a side pruned or moved a level down, when it had to be)
  const notesOf = { a: [] as string[], b: [] as string[] };
  const told: string[] = []; // what the answer says of a folder left out or a comparison made one level down
  let busy = false; // comparing the contents
  let at = new Date();
  let clockOn = true;

  // ---------------------------------------------------------------- the two folders
  const makeSlot = (side: Side, title: string, hint: string): Slot => {
    const input = h('input', { type: 'file', multiple: true, hidden: true }) as HTMLInputElement;
    input.setAttribute('webkitdirectory', '');
    const slot = {} as Slot;
    input.addEventListener('change', () => { const fs = [...(input.files || [])]; input.value = ''; if (fs.length) read(slot, 'files', inputName(fs), (sc) => walkFiles(fs, sc), null); });
    const drop = h('div', { class: 'drop bk-drop', tabindex: '0', role: 'button' },
      ic(side === 'a' ? 'FolderOpen' : 'HardDrive', 'drop-ic'),
      h('div', { class: 'drop-text' }, h('strong', null, side === 'a' ? 'Choose the original folder, or drop it here' : 'Choose the copy, or drop it here'),
        h('span', { class: 'drop-hint' }, hint)));
    drop.addEventListener('click', () => choose(slot));
    drop.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(slot); } });
    drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
    drop.addEventListener('dragleave', () => drop.classList.remove('over'));
    drop.addEventListener('drop', (e) => { drop.classList.remove('over'); onDrop(e, slot); });
    const pickB = button(side === 'a' ? 'Choose the original' : 'Choose the copy', () => choose(slot), { icon: 'FolderOpen', small: true });
    const stopB = button('Stop', () => { if (slot.scan) slot.scan.stopped = true; }, { small: true, variant: 'ghost', icon: 'Square', title: 'Stop reading this folder' });
    const againB = button('Read it again', () => again(slot), { small: true, variant: 'ghost', icon: 'RefreshCw', title: 'Read the folder again — after copying what was missing' });
    stopB.hidden = againB.hidden = true;
    Object.assign(slot, { side, title, scan: null, handle: null, reading: false, last: null, status: h('p', { class: 'bk-status', role: 'status' }), info: h('p', { class: 'bk-info' }), stopB, againB, pickB, drop, input });
    return slot;
  };
  const sa = makeSlot('a', 'The original', 'The folder as it is now — Documents, Photos, a project'), sb = makeSlot('b', 'The copy', 'Its copy on an external drive, a pen drive or a network share');
  const slotBox = (s: Slot) => h('section', { class: 'bk-slot', 'aria-label': s.title },
    h('h3', { class: 'bk-slot-title' }, s.title), s.drop, s.info, s.status, h('div', { class: 'row bk-slot-row' }, s.pickB, s.stopB, s.againB), s.input);
  const clockT = toggle('Allow for a drive that keeps local time (FAT32 and exFAT pen drives: an hour apart across daylight saving, or a time zone apart when read on another system)', true, (v) => { clockOn = v; if (eng && sum) compareNow(); });
  const pickCard = card('The two folders', h('div', { class: 'stack' },
    h('p', null, 'Check a backup: choose the original folder and its copy — on an external disk, a pen drive or a network share. Every file is compared: what the copy lacks, what it has besides, what changed, what was moved, and the names Windows or Linux cannot hold.'),
    note(h('span', null, 'Only the names, sizes and dates of the files are read — what is inside them only when you ask for the contents to be compared. Nothing is ever written to either folder, stored or sent; the lists are forgotten when you leave this app.')),
    h('div', { class: 'bk-slots' }, slotBox(sa), slotBox(sb)),
    clockT,
    note(h('span', null, 'Two dates within 2 seconds are the same (FAT keeps two-second dates). Chrome and Edge do not let a page see a whole drive (C:\\, E:\\ or /) or system folders: choose the folder itself — the backup folder on the drive, not the drive.'), 'info')));

  // ---------------------------------------------------------------- the answer
  const verdict = h('p', { class: 'bk-verdict', role: 'status' });
  const table = h('table', { class: 'bk-table' });
  const hints = h('div', { class: 'stack' });
  const answerCard = card('The answer', h('div', { class: 'stack' }, verdict, table, hints));
  answerCard.hidden = true;

  // ---------------------------------------------------------------- the contents
  // not handing the run back to the button: its wrapper would enable the button again when the run ends (contentsButtons() decides)
  const dateB = button('Files whose dates differ', () => { void contentsRun('date'); }, { icon: 'FileSearch' });
  const allB = button('Every file', () => { void contentsRun('all'); }, { icon: 'Files' });
  const cStop = button('Stop', () => { cStopped = true; stopHashing(); }, { variant: 'ghost', icon: 'Square' });
  cStop.hidden = true;
  const cBar = h('progress', { class: 'bk-bar', max: 1, value: 0, hidden: true, 'aria-label': 'Contents compared' }) as HTMLProgressElement;
  const cStatus = h('p', { class: 'bk-status', role: 'status' });
  const contentsCard = card('Compare the contents', h('div', { class: 'stack' },
    h('p', null, 'The same name, size and date say a file was copied; only its contents prove it. Both copies of each file are read and compared by their BLAKE3 fingerprints (256 bits) — slow on a large folder, as every byte is read from both drives. Files missing from one side and extra on the other that share a size are read too: those with the same contents were moved.'),
    h('div', { class: 'row bk-cbtns' }, dateB, allB, cStop), cBar, cStatus));
  contentsCard.hidden = true;
  let cStopped = false;

  // ---------------------------------------------------------------- the lists
  const lists = h('div', { class: 'stack bk-lists' });
  const listsCard = card('What differs', lists);
  listsCard.hidden = true;

  // ---------------------------------------------------------------- the report
  const txtB = button('Save the report (.txt)', () => saveReport('txt'), { variant: 'primary', icon: 'FileText' });
  const csvB = button('Save the list (.csv)', () => saveReport('csv'), { icon: 'Sheet' });
  const reportCard = card('Save the report', h('div', { class: 'stack' },
    h('p', null, 'The report names the two folders, the answer and every difference — a folder the copy lacks as one line. The list has one difference a row (every missing file, also inside a missing folder), for a spreadsheet.'),
    h('div', { class: 'row' }, txtB, csvB)));
  reportCard.hidden = true;

  root.append(pickCard, answerCard, contentsCard, listsCard, reportCard);
  root.addEventListener('dragover', (e) => { if ([...(e.dataTransfer?.types || [])].includes('Files')) e.preventDefault(); });
  root.addEventListener('drop', (e) => {
    if ((e.target as HTMLElement).closest?.('.bk-drop')) return;
    const free = !sa.scan && !sa.reading ? sa : !sb.scan && !sb.reading ? sb : null;
    if (free) onDrop(e, free);
    else { e.preventDefault(); say(sb, 'Drop a folder on “The original” or on “The copy”.', 'warn'); }
  });

  const say = (s: Slot, t: string, kind?: 'warn' | 'err') => { s.status.textContent = t; s.status.dataset.kind = kind || ''; };

  // ---------------------------------------------------------------- reading
  async function choose(s: Slot) {
    if (s.reading || busy) return;
    const pick = folderPicker();
    if (!pick) { s.input.click(); return; }
    let dir: any;
    try { dir = await pick({ mode: 'read', id: `superutils-backup-${s.side}` }); }
    catch (err: any) { if (err?.name !== 'AbortError') say(s, `That folder cannot be opened: ${errMsg(err)} — Chrome keeps pages out of a whole drive, your home folder itself and system folders; choose a folder inside them.`, 'err'); return; }
    if (!alive) return;
    read(s, 'handle', dir.name, (sc) => walkHandles([dir], sc), dir);
  }
  function onDrop(e: DragEvent, s: Slot) {
    const got = dropped(e);
    if (!got) return;
    e.preventDefault(); e.stopPropagation();
    if (s.reading || busy) return;
    if (got.handles) {
      got.handles.then((hs) => {
        if (!hs.length || !alive) return;
        const dir = hs.length === 1 && hs[0].kind === 'directory' ? hs[0] : null;
        read(s, 'handle', dir ? dir.name : 'Dropped', (sc) => walkHandles(hs, sc), dir);
      }, (err) => say(s, `What was dropped cannot be read: ${errMsg(err)}`, 'err'));
      return;
    }
    const entries = got.entries!;
    read(s, 'entry', entries.length === 1 && entries[0].isDirectory ? entries[0].name : 'Dropped', (sc) => walkEntries(entries, sc), null);
  }
  function again(s: Slot) {
    if (!s.last || s.reading || busy) return;
    if (s.last.how === 'files') { s.input.click(); return; } // the input's files are as they were when chosen: choose the folder again
    read(s, s.last.how, s.last.name, s.last.walk, s.last.handle);
  }
  async function read(s: Slot, how: How, name: string, walk: (sc: Scan) => Promise<void>, handle: any) {
    s.last = { how, name, walk, handle };
    if (s.scan) s.scan.dead = s.scan.stopped = true;
    const sc = newScan(how, name);
    s.scan = sc; s.handle = handle; s.reading = true;
    resetAnswer();
    s.stopB.hidden = false; s.againB.hidden = true; s.pickB.disabled = true; s.info.textContent = '';
    const progress = () => {
      if (s.scan !== sc || !alive) return;
      const L = sc.list;
      say(s, `Reading ${name}… ${plural(L.n, 'file')} · ${fmtBytes(L.bytes)} · ${plural(Math.max(0, L.nf - 1), 'folder')} · ${((performance.now() - sc.t0) / 1000) | 0} s`);
    };
    progress();
    const t = window.setInterval(progress, 250);
    try { await walk(sc); }
    catch (err) { if (s.scan === sc && alive) say(s, `${name} could not be read: ${errMsg(err)}`, 'err'); }
    window.clearInterval(t);
    if (s.scan !== sc || !alive) return;
    sc.ms = performance.now() - sc.t0;
    s.reading = false; s.stopB.hidden = true; s.pickB.disabled = false; s.againB.hidden = false;
    s.pickB.setLabel(s.side === 'a' ? 'Choose another original' : 'Choose another copy');
    const L = sc.list;
    s.info.replaceChildren(h('strong', null, name), ` — ${plural(L.n, 'file')} · ${fmtBytes(L.bytes)} · ${plural(Math.max(0, L.nf - 1), 'folder')}`);
    const words = [`${sc.stopped && !sc.capped ? 'Stopped: read' : 'Read'} in ${(sc.ms / 1000).toFixed(sc.ms < 10000 ? 1 : 0)} s.`];
    if (sc.stopped && !sc.capped) words.push('Only what was read is compared — read it again to compare all of it.');
    words.push(...scanNotes(sc));
    say(s, words.join(' '), sc.unreadFolders.length || sc.unreadFiles || sc.capped || sc.stopped ? 'warn' : undefined);
    if (sa.scan && sb.scan && !sa.reading && !sb.reading) compareNow(true);
  }

  // ---------------------------------------------------------------- comparing
  function resetAnswer() {
    sum = null; contents = 'none'; A = B = null; shownOf.clear();
    answerCard.hidden = contentsCard.hidden = listsCard.hidden = reportCard.hidden = true;
    clear(lists); clear(hints); clear(table); verdict.textContent = ''; cStatus.textContent = ''; cBar.hidden = true;
  }
  /** Where one folder is inside the other (File System Access tells): the names of the way. */
  async function relation(): Promise<{ kind: 'same' | 'bInA' | 'aInB'; path: string[] } | null> {
    const x = sa.handle, y = sb.handle;
    if (!x || !y || typeof x.isSameEntry !== 'function') return null;
    try {
      if (await x.isSameEntry(y)) return { kind: 'same', path: [] };
      const p = typeof x.resolve === 'function' ? await x.resolve(y) : null;
      if (p) return { kind: 'bInA', path: p };
      const q = typeof y.resolve === 'function' ? await y.resolve(x) : null;
      if (q) return { kind: 'aInB', path: q };
    } catch { /* a handle that cannot say: compared as they are */ }
    return null;
  }
  const folderAt = (sc: Scan, path: string[]) => {
    const L = sc.list;
    let f = 0;
    for (const nm of path) {
      let g = -1;
      for (let k = f + 1; k < L.nf; k++) if (L.fParent[k] === f && L.fName[k] === nm) { g = k; break; }
      if (g < 0) return -1;
      f = g;
    }
    return f;
  };
  async function compareNow(fresh = false) {
    if (!sa.scan || !sb.scan) return;
    if (fresh) {
      notesOf.a = []; notesOf.b = []; told.length = 0;
      A = sa.scan; B = sb.scan;
      const rel = await relation();
      if (!alive) return;
      if (rel?.kind === 'same') { resetAnswer(); say(sb, 'This is the same folder as the original — choose its copy.', 'err'); return; }
      if (rel?.kind === 'bInA') {
        const f = folderAt(A, rel.path);
        if (f > 0) { A = reScan(A, 0, f); notesOf.a.push(`the copy is inside it (${relFolder(sa.scan.list, f, SEP)}) and was left out of it`); told.push(`The copy is inside the original (${relFolder(sa.scan.list, f, SEP)}): it was left out of the original for the comparison.`); }
      } else if (rel?.kind === 'aInB') {
        const f = folderAt(B, rel.path);
        if (f > 0) { B = reScan(B, 0, f); notesOf.b.push(`the original is inside it (${relFolder(sb.scan.list, f, SEP)}) and was left out of it`); told.push(`The original is inside the copy (${relFolder(sb.scan.list, f, SEP)}): it was left out of the copy for the comparison.`); }
      }
      for (const [s, n] of [[sa, notesOf.a], [sb, notesOf.b]] as const) n.push(...scanNotes(s.scan!).map((t) => t.replace(/\.$/, '')), ...(s.scan!.stopped && !s.scan!.capped ? ['only part of it was read (stopped)'] : []));
    }
    if (!A || !B) return;
    try {
      eng = backupEngine(await devcore('backup'));
      if (!alive) return;
      if (fresh || !sum) { eng.load(A.list, B.list); contents = 'none'; }
      sum = eng.compare({ clock: clockOn });
      at = new Date();
    } catch (err) { if (alive) { verdict.textContent = `The folders could not be compared: ${errMsg(err)} — check the connection and press “Read it again”.`; answerCard.hidden = false; } return; }
    show();
  }

  // ---------------------------------------------------------------- showing the answer
  const sectionOpen = new Set<string>(['missing']);
  const shownOf = new Map<string, number>(); // rows shown of each list
  function show() {
    if (!sum || !eng || !A || !B) return;
    const s = sum;
    answerCard.hidden = contentsCard.hidden = reportCard.hidden = false;
    const v = verdictText(s, contents);
    verdict.replaceChildren(ic(v.ok ? 'CircleCheck' : 'TriangleAlert'), h('span', null, v.text));
    verdict.dataset.ok = v.ok ? '1' : '0';
    const rows: Array<[string, string, string, number]> = [
      ['same', 'The same', `${plural(s.same, 'file')} · ${fmtBytes(s.sameBytes)}`, 0],
      ['missing', 'Missing from the copy', `${plural(s.missing.n, 'file')} · ${fmtBytes(s.missing.bytes)}${s.missing.folders ? ` · ${plural(s.missing.folders, 'whole folder')}` : ''}`, s.missing.n + s.missing.folders],
      ['changed', 'Changed', s.changed.n ? `${plural(s.changed.n, 'file')} (another size: ${s.changed.size.toLocaleString('en-GB')}, other contents: ${s.changed.contents.toLocaleString('en-GB')})` : 'none', s.changed.n],
      ['date', 'Another date only', s.date.n ? `${plural(s.date.n, 'file')} of the same size (newer in the original: ${s.date.newerA.toLocaleString('en-GB')}, in the copy: ${s.date.newerB.toLocaleString('en-GB')})` : 'none', s.date.n],
      ['extra', 'Extra in the copy', `${plural(s.extra.n, 'file')} · ${fmtBytes(s.extra.bytes)}${s.extra.folders ? ` · ${plural(s.extra.folders, 'whole folder')}` : ''}`, s.extra.n + s.extra.folders],
      ['moved', 'Moved in the copy', s.moved.n ? `${plural(s.moved.n, 'file')} · ${fmtBytes(s.moved.bytes)}` : s.maybe ? `${plural(s.maybe, 'file')} may have moved — compare the contents to know` : 'none', s.moved.n + s.maybe],
      ['renamed', 'Names written otherwise', s.renamed.files + s.renamed.folders ? `${plural(s.renamed.files + s.renamed.folders, 'name')} (another case or Unicode form)` : 'none', s.renamed.files + s.renamed.folders],
      ['problems', 'Names Windows or Linux cannot hold', s.problems.items ? plural(s.problems.items, 'name') : 'none', s.problems.items],
    ];
    if (s.clock.n) rows.push(['clock', 'Off by the drive’s clock', `${plural(s.clock.n, 'file')} — ${s.clock.shift ? `the copy’s dates ${spanText(s.clock.shift)} ${s.clock.shift > 0 ? 'ahead' : 'behind'}` : 'an hour apart (daylight saving)'}: counted as the same`, s.clock.n]);
    if (s.dateSame) rows.push(['datesame', 'The same contents, another date', plural(s.dateSame, 'file'), s.dateSame]);
    if (s.checked.unread) rows.push(['unread', 'Not read', `${plural(s.checked.unread, 'file')} whose contents could not be compared`, s.checked.unread]);
    clear(table);
    table.append(h('tbody', null, ...rows.map(([key, label, text, n]) => h('tr', { 'data-key': key, class: n && key !== 'same' ? 'bk-row-on' : '' },
      h('th', { scope: 'row' }, n && key !== 'same' ? h('a', { href: `#bk-${key}`, onclick: (e: Event) => { e.preventDefault(); openSection(key); } }, label) : label),
      h('td', null, text)))));
    clear(hints);
    for (const t of told) hints.append(note(t, 'info'));
    if (s.a.files && s.same + s.changed.n + s.date.n === 0) {
      const down = (from: Scan, to: Scan) => { const L = to.list; for (let k = 1; k < L.nf; k++) if (L.fParent[k] === 0 && fold(L.fName[k]) === fold(from.list.fName[0])) return k; return -1; };
      const gb = down(A, B), ga = down(B, A);
      if (gb > 0) hints.append(note(h('span', null, `Nothing matched — the copy holds a folder “${B.list.fName[gb]}”: is that the copy? `, button(`Compare with ${B.list.fName[0]}${SEP}${B.list.fName[gb]}`, () => { const from = `${B!.list.fName[0]}${SEP}${B!.list.fName[gb]}`; B = reScan(B!, gb); notesOf.b.push(`compared from its folder ${B.name}`); told.push(`The copy is compared from its folder ${from}.`); sum = null; compareNow(); }, { small: true })), 'warn'));
      else if (ga > 0) hints.append(note(h('span', null, `Nothing matched — the original holds a folder “${A.list.fName[ga]}”: is the copy a copy of that? `, button(`Compare ${A.list.fName[0]}${SEP}${A.list.fName[ga]} with the copy`, () => { const from = `${A!.list.fName[0]}${SEP}${A!.list.fName[ga]}`; A = reScan(A!, ga); notesOf.a.push(`compared from its folder ${A.name}`); told.push(`The original is compared from its folder ${from}.`); sum = null; compareNow(); }, { small: true })), 'warn'));
      else hints.append(note('Nothing matched: no file of the original is in the copy under the same name and folder. Are these the original and its copy?', 'warn'));
    }
    if (s.date.n > 20 && s.date.newerB > s.date.n * 0.9 && contents === 'none') hints.append(note('Almost every file of another date is newer in the copy: the copy was probably made without keeping the dates (cp without -p, some sync apps). The sizes agree — compare the contents to be sure they are the same.', 'info'));
    if (s.missing.badName) hints.append(note(`${plural(s.missing.badName, 'missing file')} ${s.missing.badName === 1 ? 'has a name' : 'have names'} the copy’s system may not hold (or ${s.missing.badName === 1 ? 'is' : 'are'} in a folder that has one) — that may be why ${s.missing.badName === 1 ? 'it is' : 'they are'} missing. See “Names Windows or Linux cannot hold”.`, 'info'));
    if (s.changed.hidden) hints.append(note(`${plural(s.changed.hidden, 'file')} of the same size and date ${s.changed.hidden === 1 ? 'has' : 'have'} other contents: the copy may be damaged (a failing drive, a copy cut short). Copy ${s.changed.hidden === 1 ? 'it' : 'them'} again.`, 'warn'));
    contentsButtons();
    drawLists();
    listsCard.hidden = !rows.some((r) => r[3] && r[0] !== 'same');
  }
  const fold = (x: string) => x.normalize('NFC').toUpperCase();

  function contentsButtons() {
    if (!eng) return;
    const wd = eng.work('date'), wa = eng.work('all');
    const n = (w: ReturnType<BackupEngine['work']>) => w.pairs.length / 2 + w.candA.length + w.candB.length;
    const done = !!sum && sum.checked.equal + sum.checked.differ + sum.checked.unread > 0;
    dateB.setLabel(n(wd) ? `Files whose dates differ (${plural(n(wd), 'file')}, ${fmtBytes(wd.bytes)})` : 'Files whose dates differ — none to compare');
    allB.setLabel(n(wa) ? `Every file (${plural(n(wa), 'file')}, ${fmtBytes(wa.bytes)})` : `Every file — ${done ? 'all compared' : 'none to compare'}`);
    dateB.disabled = busy || n(wd) === 0; allB.disabled = busy || n(wa) === 0;
  }

  // ---------------------------------------------------------------- the lists
  const SECTIONS: Array<{ key: Cat; title: string; n: (s: Summary) => number; empty?: string }> = [
    { key: 'missing', title: 'Missing from the copy', n: (s) => s.missing.n + s.missing.folders },
    { key: 'changed', title: 'Changed', n: (s) => s.changed.n },
    { key: 'date', title: 'Another date only (the same size)', n: (s) => s.date.n },
    { key: 'extra', title: 'Extra in the copy', n: (s) => s.extra.n + s.extra.folders },
    { key: 'moved', title: 'Moved in the copy (the same contents elsewhere)', n: (s) => s.moved.n },
    { key: 'maybe', title: 'Maybe moved (the same name and size elsewhere)', n: (s) => s.maybe },
    { key: 'renamed', title: 'Names written otherwise in the copy', n: (s) => s.renamed.files + s.renamed.folders },
    { key: 'problems', title: 'Names Windows or Linux cannot hold', n: (s) => s.problems.items },
    { key: 'datesame', title: 'The same contents, another date', n: (s) => s.dateSame },
    { key: 'clock', title: 'Off by the drive’s clock (counted as the same)', n: (s) => s.clock.n },
    { key: 'unread', title: 'Not read (the contents could not be compared)', n: (s) => s.checked.unread },
  ];
  function drawLists() {
    clear(lists);
    if (!sum || !eng) return;
    for (const sec of SECTIONS) {
      if (!sec.n(sum)) continue;
      const n = eng.list(sec.key, 0, 0).total; // the list's own rows (a missing folder is one row, however many files it holds)
      const body = h('ul', { class: 'bk-list' });
      const more = button('Show more', () => fill(), { small: true, variant: 'ghost' });
      const det = h('details', { class: 'bk-sec', id: `bk-${sec.key}`, open: sectionOpen.has(sec.key) || undefined },
        h('summary', null, h('span', { class: 'bk-sec-title' }, sec.title), h('span', { class: 'bk-count' }, n.toLocaleString('en-GB'))), body, more) as HTMLDetailsElement;
      let shown = 0, total = 0;
      const fill = (count = PAGE) => {
        const p = eng!.list(sec.key, shown, count);
        total = p.total;
        for (const it of p.items) body.append(row(sec.key, it));
        shown += p.items.length;
        shownOf.set(sec.key, shown);
        more.hidden = shown >= total;
        more.setLabel(`Show ${Math.min(PAGE, total - shown).toLocaleString('en-GB')} more of ${(total - shown).toLocaleString('en-GB')}`);
      };
      if (det.open) fill(Math.max(PAGE, shownOf.get(sec.key) || 0)); // drawn again (the contents being compared): as many rows as were shown
      det.addEventListener('toggle', () => { if (det.open) { sectionOpen.add(sec.key); if (!shown) fill(); } else sectionOpen.delete(sec.key); });
      lists.append(det);
    }
  }
  function openSection(key: string) {
    // "Moved in the copy" leads to the files that may have moved while none is proven by its contents
    const det = lists.querySelector<HTMLDetailsElement>(`#bk-${key}`) || (key === 'moved' ? lists.querySelector<HTMLDetailsElement>('#bk-maybe') : null);
    if (!det) return;
    det.open = true;
    det.scrollIntoView({ block: 'start' });
    det.querySelector('summary')?.focus({ preventScroll: true });
  }
  const pa = (i: number) => relFile(A!.list, i, SEP), pb = (j: number) => relFile(B!.list, j, SEP);
  const fa = (f: number) => relFolder(A!.list, f, SEP) + SEP, fb = (g: number) => relFolder(B!.list, g, SEP) + SEP;
  const metaA = (i: number) => `${fmtBytes(A!.list.size[i])} · ${when(A!.list.mtime[i])}`, metaB = (j: number) => `${fmtBytes(B!.list.size[j])} · ${when(B!.list.mtime[j])}`;
  const probWords = (m: number) => PROBLEMS.filter((_, k) => m & (1 << k)).map((p) => p.title).join('; ');
  const li = (path: string, ...rest: Child[]) => h('li', null, h('span', { class: 'bk-path' }, path), ...rest.filter((x) => x !== '' && x != null && x !== false).map((x) => (typeof x === 'string' ? h('span', { class: 'bk-meta' }, x) : x)));
  function row(cat: Cat, it: any[]): HTMLElement {
    switch (cat) {
      case 'missing': return it[0]
        ? li(fa(it[1]), `The whole folder: ${plural(it[2], 'file')} · ${fmtBytes(it[3])}${it[4] ? ` (${it[4]} of them found elsewhere in the copy)` : ''}`, it[5] ? h('span', { class: 'bk-flag' }, probWords(it[5])) : '')
        : li(pa(it[1]), metaA(it[1]), it[2] >= 0 ? h('span', { class: 'bk-meta' }, `A file of this name and size is in the copy at ${pb(it[2])}`) : '', it[3] ? h('span', { class: 'bk-flag' }, probWords(it[3])) : '');
      case 'extra': return it[0]
        ? li(fb(it[1]), `The whole folder: ${plural(it[2], 'file')} · ${fmtBytes(it[3])}${it[4] ? ` (${it[4]} of them found in the original elsewhere)` : ''}`)
        : li(pb(it[1]), metaB(it[1]), it[2] >= 0 ? h('span', { class: 'bk-meta' }, `A file of this name and size is in the original at ${pa(it[2])}`) : '');
      case 'changed': return li(pa(it[0]), `${it[2] === 1 ? 'Another size' : 'Other contents'}${it[3] > 0 ? ', newer in the original' : it[3] < 0 ? ', newer in the copy' : ''}`, `Original: ${metaA(it[0])}`, `Copy: ${metaB(it[1])}`);
      case 'date': return li(pa(it[0]), it[2] > 0 ? 'Newer in the original' : 'Newer in the copy', `Original: ${when(A!.list.mtime[it[0]])}`, `Copy: ${when(B!.list.mtime[it[1]])}`);
      case 'datesame': case 'clock': return li(pa(it[0]), `Original: ${when(A!.list.mtime[it[0]])}`, `Copy: ${when(B!.list.mtime[it[1]])}`);
      case 'unread': return li(pa(it[0]), metaA(it[0]));
      case 'moved': case 'maybe': return li(pa(it[0]), `In the copy at ${pb(it[1])}`, metaA(it[0]));
      case 'renamed': return it[0] ? li(fa(it[1]), `In the copy: ${fb(it[2])}`) : li(pa(it[1]), `In the copy: ${pb(it[2])}`);
      case 'problems': return li(it[1] ? fa(it[2]) : pa(it[2]), h('span', { class: 'bk-flag' }, `${PROBLEMS[it[0]].title}${detail(it[0], it[3])}`), h('span', { class: 'bk-meta' }, PROBLEMS[it[0]].why));
      default: return h('li', null, JSON.stringify(it));
    }
  }

  // ---------------------------------------------------------------- the contents compared
  async function contentsRun(mode: 'date' | 'all') {
    if (!eng || !A || !B || busy) return;
    const e = eng, sA = A, sB = B, w = e.work(mode);
    const jobs: Array<() => Promise<void>> = [];
    const verdicts: Array<[number, number]> = [], moveRows: Array<[number, number, Uint8Array]> = [];
    let doneBytes = 0, doneFiles = 0, changedSince = 0;
    const files = w.pairs.length + w.candA.length + w.candB.length;
    const hash = async (sc: Scan, i: number) => {
      const f = await fileOf(sc, i);
      if (f.size !== sc.list.size[i]) { changedSince++; throw new Error('changed since it was read'); }
      const r = await hashData(f, ['BLAKE3']);
      doneBytes += f.size; doneFiles++;
      return r.BLAKE3;
    };
    for (let k = 0; k < w.pairs.length; k += 2) {
      const i = w.pairs[k], j = w.pairs[k + 1];
      jobs.push(async () => {
        try { const x = await hash(sA, i), y = await hash(sB, j); verdicts.push([i, x === y ? EQUAL : DIFFER]); }
        catch (err) { if (!(err instanceof Stopped) && !cStopped) verdicts.push([i, UNREAD]); }
      });
    }
    for (const i of w.candA) jobs.push(async () => { try { moveRows.push([0, i, hexBytes(await hash(sA, i))]); } catch { /* not compared */ } });
    for (const j of w.candB) jobs.push(async () => { try { moveRows.push([1, j, hexBytes(await hash(sB, j))]); } catch { /* not compared */ } });
    busy = true; cStopped = false;
    cStop.hidden = false; cBar.hidden = false; cBar.value = 0; dateB.disabled = allB.disabled = true;
    sa.pickB.disabled = sb.pickB.disabled = sa.againB.disabled = sb.againB.disabled = true;
    const t0 = performance.now();
    const progress = () => {
      cBar.value = Math.min(1, doneBytes / Math.max(1, w.bytes));
      const secs = (performance.now() - t0) / 1000, rate = doneBytes / Math.max(0.5, secs);
      const left = rate > 0 ? (w.bytes - doneBytes) / rate : 0;
      cStatus.textContent = `Reading both copies: ${plural(doneFiles, 'file')} of ${files.toLocaleString('en-GB')} · ${fmtBytes(doneBytes)} of ${fmtBytes(w.bytes)} · ${fmtBytes(rate)}/s${secs > 3 && left > 1 ? ` · about ${left < 90 ? `${Math.ceil(left)} s` : `${Math.ceil(left / 60)} min`} left` : ''}`;
    };
    progress();
    const t = window.setInterval(() => {
      progress();
      if (verdicts.length && alive) { sum = e.verdict(verdicts.splice(0)); show(); } // the answer grows as files are compared
    }, 1000);
    let k = 0;
    const next = async () => { while (k < jobs.length && !cStopped && alive) await jobs[k++](); };
    await Promise.all([next(), next(), next(), next()]);
    window.clearInterval(t);
    if (!alive || e !== eng) return;
    sum = e.verdict(verdicts.splice(0));
    if (moveRows.length) sum = e.moves(moveRows);
    const finished = !cStopped && k >= jobs.length;
    contents = finished ? mode : contents === 'none' ? 'none' : contents;
    busy = false;
    cStop.hidden = true; cBar.hidden = true;
    sa.pickB.disabled = sb.pickB.disabled = sa.againB.disabled = sb.againB.disabled = false;
    const c = sum.checked, secs = ((performance.now() - t0) / 1000).toFixed(1);
    cStatus.textContent = `${finished ? 'Compared' : 'Stopped: compared'} ${plural(c.equal + c.differ + c.unread, 'file')} (${fmtBytes(doneBytes)} read in ${secs} s): ${c.equal.toLocaleString('en-GB')} the same, ${c.differ.toLocaleString('en-GB')} with other contents${c.unread ? `, ${c.unread.toLocaleString('en-GB')} could not be read` : ''}${sum.moved.n ? `; ${plural(sum.moved.n, 'file')} found moved` : ''}.${changedSince ? ` ${plural(changedSince, 'file')} changed since the folders were read — read them again.` : ''}`;
    show();
  }

  // ---------------------------------------------------------------- the report
  function saveReport(kind: 'txt' | 'csv') {
    if (!eng || !sum || !A || !B) return;
    const info = {
      a: { name: A.name, list: A.list, notes: notesOf.a }, b: { name: B.name, list: B.list, notes: notesOf.b },
      at, contents, sep: SEP, options: `dates within 2 s are the same${clockOn ? '; a drive that keeps local time allowed for' : ''}; paths counted from a drive’s top`,
    };
    const stamp = `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, '0')}-${String(at.getDate()).padStart(2, '0')}`;
    const name = `backup-check-${fileStem(A.name)}-${stamp}`;
    if (kind === 'txt') downloadBlob(new Blob([reportText(eng, sum, info)], { type: 'text/plain;charset=utf-8' }), `${name}.txt`);
    else downloadBlob(new Blob([reportCsv(eng, info)], { type: 'text/csv;charset=utf-8' }), `${name}.csv`);
  }

  onLeave('backup-tab', () => {
    alive = false;
    for (const s of [sa, sb]) if (s.scan) s.scan.dead = s.scan.stopped = true;
    if (busy) { cStopped = true; stopHashing(); }
    eng = null; sum = null; A = B = null;
  });
}
