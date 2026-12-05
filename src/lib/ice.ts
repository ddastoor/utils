// Family Emergency Card (potentials #90): a person's medical details and emergency contacts — "in case of emergency" (ICE) — as a
// wallet card of a bank card's size (ISO/IEC 7810 ID-1, 85.6 × 54 mm; front and back side by side, to cut out and fold), as stickers on a
// standard sheet of labels (a school bag, a suitcase), and as a picture for a phone's lock screen. Each carries the details as text and
// as a QR code that any phone's camera reads without the internet (plain text). Pages of vectors (src/lib/vecpage.ts): the tab draws them
// for its preview, MuPDF writes the same as the PDF. The fields are Apple's Medical ID's, with a doctor, health insurance and an address.
// No DOM here: the unit suite runs it in Node.
import { MM, textWidth, writable, roundRectPoly, type Layer, type Page, type Word } from './vecpage';
import { drawCode, labelBoxes, mainCode, perSheet, PAGES, SHEETS, LEAD, ASC, type Code, type Sheet } from './labels';

export interface Contact { name: string; rel: string; phone: string }
export interface Person {
  name: string;
  dob: string; // yyyy-mm-dd, or ''
  blood: string; // an id of BLOOD
  weight: string; // as typed ("18 kg")
  allergies: string; conditions: string; medicines: string; notes: string;
  donor: '' | 'yes' | 'no';
  languages: string;
  contacts: Contact[]; // at most MAX_CONTACTS
  doctor: string; doctorPhone: string;
  insurer: string; policy: string; insPhone: string;
  address: string;
}
export const MAX_CONTACTS = 3;
export const MAX_PEOPLE = 12;
export const MAX_FIELD = 2000;

/** Blood groups: the id kept, what the card shows, in words. The Bombay blood group (Oh, "hh") is rare but found in India: such a
 *  person tests as O and may be given only Bombay blood. */
export const BLOOD: Array<[string, string, string]> = [
  ['', 'Not known', ''],
  ['A+', 'A+', 'A positive'], ['A-', 'A–', 'A negative'], ['B+', 'B+', 'B positive'], ['B-', 'B–', 'B negative'],
  ['AB+', 'AB+', 'AB positive'], ['AB-', 'AB–', 'AB negative'], ['O+', 'O+', 'O positive'], ['O-', 'O–', 'O negative'],
  ['Oh', 'Oh', 'Bombay blood group (hh): only Bombay blood can be given'],
];
const bloodOf = (id: string) => BLOOD.find((b) => b[0] === id && id);

export const emptyContact = (): Contact => ({ name: '', rel: '', phone: '' });
export const emptyPerson = (): Person => ({
  name: '', dob: '', blood: '', weight: '', allergies: '', conditions: '', medicines: '', notes: '', donor: '', languages: '',
  contacts: [emptyContact()], doctor: '', doctorPhone: '', insurer: '', policy: '', insPhone: '', address: '',
});
/** A new person of the family: the contacts, the doctor, the insurance and the address of the one before (a family shares them) */
export function nextPerson(from: Person | undefined): Person {
  const p = emptyPerson();
  if (!from) return p;
  return { ...p, contacts: from.contacts.map((c) => ({ ...c })), doctor: from.doctor, doctorPhone: from.doctorPhone, insurer: from.insurer, policy: '', insPhone: from.insPhone, address: from.address };
}

/** The card the preview shows before a name is typed: clearly an example (its numbers are not numbers). Never saved. */
export const EXAMPLE: Person = {
  ...emptyPerson(),
  name: 'Ananya Iyer', dob: '1988-03-12', blood: 'B+', weight: '58 kg',
  allergies: 'Penicillin (rash); peanuts', conditions: 'Asthma', medicines: 'Salbutamol inhaler, as needed',
  notes: 'Wears contact lenses', donor: 'yes', languages: 'English, Tamil, Hindi',
  contacts: [{ name: 'Rahul Iyer', rel: 'husband', phone: '+91 98XXX XXXXX' }, { name: 'Meera Rao', rel: 'sister', phone: '+91 97XXX XXXXX' }],
  doctor: 'Dr. S. Rao', doctorPhone: '+91 80 XXXX XXXX', insurer: 'Health insurer', policy: 'Policy 0000/0000', insPhone: '1800 XXX XXXX',
};

