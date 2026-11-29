// Old Photo Album Scanner (potentials #98; owner, 21 Nov 2026): "a print photographed 3 – 4 times from different angles → the shots aligned
// and the glare taken out (each spot kept from a shot where it does not shine); or several prints on a flatbed scan or a table → each found,
// straightened and saved on its own — a parents' album digitised in an evening". Engine: imgproc.wasm (wasm/imgproc/album.c — the shots
// lined up by Lucas–Kanade, joined where they do not shine; the prints found by their colour against the background) with the steps of
// src/lib/album.ts, in src/workers/album.worker.ts. Nothing leaves the device; nothing is stored.
import { h, card, field, button, segmented, toggle, stack, note, clear, actions, toast, errMsg, downloadBlob, shareOrDownload, baseName, fmtBytes, type Mount } from '../ui';
import type { Img } from '../wasm/imgproc';
import { trackWorker } from '../lifecycle';
import { loadImg, encodeImg, previewOf, paint } from '../lib/imgio';
import { imagePicker, quadEditor, resultList } from '../lib/imgtools';
import { readExif } from '../lib/exif';
import { zipFiles } from '../lib/zip';
import type { FoundPrint, ShotReport } from '../lib/album';
import './album.css';

type Mode = 'glare' | 'prints';
interface Photo { id: number; name: string; w: number; h: number; preview: Img; focal: number; corners: number[]; found: boolean; thumb: string }
interface PrintBox { corners: number[]; turns: number; found: boolean; thumb: string }
interface FuseOut { img: Img; W: number; H: number; ratio: number; ref: number; shots: ShotReport[]; moved: number; how: string }

// kept while the page is open (nothing is stored)
let modeChosen: Mode = 'glare', restore = false, trim = true;
/** a share of each side taken off — an edge's sliver of the table, a scanner's shadow */
const TRIM = 0.006;
const ROUND = 'The corners must go round the print: top-left, top-right, bottom-right, bottom-left.';

/** a point inside a convex quad (TL, TR, BR, BL; y down) */
const insideQuad = (q: number[], x: number, y: number) => [0, 1, 2, 3].every((k) => {
  const j = (k + 1) % 4, ax = q[2 * k], ay = q[2 * k + 1], bx = q[2 * j], by = q[2 * j + 1];
  return (bx - ax) * (y - ay) - (by - ay) * (x - ax) >= 0;
});
const convex = (q: number[]) => q.length === 8 && q.every(Number.isFinite) && [0, 1, 2, 3].every((k) => {
  const a = k, b = (k + 1) % 4, c = (k + 2) % 4;
  return (q[2 * b] - q[2 * a]) * (q[2 * c + 1] - q[2 * b + 1]) - (q[2 * b + 1] - q[2 * a + 1]) * (q[2 * c] - q[2 * b]) > 0;
});
const area = (q: number[]) => Math.abs([0, 1, 2, 3].reduce((s, k) => s + q[2 * k] * q[2 * ((k + 1) % 4) + 1] - q[2 * ((k + 1) % 4)] * q[2 * k + 1], 0)) / 2;
/** a quad in a photo's pixels → in the 0 – 1 units of the corner editor, and back */
const norm = (q: number[], w: number, h: number) => q.map((v, i) => v / (i % 2 ? h : w));
const denorm = (q: number[], w: number, h: number) => q.map((v, i) => v * (i % 2 ? h : w));
/** the whole photo, a little in from its edges */
const wholeQuad = (w: number, h: number) => [0.03 * w, 0.03 * h, 0.97 * w, 0.03 * h, 0.97 * w, 0.97 * h, 0.03 * w, 0.97 * h];
const pct = (v: number) => `${(100 * v).toFixed(v < 0.1 ? 1 : 0)} %`;

