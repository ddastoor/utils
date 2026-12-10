// Handwriting Analysis (potentials #103; owner, 21 Nov 2026: "a new app … that scans a handwritten page by a human and then studies the
// handwriting and gives an analysis of the person's character. Basically, handwriting analysis."). A photo (or the camera) of a handwritten
// page → the page found (the Doc Scanner's finder) and straightened at 8 px a millimetre on its paper's size, turned the right way up (the
// ascenders against the descenders) → measured by imgproc.wasm (wasm/imgproc/hand.c, in the imgproc worker): letter height and zones,
// slant, the lines' direction, spacing, margins, the pen, joins, loops → a profile (src/lib/handwriting.ts), the page with what was
// measured drawn on it, and what graphology traditionally reads into it — for fun, said plainly: studies have not shown it reads
// character. Nothing leaves the device; nothing is stored.
import { h, card, field, button, select, input, toggle, stack, note, clear, actions, toast, errMsg, baseName, shareOrDownload, downloadBlob, type Mount } from '../ui';
import { isMobile } from '../platform';
import { imageInput, quadEditor } from '../lib/imgtools';
import { imgproc, imgprocDirect, type Img, type Imgproc } from '../wasm/imgproc';
import { previewOf, encodeImg } from '../lib/imgio';
import { readExif } from '../lib/exif';
import { focalPx, snapSearch } from '../lib/measure';
import { realEdges, holdsText } from '../lib/pagecrop';
import { onLeave } from '../lifecycle';
import {
  named, profile, readings, reportText, guessPaper, maybeUpsideDown, uprightness, crossness, isWriting, PAPERS, PX_MM, DISCLAIMER,
  type Feats, type Profile, type Reading,
} from '../lib/handwriting';
import './handwriting.css';

type PaperId = string; // a PAPERS id, 'custom' or 'part'
interface Photo { img: Img; name: string; focal: number }
interface Result { page: Img; f: Feats; geo: Float32Array; mmPx: number | null; prof: Profile; read: Reading[]; paper: string; turned: number; byHand: boolean }

// kept while the page is open (nothing is stored)
let marks = true, customW = 170, customH = 240;
/** a photo's longest side kept (a phone's 12 MP photo is made smaller; the page is straightened from it) */
const MAX_SIDE = 3200;
/** a photo without the page's edges is measured at most this long (its sizes are relative: the same at any scale — measured) */
const PART_SIDE = 1600;

/** the corners turned a quarter r times: the page's top-left is the photo's r-th corner (TL, TR, BR, BL) */
const turnQuad = (c: number[], r: number) => { const o = c.slice(); for (let i = 0; i < 4; i++) { const j = (i + r) % 4; o[2 * i] = c[2 * j]; o[2 * i + 1] = c[2 * j + 1]; } return o; };
const side = (c: number[], i: number) => { const j = (i + 1) % 4; return Math.hypot(c[2 * j] - c[2 * i], c[2 * j + 1] - c[2 * i + 1]); };
const norm = (q: number[], w: number, h: number) => q.map((v, i) => v / (i % 2 ? h : w));
/** how the page was turned to be read: a quarter either way — it lay sideways in the photo — or a half */
const turnedWords = (t: number, byHand = false) => (!(t % 4) ? '' : byHand ? `turned by hand ${['', 'a quarter', 'a half', 'three quarters'][t % 4]} round`
  : t % 2 ? 'it lay sideways in the photo: turned upright' : 'it was upside down: turned over');
const denorm = (q: number[], w: number, h: number) => q.map((v, i) => v * (i % 2 ? h : w));

