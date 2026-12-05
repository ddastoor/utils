// Aadhaar & e-Invoice QR Verifier (#/idqr, PC + phones; potentials #30) end to end: nothing heavy fetched until there is a code;
// UIDAI's own published test QR (Sumit Kumar) pasted → "Signed by UIDAI", its fields, its photo drawn (MuPDF's JPEG 2000);
// one letter changed → "does not match"; a made-up card of December 2026 (tests/fixtures/idqr, scripts/make-idqr-fixtures.py) →
// "not checked" until a key is added, its mobile number and e-mail address matched against its hashes; the test certificate
// added (a file) → "signed by the key you added", removed again; the card's QR as a picture, as a phone's photo of it on a desk,
// through a webcam showing it, and from an e-Aadhaar-like PDF behind a password (asked for, a wrong one refused); a PDF whose
// signature holds UIDAI's certificate; the e-invoice's token — not checked, then signed by the key added, tampered, signed by
// another key — with its GSTINs checked; the older XML QR (masked number, Show, Verhoeff); what is no code; kept while the page
// is open; the photo's blob URL let go on leave; nothing sent anywhere; WCAG 2.2 A / AA in both themes; the phone.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { phoneLayout } from './_phone.mjs';
import { live, snap } from './_camera.mjs';
const AXE = readFileSync(new URL('../../node_modules/axe-core/axe.min.js', import.meta.url), 'utf8');
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa'];
const F = (n) => fileURLToPath(new URL(`../fixtures/idqr/${n}`, import.meta.url));
const T = (n) => readFileSync(F(n), 'utf8').trim();
const truth = JSON.parse(T('truth.json'));

/** a camera that shows a picture (the card's QR) — getUserMedia gives a canvas stream of it */
const qrCamera = (dataUrl) => {
  navigator.mediaDevices.getUserMedia = async () => {
    const img = new Image(); img.src = dataUrl; await img.decode();
    const cv = document.createElement('canvas'); cv.width = 1280; cv.height = 960; const g = cv.getContext('2d');
    const paint = () => { g.fillStyle = '#ddd'; g.fillRect(0, 0, cv.width, cv.height); const s = Math.min(900 / img.width, 900 / img.height); g.drawImage(img, (cv.width - img.width * s) / 2, (cv.height - img.height * s) / 2, img.width * s, img.height * s); };
    paint(); setInterval(paint, 100);
    window.__tracks = window.__tracks || []; const s = cv.captureStream(10); window.__tracks.push(s.getVideoTracks()[0]); return s;
  };
  navigator.mediaDevices.enumerateDevices = async () => [{ deviceId: 'cam-a', kind: 'videoinput', label: 'cam-a', groupId: 'a' }];
};

