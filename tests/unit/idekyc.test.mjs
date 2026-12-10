// Aadhaar Offline e-KYC Reader (#189): the devcore-ekyc engine's C14N held byte-for-byte to libxml2, and the whole
// verify path (WebCrypto RSA over SignedInfo + a SHA digest of the enveloped body) against a self-generated TEST key.
//  - tests/fixtures/idekyc/*.xml + truth.json (scripts/make-idekyc-fixtures.py): offline-e-KYC-shaped XML signed with
//    lxml's C14N (= libxml2) + cryptography, inclusive/exclusive, prefixed/default-ns, last digit 5 and 1, a tampered
//    copy, a copy signed by another key. The signing key is a test key, never UIDAI's.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const DIR = new URL('../fixtures/idekyc/', import.meta.url);
const T = JSON.parse(readFileSync(fileURLToPath(new URL('truth.json', DIR)), 'utf8'));
const xml = (name) => new Uint8Array(readFileSync(fileURLToPath(new URL(`${name}.xml`, DIR))));

export default async (t, { load, wasm }) => {
  const { bindDevcore } = await load('/src/wasm/devcore.ts');
  const d = bindDevcore(await wasm('devcore-ekyc'));
  const lib = await load('/src/lib/idekyc.ts');
  const { readEkyc, digestOk, whoSignedXml, verdictEkyc, matchContact } = lib;
  const { BUNDLED } = await load('/src/lib/idqr.ts');

  const key = (spki, source = 'added') => ({ id: 'test', name: 'Test signer', cn: 'test', issuer: '', from: '', to: '', sha256: '', spki, source });
  const SIGNER = key(T.signerSpki);
  const OTHER = key(T.otherSpki);

  const signed = Object.keys(T.files).filter((n) => T.files[n].signedInfoC14n);
  t.ok(signed.length >= 3, `${signed.length} signed fixtures`);

  for (const name of signed) {
    const f = T.files[name];
    const e = readEkyc(xml(name), d);
    t.ok(e.ok && e.signed, `${name}: read and signed`);
    t.eq(e.referenceId, f.referenceId, `${name}: referenceId`);
    t.eq(e.name, f.name, `${name}: name`);
    t.eq(e.dob, f.dob, `${name}: dob`);
    t.eq(e.gender, f.gender, `${name}: gender`);
    t.eq(e.mobileHash, f.mobileHash, `${name}: mobile hash read`);
    t.eq(e.emailHash, f.emailHash, `${name}: email hash read`);
    t.eq(e.last4, f.referenceId.slice(0, 4), `${name}: last4`);
    // the engine's C14N is libxml2's, byte for byte
    t.eq(e.sig.signedInfoC14n, f.signedInfoC14n, `${name}: SignedInfo C14N == libxml2`);
    t.eq(e.sig.docC14n, f.docC14n, `${name}: enveloped doc C14N == libxml2`);
    // the reference digest matches the canonical body
    t.ok(await digestOk(e.sig), `${name}: Reference digest matches`);
    // the signature over SignedInfo verifies with the test signer, and ONLY the test signer
    const who = await whoSignedXml(e.sig, [SIGNER]);
    t.ok(who === SIGNER, `${name}: signature verifies with the test signer`);
    t.ok((await whoSignedXml(e.sig, BUNDLED)) === null, `${name}: no UIDAI bundled key verifies our test file`);
    t.ok((await whoSignedXml(e.sig, [OTHER])) === null, `${name}: the other key does not verify`);
    // verdict: signed by the added (non-UIDAI) key → a warning, not "genuine"
    const v = verdictEkyc(e, who, true);
    t.eq(v.level, 'warn', `${name}: added-key verdict is a warning`);
    t.ok(/key you added/i.test(v.title), `${name}: verdict names the added key`);
    // mobile & email match by UIDAI's offline scheme (value + share code, iterated by the last digit)
    t.ok((await matchContact('mobile', f.mobile, f.share, e)) === true, `${name}: mobile matches`);
    t.ok((await matchContact('email', f.email, f.share, e)) === true, `${name}: email matches`);
    t.ok((await matchContact('mobile', '9999999999', f.share, e)) === false, `${name}: a wrong mobile does not`);
    t.ok((await matchContact('mobile', f.mobile, '0000', e)) === false, `${name}: a wrong share code does not`);
  }

  // tampered: the body was changed after signing — SignedInfo still verifies, but the digest fails → "changed"
  {
    const e = readEkyc(xml('tampered'), d);
    t.ok(e.ok && e.signed, 'tampered: read');
    t.eq(e.dob, '15-08-1980', 'tampered: shows the altered dob');
    const dig = await digestOk(e.sig);
    t.ok(dig === false, 'tampered: Reference digest FAILS');
    const who = await whoSignedXml(e.sig, [SIGNER]);
    t.ok(who === SIGNER, 'tampered: SignedInfo signature still verifies (only the body changed)');
    const v = verdictEkyc(e, who, dig);
    t.eq(v.level, 'err', 'tampered: verdict is an error');
    t.ok(/changed after it was signed/i.test(v.title), 'tampered: verdict says changed');
  }

  // signed by another key: body intact, but no key here is UIDAI's or the one that signed
  {
    const e = readEkyc(xml('other-signer'), d);
    const dig = await digestOk(e.sig);
    t.ok(dig === true, 'other-signer: digest matches (body unchanged)');
    t.ok((await whoSignedXml(e.sig, [SIGNER])) === null, 'other-signer: the test signer did not sign it');
    t.ok((await whoSignedXml(e.sig, [OTHER])) === OTHER, 'other-signer: the other key verifies it');
    const v = verdictEkyc(e, null, dig);
    t.eq(v.level, 'warn', 'other-signer: not genuine, a warning');
    t.ok(/no key here could verify/i.test(v.title), 'other-signer: verdict says no key verified');
  }

  // not an offline e-KYC file
  {
    const e = readEkyc(new TextEncoder().encode('<?xml version="1.0"?><Foo bar="1"/>'), d);
    t.ok(!e.ok, 'a non-OfflinePaperlessKyc root is rejected');
    t.ok(/OfflinePaperlessKyc/.test(e.error || ''), 'the error names the expected root');
  }
};
