// Measure from a Photo (potentials #80; PC + phones): a reference of known size lying flat in the photo — an A4 sheet, a bank card, a
// rupee note, a floor tile — and anything on the same flat surface measured from it: a window, a wall, a table, a TV. The reference's
// corners are found by the Doc Scanner's finder (DocCornerNet, else the paper's outline) or tapped, and snapped to its edges
// (imgproc's p_snap_quad, whichever side is lighter); which way round it lies is read from its corners (p_rect_shape: Zhang and He,
// with the lens from the photo's EXIF where it says it); every point tapped maps onto the surface by one homography (p_measure), each
// measurement with its 95 % range from how surely the corners and points could be placed and the reference's own tolerance. Lengths,
// width × height (a screen's size in inches), areas; cm, m, mm, feet and inches; the photo with the measurements and the surface drawn
// straight saved as pictures. Nothing at open: imgproc and the finder with the first photo. Nothing is stored or sent.
import { h, button, note, select, toast, downloadBlob, canShareFiles, field, input, errMsg, baseName, type Mount } from '../ui';
import { imageInput } from '../lib/imgtools';
import { imgprocDirect, type Img } from '../wasm/imgproc';
import type { Found } from '../lib/pagefind';
import { readExif } from '../lib/exif';
import { previewOf } from '../lib/imgio';
import { onLeave } from '../lifecycle';
import {
  REFS, UNITS, orientRef, orderCorners, isConvexQuad, fmtLen, placeSigma, focalPx, roundLen,
  polyArea, seedSearch, snapSearch, cornerSigma, describe, type Unit, type Measured, type Kind,
} from '../lib/measure';
import './measure.css';

type Tool = 'ref' | Kind;
interface Item { id: number; kind: Kind; pts: number[][]; sig: number; m: Measured | null }
const KIND_ID: Record<Kind, 0 | 1 | 2> = { line: 0, area: 1, rect: 2 };
const KIND_NAME: Record<Kind, string> = { line: 'Length', rect: 'Width × height', area: 'Area' };
/** "an A4 sheet", "a card", "a ₹500 note" */
const an = (word: string) => (/^[AEIOU8]/i.test(word) && !/^(un|eu)/i.test(word) ? 'an' : 'a');
const COLORS = ['#e8590c', '#1c7ed6', '#2b8a3e', '#c2255c', '#7048e8', '#0c8599', '#a61e4d', '#5c940d'];
/** the longest side a photo is kept at (16 megapixels at 4 : 3) */
const MAX_SIDE = 4096;
/** the page finder's corners taken only when they make the reference's shape within this (12 %): a window or a door is no A4 sheet */
const FOUND_SHAPE = 0.12;

// kept while the page is open (another tab and back): the reference, the unit, a size typed in
let keptRef = 'a4', keptUnit: Unit = 'cm', keptCustom = { w: 100, h: 100 };