export const mount: Mount = (root) => {
  let alive = true, seq = 0, photo: Photo | null = null, quad: number[] | null = null, found = '', turns = 0, paper: PaperId = 'a4';
  let ip: Imgproc | null = null, result: Result | null = null, timer = 0, done = 0;
  /** the reader turned the page with the button: their turn stands (no turning over by the ascenders and the tails) */
  let byHand = false;
  onLeave('handwriting', () => { alive = false; clearTimeout(timer); });

  const status = h('div', { class: 'field-hint hw-status', role: 'status', 'aria-live': 'polite' });
  const say = (t: string) => { status.textContent = t; };

  // ---------------------------------------------------------------- the photo and the page's outline
  const photoCanvas = h('canvas', { class: 'hw-photo', 'aria-label': 'The photo, with the page\'s outline' }) as HTMLCanvasElement;
  const qe = quadEditor(photoCanvas, (q) => { if (!photo) return; quad = denorm(q, photo.img.width, photo.img.height); found = 'set by hand'; schedule(); });
  const drawPhoto = () => {
    if (!photo) return;
    const pv = previewOf(photo.img, 1100);
    photoCanvas.width = pv.width; photoCanvas.height = pv.height;
    photoCanvas.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(pv.data), pv.width, pv.height), 0, 0);
  };
  const paperOpts: Array<[string, string]> = [...PAPERS.map((p): [string, string] => [p.id, p.name]), ['custom', 'Another size…'], ['part', 'Only part of a page is in the photo (no millimetres)']];
  const paperSel = select(paperOpts, paper, (v) => {
    paper = v;
    if (v !== 'part' && !quad && photo) { // no outline yet: the whole photo, its corners to drag onto the page's
      const { width: w, height: h } = photo.img;
      quad = [0, 0, w, 0, w, h, 0, h]; qe.quad = norm(quad, w, h); found = 'the whole photo — drag the corners onto the page\'s corners';
    }
    syncPaper(); schedule();
  }, 'Paper');
  const wIn = input({ type: 'number', value: customW, min: 50, max: 600, step: 1, onInput: (v) => { const x = +v; if (x >= 50 && x <= 600) { customW = x; schedule(); } } }) as HTMLInputElement;
  const hIn = input({ type: 'number', value: customH, min: 50, max: 600, step: 1, onInput: (v) => { const x = +v; if (x >= 50 && x <= 600) { customH = x; schedule(); } } }) as HTMLInputElement;
  const customRow = h('div', { class: 'row hw-custom', hidden: true }, field('Width (mm)', wIn), field('Height (mm)', hIn));
  const syncPaper = () => {
    paperSel.value = paper;
    customRow.hidden = paper !== 'custom';
    qe.el.hidden = !photo || paper === 'part';
  };
  const paperMm = (): { w: number; h: number; name: string } | null => {
    if (paper === 'part') return null;
    if (paper === 'custom') return { w: customW, h: customH, name: `${customW} × ${customH} mm` };
    const p = PAPERS.find((x) => x.id === paper) || PAPERS[0];
    return { w: p.w, h: p.h, name: p.name.replace(/ \(.*\)$/, '') };
  };
  const findBtn = button('Find the page again', () => { void findPage(); }, { icon: 'ScanLine', variant: 'ghost' });
  const turnBtn = button('Turn a quarter', () => { turns = (turns + 1) % 4; byHand = true; schedule(); }, { icon: 'RotateCw', variant: 'ghost', title: 'When the page was read sideways or upside down' });

  // ---------------------------------------------------------------- the results
  const summary = h('div', { class: 'hw-summary' });
  const sectionsBox = h('div', { class: 'hw-sections' });
  const pageCanvas = h('canvas', { class: 'hw-page', role: 'img', 'aria-label': 'The page, with what was measured drawn on it' }) as HTMLCanvasElement;
  const legend = h('div', { class: 'hw-legend small' },
    h('span', { class: 'hw-key hw-key-base' }, 'baseline'), h('span', { class: 'hw-key hw-key-x' }, 'letters\' height'),
    h('span', { class: 'hw-key hw-key-asc' }, 'tall letters'), h('span', { class: 'hw-key hw-key-desc' }, 'tails'), h('span', { class: 'hw-key hw-key-word' }, 'words'));
  const marksToggle = toggle('Show what was measured', marks, (v) => { marks = v; drawPage(); });
  const readBox = h('div', { class: 'hw-readings' });
  const resultBox = h('div', { class: 'stack', hidden: true },
    card('Measured', stack(summary, sectionsBox)),
    card('The page, measured', stack(marksToggle, h('div', { class: 'hw-page-wrap' }, pageCanvas), legend)),
    card('What graphology reads into it — for fun', stack(note(DISCLAIMER, 'warn'), readBox)));

  const renderResult = (r: Result) => {
    clear(summary); clear(sectionsBox); clear(readBox);
    summary.append(h('p', null, `${r.prof.lines} ${r.prof.lines === 1 ? 'line' : 'lines'}, ${r.prof.words} ${r.prof.words === 1 ? 'word' : 'words'}`,
      r.mmPx ? ` · measured on ${r.paper}` : ' · sizes relative to the letters\' height (the page\'s edges are not in the photo)',
      turnedWords(r.turned, r.byHand) ? ` · ${turnedWords(r.turned, r.byHand)}` : ''));
    for (const s of r.prof.sections) {
      const rows = s.rows.map((row) => h('div', { class: 'hw-row' },
        h('div', { class: 'hw-label' }, row.label, row.note ? h('span', { class: 'hw-note' }, row.note) : null),
        h('div', { class: 'hw-value' }, row.value),
        row.band ? h('span', { class: 'hw-band' }, row.band) : h('span')));
      sectionsBox.append(h('section', { class: 'hw-section', 'data-id': s.id }, h('h3', null, s.title), ...rows));
    }
    const titles = Object.fromEntries(r.prof.sections.map((s) => [s.id, s.title]));
    const sectionOf = (id: string) => ({ size: 'size', upper: 'size', lower: 'size', sizeCV: 'size', slant: 'slant', slantSD: 'slant', base: 'base', wave: 'base', wordGap: 'spacing', lineGap: 'spacing', left: 'margins', drift: 'margins', right: 'margins', stroke: 'pen', dark: 'pen', joined: 'connection', ascLoops: 'loops', descLoops: 'loops' } as Record<string, string>)[id] || id;
    const groups = new Map<string, Reading[]>();
    for (const x of r.read) { const g = sectionOf(x.section); groups.set(g, [...(groups.get(g) || []), x]); }
    if (!r.read.length) readBox.append(h('p', { class: 'muted' }, 'Too little writing was found for a reading.'));
    for (const [g, xs] of groups) readBox.append(h('section', { class: 'hw-reading' }, h('h3', null, titles[g] || g), h('ul', null, ...xs.map((x) => h('li', null, x.text)))));
    resultBox.hidden = false;
    drawPage();
  };

  const drawPage = () => {
    const r = result; if (!r) return;
    const k = Math.min(1, 900 / r.page.width), W = Math.round(r.page.width * k), H = Math.round(r.page.height * k);
    pageCanvas.width = W; pageCanvas.height = H;
    const g = pageCanvas.getContext('2d')!;
    const src = document.createElement('canvas'); src.width = r.page.width; src.height = r.page.height;
    src.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(r.page.data), r.page.width, r.page.height), 0, 0);
    g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, W, H);
    pageCanvas.dataset.lines = String(r.prof.lines);
    if (!marks) return;
    const lw = Math.max(1, 1.6 * k * (r.page.width / 1000));
    const line = (x0: number, y0: number, x1: number, y1: number, colour: string, dash: number[] = []) => {
      g.strokeStyle = colour; g.lineWidth = lw; g.setLineDash(dash); g.beginPath(); g.moveTo(x0 * k, y0 * k); g.lineTo(x1 * k, y1 * k); g.stroke();
    };
    // (drawn on the photographed page — light paper in either theme)
    const cBase = '#d62828', cX = '#1d6fd6', cAsc = '#2a9d3c', cDesc = '#e07a10', cWord = 'rgba(110,110,130,.55)';
    for (let i = 0; i < r.geo.length; i += 10) {
      const t = r.geo[i];
      if (t === 2) { // a word: its box
        g.strokeStyle = cWord; g.lineWidth = Math.max(1, lw * 0.6); g.setLineDash([]);
        g.strokeRect(r.geo[i + 2] * k, r.geo[i + 3] * k, (r.geo[i + 4] - r.geo[i + 2]) * k, (r.geo[i + 5] - r.geo[i + 3]) * k);
      }
    }
    for (let i = 0; i < r.geo.length; i += 10) {
      if (r.geo[i] !== 1) continue; // a line: its baseline, the letters' height, the tall letters and the tails
      const x0 = r.geo[i + 2], x1 = r.geo[i + 3], ya = r.geo[i + 4], yb = r.geo[i + 5], xh = r.geo[i + 6], asc = r.geo[i + 7], desc = r.geo[i + 8];
      line(x0, ya, x1, yb, cBase);
      line(x0, ya - xh, x1, yb - xh, cX);
      if (asc > 0) line(x0, ya - asc, x1, yb - asc, cAsc, [6, 5]);
      if (desc > 0) line(x0, ya + desc, x1, yb + desc, cDesc, [6, 5]);
    }
    g.setLineDash([]);
  };

  // ---------------------------------------------------------------- measuring
  const schedule = () => { clearTimeout(timer); timer = window.setTimeout(() => { void measure(); }, 350); };
  const warp = async (c: number[], W: number, Hh: number) => (ip ??= await imgprocDirect()).warp(photo!.img, c, W, Hh);
  /** the page's shape in the photo: its side TL→TR against its side TL→BL (the corners and the lens) */
  const shapeOf = (q: number[], ipd: Imgproc) => {
    const { width: w, height: h } = photo!.img;
    const r = ipd.rectShape(q, w / 2, h / 2, photo!.focal || focalPx(26, w, h));
    return r?.ratio && r.ratio > 0 ? r.ratio : (side(q, 0) + side(q, 2)) / (side(q, 1) + side(q, 3));
  };
  const measure = async () => {
    if (!photo) return;
    const my = ++seq, P = paperMm();
    say('Measuring the handwriting…');
    try {
      const ipd = ip ??= await imgprocDirect();
      type Try = { t: number; page: Img; m: { feat: Float32Array; geo: Float32Array }; f: Feats };
      let read: (t: number) => Promise<Try>;
      if (P && quad) {
        // the page straightened at 8 px a mm, turned t quarters: its long side across when the side the turn puts across is the long one
        const q = quad, ratio = shapeOf(q, ipd), long = Math.max(P.w, P.h), short = Math.min(P.w, P.h);
        read = async (t) => {
          const across = (ratio > 1) !== (t % 2 === 1), W = Math.round((across ? long : short) * PX_MM), Hh = Math.round((across ? short : long) * PX_MM);
          const page = await warp(turnQuad(q, t), W, Hh), m = await imgproc('handMeasure', page, {});
          return { t, page, m, f: named(m.feat) };
        };
      } else {
        // no page edges: the photo as it is (made smaller), turned t quarters
        const img0 = previewOf(photo.img, PART_SIDE);
        read = async (t) => {
          const page = t % 4 ? ipd.orient(img0, [1, 6, 3, 8][t % 4]) : img0, m = await imgproc('handMeasure', page, {});
          return { t, page, m, f: named(m.feat) };
        };
      }
      let best: Try;
      if (byHand) best = await read(turns % 4);
      else {
        // which way the page reads: as it lies and turned a quarter — the way whose lines run along the writing — then the right way up
        const a = await read(0); if (!alive || my !== seq) return;
        const b = await read(1); if (!alive || my !== seq) return;
        best = crossness(b.f) < crossness(a.f) ? b : a;
        if (maybeUpsideDown(best.f)) {
          const c = await read(best.t + 2); if (!alive || my !== seq) return;
          if (uprightness(c.f) > uprightness(best.f)) best = c;
        }
      }
      if (!alive || my !== seq) return;
      turns = best.t % 4;
      finish(my, best.page, best.f, best.m.geo, P && quad ? 1 / PX_MM : null, P && quad ? P.name : '');
    } catch (e) {
      if (!alive || my !== seq) return;
      say(''); toast(errMsg(e), 'err');
    }
  };
  const finish = (my: number, page: Img, f: Feats, geo: Float32Array, mmPx: number | null, paperName: string) => {
    if (!alive || my !== seq) return;
    // what was measured, for a reader of the page (and the tests): the paper, the turn, the page's corners in the photo
    Object.assign(work.dataset, { measured: String(++done), paper, turns: String(turns), quad: quad && paper !== 'part' ? quad.map((v) => v.toFixed(1)).join(',') : '' });
    if (!isWriting(f)) {
      result = null; resultBox.hidden = true;
      say(f.lines === -1 ? 'Out of memory — try a smaller photo.' : 'No handwriting was found in the photo — a photo of a written page, in good light, the page filling most of it.');
      return;
    }
    const prof = profile(f, mmPx, page.width);
    result = { page, f, geo, mmPx, prof, read: readings(prof), paper: paperName, turned: turns, byHand };
    const tw = turnedWords(turns, byHand);
    const where = mmPx ? (found ? `The page: ${found}.` : '') : 'Sizes are measured against the letters\' height (no page edges to give millimetres).';
    say(`${where} ${tw ? `${tw[0].toUpperCase()}${tw.slice(1)}.` : ''} ${f.lines < 3 ? 'Only a few lines: the measures are rough — a whole page tells more.' : ''}`.replace(/\s+/g, ' ').trim());
    renderResult(result);
  };

  // ---------------------------------------------------------------- a photo in
  /** the paper whose shape the whole picture has (a flatbed scan, a page cropped by a scanning app), within 1.5 % */
  const paperOfShape = (w: number, h: number) => {
    const r = Math.min(w, h) / Math.max(w, h);
    return PAPERS.find((p) => Math.abs(p.w / p.h / r - 1) <= 0.015) || null;
  };
  const findPage = async () => {
    if (!photo) return;
    const my = ++seq, { width: w, height: h } = photo.img;
    say('Finding the page (the page finder is fetched once, about 5 MB)…');
    const ipd = ip ??= await imgprocDirect();
    const small = previewOf(photo.img, 1100);
    const [{ SIZE, startQuad }, pf] = await Promise.all([import('../lib/pagefind'), import('../lib/pagefind-client')]);
    let model: Awaited<ReturnType<typeof pf.findPage>> | null = null;
    try { model = await pf.findPage(ipd.resizeArea(small, SIZE, SIZE).data); } catch { /* the outline of the paper alone */ }
    if (!alive || my !== seq) return;
    const st = startQuad(model, ipd.detectQuad(small), small.width, small.height);
    turns = 0; byHand = false;
    // a page's outline: paper lighter than what lies round it on two edges and more, and nearly all the writing inside it — in a
    // close-up the finders outline a stretch of the page itself, cutting through the words (measured: the close-up's outline left
    // half its letters outside and stepped on no edge)
    let q: number[] | null = null;
    if (st.from !== 'whole') {
      const cs = denorm(st.quad, small.width, small.height);
      if (realEdges(ipd.quadSteps(small, cs)) >= 2 && holdsText(ipd.quadText(small, cs))) {
        q = denorm(st.quad, w, h);
        // snapped onto the paper's own edges at the photo's resolution (the finder's corners are a 224 px look's, a few pixels in)
        const search = snapSearch(w, h), sn = ipd.snapQuad(photo.img, q, search);
        let moved = 0;
        for (let k = 0; k < 4; k++) moved = Math.max(moved, Math.hypot(sn.corners[2 * k] - q[2 * k], sn.corners[2 * k + 1] - q[2 * k + 1]));
        if (sn.edges >= 3 && moved <= 1.5 * search) q = sn.corners;
        // an outline of no paper's shape is no sheet of paper (a cat's head, a square drawing): not a page
        if (!guessPaper(shapeOf(q, ipd))) q = null;
      }
    }
    const fill = q ? null : paperOfShape(w, h);
    if (!q && !fill) {
      quad = null; found = ''; paper = 'part'; delete work.dataset.ratio;
    } else {
      quad = q || [0, 0, w, 0, w, h, 0, h];
      found = !q ? 'the whole picture (a scan of the page)' : st.from === 'model' ? 'found' : 'found by its outline';
      // its paper by its true shape — the corners and the lens (the photo's own, else a phone's main camera: the lens is hardly to be
      // found from a page seen nearly square on) — else by the outline's sides; which way it reads is found when it is measured
      const ratio = q ? shapeOf(q, ipd) : w / h;
      const guess = fill || guessPaper(ratio);
      const same = (a: string, b: string) => { const x = PAPERS.find((p) => p.id === a), y = PAPERS.find((p) => p.id === b); return !!x && !!y && Math.abs(x.w / x.h - y.w / y.h) < 0.01; };
      if (guess && !same(paper, guess.id)) paper = guess.id; // A4, A5 and B5 share a shape: the reader's choice among them stays
      Object.assign(work.dataset, { ratio: ratio.toFixed(4) });
      qe.quad = norm(quad, w, h);
    }
    syncPaper();
    await measure();
  };
  const open = async (img: Img, file: File) => {
    const my = ++seq;
    const kept = Math.max(img.width, img.height) > MAX_SIDE ? previewOf(img, MAX_SIDE) : img;
    const f35 = (await readExif(file).catch(() => null))?.focal35;
    if (!alive || my !== seq) return;
    photo = { img: kept, name: file.name, focal: focalPx(f35, kept.width, kept.height) };
    result = null; resultBox.hidden = true; work.hidden = false;
    drawPhoto(); syncPaper();
    photoCanvas.scrollIntoView({ block: 'start' });
    await findPage();
  };
  const picker = imageInput((img, file) => open(img, file), {
    label: 'Choose a photo of a handwritten page', more: 'Choose another photo',
    hint: 'the whole page in the photo for sizes in millimetres, in good light, the phone held straight above it — or drop / paste one',
  });

  // ---------------------------------------------------------------- out
  const copyBtn = button('Copy the report', async () => {
    if (!result) return;
    try { await navigator.clipboard.writeText(reportText(result.prof, result.read, result.paper)); toast('Copied.', 'ok'); } catch { toast('The browser did not let the page copy.', 'err'); }
  }, { icon: 'Copy', variant: 'ghost' });
  const saveBtn = button('Save the page', async () => {
    if (!result || !photo) return;
    const blob = await new Promise<Blob | null>((ok) => pageCanvas.toBlob(ok, 'image/jpeg', 0.9)) ?? await encodeImg(result.page, 'jpeg', 88);
    const name = `${baseName(photo.name)}-handwriting.jpg`;
    if (isMobile) await shareOrDownload(blob, name); else downloadBlob(blob, name); // a PC's Chrome on Windows has a share sheet too: a PC downloads
  }, { icon: 'Download' });

  const work = h('div', { class: 'stack', hidden: true },
    card('The page', stack(
      h('div', { class: 'hw-photo-wrap' }, qe.el),
      h('div', { class: 'row hw-paper' }, field('Paper', paperSel), findBtn, turnBtn), customRow, status,
      note('Drag the corners onto the page\'s corners if the outline is off. The paper\'s size gives the millimetres: A4, A5 and B5 have the same shape — choose yours.'))),
    resultBox,
    actions(saveBtn, copyBtn));
  root.append(
    card(null, stack(picker.el, note('A page of your own handwriting, or one you are allowed to study. The photo stays on this device.'))),
    work);
  return () => { alive = false; clearTimeout(timer); };
};
