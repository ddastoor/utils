// Duplicate Photo Finder (potentials #20): photos chosen, dropped or a whole folder (a PC) — the same photo saved more than
// once found: the same file, the same picture saved again (resized, sent through a chat app, its colours changed, turned or
// mirrored) and, if asked, edited copies (cropped a little, something added or changed). Each photo decoded by the browser and
// hashed with Meta's PDQ in imgproc.wasm (several workers at once); each photo's nearest photos compared pixel by pixel;
// the groups shown with the photo to keep, the copies marked to remove, a side-by-side view with the parts that differ. On a
// PC, a folder chosen: the marked copies moved into a folder of their own (and back). Nothing is deleted, stored or sent.
import './dupphotos.css';
import { h, button, card, note, toast, errMsg, clear, ic, toggle, downloadBlob } from '../ui';
import { isMobile } from '../platform';
import { trackWorker, onLeave } from '../lifecycle';
import { droppedEntries, entryFiles, folderPicker, handleFiles, inputFiles, type Found } from '../lib/folderwalk';
import { hashData, stopHashing } from '../lib/hash-client';
import * as D from '../lib/dupphotos';
import { plural, fileStem } from '../lib/spacemap';
import { bytesText } from '../lib/backup';

interface Rec extends D.Photo {
  file: File; handle?: any; dir?: any;
  rep: number;            // the photo hashed for it: itself, or the first of its exact copies
  hashed: boolean;        // read and hashed (or a copy of one that was)
  failed: boolean;        // could not be read
  stand?: Blob;           // a stand-in the workers can decode (HEIC: a PNG of its square)
  hash?: Uint8Array;      // PDQ's eight hashes (256 bytes)
  thumb?: string;         // a blob: URL
  moved?: { from: any; name: string; to: any; now: string; handle: any };
}
type Phase = 'idle' | 'exact' | 'hash' | 'near' | 'check' | 'thumbs' | 'done';

const MAX = isMobile ? 3000 : 20000;

/** PDQ's notice, which its licence asks a binary to carry (wasm/imgproc/pdq.c holds the same text). */
const PDQ_LICENCE = `Copyright (c) 2017- Meta Platforms, Inc. and affiliates.

All rights reserved.

Redistribution and use in source and binary forms, with or without modification, are permitted provided that the following conditions are met:

* Redistributions of source code must retain the above copyright notice, this list of conditions and the following disclaimer.

* Redistributions in binary form must reproduce the above copyright notice, this list of conditions and the following disclaimer in the documentation and/or other materials provided with the distribution.

This software is provided by the copyright holders and contributors "as is" and any express or implied warranties, including, but not limited to, the implied warranties of merchantability and fitness for a particular purpose are disclaimed. In no event shall the copyright holder or contributors be liable for any direct, indirect, incidental, special, exemplary, or consequential damages (including, but not limited to, procurement of substitute goods or services; loss of use, data, or profits; or business interruption) however caused and on any theory of liability, whether in contract, strict liability, or tort (including negligence or otherwise) arising in any way out of the use of this software, even if advised of the possibility of such damage.`;
const licence = () => h('details', { class: 'dp-lic small' },
  h('summary', null, 'How photos are compared'),
  h('p', null, 'Each photo is squeezed to 320 × 320 and given a 256-bit fingerprint by PDQ, Meta’s perceptual hash (from its ThreatExchange project), here compiled to WebAssembly; photos whose fingerprints are near — also turned or mirrored — are then compared part by part. PDQ’s licence:'),
  h('pre', null, PDQ_LICENCE));
const MOVED_DIR = 'Duplicates';
const SHOWN = 30, THUMB = 256, BIG = 720;

