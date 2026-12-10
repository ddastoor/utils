// Aadhaar Paperless Offline e-KYC (#189), no DOM. The share-code ZIP is opened by 7-Zip in the tab; this reads the
// signed XML (devcore-ekyc: fields + C14N of SignedInfo and the enveloped document), checks UIDAI's enveloped XMLDSig
// with WebCrypto (RSA, the hash the file names) + a SHA digest of the canonical body, and matches a mobile number or
// e-mail address against the file's hashes. Keys and helpers are shared with the Aadhaar & e-Invoice QR tab (idqr.ts).
// Nothing leaves the device. CLAUDE.md §3 "Aadhaar Offline e-KYC Reader".
import type { Devcore } from '../wasm/devcore';
import {
  type Key, type Verdict, BUNDLED, LAST_BUNDLED, addressLine, GENDER, dobText, masked,
  iteratedHash, mobileForms, emailForms,
} from './idqr';

const DSIG_RSA_SHA256 = 'http://www.w3.org/2001/04/xmldsig-more#rsa-sha256';
const DSIG_RSA_SHA1 = 'http://www.w3.org/2000/09/xmldsig#rsa-sha1';
const ENC_SHA256 = 'http://www.w3.org/2001/04/xmlenc#sha256';
const ENC_SHA1 = 'http://www.w3.org/2000/09/xmldsig#sha1';

const b64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const enc = new TextEncoder();

export interface EkycSig {
  canonicalMethod: string; signatureMethod: string; digestMethod: string; transforms: string[]; referenceUri: string;
  signatureValue: string; digestValue: string; signedInfoC14n: string; docC14n: string; x509: string[];
}
export interface Ekyc {
  ok: boolean; error?: string; signed: boolean;
  referenceId: string; last4: string; lastDigit: string;
  made: { date: string; time: string } | null;
  name: string; dob: string; gender: string; mobileHash: string; emailHash: string;
  poa: Record<string, string>; address: string; photoBase64: string;
  sig: EkycSig | null;
}

/** last 4 Aadhaar digits + YYYYMMDDHHMMSSsss (India time). */
function madeOf(refId: string): Ekyc['made'] {
  const t = refId.slice(4);
  if (!/^\d{14}/.test(t)) return null;
  return { date: `${t.slice(0, 4)}-${t.slice(4, 6)}-${t.slice(6, 8)}`, time: `${t.slice(8, 10)}:${t.slice(10, 12)}:${t.slice(12, 14)}` };
}

/** Read the offline-e-KYC XML (bytes of the file inside the ZIP). */
export function readEkyc(xml: Uint8Array, dev: Devcore): Ekyc {
  const r = dev.bytesJson<any>('ekyc:read', xml);
  if (!r.ok) return { ok: false, error: r.error, signed: false, referenceId: '', last4: '', lastDigit: '', made: null, name: '', dob: '', gender: '', mobileHash: '', emailHash: '', poa: {}, address: '', photoBase64: '', sig: null };
  const poi = r.poi || {}, poa = r.poa || {};
  const refId: string = r.referenceId || '';
  return {
    ok: true, signed: !!r.signed, referenceId: refId, last4: refId.slice(0, 4), lastDigit: refId[3] || '',
    made: madeOf(refId),
    name: poi.name || '', dob: poi.dob || '', gender: poi.gender || '',
    mobileHash: (poi.m || '').toLowerCase(), emailHash: (poi.e || '').toLowerCase(),
    poa, address: addressLine(poa), photoBase64: r.photo || '',
    sig: r.signed ? (r.sig as EkycSig) : null,
  };
}

const rsaHashOf = (m: string) => (m === DSIG_RSA_SHA256 ? 'SHA-256' : m === DSIG_RSA_SHA1 ? 'SHA-1' : null);
const digestHashOf = (m: string) => (m === ENC_SHA256 ? 'SHA-256' : m === ENC_SHA1 ? 'SHA-1' : null);

/** Does the Reference digest match the canonical body? (the enveloped document was not changed after signing) */
export async function digestOk(sig: EkycSig): Promise<boolean> {
  const h = digestHashOf(sig.digestMethod);
  if (!h) return false;
  let want: Uint8Array;
  try { want = b64(sig.digestValue); } catch { return false; }
  const got = new Uint8Array(await crypto.subtle.digest(h, enc.encode(sig.docC14n) as Uint8Array<ArrayBuffer>));
  if (got.length !== want.length) return false;
  let diff = 0;
  for (let i = 0; i < got.length; i++) diff |= got[i] ^ want[i];
  return diff === 0;
}

