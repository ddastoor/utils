// Pages drawn as vectors, in millimetres from the page's top left (y down): layers of lines, polylines, dots, rectangles and circles that
// share a colour, a width and a dash, and words in Noto Sans. A tab draws them on a canvas for its preview (`paintPage`) and `pagesPdf`
// writes the same list as each PDF page's content with MuPDF — the same coordinates. Shared by Printable Paper and the label sheets.
// No DOM here (a canvas context is passed in): the unit suites run it in Node.
import { pdfString, winAnsi } from './pdf';
import NW from './notowidths.json';

export const MM = 72 / 25.4; // points in a millimetre

/** What a page holds. Lines, dots and shapes in layers that share a colour, a width and a dash. */
export interface Layer {
  color: string; // #rrggbb
  width: number; // mm: a line's width, a dot's diameter
  dash?: number[]; // mm, on and off
  round?: boolean; // round ends and joins (dots and dotted lines need them)
  fill?: boolean; // rects, circles and polylines filled (a polyline closed), not outlined
  lines?: number[]; // x1 y1 x2 y2 …
  polys?: number[][]; // polylines: x0 y0 x1 y1 … (open, or closed and filled in a layer that fills)
  dots?: number[]; // x y …: round dots `width` across
  rects?: number[]; // x y w h …
  circles?: number[]; // cx cy r …
}
/** A word or a phrase in Noto Sans: `y` is its baseline. */
export interface Word { x: number; y: number; size: number; text: string; bold?: boolean; color?: string; align?: 'l' | 'c' | 'r' }
export interface Page { w: number; h: number; layers: Layer[]; words: Word[] }

// ---------------------------------------------------------------- words: Noto Sans's widths
const CP: Record<number, number> = { 0x20ac: 0x80, 0x201a: 0x82, 0x0192: 0x83, 0x201e: 0x84, 0x2026: 0x85, 0x2020: 0x86, 0x2021: 0x87, 0x02c6: 0x88, 0x2030: 0x89, 0x0160: 0x8a, 0x2039: 0x8b, 0x0152: 0x8c, 0x017d: 0x8e,
  0x2018: 0x91, 0x2019: 0x92, 0x201c: 0x93, 0x201d: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97, 0x02dc: 0x98, 0x2122: 0x99, 0x0161: 0x9a, 0x203a: 0x9b, 0x0153: 0x9c, 0x017e: 0x9e, 0x0178: 0x9f };
/** The Windows-1252 code a character is written with (63, "?", for one it lacks) */
export const winCode = (ch: string) => { const u = ch.charCodeAt(0); return u >= 0x20 && u < 0x7f ? u : u >= 0xa0 && u <= 0xff ? u : CP[u] ?? 0x3f; };
/** Whether Noto Sans's WinAnsi face can write every character of s */
export const writable = (s: string) => [...s].every((c) => c.length === 1 && winCode(c) !== 0x3f || c === '?');
/** A word's width in mm at `size` points */
export function textWidth(text: string, size: number, bold = false) {
  const w = bold ? NW.bold : NW.regular;
  let s = 0;
  for (const ch of text) s += w[winCode(ch) - NW.first] ?? w[0x3f - NW.first];
  return (s / 1000) * (size / MM);
}

/** A rectangle with rounded corners as a closed polyline (each corner a quarter circle in 6 steps; a radius of 0 a square corner):
 *  `r` one radius, or [top left, top right, bottom right, bottom left]. */
export function roundRectPoly(x: number, y: number, w: number, h: number, r: number | [number, number, number, number]): number[] {
  const [tl, tr, br, bl] = (typeof r === 'number' ? [r, r, r, r] : r).map((v) => Math.max(0, Math.min(v, w / 2, h / 2)));
  const p: number[] = [];
  const arc = (cx: number, cy: number, rr: number, a0: number) => {
    if (!rr) { p.push(cx, cy); return; }
    for (let k = 0; k <= 6; k++) { const a = a0 + (k / 6) * (Math.PI / 2); p.push(cx + rr * Math.cos(a), cy + rr * Math.sin(a)); }
  };
  arc(x + w - tr, y + tr, tr, -Math.PI / 2); arc(x + w - br, y + h - br, br, 0); arc(x + bl, y + h - bl, bl, Math.PI / 2); arc(x + tl, y + tl, tl, Math.PI);
  p.push(p[0], p[1]);
  return p;
}

// ---------------------------------------------------------------- the PDF
const num = (v: number) => { const s = (Math.round(v * 1000) / 1000).toFixed(3).replace(/\.?0+$/, ''); return s === '-0' ? '0' : s; };
const rgb = (hex: string) => { const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex) || ['', '00', '00', '00']; return [1, 2, 3].map((i) => num(parseInt(m[i], 16) / 255)).join(' '); };

