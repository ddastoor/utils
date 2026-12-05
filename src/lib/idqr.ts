// The Aadhaar & e-Invoice QR Verifier's readers (no DOM): what a scanned text is, the Aadhaar Secure QR (both layouts),
// the older XML QR of Aadhaar letters, the GST e-invoice's signed QR (a JWT), and the checks — UIDAI's signature with
// WebCrypto (RSA, SHA-256; the browser's own C++), a mobile number or e-mail address against the QR's hashes. The keys:
// src/lib/idqr-keys.json (scripts/make-idqr-keys.mjs; where each came from: scripts/data/idqr/README.md). CLAUDE.md §3
// "Aadhaar & e-Invoice QR Verifier".
import KEYS from './idqr-keys.json';

export class IdqrError extends Error {}

/** A key the page checks with: UIDAI's (bundled), one the reader added, or one found in a PDF's signature. */
export interface Key {
  id: string; name: string; cn: string; issuer: string; from: string; to: string; sha256: string; sha1?: string;
  spki: string; source: 'uidai' | 'added' | 'pdf';
  /** the UIDAI key this is, when its fingerprint is one the page knows (an added copy of UIDAI's 2026 certificate) */
  uidai?: string;
}
export interface Pinned { id: string; name: string; cn: string; to: string; file: string; sha256: string }

export const BUNDLED: Key[] = KEYS.keys.map((k) => ({ ...k, source: 'uidai' as const }));
export const PINNED: Pinned[] = KEYS.pinned;
/** The last day a bundled UIDAI key covers. */
export const LAST_BUNDLED = BUNDLED.reduce((a, k) => (k.to > a ? k.to : a), '');

export type Kind = 'secure' | 'xml' | 'einvoice' | 'jwt' | 'other';

const b64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const b64url = (s: string) => b64(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4));
const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');

/** What a scanned or pasted text is. */
export function kindOf(text: string): Kind {
  const t = text.trim();
  if (/^\d[\d\s]{99,}$/.test(t)) return 'secure';
  if (/<\s*(?:PrintLetterBarcodeData|QPD[AB]|QDB)\b/i.test(t) || /^<\?xml\b/i.test(t)) return 'xml';
  if (/^[\w-]+\.[\w-]+\.[\w-]+$/.test(t)) {
    try {
      const head = JSON.parse(new TextDecoder().decode(b64url(t.split('.')[0])));
      if (!head || typeof head.alg !== 'string') return 'other';
      return readJwt(t).invoice ? 'einvoice' : 'jwt';
    } catch { return 'other'; }
  }
  return 'other';
}

// ------------------------------------------------------------------------------------------------ the Secure QR
export interface SecureQr {
  /** "V2", "V5" … or null: the first layout (2019 – 2022) */
  version: string | null;
  /** 0 none, 1 an e-mail address, 2 a mobile number, 3 both are registered with the Aadhaar */
  indicator: '0' | '1' | '2' | '3';
  refId: string; last4: string;
  /** when UIDAI made the QR, India time: [date "YYYY-MM-DD", time "hh:mm:ss"], and the moment in UTC (ms) */
  made: { date: string; time: string; ms: number } | null;
  name: string; dob: string; gender: string; careof: string; dist: string; landmark: string; house: string; loc: string;
  pc: string; po: string; state: string; street: string; subdist: string; vtc: string;
  mobileLast4: string | null;
  photo: Uint8Array | null; photoKind: 'j2k' | 'jp2' | 'jpeg' | 'png' | 'unknown' | null;
  emailHash: Uint8Array | null; mobileHash: Uint8Array | null;
  signed: Uint8Array; signature: Uint8Array;
  notes: string[];
}
const FIELDS = ['indicator', 'refId', 'name', 'dob', 'gender', 'careof', 'dist', 'landmark', 'house', 'loc', 'pc', 'po', 'state', 'street', 'subdist', 'vtc'] as const;
/** A real Secure QR holds 2,000 – 3,500 digits; a QR code cannot hold more than 7,089. */
export const MAX_DIGITS = 8000;
const MAX_UNPACKED = 64 * 1024;