/** The key whose RSA public key verifies the signature over SignedInfo, or null. */
export async function whoSignedXml(sig: EkycSig, keys: Key[]): Promise<Key | null> {
  const h = rsaHashOf(sig.signatureMethod);
  if (!h) return null;
  let signature: Uint8Array;
  try { signature = b64(sig.signatureValue); } catch { return null; }
  const data = enc.encode(sig.signedInfoC14n);
  for (const k of keys) {
    if (!k.spki) continue; // a key pinned by fingerprint only (no public key here) cannot verify
    let ck: CryptoKey;
    try { ck = await crypto.subtle.importKey('spki', b64(k.spki) as Uint8Array<ArrayBuffer>, { name: 'RSASSA-PKCS1-v1_5', hash: h }, false, ['verify']); }
    catch { continue; }
    try { if (await crypto.subtle.verify('RSASSA-PKCS1-v1_5', ck, signature as Uint8Array<ArrayBuffer>, data as Uint8Array<ArrayBuffer>)) return k; } catch { /* next */ }
  }
  return null;
}

/** The verdict, in the shape the QR tab uses. `key` = whoSignedXml's answer, `dig` = digestOk's. */
export function verdictEkyc(e: Ekyc, key: Key | null, dig: boolean): Verdict {
  if (!e.signed || !e.sig) {
    return { level: 'warn', title: 'Not signed — it cannot be verified', lines: ['Anyone can make an unsigned XML. Only UIDAI’s digital signature shows the file came from UIDAI.'] };
  }
  const sig = e.sig;
  if (!rsaHashOf(sig.signatureMethod) || !digestHashOf(sig.digestMethod)) {
    return { level: 'warn', title: 'Not checked: it is signed in a way this page does not read', lines: [`Signature method: ${sig.signatureMethod || 'none'}; digest: ${sig.digestMethod || 'none'}. UIDAI signs with RSA and SHA-256.`] };
  }
  const madeDate = e.made?.date || '';
  if (key && dig) {
    if (key.source === 'uidai') {
      const lines = [`${key.name} (${key.cn}).`];
      if (madeDate && key.from && key.to && (madeDate < key.from || madeDate > key.to)) {
        lines.push(`Made ${madeDate}, outside this key’s years (${key.from} – ${key.to}) — unusual; look again.`);
      }
      return { level: 'ok', title: 'Signed by UIDAI — genuine and unchanged', lines };
    }
    return { level: 'warn', title: 'Signed by the key you added — not one this page knows as UIDAI’s', lines: ['Unchanged since that key signed it, but only UIDAI’s own key shows UIDAI made it.'] };
  }
  if (key && !dig) {
    return { level: 'err', title: 'The document was changed after it was signed', lines: ['The signature is over an earlier version; the fields shown do not match it.'] };
  }
  if (!dig) {
    return { level: 'err', title: 'The signature does not match', lines: ['The file was changed since it was signed, or it was not signed by a key this page has.'] };
  }
  // the body matches its signature, but no key here verifies who signed it
  if (madeDate && LAST_BUNDLED && madeDate > LAST_BUNDLED) {
    return { level: 'warn', title: 'Not checked: the file is newer than UIDAI’s keys on this page', lines: [`Made ${madeDate}. Add UIDAI’s current certificate (from uidai.gov.in → Data and Downloads) to check it.`] };
  }
  return { level: 'warn', title: 'Not checked: no key here could verify it', lines: ['Add UIDAI’s certificate for this period to check the signature.'] };
}

/** Does the typed mobile/e-mail match the file's hash? UIDAI's offline scheme is SHA-256 of value+shareCode, iterated
 * by the Aadhaar's last digit. null when it cannot be told (no hash, nothing typed, no share code). */
export async function matchContact(kind: 'mobile' | 'email', typed: string, shareCode: string, e: Ekyc): Promise<boolean | null> {
  const hash = kind === 'mobile' ? e.mobileHash : e.emailHash;
  const forms = kind === 'mobile' ? mobileForms(typed) : emailForms(typed);
  if (!hash || !forms.length || !shareCode || !/^\d/.test(e.lastDigit)) return null;
  for (const f of forms) if ((await iteratedHash(f + shareCode, e.lastDigit)) === hash) return true;
  return false;
}

/** The keys to check with: UIDAI's bundled ones plus any certificate the reader added. */
export const keyList = (added: Key[] = []): Key[] => [...BUNDLED, ...added];

export { GENDER, dobText, masked, addressLine };