export const mount: Mount = (root, ctx) => {
  const phone = ctx.isMobile;
  let alive = true, ip: Awaited<ReturnType<typeof imgprocDirect>> | null = null;
  let photo: { img: Img; bmp: ImageBitmap; name: string; focal: number } | null = null, photoSeq = 0;
  let quad: number[] | null = null, snapped = 0, quadSig = 2, turned = false;
  let refId = keptRef, unit = keptUnit;
  let items: Item[] = [], nextId = 1, tool: Tool = 'line', draft: number[][] = [];
  let base = 1, zoom = 1, ox = 0, oy = 0; // photo px at the canvas's top left: (ox, oy); css px = (photo px − o) × base × zoom
  let cursor: number[] | null = null, held: { item: number; pt: number } | null = null; // the keyboard's crosshair, the point it holds
  let cornersOnly = false; // "Tap its corners": the four corners, not the reference found from the first tap
  let dragging: { item: number; pt: number; x: number; y: number } | null = null; // item −1: the reference's corners

  // ---------------------------------------------------------------- the reference
  const curRef = () => (refId === 'custom' ? { id: 'custom', name: `${keptCustom.w} × ${keptCustom.h} mm`, short: 'reference', w: Math.min(keptCustom.w, keptCustom.h), h: Math.max(keptCustom.w, keptCustom.h), tol: [1, 1] as [number, number] } : REFS.find((r) => r.id === refId) ?? REFS[0]);
  /** the reference along the photo: W along its first side (TL → TR), H along the second, their tolerances, how far its corners'
   *  shape is from the reference's */
  const refDims = () => {
    const r = curRef();
    if (!quad || !ip || !photo) return null;
    const shape = ip.rectShape(quad, photo.img.width / 2, photo.img.height / 2, photo.focal);
    let o = orientRef(shape, r.w, r.h);
    if (turned) o = { W: o.H, H: o.W, off: shape ? Math.abs(shape.ratio / (o.H / o.W) - 1) : NaN };
    const tol: [number, number] = o.W === r.w ? [r.tol[0], r.tol[1]] : [r.tol[1], r.tol[0]];
    return { ...o, tol, ref: r };
  };

  // ---------------------------------------------------------------- the canvas: the photo, the reference, the measurements
  const canvas = h('canvas', { class: 'ms-canvas', tabindex: '0', role: 'application',
    'aria-label': 'The photo. Tap to place points. With the keyboard: the arrow keys move a crosshair, Enter places a point or picks up the one under it, Escape lets go; + and − zoom.' }) as HTMLCanvasElement;
  const stage = h('div', { class: 'ms-stage' }, canvas);
  const said = h('div', { class: 'small ms-said', 'aria-live': 'polite' });
  const hint = h('p', { class: 'ms-hint', 'aria-live': 'polite' });
  const warn = h('div', { class: 'ms-warn' });
  const s = () => base * zoom;
  const toCss = (p: number[]) => [(p[0] - ox) * s(), (p[1] - oy) * s()];
  const toPhoto = (x: number, y: number) => [x / s() + ox, y / s() + oy];
  const clampView = () => {
    if (!photo) return;
    const cw = canvas.clientWidth / s(), ch = canvas.clientHeight / s();
    ox = Math.min(Math.max(0, photo.img.width - cw), Math.max(0, ox)); oy = Math.min(Math.max(0, photo.img.height - ch), Math.max(0, oy));
  };
  const layout = () => {
    if (!photo) return;
    const wmax = stage.clientWidth || 600, hmax = Math.max(260, Math.min(window.innerHeight * (phone ? 0.62 : 0.72), window.innerHeight - (phone ? 250 : 200)));
    base = Math.min(wmax / photo.img.width, hmax / photo.img.height);
    const cw = Math.round(photo.img.width * base), ch = Math.round(photo.img.height * base), dpr = devicePixelRatio || 1;
    canvas.style.width = `${cw}px`; canvas.style.height = `${ch}px`;
    canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr);
    clampView(); draw();
  };
  const zoomAt = (f: number, cx = canvas.clientWidth / 2, cy = canvas.clientHeight / 2) => {
    const p = toPhoto(cx, cy);
    zoom = Math.min(16, Math.max(1, zoom * f));
    ox = p[0] - cx / s(); oy = p[1] - cy / s();
    clampView(); draw();
  };
  const handleR = () => (phone ? 22 : 13);
  const pointsOf = (): Array<{ item: number; pt: number; p: number[] }> => [
    ...(quad ? [0, 1, 2, 3].map((i) => ({ item: -1, pt: i, p: [quad![2 * i], quad![2 * i + 1]] })) : []),
    ...items.flatMap((it) => it.pts.map((p, i) => ({ item: it.id, pt: i, p }))),
  ];
  const hitAt = (x: number, y: number) => {
    let best: { item: number; pt: number } | null = null, bd = handleR() + 6;
    for (const q of pointsOf()) { const c = toCss(q.p), d = Math.hypot(c[0] - x, c[1] - y); if (d <= bd) { bd = d; best = { item: q.item, pt: q.pt }; } } // ties: the newest shape's (drawn on top)
    return best;
  };
  const colorOf = (it: Item) => COLORS[(it.id - 1) % COLORS.length];
  const saidOf = (it: Item) => describe(it.kind, it.m, unit);
  /** beside its shape on the photo: its number and value, a question mark when too uncertain to give */
  const labelOf = (it: Item) => { const d = saidOf(it); return `${d.short}${d.unsure ? ' ?' : ''}`; };
  const drawLabel = (g: CanvasRenderingContext2D, text: string, x: number, y: number, color: string, scale = 1) => {
    g.font = `600 ${Math.round(14 * scale)}px system-ui, sans-serif`;
    const w = g.measureText(text).width + 12 * scale, hh = 22 * scale;
    const lx = Math.min(Math.max(2, x - w / 2), g.canvas.width / (g.getTransform().a || 1) - w - 2), ly = y - hh - 8 * scale;
    g.fillStyle = 'rgba(0, 0, 0, .74)'; g.beginPath(); g.roundRect(lx, ly, w, hh, 6 * scale); g.fill();
    g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.fillText(text, lx + 6 * scale, ly + hh / 2 + 0.5);
    g.strokeStyle = color; g.lineWidth = 2 * scale; g.beginPath(); g.moveTo(lx + 2 * scale, ly + hh); g.lineTo(lx + w - 2 * scale, ly + hh); g.stroke();
  };
  /** the reference and the measurements, onto a context whose units are what `at` gives (the screen's or the saved picture's) */
  const overlay = (g: CanvasRenderingContext2D, at: (p: number[]) => number[], k: number, handles: boolean) => {
    const dims = refDims();
    if (quad) {
      const q = [0, 1, 2, 3].map((i) => at([quad![2 * i], quad![2 * i + 1]]));
      g.lineJoin = 'round';
      g.strokeStyle = 'rgba(0, 0, 0, .55)'; g.lineWidth = 4 * k; g.beginPath(); q.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); g.stroke();
      g.strokeStyle = '#ffd43b'; g.lineWidth = 2 * k; g.stroke();
      if (handles) for (const p of q) { g.fillStyle = 'rgba(255, 212, 59, .35)'; g.beginPath(); g.arc(p[0], p[1], handleR(), 0, 7); g.fill(); g.strokeStyle = '#ffd43b'; g.lineWidth = 2; g.stroke(); }
      if (dims) {
        const top = q.reduce((a, b) => (a[1] < b[1] ? a : b));
        drawLabel(g, `${dims.ref.short}: ${fmtLen(dims.W, 'mm').replace(' mm', '')} × ${fmtLen(dims.H, 'mm')}`, top[0], top[1], '#ffd43b', k);
      }
    }
    for (const it of items) {
      const c = colorOf(it), P = it.pts.map(at);
      g.strokeStyle = 'rgba(0, 0, 0, .55)'; g.lineWidth = 5 * k; g.beginPath();
      P.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
      if (it.kind !== 'line') g.closePath();
      g.stroke(); g.strokeStyle = c; g.lineWidth = 2.5 * k; g.stroke();
      if (it.kind === 'area') { g.fillStyle = `${c}33`; g.fill(); }
      for (const p of P) { g.fillStyle = c; g.beginPath(); g.arc(p[0], p[1], handles ? 5 : 4 * k, 0, 7); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 1.5 * k; g.stroke(); }
      if (handles) for (const p of P) { g.strokeStyle = `${c}aa`; g.lineWidth = 1.5; g.beginPath(); g.arc(p[0], p[1], handleR(), 0, 7); g.stroke(); }
      const mx = P.reduce((a, p) => a + p[0], 0) / P.length, my = Math.min(...P.map((p) => p[1]));
      drawLabel(g, `${items.indexOf(it) + 1} · ${labelOf(it)}`, it.kind === 'line' ? (P[0][0] + P[1][0]) / 2 : mx, it.kind === 'line' ? Math.min(P[0][1], P[1][1]) : my, c, k);
    }
  };
  const draw = () => {
    if (!photo) return;
    const g = canvas.getContext('2d')!, dpr = canvas.width / (canvas.clientWidth || 1);
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, canvas.width, canvas.height);
    g.setTransform(dpr * s(), 0, 0, dpr * s(), -ox * dpr * s(), -oy * dpr * s());
    g.imageSmoothingQuality = 'high';
    g.drawImage(photo.bmp, 0, 0);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    overlay(g, toCss, 1, true);
    // the shape being made
    if (draft.length) {
      const P = draft.map(toCss), c = tool === 'ref' ? '#ffd43b' : COLORS[(nextId - 1) % COLORS.length];
      g.strokeStyle = c; g.lineWidth = 2; g.setLineDash([6, 4]); g.beginPath(); P.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.stroke(); g.setLineDash([]);
      for (const p of P) { g.fillStyle = c; g.beginPath(); g.arc(p[0], p[1], 6, 0, 7); g.fill(); g.strokeStyle = '#000'; g.lineWidth = 1; g.stroke(); }
    }
    // the keyboard's crosshair
    if (cursor && document.activeElement === canvas) {
      const c = toCss(cursor);
      g.strokeStyle = '#000'; g.lineWidth = 3; g.beginPath(); g.moveTo(c[0] - 14, c[1]); g.lineTo(c[0] + 14, c[1]); g.moveTo(c[0], c[1] - 14); g.lineTo(c[0], c[1] + 14); g.stroke();
      g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.stroke();
    }
    // the loupe: four times larger round the point being placed
    const lp = dragging ? (dragging.item === -1 ? [quad![2 * dragging.pt], quad![2 * dragging.pt + 1]] : items.find((i) => i.id === dragging!.item)?.pts[dragging.pt]) : held && cursor ? cursor : null;
    if (lp) loupe(g, lp);
    canvas.dataset.s = String(s()); canvas.dataset.ox = String(ox); canvas.dataset.oy = String(oy);
    canvas.dataset.quad = quad ? quad.map((v) => v.toFixed(2)).join(',') : '';
  };
  const loupe = (g: CanvasRenderingContext2D, p: number[]) => {
    const c = toCss(p), R = phone ? 62 : 54, mag = 4;
    let lx = c[0] - (phone ? 0 : 80), ly = c[1] - (phone ? 110 : 80);
    if (ly - R < 0) ly = c[1] + (phone ? 110 : 80);
    if (lx - R < 0) lx = c[0] + 80;
    if (lx + R > canvas.clientWidth) lx = c[0] - 80;
    g.save(); g.beginPath(); g.arc(lx, ly, R, 0, 7); g.clip();
    g.fillStyle = '#000'; g.fillRect(lx - R, ly - R, 2 * R, 2 * R);
    const k = s() * mag, dpr = canvas.width / (canvas.clientWidth || 1);
    g.setTransform(dpr * k, 0, 0, dpr * k, dpr * (lx - p[0] * k), dpr * (ly - p[1] * k));
    g.imageSmoothingEnabled = false;
    g.drawImage(photo!.bmp, 0, 0);
    g.imageSmoothingEnabled = true;
    g.restore();
    g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.arc(lx, ly, R, 0, 7); g.stroke();
    g.strokeStyle = '#e03131'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(lx - 12, ly); g.lineTo(lx + 12, ly); g.moveTo(lx, ly - 12); g.lineTo(lx, ly + 12); g.stroke();
  };

  // ---------------------------------------------------------------- measuring
  const recompute = (full = true, only?: Item) => {
    const dims = refDims();
    for (const it of only ? [only] : items) it.m = dims && quad && isConvexQuad(corners()) ? ip!.measure(quad, dims.W, dims.H, dims.tol, it.pts, KIND_ID[it.kind], quadSig, it.sig, full ? 400 : 1) : null;
    if (full) { renderList(); renderWarn(); }
    draw();
  };
  const corners = () => (quad ? [0, 1, 2, 3].map((i) => [quad![2 * i], quad![2 * i + 1]]) : []);
  /** the reference's corners snapped to its own edges (the side its edges step to, then each sample's strongest step that way: a tile's
   *  own edge, not the far side of its joint) — a little way round corners found from a tap, further round corners found by the page
   *  finder, tapped or dragged */
  const snap = (seeded = false) => {
    if (!quad || !photo || !ip) return;
    const { width: w, height: h } = photo.img;
    const r = ip.snapQuad(photo.img, quad, seeded ? seedSearch(w, h) : snapSearch(w, h), true);
    snapped = r.edges;
    if (r.edges >= 3) { quad = r.corners; quadSig = cornerSigma(r.rms, r.points); }
  };
  const setQuad = (q: number[], how: string, seeded = false) => {
    quad = q; turned = false; snapped = 0; quadSig = placeSigma(1 / s()); cornersOnly = false;
    snap(seeded);
    if (tool === 'ref') tool = 'line';
    syncTools(); recompute();
    say(`The ${curRef().short}: ${how}${snapped >= 3 ? ', its corners snapped to its edges' : ''}. ${items.length ? '' : 'Now tap where a length starts, then where it ends.'}`);
  };
  const finish = (pts: number[][]) => {
    const kind = tool as Kind;
    const it: Item = { id: nextId++, kind, pts: kind === 'rect' ? orderCorners(pts) : pts, sig: placeSigma(1 / s()), m: null };
    items.push(it); draft = [];
    recompute(true, it); renderList(); renderWarn(); syncTools();
    const d = saidOf(it);
    say(`${KIND_NAME[kind]} ${items.length}: ${d.main}${d.detail ? ` — ${d.detail}` : ''}`);
  };
  const tapAt = (p: number[]) => {
    if (!photo) return;
    if (tool === 'ref') {
      if (!draft.length && ip && !cornersOnly) { // a tap inside the reference finds it (its corners then snapped to its edges)
        const r = ip.seedQuad(photo.img, p[0], p[1]);
        if (r) { setQuad(r.corners, 'found where you tapped', true); return; }
      }
      draft.push(p);
      if (draft.length === 4) { const q = orderCorners(draft); draft = []; setQuad(q.flat(), 'its corners tapped'); return; }
      syncTools(); draw(); return;
    }
    if (!quad) { say('Place the reference first: tap its four corners.'); tool = 'ref'; syncTools(); tapAt(p); return; }
    if (tool === 'area' && draft.length >= 3) {
      const first = toCss(draft[0]), here = toCss(p);
      if (Math.hypot(first[0] - here[0], first[1] - here[1]) < handleR() + 6) { finish(draft); return; }
    }
    draft.push(p);
    if (tool === 'line' && draft.length === 2) { finish(draft); return; }
    if (tool === 'rect' && draft.length === 4) { finish(draft); return; }
    syncTools(); draw();
  };

  // ---------------------------------------------------------------- pointers: tap, drag a point, pan, pinch
  const pts = new Map<number, { x: number; y: number; x0: number; y0: number }>();
  let pinch0 = 0, zoom0 = 1, moved = false, panning = false;
  const local = (e: PointerEvent) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  canvas.addEventListener('pointerdown', (e) => {
    if (!photo) return;
    canvas.setPointerCapture(e.pointerId);
    const [x, y] = local(e);
    pts.set(e.pointerId, { x, y, x0: x, y0: y });
    moved = false; panning = false;
    if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch0 = Math.hypot(a.x - b.x, a.y - b.y); zoom0 = zoom; dragging = null; draw(); return; }
    const hit = hitAt(x, y);
    if (hit) { dragging = { ...hit, x, y }; draw(); }
  });
  canvas.addEventListener('pointermove', (e) => {
    const q = pts.get(e.pointerId);
    if (!q) return;
    const [x, y] = local(e), dx = x - q.x, dy = y - q.y;
    q.x = x; q.y = y;
    if (Math.hypot(x - q.x0, y - q.y0) > 8) moved = true;
    if (pts.size === 2 && pinch0 > 0) {
      const [a, b] = [...pts.values()], mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      zoomAt((zoom0 * Math.hypot(a.x - b.x, a.y - b.y) / pinch0) / zoom, mx, my);
      return;
    }
    if (dragging) {
      const p = toPhoto(x, y);
      if (dragging.item === -1) { quad![2 * dragging.pt] = p[0]; quad![2 * dragging.pt + 1] = p[1]; snapped = 0; quadSig = placeSigma(1 / s()); recompute(false); }
      else { const it = items.find((i) => i.id === dragging!.item)!; it.pts[dragging.pt] = p; it.sig = placeSigma(1 / s()); recompute(false, it); }
      return;
    }
    if (moved && zoom > 1) { panning = true; ox -= dx / s(); oy -= dy / s(); clampView(); draw(); }
  });
  const up = (e: PointerEvent) => {
    const q = pts.get(e.pointerId);
    pts.delete(e.pointerId);
    if (pts.size < 2) pinch0 = 0;
    if (!q) return;
    if (dragging) {
      const d = dragging; dragging = null;
      // a tap on a point (no drag) places a new one there — handles lie close together on a phone's small photo
      if (!moved && e.type === 'pointerup') { draw(); tapAt(toPhoto(q.x, q.y)); return; }
      if (d.item === -1) { if (!isConvexQuad(corners())) say('The reference’s four corners cross — move them to its corners.'); recompute(); }
      else recompute(true);
      return;
    }
    if (!moved && !panning && e.type === 'pointerup') tapAt(toPhoto(q.x, q.y));
  };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', (e) => {
    if (!photo || !e.ctrlKey) return; // the page scrolls; Ctrl + the wheel zooms
    e.preventDefault();
    const [x, y] = [e.offsetX, e.offsetY];
    zoomAt(Math.exp(-e.deltaY / 300), x, y);
  }, { passive: false });
  canvas.addEventListener('keydown', (e) => {
    if (!photo) return;
    const step = (e.shiftKey ? 10 : 1) / s() * (held ? 0.5 : 1);
    if (!cursor) cursor = toPhoto(canvas.clientWidth / 2, canvas.clientHeight / 2);
    const mv = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, number[]>)[e.key];
    if (mv) {
      cursor = [Math.min(photo.img.width, Math.max(0, cursor[0] + mv[0] * step * (e.shiftKey ? 1 : 2))), Math.min(photo.img.height, Math.max(0, cursor[1] + mv[1] * step * (e.shiftKey ? 1 : 2)))];
      if (held) {
        if (held.item === -1) { quad![2 * held.pt] = cursor[0]; quad![2 * held.pt + 1] = cursor[1]; snapped = 0; quadSig = placeSigma(1 / s()); }
        else { const it = items.find((i) => i.id === held!.item); if (it) { it.pts[held.pt] = cursor.slice(); it.sig = placeSigma(1 / s()); } }
        recompute(false);
      }
      const c = toCss(cursor); // keep it in view
      if (c[0] < 20 || c[1] < 20 || c[0] > canvas.clientWidth - 20 || c[1] > canvas.clientHeight - 20) { ox = cursor[0] - canvas.clientWidth / 2 / s(); oy = cursor[1] - canvas.clientHeight / 2 / s(); clampView(); }
      draw(); e.preventDefault(); return;
    }
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (held) { held = null; recompute(); say('Put down.'); return; }
      const c = toCss(cursor), hit = hitAt(c[0], c[1]);
      if (hit) { held = hit; const p = hit.item === -1 ? [quad![2 * hit.pt], quad![2 * hit.pt + 1]] : items.find((i) => i.id === hit.item)!.pts[hit.pt]; cursor = p.slice(); say('Picked up: the arrow keys move it, Enter puts it down.'); draw(); return; }
      tapAt(cursor.slice()); return;
    }
    if (e.key === 'Escape') { if (held) { held = null; recompute(); } else if (draft.length) { draft = []; hintNow(); draw(); } return; }
    if (e.key === '+' || e.key === '=') { zoomAt(1.4, ...toCss(cursor) as [number, number]); e.preventDefault(); }
    else if (e.key === '-' || e.key === '_') { zoomAt(1 / 1.4, ...toCss(cursor) as [number, number]); e.preventDefault(); }
    else if (e.key === '0') { zoom = 1; ox = oy = 0; clampView(); draw(); }
  });
  canvas.addEventListener('focus', () => { if (photo && !cursor) cursor = toPhoto(canvas.clientWidth / 2, canvas.clientHeight / 2); draw(); });
  canvas.addEventListener('blur', () => { held = null; draw(); });

  // ---------------------------------------------------------------- the controls
  const refSel = select<string>([...REFS.map((r): [string, string] => [r.id, r.name]), ['custom', 'Something else of a size I know…']], refId, (v) => { refId = keptRef = v; customRow.hidden = v !== 'custom'; turned = false; recompute(); }, 'The reference in the photo');
  const cw = input({ type: 'number', value: keptCustom.w, min: 1, step: 'any', attrs: { 'aria-label': 'Its width in mm' }, onInput: (v) => { const n = +v; if (n > 0) { keptCustom = { ...keptCustom, w: n }; recompute(); } } });
  const chh = input({ type: 'number', value: keptCustom.h, min: 1, step: 'any', attrs: { 'aria-label': 'Its height in mm' }, onInput: (v) => { const n = +v; if (n > 0) { keptCustom = { ...keptCustom, h: n }; recompute(); } } });
  const customRow = h('div', { class: 'row ms-custom', hidden: refId !== 'custom' }, field('Width (mm)', cw), field('Height (mm)', chh));
  const unitSel = select(UNITS, unit, (v) => { unit = keptUnit = v; renderList(); draw(); }, 'Units');
  const findBtn = button('Find it again', () => void findRef(), { icon: 'ScanSearch', variant: 'ghost' });
  const tapRefBtn = button('Tap its corners', () => { tool = 'ref'; cornersOnly = true; draft = []; syncTools(); hintNow(); canvas.focus(); }, { icon: 'Pointer', variant: 'ghost' });
  const snapBtn = button('Snap to its edges', () => { snap(false); recompute(); say(snapped >= 3 ? `Snapped: ${snapped} of its 4 edges found.` : 'Its edges could not be found — place the corners by hand.'); }, { icon: 'Magnet', variant: 'ghost' });
  const turnBtn = button('Turn it', () => { turned = !turned; recompute(); const d = refDims(); if (d) say(`The reference taken as ${fmtLen(d.W, 'mm')} along its first side.`); }, { icon: 'RotateCw', variant: 'ghost', title: 'The reference the other way round: its long side where its short side was' });
  const toolBtns = (['line', 'rect', 'area'] as Kind[]).map((k) => {
    const b = button(KIND_NAME[k], () => { tool = k; draft = []; syncTools(); hintNow(); draw(); }, { icon: k === 'line' ? 'Ruler' : k === 'rect' ? 'RectangleHorizontal' : 'Pentagon' });
    b.dataset.kind = k;
    return b;
  });
  const doneBtn = button('Close the shape', () => { if (draft.length >= 3) finish(draft); }, { icon: 'Check', variant: 'primary' });
  const cancelBtn = button('Cancel', () => { draft = []; hintNow(); draw(); syncTools(); }, { icon: 'X', variant: 'ghost' });
  const toolBar = h('div', { class: 'actions ms-tools' }, ...toolBtns);
  const syncTools = () => {
    toolBtns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.kind === tool)));
    doneBtn.hidden = !(tool === 'area' && draft.length >= 3); cancelBtn.hidden = !draft.length;
    hintNow();
  };
  const zoomOut = button('', () => zoomAt(1 / 1.4), { icon: 'ZoomOut', title: 'Zoom out' });
  const zoomIn = button('', () => zoomAt(1.4), { icon: 'ZoomIn', title: 'Zoom in' });
  const fitBtn = button('Whole photo', () => { zoom = 1; ox = oy = 0; clampView(); draw(); }, { icon: 'Maximize', variant: 'ghost' });
  zoomOut.setAttribute('aria-label', 'Zoom out'); zoomIn.setAttribute('aria-label', 'Zoom in');

  const hintNow = () => {
    const r = curRef();
    if (!photo) { hint.textContent = ''; return; }
    if (tool === 'ref') { hint.textContent = draft.length ? `Corner ${draft.length + 1} of 4 of the ${r.short} — tap it (zoom in to place it surely).` : cornersOnly ? `Tap the four corners of the ${r.short}, in any order.` : `Tap the ${r.short} — anywhere on it — to find it, or tap its four corners.`; return; }
    if (!quad) { hint.textContent = `Place the ${r.short} first: tap its four corners.`; return; }
    if (tool === 'line') hint.textContent = draft.length ? 'Now tap where the length ends.' : items.length ? 'Tap where a length starts, then where it ends. Drag a point to move it.' : `Check that the yellow outline sits on the ${r.short}'s edges (drag a corner if not) — then tap where a length starts, and where it ends.`;
    else if (tool === 'rect') hint.textContent = draft.length ? `Corner ${draft.length + 1} of 4 — tap it.` : 'Tap the four corners of a window, a door, a screen — its width, height and diagonal.';
    else hint.textContent = draft.length >= 3 ? 'Tap the next corner — or the first one again (or “Close the shape”) to finish.' : 'Tap round the shape, corner by corner; tap the first corner again to close it.';
  };
  const say = (t: string) => { said.textContent = t; };

  // ---------------------------------------------------------------- the list of measurements
  const list = h('ol', { class: 'ms-list' });
  const listCard = h('div', { class: 'stack ms-results' });
  const renderList = () => {
    list.replaceChildren(...items.map((it, i) => {
      const m = it.m, c = colorOf(it);
      const d = saidOf(it), main = d.main, more = d.detail;
      const del = button('', () => { items = items.filter((x) => x.id !== it.id); renderList(); draw(); say(`${KIND_NAME[it.kind]} ${i + 1} removed.`); }, { icon: 'Trash2', variant: 'ghost', title: `Remove ${KIND_NAME[it.kind].toLowerCase()} ${i + 1}` });
      del.setAttribute('aria-label', `Remove ${KIND_NAME[it.kind].toLowerCase()} ${i + 1}`);
      return h('li', { class: 'ms-item', 'data-kind': it.kind },
        h('span', { class: 'ms-dot', style: `background:${c}` }),
        h('div', { class: 'ms-what' }, h('div', { class: 'ms-name' }, `${i + 1} · ${KIND_NAME[it.kind]}`), h('div', { class: d.unsure ? 'ms-val ms-unsure' : 'ms-val' }, main), more ? h('div', { class: 'small muted ms-more' }, more) : null),
        del);
    }));
    listCard.hidden = !items.length;
    copyBtn.disabled = !items.length;
  };
  const renderWarn = () => {
    const d = refDims(), r = curRef(), notes: Node[] = [];
    if (quad && !isConvexQuad(corners())) notes.push(note('The reference’s four corners cross — drag them onto its corners.', 'warn'));
    else if (d && Number.isFinite(d.off) && d.off > 0.08 && r.w !== r.h) notes.push(note(`Its corners make a shape ${Math.round(d.off * 100)} % off ${an(r.short)} ${r.short}’s — check that they sit on its corners, that it lies flat, and that the reference chosen is the one in the photo (“Turn it” if it lies the other way round).`, 'warn'));
    if (quad && photo) {
      const c = corners(), short = Math.min(...c.map((p, i) => Math.hypot(p[0] - c[(i + 1) % 4][0], p[1] - c[(i + 1) % 4][1])));
      if (short < 90) notes.push(note(`The ${r.short} is small in the photo (${Math.round(short)} pixels across): what lies far from it is measured roughly — come closer, or use a larger reference.`, 'warn'));
    }
    if (quad) notes.push(h('p', { class: 'small muted' }, `${snapped >= 3 ? `Snapped to its edges (${snapped} of 4). ` : ''}${r.note ? `${r.note[0].toUpperCase()}${r.note.slice(1)}. ` : ''}Only what lies on the same flat surface as the ${r.short} is measured right — a wall with a sheet taped to it, a table with a card on it.`));
    warn.replaceChildren(...notes);
    refBox.hidden = !photo;
  };

  // ---------------------------------------------------------------- saving
  let shot: File | null = null;
  const shareBtn = button('Share the picture', async () => {
    const f = shot; if (!f) return;
    try { await navigator.share({ files: [f] }); shot = null; shareBtn.hidden = true; } catch (e: any) { if (e?.name !== 'AbortError') downloadBlob(f, f.name); }
  }, { icon: 'Share2', variant: 'primary' });
  shareBtn.hidden = true;
  const give = async (blob: Blob, name: string) => {
    const file = new File([blob], name, { type: blob.type });
    shot = null; shareBtn.hidden = true;
    if (phone && canShareFiles([file])) {
      try { await navigator.share({ files: [file] }); return; }
      catch (e: any) { if (e?.name === 'AbortError') return; shot = file; shareBtn.hidden = false; say(`${name} is ready — tap “Share the picture”.`); return; }
    }
    downloadBlob(blob, name);
  };
  const savePhoto = async () => {
    if (!photo) return;
    const W = photo.img.width, H = photo.img.height, c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d')!;
    g.drawImage(photo.bmp, 0, 0);
    overlay(g, (p) => p, Math.max(1, Math.max(W, H) / 900), false);
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', 0.92));
    if (!blob) throw new Error('The picture could not be made — the device is short of memory.');
    await give(blob, `${baseName(photo.name)}-measured.jpg`);
  };
  const straight = h('div', { class: 'ms-straight stack', hidden: true });
  const showStraight = async () => {
    const d = refDims();
    if (!photo || !quad || !d || !ip) return;
    // the part of the surface round the reference and the measurements
    const pl = [[0, 0], [d.W, 0], [d.W, d.H], [0, d.H], ...(ip.planeMap(quad, d.W, d.H, items.flatMap((it) => it.pts)) ?? []).filter((p) => Number.isFinite(p[0]))];
    let x0 = Math.min(...pl.map((p) => p[0])), x1 = Math.max(...pl.map((p) => p[0])), y0 = Math.min(...pl.map((p) => p[1])), y1 = Math.max(...pl.map((p) => p[1]));
    const pad = 0.08 * Math.max(x1 - x0, y1 - y0); x0 -= pad; y0 -= pad; x1 += pad; y1 += pad;
    const lim = 25 * Math.max(d.W, d.H); // far from the reference the surface is too uncertain to draw
    x0 = Math.max(x0, -lim); y0 = Math.max(y0, -lim); x1 = Math.min(x1, d.W + lim); y1 = Math.min(y1, d.H + lim);
    const longPx = phone ? 1400 : 2000, mpp = Math.max(x1 - x0, y1 - y0) / longPx;
    const w = Math.max(1, Math.round((x1 - x0) / mpp)), hh = Math.max(1, Math.round((y1 - y0) / mpp));
    const img = ip.planeWarp(photo.img, quad, d.W, d.H, x0, y0, mpp, w, hh, 0xff2b2b2b);
    if (!img) return;
    const c = h('canvas', { class: 'ms-straight-canvas', width: w, height: hh, role: 'img', 'aria-label': 'The surface drawn straight, with the reference and the measurements' }) as HTMLCanvasElement;
    c.dataset.x0 = String(x0); c.dataset.y0 = String(y0); c.dataset.mpp = String(mpp); // where it lies on the surface (mm), for the tests
    const g = c.getContext('2d')!;
    g.putImageData(new ImageData(new Uint8ClampedArray(img.data), w, hh), 0, 0);
    // the measurements in the straight picture: each point on the surface, mm → px
    const at = (p: number[]) => { const m = ip!.planeMap(quad!, d.W, d.H, [p])![0]; return [(m[0] - x0) / mpp, (m[1] - y0) / mpp]; };
    overlay(g, at, Math.max(1, Math.max(w, hh) / 900), false);
    // a scale bar
    const bar = roundLen((x1 - x0) / 5), bpx = bar / mpp, k = Math.max(1, Math.max(w, hh) / 900);
    g.fillStyle = 'rgba(0, 0, 0, .7)'; g.fillRect(16 * k, hh - 44 * k, bpx + 24 * k, 32 * k);
    g.fillStyle = '#fff'; g.fillRect(28 * k, hh - 24 * k, bpx, 6 * k);
    g.font = `600 ${Math.round(13 * k)}px system-ui, sans-serif`; g.textBaseline = 'alphabetic'; g.fillText(fmtLen(bar, unit === 'ftin' || unit === 'in' ? unit : bar >= 1000 ? 'm' : bar >= 10 ? 'cm' : 'mm'), 28 * k, hh - 30 * k);
    const save = button('Save the straight picture', async () => {
      const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', 0.92));
      if (blob) await give(blob, `${baseName(photo!.name)}-straight.jpg`);
    }, { icon: 'Download' });
    straight.replaceChildren(h('div', { class: 'field-label' }, `The surface drawn straight — ${fmtLen(x1 - x0, unit)} × ${fmtLen(y1 - y0, unit)}`), c, h('div', { class: 'row' }, save));
    straight.hidden = false;
    straight.scrollIntoView({ block: 'nearest' });
  };
  const saveBtn = button('Save the picture', () => savePhoto(), { icon: 'Download' });
  const straightBtn = button('Draw it straight', () => showStraight(), { icon: 'Grid3x3', variant: 'ghost', title: 'The surface as seen square on, with a scale' });
  const copyBtn = button('Copy the measurements', async () => {
    const d = refDims(); if (!d) return;
    const lines = items.map((it, i) => `${i + 1}. ${it.m ? saidOf(it).copy : `${KIND_NAME[it.kind]}: ${saidOf(it).copy}`}`);
    const text = [`Measured from a photo against the ${d.ref.short} in it (${fmtLen(d.ref.w, 'mm').replace(' mm', '')} × ${fmtLen(d.ref.h, 'mm')}):`, ...lines].join('\n');
    try { await navigator.clipboard.writeText(text); toast('Copied.', 'ok'); } catch { toast('The browser did not let the page copy — select the list and copy it.', 'err'); }
  }, { icon: 'Copy', variant: 'ghost' });

  // ---------------------------------------------------------------- a photo in
  const status = h('div', { class: 'field-hint', 'aria-live': 'polite' });
  const findRef = async () => {
    if (!photo || !ip) return;
    const my = photoSeq;
    status.textContent = 'Finding the reference (the page finder is fetched once, about 5 MB)…';
    const small = previewOf(photo.img, 1100);
    const [{ SIZE, startQuad }, { findPage }] = await Promise.all([import('../lib/pagefind'), import('../lib/pagefind-client')]);
    let found: Found | null = null;
    try { found = await findPage(ip.resizeArea(small, SIZE, SIZE).data); } catch { /* the outline of the paper alone */ }
    if (!alive || my !== photoSeq) return;
    const st = startQuad(found, ip.detectQuad(small), small.width, small.height);
    status.textContent = '';
    const q = st.quad.map((v, i) => v * (i % 2 ? photo!.img.height : photo!.img.width));
    const share = polyArea([0, 1, 2, 3].map((i) => [q[2 * i], q[2 * i + 1]])) / (photo.img.width * photo.img.height);
    const r = curRef(), shape = ip.rectShape(q, photo.img.width / 2, photo.img.height / 2, photo.focal), fits = orientRef(shape, r.w, r.h).off < FOUND_SHAPE;
    if (st.from === 'whole' || share < 0.0005 || share > 0.7 || !fits) {
      quad = null; tool = 'ref'; draft = []; syncTools(); renderWarn(); draw();
      say(`The ${curRef().short} was not found by itself — tap it, or its four corners.`);
      return;
    }
    setQuad(q, st.from === 'model' ? 'found' : 'found by its outline');
  };
  const open = async (img: Img, file: File) => {
    const my = ++photoSeq;
    ip ??= await imgprocDirect();
    if (!alive || my !== photoSeq) return;
    const kept = Math.max(img.width, img.height) > MAX_SIDE ? previewOf(img, MAX_SIDE) : img;
    const f35 = (await readExif(file).catch(() => null))?.focal35;
    const bmp = await createImageBitmap(new ImageData(new Uint8ClampedArray(kept.data), kept.width, kept.height));
    if (!alive || my !== photoSeq) { bmp.close(); return; }
    photo?.bmp.close();
    photo = { img: kept, bmp, name: file.name, focal: focalPx(f35, kept.width, kept.height) };
    quad = null; items = []; nextId = 1; draft = []; zoom = 1; ox = oy = 0; cursor = null; held = null; turned = false; snapped = 0;
    straight.hidden = true; straight.replaceChildren();
    work.hidden = false;
    layout(); renderList(); renderWarn();
    tool = 'line'; syncTools();
    canvas.scrollIntoView({ block: 'start' }); // just below the sticky tab rows (the page's scroll padding)
    await findRef();
  };
  const picker = imageInput((img, file) => open(img, file), { label: 'Choose a photo', more: 'Choose another photo', hint: 'a photo with an A4 sheet, a bank card or a note lying flat on what you measure — or drop / paste one' });

  const refBox = h('div', { class: 'stack ms-ref', hidden: true },
    field('The reference in the photo', refSel), customRow,
    h('div', { class: 'row ms-refbtns' }, findBtn, tapRefBtn, snapBtn, turnBtn));
  const zoomRow = h('div', { class: 'row ms-zoom' }, zoomOut, fitBtn, zoomIn, h('span', { class: 'ms-sp' }), field('Units', unitSel));
  const work = h('div', { class: 'stack', hidden: true },
    h('div', { class: 'ms-layout' },
      h('div', { class: 'stack ms-main' }, stage, hint, said, h('div', { class: 'row ms-draft' }, doneBtn, cancelBtn), zoomRow),
      h('div', { class: 'stack ms-side' }, refBox, warn, h('div', { class: 'field-label ms-measure-label' }, 'Measure'), toolBar,
        listCard, h('div', { class: 'row ms-out' }, saveBtn, shareBtn, straightBtn, copyBtn))),
    straight);
  listCard.append(h('div', { class: 'field-label' }, 'Measurements'), list);
  listCard.hidden = true;

  root.append(
    h('div', { class: 'card stack' },
      h('p', { class: 'muted' }, 'Lay something of a known size flat on what you want to measure — an A4 sheet on a wall, a bank card on a table — and photograph them together, as square on as you can. Then tap what to measure: lengths, a window’s width and height, an area.'),
      picker.el, status),
    h('div', { class: 'card' }, work),
    note('Everything happens on this device: the photo is not sent anywhere. Measure only what lies on the same flat surface as the reference; the nearer to it and the larger it is in the photo, the surer the answer (each measurement says how sure).', 'info'));

  const onResize = () => { if (photo) layout(); };
  window.addEventListener('resize', onResize);
  const cleanup = () => { alive = false; photo?.bmp.close(); photo = null; window.removeEventListener('resize', onResize); picker.dispose(); };
  onLeave('measure', cleanup);
  return cleanup;
};
