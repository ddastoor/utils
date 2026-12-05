// The codes on a page of labels, read back as a scanner reads them: one label at a time. MuPDF draws the page; each label's box is cut out
// of the drawing and handed to zbar (zbarimg) — zbar misses some QR codes of a whole sheet of 21 in one picture, but reads each label's
// own. Shared by the label suites (unit and e2e). Returns, a label each, the texts zbar read in it ([] where it read none), or null
// where zbarimg is not installed.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const K = 72 / 25.4;
export const hasZbar = () => !spawnSync('zbarimg', ['--version']).error;

/** `boxes`: the labels' x, y, w, h in mm (from the page's top left) */
export function readLabelCodes(mupdf, pdfBytes, pageNo, boxes, dir, dpi = 400) {
  if (!hasZbar()) return null;
  const doc = mupdf.Document.openDocument(pdfBytes, 'application/pdf');
  const pix = doc.loadPage(pageNo).toPixmap(mupdf.Matrix.scale(dpi / 72, dpi / 72), mupdf.ColorSpace.DeviceGray, false);
  const W = pix.getWidth(), H = pix.getHeight(), st = pix.getStride(), px = pix.getPixels();
  const k = dpi / 25.4;
  return boxes.map(([x, y, w, h], i) => {
    const x0 = Math.max(0, Math.floor(x * k)), y0 = Math.max(0, Math.floor(y * k)), x1 = Math.min(W, Math.ceil((x + w) * k)), y1 = Math.min(H, Math.ceil((y + h) * k));
    const cw = x1 - x0, ch = y1 - y0, head = Buffer.from(`P5\n${cw} ${ch}\n255\n`), body = Buffer.alloc(cw * ch);
    for (let r = 0; r < ch; r++) body.set(px.subarray((y0 + r) * st + x0, (y0 + r) * st + x0 + cw), r * cw);
    const f = join(dir, `label-${process.pid}-${Date.now()}-${pageNo}-${i}.pgm`);
    writeFileSync(f, Buffer.concat([head, body]));
    const r = spawnSync('zbarimg', ['-q', '--xml', f], { encoding: 'utf8' });
    const found = [...(r.stdout || '').matchAll(/<data([^>]*)><!\[CDATA\[([\s\S]*?)\]\]><\/data>/g)];
    // text that is not plain ASCII (an em dash, Devanagari) comes in zbar's XML as Base64 of garbled bytes (each byte above 0x7f
    // after 0xff 0xff); its --raw output gives the text right (as the code's ECI says): read again so where a label holds one code
    if (found.length === 1 && /format='base64'/.test(found[0][1])) {
      const raw = spawnSync('zbarimg', ['-q', '--raw', f], { encoding: 'utf8' });
      return [(raw.stdout || '').replace(/\n$/, '')];
    }
    return found.map((m) => m[2]);
  });
}
export { K };