// ---------------------------------------------------------------- the words
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const isoDate = (s: string) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s); if (!m) return null; const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])); return d.getUTCMonth() === +m[2] - 1 && +m[1] >= 1900 ? d : null; };
/** "12 Mar 1988" (short) or "12 March 1988" */
export function dateText(iso: string, short = true): string {
  const d = isoDate(iso);
  if (!d) return '';
  const m = MONTHS[d.getUTCMonth()];
  return `${d.getUTCDate()} ${short ? m.slice(0, 3) : m} ${d.getUTCFullYear()}`;
}
export const todayIso = (now = new Date()) => `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
/** A field's lines as one line: "Penicillin (rash)⏎peanuts" → "Penicillin (rash); peanuts" */
export const oneLine = (s: string) => s.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).join('; ').replace(/;\s*;/g, ';');
const filled = (c: Contact) => !!(c.name.trim() || c.phone.trim());
export const contactsOf = (p: Person) => p.contacts.filter(filled);
const contactText = (c: Contact) => [c.name.trim(), c.phone.trim()].filter(Boolean).join(' · ');
const contactLine = (c: Contact) => `${c.name.trim()}${c.rel.trim() ? ` (${c.rel.trim()})` : ''}${c.phone.trim() ? `${c.name.trim() ? ': ' : ''}${c.phone.trim()}` : ''}`;
const doctorText = (p: Person) => [p.doctor.trim(), p.doctorPhone.trim()].filter(Boolean).join(' · ');
const insuranceText = (p: Person) => [p.insurer.trim(), p.policy.trim(), p.insPhone.trim() ? `helpline ${p.insPhone.trim()}` : ''].filter(Boolean).join(' · ');

/** What the QR code holds: every detail as plain text, a line each — a phone's camera shows it as it is, without the internet. The
 *  address only where `address` (the wallet card: the stickers and the lock screen are seen by strangers); the name left out where
 *  `name` is false (a sticker without the name — anyone can scan a code). */
export function qrText(p: Person, today: string, o: { address: boolean; name?: boolean }): string {
  const L: string[] = ['IN CASE OF EMERGENCY'];
  if (o.name !== false) L.push(`Name: ${p.name.trim()}`);
  const born = dateText(p.dob, false), b = bloodOf(p.blood);
  if (born) L.push(`Born: ${born}`);
  if (b) L.push(`Blood group: ${b[1].replace('–', '-')} (${b[2]})`);
  const add = (label: string, v: string) => { const t = oneLine(v); if (t) L.push(`${label}: ${t}`); };
  add('Allergies', p.allergies); add('Medical conditions', p.conditions); add('Medicines', p.medicines); add('Medical notes', p.notes);
  add('Weight', p.weight); add('Languages', p.languages);
  if (p.donor) L.push(`Organ donor: ${p.donor === 'yes' ? 'Yes' : 'No'}`);
  const cs = contactsOf(p);
  if (cs.length) { L.push(cs.length === 1 ? 'Emergency contact:' : 'Emergency contacts:'); for (const c of cs) L.push(`- ${contactLine(c)}`); }
  add('Doctor', doctorText(p).replace(' · ', ', '));
  add('Health insurance', insuranceText(p).replace(/ · /g, ', '));
  if (o.address) add('Address', p.address.replace(/\r?\n/g, ', '));
  const up = dateText(today, false);
  if (up) L.push(`Updated: ${up}`);
  return L.join('\n');
}

// ---------------------------------------------------------------- fitting labelled fields in a box
const KEEP = '\u00a0';
/** A line broken into lines of `width` mm at `size` pt — between words, never inside a phone number (the spaces between its digits are
 *  kept: "+91 98450 12345" — or "+91 98XXX XXXXX" — moves to the next line whole); a word or number wider than the line is cut between
 *  characters. */
export function wrapKeep(line: string, width: number, size: number, bold: boolean): string[] {
  const kept = line.replace(/(?<=[\d+()]|[\dX]X) (?=[\d(]|X[\dX])/g, KEEP); // a masked number ("+91 98XXX XXXXX") is kept whole too
  const fits = (t: string) => textWidth(t, size, bold) <= width + 1e-9;
  const out: string[] = [];
  let cur = '';
  for (const word of kept.split(/ +/)) {
    if (!word) continue;
    const next = cur ? `${cur} ${word}` : word;
    if (fits(next)) { cur = next; continue; }
    if (cur) out.push(cur);
    cur = '';
    if (fits(word)) { cur = word; continue; }
    let piece = '';
    for (const ch of [...word]) { if (piece && !fits(piece + ch)) { out.push(piece); piece = ''; } piece += ch; }
    cur = piece;
  }
  if (cur || !out.length) out.push(cur);
  return out.map((l) => l.replace(/\u00a0/g, ' '));
}
export interface Field { label: string; text: string; color?: string }
const GREY = '#4b5563', RED = '#c62828', PINK = '#fdecea', WHITE = '#ffffff', CUT = '#9aa3ad';
const CAP = 0.714; // Noto Sans's capital height, in sizes

/** Fields, a label in small capitals in a column and its text beside it, fitted in a box: the largest size from `max` down to `min` at
 *  which all of them fit (lines wrapped); at `min` what does not fit is cut with "…" (`cut`). Words placed with their baselines. */
export function fitFields(fields: Field[], x: number, y: number, w: number, h: number, max: number, min = 5): { words: Word[]; cut: boolean; size: number; height: number } {
  const fs = fields.map((f) => ({ ...f, label: f.label.toUpperCase(), text: f.text.replace(/[ \t]+/g, ' ').trim() })).filter((f) => f.text);
  if (!fs.length || w <= 4 || h <= 2) return { words: [], cut: false, size: max, height: 0 };
  const lay = (size: number) => {
    const ls = Math.max(4.2, size * 0.78), gap = 1.4;
    const lw = Math.min(w * 0.36, Math.max(...fs.map((f) => textWidth(f.label, ls, true)))) + gap;
    const vw = w - lw;
    const lh = size * LEAD / MM, llh = ls * LEAD / MM, sep = size * 0.32 / MM;
    let yy = 0;
    const rows = fs.map((f) => {
      const vl = f.text.split('\n').flatMap((l) => wrapKeep(l, vw, size, false));
      const ll = wrapKeep(f.label, lw - gap, ls, true);
      // the row's height: its text's lines, or its label's (smaller, on the same first baseline) where they reach further down
      const top = yy, tall = Math.max(vl.length * lh - (LEAD - 1) * size / MM, (ASC * size + (ll.length - 1) * ls * LEAD + (1 - ASC) * ls) / MM);
      yy += tall + sep;
      return { f, vl, ll, top, tall };
    });
    return { rows, ls, lw, lh, llh, height: yy - sep };
  };
  let size = max, L = lay(size);
  while (L.height > h + 1e-9 && size > min) { size = Math.max(min, Math.round((size - 0.25) * 100) / 100); L = lay(size); }
  const words: Word[] = [];
  let cut = false;
  for (const r of L.rows) {
    const base = y + r.top + ASC * size / MM;
    // the lines that fit in the box (all of them unless at the smallest size)
    let vl = r.vl;
    const room = Math.floor((y + h - (y + r.top) + (LEAD - 1) * size / MM) / L.lh + 1e-9);
    if (room <= 0) { cut = true; break; }
    if (vl.length > room) {
      vl = vl.slice(0, room); cut = true;
      let last = vl[vl.length - 1];
      while (last && textWidth(`${last}…`, size, false) > w - L.lw) last = [...last].slice(0, -1).join('');
      vl[vl.length - 1] = `${last}…`;
    }
    r.ll.slice(0, Math.max(1, Math.floor((y + h - (y + r.top)) / L.llh + 1e-9))).forEach((t, i) => words.push({ x, y: base + i * L.llh, size: L.ls, text: t, bold: true, color: r.f.color || GREY }));
    vl.forEach((t, i) => words.push({ x: x + L.lw, y: base + i * L.lh, size, text: t }));
    if (cut) break;
  }
  return { words, cut, size, height: Math.min(h, L.height) };
}

/** One line fitted to a width, from `max` down to `min` points (cut with "…" below that) */
function fitLine(text: string, w: number, max: number, min: number, bold: boolean): { text: string; size: number; cut: boolean } {
  let size = max;
  while (size > min && textWidth(text, size, bold) > w) size = Math.max(min, Math.round((size - 0.25) * 100) / 100);
  if (textWidth(text, size, bold) <= w) return { text, size, cut: false };
  let t = text;
  while (t && textWidth(`${t}…`, size, bold) > w) t = [...t].slice(0, -1).join('');
  return { text: `${t.trimEnd()}…`, size, cut: true };
}

// ---------------------------------------------------------------- pieces of a card
interface Drawn { layers: Layer[]; words: Word[]; cut: boolean; unwritable: boolean; module: number }
const fill = (color: string, polys: number[][] = [], rects: number[] = []): Layer => ({ color, width: 0, fill: true, polys, rects });
const unwritableIn = (p: Person) => ![p.name, p.allergies, p.conditions, p.medicines, p.notes, p.weight, p.languages, p.doctor, p.doctorPhone, p.insurer,
  p.policy, p.insPhone, p.address, ...p.contacts.flatMap((c) => [c.name, c.rel, c.phone])].every((t) => writable(t.replace(/[\r\n\t]/g, ' ')));

/** A red band with "IN CASE OF EMERGENCY" in white, its corners as given (the card's or the label's rounding) */
function band(d: Drawn, x: number, y: number, w: number, h: number, r: [number, number, number, number], right = '') {
  d.layers.push(fill(RED, [roundRectPoly(x, y, w, h, r)]));
  const pad = Math.max(2.2, h * 0.38);
  const rw = right ? textWidth(right, h * 1.2, true) + 2 : 0;
  const t = fitLine('IN CASE OF EMERGENCY', w - 2 * pad - rw, h * 1.25, 4.5, true);
  const base = y + h / 2 + CAP * t.size / MM / 2; // capitals centred in the band
  d.words.push({ x: x + pad, y: base, size: t.size, text: t.text, bold: true, color: WHITE });
  if (right) d.words.push({ x: x + w - pad, y: base, size: Math.min(t.size, h * 1.2), text: right, bold: true, color: WHITE, align: 'r' });
}
/** The blood group in a red badge: "BLOOD GROUP" over "B+" ("BOMBAY" over "Oh") */
function badge(d: Drawn, b: [string, string, string], x: number, y: number, w: number, h: number) {
  d.layers.push(fill(RED, [roundRectPoly(x, y, w, h, Math.min(2.2, h * 0.15))]));
  const top = b[0] === 'Oh' ? 'BOMBAY' : 'BLOOD GROUP';
  const ts = fitLine(top, w - 2.4, 6.5, 3.5, true);
  d.words.push({ x: x + w / 2, y: y + h * 0.27, size: ts.size, text: top, bold: true, color: WHITE, align: 'c' });
  const big = fitLine(b[1], w - 2.4, h * 1.75, 6, true);
  d.words.push({ x: x + w / 2, y: y + h * 0.84, size: big.size, text: big.text, bold: true, color: WHITE, align: 'c' });
}
/** The example's code: no QR code is made of made-up details (one that scans would mislead) — a dashed square says where it goes */
export const SAMPLE: Code = { w: 0, h: 0, rects: [], texts: [], quiet: 0 };
/** A QR code in a square, with its quiet zone (zint's); the size of a module in mm is returned */
function qr(d: Drawn, code: Code, x: number, y: number, side: number) {
  if (code === SAMPLE) {
    const m = side * 0.06;
    d.layers.push({ color: GREY, width: 0.3, dash: [1.2, 0.9], polys: [roundRectPoly(x + m, y + m, side - 2 * m, side - 2 * m, Math.min(2, side * 0.06))] });
    const t = fitLine('QR code', side * 0.76, Math.min(10, side * 0.32), 4, true);
    d.words.push({ x: x + side / 2, y: y + side / 2 + CAP * t.size / MM / 2, size: t.size, text: t.text, bold: true, color: GREY, align: 'c' });
    return Infinity;
  }
  const pg: Page = { w: 0, h: 0, layers: [], words: [] };
  drawCode(pg, code, x, y, side / code.w, side / code.h);
  d.layers.push(...pg.layers);
  return side / Math.max(code.w, code.h);
}

// ---------------------------------------------------------------- the wallet card (ISO/IEC 7810 ID-1), front and back
export const CARD = { w: 85.6, h: 54, r: 3.18 };
const M = 3.4; // the margin inside the card
/** The card's front at x, y (the left half of the pair: its outer corners on the left are rounded) */
export function cardFront(p: Person, x: number, y: number): Drawn {
  const d: Drawn = { layers: [], words: [], cut: false, unwritable: unwritableIn(p), module: Infinity };
  const W = CARD.w, H = CARD.h, R = CARD.r, bh = 8.2;
  band(d, x, y, W, bh, [R, 0, 0, 0], 'ICE');
  const b = bloodOf(p.blood);
  const bw = 17.5, bhh = 15;
  if (b) badge(d, b, x + W - M - bw, y + bh + 2.4, bw, bhh);
  const colW = W - 2 * M - (b ? bw + 2 : 0);
  let yy = y + bh + 2.4;
  const name = fitLine(p.name.trim(), colW, 13, 7, true);
  if (name.cut) d.cut = true;
  d.words.push({ x: x + M, y: yy + ASC * name.size / MM, size: name.size, text: name.text, bold: true });
  yy += name.size * 1.05 / MM;
  const sub = [dateText(p.dob) ? `Born ${dateText(p.dob)}` : '', p.weight.trim() ? `Weight ${p.weight.trim()}` : ''].filter(Boolean).join(' · ');
  if (sub) {
    const s = fitLine(sub, colW, 6.5, 5, false);
    d.words.push({ x: x + M, y: yy + ASC * s.size / MM + 0.4, size: s.size, text: s.text, color: GREY });
    yy += s.size * LEAD / MM + 0.4;
  }
  yy += 1.4;
  // the first contact in a light band at the foot
  const cs = contactsOf(p), first = cs[0];
  const footH = first ? 8.2 : 0;
  const bottom = y + H - (first ? footH + 1.2 : M);
  // the fields start beside the badge: they keep to its column (a box is one width)
  const f = fitFields([{ label: 'Allergies', text: oneLine(p.allergies), color: RED }, { label: 'Conditions', text: oneLine(p.conditions) }, { label: 'Medicines', text: oneLine(p.medicines) }],
    x + M, yy, colW, bottom - yy, 7.5, 5);
  d.words.push(...f.words); if (f.cut) d.cut = true;
  if (first) {
    const fy = y + H - footH;
    d.layers.push(fill(PINK, [roundRectPoly(x, fy, W, footH, [0, 0, 0, R])]));
    const ls = 6, lab = 'CALL', lw = textWidth(lab, ls, true) + 1.6;
    const phone = first.phone.trim(), who = `${first.name.trim()}${first.rel.trim() ? ` (${first.rel.trim()})` : ''}`;
    const base = fy + footH / 2 + 1.05;
    d.words.push({ x: x + M, y: base, size: ls, text: lab, bold: true, color: RED });
    let ps = 9.5, ns = 7;
    const room = W - 2 * M - lw - 1.6;
    while ((textWidth(phone, ps, true) + (who ? textWidth(who, ns, false) + 1.6 : 0)) > room && ps > 7) { ps -= 0.25; ns = Math.max(5, ns - 0.2); }
    const pw = textWidth(phone, ps, true);
    if (phone) d.words.push({ x: x + W - M, y: base + 0.2, size: ps, text: phone, bold: true, align: 'r' });
    if (who) { const n = fitLine(who, room - (phone ? pw + 1.6 : 0), ns, 5, false); if (n.cut) d.cut = true; d.words.push({ x: x + M + lw, y: base, size: n.size, text: n.text }); }
  }
  return d;
}
/** The card's back at x, y (the right half: its outer corners on the right are rounded); `code` the QR code, or none */
export function cardBack(p: Person, x: number, y: number, code: Code | null, today: string): Drawn {
  const d: Drawn = { layers: [], words: [], cut: false, unwritable: false, module: Infinity };
  const W = CARD.w, H = CARD.h, R = CARD.r, bh = 6.4;
  band(d, x, y, W, bh, [0, R, 0, 0]);
  const top = y + bh + 1.8;
  let right = x + W - M;
  if (code) {
    const side = Math.min(32, H - bh - 1.2 - 7.6);
    const qx = x + W - 1.8 - side, qy = y + bh + 0.6;
    d.module = qr(d, code, qx, qy, side);
    const cx = qx + side / 2;
    d.words.push({ x: cx, y: qy + side + 2.2, size: 5.6, text: 'Scan for all the details', bold: true, align: 'c' });
    d.words.push({ x: cx, y: qy + side + 4.5, size: 5, text: '(no internet needed)', color: GREY, align: 'c' });
    right = qx - 1.2;
  }
  const fields: Field[] = contactsOf(p).map((c) => ({ label: c.rel.trim() || 'Contact', text: contactText(c), color: RED }));
  fields.push({ label: 'Doctor', text: doctorText(p) }, { label: 'Insurance', text: insuranceText(p) }, { label: 'Notes', text: oneLine(p.notes) },
    { label: 'Organ donor', text: p.donor === 'yes' ? 'Yes' : p.donor === 'no' ? 'No' : '' }, { label: 'Languages', text: p.languages.trim() },
    { label: 'Address', text: oneLine(p.address).replace(/; /g, ', ') });
  const upd = dateText(today);
  const foot = upd ? 4.2 : 0;
  const f = fitFields(fields, x + M, top, right - x - M, y + H - M - foot - top, 7, 4.6);
  d.words.push(...f.words); if (f.cut) d.cut = true;
  if (upd) d.words.push({ x: x + M, y: y + H - 2.4, size: 5, text: `Updated ${upd}`, color: GREY });
  return d;
}

// ---------------------------------------------------------------- pages
export interface Built { pages: Page[]; title: string; file: string; notes: string[]; count: number; /** wallet cards: the cards' part of each page (x, y, w, h), which the preview shows */ areas?: Array<[number, number, number, number]> }
const slug = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
const nameList = (n: string[]) => (n.length > 2 ? `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}` : n.join(' and '));
const names = (ps: Person[]) => nameList(ps.map((p) => p.name.trim()));
/** what goes wrong drawing a person's card, said once a person */
function notesOf(who: Person[], drawn: Map<Person, Drawn[]>, codes: Map<string, Code | Error>, codeText: (p: Person) => string, qrOn: boolean, what: string): string[] {
  const out: string[] = [];
  const cut = who.filter((p) => drawn.get(p)?.some((d) => d.cut)).map((p) => p.name.trim());
  if (cut.length) out.push(`Some of ${nameList(cut)}'s details do not fit on the ${what}: the end is cut ("…")${qrOn ? ' — the QR code holds them all' : ''}. Shorter details fit larger.`);
  const unw = who.filter((p) => unwritableIn(p)).map((p) => p.name.trim());
  if (unw.length) out.push(`Some characters of ${nameList(unw)}'s details (another script, emoji) cannot be printed in this PDF's font: they print as "?"${qrOn ? '; the QR code holds them as typed' : ''}. Latin letters and the common signs work.`);
  if (qrOn) {
    for (const p of who) {
      const c = codes.get(codeText(p));
      if (c instanceof Error) out.push(`No QR code for ${p.name.trim()}: ${c.message.replace(/\.\s*$/, '')}. Shorter notes or address make it fit.`);
    }
    const small = who.map((p) => [p, Math.min(...(drawn.get(p) || []).map((d) => d.module))] as const).filter(([, m]) => m < 0.3);
    for (const [p, m] of small) out.push(`The QR code of ${p.name.trim()}'s ${what} comes out small (squares of ${m.toFixed(2)} mm) — a phone reads it up close; fewer details make it larger.`);
  }
  return out;
}

