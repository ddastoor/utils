// Aadhaar & e-Invoice QR Verifier (potentials #30): the readers of src/lib/idqr.ts held to what made the test data.
// UIDAI's own published test QR (Sumit Kumar) must verify with UIDAI's key of 2017 — a genuine UIDAI signature — and
// one letter changed must not. The made-up cards (tests/fixtures/idqr/, scripts/make-idqr-fixtures.py — Python's gzip,
// hashlib and the `cryptography` package, signed with a test key of its own) are read field by field against
// truth.json; both shapes of version 2 (with and without the mobile / e-mail hashes), the first layout, version 5; the
// hashes by UIDAI's iterated scheme; the older XML QR; the e-invoice's signed token (RS256), tampered and signed by
// another key; keys made from the certificate reader's answer (devcore-x509.wasm) on the test certificate and on UIDAI's.
import { readFileSync } from 'node:fs';
import { createHash, X509Certificate } from 'node:crypto';

export default async (t, { load, wasm }) => {
  const Q = await load('/src/lib/idqr.ts');
  const { bindDevcore } = await load('/src/wasm/devcore.ts');
  const x509 = bindDevcore(await wasm('devcore-x509'));
  const fx = (f) => readFileSync(new URL(`../fixtures/idqr/${f}`, import.meta.url));
  const txt = (f) => fx(f).toString('utf8');
  const truth = JSON.parse(txt('truth.json'));
  const rejects = async (p, re, msg) => {
    try { await p; t.ok(false, `${msg}: did not throw`); } catch (e) { t.ok(e instanceof Q.IdqrError && re.test(e.message), `${msg} (“${e.message}”)`); }
  };
  const itemsOf = (bytes) => x509.bytesJson('x509', bytes).items;
  const testKey = Q.keyOf(itemsOf(fx('test-cert.pem'))[0], 'added');
  const otherKey = Q.keyOf(itemsOf(fx('other-cert.pem'))[0], 'added');

  // ---- the bundled keys: as the certificates in scripts/data/idqr/ say (node:crypto reads them independently)
  t.eq(Q.BUNDLED.length, 3, 'three UIDAI keys are bundled');
  for (const [f, id] of [['uidai_prod_cdup.pem', 'uidai-2017'], ['uidai_offline_publickey_26022021.pem', 'uidai-2021'], ['uidai_offline_publickey_17022026.pem', 'uidai-2024']]) {
    const c = new X509Certificate(readFileSync(new URL(`../../scripts/data/idqr/${f}`, import.meta.url)));
    const k = Q.BUNDLED.find((x) => x.id === id);
    t.eq(k.sha256, c.fingerprint256, `${id}: the fingerprint of ${f}`);
    t.eq(k.spki, c.publicKey.export({ type: 'spki', format: 'der' }).toString('base64'), `${id}: its public key`);
    t.eq([k.from, k.to], [new Date(c.validFrom).toISOString().slice(0, 10), new Date(c.validTo).toISOString().slice(0, 10)], `${id}: its validity`);
  }
  t.eq(Q.LAST_BUNDLED, '2026-02-16', 'the bundled keys reach 16 February 2026');
  t.eq(Q.PINNED.map((p) => p.sha256), ['E0:30:4B:9E:61:EE:36:40:EC:DD:AE:2D:B4:B6:17:F2:E2:67:8F:57:DB:C2:82:6C:2F:86:AC:5C:04:F2:77:DF'], 'UIDAI’s 2026 certificate is pinned by its fingerprint');

  // ---- what a text is
  t.eq(['uidai-sample.txt', 'v2.txt', 'v1.txt', 'old-xml.txt', 'einvoice.txt', 'cut.txt'].map((f) => Q.kindOf(txt(f))), ['secure', 'secure', 'secure', 'xml', 'einvoice', 'secure'], 'kinds of the test texts');
  t.eq(Q.kindOf('upi://pay?pa=a@b'), 'other', 'a UPI link is something else');
  t.eq(Q.kindOf('eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.c2ln'), 'jwt', 'a token that is no e-invoice');
  t.eq(Q.kindOf('12345'), 'other', 'a short number');

  // ---- UIDAI's own sample: read and verified with UIDAI's 2017 key
  const s = await Q.readSecure(txt('uidai-sample.txt'));
  const ts = truth.sample;
  t.eq([s.version, s.indicator, s.name, s.dob, s.gender, s.last4, s.pc], [null, ts.indicator, ts.name, ts.dob, ts.gender, ts.last4, ts.pc], 'UIDAI’s sample: its fields');
  t.eq(s.made && `${s.made.date}T${s.made.time}`, '2019-03-08T11:44:07', 'UIDAI’s sample: made on 8 March 2019 at 11:44:07');
  t.eq(s.photoKind, 'j2k', 'its photo is a JPEG 2000 codestream');
  t.ok(s.emailHash && s.mobileHash && s.emailHash.length === 32 && s.mobileHash.length === 32, 'its two hashes after the photo');
  const sk = await Q.whoSigned(s.signed, s.signature, Q.BUNDLED);
  t.eq(sk && sk.id, ts.key, 'UIDAI’s sample is signed by UIDAI’s key of 2017');
  const sv = Q.verdictSecure(s, sk, Q.BUNDLED);
  t.eq([sv.level, sv.title], ['ok', 'Signed by UIDAI — genuine and unchanged'], 'its verdict');
  t.eq(await Q.whoSigned(s.signed, s.signature, [testKey]), null, 'the test key does not verify UIDAI’s sample');
  t.ok(Q.addressLine(s).endsWith('Delhi – 110051') && Q.addressLine(s).startsWith('C/O Ishwar Chand, B-31, 3rd Floor'), `its address: ${Q.addressLine(s)}`);
  const sa = await Q.readSecure(txt('sample-altered.txt'));
  t.eq(sa.name, 'Sumit Kumer', 'the altered sample reads');
  const sak = await Q.whoSigned(sa.signed, sa.signature, Q.BUNDLED);
  t.eq(sak, null, 'one letter changed: no UIDAI key verifies it');
  const sav = Q.verdictSecure(sa, sak, Q.BUNDLED);
  t.eq([sav.level, sav.title], ['err', 'The signature does not match'], 'its verdict: does not match (made in 2019, within the keys)');

  // ---- the made-up cards
  const photoSha = (p) => createHash('sha256').update(p).digest('hex');
  const v2 = await Q.readSecure(txt('v2.txt')), A = truth.v2;
  for (const k of ['name', 'dob', 'gender', 'careof', 'dist', 'landmark', 'house', 'loc', 'pc', 'po', 'state', 'street', 'subdist', 'vtc']) t.eq(v2[k], A[k], `version 2: ${k}`);
  t.eq([v2.version, v2.indicator, v2.last4, v2.mobileLast4], ['V2', '3', A.last4, A.mobile.slice(-4)], 'version 2: version, indicator, last 4 digits, mobile’s last 4');
  t.eq(v2.made, { date: '2026-12-01', time: '10:30:15', ms: Date.UTC(2026, 11, 1, 5, 0, 15, 123) }, 'version 2: made on 1 December 2026, 10:30:15.123 India time');
  t.eq([v2.photoKind, photoSha(v2.photo)], ['j2k', truth.photo.sha256], 'version 2: the photo, byte for byte');
  t.eq(v2.notes, [], 'version 2: nothing to note');
  t.eq(await Q.matches('mobile', A.mobile, v2), true, 'the mobile number matches its hash (hashed 7 times: the last digit)');
  t.eq(await Q.matches('mobile', `+91 ${A.mobile.slice(0, 5)} ${A.mobile.slice(5)}`, v2), true, 'written with +91 and a space');
  t.eq(await Q.matches('mobile', '0' + A.mobile, v2), true, 'written with a 0 in front');
  t.eq(await Q.matches('mobile', '9876504322', v2), false, 'another number does not');
  t.eq(await Q.matches('mobile', '12345', v2), null, 'a number too short cannot be checked');
  t.eq(await Q.matches('email', A.email, v2), true, 'the e-mail address matches');
  t.eq(await Q.matches('email', A.email.toUpperCase(), v2), true, 'in capitals (lower-cased for the check)');
  t.eq(await Q.matches('email', 'asha@example.com', v2), false, 'another address does not');
  t.eq(await Q.iteratedHash('9876504321', '0'), createHash('sha256').update('9876504321').digest('hex'), 'last digit 0: hashed once');
  t.eq((await Q.whoSigned(v2.signed, v2.signature, [...Q.BUNDLED, testKey]))?.sha256, truth.test_cert_sha256, 'version 2: signed by the test key');
  const v2nh = await Q.readSecure(txt('v2-nohash.txt'));
  t.eq([v2nh.emailHash, v2nh.mobileHash, photoSha(v2nh.photo), v2nh.name], [null, null, truth.photo.sha256, A.name], 'version 2 without hashes: the photo whole, no hashes');
  t.ok(v2nh.notes.some((n) => /no hash/.test(n)), 'and it says the QR carries no hashes');
  t.eq(await Q.matches('mobile', A.mobile, v2nh), null, 'so the mobile number cannot be checked');
  const v1 = await Q.readSecure(txt('v1.txt')), R = truth.v1;
  t.eq([v1.version, v1.indicator, v1.name, v1.dob, v1.mobileLast4, v1.landmark], [null, '1', R.name, '1985', null, ''], 'the first layout: e-mail only, a year of birth, an empty landmark');
  t.ok(v1.emailHash && !v1.mobileHash, 'one hash: the e-mail address’s');
  t.eq(await Q.matches('email', R.email, v1), true, 'its e-mail address matches (last digit 0: once)');
  t.eq(photoSha(v1.photo), truth.photo.sha256, 'its photo');
  const v5 = await Q.readSecure(txt('v5.txt')), M = truth.v5;
  t.eq([v5.version, v5.indicator, v5.name, v5.mobileLast4, v5.notes.length], ['V5', '2', M.name, M.mobile.slice(-4), 0], 'version 5 read as version 2');
  t.eq(await Q.matches('mobile', M.mobile, v5), true, 'its mobile number matches (9 rounds)');
  t.eq(await Q.matches('email', 'meera@example.com', v5), null, 'no e-mail registered: nothing to check');

  // ---- the photos decode (MuPDF's OpenJPEG, as the tab draws them): UIDAI's (60 × 60, as Pillow reads it) and the made-up card's
  const mupdf = await import('mupdf');
  for (const [label, q, w, h] of [['UIDAI’s sample', s, 60, 60], ['the version 2 card', v2, truth.photo.width, truth.photo.height]]) {
    const img = new mupdf.Image(q.photo), pm = img.toPixmap();
    t.eq([pm.getWidth(), pm.getHeight()], [w, h], `${label}: the photo decodes, ${w} × ${h}`);
    const px = pm.getPixels(); let sum = 0; for (let i = 0; i < px.length; i++) sum += px[i];
    t.ok(sum / px.length > 30 && sum / px.length < 230, `${label}: a picture, not blank (mean ${(sum / px.length).toFixed(0)})`);
    // in JP2's boxes (its colours said): the same pixels, and no "unknown JPX colorspace" warning from MuPDF
    const said = [], was = console.error;
    console.error = (...a) => said.push(a.join(' '));
    let pj;
    try { pj = new mupdf.Image(Q.jp2Of(q.photo)).toPixmap(); } finally { console.error = was; }
    const same = pj.getWidth() === w && pj.getHeight() === h && Buffer.compare(Buffer.from(pj.getPixels()), Buffer.from(px)) === 0;
    t.ok(same, `${label}: as JP2 the same ${w} × ${h} pixels`);
    t.ok(!said.some((x) => /JPX/.test(x)), `${label}: as JP2 MuPDF says nothing of its colour space (${said.join(' | ') || 'quiet'})`);
  }
  t.eq(Q.jp2Of(new Uint8Array([1, 2, 3])), new Uint8Array([1, 2, 3]), 'not a codestream: given back as it is');

  // ---- signatures and verdicts
  const alt = await Q.readSecure(txt('altered.txt'));
  t.eq(alt.name, 'Asha Varma', 'the altered card reads');
  t.eq(await Q.whoSigned(alt.signed, alt.signature, [...Q.BUNDLED, testKey]), null, 'its signature fails with every key');
  const unk = await Q.readSecure(txt('unknown.txt'));
  t.eq(await Q.whoSigned(unk.signed, unk.signature, [...Q.BUNDLED, testKey]), null, 'a card signed by another key: no key here verifies it');
  t.eq((await Q.whoSigned(unk.signed, unk.signature, [otherKey]))?.cn, 'Another test key — not UIDAI', 'its own key does');
  const added = Q.verdictSecure(v2, testKey, [...Q.BUNDLED, testKey]);
  t.eq(added.level, 'warn', 'signed by a key the reader added, not UIDAI’s: a warning');
  t.ok(/not one this page knows as UIDAI/.test(added.title), `its words: ${added.title}`);
  const nc = Q.verdictSecure(unk, null, [...Q.BUNDLED, testKey]);
  t.eq(nc.level, 'warn', 'a QR made after UIDAI’s bundled keys, without the 2026 key: not checked');
  t.ok(/after 16 February 2026/.test(nc.lines[0]) && /1 December 2026/.test(nc.lines[0]), `its words: ${nc.lines[0]}`);
  const pins = [{ id: 'uidai-2026', name: 'UIDAI’s key of 2026 – 2029', cn: 'x', to: '2029-02-03', file: 'x.cer', sha256: truth.test_cert_sha256 }];
  const asUidai = Q.keyOf(itemsOf(fx('test-cert.pem'))[0], 'added', pins);
  t.eq(asUidai.uidai, 'uidai-2026', 'a key whose fingerprint is pinned is known as UIDAI’s');
  t.eq(Q.verdictSecure(v2, asUidai, [...Q.BUNDLED, asUidai], pins).level, 'ok', 'a QR it verifies is UIDAI’s');
  const fromPdf = { ...asUidai, source: 'pdf' };
  t.ok(/found in the PDF/.test(Q.verdictSecure(v2, fromPdf, [...Q.BUNDLED, fromPdf], pins).lines[0]), 'found in a PDF’s signature: said');
  const nm = Q.verdictSecure(alt, null, [...Q.BUNDLED, asUidai], pins);
  t.eq(nm.level, 'err', 'with the 2026 key there and still no match: the signature does not match');
  t.ok(/its 2026 key among them/.test(nm.lines[0]), `its words: ${nm.lines[0]}`);

  // ---- what cannot be read
  await rejects(Q.readSecure(txt('cut.txt')), /cut short|misread|does not unpack/, 'a number cut short');
  await rejects(Q.readSecure('12ab34'), /digits only/, 'letters in it');
  await rejects(Q.readSecure('9'.repeat(9000)), /more than a QR code holds/, 'too many digits');
  await rejects(Q.readSecure('123'), /only 3 digits/, 'too few digits');
  await rejects(Q.readSecure('7'.repeat(2400)), /does not unpack/, 'a long number that is no Secure QR');
  // a gzip of junk
  const { gzipSync } = await import('node:zlib');
  const { randomBytes } = await import('node:crypto');
  const junk = gzipSync(Buffer.from([...randomBytes(500)].map((b) => b % 255))); // incompressible, no 0xFF
  await rejects(Q.readSecure(BigInt('0x' + junk.toString('hex')).toString()), /fewer fields/, 'unpacks, but no fields');
  const many = gzipSync(Buffer.concat([randomBytes(400), Buffer.alloc(200000, 0xff)]));
  await rejects(Q.readSecure(BigInt('0x' + many.toString('hex')).toString()), /more than an Aadhaar QR holds/, 'unpacks to far too much');

  // ---- the older XML QR
  const x = Q.readXml(txt('old-xml.txt'));
  t.eq([x.tag, x.uid, Q.masked(x.uid)], ['PrintLetterBarcodeData', '234123412346', 'XXXX XXXX 2346'], 'the XML QR: its number, masked');
  t.eq(Object.fromEntries(x.fields), { Name: 'Kiran Kumar', Gender: 'Male', 'Year of birth': '1979', 'Date of birth': '03/04/1979' }, 'its fields, named (the address’s parts in one line)');
  t.eq(x.address, 'S/O: Mohan Kumar, 12, MG Road, Opp. Bus Stand, Indiranagar, Bengaluru, Karnataka – 560038', 'its address');
  const xe = Q.readXml(`<PrintLetterBarcodeData uid="2341 2341 2346" name='A &amp; B &#x2014; C' gender="F"/>`);
  t.eq([xe.uid, xe.fields[0][1], xe.fields[1][1]], ['234123412346', 'A & B — C', 'Female'], 'entities and single quotes; spaces in the number');
  t.throws(() => Q.readXml('<?xml version="1.0"?><note/>'), 'XML of something else');

  // ---- the e-invoice
  const j = Q.readJwt(txt('einvoice.txt'));
  t.eq(j.invoice, truth.einvoice, 'the e-invoice’s data, as signed');
  t.eq(j.payload.iss, 'NIC Sandbox', 'its issuer');
  t.eq((await Q.whoSignedJwt(j, [testKey]))?.cn, 'SuperUtils test key — not UIDAI', 'signed by the test key (RS256)');
  t.eq(await Q.whoSignedJwt(j, [otherKey, ...Q.BUNDLED]), null, 'no other key verifies it');
  const tamp = Q.readJwt(txt('einvoice-tampered.txt'));
  t.eq(tamp.invoice.TotInvVal, 11800, 'the tampered token: its amount changed');
  t.eq(await Q.whoSignedJwt(tamp, [testKey]), null, 'its signature fails');
  t.eq((await Q.whoSignedJwt(Q.readJwt(txt('einvoice-other.txt')), [testKey, otherKey]))?.cn, 'Another test key — not UIDAI', 'one signed by another key: that key');
  const der = new X509Certificate(fx('test-cert.pem')).raw;
  t.eq(Q.thumbprint(j), createHash('sha1').update(der).digest('hex').toUpperCase().match(/../g).join(':'), 'its x5t is the certificate’s SHA-1 thumbprint');
  t.eq(Q.thumbprint(j), testKey.sha1, 'the same as the certificate reader’s SHA-1');
  const rows = Q.invoiceFields(j.invoice, (n) => `₹${n}`);
  t.eq(rows.map((r) => r[1]), ['Seller’s GSTIN', 'Buyer’s GSTIN', 'Document number', 'Document type', 'Document date', 'Total invoice value', 'Number of items', 'Main HSN code', 'IRN (invoice reference number)', 'IRN made on'], 'its fields in order');
  t.eq([rows[3][2], rows[5][2]], ['Invoice (INV)', '₹118000'], 'the document type and the amount');
  t.eq(Q.verdictInvoice(j, null, Q.BUNDLED).level, 'warn', 'no key added: not checked');
  t.ok(/NIC Sandbox/.test(Q.verdictInvoice(j, null, Q.BUNDLED).lines[0]), 'and it names the portal the token names');
  const ji = Q.verdictInvoice(j, testKey, [...Q.BUNDLED, testKey]);
  t.eq([ji.level, ji.lines[1]], ['ok', 'It is the certificate the QR names (its thumbprint).'], 'signed by the key added, the one the QR names');
  const jt = Q.verdictInvoice(tamp, null, [...Q.BUNDLED, testKey]);
  t.eq(jt.level, 'err', 'tampered, with the key added: does not match');
  t.ok(!/thumbprint/.test(jt.lines[0]), 'the key it names is the one added: no word of another');
  const jo = Q.verdictInvoice(Q.readJwt(txt('einvoice-other.txt')), null, [...Q.BUNDLED, testKey]);
  t.ok(/none you added is that one/.test(jo.lines[0]), `signed by another key: its thumbprint named (${jo.lines[0].slice(0, 60)}…)`);
  t.eq(Q.verdictInvoice({ ...j, header: { alg: 'none' } }, null, []).level, 'warn', 'a token not signed with RS256');
  t.throws(() => Q.readJwt('a.b'), 'two parts is no token');
  t.throws(() => Q.readJwt('YWJj.ZGVm.Z2hp'), 'parts that are not JSON');
  t.eq(await Q.whoSignedJwt({ ...j, header: { ...j.header, alg: 'HS256' } }, [testKey]), null, 'another algorithm is not checked');

  // ---- keys from the certificate reader (a certificate as PEM and DER; UIDAI's own)
  const kd = Q.keyOf(itemsOf(fx('test-cert.cer'))[0], 'added');
  t.eq([kd.sha256, kd.spki, kd.from, kd.to], [testKey.sha256, testKey.spki, '2020-01-01', '2040-01-01'], 'the DER certificate gives the same key');
  const uk = Q.keyOf(itemsOf(readFileSync(new URL('../../scripts/data/idqr/uidai_offline_publickey_17022026.pem', import.meta.url)))[0], 'added');
  t.eq([uk.uidai, uk.name, uk.spki], ['uidai-2024', 'UIDAI’s key of 2024 – 2026', Q.BUNDLED[2].spki], 'UIDAI’s certificate added by hand is known as UIDAI’s');
  t.eq(Q.keyOf({ kind: 'csr' }, 'added'), null, 'a certificate request is no key');
  // a PDF signature's PKCS #7 (with padding after it) holds the test certificate and UIDAI's 2024 one
  const pdf = fx('signed.pdf').toString('latin1');
  const hexs = /\/Contents\s*<([0-9A-Fa-f]+)>/.exec(pdf)[1];
  const p7 = itemsOf(Buffer.from(hexs, 'hex'));
  t.eq(p7.map((i) => i.sha256), [truth.test_cert_sha256, Q.BUNDLED[2].sha256], 'the certificates of a PDF signature (zeros after it)');
};