export default async ({ base, page: newPage, ok, devices, info, released }) => {
  const page = await newPage({ viewport: { width: 1280, height: 900 } });
  const asked = [];
  page.on('request', (r) => asked.push(r.url()));
  await page.goto(base + '#/idqr');
  const box = page.getByLabel('Text a QR scanner read');
  await box.waitFor();
  await page.waitForTimeout(300);
  ok(!asked.some((u) => /\.wasm(\?|$)|mupdf-wasm|zxing_full/.test(u)), `nothing heavy fetched as the tab opens (${asked.filter((u) => /\.wasm/.test(u)).map((u) => u.split('/').pop()).join(', ') || 'no .wasm'})`);

  const cards = page.locator('.iq-entry');
  const cardOf = (title) => cards.filter({ hasText: title }).first();
  const paste = async (text) => { const n = await cards.count(); await box.fill(text); await box.press('Enter'); await page.waitForFunction((n) => document.querySelectorAll('.iq-entry').length > n, n, { timeout: 30000 }); return cards.first(); };
  const verdictOf = async (c) => [await c.getAttribute('data-kind'), await c.getAttribute('data-verdict'), (await c.locator('.iq-verdict strong').first().textContent().catch(() => '')) || ''];
  const field = async (c, label) => c.locator('dt', { hasText: new RegExp(`^${label}$`) }).locator('xpath=following-sibling::dd[1]').first().innerText();

  // ---- UIDAI's own sample: signed by UIDAI
  let c = await paste(T('uidai-sample.txt'));
  let [kind, v, title] = await verdictOf(c);
  ok(kind === 'secure' && v === 'ok' && title === 'Signed by UIDAI — genuine and unchanged', `UIDAI's sample: ${kind} ${v} “${title}”`);
  const said = await c.locator('.iq-verdict').innerText();
  ok(/UIDAI’s key of 2017 – 2020/.test(said) && /DS UNIQUE IDENTIFICATION AUTHORITY OF INDIA 4/.test(said), `it names the key: ${said.split('\n')[1]}`);
  ok(await field(c, 'Name') === 'Sumit Kumar' && await field(c, 'Date of birth') === '01/01/1984' && await field(c, 'Gender') === 'Male', 'its name, date of birth, gender');
  ok(/C\/O Ishwar Chand, B-31, 3rd Floor, Radhey Shyam Park Extension, Krishna Nagar, Gandhi Nagar, East Delhi, Delhi – 110051/.test(await field(c, 'Address')), `its address: ${await field(c, 'Address')}`);
  ok(/^XXXX XXXX 2697/.test(await field(c, 'Aadhaar number')), 'the number masked: its last 4 digits only');
  ok(/8 March 2019, 11:44 am \(India time\)/.test(await field(c, 'Made by UIDAI on')), 'made on 8 March 2019, 11:44 am');
  await page.waitForFunction(() => { const i = document.querySelector('.iq-entry .iq-photo img'); return i && i.complete && i.naturalWidth > 0; }, null, { timeout: 30000 });
  ok(await c.locator('.iq-photo img').evaluate((i) => [i.naturalWidth, i.naturalHeight].join('×')) === '60×60', 'its photo drawn (60 × 60, from JPEG 2000)');
  ok(asked.some((u) => /mupdf/.test(u)) && !asked.some((u) => /zxing/.test(u)), 'MuPDF fetched for the photo; no QR reader for pasted text');
  await c.getByLabel('Check a mobile number').fill('9876543210'); await c.getByLabel('Check a mobile number').press('Enter');
  await c.locator('.iq-match', { hasText: 'does not match' }).first().waitFor({ timeout: 10000 });
  ok(true, 'a mobile number that is not its own: “does not match”');

  // ---- one letter changed
  c = await paste(T('sample-altered.txt'));
  [kind, v, title] = await verdictOf(c);
  ok(v === 'err' && title === 'The signature does not match' && await field(c, 'Name') === 'Sumit Kumer', `one letter changed: ${v} “${title}”`);

  // ---- a made-up card of December 2026: not checked (UIDAI's 2026 key is not in the page); its hashes
  c = await paste(T('v2.txt'));
  [kind, v, title] = await verdictOf(c);
  ok(v === 'warn' && /Not checked: the QR is newer than UIDAI’s keys/.test(title), `a card of December 2026: ${v} “${title}”`);
  const A = truth.v2;
  ok(await field(c, 'Name') === A.name && await field(c, 'Mobile number') === 'ending 4321' && /version 2/.test(await field(c, 'Layout')), 'version 2: the name, the mobile’s last 4 digits, the layout');
  const mob = c.getByLabel('Check a mobile number'), mail = c.getByLabel('Check an e-mail address');
  await mob.fill(`+91 ${A.mobile.slice(0, 5)} ${A.mobile.slice(5)}`); await c.getByRole('button', { name: 'Check' }).first().click();
  await c.locator('.iq-yes', { hasText: 'this is the mobile number registered' }).waitFor({ timeout: 10000 });
  await mail.fill(A.email.toUpperCase()); await mail.press('Enter');
  await c.locator('.iq-yes', { hasText: 'this is the e-mail address registered' }).waitFor({ timeout: 10000 });
  await mob.fill('98765 04322'); await mob.press('Enter');
  await c.locator('.iq-no', { hasText: 'does not match the mobile number' }).waitFor({ timeout: 10000 });
  ok(true, 'its mobile number (+91 and spaces) and e-mail address (in capitals) match; another number does not');

  // ---- the test certificate added: signed by the key you added (not UIDAI's); removed again
  await page.locator('.drop', { hasText: 'Add a certificate' }).locator('xpath=..').locator('input[type=file]').setInputFiles(F('test-cert.pem'));
  await page.locator('.iq-keys li', { hasText: 'SuperUtils test key — not UIDAI' }).waitFor({ timeout: 15000 });
  await page.waitForFunction(() => [...document.querySelectorAll('.iq-entry')].some((e) => /Signed by the key you added/.test(e.innerText)), null, { timeout: 15000 });
  c = cards.filter({ hasText: A.name }).first();
  [kind, v, title] = await verdictOf(c);
  ok(v === 'warn' && title === 'Signed by the key you added — not one this page knows as UIDAI’s', `with the test key added: ${v} “${title}”`);
  ok(/not a key this page knows as UIDAI’s/.test(await page.locator('.iq-keys').innerText()), 'the key list says it is not UIDAI’s');
  const sample = cards.filter({ hasText: 'Sumit Kumar' }).first();
  ok((await verdictOf(sample))[1] === 'ok', 'UIDAI’s sample still signed by UIDAI');
  await page.getByRole('button', { name: 'Remove SuperUtils test key — not UIDAI' }).click();
  await page.waitForFunction(() => ![...document.querySelectorAll('.iq-entry')].some((e) => /Signed by the key you added/.test(e.innerText)), null, { timeout: 15000 });
  ok((await verdictOf(cards.filter({ hasText: A.name }).first()))[1] === 'warn' && /Not checked/.test((await verdictOf(cards.filter({ hasText: A.name }).first()))[2]), 'removed: not checked again');
  ok(/UIDAI’s key of 2026 – 2029 — not in this page/.test(await page.locator('.iq-keys').innerText()), 'the list says UIDAI’s 2026 key is not in the page, with its file and fingerprint');

  // ---- the e-invoice: not checked; signed by the key added; tampered; another key's
  c = await paste(T('einvoice.txt'));
  [kind, v, title] = await verdictOf(c);
  ok(kind === 'einvoice' && v === 'warn' && /Not checked: the e-invoice portal’s key/.test(title), `the e-invoice: ${v} “${title}”`);
  const I = truth.einvoice;
  ok(/^29AAACT2727Q1ZS/.test(await field(c, 'Seller’s GSTIN')) && await field(c, 'Document number') === I.DocNo && await field(c, 'Document type') === 'Invoice (INV)' && await field(c, 'Total invoice value') === '₹1,18,000.00', 'its fields (₹1,18,000.00)');
  await c.locator('.iq-numcheck', { hasText: '✓' }).nth(1).waitFor({ timeout: 20000 });
  ok(/✓/.test(await field(c, 'Seller’s GSTIN')) && /✓/.test(await field(c, 'Buyer’s GSTIN')), 'both GSTINs pass their check character');
  ok(await field(c, 'Issued by') === 'NIC Sandbox', 'the portal it names');
  await page.locator('.drop', { hasText: 'Add a certificate' }).locator('xpath=..').locator('input[type=file]').setInputFiles(F('test-cert.cer'));
  await page.waitForFunction(() => [...document.querySelectorAll('.iq-entry[data-kind=einvoice]')].some((e) => e.dataset.verdict === 'ok'), null, { timeout: 15000 });
  c = page.locator('.iq-entry[data-kind=einvoice]').first();
  ok(/It is the certificate the QR names/.test(await c.locator('.iq-verdict').innerText()), 'signed by the key added (the DER certificate), the one the QR names');
  c = await paste(T('einvoice-tampered.txt'));
  ok((await verdictOf(c))[1] === 'err' && await field(c, 'Total invoice value') === '₹11,800.00', 'the amount changed: does not match');
  c = await paste(T('einvoice-other.txt'));
  ok((await verdictOf(c))[1] === 'err' && /none you added is that one/.test(await c.locator('.iq-verdict').innerText()), 'signed by another key: does not match, its thumbprint named');

  // ---- the older XML QR
  c = await paste(T('old-xml.txt'));
  [kind, v, title] = await verdictOf(c);
  ok(kind === 'xml' && v === 'warn' && title === 'Not signed — it cannot be verified', `the XML QR: ${kind} ${v} “${title}”`);
  ok(/^XXXX XXXX 2346/.test(await field(c, 'Aadhaar number')), 'its number masked');
  await c.getByRole('button', { name: 'Show' }).click();
  ok(/^2341 2341 2346/.test(await field(c, 'Aadhaar number')), 'Show gives the whole number');
  await c.locator('.iq-numcheck', { hasText: 'Verhoeff' }).waitFor({ timeout: 15000 });
  ok(/✓ it passes Aadhaar’s check digit/.test(await field(c, 'Aadhaar number')), 'and its check digit passes');
  ok(await field(c, 'Name') === 'Kiran Kumar' && await field(c, 'Date of birth') === '03/04/1979', 'its fields');

  // ---- no code, a code cut short
  c = await paste('hello, this is not an Aadhaar');
  ok((await verdictOf(c))[0] === 'other' && /not the QR of an Aadhaar card/.test(await c.innerText()), 'a text of something else');
  c = await paste(T('cut.txt'));
  ok((await verdictOf(c))[1] === 'err' && /cut short|misread/.test(await c.innerText()), 'a number cut short: said');
  await box.fill(T('v2.txt')); await box.press('Enter');
  await page.locator('.iq-status', { hasText: 'shown already' }).waitFor({ timeout: 5000 });
  ok(true, 'the same code twice: “shown already”');
  ok(!page.errors.length, `no page errors ${page.errors.slice(0, 3).join(' | ')}`);

  // ---- pictures, a photo, the camera and PDFs — in a page of their own
  const p2 = await newPage({ viewport: { width: 1280, height: 900 } });
  const png = readFileSync(F('v2-qr.png')).toString('base64');
  await p2.addInitScript(qrCamera, `data:image/png;base64,${png}`);
  const asked2 = []; p2.on('request', (r) => asked2.push(r.url()));
  await p2.goto(base + '#/idqr');
  const pics = p2.locator('input[type=file][accept^="image"]').first();
  await pics.setInputFiles(F('v2-qr.png'));
  await p2.locator('.iq-entry[data-kind=secure]').first().waitFor({ timeout: 60000 });
  let e = p2.locator('.iq-entry').first();
  ok(/v2-qr\.png/.test(await e.locator('.card-title').innerText()) && /Asha Verma/.test(await e.innerText()), 'the QR as a picture: read and checked');
  ok(asked2.some((u) => /zxing/.test(u)), 'the QR reader fetched with the first picture');
  await pics.setInputFiles(F('v2-photo.jpg'));
  await p2.locator('.iq-status', { hasText: /shown already|One code found in v2-photo\.jpg/ }).waitFor({ timeout: 60000 });
  ok(/shown already/.test(await p2.locator('.iq-status').innerText()), 'a phone’s photo of the card on a desk: the same code read (shown already)');
  await p2.goto(base + '#/'); await p2.goto(base + '#/idqr');
  await p2.locator('.iq-entry[data-kind=secure]').first().waitFor({ timeout: 30000 });
  ok(await p2.locator('.iq-entry').count() === 1, 'another tab and back: the code checked is shown again (kept while the page is open)');
  // the webcam, showing the card's QR
  await p2.locator('.iq-entry').first().waitFor();
  await p2.getByRole('button', { name: /^Use (webcam|camera)$/ }).first().click();
  await live(p2); await snap(p2);
  await p2.locator('.iq-status', { hasText: /shown already|camera-/ }).waitFor({ timeout: 60000 });
  ok(/shown already/.test(await p2.locator('.iq-status').innerText()), `the webcam showing the card's QR: read (${await p2.locator('.iq-status').innerText()})`);

  // an e-Aadhaar-like PDF behind a password
  const p3 = await newPage({ viewport: { width: 1280, height: 900 } });
  await p3.goto(base + '#/idqr');
  await p3.locator('input[type=file][accept*="pdf"]').first().setInputFiles(F('e-aadhaar.pdf'));
  const pw = p3.locator('.pdf-pw input[type=password]');
  await pw.waitFor({ timeout: 30000 });
  await pw.fill('WRONG1990'); await pw.press('Enter');
  await p3.locator('.pdf-pw', { hasText: 'wrong password' }).waitFor({ timeout: 15000 });
  await p3.locator('.pdf-pw input[type=password]').fill(truth.password); await p3.locator('.pdf-pw input[type=password]').press('Enter');
  await p3.locator('.iq-entry[data-kind=secure]').first().waitFor({ timeout: 90000 });
  e = p3.locator('.iq-entry').first();
  ok(/e-aadhaar\.pdf/.test(await e.locator('.card-title').innerText()) && /Asha Verma/.test(await e.innerText()), 'the e-Aadhaar-like PDF: a wrong password refused, the right one opens it, its QR read');
  // a PDF whose signature holds the test certificate and UIDAI's 2024 one
  await p3.locator('input[type=file][accept*="pdf"]').first().setInputFiles(F('signed.pdf'));
  await p3.locator('.iq-status', { hasText: /signed\.pdf is shown already|in signed\.pdf/ }).waitFor({ timeout: 90000 });
  const sst = await p3.locator('.iq-status').innerText();
  ok(/The code in signed\.pdf is shown already\./.test(sst) && /digitally signed by SuperUtils test key — not UIDAI, DS Unique Identification Authority of India 05/.test(sst), `a signed PDF: its code (shown already) and its signers named — ${sst}`);
  ok(!p2.errors.length && !p3.errors.length, `no page errors ${[...p2.errors, ...p3.errors].slice(0, 3).join(' | ')}`);

  // ---- leaving: the photo's URL let go
  const held = await released(page, 'idqr');
  ok(held.length === 0, `leaving the tab lets every blob URL go (${held.length} held)`);
  ok(!asked.concat(asked2).some((u) => !u.startsWith(base) && !u.startsWith('data:') && !u.startsWith('blob:')), 'nothing asked of another site');

  // ---- WCAG 2.2 A / AA with results, both themes
  for (const scheme of ['light', 'dark']) {
    const pg = await newPage({ viewport: { width: 1366, height: 900 }, colorScheme: scheme, bypassCSP: true });
    await pg.goto(base + '#/idqr');
    const b = pg.getByLabel('Text a QR scanner read');
    for (const f of ['uidai-sample.txt', 'v2.txt', 'einvoice.txt', 'old-xml.txt']) { await b.fill(T(f)); await b.press('Enter'); }
    await pg.waitForFunction(() => document.querySelectorAll('.iq-entry').length === 4, null, { timeout: 30000 });
    await pg.waitForTimeout(800);
    await pg.addScriptTag({ content: AXE });
    const r = await pg.evaluate((tags) => window.axe.run(document.querySelector('.tool-body'), { runOnly: { type: 'tag', values: tags } }), TAGS);
    ok(!r.violations.length, `axe ${scheme}: no WCAG 2.2 A / AA violation ${r.violations.map((x) => `${x.id}: ${x.nodes.slice(0, 2).map((n) => n.target.join(' ')).join(', ')}`).join(' | ')}`);
  }

  // ---- the phone
  const ph = await phoneLayout({ base, page: newPage, devices, ok }, 'idqr', { ready: '.tool-body .card' });
  const pb = ph.getByLabel('Text a QR scanner read');
  await pb.fill(T('v2.txt')); await pb.press('Enter');
  await ph.locator('.iq-entry[data-kind=secure]').waitFor({ timeout: 30000 });
  await ph.waitForTimeout(500);
  ok(await ph.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'phone: a result shown — no sideways scroll');
  const small = await ph.locator('.iq-entry button, .iq-entry input').evaluateAll((els) => els.filter((x) => x.offsetParent && x.getBoundingClientRect().height < 44).map((x) => x.outerHTML.slice(0, 60)));
  ok(!small.length, `phone: every control of a result 44 px tall ${small.join(' | ')}`);
};