export interface CardOpts { paper: 'a4' | 'letter'; copies: number; qr: boolean; today: string }
/** Wallet cards: each person's front and back side by side (85.6 × 54 mm each), four pairs a page, an outline to cut along and a fold
 *  line between the halves. `codes` holds each person's QR code by its text. */
export function walletPages(people: Person[], codes: Map<string, Code | Error>, o: CardOpts): Built {
  const P = PAGES[o.paper], pw = CARD.w * 2, gap = 9, top = 21;
  const x = (P.w - pw) / 2, per = Math.max(1, Math.floor((P.h - top - 8 + gap) / (CARD.h + gap)));
  const who = people.filter((p) => p.name.trim()), drawn = new Map<Person, Drawn[]>();
  const seq: Person[] = [];
  for (const p of who) for (let k = 0; k < Math.max(1, Math.min(20, Math.round(o.copies))); k++) seq.push(p);
  const pages: Page[] = [], areas: Array<[number, number, number, number]> = [];
  const text = (p: Person) => qrText(p, o.today, { address: true });
  seq.forEach((p, i) => {
    const slot = i % per;
    if (!slot) areas.push([x - 3, top - 5.5, pw + 6, 0]);
    areas[areas.length - 1][3] = slot * (CARD.h + gap) + CARD.h + 9; // to the last card's foot and its fold line
    if (!slot) {
      const pg: Page = { w: P.w, h: P.h, layers: [], words: [] };
      const lines = wrapKeep('Cut each card out along its grey line, fold it in the middle along the dashes (the printed sides out) and glue the halves back to back — then laminate it or keep it in a card sleeve, in your wallet.', pw, 7, false);
      lines.forEach((t, k) => pg.words.push({ x, y: 9 + k * 3.2, size: 7, text: t, color: GREY }));
      pages.push(pg);
    }
    const pg = pages[pages.length - 1], y = top + slot * (CARD.h + gap);
    const c = o.qr ? codes.get(text(p)) : undefined;
    const f = cardFront(p, x, y), b = cardBack(p, x + CARD.w, y, c && !(c instanceof Error) ? c : null, o.today);
    drawn.set(p, [...(drawn.get(p) || []), f, b]);
    pg.layers.push(...f.layers, ...b.layers);
    pg.words.push(...f.words, ...b.words);
    // the outline to cut along, the fold between the halves
    pg.layers.push({ color: CUT, width: 0.2, polys: [roundRectPoly(x, y, pw, CARD.h, CARD.r)] });
    pg.layers.push({ color: CUT, width: 0.2, dash: [1.4, 1], lines: [x + CARD.w, y - 2.5, x + CARD.w, y + CARD.h + 2.5] });
    pg.words.push({ x: x + CARD.w, y: y - 3.4, size: 5, text: 'fold', color: GREY, align: 'c' });
  });
  const notes = who.length ? notesOf(who, drawn, codes, text, o.qr, 'card') : ['Type a name to make a card.'];
  if (people.length > who.length && who.length) notes.push(`${people.length - who.length === 1 ? 'A person' : `${people.length - who.length} people`} without a name ${people.length - who.length === 1 ? 'is' : 'are'} left out.`);
  return {
    pages, notes, count: seq.length, areas,
    title: `Emergency card${who.length === 1 ? '' : 's'}${who.length ? ` — ${names(who)}` : ''}`,
    file: who.length === 1 ? `emergency-card-${slug(who[0].name) || 'card'}.pdf` : 'emergency-cards.pdf',
  };
}