/** A page's content as PDF operators (points, y up). Fonts: /F1 regular, /F2 bold. */
export function pageOps(p: Page): string {
  const X = (x: number) => num(x * MM), Y = (y: number) => num((p.h - y) * MM), L = (v: number) => num(v * MM);
  const out: string[] = [];
  for (const l of p.layers) {
    const c = rgb(l.color);
    out.push(`q ${c} RG ${c} rg ${L(l.width)} w ${l.round ? '1 J 1 j' : '0 J 0 j'}${l.dash ? ` [${l.dash.map(L).join(' ')}] 0 d` : ''}`);
    const path: string[] = [], shapes: string[] = [];
    const v = l.lines || [];
    for (let i = 0; i + 3 < v.length; i += 4) path.push(`${X(v[i])} ${Y(v[i + 1])} m ${X(v[i + 2])} ${Y(v[i + 3])} l`);
    for (const poly of l.polys || []) { let s = `${X(poly[0])} ${Y(poly[1])} m`; for (let i = 2; i + 1 < poly.length; i += 2) s += ` ${X(poly[i])} ${Y(poly[i + 1])} l`; (l.fill ? shapes : path).push(l.fill ? `${s} h` : s); }
    const d = l.dots || [];
    for (let i = 0; i + 1 < d.length; i += 2) path.push(`${X(d[i])} ${Y(d[i + 1])} m ${X(d[i])} ${Y(d[i + 1])} l`);
    if (path.length) out.push(path.join('\n'), 'S');
    const r = l.rects || [];
    for (let i = 0; i + 3 < r.length; i += 4) shapes.push(`${X(r[i])} ${Y(r[i + 1] + r[i + 3])} ${L(r[i + 2])} ${L(r[i + 3])} re`);
    const ci = l.circles || [];
    for (let i = 0; i + 2 < ci.length; i += 3) {
      const [cx, cy, rr] = [ci[i], ci[i + 1], ci[i + 2]], k = rr * 0.5523;
      shapes.push(`${X(cx + rr)} ${Y(cy)} m ${X(cx + rr)} ${Y(cy - k)} ${X(cx + k)} ${Y(cy - rr)} ${X(cx)} ${Y(cy - rr)} c ${X(cx - k)} ${Y(cy - rr)} ${X(cx - rr)} ${Y(cy - k)} ${X(cx - rr)} ${Y(cy)} c `
        + `${X(cx - rr)} ${Y(cy + k)} ${X(cx - k)} ${Y(cy + rr)} ${X(cx)} ${Y(cy + rr)} c ${X(cx + k)} ${Y(cy + rr)} ${X(cx + rr)} ${Y(cy + k)} ${X(cx + rr)} ${Y(cy)} c h`);
    }
    if (shapes.length) out.push(shapes.join('\n'), l.fill ? 'f' : 'S');
    out.push('Q');
  }
  for (const w of p.words) {
    const x = w.align === 'r' ? w.x - textWidth(w.text, w.size, w.bold) : w.align === 'c' ? w.x - textWidth(w.text, w.size, w.bold) / 2 : w.x;
    out.push(`BT /${w.bold ? 'F2' : 'F1'} ${num(w.size)} Tf ${rgb(w.color || '#000000')} rg 1 0 0 1 ${X(x)} ${Y(w.y)} Tm ${pdfString(w.text)} Tj ET`);
  }
  return out.join('\n');
}

type MuPDF = typeof import('mupdf');
/** The PDF: pages of the exact size; one content stream for pages drawn alike; Noto Sans embedded (subset) when there are words;
 *  `PrintScaling /None` asks a reader to print it at its size. */
