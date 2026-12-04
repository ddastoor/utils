// Social Media Sizer (potentials #92; owner, 21 Nov 2026): one photo → every size the platforms ask for at once — WhatsApp's profile photo
// and status, Instagram's posts (1 : 1, 4 : 5, 3 : 4), story, a carousel's slides and a profile grid's tiles, YouTube's thumbnail, LinkedIn's
// and X's banners and posts, Facebook's cover, the profile photos — each crop on the faces (BlazeFace, the Blur & Redact tab's), else on the
// busiest part (imgproc.wasm's p_busy_window); each moved and zoomed by hand; saved at its exact pixels (Squoosh's Lanczos, MozJPEG), one by
// one or all at once (a .zip on a PC, the share sheet on a phone). Nothing leaves the device; nothing is stored.
import { h, card, button, select, note, clear, actions, toast, errMsg, baseName, downloadBlob, canShareFiles, fmtBytes, slider, type Mount } from '../ui';
import { imageInput } from '../lib/imgtools';
import { imgprocDirect, type Img } from '../wasm/imgproc';
import { previewOf, resizeImg, encodeImg } from '../lib/imgio';
import { isMobile } from '../platform';
import { onLeave } from '../lifecycle';
import * as S from '../lib/socialsizes';
import type { Box, Size, PlatformId } from '../lib/socialsizes';
import './socialsizer.css';

/** a photo kept at most this long (a 3 × 3 grid's tiles need 3,240 × 4,320 of it; a phone's memory) */
const MAX_SIDE = 4320, MIN_SIDE = 100;
/** a phone's share sheet takes at most this many files at once (Chrome on Android) */
const SHARE_MAX = 10;
/** enlarged more than this: said under the card */
const ENLARGED = 1.15;
// kept while the page is open (nothing is stored)
const shown = new Set<PlatformId>(S.PLATFORMS.map((p) => p.id));
const layout: S.Layout = { slides: 3, slide: '4x5', rows: 3 };

type How = 'faces' | 'busy' | 'middle' | 'hand';
interface Crop { box: Box; how: How }
interface Photo { img: Img; name: string; pv: Img; small: Img; bmp: ImageBitmap | null }
interface CardRef { el: HTMLElement; cv: HTMLCanvasElement; line: HTMLElement; how: HTMLElement; warn: HTMLElement }

const platName = (id: PlatformId) => S.PLATFORMS.find((p) => p.id === id)!.name;
const intBox = (b: Box): Box => { const x = Math.round(b.x), y = Math.round(b.y); return { x, y, w: Math.round(b.x + b.w) - x, h: Math.round(b.y + b.h) - y }; };
/** a whole-pixel part of a picture (rows copied, nothing computed) */
function cut(img: Img, b: Box): Img {
  const x = Math.max(0, Math.min(img.width - 1, b.x)), y = Math.max(0, Math.min(img.height - 1, b.y));
  const w = Math.max(1, Math.min(img.width - x, b.w)), hh = Math.max(1, Math.min(img.height - y, b.h)), out = new Uint8ClampedArray(w * hh * 4);
  for (let r = 0; r < hh; r++) { const s = ((y + r) * img.width + x) * 4; out.set(img.data.subarray(s, s + w * 4), r * w * 4); }
  return { data: out, width: w, height: hh };
}