// ---------------------------------------------------------------- stickers on a sheet of labels
/** The label tab's sheets large enough for a sticker of the details (rectangles at least 60 × 33 mm, at most 110 × 100) */
export const STICKER_SHEETS: Sheet[] = SHEETS.filter((s) => s.shape !== 'circle' && s.w >= 60 && s.h >= 33 && s.w <= 110 && s.h <= 100);
export interface StickerOpts { sheet: Sheet; copies: number; start: number; name: boolean; qr: boolean; outline: boolean; today: string }
/** One sticker in a label's box: the band, the name (if asked), the blood group, allergies, conditions, the contacts; a QR code on the
 *  right where the label is tall enough. The address is never on a sticker. */
export function sticker(p: Person, bx: number, by: number, bw: number, bh: number, radius: number, code: Code | null, o: { name: boolean }): Drawn {
  const d: Drawn = { layers: [], words: [], cut: false, unwritable: unwritableIn(p), module: Infinity };
  const inset = 1.2, x = bx + inset, y = by + inset, w = bw - 2 * inset, h = bh - 2 * inset;
  const r = Math.max(0, radius - inset * 0.5);
  const bandH = Math.max(5.5, Math.min(8.5, bh * 0.17));
  band(d, x, y, w, bandH, [r, r, r, r]);
  const pad = 1.8, top = y + bandH + 1.6, bottom = y + h - 0.6;
  let right = x + w - pad;
  if (code) {
    const side = Math.min(bottom - (y + bandH + 0.4), w * 0.42);
    if (side >= 17) {
      const qx = x + w - side, qy = y + bandH + 0.4;
      d.module = qr(d, code, qx, qy, side);
      right = qx - 0.6;
    }
  }
  let yy = top;
  if (o.name && p.name.trim()) {
    const n = fitLine(p.name.trim(), right - x - pad, Math.min(12, h * 0.42), 6, true);
    if (n.cut) d.cut = true;
    d.words.push({ x: x + pad, y: yy + ASC * n.size / MM, size: n.size, text: n.text, bold: true });
    yy += n.size * 1.12 / MM + 0.6;
  }
  const b = bloodOf(p.blood);
  const fields: Field[] = [
    { label: 'Blood group', text: b ? (b[0] === 'Oh' ? 'Bombay (Oh)' : b[1]) : '', color: RED },
    { label: 'Allergies', text: oneLine(p.allergies), color: RED },
    { label: 'Conditions', text: oneLine(p.conditions) },
    ...contactsOf(p).map((c) => ({ label: c.rel.trim() || 'Contact', text: contactText(c), color: RED })),
  ];
  const f = fitFields(fields, x + pad, yy, right - x - pad, bottom - yy, 8, 4.6);
  d.words.push(...f.words); if (f.cut) d.cut = true;
  return d;
}
export function stickerPages(people: Person[], codes: Map<string, Code | Error>, o: StickerOpts): Built {
  const s = o.sheet, P = PAGES[s.page], boxes = labelBoxes(s), per = perSheet(s);
  const who = people.filter((p) => p.name.trim()), drawn = new Map<Person, Drawn[]>();
  const seq: Person[] = [];
  for (const p of who) for (let k = 0; k < Math.max(1, Math.min(per * 10, Math.round(o.copies))); k++) seq.push(p);
  const start = Math.max(0, Math.min(per - 1, Math.round(o.start)));
  const pages: Page[] = [];
  const text = (p: Person) => qrText(p, o.today, { address: false, name: o.name });
  seq.forEach((p, i) => {
    const slot = (start + i) % per;
    if (!pages.length || slot === 0 && i > 0) {
      const pg: Page = { w: P.w, h: P.h, layers: [], words: [] };
      if (o.outline) pg.layers.push({ color: CUT, width: 0.15, dash: [1.2, 0.9], polys: boxes.map(([bx, by, bw, bh]) => roundRectPoly(bx, by, bw, bh, s.shape === 'round' ? s.radius || 0 : 0)) });
      pages.push(pg);
    }
    const pg = pages[pages.length - 1], [bx, by, bw, bh] = boxes[slot];
    const c = o.qr ? codes.get(text(p)) : undefined;
    const dd = sticker(p, bx, by, bw, bh, s.shape === 'round' ? s.radius || 0 : 0, c && !(c instanceof Error) ? c : null, { name: o.name });
    drawn.set(p, [...(drawn.get(p) || []), dd]);
    pg.layers.push(...dd.layers); pg.words.push(...dd.words);
  });
  const notes = who.length ? notesOf(who, drawn, codes, text, o.qr, 'sticker') : ['Type a name to make the stickers.'];
  const maker = mainCode(s);
  return {
    pages, notes, count: seq.length,
    title: `Emergency stickers${who.length ? ` — ${names(who)}` : ''} on ${maker || 'a sheet of labels'}`,
    file: `emergency-stickers-${slug(maker) || 'labels'}.pdf`,
  };
}