export const mount: Mount = (root, ctx) => {
  const WORK = ctx.isMobile ? 2000 : 2400;      // a shot of one print, its longer side (px) — the print's resolution comes from it
  const SHEET = ctx.isMobile ? 3000 : 4000;     // a photo or scan of several prints
  const OUT = ctx.isMobile ? 2000 : 2400;        // a print saved, its longer side at most
  let worker: Worker | null = null, seq = 0, nextId = 1, alive = true;
  const pend = new Map<number, { res: (v: any) => void; rej: (e: Error) => void }>();
  const call = <T>(msg: any, transfer: Transferable[] = []): Promise<T> => {
    if (!worker) {
      worker = trackWorker(new Worker(new URL('../workers/album.worker.ts', import.meta.url), { type: 'module' }), 'album-worker', () => { pend.clear(); worker = null; photosLost(); });
      worker.onmessage = (e) => { const p = pend.get(e.data.id); if (!p) return; pend.delete(e.data.id); e.data.error ? p.rej(new Error(e.data.error)) : p.res(e.data.result); };
      worker.onerror = (e) => { for (const p of pend.values()) p.rej(new Error(e.message || 'The scanner stopped')); pend.clear(); worker = null; photosLost(); };
    }
    const id = ++seq;
    return new Promise<T>((res, rej) => { pend.set(id, { res, rej }); worker!.postMessage({ ...msg, id }, transfer); });
  };
  /** the worker ended (out of memory): its photos went with it */
  const photosLost = () => { if (!alive) return; shots.length = 0; sheet = null; boxes.length = 0; renderGlare(); renderSheet(); status.textContent = 'The scanner had to start again (the phone ran short of memory?) — add the photos again.'; };
  /** a photo read, made the size it is worked at, its lens from its EXIF, sent to the worker (which finds the prints in it) */
  const addPhoto = async (f: File, max: number): Promise<{ photo: Photo; prints: FoundPrint[] }> => {
    const full = await loadImg(f), img = previewOf(full, max);
    const f35 = (await readExif(f).catch(() => null))?.focal35 ?? 0;
    const focal = f35 >= 8 && f35 <= 800 ? (f35 * Math.hypot(img.width, img.height)) / 43.267 : -1;
    // the page keeps a small copy to show (its own pixels: the photo's go to the worker)
    const pv = previewOf(img, ctx.isMobile ? 900 : 1100), preview = pv === img ? { ...img, data: new Uint8ClampedArray(img.data) } : pv, id = nextId++;
    const r = await call<{ prints: FoundPrint[] }>({ op: 'add', photo: id, img }, [img.data.buffer]);
    return { photo: { id, name: f.name, w: img.width, h: img.height, preview, focal, corners: [], found: false, thumb: '' }, prints: r.prints };
  };

  // ---------------------------------------------------------------- the page
  const status = h('p', { class: 'muted small', role: 'status', 'aria-live': 'polite' });
  const modeSeg = segmented<Mode>([['glare', 'One print, glare out'], ['prints', 'Several prints at once']], modeChosen, (v) => { modeChosen = v; showMode(); });
  const glareBox = h('div', { class: 'stack' }), printsBox = h('div', { class: 'stack' });
  const showMode = () => { glareBox.hidden = modeChosen !== 'glare'; printsBox.hidden = modeChosen !== 'prints'; status.textContent = ''; };
  const restoreT = () => toggle('Restore faded colours', restore, (v) => { restore = v; for (const t of restoreTs) t.checked = v; refreshAll(); });
  const trimT = () => toggle('Trim the edges a little (no sliver of the table)', trim, (v) => { trim = v; for (const t of trimTs) t.checked = v; refreshAll(); });
  const restoreTs = [restoreT(), restoreT()], trimTs = [trimT(), trimT()];
  const refreshAll = () => { scheduleFuse(); schedulePrints(); };
  const opts = () => ({ inset: trim ? TRIM : 0, levels: restore ? 1 : 0 });

  // ================================================================ one print, several shots
  const shots: Photo[] = [];
  let sel = -1, result: FuseOut | null = null, alone: Img | null = null, turns = 0, fuseTimer = 0, fuseTok = 0, fusing = false, fuseAgain = false;
  const strip = h('div', { class: 'scan-pages al-strip' });
  const shotCanvas = h('canvas', { class: 'ed-canvas al-shot', role: 'img', 'aria-label': 'The shot chosen, with the print’s corners to drag' });
  const shotQuad = quadEditor(shotCanvas, (q) => { const s = shots[sel]; if (!s) return; s.corners = denorm(q, s.w, s.h); s.found = false; shotCanvas.dataset.corners = s.corners.map((v) => v.toFixed(2)).join(','); drawThumb(s); scheduleFuse(); });
  const shotInfo = h('div', { class: 'muted small', 'aria-live': 'polite' });
  const shotWarn = h('p', { class: 'err-text small', role: 'alert', hidden: true });
  const shotEditor = h('div', { class: 'stack', hidden: true });
  const outCanvas = h('canvas', { class: 'ed-canvas al-out', role: 'img', 'aria-label': 'The print, joined from the shots' });
  const report = h('div', { class: 'small al-report', 'aria-live': 'polite' });
  const resultCard = h('div', { hidden: true });
  const drawThumb = (s: Photo) => {
    const c = document.createElement('canvas'), pv = previewOf(s.preview, 240);
    paint(pv, c);
    const g = c.getContext('2d')!, k = pv.width / s.w;
    g.strokeStyle = s.found ? '#16a34a' : '#f59e0b'; g.lineWidth = 3;
    g.beginPath(); for (let i = 0; i < 4; i++) (i ? g.lineTo : g.moveTo).call(g, s.corners[2 * i] * k, s.corners[2 * i + 1] * k); g.closePath(); g.stroke();
    s.thumb = c.toDataURL('image/jpeg', 0.7);
    renderStrip();
  };
  const renderStrip = () => clear(strip).append(...shots.map((s, i) => h('button', {
    type: 'button', class: ['scan-thumb', i === sel && 'sel'], 'aria-pressed': String(i === sel), onclick: () => selectShot(i),
    'aria-label': `Shot ${i + 1}: ${s.name}${result?.shots[i] && !result.shots[i].used ? ' — left out' : ''}`,
  }, s.thumb ? h('img', { src: s.thumb, alt: '' }) : null, h('span', null, String(i + 1)))));
  const selectShot = (i: number) => {
    sel = i; const s = shots[i]; shotEditor.hidden = !s; renderStrip();
    if (!s) return;
    paint(s.preview, shotCanvas); shotQuad.quad = norm(s.corners, s.w, s.h);
    shotCanvas.dataset.corners = s.corners.map((v) => v.toFixed(2)).join(','); shotCanvas.dataset.size = `${s.w}×${s.h}`;
    shotInfo.textContent = `Shot ${i + 1} of ${shots.length} · ${s.name} · ${s.found ? 'the print found — check its corners' : 'drag the corners to the print’s corners'}`;
  };
  const renderGlare = () => { renderStrip(); selectShot(Math.min(sel, shots.length - 1)); if (!shots.length) { resultCard.hidden = true; result = null; alone = null; report.textContent = ''; } };
  const addShots = async (files: File[]) => {
    for (const [n, f] of files.entries()) {
      if (!alive) return;
      status.textContent = files.length > 1 ? `Reading shot ${n + 1} of ${files.length}…` : 'Reading the shot…';
      try {
        const { photo, prints } = await addPhoto(f, WORK);
        if (!alive) return;
        // the print: the largest one found, if it covers a fair part of the photo; else the whole photo to drag in from
        const best = prints.filter((p) => area(p.corners) > 0.04 * photo.w * photo.h).sort((a, b) => area(b.corners) - area(a.corners))[0];
        photo.corners = best ? best.corners : wholeQuad(photo.w, photo.h); photo.found = !!best;
        shots.push(photo); drawThumb(photo);
        if (!best) toast(`${f.name}: no print was found on its own — drag the corners to the print’s corners.`, 'err');
      } catch (e) { toast(`${f.name}: ${errMsg(e)}`, 'err'); }
    }
    status.textContent = '';
    if (alive && shots.length) { selectShot(shots.length - 1); scheduleFuse(); }
  };
  const scheduleFuse = () => { clearTimeout(fuseTimer); outCanvas.dataset.busy = '1'; fuseTimer = window.setTimeout(() => void fuse(), 250); };
  const fuse = async () => {
    if (!alive) return;
    if (fusing) { fuseAgain = true; return; }
    const bad = shots.findIndex((s) => !convex(s.corners));
    shotWarn.hidden = bad < 0; shotWarn.textContent = bad < 0 ? '' : `Shot ${bad + 1}: ${ROUND}`;
    if (!shots.length || bad >= 0) { delete outCanvas.dataset.busy; return; }
    fusing = true; fuseAgain = false; outCanvas.dataset.busy = '1';
    const my = ++fuseTok;
    status.textContent = shots.length > 1 ? `Joining the ${shots.length} shots…` : 'Drawing the print straight…';
    try {
      const o = opts();
      const r = await call<FuseOut>({ op: 'fuse', shots: shots.map((s) => ({ photo: s.id, corners: s.corners, focal: s.focal })), max: OUT, turns, ...o });
      const ref = shots[r.ref];
      const a = shots.length > 1 ? await call<{ img: Img }>({ op: 'straight', photo: ref.id, corners: ref.corners, focal: ref.focal, max: Math.max(r.W, r.H), turns, ...o }) : null;
      if (!alive || my !== fuseTok) return;
      result = r; alone = a?.img ?? null;
      paint(previewOf(r.img, ctx.isMobile ? 900 : 1200), outCanvas);
      outCanvas.dataset.size = `${r.W}×${r.H}`;
      resultCard.hidden = false; compare.hidden = !alone;
      const used = r.shots.filter((s) => s.used).length;
      clear(report).append(
        h('p', null, shots.length < 2
          ? 'One shot: the print drawn straight. Add two or three more from other angles — tilt the phone a little each time so that the shine moves — and the glare is taken out.'
          : `${used} of ${shots.length} shots joined${r.moved > 0.001 ? ` — ${pct(r.moved)} of the print taken from the other shots where shot ${r.ref + 1} shone` : ''}. ${r.W} × ${r.H} px.`),
        ...(shots.length > 1 ? [h('ul', null, ...r.shots.map((s) => h('li', null, `Shot ${s.index + 1}: ${s.used ? (s.index === r.ref ? 'the frame and the colours' : `lined up`) + (s.shone && s.shone > 0.002 ? `, glare on ${pct(s.shone)} of the print — left out there` : ', no glare') : `left out — ${s.why}`}`)))] : []));
      renderStrip();
    } catch (e) {
      if (alive && my === fuseTok) { toast(errMsg(e), 'err'); report.textContent = errMsg(e); }
    } finally {
      fusing = false;
      if (alive && my === fuseTok) { status.textContent = ''; if (!fuseAgain) delete outCanvas.dataset.busy; }
      if (alive && fuseAgain) scheduleFuse();
    }
  };
  let comparing = false;
  const compare = button('Hold to compare', () => {}, { icon: 'Eye', small: true, variant: 'ghost', title: 'Show the first shot alone while pressed — with its glare' });
  const showAlone = (on: boolean) => { if (!result || !alone || comparing === on) return; comparing = on; paint(previewOf(on ? alone : result.img, ctx.isMobile ? 900 : 1200), outCanvas); };
  compare.addEventListener('pointerdown', () => showAlone(true));
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel', 'blur']) compare.addEventListener(ev, () => showAlone(false));
  compare.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); showAlone(true); } });
  compare.addEventListener('keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); showAlone(false); } });
  const saveFused = async (share: boolean) => {
    if (!shots.length) throw new Error('Add a photo of the print first.');
    if (!result || fusing) throw new Error('The print is still being joined — a moment.');
    const blob = await encodeImg(result.img, 'jpeg', 92), name = `${baseName(shots[0].name)}-scan.jpg`;
    share ? await shareOrDownload(blob, name) : downloadBlob(blob, name);
    status.textContent = `Saved ${name} · ${result.W} × ${result.H} · ${fmtBytes(blob.size)}`;
  };
  shotEditor.append(card(null, shotInfo, h('div', { class: 'ed-stage' }, shotQuad.el), shotWarn,
    h('div', { class: 'row' },
      button('Find the print', async () => {
        const s = shots[sel]; if (!s) return;
        const r = await call<{ prints: FoundPrint[] }>({ op: 'find', photo: s.id });
        const best = r.prints.sort((a, b) => area(b.corners) - area(a.corners))[0];
        if (!best) throw new Error('No print was found on its own in this shot — drag the corners to its corners.');
        s.corners = best.corners; s.found = true; drawThumb(s); selectShot(sel); scheduleFuse();
      }, { small: true, icon: 'ScanLine', variant: 'ghost' }),
      button('Snap to its edges', async () => {
        const s = shots[sel]; if (!s) return;
        const r = await call<{ corners: number[]; edges: number }>({ op: 'snap', photo: s.id, corners: s.corners });
        if (r.edges < 4) toast('Not every edge of the print could be found near the corners — they were left as they are.', 'err');
        s.corners = r.corners; drawThumb(s); selectShot(sel); scheduleFuse();
      }, { small: true, icon: 'Magnet', variant: 'ghost', title: 'Move the corners onto the print’s own edges' }),
      button('', () => { if (sel < 0) return; const s = shots.splice(sel, 1)[0]; void call({ op: 'remove', photo: s.id }); renderGlare(); scheduleFuse(); }, { icon: 'Trash2', title: 'Remove this shot', variant: 'danger' })),
    note('Green: the print was found; orange: placed by hand. The first shot gives the picture its frame and its colours.')));
  clear(resultCard).append(card('The print', stack(
    h('div', { class: 'ed-stage al-stage' }, outCanvas),
    h('div', { class: 'row' },
      compare,
      button('', () => { turns = (turns + 3) % 4; scheduleFuse(); }, { icon: 'RotateCcw', title: 'Turn the print a quarter to the left' }),
      button('', () => { turns = (turns + 1) % 4; scheduleFuse(); }, { icon: 'RotateCw', title: 'Turn the print a quarter to the right' })),
    report, restoreTs[0], trimTs[0])));
  const pickShots = imagePicker({
    accept: 'image/*,.heic,.heif', multiple: true,
    label: ctx.isMobile ? 'Choose photos of the print' : 'Add photos of the print',
    hint: 'three or four of the same print, the phone tilted a little each time so that the shine moves — the whole print in each',
    onFiles: (f) => addShots(f).catch((e) => toast(errMsg(e), 'err')),
  });
  glareBox.append(
    card(null, stack(pickShots, strip,
      h('div', { class: 'row' }, button('Start over', () => { for (const s of shots) void call({ op: 'remove', photo: s.id }); shots.length = 0; turns = 0; renderGlare(); }, { small: true, variant: 'ghost', icon: 'RotateCcw', title: 'Remove all shots' })))),
    shotEditor, resultCard,
    actions(button(ctx.isMobile ? 'Save' : 'Save picture', () => saveFused(false), { variant: 'primary', icon: 'Download', title: 'Save the print as a JPEG' }),
      ctx.isMobile && 'share' in navigator ? button('Share', () => saveFused(true), { icon: 'Share2' }) : null));

  // ================================================================ several prints in one photo
  let sheet: Photo | null = null, cur = -1, printTimer = 0, printTok = 0;
  const boxes: PrintBox[] = [];
  const sheetCanvas = h('canvas', { class: 'ed-canvas al-sheet', role: 'img', 'aria-label': 'The photo with the prints found, numbered; the chosen one’s corners to drag' });
  const sheetQuad = quadEditor(sheetCanvas, (q) => { const b = boxes[cur]; if (!b || !sheet) return; b.corners = denorm(q, sheet.w, sheet.h); b.found = false; sheetCanvas.dataset.boxes = boxes.map((x) => x.corners.map((v) => v.toFixed(2)).join(',')).join(';'); schedulePrints(cur); });
  const sheetInfo = h('div', { class: 'muted small', 'aria-live': 'polite' });
  const sheetWarn = h('p', { class: 'err-text small', role: 'alert', hidden: true });
  const sheetEditor = h('div', { class: 'stack', hidden: true });
  const grid = h('div', { class: 'al-grid' });
  const results = resultList({ zipName: () => `${sheet ? baseName(sheet.name) : 'album'}-prints.zip`, isMobile: ctx.isMobile });
  const resultsCard = card('Saved', results.el);
  resultsCard.hidden = true;
  const drawSheet = () => {
    if (!sheet) return;
    paint(sheet.preview, sheetCanvas);
    sheetCanvas.dataset.boxes = boxes.map((b) => b.corners.map((v) => v.toFixed(2)).join(',')).join(';'); sheetCanvas.dataset.size = `${sheet.w}×${sheet.h}`; sheetCanvas.dataset.name = sheet.name;
    const g = sheetCanvas.getContext('2d')!, k = sheet.preview.width / sheet.w, fs = Math.max(14, sheet.preview.width / 40);
    boxes.forEach((b, i) => {
      const q = b.corners.map((v) => v * k);
      if (i !== cur) {
        g.strokeStyle = '#16a34a'; g.lineWidth = Math.max(2, sheet!.preview.width / 400); g.setLineDash([10, 6]);
        g.beginPath(); for (let j = 0; j < 4; j++) (j ? g.lineTo : g.moveTo).call(g, q[2 * j], q[2 * j + 1]); g.closePath(); g.stroke(); g.setLineDash([]);
      }
      const cx = (q[0] + q[2] + q[4] + q[6]) / 4, cy = (q[1] + q[3] + q[5] + q[7]) / 4;
      g.fillStyle = 'rgb(0 0 0 / 65%)'; g.beginPath(); g.arc(cx, cy, fs * 0.85, 0, 2 * Math.PI); g.fill();
      g.fillStyle = '#fff'; g.font = `bold ${fs}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(i + 1), cx, cy);
    });
  };
  const selectBox = (i: number) => {
    cur = boxes.length ? Math.max(0, Math.min(i, boxes.length - 1)) : -1;
    const b = boxes[cur];
    sheetQuad.el.hidden = !sheet;
    if (sheet) { drawSheet(); sheetQuad.quad = b ? norm(b.corners, sheet.w, sheet.h) : [0, 0, 1, 0, 1, 1, 0, 1]; }
    sheetQuad.el.classList.toggle('al-noquad', !b);
    sheetInfo.textContent = !sheet ? '' : boxes.length
      ? `Print ${cur + 1} of ${boxes.length} — drag its corners; tap another print to choose it.`
      : 'No print was found — lay them on a background of another colour (a dark cloth for pale prints), apart from each other; or add one and drag its corners.';
    renderGrid();
  };
  const renderGrid = () => clear(grid).append(...boxes.map((b, i) => h('figure', { class: ['al-print', i === cur && 'sel'] },
    h('button', { type: 'button', class: 'al-thumb', 'aria-label': `Print ${i + 1}: choose it to adjust its corners`, 'aria-pressed': String(i === cur), onclick: () => selectBox(i) },
      b.thumb ? h('img', { src: b.thumb, alt: '' }) : h('span', { class: 'muted small' }, '…'), h('span', { class: 'al-num' }, String(i + 1))),
    h('figcaption', { class: 'row' },
      button('', () => { b.turns = (b.turns + 3) % 4; schedulePrints(i); }, { small: true, icon: 'RotateCcw', title: `Turn print ${i + 1} a quarter to the left` }),
      button('', () => { b.turns = (b.turns + 1) % 4; schedulePrints(i); }, { small: true, icon: 'RotateCw', title: `Turn print ${i + 1} a quarter to the right` }),
      button('', () => void savePrint(i), { small: true, icon: ctx.isMobile ? 'Share2' : 'Download', title: `Save print ${i + 1}` })))));
  /** the prints' small pictures drawn again (all, or one) */
  const schedulePrints = (only = -1) => {
    clearTimeout(printTimer);
    printTimer = window.setTimeout(async () => {
      if (!sheet || !alive) return;
      const my = ++printTok, s = sheet;
      const bad = boxes.findIndex((b) => !convex(b.corners));
      sheetWarn.hidden = bad < 0; sheetWarn.textContent = bad < 0 ? '' : `Print ${bad + 1}: ${ROUND}`;
      for (const [i, b] of boxes.entries()) {
        if ((only >= 0 && i !== only) || !convex(b.corners)) continue;
        try {
          const r = await call<{ img: Img }>({ op: 'straight', photo: s.id, corners: b.corners, focal: s.focal, max: 360, turns: b.turns, ...opts() });
          if (!alive || my !== printTok || sheet !== s) return;
          const c = document.createElement('canvas'); paint(r.img, c); b.thumb = c.toDataURL('image/jpeg', 0.8);
        } catch (e) { b.thumb = ''; }
      }
      if (alive && my === printTok) { renderGrid(); drawSheet(); }
    }, 200);
  };
  const renderSheet = () => { sheetEditor.hidden = !sheet; selectBox(cur); if (!sheet) { results.clear(); resultsCard.hidden = true; clear(grid); } };
  const openSheet = async (files: File[]) => {
    const f = files[0]; if (!f) return;
    status.textContent = 'Finding the prints…';
    try {
      if (sheet) void call({ op: 'remove', photo: sheet.id });
      sheet = null; boxes.length = 0; results.clear(); resultsCard.hidden = true;
      const { photo, prints } = await addPhoto(f, SHEET);
      if (!alive) return;
      sheet = photo;
      for (const p of prints) boxes.push({ corners: p.corners, turns: 0, found: true, thumb: '' });
      status.textContent = prints.length ? `${prints.length} print${prints.length > 1 ? 's' : ''} found` : 'No print was found';
      cur = 0; renderSheet(); schedulePrints();
    } catch (e) { status.textContent = ''; toast(`${f.name}: ${errMsg(e)}`, 'err'); }
  };
  sheetCanvas.addEventListener('click', (e) => {
    if (!sheet) return;
    const r = sheetCanvas.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * sheet.w, y = ((e.clientY - r.top) / r.height) * sheet.h;
    const i = boxes.findIndex((b, k) => k !== cur && insideQuad(b.corners, x, y));
    if (i >= 0) selectBox(i);
  });
  const printFile = async (i: number) => {
    const b = boxes[i], s = sheet!;
    if (!convex(b.corners)) throw new Error(`Print ${i + 1}: ${ROUND}`);
    const r = await call<{ img: Img }>({ op: 'straight', photo: s.id, corners: b.corners, focal: s.focal, max: OUT, turns: b.turns, ...opts() });
    return { name: `${baseName(s.name)}-print-${i + 1}.jpg`, blob: await encodeImg(r.img, 'jpeg', 92), size: `${r.img.width}×${r.img.height}` };
  };
  const savePrint = async (i: number) => {
    try {
      const f = await printFile(i);
      ctx.isMobile ? await shareOrDownload(f.blob, f.name) : downloadBlob(f.blob, f.name);
    } catch (e) { toast(errMsg(e), 'err'); }
  };
  const saveAll = async () => {
    if (!sheet) throw new Error('Choose a photo or a scan of the prints first.');
    if (!boxes.length) throw new Error('No print to save — add one and drag its corners.');
    const files: Array<{ name: string; blob: Blob; size: string }> = [];
    try {
      for (let i = 0; i < boxes.length; i++) { status.textContent = `Saving print ${i + 1} of ${boxes.length}…`; files.push(await printFile(i)); }
    } finally { status.textContent = ''; }
    if (!alive) return;
    results.clear();
    for (const f of files) results.add(f.name, f.blob, f.size);
    resultsCard.hidden = false;
    if (files.length === 1) ctx.isMobile ? await shareOrDownload(files[0].blob, files[0].name) : downloadBlob(files[0].blob, files[0].name);
    else downloadBlob(await zipFiles(files), `${baseName(sheet.name)}-prints.zip`);
    status.textContent = `${files.length} print${files.length > 1 ? 's' : ''} saved`;
  };
  sheetEditor.append(card(null, sheetInfo, h('div', { class: 'ed-stage' }, sheetQuad.el), sheetWarn,
    h('div', { class: 'row' },
      button('', () => selectBox(cur - 1), { icon: 'ChevronLeft', title: 'The previous print' }),
      button('', () => selectBox(cur + 1), { icon: 'ChevronRight', title: 'The next print' }),
      button('Add a print', () => {
        if (!sheet) return;
        const w = sheet.w, hh = sheet.h;
        boxes.push({ corners: [0.35 * w, 0.35 * hh, 0.65 * w, 0.35 * hh, 0.65 * w, 0.65 * hh, 0.35 * w, 0.65 * hh], turns: 0, found: false, thumb: '' });
        selectBox(boxes.length - 1); schedulePrints(boxes.length - 1);
      }, { small: true, icon: 'Plus', variant: 'ghost' }),
      button('Snap to its edges', async () => {
        const b = boxes[cur]; if (!b || !sheet) return;
        const r = await call<{ corners: number[]; edges: number }>({ op: 'snap', photo: sheet.id, corners: b.corners });
        if (r.edges < 4) toast('Not every edge of the print could be found near its corners — they were left as they are.', 'err');
        b.corners = r.corners; selectBox(cur); schedulePrints(cur);
      }, { small: true, icon: 'Magnet', variant: 'ghost', title: 'Move the corners onto the print’s own edges' }),
      button('Find the prints again', async () => {
        if (!sheet) return;
        const r = await call<{ prints: FoundPrint[] }>({ op: 'find', photo: sheet.id });
        boxes.length = 0; for (const p of r.prints) boxes.push({ corners: p.corners, turns: 0, found: true, thumb: '' });
        status.textContent = `${r.prints.length} print${r.prints.length === 1 ? '' : 's'} found`; selectBox(0); schedulePrints();
      }, { small: true, icon: 'ScanLine', variant: 'ghost' }),
      button('', () => { if (cur < 0) return; boxes.splice(cur, 1); selectBox(cur); schedulePrints(); }, { icon: 'Trash2', title: 'Remove this print', variant: 'danger' })),
    note('Dashed: the other prints found — tap one to choose it. Each is saved on its own, at the photo’s own resolution.')));
  const pickSheet = imagePicker({
    accept: 'image/*,.heic,.heif', multiple: false,
    label: ctx.isMobile ? 'Choose a photo of the prints' : 'Choose a photo or a scan of the prints',
    hint: 'several prints on a table, an album’s page or a scanner’s glass — apart from each other, on a background of another colour',
    onFiles: (f) => openSheet(f).catch((e) => toast(errMsg(e), 'err')),
  });
  printsBox.append(
    card(null, stack(pickSheet)),
    sheetEditor,
    card('The prints', stack(grid, restoreTs[1], trimTs[1], note('On a scanner, put a sheet of dark paper over the prints instead of the white lid: their edges show, even where a print is white.'))),
    actions(button(ctx.isMobile ? 'Save all' : 'Save all prints', () => saveAll(), { variant: 'primary', icon: 'Images', title: 'Save every print as a JPEG (several: one .zip)' })),
    resultsCard);

  root.append(
    card(null, stack(field('What to scan', modeSeg), status)),
    glareBox, printsBox);
  showMode(); renderGlare(); renderSheet();
  return () => { alive = false; clearTimeout(fuseTimer); clearTimeout(printTimer); results.clear(); worker?.terminate(); };
};
