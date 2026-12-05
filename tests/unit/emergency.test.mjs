// Family Emergency Card (src/lib/ice.ts): the details as text and as a QR code, the wallet card (front and back side by side), stickers on
// the label tab's sheets, the lock screen's picture — pages of vectors that MuPDF writes as the PDF (src/lib/vecpage.ts), read back:
//   · the QR code's text, known answers; every QR code read back by zbar (zbarimg) from MuPDF's drawing of the page, label by label for
//     the stickers, equal to the text byte for byte (UTF-8 too);
//   · the card: 85.6 × 54 mm a side, its words inside the side they belong to, nothing on the fold, the outline and the fold where they
//     must be; four cards a page on A4 and US Letter;
//   · stickers: on every sheet the tab offers, each sticker's words and code inside its label; the address never on a sticker;
//   · the fitting of labelled fields: 500 random sets in boxes of every size — every word inside the box, in order, cut only at the
//     smallest size;
//   · the details file: saved and read back the same; junk, another kind, a newer format refused in words; wrong values left out and said.
// ICE_DUMP=<dir>: the test pages as PNGs.
import { readFileSync, writeFileSync, mkdtempSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { readLabelCodes, hasZbar } from '../lib/labelcodes.mjs';

const K = 72 / 25.4;

export default async (t, { load, root }) => {
  const I = await load('/src/lib/ice.ts');
  const L = await load('/src/lib/labels.ts');
  const V = await load('/src/lib/vecpage.ts');
  const m = await import('mupdf');
  const z = await import('zxing-wasm/full');
  await z.prepareZXingModule({ overrides: { wasmBinary: readFileSync(join(root, 'node_modules/zxing-wasm/dist/full/zxing_full.wasm')) }, fireImmediately: true });
  const noto = { regular: readFileSync(join(root, 'public/vendor/fonts/NotoSans_400Regular.ttf')), bold: readFileSync(join(root, 'public/vendor/fonts/NotoSans_700Bold.ttf')) };
  const tmp = mkdtempSync(join(tmpdir(), 'ice-'));
  const dump = process.env.ICE_DUMP;
  if (dump) mkdirSync(dump, { recursive: true });
  const today = '2026-12-05';
  /** the QR codes the pages need, made as the tab makes them */
  const codes = new Map();
  const make = async (texts) => {
    for (const text of texts) {
      if (codes.has(text)) continue;
      const r = await z.writeBarcode(text, { format: 'QRCode', scale: 1, withHRT: false, ecLevel: 'M', options: L.utf8Opts(text) });
      codes.set(text, r.error ? new Error(r.error) : L.codeFromSvg(r.svg));
    }
  };
  const pdfOf = (pages, title = 'test') => V.pagesPdf(m, pages, { title, creator: 'test', fonts: noto });
  const png = (bytes, name, page = 0, scale = 2) => {
    if (!dump) return;
    const doc = m.Document.openDocument(bytes, 'application/pdf');
    writeFileSync(join(dump, `${name}.png`), doc.loadPage(page).toPixmap(m.Matrix.scale(scale, scale), m.ColorSpace.DeviceRGB, false).asPNG());
  };

  const ananya = {
    ...I.emptyPerson(), name: 'Ananya Iyer', dob: '1988-03-12', blood: 'B+', weight: '58 kg',
    allergies: 'Penicillin (rash)\npeanuts', conditions: 'Asthma', medicines: 'Salbutamol inhaler, as needed',
    notes: 'Wears contact lenses', donor: 'yes', languages: 'English, Tamil, Hindi',
    contacts: [{ name: 'Rahul Iyer', rel: 'husband', phone: '+91 98450 12345' }, { name: 'Meera Rao', rel: 'sister', phone: '+91 97400 54321' }],
    doctor: 'Dr. S. Rao', doctorPhone: '+91 80 4112 3456', insurer: 'Star Health', policy: 'Policy 1234/5678', insPhone: '1800 425 2255',
    address: '12, 4th Cross, Indiranagar\nBengaluru 560038',
  };
  const kavya = { ...I.nextPerson(ananya), name: 'Kavya Iyer', dob: '2018-07-02', blood: 'O-', weight: '24 kg', allergies: 'No known allergies',
    contacts: [{ name: 'Ananya Iyer', rel: 'mother', phone: '+91 98450 67890' }, { name: 'Rahul Iyer', rel: 'father', phone: '+91 98450 12345' }] };
  const rahul = { ...I.nextPerson(ananya), name: 'Rahul Iyer', blood: 'Oh', conditions: 'Type 1 diabetes — give sugar if confused', medicines: 'Insulin pump',
    contacts: [{ name: 'Ananya Iyer', rel: 'wife', phone: '+91 98450 67890' }] };
  const family = [ananya, rahul, kavya];

  // ---------------------------------------------------------------- the text
  t.eq(I.qrText(ananya, today, { address: true }), [
    'IN CASE OF EMERGENCY', 'Name: Ananya Iyer', 'Born: 12 March 1988', 'Blood group: B+ (B positive)', 'Allergies: Penicillin (rash); peanuts',
    'Medical conditions: Asthma', 'Medicines: Salbutamol inhaler, as needed', 'Medical notes: Wears contact lenses', 'Weight: 58 kg',
    'Languages: English, Tamil, Hindi', 'Organ donor: Yes', 'Emergency contacts:', '- Rahul Iyer (husband): +91 98450 12345',
    '- Meera Rao (sister): +91 97400 54321', 'Doctor: Dr. S. Rao, +91 80 4112 3456', 'Health insurance: Star Health, Policy 1234/5678, helpline 1800 425 2255',
    'Address: 12, 4th Cross, Indiranagar, Bengaluru 560038', 'Updated: 5 December 2026'].join('\n'), 'the QR code\'s text: every detail, a line each');
  const noAddr = I.qrText(ananya, today, { address: false });
  t.ok(!/Address|Indiranagar/.test(noAddr) && /Updated: 5 December 2026$/.test(noAddr), 'the address left out where asked (stickers, the lock screen)');
  t.eq(I.qrText(rahul, today, { address: false }).split('\n')[2], 'Blood group: Oh (Bombay blood group (hh): only Bombay blood can be given)', 'the Bombay blood group said in words');
  t.eq(I.qrText({ ...I.emptyPerson(), name: 'X', blood: 'O-' }, '', { address: true }), 'IN CASE OF EMERGENCY\nName: X\nBlood group: O- (O negative)', 'only what is given; a minus as a hyphen');

  // ---------------------------------------------------------------- helpers: where a word stands
  /** a word's box in mm: x0, top, x1, bottom (Noto Sans's ascent and descent as the layout uses them) */
  const box = (w) => { const tw = V.textWidth(w.text, w.size, w.bold), x0 = w.align === 'r' ? w.x - tw : w.align === 'c' ? w.x - tw / 2 : w.x; return [x0, w.y - L.ASC * w.size / K, x0 + tw, w.y + L.DESC * w.size / K]; };
  const inside = (b, [x, y, w, h], e = 0.05) => b[0] >= x - e && b[2] <= x + w + e && b[1] >= y - e && b[3] <= y + h + e;
  /** the dark rectangles of a page's filled black layers (a QR code's modules): their union box */
  const codeBoxes = (pg) => pg.layers.filter((l) => l.fill && l.color === '#000000' && l.rects?.length).map((l) => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < l.rects.length; i += 4) { x0 = Math.min(x0, l.rects[i]); y0 = Math.min(y0, l.rects[i + 1]); x1 = Math.max(x1, l.rects[i] + l.rects[i + 2]); y1 = Math.max(y1, l.rects[i + 1] + l.rects[i + 3]); }
    return [x0, y0, x1, y1];
  });
  const tdir = mkdtempSync(join(tmpdir(), 'ice-codes-'));

  // ---------------------------------------------------------------- the wallet cards
  await make(family.map((p) => I.qrText(p, today, { address: true })));
  for (const paper of ['a4', 'letter']) {
    const b = I.walletPages(family, codes, { paper, copies: 2, qr: true, today });
    const P = L.PAGES[paper], pw = I.CARD.w * 2, x = (P.w - pw) / 2;
    t.ok(b.pages.length === 2 && b.count === 6 && b.pages.every((p) => p.w === P.w && p.h === P.h), `${paper}: 3 people × 2 copies = 6 cards on 2 pages (${b.pages.length}, ${b.count})`);
    t.ok(b.file === 'emergency-cards.pdf' && b.title === 'Emergency cards — Ananya Iyer, Rahul Iyer and Kavya Iyer' && !b.notes.length, `${paper}: the title, the file's name, no note (${b.notes.join(' | ')})`);
    // the pairs: four a page, inside the page; every word of a card on its front or its back, none across the fold
    const pairs = (n) => Array.from({ length: n }, (_, k) => [x, 21 + k * (I.CARD.h + 9), pw, I.CARD.h]);
    let ok = true, why = '';
    b.pages.forEach((pg, pi) => {
      const ps = pairs(pi === 0 ? 4 : 2);
      if (!ps.every(([px, py, w, h]) => px >= 0 && py >= 0 && px + w <= P.w && py + h <= P.h)) { ok = false; why = 'a card off the page'; }
      for (const w of pg.words) {
        const bb = box(w), pair = ps.find(([px, py, ww, hh]) => bb[1] < py + hh && bb[3] > py && bb[0] < px + ww && bb[2] > px);
        if (!pair) continue; // the page's lines of help, "fold"
        const front = [pair[0], pair[1], I.CARD.w, I.CARD.h], back = [pair[0] + I.CARD.w, pair[1], I.CARD.w, I.CARD.h];
        if (!inside(bb, front) && !inside(bb, back)) { ok = false; why = `"${w.text}" at ${bb.map((v) => v.toFixed(2))}`; }
      }
      for (const [cx0, cy0, cx1, cy1] of codeBoxes(pg)) if (!ps.some(([px, py]) => cx0 >= px + I.CARD.w && cx1 <= px + pw && cy0 >= py && cy1 <= py + I.CARD.h)) { ok = false; why = 'a QR code off its card\'s back'; }
      if (codeBoxes(pg).length !== ps.length) { ok = false; why = `${codeBoxes(pg).length} QR codes for ${ps.length} cards`; }
    });
    t.ok(ok, `${paper}: every word inside its card's front or back, every QR code on a back${why ? ` — ${why}` : ''}`);
    // the fold: a dashed line between the halves; the outline round the pair
    const pg = b.pages[0], fold = pg.layers.find((l) => l.dash && l.lines), outline = pg.layers.find((l) => !l.fill && l.polys && !l.dash);
    t.ok(fold && Math.abs(fold.lines[0] - (x + I.CARD.w)) < 1e-9 && fold.lines[0] === fold.lines[2] && outline, `${paper}: a fold line at ${(x + I.CARD.w).toFixed(2)} mm, an outline to cut along`);
    const bytes = pdfOf(b.pages, b.title);
    png(bytes, `wallet-${paper}`, 0, 3);
    if (paper === 'a4') png(bytes, 'wallet-a4-2', 1, 3);
    // the PDF: the paper's size in points; the words as text; every QR code read back by zbar, equal to its text
    const doc = m.Document.openDocument(bytes, 'application/pdf');
    const [, , pW, pH] = doc.loadPage(0).getBounds();
    const txt = doc.loadPage(0).toStructuredText().asText();
    t.ok(Math.abs(pW - P.w * K) < 0.01 && Math.abs(pH - P.h * K) < 0.01 && /Ananya Iyer/.test(txt) && /IN CASE OF EMERGENCY/.test(txt) && /\+91 98450 12345/.test(txt),
      `${paper}: ${pW.toFixed(2)} × ${pH.toFixed(2)} pt, the words as text (a phone number whole)`);
    if (paper === 'a4') {
      const backs = pairs(4).map(([px, py]) => [px + I.CARD.w, py, I.CARD.w, I.CARD.h]);
      const read = readLabelCodes(m, bytes, 0, backs, tdir, 400);
      if (read) {
        const want = [ananya, ananya, rahul, rahul].map((p) => I.qrText(p, today, { address: true }));
        const bad = read.findIndex((r, i) => r.length !== 1 || r[0] !== want[i]);
        t.ok(bad < 0, `every card's QR code read back by zbar, its text exactly (${read.map((r) => r.length).join(', ')})${bad >= 0 ? ` — ${JSON.stringify(read[bad][0]?.slice(0, 80))} ≠ ${JSON.stringify(want[bad].slice(0, 80))}` : ''}`);
      } else t.ok(true, 'zbar is not installed: the QR codes are not read back (apt install zbar-tools)');
    }
  }
  // copies, one person, no QR code
  {
    const b = I.walletPages([ananya, { ...I.emptyPerson() }], codes, { paper: 'a4', copies: 5, qr: false, today });
    t.ok(b.pages.length === 2 && b.count === 5 && b.file === 'emergency-card-ananya-iyer.pdf' && !codeBoxes(b.pages[0]).length && b.notes.some((n) => /without a name is left out/.test(n)),
      `5 copies on 2 pages, no QR code, the person without a name left out and said (${b.notes.join(' | ')})`);
    t.ok(I.walletPages([I.emptyPerson()], codes, { paper: 'a4', copies: 1, qr: true, today }).pages.length === 0, 'no name: no card (a note asks for one)');
  }

  // ---------------------------------------------------------------- stickers
  await make(family.map((p) => I.qrText(p, today, { address: false })));
  t.ok(I.STICKER_SHEETS.length >= 8 && I.STICKER_SHEETS.every((s) => s.shape !== 'circle' && s.w >= 60 && s.h >= 33) && I.STICKER_SHEETS.some((s) => s.id === 'l7173') && I.STICKER_SHEETS.some((s) => s.id === '5163'),
    `${I.STICKER_SHEETS.length} sheets for stickers (${I.STICKER_SHEETS.map((s) => s.id).join(', ')})`);
  for (const sheet of I.STICKER_SHEETS) {
    const b = I.stickerPages(family, codes, { sheet, copies: 2, start: 1, name: true, qr: true, outline: true, today });
    const boxes = L.labelBoxes(sheet), per = boxes.length;
    let ok = true, why = '';
    b.pages.forEach((pg, pi) => {
      for (const w of pg.words) { const bb = box(w); if (!boxes.some((bx) => inside(bb, bx))) { ok = false; why = `"${w.text}" outside every label`; } }
      for (const c of codeBoxes(pg)) if (!boxes.some(([x, y, w, h]) => c[0] >= x && c[2] <= x + w && c[1] >= y && c[3] <= y + h)) { ok = false; why = 'a code outside every label'; }
    });
    const first = b.pages[0].words.filter((w) => w.text === 'IN CASE OF EMERGENCY').map(box);
    const usedFirst = first.some((bb) => inside(bb, boxes[0]));
    t.ok(ok && b.count === 6 && b.pages.length === Math.ceil((1 + 6) / per) && !usedFirst && !b.pages.flatMap((p) => p.words).some((w) => /Indiranagar/.test(w.text)),
      `${sheet.id} (${sheet.w} × ${sheet.h} mm): 6 stickers from label 2, every word and code inside a label, no address${why ? ` — ${why}` : ''}`);
    if (['l7173', '5163', 'l7159'].includes(sheet.id)) {
      const bytes = pdfOf(b.pages, b.title);
      png(bytes, `stickers-${sheet.id}`, 0, 3);
      const read = readLabelCodes(m, bytes, 0, boxes.slice(1, 1 + Math.min(6, per - 1)), tdir, 400);
      if (read) {
        const order = [ananya, ananya, rahul, rahul, kavya, kavya].slice(0, read.length).map((p) => I.qrText(p, today, { address: false }));
        const bad = read.findIndex((r, i) => r.length !== 1 || r[0] !== order[i]);
        t.ok(bad < 0, `${sheet.id}: each sticker's QR code read back by zbar, its text exactly (${read.map((r) => r.length).join(', ')})${bad >= 0 ? ` — label ${bad + 2}: ${JSON.stringify(read[bad][0]?.slice(0, 60))} ≠ ${JSON.stringify(order[bad].slice(0, 60))}` : ''}`);
      }
    }
  }
  {
    const s = L.sheetById('l7173');
    const b = I.stickerPages(family, codes, { sheet: s, copies: 1, start: 0, name: false, qr: false, outline: false, today });
    t.ok(!b.pages[0].words.some((w) => /Iyer$/.test(w.text) && w.bold) && !codeBoxes(b.pages[0]).length && !b.pages[0].layers.some((l) => l.dash) && b.file === 'emergency-stickers-avery-l7173.pdf',
      'stickers without the name, without a code, without outlines; the file named after the sheet');
  }
  {
    // without the name, the code leaves it out too (anyone can scan a code on a school bag)
    const s = L.sheetById('l7173'), anon = I.qrText(kavya, today, { address: false, name: false });
    t.ok(!/Name:|Kavya/.test(anon) && /^IN CASE OF EMERGENCY\nBorn: 2 July 2018\nBlood group: O- \(O negative\)/.test(anon), `the sticker's code without the name (${JSON.stringify(anon.slice(0, 80))})`);
    await make([anon]);
    const b = I.stickerPages([kavya], codes, { sheet: s, copies: 1, start: 0, name: false, qr: true, outline: false, today });
    t.ok(codeBoxes(b.pages[0]).length === 1 && !b.pages[0].words.some((w) => /Kavya/.test(w.text)), 'a sticker without the name: its code is the one without the name, and the name is nowhere on it');
    const read = readLabelCodes(m, pdfOf(b.pages, b.title), 0, L.labelBoxes(s).slice(0, 1), tdir, 400);
    if (read) t.ok(read[0].length === 1 && read[0][0] === anon, 'read back by zbar: no name in the code');
  }

  // ---------------------------------------------------------------- the lock screen
  for (const [w, h] of [[1080, 2400], [750, 1334]]) {
    const text = I.qrText(ananya, today, { address: false });
    const lk = I.lockPage(ananya, codes.get(text), { w, h, today });
    const pg = lk.pages[0];
    t.ok(pg.w === 100 && Math.abs(pg.h - 100 * h / w) < 1e-9 && lk.file === `emergency-lock-screen-ananya-iyer-${w}x${h}.png`, `${w} × ${h}: a page of 100 × ${pg.h.toFixed(1)} units, its file's name`);
    const panel = [6, pg.h * 0.3, 88, Math.min(pg.h * 0.57, pg.h - pg.h * 0.3 - pg.h * 0.12)];
    t.ok(pg.words.every((x) => inside(box(x), panel)) && codeBoxes(pg).every((c) => c[0] >= panel[0] && c[2] <= panel[0] + panel[2] && c[1] >= panel[1] && c[3] <= panel[1] + panel[3]),
      `${w} × ${h}: every word and the code on the panel, between the clock and the shortcuts`);
    const bytes = pdfOf(lk.pages, lk.title);
    const doc = m.Document.openDocument(bytes, 'application/pdf'), k = w / (100 * K);
    const pix = doc.loadPage(0).toPixmap(m.Matrix.scale(k, k), m.ColorSpace.DeviceRGB, false);
    const f = join(tdir, `lock-${w}.png`);
    writeFileSync(f, pix.asPNG());
    if (dump) writeFileSync(join(dump, `lock-${w}x${h}.png`), pix.asPNG());
    const read = readLabelCodes(m, bytes, 0, [[0, 0, 100, pg.h]], tdir, (w / 100) * 25.4);
    if (read) t.ok(read[0].length === 1 && read[0][0] === text, `${w} × ${h}: the QR code read back by zbar from the picture at ${pix.getWidth()} × ${pix.getHeight()} px`);
  }
  {
    const lk = I.lockPage(ananya, null, { w: 750, h: 1334, today });
    t.ok(lk.notes.some((n) => /do not fit/.test(n)) || lk.pages[0].words.some((w) => /Languages|LANGUAGES/.test(w.text)), 'a small screen: what does not fit is cut and said');
  }

  // ---------------------------------------------------------------- fitting labelled fields
  {
    let seed = 7;
    const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    const words = ['Penicillin', 'rash', 'peanuts', 'Asthma', '+91 98450 12345', 'insulin', 'pump', 'Bengaluru', '560038', 'a', 'very-long-word-without-spaces-at-all', 'Dr.', 'Rao', '·'];
    const labels = ['Allergies', 'Conditions', 'Medicines', 'Husband', 'Doctor', 'Insurance', 'Organ donor', 'A label that is long'];
    let bad = 0, cutAtMin = 0, cutTotal = 0, why = '';
    for (let n = 0; n < 500; n++) {
      const fields = Array.from({ length: 1 + Math.floor(rnd() * 6) }, () => ({ label: labels[Math.floor(rnd() * labels.length)], text: Array.from({ length: 1 + Math.floor(rnd() * 14) }, () => words[Math.floor(rnd() * words.length)]).join(' ') }));
      const bx = [rnd() * 20, rnd() * 20, 20 + rnd() * 80, 4 + rnd() * 50], max = 6 + rnd() * 8, min = 4.6 + rnd() * 1.4;
      const f = I.fitFields(fields, ...bx, max, min);
      const out = f.words.filter((w) => !inside(box(w), bx));
      if (out.length) { bad++; why = `"${out[0].text}" outside ${bx.map((v) => v.toFixed(1))}`; }
      if (f.cut) { cutTotal++; if (Math.abs(f.size - min) < 1e-9) cutAtMin++; }
      // the values' words in order: what is shown is the start of the fields' words (all of them unless cut)
      const shown = f.words.filter((w) => !w.bold).map((w) => w.text.replace(/…$/, '')).join(' ').replace(/\s+/g, ' ').trim();
      const all = fields.map((x) => x.text).join(' ').replace(/\s+/g, ' ');
      if (!f.cut && shown.replace(/ /g, '') !== all.replace(/ /g, '')) { bad++; why = `text changed: ${shown} ≠ ${all}`; }
      if (f.cut && !all.replace(/ /g, '').startsWith(shown.replace(/ /g, ''))) { bad++; why = `cut text is not a start: ${shown}`; }
    }
    t.ok(!bad && cutAtMin === cutTotal, `500 random fields in boxes: every word inside, the text whole and in order, cut only at the smallest size (${cutTotal} cut)${why ? ` — ${why}` : ''}`);
    const keep = I.wrapKeep('Rahul Iyer · +91 98450 12345', 30, 7, false);
    t.ok(keep.some((l) => l.includes('+91 98450 12345')), `a phone number is never broken (${JSON.stringify(keep)})`);
    const masked = I.wrapKeep('Rahul Iyer · +91 98XXX XXXXX', 30, 7, false);
    t.ok(masked.some((l) => l.includes('+91 98XXX XXXXX')), `a masked number is kept whole too (${JSON.stringify(masked)})`);
    const prose = I.wrapKeep('TAXI to the hospital at 5 pm, call 108', 22, 7, false);
    t.ok(prose.join(' ') === 'TAXI to the hospital at 5 pm, call 108' && prose.length > 1, `words around numbers still wrap as words (${JSON.stringify(prose)})`);
  }

  // ---------------------------------------------------------------- notes
  {
    const devanagari = { ...ananya, name: 'Ananya Iyer', notes: 'हिंदी बोलती हैं' };
    const long = { ...ananya, name: 'Long Notes', notes: 'Carries an EpiPen in the left pocket of the bag. '.repeat(12) };
    const huge = { ...ananya, name: 'Huge', notes: 'x'.repeat(2400) };
    const texts = [devanagari, long].map((p) => I.qrText(p, today, { address: true }));
    await make(texts);
    codes.set(I.qrText(huge, today, { address: true }), new Error('too much for one QR code'));
    const b = I.walletPages([devanagari, long, huge], codes, { paper: 'a4', copies: 1, qr: true, today });
    t.ok(b.notes.some((n) => /print as "\?"/.test(n) && /the QR code holds them as typed/.test(n)), `another script: printed as "?" — the QR code holds it (${b.notes.join(' | ')})`);
    t.ok(b.notes.some((n) => /do not fit on the card/.test(n) && /Long Notes/.test(n)), 'details that do not fit the card: cut and said');
    t.ok(b.notes.some((n) => /No QR code for Huge: too much for one QR code/.test(n)), 'too much for a QR code: said');
    const read = readLabelCodes(m, pdfOf(b.pages, b.title), 0, [[(210 - 171.2) / 2 + 85.6, 21, 85.6, 54]], tdir, 400);
    if (read) t.ok(read[0][0] === I.qrText(devanagari, today, { address: true }), `the QR code holds Devanagari as typed (UTF-8), read back by zbar (${JSON.stringify(read[0][0]?.slice(-80))})`);
  }

  // ---------------------------------------------------------------- the example: where the QR code goes, no code of made-up details
  {
    const x0 = (210 - 171.2) / 2, back = [x0 + 85.6, 21, 85.6, 54];
    const map = new Map([[I.qrText(I.EXAMPLE, today, { address: true }), I.SAMPLE]]);
    const b = I.walletPages([I.EXAMPLE], map, { paper: 'a4', copies: 1, qr: true, today });
    const pg = b.pages[0], inBack = (x, y) => x >= back[0] && x <= back[0] + back[2] && y >= back[1] && y <= back[1] + back[3];
    const qrWord = pg.words.find((w) => w.text === 'QR code');
    t.ok(qrWord && inBack(qrWord.x, qrWord.y), 'the example card: "QR code" said where its code goes, on the back');
    t.ok(!pg.layers.some((l) => l.rects?.length && l.color === '#000000'), 'the example card: no QR code drawn');
    const dashed = pg.layers.find((l) => l.dash && l.polys?.length === 1 && l.polys[0].every((v, i) => (i % 2 ? v >= back[1] && v <= back[1] + back[3] : v >= back[0] && v <= back[0] + back[2])));
    t.ok(dashed, 'the example card: a dashed square on the back where the code goes');
    t.ok(!b.notes.some((n) => /QR/.test(n)), `the example: nothing said about its code (${b.notes.join(' | ')})`);
    const st = I.stickerPages([I.EXAMPLE], new Map([[I.qrText(I.EXAMPLE, today, { address: false }), I.SAMPLE]]), { sheet: L.sheetById('l7173'), copies: 1, start: 0, name: true, qr: true, outline: false, today });
    t.ok(st.pages[0].words.some((w) => w.text === 'QR code'), 'the example sticker: "QR code" where its code goes');
    const lk = I.lockPage(I.EXAMPLE, I.SAMPLE, { w: 1080, h: 2400, today });
    t.ok(lk.pages[0].words.some((w) => w.text === 'QR code') && lk.module === Infinity, 'the example lock screen: "QR code" where its code goes');
  }

  // ---------------------------------------------------------------- the details file
  {
    const file = I.detailsFile(family, new Date('2026-12-05T10:00:00Z'));
    const j = JSON.parse(file);
    t.ok(j.app === 'SuperUtils' && j.kind === 'family-emergency-card' && j.format === 1 && j.saved === '2026-12-05T10:00:00.000Z', 'the details file: what it is and when');
    const back = I.readDetails(file);
    t.eq(back.people, family, 'saved and read back: the same details');
    t.ok(!back.notes.length, 'nothing to say about a good file');
    const refuse = (text, re, what) => { try { I.readDetails(text); t.ok(false, `${what}: not refused`); } catch (e) { t.ok(re.test(e.message), `${what}: refused — ${e.message}`); } };
    refuse('{', /not JSON/, 'not JSON');
    refuse('[]', /holds no details/, 'a list');
    refuse(JSON.stringify({ kind: 'invoice', number: 1 }), /other details \(invoice\)/, 'another tab\'s details');
    refuse(JSON.stringify({ kind: 'family-emergency-card', format: 2, people: [ananya] }), /newer version/, 'a newer format');
    refuse(JSON.stringify({ kind: 'family-emergency-card', format: 1, people: [] }), /no one/, 'no one in it');
    const odd = I.readDetails(JSON.stringify({ kind: 'family-emergency-card', format: 1, people: [
      { ...ananya, blood: 'Z+', dob: 'yesterday', secret: 'x', name: 'N'.repeat(500), contacts: Array.from({ length: 5 }, (_, i) => ({ name: `C${i}`, rel: '', phone: String(i) })) },
      42,
    ] }));
    const p0 = odd.people[0];
    t.ok(p0.blood === '' && p0.dob === '' && !('secret' in p0) && p0.name.length === 200 && p0.contacts.length === 3 && odd.people[1].name === '' && odd.people.length === 2,
      'wrong values left empty, unknown fields left out, a long name cut, three contacts at most');
    t.ok(odd.notes.length === 3 && odd.notes.some((n) => /blood group/.test(n)) && odd.notes.some((n) => /date of birth/.test(n)) && odd.notes.some((n) => /2 more in the file are left out/.test(n)), `what was left out is said (${odd.notes.join(' | ')})`);
  }
};