export const mount: Mount = (root) => {
  let alive = true, seq = 0;
  let photo: Photo | null = null;
  let faces: Box[] = [], facesDone = false, facesFailed = false;
  const crops = new Map<string, Crop>(), cards = new Map<string, CardRef>();
  const busyCache = new Map<string, { x: number; y: number } | null>();
  const status = h('p', { class: 'small sm-status', role: 'status', 'aria-live': 'polite' });
  const say = (t: string) => { status.textContent = t; };

  // ---------------------------------------------------------------- the platforms shown
  const chips = h('div', { class: 'sm-chips', role: 'group', 'aria-label': 'Platforms' });
  const drawChips = () => {
    clear(chips).append(...S.PLATFORMS.map((p, i) => {
      const on = shown.has(p.id), b = h('button', { type: 'button', class: `sm-chip${on ? ' on' : ''}`, 'aria-pressed': String(on) }, p.name);
      b.addEventListener('click', () => { if (shown.has(p.id)) shown.delete(p.id); else shown.add(p.id); drawChips(); drawCards(); (chips.children[i] as HTMLElement | undefined)?.focus(); });
      return b;
    }));
  };

  // ---------------------------------------------------------------- where each crop goes
  const shapeKey = (s: Size) => { const t = S.outSize(s, layout); return (t.w / t.h).toFixed(4); };
  const autoCrop = (s: Size): Crop => {
    const { width: w, height: hh } = photo!.img;
    const r = S.cropFor(s, layout, w, hh, faces, s.kind === 'round' ? null : busyCache.get(shapeKey(s)) ?? null);
    return { box: r.box, how: r.how };
  };
  /** the busiest window of every shape the sizes have, on a small copy (imgproc.wasm's p_busy_window) */
  const findBusy = async (my: number) => {
    const ip = await imgprocDirect();
    if (my !== seq || !photo) return;
    const { small, img } = photo, k = small.width / img.width;
    for (const s of S.SIZES) {
      if (s.kind === 'round' || busyCache.has(shapeKey(s))) continue;
      const big = S.cropAt(s, layout, small.width, small.height, 1, small.width / 2, small.height / 2);
      const b = ip.busyWindow(small, big.w, big.h);
      busyCache.set(shapeKey(s), b.detail > 0 ? { x: b.x / k, y: b.y / k } : null);
    }
  };
  /** every crop placed again by itself, but those placed by hand (unless `all`) */
  const recrop = (all = false) => { for (const s of S.SIZES) { const c = crops.get(s.id); if (all || !c || c.how !== 'hand') crops.set(s.id, autoCrop(s)); } };

  // ---------------------------------------------------------------- the cards
  const cardsBox = h('div', { class: 'sm-cards' });
  const drawPreview = (s: Size) => {
    const ref = cards.get(s.id), cr = crops.get(s.id);
    if (!ref || !cr || !photo) return;
    const t = S.outSize(s, layout), p = S.partsOf(s, layout), c = ref.cv;
    const scale = Math.min(1, 560 / t.w, 420 / t.h), W = Math.max(1, Math.round(t.w * scale)), H = Math.max(1, Math.round(t.h * scale));
    if (c.width !== W) c.width = W;
    if (c.height !== H) c.height = H;
    const g = c.getContext('2d')!, k = photo.pv.width / photo.img.width;
    g.clearRect(0, 0, W, H);
    if (photo.bmp) { g.imageSmoothingQuality = 'high'; g.drawImage(photo.bmp, cr.box.x * k, cr.box.y * k, cr.box.w * k, cr.box.h * k, 0, 0, W, H); }
    g.lineWidth = Math.max(1, W / 280);
    if (s.kind === 'round') { // the circle the platform shows: the corners dimmed
      g.fillStyle = 'rgb(0 0 0 / 50%)'; g.beginPath(); g.rect(0, 0, W, H); g.arc(W / 2, H / 2, W / 2, 0, Math.PI * 2, true); g.fill('evenodd');
    } else if (s.kind === 'story') { // the app's buttons over its top and bottom
      g.fillStyle = 'rgb(0 0 0 / 28%)'; g.fillRect(0, 0, W, 0.14 * H); g.fillRect(0, 0.8 * H, W, 0.2 * H);
    } else if (s.avatar) { // where the profile photo covers a banner, roughly
      g.save(); g.beginPath(); g.arc(s.avatar.cx * W, s.avatar.cy * H, s.avatar.r * W, 0, Math.PI * 2);
      g.fillStyle = 'rgb(0 0 0 / 40%)'; g.fill(); g.setLineDash([5, 4]); g.strokeStyle = 'rgb(255 255 255 / 90%)'; g.stroke(); g.restore();
    } else if (p.cols > 1 || p.rows > 1) { // the joints between slides or tiles, and the order they are posted in
      g.strokeStyle = 'rgb(255 255 255 / 90%)';
      for (let i = 1; i < p.cols; i++) { const x = (W * i) / p.cols; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
      for (let j = 1; j < p.rows; j++) { const y = (H * j) / p.rows; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
      const n = p.cols * p.rows, fs = Math.max(11, Math.min(28, Math.round(Math.min(W / p.cols, H / p.rows) / 5)));
      g.font = `600 ${fs}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      for (let i = 0; i < n; i++) {
        const cx = ((i % p.cols) + 0.5) * (W / p.cols), cy = (Math.floor(i / p.cols) + 0.5) * (H / p.rows);
        g.fillStyle = 'rgb(0 0 0 / 55%)'; g.beginPath(); g.arc(cx, cy, fs * 0.95, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#fff'; g.fillText(String(s.kind === 'grid' ? S.postNumber(i, n) : i + 1), cx, cy + 1);
      }
    }
    const big = S.enlargement(cr.box, t.w);
    ref.warn.textContent = big > ENLARGED ? `Enlarged ${big.toFixed(1)} ×: the photo has ${Math.round(cr.box.w).toLocaleString()} pixels across there — a larger photo, or less zoom, is sharper.` : '';
    ref.warn.hidden = big <= ENLARGED;
    ref.how.textContent = cr.how === 'hand' ? 'Placed by you.' : cr.how === 'faces' ? (faces.length === 1 ? 'On the face.' : 'On the faces.')
      : cr.how === 'busy' ? 'On the busiest part.' : facesDone ? 'In the middle.' : 'Looking for faces…';
    const b = intBox(cr.box);
    Object.assign(ref.el.dataset, { box: `${b.x},${b.y},${b.w},${b.h}`, how: cr.how, out: `${t.w}x${t.h}`, parts: `${p.cols}x${p.rows}` });
  };
  const sizeLine = (s: Size) => {
    const p = S.partsOf(s, layout), px = `${p.w.toLocaleString()} × ${p.h.toLocaleString()} px`;
    return s.kind === 'carousel' ? `${p.cols} slides of ${px}` : s.kind === 'grid' ? `${p.cols * p.rows} tiles of ${px}` : px;
  };
  const saveWords = (s: Size) => (s.kind === 'carousel' ? 'Save the slides' : s.kind === 'grid' ? 'Save the tiles' : 'Save');
  const cardOf = (s: Size) => {
    const plat = platName(s.platform);
    const cv = h('canvas', { class: `sm-prev${s.kind === 'round' ? ' round' : ''}`, role: 'img', 'aria-label': `Preview: ${plat} — ${s.name}` }) as HTMLCanvasElement;
    const line = h('p', { class: 'small sm-size' }, sizeLine(s)), how = h('p', { class: 'small muted sm-how' }), warn = h('p', { class: 'small sm-warn', hidden: true });
    const extra: HTMLElement[] = [];
    if (s.kind === 'carousel') {
      const n = select(Array.from({ length: S.MAX_SLIDES - S.MIN_SLIDES + 1 }, (_, i) => [String(i + S.MIN_SLIDES), `${i + S.MIN_SLIDES} slides`] as [string, string]), String(layout.slides), (v) => { layout.slides = +v; relayout(s); }, 'Slides');
      const shape = select(S.SLIDES.map((x) => [x.id, `Slides ${x.name}`] as [string, string]), layout.slide, (v) => { layout.slide = v; relayout(s); }, 'The slides’ shape');
      extra.push(h('div', { class: 'row sm-opts' }, n, shape));
    } else if (s.kind === 'grid') {
      extra.push(h('div', { class: 'row sm-opts' }, select([['1', '1 row of 3'], ['2', '2 rows of 3'], ['3', '3 rows of 3']], String(layout.rows), (v) => { layout.rows = +v; relayout(s); }, 'Rows')));
    }
    const el = h('article', { class: 'sm-card', 'data-id': s.id },
      h('h3', { class: 'sm-title' }, s.name),
      h('div', { class: 'sm-prev-wrap' }, cv),
      line, ...extra,
      h('p', { class: 'small muted sm-note' }, s.note), how, warn,
      h('div', { class: 'row sm-btns' },
        button('Adjust', () => openEditor(s), { icon: 'Crop', small: true, variant: 'ghost', title: `Move or zoom the crop: ${plat} — ${s.name}` }),
        button(saveWords(s), () => saveSizes([s]), { icon: 'Download', small: true, title: `${saveWords(s)}: ${plat} — ${s.name}` })));
    cards.set(s.id, { el, cv, line, how, warn });
    return el;
  };
  /** a carousel's or a grid's layout changed — its shape with it: its crop placed again */
  const relayout = (s: Size) => {
    if (!photo) return;
    const my = seq;
    crops.set(s.id, autoCrop(s));
    const ref = cards.get(s.id);
    if (ref) ref.line.textContent = sizeLine(s);
    drawPreview(s); countAll();
    void findBusy(my).then(() => { if (!alive || my !== seq) return; if (crops.get(s.id)?.how !== 'hand') crops.set(s.id, autoCrop(s)); drawPreview(s); });
  };
  const visible = () => S.SIZES.filter((s) => shown.has(s.platform));
  const countAll = () => {
    const list = visible(), n = list.reduce((a, s) => { const p = S.partsOf(s, layout); return a + p.cols * p.rows; }, 0);
    allLine.textContent = list.length ? `${list.length} ${list.length === 1 ? 'size' : 'sizes'} · ${n} ${n === 1 ? 'picture' : 'pictures'}` : '';
    saveAllB.disabled = !photo || !list.length;
  };
  const drawCards = () => {
    cards.clear(); clear(cardsBox);
    const list = visible();
    if (!list.length) cardsBox.append(h('p', { class: 'muted' }, 'Choose a platform above.'));
    for (const pl of S.PLATFORMS) {
      const of = list.filter((s) => s.platform === pl.id);
      if (of.length) cardsBox.append(h('section', { class: 'sm-plat', 'aria-label': pl.name }, h('h2', { class: 'sm-group' }, pl.name), h('div', { class: 'sm-grid' }, ...of.map(cardOf))));
    }
    for (const s of list) drawPreview(s);
    countAll();
  };
  const drawAll = () => { for (const s of visible()) drawPreview(s); };

  // ---------------------------------------------------------------- a crop moved or zoomed by hand
  const dlgTitle = h('h2', { class: 'sm-dlg-title', id: 'sm-dlg-title' });
  const dlg = h('dialog', { class: 'sm-dlg', 'aria-labelledby': 'sm-dlg-title' }) as HTMLDialogElement;
  const stageCv = h('canvas', { class: 'sm-stage-img', 'aria-hidden': 'true' }) as HTMLCanvasElement;
  const frameEl = h('div', { class: 'sm-frame', tabindex: '0', role: 'group', 'aria-label': 'The crop — drag it, or move it with the arrow keys; + and − zoom' });
  const stage = h('div', { class: 'sm-stage' }, stageCv, frameEl);
  let editing: Size | null = null;
  const zoomS = slider({ label: 'Zoom', min: 100, max: 500, step: 5, value: 100, unit: ' %', onInput: (v) => placeFrame(100 / v) });
  const zoomIn = zoomS.querySelector('input')!;
  const resetB = button('Back on the faces', () => { if (!editing) return; crops.set(editing.id, autoCrop(editing)); showFrame(); drawPreview(editing); }, { icon: 'Focus', small: true });
  dlg.append(h('div', { class: 'sm-dlg-head' }, dlgTitle, button('', () => dlg.close(), { icon: 'X', variant: 'ghost', title: 'Close' })),
    h('div', { class: 'sm-dlg-body' }, stage,
      h('div', { class: 'sm-dlg-side stack' }, zoomS, h('p', { class: 'small muted' }, 'Drag the frame, or move it with the arrow keys (Shift: further); + and − zoom.'),
        h('div', { class: 'row' }, resetB, button('Done', () => dlg.close(), { variant: 'primary' })))));
  document.body.append(dlg); // in the page's top layer; removed when the tab is left
  dlg.addEventListener('close', () => { const id = editing?.id; editing = null; if (id) (cards.get(id)?.el.querySelector('.sm-btns button') as HTMLElement | null)?.focus(); });
  const showFrame = () => {
    if (!editing || !photo) return;
    const b = crops.get(editing.id)!.box, { width: w, height: hh } = photo.img, p = S.partsOf(editing, layout), i = intBox(b);
    zoomS.value = Math.round(100 / S.zoomOf(editing, layout, w, hh, b));
    Object.assign(frameEl.style, { left: `${(b.x / w) * 100}%`, top: `${(b.y / hh) * 100}%`, width: `${(b.w / w) * 100}%`, height: `${(b.h / hh) * 100}%` });
    frameEl.classList.toggle('round', editing.kind === 'round');
    frameEl.style.setProperty('--cols', String(p.cols)); frameEl.style.setProperty('--rows', String(p.rows));
    // the joints between slides or tiles: lines between the cells only
    if (frameEl.childElementCount !== p.cols * p.rows || frameEl.dataset.cols !== String(p.cols)) {
      frameEl.dataset.cols = String(p.cols);
      clear(frameEl).append(...Array.from({ length: p.cols * p.rows }, (_, j) => h('span', { class: ['sm-cell', j % p.cols < p.cols - 1 && 'r', j < p.cols * (p.rows - 1) && 'b'] })));
    }
    dlg.dataset.box = `${i.x},${i.y},${i.w},${i.h}`;
  };
  /** the crop moved by (dx, dy) or zoomed to `zoom` (of the largest frame of its shape): kept inside the photo */
  const placeFrame = (zoom?: number, dx = 0, dy = 0) => {
    if (!editing || !photo) return;
    const cur = crops.get(editing.id)!.box, { width: w, height: hh } = photo.img;
    const box = S.cropAt(editing, layout, w, hh, zoom ?? S.zoomOf(editing, layout, w, hh, cur), cur.x + cur.w / 2 + dx, cur.y + cur.h / 2 + dy);
    crops.set(editing.id, { box, how: 'hand' });
    showFrame(); drawPreview(editing);
  };
  const openEditor = (s: Size) => {
    if (!photo) return;
    editing = s;
    dlgTitle.textContent = `${platName(s.platform)} — ${s.name}`;
    stage.style.setProperty('--ar', String(photo.img.width / photo.img.height));
    stageCv.width = photo.pv.width; stageCv.height = photo.pv.height;
    if (photo.bmp) stageCv.getContext('2d')!.drawImage(photo.bmp, 0, 0);
    resetB.setLabel(faces.length ? 'Back on the faces' : 'Place it by itself again');
    zoomIn.max = s.kind === 'round' ? '1000' : '500';
    showFrame();
    if (!dlg.open) dlg.showModal();
    frameEl.focus();
  };
  let drag: { id: number; x: number; y: number } | null = null;
  frameEl.addEventListener('pointerdown', (e) => { drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; frameEl.setPointerCapture(e.pointerId); e.preventDefault(); });
  frameEl.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id || !photo) return;
    const k = photo.img.width / Math.max(1, stage.getBoundingClientRect().width);
    const dx = (e.clientX - drag.x) * k, dy = (e.clientY - drag.y) * k;
    drag.x = e.clientX; drag.y = e.clientY;
    placeFrame(undefined, dx, dy);
  });
  const endDrag = () => { drag = null; };
  frameEl.addEventListener('pointerup', endDrag); frameEl.addEventListener('pointercancel', endDrag);
  frameEl.addEventListener('keydown', (e) => {
    if (!photo) return;
    const step = (e.shiftKey ? 0.1 : 0.02) * Math.max(photo.img.width, photo.img.height);
    const d: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (d[e.key]) { e.preventDefault(); placeFrame(undefined, d[e.key][0], d[e.key][1]); return; }
    if (e.key === '+' || e.key === '=' || e.key === '-' || e.key === '−') {
      e.preventDefault();
      const v = Math.min(+zoomIn.max, Math.max(100, zoomS.value + (e.key === '-' || e.key === '−' ? -25 : 25)));
      placeFrame(100 / v);
    }
  });

  // ---------------------------------------------------------------- saving
  const shareRow = h('div', { class: 'row sm-share' });
  /** a size's pictures: each tile of its crop at the size's pixels, a JPEG under the platform's limit (a grid's tiles by their posting order) */
  const picturesOf = async (s: Size): Promise<File[]> => {
    const p = S.partsOf(s, layout), n = p.cols * p.rows, out: File[] = [];
    const parts = S.tiles(crops.get(s.id)!.box, p.cols, p.rows);
    for (let i = 0; i < parts.length; i++) {
      const img = await resizeImg(cut(photo!.img, parts[i]), p.w, p.h);
      let blob = await encodeImg(img, 'jpeg', 90);
      for (const q of [82, 74, 66, 58]) { if (!s.maxBytes || blob.size <= s.maxBytes) break; blob = await encodeImg(img, 'jpeg', q); }
      const part = n > 1 ? (s.kind === 'grid' ? S.postNumber(i, n) : i + 1) : 0;
      out.push(new File([blob], S.fileName(photo!.name, s, p.w, p.h, part, n), { type: 'image/jpeg' }));
    }
    return s.kind === 'grid' ? out.sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true })) : out;
  };
  /** a phone: the pictures to the share sheet, at most SHARE_MAX at a time — the first in this tap where the browser still allows it, the
   *  others (or all, where it does not) a tap each */
  const share = async (files: File[]) => {
    const batches: File[][] = [];
    for (let i = 0; i < files.length; i += SHARE_MAX) batches.push(files.slice(i, i + SHARE_MAX));
    const left = new Set(batches.map((_, i) => i));
    const words = (i: number) => (batches.length === 1 ? (files.length === 1 ? 'Share the picture' : `Share the ${files.length} pictures`)
      : `Share pictures ${i * SHARE_MAX + 1}–${Math.min(files.length, (i + 1) * SHARE_MAX)} of ${files.length}`);
    const draw = () => {
      clear(shareRow).append(...[...left].map((i) => button(words(i), async () => {
        try { await navigator.share({ files: batches[i] }); left.delete(i); draw(); say(left.size ? `Shared — ${left.size === 1 ? 'one more to go' : `${left.size} more to go`}.` : 'Shared.'); }
        catch (e: any) { if (e?.name !== 'AbortError') throw e; }
      }, { icon: 'Share2', variant: 'primary' })));
    };
    try { await navigator.share({ files: batches[0] }); left.delete(0); }
    catch (e: any) { if (e?.name === 'AbortError') { say(''); clear(shareRow); return; } }
    draw();
    say(left.size === batches.length ? `${files.length} ${files.length === 1 ? 'picture is' : 'pictures are'} ready — tap “${words(0)}”.`
      : left.size ? `Shared ${SHARE_MAX} — the share sheet takes ${SHARE_MAX} at a time: tap for the next ones.` : `Shared ${files.length === 1 ? 'the picture' : `${files.length} pictures`}.`);
  };
  const saveSizes = async (list: Size[], all = false) => {
    if (!photo) return;
    const my = seq, files: Array<{ s: Size; f: File }> = [];
    clear(shareRow);
    try {
      let i = 0;
      for (const s of list) {
        say(`Making the pictures — ${platName(s.platform)}: ${s.name}${list.length > 1 ? ` (${++i} of ${list.length})` : ''}…`);
        for (const f of await picturesOf(s)) files.push({ s, f });
        if (!alive || my !== seq) return;
      }
      const fs = files.map((x) => x.f), total = fs.reduce((a, f) => a + f.size, 0);
      if (isMobile && canShareFiles(fs.slice(0, SHARE_MAX))) return await share(fs);
      if (fs.length === 1) { downloadBlob(fs[0], fs[0].name); say(`Saved ${fs[0].name} (${fmtBytes(fs[0].size)}).`); return; }
      // a .zip — with a folder a platform when it holds every size
      const { zipSync } = await import('fflate');
      const z: Record<string, [Uint8Array, { level: 0 }]> = {};
      for (const x of files) z[`${all ? `${platName(x.s.platform)}/` : ''}${x.f.name}`] = [new Uint8Array(await x.f.arrayBuffer()), { level: 0 }];
      const name = `${baseName(photo.name).replace(/[\\/:*?"<>|]+/g, '-') || 'photo'}-${all ? 'social-media' : list[0].slug}.zip`;
      const zip = new Blob([zipSync(z) as BlobPart], { type: 'application/zip' });
      if (!alive || my !== seq) return;
      downloadBlob(zip, name);
      say(`Saved ${name}: ${fs.length} pictures (${fmtBytes(total)}).`);
    } catch (e) {
      if (!alive || my !== seq) return;
      say(''); toast(errMsg(e), 'err');
    }
  };
  const saveAllB = button(isMobile ? 'Save all' : 'Save all (.zip)', () => saveSizes(visible(), true), { icon: 'Download', variant: 'primary', title: 'Every size shown, as JPEGs' });
  saveAllB.disabled = true;
  const allLine = h('span', { class: 'small muted sm-all' });

  // ---------------------------------------------------------------- a photo
  const open = async (img: Img, file: File) => {
    if (Math.min(img.width, img.height) < MIN_SIDE) { toast(`The photo is too small (${img.width} × ${img.height}): at least ${MIN_SIDE} pixels a side.`, 'err'); return; }
    const my = ++seq;
    const kept = Math.max(img.width, img.height) > MAX_SIDE ? previewOf(img, MAX_SIDE) : img;
    const pv = previewOf(kept, 1400), small = previewOf(pv, 480);
    let bmp: ImageBitmap | null = null;
    try { bmp = await createImageBitmap(new ImageData(new Uint8ClampedArray(pv.data), pv.width, pv.height)); } catch { /* no preview */ }
    if (!alive || my !== seq) { bmp?.close(); return; }
    photo?.bmp?.close();
    if (dlg.open) dlg.close();
    photo = { img: kept, name: file.name, pv, small, bmp };
    faces = []; facesDone = false; facesFailed = false; busyCache.clear(); crops.clear(); clear(shareRow);
    delete work.dataset.ready;
    layout.slides = S.suggestSlides(kept.width, kept.height, layout.slide);
    recrop(true);
    work.hidden = false;
    say('Looking for faces…');
    drawCards();
    // the busiest parts (a moment), then the faces (BlazeFace — fetched the first time; on a copy of at most 2,000 px)
    try { await findBusy(my); } catch { /* the middle, then */ }
    if (!alive || my !== seq) return;
    recrop(); drawAll();
    try {
      const { detectFaces } = await import('./redact');
      const found = await detectFaces(previewOf(kept, 2000));
      if (!alive || my !== seq) return;
      faces = found.map((f) => ({ x: f.x * kept.width, y: f.y * kept.height, w: f.w * kept.width, h: f.h * kept.height }));
    } catch { facesFailed = true; }
    if (!alive || my !== seq) return;
    facesDone = true;
    recrop(); drawAll();
    Object.assign(work.dataset, { faces: String(faces.length), facesAt: faces.map((f) => [f.x, f.y, f.w, f.h].map(Math.round).join(',')).join(';'), ready: String(my) });
    say(faces.length ? `${faces.length === 1 ? 'A face' : `${faces.length} faces`} found: every crop is placed on ${faces.length === 1 ? 'it' : 'them'}. Adjust any by hand.`
      : facesFailed ? 'The face finder could not be fetched: each crop holds the photo’s busiest part. Adjust any by hand.'
        : 'No face found: each crop holds the photo’s busiest part. Adjust any by hand.');
  };
  const picker = imageInput((img, file) => open(img, file), {
    label: 'Choose a photo', more: 'Choose another photo', paste: true,
    hint: 'a portrait, a group, a place, a product — or drop / paste one · JPG, PNG, WebP, HEIC…',
  });

  drawChips();
  const work = h('div', { class: 'stack', hidden: true },
    card('The sizes', h('div', { class: 'stack' }, chips, status, cardsBox)),
    actions(saveAllB, allLine, shareRow));
  root.append(card(null, h('div', { class: 'stack' }, picker.el, note('Every picture is made on this device; the photo is not sent anywhere.'))), work);
  const leave = () => {
    if (!alive) return;
    alive = false; seq++;
    if (dlg.open) dlg.close();
    dlg.remove(); picker.dispose(); photo?.bmp?.close(); photo = null;
  };
  onLeave('socialsizer', leave);
  return leave;
};