// ---------------------------------------------------------------- the lock screen
export interface Phone { id: string; name: string; w: number; h: number }
export const PHONES: Phone[] = [
  { id: 'p1080', name: 'Android phone, 1080 × 2400', w: 1080, h: 2400 },
  { id: 'p1440', name: 'Android phone (QHD+), 1440 × 3200', w: 1440, h: 3200 },
  { id: 'p1170', name: 'iPhone 12 – 14, 1170 × 2532', w: 1170, h: 2532 },
  { id: 'p1179', name: 'iPhone 15 – 16, 1179 × 2556', w: 1179, h: 2556 },
  { id: 'p1290', name: 'iPhone Pro Max / Plus, 1290 × 2796', w: 1290, h: 2796 },
  { id: 'p1320', name: 'iPhone 16 Pro Max, 1320 × 2868', w: 1320, h: 2868 },
  { id: 'p750', name: 'iPhone SE, 750 × 1334', w: 750, h: 1334 },
];
/** The lock screen's picture as a page 100 units wide (drawn at width ÷ 100 pixels a unit): a dark ground, the details on a white panel
 *  between the clock above and the shortcuts below, a QR code at the panel's foot. The address is left out. */
export function lockPage(p: Person, code: Code | null, o: { w: number; h: number; today: string }): Built & { module: number } {
  const W = 100, H = (100 * o.h) / o.w;
  const pg: Page = { w: W, h: H, layers: [fill('#111827', [], [0, 0, W, H])], words: [] };
  const d: Drawn = { layers: [], words: [], cut: false, unwritable: unwritableIn(p), module: Infinity };
  const px = 6, pw = W - 12, py = H * 0.3, ph = Math.min(H * 0.57, H - py - H * 0.12);
  d.layers.push(fill(WHITE, [roundRectPoly(px, py, pw, ph, 4)]));
  const bandH = 8.5;
  band(d, px, py, pw, bandH, [4, 4, 0, 0], 'ICE');
  const M2 = 4.5, b = bloodOf(p.blood), bw = 21, bhh = 17;
  if (b) badge(d, b, px + pw - M2 - bw, py + bandH + 3, bw, bhh);
  const colW = pw - 2 * M2 - (b ? bw + 2.5 : 0);
  let yy = py + bandH + 3;
  const name = fitLine(p.name.trim(), colW, 21, 10, true);
  if (name.cut) d.cut = true;
  d.words.push({ x: px + M2, y: yy + ASC * name.size / MM, size: name.size, text: name.text, bold: true });
  yy += name.size * 1.08 / MM;
  const sub = [dateText(p.dob) ? `Born ${dateText(p.dob)}` : '', p.weight.trim() ? `Weight ${p.weight.trim()}` : ''].filter(Boolean).join(' · ');
  if (sub) { const s = fitLine(sub, colW, 10, 7, false); d.words.push({ x: px + M2, y: yy + ASC * s.size / MM + 0.6, size: s.size, text: s.text, color: GREY }); yy += s.size * LEAD / MM + 0.6; }
  yy = Math.max(yy + 2, b ? py + bandH + 3 + bhh + 2.5 : 0);
  // the QR code at the foot of the panel, centred
  let foot = py + ph - 3.4;
  const upd = dateText(o.today);
  if (upd) { d.words.push({ x: px + M2, y: py + ph - 2.6, size: 7, text: `Updated ${upd}`, color: GREY }); foot -= 3.2; }
  if (code) {
    const side = Math.min(34, (py + ph - yy) * 0.42);
    const qx = px + (pw - side) / 2, qy = foot - 4.2 - side;
    d.module = qr(d, code, qx, qy, side);
    d.words.push({ x: px + pw / 2, y: foot - 1.2, size: 8, text: 'Scan for all the details (no internet needed)', bold: true, align: 'c' });
    foot = qy - 1.5;
  }
  const fields: Field[] = [
    { label: 'Allergies', text: oneLine(p.allergies), color: RED }, { label: 'Conditions', text: oneLine(p.conditions) },
    { label: 'Medicines', text: oneLine(p.medicines) }, { label: 'Notes', text: oneLine(p.notes) },
    ...contactsOf(p).map((c) => ({ label: c.rel.trim() || 'Contact', text: contactText(c), color: RED })),
    { label: 'Doctor', text: doctorText(p) }, { label: 'Organ donor', text: p.donor === 'yes' ? 'Yes' : p.donor === 'no' ? 'No' : '' },
    { label: 'Languages', text: p.languages.trim() },
  ];
  const f = fitFields(fields, px + M2, yy, pw - 2 * M2, foot - yy, 13, 7);
  d.words.push(...f.words); if (f.cut) d.cut = true;
  pg.layers.push(...d.layers); pg.words.push(...d.words);
  const notes: string[] = [];
  if (d.cut) notes.push(`Some of ${p.name.trim()}'s details do not fit on the picture: the end is cut ("…")${code ? ' — the QR code holds them all' : ''}.`);
  if (d.unwritable) notes.push('Some characters (another script, emoji) cannot be drawn in this font: they show as "?"' + (code ? '; the QR code holds them as typed.' : '.'));
  return { pages: [pg], notes, count: 1, module: d.module, title: `Lock screen — ${p.name.trim()}`, file: `emergency-lock-screen-${slug(p.name) || 'phone'}-${o.w}x${o.h}.png` };
}