/** The decimal number as bytes (big-endian). */
export function numberBytes(digits: string): Uint8Array {
  let h = BigInt(digits).toString(16);
  if (h.length % 2) h = '0' + h;
  const out = new Uint8Array(h.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(h.substr(i * 2, 2), 16);
  return out;
}

/** gunzip with the browser's (and Node's) DecompressionStream, at most `max` bytes out. */
export async function gunzip(b: Uint8Array, max = MAX_UNPACKED): Promise<Uint8Array> {
  const ds = new DecompressionStream('gzip');
  const w = ds.writable.getWriter();
  w.write(b as Uint8Array<ArrayBuffer>).catch(() => {}); w.close().catch(() => {});
  const r = ds.readable.getReader();
  const parts: Uint8Array[] = []; let n = 0;
  for (;;) {
    const { done, value } = await r.read();
    if (done) break;
    n += value.length;
    if (n > max) { r.cancel().catch(() => {}); throw new IdqrError('The QR unpacks to more than an Aadhaar QR holds: it is not one.'); }
    parts.push(value);
  }
  const out = new Uint8Array(n); let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

/** A field's text: UTF-8 where its bytes are UTF-8 with letters beyond ASCII, else ISO-8859-1 (UIDAI's encoding). */
function text(b: Uint8Array): string {
  if (b.some((x) => x >= 0x80)) { try { return new TextDecoder('utf-8', { fatal: true }).decode(b).trim(); } catch { /* ISO-8859-1 */ } }
  let s = ''; for (const x of b) s += String.fromCharCode(x);
  return s.trim();
}

function photoKind(p: Uint8Array): SecureQr['photoKind'] {
  if (p[0] === 0xff && p[1] === 0x4f && p[2] === 0xff && p[3] === 0x51) return 'j2k';
  if (p[4] === 0x6a && p[5] === 0x50 && p[6] === 0x20 && p[7] === 0x20) return 'jp2';
  if (p[0] === 0xff && p[1] === 0xd8) return 'jpeg';
  if (p[0] === 0x89 && p[1] === 0x50) return 'png';
  return 'unknown';
}

/** Read an Aadhaar Secure QR's digits (the long number a QR scanner gives). Throws IdqrError in words. */
export async function readSecure(input: string): Promise<SecureQr> {
  const digits = input.replace(/\s+/g, '');
  if (!/^\d+$/.test(digits)) throw new IdqrError('An Aadhaar Secure QR holds a long number of digits only — this text is something else.');
  if (digits.length > MAX_DIGITS) throw new IdqrError(`This number has ${digits.length.toLocaleString('en-IN')} digits — more than a QR code holds.`);
  if (digits.length < 600) throw new IdqrError(`This number has only ${digits.length} digits — an Aadhaar Secure QR has about 2,000 – 3,500. Was it cut short?`);
  const packed = numberBytes(digits);
  if (packed[0] !== 0x1f || packed[1] !== 0x8b) throw new IdqrError('This number is not an Aadhaar Secure QR: it does not unpack (it may have been misread — scan it again).');
  let raw: Uint8Array;
  try { raw = await gunzip(packed); } catch (e) {
    if (e instanceof IdqrError) throw e;
    throw new IdqrError('The QR’s number does not unpack whole: it was cut short or misread — scan it again, closer and in good light.');
  }
  if (raw.length <= 256 + 20) throw new IdqrError('The QR holds too little to be an Aadhaar Secure QR.');
  const signed = raw.subarray(0, raw.length - 256), signature = raw.subarray(raw.length - 256);
  const notes: string[] = [];
  // a version mark ("V2", "V5" …) and its 0xFF first, else the first layout
  let version: string | null = null;
  const m = /^V(\d{1,2})$/.exec(text(signed.subarray(0, Math.max(0, signed.indexOf(0xff)))));
  if (m && signed.indexOf(0xff) <= 3) version = 'V' + m[1];
  const names: string[] = version ? ['version', ...FIELDS, 'mobileLast4'] : [...FIELDS];
  const f: Record<string, string> = {};
  let at = 0;
  for (const n of names) {
    const end = signed.indexOf(0xff, at);
    if (end < 0) throw new IdqrError('The QR has fewer fields than an Aadhaar Secure QR — it was cut short or is another kind of code.');
    f[n] = text(signed.subarray(at, end)); at = end + 1;
  }
  if (version && !['V2', 'V3', 'V4', 'V5'].includes(version)) notes.push(`The QR is of version ${version.slice(1)}, newer than the layouts this page knows; it is read as version 2's — check its fields against the card. The signature check does not depend on the layout.`);
  const indicator = f.indicator as SecureQr['indicator'];
  if (!['0', '1', '2', '3'].includes(indicator)) throw new IdqrError('The QR’s first field is not one an Aadhaar Secure QR has — it is another kind of code, or misread.');
  // the photo, then the hashes (e-mail first, mobile last): where the photo's codestream ends (its EOC mark, FF D9)
  // says how many hashes follow — the readers of version 2 disagree whether it still carries them
  const rest = signed.subarray(at);
  const want = indicator === '3' ? 64 : indicator === '0' ? 0 : 32;
  const endsAt = (h: number) => rest.length - h >= 4 && rest[rest.length - h - 2] === 0xff && rest[rest.length - h - 1] === 0xd9;
  let h: number | null = endsAt(want) ? want : null;
  if (h === null) for (const c of [0, 32, 64]) if (c !== want && endsAt(c)) { h = c; break; }
  let found = true;
  if (h === null) { h = Math.min(want, rest.length); found = false; }
  const photo = rest.subarray(0, rest.length - h), tail = rest.subarray(rest.length - h);
  let emailHash: Uint8Array | null = null, mobileHash: Uint8Array | null = null;
  if (h === want && want > 0) {
    if (indicator === '1' || indicator === '3') emailHash = tail.subarray(0, 32);
    if (indicator === '2' || indicator === '3') mobileHash = tail.subarray(tail.length - 32);
  } else if (want > 0) {
    notes.push(h === 0 ? 'The QR carries no hash of the registered mobile number or e-mail address (newer cards leave them out), so neither can be checked against it.'
      : 'The QR carries fewer hashes than it says; the mobile number and e-mail address cannot be checked against it.');
  }
  if (!found && photo.length) notes.push('The photo’s end could not be found; the hashes are read where the layout puts them.');
  const refId = f.refId;
  const mm = /^(\d{4})(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(\d{0,3})$/.exec(refId);
  let made: SecureQr['made'] = null;
  if (mm) {
    const [, , y, mo, d, hh, mi, ss, ms] = mm;
    const t = Date.UTC(+y, +mo - 1, +d, +hh, +mi, +ss, +(ms || 0)) - 330 * 60000;
    if (Number.isFinite(t) && +mo >= 1 && +mo <= 12 && +d >= 1 && +d <= 31) made = { date: `${y}-${mo}-${d}`, time: `${hh}:${mi}:${ss}`, ms: t };
  }
  return {
    version, indicator, refId, last4: /^\d{4}/.test(refId) ? refId.slice(0, 4) : '', made,
    name: f.name, dob: f.dob, gender: f.gender, careof: f.careof, dist: f.dist, landmark: f.landmark, house: f.house, loc: f.loc,
    pc: f.pc, po: f.po, state: f.state, street: f.street, subdist: f.subdist, vtc: f.vtc,
    mobileLast4: version ? (/^\d{4}$/.test(f.mobileLast4) ? f.mobileLast4 : null) : null,
    photo: photo.length ? photo : null, photoKind: photo.length ? photoKind(photo) : null,
    emailHash, mobileHash, signed, signature, notes,
  };
}

// ------------------------------------------------------------------------------------------------ signatures
const imported = new Map<string, Promise<CryptoKey>>();
const importKey = (k: Key) => {
  let p = imported.get(k.sha256 + k.spki.length);
  if (!p) {
    p = crypto.subtle.importKey('spki', b64(k.spki) as Uint8Array<ArrayBuffer>, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    p.catch(() => imported.delete(k.sha256 + k.spki.length));
    imported.set(k.sha256 + k.spki.length, p);
  }
  return p;
};

/** The first key whose RSA signature (SHA-256, PKCS #1 v1.5) over `data` is `sig`; null when none is. */
export async function whoSigned(data: Uint8Array, sig: Uint8Array, keys: Key[]): Promise<Key | null> {
  for (const k of keys) {
    let ck: CryptoKey;
    try { ck = await importKey(k); } catch { continue; } // not an RSA key
    if (await crypto.subtle.verify('RSASSA-PKCS1-v1_5', ck, sig as Uint8Array<ArrayBuffer>, data as Uint8Array<ArrayBuffer>)) return k;
  }
  return null;
}

/** A key from the certificate reader's answer (devcore-x509: a certificate or a public key) — null for anything else. */
export function keyOf(item: any, source: Key['source'], pinned: Pinned[] = PINNED): Key | null {
  if (!item || !item.spki || (item.kind !== 'certificate' && item.kind !== 'pubkey')) return null;
  const day = (s: number) => (Number.isFinite(s) ? new Date(s * 1000).toISOString().slice(0, 10) : '');
  const pin = pinned.find((p) => p.sha256 === item.sha256) || BUNDLED.find((b) => b.sha256 === item.sha256);
  const cn = item.cn || (item.kind === 'pubkey' ? 'a public key' : (item.subject || '').slice(0, 80));
  return {
    id: `${source}-${item.sha256}`, name: pin ? pin.name : cn, cn, issuer: item.issuer || '', from: day(item.notBefore), to: day(item.notAfter),
    sha256: item.sha256, sha1: item.sha1, spki: item.spki, source, uidai: pin?.id,
  };
}

export interface Verdict { level: 'ok' | 'warn' | 'err'; title: string; lines: string[] }
const longDate = (iso: string) => {
  const d = new Date(iso + 'T00:00:00Z');
  return Number.isFinite(d.getTime()) ? d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) : iso;
};
export const madeText = (m: NonNullable<SecureQr['made']>) => {
  const [hh, mi] = m.time.split(':').map(Number);
  return `${longDate(m.date)}, ${((hh + 11) % 12) + 1}:${String(mi).padStart(2, '0')} ${hh < 12 ? 'am' : 'pm'} (India time)`;
};
const keyLine = (k: Key) => `${k.cn}${k.from && k.to ? `, valid ${longDate(k.from)} – ${longDate(k.to)}` : ''}`;

/** What the signature check says, in words. `key` = the key that verified it (whoSigned), or null. */
export function verdictSecure(qr: SecureQr, key: Key | null, keys: Key[], pinned: Pinned[] = PINNED): Verdict {
  const lines: string[] = [];
  if (key) {
    const uidai = key.source === 'uidai' || !!key.uidai || !!pinned.find((p) => p.sha256 === key.sha256);
    if (qr.made && key.from && key.to) {
      const t = qr.made.ms, a = Date.parse(key.from + 'T00:00:00Z'), b = Date.parse(key.to + 'T23:59:59Z');
      if (t < a - 86400000 || t > b + 86400000) lines.push(`The QR says it was made on ${madeText(qr.made)} — outside the key’s years. That date is part of what was signed.`);
    }
    if (uidai) {
      const how = key.source === 'uidai' ? '' : key.source === 'pdf' ? ' (found in the PDF’s own signature; its fingerprint is UIDAI’s)' : ' (you added it; its fingerprint is UIDAI’s)';
      return { level: 'ok', title: 'Signed by UIDAI — genuine and unchanged', lines: [`Checked with ${key.name}${how}: ${keyLine(key)}.`, ...lines] };
    }
    return { level: 'warn', title: 'Signed by the key you added — not one this page knows as UIDAI’s',
      lines: [`The QR is unchanged since ${key.cn} signed it, but only UIDAI’s key shows that UIDAI made it.`, ...lines] };
  }
  const hasLatest = keys.some((k) => k.uidai || pinned.some((p) => p.sha256 === k.sha256));
  const after = qr.made && qr.made.date > LAST_BUNDLED;
  if (after && !hasLatest) {
    return { level: 'warn', title: 'Not checked: the QR is newer than UIDAI’s keys on this page',
      lines: [`UIDAI made this QR on ${madeText(qr.made!)}, after ${longDate(LAST_BUNDLED)} — it is signed with UIDAI’s key of 2026, which this page could not include. Add that certificate (below) to check it.`] };
  }
  const span = BUNDLED.map((k) => `${longDate(k.from)} – ${longDate(k.to)}`).join('; ');
  return { level: 'err', title: 'The signature does not match',
    lines: [`It matches none of UIDAI’s keys this page has${hasLatest ? ', its 2026 key among them' : ''}: the QR was changed, or UIDAI did not make it.`,
      `UIDAI’s keys here cover QRs made ${span}${hasLatest ? ' and since' : ''}; a QR made between them (June 2020 – February 2021) may be signed with a key this page does not have.`] };
}

// ------------------------------------------------------------------------------------------------ mobile and e-mail
/** The forms of a typed mobile number that UIDAI may have hashed: its 10 digits (+91, 0 and spaces left off). */
export function mobileForms(t: string): string[] {
  const d = t.replace(/[^\d]/g, '');
  const ten = d.length > 10 ? d.slice(-10) : d;
  return /^\d{10}$/.test(ten) ? [ten] : [];
}
export const emailForms = (t: string) => [...new Set([t.trim(), t.trim().toLowerCase()].filter((s) => /^[^\s@]+@[^\s@]+$/.test(s)))];

/** UIDAI's scheme: SHA-256 of the value, as hex, again and again — as many times as the Aadhaar number's last digit (0, 1: once). */
export async function iteratedHash(value: string, lastDigit: string): Promise<string> {
  const n = Math.max(1, Number(lastDigit) || 0);
  let s = value;
  for (let i = 0; i < n; i++) s = hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))));
  return s;
}
/** Does the typed value match the QR's hash? null when it cannot be told (no hash, or not a number / address). */
export async function matches(kind: 'mobile' | 'email', typed: string, qr: SecureQr): Promise<boolean | null> {
  const hash = kind === 'mobile' ? qr.mobileHash : qr.emailHash;
  const forms = kind === 'mobile' ? mobileForms(typed) : emailForms(typed);
  if (!hash || !forms.length || !/^\d{4}/.test(qr.refId)) return null;
  const want = hex(hash);
  for (const f of forms) if ((await iteratedHash(f, qr.refId[3])) === want) return true;
  return false;
}