export function pagesPdf(m: MuPDF, pages: Page[], o: { title: string; creator: string; fonts?: { regular: Uint8Array; bold: Uint8Array } }): Uint8Array<ArrayBuffer> {
  const fonts = o.fonts;
  const doc = new m.PDFDocument();
  const words = pages.some((p) => p.words.length);
  if (words && !fonts) throw new Error('The words’ font has not been loaded.');
  const res = words
    ? doc.addObject({ Font: { F1: doc.addSimpleFont(new m.Font('NotoSans', fonts!.regular), 'Latin'), F2: doc.addSimpleFont(new m.Font('NotoSans-Bold', fonts!.bold), 'Latin') } })
    : doc.addObject({});
  const streams = new Map<string, any>();
  for (const p of pages) {
    const ops = pageOps(p), box: [number, number, number, number] = [0, 0, Math.round(p.w * MM * 1000) / 1000, Math.round(p.h * MM * 1000) / 1000];
    const had = streams.get(ops);
    const page = doc.addPage(box, 0, res, had ? '' : winAnsi(ops));
    if (had) page.put('Contents', had); else streams.set(ops, page.get('Contents'));
    doc.insertPage(-1, page);
  }
  doc.setMetaData('info:Title', o.title);
  doc.setMetaData('info:Creator', o.creator);
  // ask readers to print at the actual size (Acrobat follows it; the tab says so for the others)
  const root = doc.getTrailer().get('Root');
  root.put('ViewerPreferences', doc.addObject({ PrintScaling: doc.newName('None') }));
  if (words) { try { doc.subsetFonts(); } catch { /* the whole fonts stay */ } }
  return doc.saveToBuffer('compress,garbage=deduplicate').asUint8Array().slice();
}

// ---------------------------------------------------------------- the preview
/** A page drawn on a canvas at `s` px a millimetre (the context's own transform for the device's pixels); words in `family` (Noto Sans
 *  loaded as a FontFace), placed by Noto Sans's widths as the PDF places them. */
export function paintPage(ctx: CanvasRenderingContext2D, pg: Page, s: number, family: string) {
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, pg.w * s, pg.h * s);
  for (const l of pg.layers) {
    ctx.strokeStyle = ctx.fillStyle = l.color;
    ctx.lineWidth = l.width * s;
    ctx.lineCap = l.round ? 'round' : 'butt';
    ctx.lineJoin = l.round ? 'round' : 'miter';
    ctx.setLineDash(l.dash ? l.dash.map((v) => v * s) : []);
    ctx.beginPath();
    const v = l.lines || [];
    for (let i = 0; i + 3 < v.length; i += 4) { ctx.moveTo(v[i] * s, v[i + 1] * s); ctx.lineTo(v[i + 2] * s, v[i + 3] * s); }
    if (!l.fill) for (const p of l.polys || []) { ctx.moveTo(p[0] * s, p[1] * s); for (let i = 2; i + 1 < p.length; i += 2) ctx.lineTo(p[i] * s, p[i + 1] * s); }
    ctx.stroke();
    ctx.setLineDash([]);
    if (l.fill && l.polys?.length) {
      ctx.beginPath();
      for (const p of l.polys) { ctx.moveTo(p[0] * s, p[1] * s); for (let i = 2; i + 1 < p.length; i += 2) ctx.lineTo(p[i] * s, p[i + 1] * s); ctx.closePath(); }
      ctx.fill();
    }
    if (l.dots?.length) {
      ctx.beginPath();
      const r = (l.width * s) / 2, d = l.dots;
      for (let i = 0; i + 1 < d.length; i += 2) { ctx.moveTo(d[i] * s + r, d[i + 1] * s); ctx.arc(d[i] * s, d[i + 1] * s, r, 0, Math.PI * 2); }
      ctx.fill();
    }
    const r = l.rects || [];
    if (r.length) {
      ctx.setLineDash(!l.fill && l.dash ? l.dash.map((x) => x * s) : []); // dashed outlines as the PDF draws them
      ctx.beginPath(); for (let i = 0; i + 3 < r.length; i += 4) ctx.rect(r[i] * s, r[i + 1] * s, r[i + 2] * s, r[i + 3] * s);
      if (l.fill) ctx.fill(); else ctx.stroke();
      ctx.setLineDash([]);
    }
    const c = l.circles || [];
    if (c.length) {
      ctx.setLineDash(l.dash ? l.dash.map((x) => x * s) : []);
      ctx.beginPath(); for (let i = 0; i + 2 < c.length; i += 3) { ctx.moveTo((c[i] + c[i + 2]) * s, c[i + 1] * s); ctx.arc(c[i] * s, c[i + 1] * s, c[i + 2] * s, 0, Math.PI * 2); }
      if (l.fill) ctx.fill(); else ctx.stroke();
      ctx.setLineDash([]);
    }
  }
  for (const w of pg.words) {
    const px = (w.size / MM) * s, tw = textWidth(w.text, w.size, w.bold) * s;
    ctx.font = `${w.bold ? 700 : 400} ${px}px "${family}", "Noto Sans", sans-serif`;
    (ctx as any).fontKerning = 'none';
    ctx.fillStyle = w.color || '#000000';
    ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
    ctx.fillText(w.text, w.align === 'r' ? w.x * s - tw : w.align === 'c' ? w.x * s - tw / 2 : w.x * s, w.y * s);
  }
}