// ---------------------------------------------------------------- the details file
export const FILE_KIND = 'family-emergency-card';
/** The details as a file of one's own (nothing is stored in the browser) */
export function detailsFile(people: Person[], now = new Date()): string {
  return JSON.stringify({ app: 'SuperUtils', kind: FILE_KIND, format: 1, saved: now.toISOString(), people }, null, 2);
}
const str = (v: unknown, max = MAX_FIELD) => (typeof v === 'string' ? v.slice(0, max) : typeof v === 'number' ? String(v) : '');
/** A details file read back: every field checked (a wrong type left empty, too long cut, unknown fields left out); what was left out is
 *  said. A file of another kind, of a newer format or not JSON is refused in words. */
export function readDetails(text: string): { people: Person[]; notes: string[] } {
  let j: any;
  try { j = JSON.parse(text.replace(/^﻿/, '')); } catch { throw new Error('This file is not a details file (it is not JSON).'); }
  if (!j || typeof j !== 'object' || Array.isArray(j)) throw new Error('This file holds no details.');
  if (j.kind !== FILE_KIND) throw new Error(j.kind ? `This file holds other details (${String(j.kind).slice(0, 40)}).` : 'This file holds no emergency card details.');
  if (typeof j.format === 'number' && j.format > 1) throw new Error('This file was made by a newer version of this tab: reload the page and try again.');
  if (!Array.isArray(j.people) || !j.people.length) throw new Error('This file holds no one\'s details.');
  const notes: string[] = [];
  if (j.people.length > MAX_PEOPLE) notes.push(`The file holds ${j.people.length} people: the first ${MAX_PEOPLE} are read.`);
  let blood = 0, contacts = 0, dob = 0;
  const people = j.people.slice(0, MAX_PEOPLE).map((q: any): Person => {
    const p = emptyPerson();
    if (!q || typeof q !== 'object') return p;
    for (const k of ['name', 'weight', 'allergies', 'conditions', 'medicines', 'notes', 'languages', 'doctor', 'doctorPhone', 'insurer', 'policy', 'insPhone', 'address'] as const) p[k] = str(q[k]);
    p.name = p.name.slice(0, 200);
    if (BLOOD.some((b) => b[0] === q.blood)) p.blood = q.blood; else if (q.blood) blood++;
    if (typeof q.dob === 'string' && isoDate(q.dob)) p.dob = q.dob; else if (q.dob) dob++;
    p.donor = q.donor === 'yes' || q.donor === 'no' ? q.donor : '';
    const cs = Array.isArray(q.contacts) ? q.contacts : [];
    if (cs.length > MAX_CONTACTS) contacts += cs.length - MAX_CONTACTS;
    p.contacts = cs.slice(0, MAX_CONTACTS).map((c: any) => ({ name: str(c?.name, 200), rel: str(c?.rel, 80), phone: str(c?.phone, 80) }));
    if (!p.contacts.length) p.contacts = [emptyContact()];
    return p;
  });
  if (blood) notes.push(`${blood === 1 ? 'A blood group' : `${blood} blood groups`} in the file ${blood === 1 ? 'is' : 'are'} not one of the list: left empty.`);
  if (dob) notes.push(`${dob === 1 ? 'A date of birth' : `${dob} dates of birth`} in the file ${dob === 1 ? 'is' : 'are'} not a date: left empty.`);
  if (contacts) notes.push(`At most ${MAX_CONTACTS} contacts a person: ${contacts} more in the file ${contacts === 1 ? 'is' : 'are'} left out.`);
  return { people, notes };
}