// ------------------------------------------------------------------------------------------------ what the page shows
export const GENDER: Record<string, string> = { M: 'Male', F: 'Female', T: 'Transgender' };
/** The address as one line, in the order an e-Aadhaar prints it. */
export function addressLine(a: { careof?: string; house?: string; street?: string; landmark?: string; loc?: string; vtc?: string; po?: string; subdist?: string; dist?: string; state?: string; pc?: string }): string {
  const parts: string[] = [];
  const add = (s?: string) => { const t = (s || '').trim(); if (t && !parts.some((p) => p.toLowerCase() === t.toLowerCase())) parts.push(t); };
  add(a.careof); add(a.house); add(a.street); add(a.landmark); add(a.loc); add(a.vtc);
  if (a.po && !parts.some((p) => p.toLowerCase() === a.po!.trim().toLowerCase())) add(`PO ${a.po.trim()}`);
  add(a.subdist); add(a.dist);
  const st = (a.state || '').trim(), pc = (a.pc || '').trim();
  if (st || pc) parts.push([st, pc].filter(Boolean).join(' – '));
  return parts.join(', ');
}
/** "15-08-1990" → "15/08/1990"; a year alone stays. */
export const dobText = (d: string) => d.replace(/-/g, '/');

// ------------------------------------------------------------------------------------------------ the older XML QR
export interface XmlQr { tag: string; attrs: Record<string, string>; uid: string | null; fields: Array<[string, string]>; address: string }
const XML_LABELS: Record<string, string> = {
  uid: 'Aadhaar number', u: 'Aadhaar number', name: 'Name', n: 'Name', gender: 'Gender', g: 'Gender', yob: 'Year of birth',
  dob: 'Date of birth', d: 'Date of birth', co: 'Care of', house: 'House', street: 'Street', lm: 'Landmark', loc: 'Location',
  vtc: 'Village / town / city', po: 'Post office', dist: 'District', subdist: 'Sub-district', state: 'State', pc: 'PIN code', a: 'Address',
};
const entity = (s: string) => s.replace(/&(?:#x([\da-f]+)|#(\d+)|(amp|lt|gt|quot|apos));/gi, (m, x, d, n) =>
  x ? String.fromCodePoint(parseInt(x, 16)) : d ? String.fromCodePoint(+d) : ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" } as Record<string, string>)[n.toLowerCase()]);

/** The older QR of Aadhaar letters (XML attributes; not signed). */
export function readXml(t: string): XmlQr {
  const m = /<\s*(PrintLetterBarcodeData|QPD[AB]|QDB)\b([^>]*)\/?>/i.exec(t);
  if (!m) throw new IdqrError('This XML is not an Aadhaar QR’s (no PrintLetterBarcodeData).');
  const attrs: Record<string, string> = {};
  for (const a of m[2].matchAll(/([\w:-]+)\s*=\s*("([^"]*)"|'([^']*)')/g)) attrs[a[1]] = entity(a[3] ?? a[4] ?? '').trim();
  const uidRaw = attrs.uid ?? attrs.u ?? '';
  const uid = /^\d{12}$/.test(uidRaw.replace(/\s/g, '')) ? uidRaw.replace(/\s/g, '') : null;
  const fields: Array<[string, string]> = [];
  // the address's parts make one line (`address`); the other attributes are shown one by one
  const PARTS = new Set(['co', 'house', 'street', 'lm', 'loc', 'vtc', 'po', 'dist', 'subdist', 'state', 'pc', 'a']);
  for (const [k, v] of Object.entries(attrs)) {
    if (!v || k === 'uid' || k === 'u' || PARTS.has(k)) continue;
    if (v.length > 200) { fields.push([XML_LABELS[k] || k, `(${v.length.toLocaleString('en-IN')} characters of data)`]); continue; }
    fields.push([XML_LABELS[k] || k, k === 'gender' || k === 'g' ? GENDER[v.toUpperCase()] || v : v]);
  }
  return { tag: m[1], attrs, uid, fields, address: attrs.a || addressLine({ careof: attrs.co, house: attrs.house, street: attrs.street, landmark: attrs.lm, loc: attrs.loc, vtc: attrs.vtc, po: attrs.po, subdist: attrs.subdist, dist: attrs.dist, state: attrs.state, pc: attrs.pc }) };
}
/** "XXXX XXXX 1234" — the number as UIDAI's masked Aadhaar prints it. */
export const masked = (uid: string) => `XXXX XXXX ${uid.slice(-4)}`;

// ------------------------------------------------------------------------------------------------ the e-invoice
export interface Jwt {
  header: Record<string, any>; payload: Record<string, any>; signedText: string; signature: Uint8Array;
  /** the e-invoice's data (payload.data read as JSON), or null when the token is not an e-invoice's */
  invoice: Record<string, any> | null;
}
export function readJwt(t: string): Jwt {
  const parts = t.trim().split('.');
  if (parts.length !== 3) throw new IdqrError('A signed QR of an e-invoice is a token of three parts joined by dots — this is not one.');
  let header: any, payload: any;
  try {
    header = JSON.parse(new TextDecoder().decode(b64url(parts[0])));
    payload = JSON.parse(new TextDecoder().decode(b64url(parts[1])));
  } catch { throw new IdqrError('The token’s parts do not read as JSON: it was cut short or misread.'); }
  let invoice: any = null;
  const d = payload?.data;
  try { invoice = typeof d === 'string' ? JSON.parse(d) : d && typeof d === 'object' ? d : null; } catch { invoice = null; }
  if (!invoice || typeof invoice !== 'object' || !('SellerGstin' in invoice || 'Irn' in invoice)) invoice = null;
  let signature: Uint8Array;
  try { signature = b64url(parts[2]); } catch { throw new IdqrError('The token’s signature is not Base64: it was misread.'); }
  return { header, payload, signedText: `${parts[0]}.${parts[1]}`, signature, invoice };
}
const DOC: Record<string, string> = { INV: 'Invoice', CRN: 'Credit note', DBN: 'Debit note' };
/** The e-invoice's fields with their names on the page, in the order of NIC's signed QR. */
export function invoiceFields(inv: Record<string, any>, money: (n: number) => string = (n) => String(n)): Array<[string, string, string]> {
  const rows: Array<[string, string, string]> = [];
  const put = (k: string, label: string, f: (v: any) => string = String) => { if (inv[k] !== undefined && inv[k] !== null && inv[k] !== '') rows.push([k, label, f(inv[k])]); };
  put('SellerGstin', 'Seller’s GSTIN'); put('BuyerGstin', 'Buyer’s GSTIN'); put('DocNo', 'Document number');
  put('DocTyp', 'Document type', (v) => DOC[String(v).toUpperCase()] ? `${DOC[String(v).toUpperCase()]} (${v})` : String(v));
  put('DocDt', 'Document date'); put('TotInvVal', 'Total invoice value', (v) => (typeof v === 'number' || /^\d+(\.\d+)?$/.test(String(v)) ? money(Number(v)) : String(v)));
  put('ItemCnt', 'Number of items'); put('MainHsnCode', 'Main HSN code'); put('Irn', 'IRN (invoice reference number)'); put('IrnDt', 'IRN made on');
  for (const k of Object.keys(inv)) if (!rows.some((r) => r[0] === k)) rows.push([k, k, typeof inv[k] === 'object' ? JSON.stringify(inv[k]) : String(inv[k])]);
  return rows;
}
/** The key that signed the token (RS256 only — what NIC's IRPs use), or null. */
export async function whoSignedJwt(j: Jwt, keys: Key[]): Promise<Key | null> {
  if (j.header.alg !== 'RS256') return null;
  return whoSigned(new TextEncoder().encode(j.signedText), j.signature, keys);
}
/** The token's x5t (the signing certificate's SHA-1 thumbprint) as hex with colons, to compare with a certificate's. */
export function thumbprint(j: Jwt): string | null {
  const x = j.header.x5t;
  if (typeof x !== 'string') return null;
  try { return Array.from(b64url(x), (b) => b.toString(16).padStart(2, '0').toUpperCase()).join(':'); } catch { return null; }
}

/** What the e-invoice's signature check says. `key` = the key that verified it (whoSignedJwt), or null. */
export function verdictInvoice(j: Jwt, key: Key | null, keys: Key[]): Verdict {
  const tp = thumbprint(j), iss = typeof j.payload.iss === 'string' ? j.payload.iss : '';
  const named = tp ? keys.find((k) => k.sha1 === tp) : undefined;
  if (j.header.alg !== 'RS256') {
    return { level: 'warn', title: 'Not checked: the token is not signed the way e-invoices are', lines: [`It says it is signed with ${String(j.header.alg || 'nothing')}; the IRPs sign with RS256 (RSA, SHA-256).`] };
  }
  if (key) {
    const lines = [`Checked with ${keyLine(key)}.`];
    if (tp && key.sha1 === tp) lines.push('It is the certificate the QR names (its thumbprint).');
    return { level: 'ok', title: `Signed by the key you added — unchanged since ${key.cn} signed it`, lines };
  }
  const added = keys.filter((k) => k.source !== 'uidai');
  if (!added.length) {
    return { level: 'warn', title: 'Not checked: the e-invoice portal’s key is not in this page',
      lines: [`The invoice registration portal${iss ? ` that made it (it says “${iss}”)` : ''} publishes the certificate it signs with; add it below to check the signature. Until then, compare the details below with the invoice in hand.`] };
  }
  return { level: 'err', title: 'The signature does not match the keys you added',
    lines: [`The QR was changed, or another key signed it${tp && !named ? ` — it names the certificate with the thumbprint ${tp}, and none you added is that one` : ''}.`] };
}

/** The photo as a JP2 file: UIDAI stores a bare JPEG 2000 codestream, which says nothing of its colours, so MuPDF warns
 *  "unknown JPX colorspace" while it draws it; the codestream is put in JP2's boxes with its size (from the SIZ marker)
 *  and the colour space a card's photo has (sRGB; grey for one component). Anything else is returned as it is. */
export function jp2Of(p: Uint8Array): Uint8Array {
  if (!(p[0] === 0xff && p[1] === 0x4f && p[2] === 0xff && p[3] === 0x51) || p.length < 47) return p;
  const v = new DataView(p.buffer, p.byteOffset, p.byteLength);
  const xs = v.getUint32(8), ys = v.getUint32(12), xo = v.getUint32(16), yo = v.getUint32(20), nc = v.getUint16(40);
  if (!nc || nc > 4 || 42 + nc * 3 > p.length) return p;
  const bpc = p[42], w = xs - xo, hgt = ys - yo;
  const box = (type: string, body: Uint8Array) => {
    const b = new Uint8Array(8 + body.length), d = new DataView(b.buffer);
    d.setUint32(0, b.length); for (let i = 0; i < 4; i++) b[4 + i] = type.charCodeAt(i);
    b.set(body, 8); return b;
  };
  const cat = (...xs: Uint8Array[]) => { const o = new Uint8Array(xs.reduce((n, x) => n + x.length, 0)); let at = 0; for (const x of xs) { o.set(x, at); at += x.length; } return o; };
  const ihdr = new Uint8Array(14), id = new DataView(ihdr.buffer);
  id.setUint32(0, hgt); id.setUint32(4, w); id.setUint16(8, nc); ihdr[10] = bpc; ihdr[11] = 7; ihdr[12] = 0; ihdr[13] = 0;
  const colr = new Uint8Array(7); colr[0] = 1; new DataView(colr.buffer).setUint32(3, nc >= 3 ? 16 : 17);
  const ftyp = new Uint8Array(12); ftyp.set([0x6a, 0x70, 0x32, 0x20, 0, 0, 0, 0, 0x6a, 0x70, 0x32, 0x20]);
  return cat(box('jP  ', new Uint8Array([0x0d, 0x0a, 0x87, 0x0a])), box('ftyp', ftyp), box('jp2h', cat(box('ihdr', ihdr), box('colr', colr))), box('jp2c', p));
}