export function mount(root: HTMLElement) {
  const phone = isMobile;
  let alive = true;
  let recs: Rec[] = [], links: D.Link[] = [], groups: D.Group[] = [];
  const keep = new Set<number>(), marked = new Set<number>(), touched = new Set<number>();
  let folder: any = null; // the folder chosen with the folder picker (its handle): the copies can be moved
  // stopRead: Stop while the photos are read — the photos read are compared; stopped: Stop while comparing — the copies found
  // so far are shown
  let phase: Phase = 'idle', stopRead = false, stopped = false, pendingAgain = false, run = 0, shown = SHOWN, filter: 'all' | D.Kind = 'all';
  let unchecked = 0; // pairs that look alike which could not be compared (said)
  let rough = 0;     // … the same picture at 320 × 320 whose finer look could not be had: shown as edited copies (said)
  let turns = true, edited = true;
  const urls = new Set<string>();

  // ---------------------------------------------------------------- the workers
  const W = Math.max(1, Math.min(phone ? 2 : 4, Math.floor((navigator.hardwareConcurrency || 4) / 2)));
  const pool: Array<{ w: Worker; pend: Map<number, { res: (v: any) => void; rej: (e: Error) => void }> } | null> = Array(W).fill(null);
  let rid = 0;
  const worker = (k: number) => {
    let p = pool[k];
    if (!p) {
      const pend = new Map<number, { res: (v: any) => void; rej: (e: Error) => void }>();
      const w = trackWorker(new Worker(new URL('../workers/dupphotos.worker.ts', import.meta.url), { type: 'module' }), `dupphotos-${k}`, () => {
        for (const x of pend.values()) x.rej(new Error('Stopped.'));
        pend.clear(); pool[k] = null;
      });
      w.onmessage = (e) => { const x = pend.get(e.data.id); if (!x) return; pend.delete(e.data.id); e.data.error ? x.rej(new Error(e.data.error)) : x.res(e.data.result); };
      w.onerror = (e) => { e.preventDefault(); for (const x of pend.values()) x.rej(new Error(e.message || 'The photo engine could not be loaded')); pend.clear(); w.terminate(); pool[k] = null; };
      p = pool[k] = { w, pend };
    }
    return p;
  };
  const call = <T = any>(k: number, op: string, ...args: unknown[]) => callT<T>(k, op, args, []);
  const callT = <T = any>(k: number, op: string, args: unknown[], transfer: Transferable[]) => new Promise<T>((res, rej) => {
    const p = worker(k), id = ++rid;
    p.pend.set(id, { res, rej });
    try { p.w.postMessage({ id, op, args }, transfer); } catch { p.w.postMessage({ id, op, args }); }
  });
  const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
  /** Tried again once, after a pause, when it failed or gave nothing — a photo the browser could not decode at a moment its
   *  memory ran short, a worker that ended: the answer must not depend on how busy the device is. */
  const twice = async <T>(me: number, f: () => Promise<T | null | undefined>): Promise<T | null> => {
    for (let a = 0; a < 2; a++) {
      if (a) { await pause(400); if (!live(me)) return null; }
      try { const r = await f(); if (r) return r; } catch { if (!live(me)) return null; }
    }
    return null;
  };
  const endWorkers = () => { for (let k = 0; k < W; k++) { const p = pool[k]; if (p) { p.w.terminate(); for (const x of p.pend.values()) x.rej(new Error('Stopped.')); pool[k] = null; } } };

  onLeave('dupphotos', () => {
    alive = false; stopped = stopRead = true;
    endWorkers();
    for (const u of urls) URL.revokeObjectURL(u);
    urls.clear();
    root.removeEventListener('drop', onDrop, true);
    dlg?.remove();
  });

  // ---------------------------------------------------------------- the page: photos in
  const status = h('p', { class: 'dp-status', role: 'status' });
  const bar = h('progress', { class: 'dp-progress', max: 1, value: 0, hidden: true, 'aria-label': 'Progress' }) as HTMLProgressElement;
  const stopB = button('Stop', () => stop(), { small: true, variant: 'ghost', icon: 'Square', title: 'What is done so far is shown' });
  stopB.hidden = true;
  const dirInput = h('input', { type: 'file', multiple: true, hidden: true }) as HTMLInputElement;
  dirInput.setAttribute('webkitdirectory', '');
  dirInput.addEventListener('change', () => { const wk = { accept: isPhoto, max: MAX, skipped: 0 }; start(inputFiles(dirInput, wk), null, wk.skipped); dirInput.value = ''; });
  const dirB = button('Choose a folder', () => chooseFolder(), { icon: 'FolderOpen', title: 'Every photo in a folder and in the folders inside it' });
  const filesIn = h('input', { type: 'file', multiple: true, accept: 'image/*,.heic,.heif', hidden: true }) as HTMLInputElement;
  filesIn.addEventListener('change', () => { start([...(filesIn.files || [])].map((f) => ({ file: f, path: f.name })), null); filesIn.value = ''; });
  const dropTitle = h('strong', null, 'Choose photos');
  // named by its words, as the shared drop zone is (an aria-label short of the words shown breaks WCAG 2.5.3, label in name)
  const drop = h('div', { class: 'drop dp-drop', tabindex: '0', role: 'button' },
    ic('Images', 'drop-ic'),
    h('div', { class: 'drop-text' }, dropTitle,
      h('span', { class: 'drop-hint' }, phone ? 'as many as you like — compared on this phone' : 'or drop photos or a whole folder here — compared on this computer')),
    filesIn);
  drop.addEventListener('click', () => filesIn.click());
  drop.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); filesIn.click(); } });
  drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop.addEventListener('drop', (e) => {
    e.preventDefault(); drop.classList.remove('over');
    const fs = [...(e.dataTransfer?.files || [])];
    if (fs.length) start(fs.map((f) => ({ file: f, path: f.name })), null);
  });
  const turnsT = toggle('Turned and mirrored copies too', true, (v) => { turns = v; again(); });
  const editT = toggle('Edited copies too — cropped a little, something added or changed (slower)', true, (v) => { edited = v; again(); });
  const opts = h('div', { class: 'dp-opts stack' }, turnsT, editT);
  const notes = h('div', { class: 'dp-notes stack' });
  const pickCard = card('Your photos', h('div', { class: 'stack' },
    h('div', { class: 'row dp-pick' }, drop, phone ? null : dirB), dirInput, opts,
    h('div', { class: 'row dp-status-row' }, status, stopB), bar, notes,
    note(phone
      ? 'Read on this phone and forgotten when you leave this tab — nothing is stored or sent, and nothing is deleted: the list shows which copies to remove in your Photos app.'
      : 'Read on this computer and forgotten when you leave this tab — nothing is stored or sent, and nothing is deleted. With a folder chosen, the copies marked can be moved into a folder of their own.'),
    licence()));

  // ---------------------------------------------------------------- the page: the groups
  const sumLine = h('p', { class: 'dp-sum', 'aria-live': 'polite' });
  const chips = h('div', { class: 'seg dp-chips', role: 'radiogroup', 'aria-label': 'Show' });
  const list = h('ol', { class: 'dp-groups', 'aria-label': 'Groups of copies' });
  const moreB = button('Show more groups', () => { shown += SHOWN; drawGroups(); }, { small: true, icon: 'ChevronsDown' });
  moreB.hidden = true;
  const csvB = button('Save the list (.csv)', () => saveCsv(), { icon: 'FileSpreadsheet', title: 'Every photo of every group: keep or remove, its relation, path, size and date' });
  const moveB = button('Move the marked photos into “Duplicates”', () => moveMarked(), { variant: 'primary', icon: 'FolderInput' });
  const backB = button('Put them back', () => putBack(), { icon: 'Undo2' });
  moveB.hidden = backB.hidden = true;
  const moveNote = h('p', { class: 'small muted dp-movenote' });
  const resCard = card('Copies found', h('div', { class: 'stack' }, sumLine, chips, list, moreB,
    h('div', { class: 'row dp-actions' }, moveB, backB, csvB), moveNote));
  resCard.hidden = true;
  root.append(pickCard, resCard);

  const say = (text: string, kind: 'info' | 'warn' | 'err' = 'info') => { status.textContent = text; status.dataset.kind = kind; };
  const isPhoto = (name: string) => D.PHOTO_EXT.test(name);

  const onDrop = async (e: DragEvent) => {
    const entries = droppedEntries(e.dataTransfer?.items);
    if (!entries) return;
    e.preventDefault(); e.stopPropagation();
    drop.classList.remove('over');
    say('Looking through the folder…');
    const wk = { accept: isPhoto, max: MAX, skipped: 0 };
    let out: Found[];
    try { out = await entryFiles(entries, wk); } catch (err) { say(`The folder could not be read: ${errMsg(err)}`, 'err'); return; }
    if (!alive) return;
    start(out, null, wk.skipped);
  };
  root.addEventListener('drop', onDrop, true);
  root.addEventListener('dragover', (e) => { if ([...(e.dataTransfer?.types || [])].includes('Files')) e.preventDefault(); });

  async function chooseFolder() {
    const pick = folderPicker();
    if (!pick) { dirInput.click(); return; }
    let dir: any;
    try { dir = await pick({ mode: 'read', id: 'superutils-dupphotos' }); } catch (err: any) { if (err?.name !== 'AbortError') toast(errMsg(err), 'err'); return; }
    if (!alive) return;
    say(`Looking through ${dir.name}…`);
    const wk = { accept: isPhoto, max: MAX, skipped: 0 };
    let out: Found[];
    try { out = await handleFiles(dir, wk); } catch (err) { say(`${dir.name} could not be read: ${errMsg(err)}`, 'err'); return; }
    if (!alive) return;
    start(out, dir, wk.skipped);
  }

  // ---------------------------------------------------------------- the scan
  function stop() {
    if (phase === 'idle' || phase === 'done') return;
    if (phase === 'exact' || phase === 'hash') { stopRead = true; if (phase === 'exact') stopHashing(); }
    else stopped = true;
    say('Stopping…');
  }
  function reset() {
    run++; stopped = stopRead = pendingAgain = false;
    endWorkers(); stopHashing();
    for (const u of urls) URL.revokeObjectURL(u);
    urls.clear();
    recs = []; links = []; groups = [];
    keep.clear(); marked.clear(); touched.clear();
    shown = SHOWN; filter = 'all';
    clear(list); clear(notes); resCard.hidden = true;
  }

  async function start(found: Found[], dir: any, skipped = 0) {
    if (!alive) return;
    // a folder's own "Duplicates" (the copies moved there before) is left out
    const movedHere = dir ? `${dir.name}/${MOVED_DIR}/` : null;
    const left = movedHere ? found.filter((f) => f.path.startsWith(movedHere)).length : 0;
    const photos = found.filter((f) => isPhoto(f.file.name) && !(movedHere && f.path.startsWith(movedHere)));
    if (!photos.length) { say(skipped ? `No photos there (${plural(skipped, 'other file')}).` : 'No photos there.', 'warn'); return; }
    reset();
    folder = dir && typeof dir.getDirectoryHandle === 'function' ? dir : null;
    const me = run;
    recs = photos.slice(0, MAX).map((f, i) => ({
      name: f.file.name, path: f.path, size: f.file.size, time: f.file.lastModified, w: 0, h: 0, quality: -1,
      file: f.file, handle: f.handle, dir: f.dir, rep: i, hashed: false, failed: false,
    }));
    const extra: string[] = [];
    if (photos.length > MAX) extra.push(`At most ${MAX.toLocaleString('en-GB')} photos at a time${phone ? ' on a phone' : ''}: the first ${MAX.toLocaleString('en-GB')} are compared.`);
    if (skipped) extra.push(`${plural(skipped, 'other file')} left out (no photos).`);
    if (left) extra.push(`The folder “${MOVED_DIR}” is left out — it holds the copies moved there (${plural(left, 'photo')}).`);
    for (const t of extra) notes.append(h('p', { class: 'small muted' }, t));
    drop.classList.add('drop-compact'); dropTitle.textContent = 'Choose other photos';
    await scan(me);
  }

  /** Compare again with other options: the photos are read already (asked during a scan: when it ends). */
  async function again() {
    if (!recs.length) return;
    if (phase !== 'done' && phase !== 'idle') { pendingAgain = true; return; }
    run++; stopped = pendingAgain = false;
    const me = run;
    links = links.filter((l) => l.kind === 'file');
    groups = []; keep.clear(); marked.clear(); touched.clear(); shown = SHOWN;
    clear(list); resCard.hidden = true;
    await compare(me);
  }

  const live = (me: number) => alive && me === run;
  const progress = (done: number, total: number, text: string) => { bar.hidden = false; bar.max = Math.max(1, total); bar.value = done; say(text); };
  const left = (t0: number, done: number, total: number) => {
    const ms = performance.now() - t0;
    if (done < 4 || ms < 1500) return '';
    const rest = ((total - done) * ms) / done / 1000;
    return rest < 60 ? ` · about ${Math.max(5, Math.round(rest / 5) * 5)} s left` : ` · about ${Math.round(rest / 60)} min left`;
  };

  async function scan(me: number) {
    stopB.hidden = false;
    // 1. the same file: photos of the same size, read whole (XXH128)
    phase = 'exact';
    const bySize = new Map<number, number[]>();
    recs.forEach((r, i) => { if (!bySize.has(r.size)) bySize.set(r.size, []); bySize.get(r.size)!.push(i); });
    const same = [...bySize.values()].filter((v) => v.length > 1).flat();
    const xxh = new Map<number, string>();
    for (let k = 0; k < same.length && !stopRead; k++) {
      if (!live(me)) return;
      progress(k, same.length, `Reading the photos of the same size whole: ${k + 1} of ${same.length}`);
      const x = await twice(me, async () => (stopRead ? null : (await hashData(recs[same[k]].file, ['XXH128'])).XXH128));
      if (x) xxh.set(same[k], x);
    }
    if (!live(me)) return;
    const firstOf = new Map<string, number>();
    for (const i of same) {
      const x = xxh.get(i);
      if (!x) continue;
      const key = `${recs[i].size}:${x}`, f = firstOf.get(key);
      if (f === undefined) firstOf.set(key, i);
      else { recs[i].rep = f; links.push({ i: f, j: i, kind: 'file', turn: 0, d: 0, blocks: 1 }); }
    }
    // 2. each photo (one of each set of exact copies) decoded, squeezed and hashed — W at a time
    phase = 'hash';
    const todo = recs.map((r, i) => (r.rep === i ? i : -1)).filter((i) => i >= 0);
    let next = 0, done = 0;
    const t0 = performance.now();
    const one = async (k: number) => {
      while (next < todo.length && !stopRead && live(me)) {
        const i = todo[next++], r = recs[i];
        const got = await twice(me, async () => (await call(k, 'hash', r.file).catch(() => null)) ?? (await heic(k, r)));
        if (!live(me)) return;
        if (got) Object.assign(r, { quality: got.quality, w: got.w, h: got.h, hashed: true, hash: got.hashes as Uint8Array });
        else r.failed = true;
        done++;
        if (live(me)) progress(done, todo.length, `Reading the photos: ${done.toLocaleString('en-GB')} of ${todo.length.toLocaleString('en-GB')} · ${W} at a time${left(t0, done, todo.length)}`);
      }
    };
    await Promise.all(Array.from({ length: W }, (_, k) => one(k)));
    if (!live(me)) return;
    recs.forEach((r, i) => { if (r.rep !== i) { const p = recs[r.rep]; Object.assign(r, { w: p.w, h: p.h, hashed: p.hashed, failed: p.failed, thumb: p.thumb, stand: p.stand }); } });
    await compare(me);
  }

  /** HEIC and what the browser cannot decode: the app's decoder (libheif), then hashed from its pixels. */
  async function heic(k: number, r: Rec) {
    try {
      const { loadImg } = await import('../lib/imgio');
      const im = await loadImg(r.file);
      // handed over, not copied (a 12-megapixel photo is 48 MB of pixels)
      const own = im.data.byteOffset === 0 && im.data.byteLength === im.data.buffer.byteLength;
      const got = await callT(k, 'hashRgba', [im.data, im.width, im.height, THUMB], own ? [im.data.buffer] : []);
      r.stand = got.standIn;
      const u = URL.createObjectURL(got.thumb); urls.add(u); r.thumb = u;
      return got;
    } catch { return null; }
  }

  /** What the worker reads of a photo: the photo, or the stand-in kept for one it cannot decode (HEIC). */
  const blob = (i: number) => recs[i].stand ?? recs[i].file;
  /** A photo's long side as the worker decodes it. */
  const longOf = (i: number) => { const r = recs[i], L = Math.max(r.w, r.h); return r.stand ? Math.min(D.STAND, L) : L; };
  /** The finer look at i and j (j turned by `turn` looks like i), on worker k: its answer, null when it could not be had,
   *  undefined when the photos are too small for it (nothing to read in them). */
  async function fineLook(me: number, k: number, i: number, j: number, turn: number): Promise<D.Fine | null | undefined> {
    const sz = D.fineSize(recs[i].w, recs[i].h, longOf(i), longOf(j));
    if (!sz) return undefined;
    return twice(me, () => call<D.Fine | null>(k, 'fine', blob(i), blob(j), turn, sz[0], sz[1]));
  }

  async function compare(me: number) {
    stopB.hidden = false;
    // 3. the nearest photos of each, by their hashes
    phase = 'near';
    const n = recs.length, hs = new Uint8Array(n * 256), q = new Int32Array(n).fill(-1);
    recs.forEach((r, i) => { if (r.rep === i && r.hashed && r.hash) { hs.set(r.hash, i * 256); q[i] = r.quality; } });
    const pairs = new Map<number, D.Pair>();
    const maxd = edited ? D.NEAR : D.SAME, nt = turns ? 8 : 1;
    try {
      await twice(me, () => call(0, 'setHashes', hs, q));
      const step = 256;
      for (let i0 = 0; i0 < n && !stopped; i0 += step) {
        if (!live(me)) return;
        const i1 = Math.min(n, i0 + step);
        progress(i0, n, `Looking for photos that look alike: ${i0.toLocaleString('en-GB')} of ${n.toLocaleString('en-GB')}`);
        // tried again on the hashes sent anew (a worker that ended took them with it)
        let again1 = false;
        const got = await twice(me, async () => { if (again1) await call(0, 'setHashes', hs, q); again1 = true; return call<Int32Array>(0, 'near', i0, i1, maxd, nt, D.K); });
        if (!got) throw new Error('the engine did not answer');
        D.addNear(pairs, n, got, i0, i1, D.K, maxd);
      }
    } catch (err) {
      if (!live(me)) return;
      say(`The photos could not be compared: ${errMsg(err)}`, 'err');
    }
    if (!live(me)) return;
    // 4. each pair compared pixel by pixel — the pairs of a group on one worker (its photos decoded once), W at a time
    phase = 'check';
    const J = new D.Joined(n);
    for (const l of links) J.join(l.i, l.j);
    const order = D.checkOrder(n, [...pairs.values()]);
    const queues: D.Pair[][] = Array.from({ length: W }, () => []);
    {
      const C = new D.Joined(n);
      for (const p of order) C.join(p.i, p.j);
      const load = new Array(W).fill(0), where = new Map<number, number>();
      for (const p of order) {
        const c = C.find(p.i);
        let k = where.get(c);
        if (k === undefined) { k = load.indexOf(Math.min(...load)); where.set(c, k); }
        queues[k].push(p); load[k]++;
      }
    }
    let done = 0;
    unchecked = rough = 0;
    const total = order.length, t0 = performance.now();
    const one = async (k: number) => {
      for (const p of queues[k]) {
        if (stopped || !live(me)) return;
        if (!J.same(p.i, p.j)) {
          const c = await twice(me, () => call<D.Check | null>(k, 'check', p.i, blob(p.i), p.j, blob(p.j), p.turn, p.wide, p.wide ? D.EDIT_COARSE : -3));
          if (!live(me)) return;
          let v = c ? D.verdict(p, c) : null;
          // the same picture at 320 × 320: looked at again at the photos' own resolution (a few characters changed — two
          // payments of one app — is too small to see there)
          if (v === 'same' && c) {
            const f = await fineLook(me, k, p.i, p.j, p.turn);
            if (!live(me)) return;
            if (f !== undefined) v = D.verdict(p, c, f);
            if (f === null) { if (edited) rough++; else { v = null; if (!stopped) unchecked++; } }
          }
          if (v === 'edited' && !edited) v = null; // only the same picture was asked for
          if (v && c) { links.push({ i: p.i, j: p.j, kind: v, turn: p.turn, d: p.d, blocks: c.blocks }); J.join(p.i, p.j); }
          else if (!c && !stopped) unchecked++;
        }
        done++;
        if (live(me) && (done % 4 === 0 || done === total)) progress(done, total, `Comparing the photos that look alike: ${done.toLocaleString('en-GB')} of ${plural(total, 'pair')}${left(t0, done, total)}`);
      }
    };
    await Promise.all(queues.map((_, k) => one(k)));
    if (!live(me)) return;
    // 5. the groups, their thumbnails
    groups = D.groupsOf(recs, links, keep);
    for (const g of groups) for (const m of g.members) if (!touched.has(m.idx) && D.markedAtFirst(m, g)) marked.add(m.idx);
    phase = 'thumbs';
    const need = groups.flatMap((g) => g.members.map((m) => m.idx)).filter((i) => !recs[i].thumb);
    let ti = 0, td = 0;
    const thumbs = async (k: number) => {
      while (ti < need.length && live(me)) {
        const i = need[ti++];
        const b = await twice(me, () => call<Blob | null>(k, 'thumb', blob(i), THUMB));
        if (b && live(me)) { const u = URL.createObjectURL(b); urls.add(u); recs[i].thumb = u; } // else shown without a picture
        td++;
        if (live(me)) progress(td, need.length, `Making the small pictures: ${td} of ${need.length}`);
      }
    };
    await Promise.all(Array.from({ length: W }, (_, k) => thumbs(k)));
    if (!live(me)) return;
    phase = 'done';
    stopB.hidden = true; bar.hidden = true;
    const read = recs.filter((r) => r.hashed).length, failed = recs.filter((r) => r.failed).length;
    const unread = recs.length - read - failed;
    say(`${stopRead ? `Stopped reading: the ${plural(read, 'photo')} read compared (${plural(unread, 'photo')} not read)` : stopped ? `Stopped comparing: the copies found among ${plural(read, 'photo')} so far` : `${plural(read, 'photo')} compared`}${failed ? ` · ${plural(failed, 'photo')} could not be read` : ''}${unchecked ? ` · ${plural(unchecked, 'pair')} of photos that look alike could not be compared — the device may have run short of memory: compare fewer at a time` : ''}${rough ? ` · ${plural(rough, 'pair')} could only be compared roughly: shown as edited copies — look before removing` : ''}.`, stopRead || stopped || unchecked || rough ? 'warn' : 'info');
    if (failed) {
      const names = recs.filter((r) => r.failed).slice(0, 50).map((r) => r.path);
      notes.append(h('details', { class: 'dp-failed' }, h('summary', null, `${plural(failed, 'photo')} could not be read`), h('ul', null, names.map((x) => h('li', null, x)))));
    }
    stopped = stopRead = false;
    drawAll();
    if (pendingAgain) again();
  }

  // ---------------------------------------------------------------- drawing the groups
  const KIND_CHIP: Record<D.Kind, string> = { file: 'Exact copies', same: 'The same picture', edited: 'Edited copies' };
  function drawAll() {
    resCard.hidden = false;
    const by: Record<D.Kind, number> = { file: 0, same: 0, edited: 0 };
    for (const g of groups) by[g.kind]++;
    const opts: Array<['all' | D.Kind, string]> = [['all', `All (${groups.length})`], ...(['file', 'same', 'edited'] as D.Kind[]).filter((k) => by[k]).map((k) => [k, `${KIND_CHIP[k]} (${by[k]})`] as ['all' | D.Kind, string])];
    if (!opts.some(([v]) => v === filter)) filter = 'all';
    chips.replaceChildren(...opts.map(([v, l]) => h('button', {
      type: 'button', role: 'radio', 'aria-checked': String(v === filter), class: ['seg-btn', v === filter && 'on'],
      onclick: () => { if (filter === v) return; filter = v; shown = SHOWN; drawAll(); },
    }, l)));
    chips.hidden = groups.length < 2;
    drawGroups();
  }
  function drawSummary() {
    const s = D.summary(groups, recs, marked);
    sumLine.textContent = D.summaryText(s);
    const canMove = !!folder && !phone;
    const movable = [...marked].filter((i) => recs[i].handle && !recs[i].moved);
    moveB.hidden = !canMove || !groups.length;
    moveB.disabled = !movable.length;
    moveB.setLabel(movable.length ? `Move the ${plural(movable.length, 'marked photo')} into “${MOVED_DIR}”` : `Move the marked photos into “${MOVED_DIR}”`);
    backB.hidden = !recs.some((r) => r.moved);
    csvB.hidden = !groups.length;
    moveNote.textContent = !groups.length ? '' : canMove
      ? `Moved, not deleted: into a folder “${MOVED_DIR}” inside ${folder.name} — look through it, then delete it yourself. The browser asks once for leave to change the folder.`
      : phone ? 'A page cannot delete photos from your gallery: remove the marked ones in your Photos app — the list (.csv) names them.'
        : folderPicker() ? 'To move the marked copies into a folder of their own, choose their folder with “Choose a folder”. The list (.csv) names them.'
          : 'This browser cannot move files for you (Chrome and Edge can): remove the marked ones yourself — the list (.csv) names them.';
  }
  function drawGroups() {
    const show = groups.filter((g) => filter === 'all' || g.kind === filter);
    clear(list);
    show.slice(0, shown).forEach((g) => list.append(groupEl(g, groups.indexOf(g))));
    moreB.hidden = show.length <= shown;
    if (!groups.length) list.append(h('li', { class: 'dp-none' }, 'No copies found: every photo is different from the others.'));
    drawSummary();
  }
  function groupEl(g: D.Group, k: number) {
    const el = h('li', { class: `dp-group dp-${g.kind}` });
    const head = h('div', { class: 'dp-ghead' }, h('h3', null, `Group ${k + 1}`), h('span', { class: 'dp-kind' }, D.GROUP_WORDS[g.kind]));
    const tiles = h('ul', { class: 'dp-tiles', 'aria-label': `The photos of group ${k + 1}` });
    for (const m of g.members) tiles.append(tileEl(g, m));
    el.append(head, tiles);
    return el;
  }
  function tileEl(g: D.Group, m: D.Member) {
    const r = recs[m.idx], kept = m.idx === g.keeper;
    const img = r.thumb ? h('img', { src: r.thumb, alt: r.name, loading: 'lazy', decoding: 'async' }) : h('div', { class: 'dp-nothumb' }, ic('ImageOff'));
    const li = h('li', { class: ['dp-tile', kept && 'dp-kept', marked.has(m.idx) && 'dp-marked', r.moved && 'dp-moved'] });
    const where = r.path.includes('/') ? r.path.slice(0, r.path.lastIndexOf('/')) : '';
    const meta = h('div', { class: 'dp-meta' },
      h('strong', { class: 'dp-name', title: r.path }, r.name),
      where ? h('span', { class: 'dp-where small muted', title: r.path }, where) : null,
      h('span', { class: 'small' }, D.photoLine(r)),
      kept ? null : h('span', { class: 'dp-rel small' }, r.moved ? `Moved into ${MOVED_DIR}/${r.moved.now}` : D.relationText(m, g)));
    const ctl = h('div', { class: 'dp-ctl' });
    if (kept) ctl.append(h('span', { class: 'dp-badge' }, ic('Star'), 'Kept'));
    else {
      const cb = h('input', { type: 'checkbox', checked: marked.has(m.idx), disabled: !!r.moved }) as HTMLInputElement;
      cb.addEventListener('change', () => {
        touched.add(m.idx);
        if (cb.checked) marked.add(m.idx); else marked.delete(m.idx);
        li.classList.toggle('dp-marked', cb.checked);
        drawSummary();
      });
      ctl.append(h('label', { class: 'dp-check' }, cb, h('span', null, 'Remove')),
        button('Keep this one', () => { keepThis(g, m.idx); }, { small: true, variant: 'ghost', icon: 'Star', title: 'Keep this photo of the group instead' }),
        button('Compare', () => compareView(g, m), { small: true, variant: 'ghost', icon: 'Columns2', title: 'Side by side with the photo kept, the parts that differ outlined' }));
    }
    li.append(h('div', { class: 'dp-pic' }, img), meta, ctl);
    return li;
  }
  function keepThis(g: D.Group, idx: number) {
    for (const m of g.members) keep.delete(m.idx);
    keep.add(idx);
    marked.delete(idx); touched.add(idx);
    const old = g.keeper;
    groups = D.groupsOf(recs, links, keep);
    const ng = groups.find((x) => x.members.some((m) => m.idx === idx));
    const om = ng?.members.find((m) => m.idx === old);
    if (ng && om && !touched.has(old) && D.markedAtFirst(om, ng)) marked.add(old);
    drawAll();
  }

  // ---------------------------------------------------------------- the side-by-side view
  let dlg: HTMLDialogElement | null = null;
  // each turn as a canvas transform (a, b, c, d, e, f in source widths and heights) and whether it swaps the sides
  const XF: Array<(w: number, h: number) => [number, number, number, number, number, number]> = [
    () => [1, 0, 0, 1, 0, 0], (w) => [0, -1, 1, 0, 0, w], (w, hh) => [-1, 0, 0, -1, w, hh], (_w, hh) => [0, 1, -1, 0, hh, 0],
    (_w, hh) => [1, 0, 0, -1, 0, hh], (w) => [-1, 0, 0, 1, w, 0], () => [0, 1, 1, 0, 0, 0], (w, hh) => [0, -1, -1, 0, hh, w],
  ];
  const SWAP = [false, true, false, true, false, false, true, true];
  async function compareView(g: D.Group, m: D.Member) {
    dlg?.close();
    const a = recs[g.keeper], b = recs[m.idx];
    const title = h('h2', { id: 'dp-dlg-title' }, 'Side by side');
    const closeB = button('', () => d.close(), { icon: 'X', title: 'Close', variant: 'ghost' });
    const back = m.turn ? D.INV[m.turn] : 0;
    const left = h('figure', { class: 'dp-fig' }, h('div', { class: 'dp-stage' }), h('figcaption', null, h('strong', null, 'Kept: '), a.name, h('br'), D.photoLine(a)));
    const right = h('figure', { class: 'dp-fig' }, h('div', { class: 'dp-stage' }), h('figcaption', null, h('strong', null, `${D.relationText(m, g)}: `), b.name, h('br'), D.photoLine(b), back ? h('span', { class: 'small muted' }, ' — shown turned back to match') : null));
    const said = h('p', { class: 'dp-diff', role: 'status' }, 'Comparing…');
    const d = h('dialog', { class: 'dp-dlg', 'aria-labelledby': 'dp-dlg-title' },
      h('div', { class: 'dp-dlg-head' }, title, closeB),
      h('div', { class: 'dp-pair' }, left, right), said) as HTMLDialogElement;
    dlg = d;
    const mine: string[] = []; // its larger pictures, let go when it closes
    d.addEventListener('close', () => { d.remove(); if (dlg === d) dlg = null; for (const u of mine) { URL.revokeObjectURL(u); urls.delete(u); } });
    document.body.append(d);
    d.showModal();
    closeB.focus();
    // each photo drawn larger than its thumbnail (at most 720 px long), turned as needed
    const big = async (i: number) => {
      try {
        const bl = await call<Blob | null>(0, 'thumb', recs[i].stand ?? recs[i].file, BIG);
        if (bl) { const u = URL.createObjectURL(bl); urls.add(u); mine.push(u); return u; }
      } catch { /* the thumbnail, then */ }
      return recs[i].thumb;
    };
    const put = async (fig: HTMLElement, src: string | undefined, t: number) => {
      const stage = fig.querySelector('.dp-stage') as HTMLElement;
      if (!src) { stage.append(h('div', { class: 'dp-nothumb' }, ic('ImageOff'))); return null; }
      const im = new Image();
      im.src = src;
      try { await im.decode(); } catch { return null; }
      const w = im.naturalWidth, hh = im.naturalHeight, cw = SWAP[t] ? hh : w, ch = SWAP[t] ? w : hh;
      const c = h('canvas', { width: cw, height: ch, role: 'img', 'aria-label': fig === left ? `${a.name}, kept` : `${b.name}${t ? ', turned back' : ''}` }) as HTMLCanvasElement;
      const x = c.getContext('2d')!;
      x.setTransform(...XF[t](w, hh)); x.drawImage(im, 0, 0);
      stage.style.setProperty('--ar', String(cw / ch));
      stage.append(c);
      return stage;
    };
    const [srcA, srcB] = [await big(g.keeper), await big(m.idx)];
    if (!d.open) return;
    const stageA = await put(left, srcA, 0);
    await put(right, srcB, back);
    // the parts that differ: the check of the two, the 16 × 16 blocks of the photo kept
    try {
      const c = await call(0, 'check', g.keeper, a.stand ?? a.file, m.idx, b.stand ?? b.file, back, m.kind === 'edited', -3);
      if (!c || !d.open) return;
      // the parts that differ: where the check found the two unlike (0) or something put on one (3); two at the same place
      // are judged as the list judged them — what was put on one, and what the finer look found changed at their own
      // resolution (a few characters): at 320 × 320 the small text of a copy two thirds the size differs block by block
      const cm = c.map as Uint8Array;
      let differs: (v: number, k: number) => boolean = (v) => v === 0 || v === 3;
      if (m.kind !== 'file' && D.samePlace(c)) {
        const f = await fineLook(run, 0, g.keeper, m.idx, back).catch(() => null);
        if (!d.open) return;
        if (f) differs = (v, k) => v === 3 || (v !== 255 && f.map[k] === 0);
      }
      const diff = Array.from(cm).map((v, k) => [v, k]).filter(([v, k]) => differs(v, k));
      const seen = Array.from(cm).filter((v) => v !== 255).length;
      said.textContent = !diff.length ? `Every part compared is alike (${plural(seen, 'part')} of 256).`
        : `${plural(diff.length, 'part')} of ${seen} differ${diff.length === 1 ? 's' : ''} — outlined on the photo kept.`;
      if (stageA) for (const [, k] of diff) stageA.append(h('span', { class: 'dp-box', style: `left:${(k % 16) * 6.25}%;top:${Math.floor(k / 16) * 6.25}%` }));
    } catch (err) { if (d.open) said.textContent = `They could not be compared here: ${errMsg(err)}`; }
  }

  // ---------------------------------------------------------------- the list, moving
  function saveCsv() {
    const name = folder ? fileStem(folder.name) : 'photos';
    const day = new Date(), z = (v: number) => String(v).padStart(2, '0');
    downloadBlob(new Blob([D.listCsv(groups, recs, marked)], { type: 'text/csv' }), `duplicates-${name}-${day.getFullYear()}-${z(day.getMonth() + 1)}-${z(day.getDate())}.csv`);
  }
  const uniqueName = async (dir: any, name: string) => {
    const dot = name.lastIndexOf('.'), stem = dot > 0 ? name.slice(0, dot) : name, ext = dot > 0 ? name.slice(dot) : '';
    for (let k = 1; k < 10000; k++) {
      const n = k === 1 ? name : `${stem} (${k})${ext}`;
      try { await dir.getFileHandle(n); } catch (e: any) { if (e?.name === 'NotFoundError') return n; throw e; }
    }
    throw new Error('no free name');
  };
  /** A file moved into another folder: the browser's own move where it has one, else copied whole and then removed. */
  async function moveFile(handle: any, from: any, name: string, to: any, now: string) {
    if (typeof handle.move === 'function') {
      try { await handle.move(to, now); return handle; } catch (e: any) { if (e?.name === 'NotAllowedError') throw e; }
    }
    const file: File = await handle.getFile();
    const nh = await to.getFileHandle(now, { create: true });
    const w = await nh.createWritable();
    await w.write(file); await w.close();
    if ((await nh.getFile()).size !== file.size) { await to.removeEntry(now).catch(() => {}); throw new Error('the copy is not whole'); }
    await from.removeEntry(name);
    return nh;
  }
  async function writable(dir: any) {
    if ((await dir.queryPermission?.({ mode: 'readwrite' })) === 'granted') return true;
    return (await dir.requestPermission?.({ mode: 'readwrite' })) === 'granted';
  }
  async function moveMarked() {
    if (!folder) return;
    const todo = [...marked].filter((i) => recs[i].handle && recs[i].dir && !recs[i].moved);
    if (!todo.length) return;
    if (!(await writable(folder))) { toast(`The browser did not allow changes to ${folder.name}: nothing was moved.`, 'err', 5000); return; }
    let to: any;
    try { to = await folder.getDirectoryHandle(MOVED_DIR, { create: true }); } catch (err) { toast(`The folder “${MOVED_DIR}” could not be made: ${errMsg(err)}`, 'err', 5000); return; }
    let ok = 0, bytes = 0;
    const fails: string[] = [];
    for (const i of todo) {
      const r = recs[i];
      try {
        const now = await uniqueName(to, r.name);
        const hd = await moveFile(r.handle, r.dir, r.name, to, now);
        r.moved = { from: r.dir, name: r.name, to, now, handle: hd };
        ok++; bytes += r.size;
      } catch (err) { fails.push(`${r.path}: ${errMsg(err)}`); }
      if (!alive) return;
    }
    toast(`${plural(ok, 'photo')} (${bytesText(bytes)}) moved into ${MOVED_DIR}.${fails.length ? ` ${plural(fails.length, 'photo')} could not be moved.` : ''}`, fails.length ? 'err' : 'ok', 5000);
    if (fails.length) notes.append(h('details', { class: 'dp-failed', open: true }, h('summary', null, `${plural(fails.length, 'photo')} not moved`), h('ul', null, fails.slice(0, 50).map((x) => h('li', null, x)))));
    drawGroups();
  }
  async function putBack() {
    const todo = recs.filter((r) => r.moved);
    let ok = 0;
    for (const r of todo) {
      const mv = r.moved!;
      try {
        const name = await uniqueName(mv.from, mv.name);
        r.handle = await moveFile(mv.handle, mv.to, mv.now, mv.from, name);
        r.moved = undefined; ok++;
      } catch (err) { toast(`${r.path} could not be put back: ${errMsg(err)}`, 'err', 5000); }
      if (!alive) return;
    }
    toast(`${plural(ok, 'photo')} put back where ${ok === 1 ? 'it was' : 'they were'}.`, 'ok');
    drawGroups();
  }
}
