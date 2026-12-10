// Aadhaar Offline e-KYC Reader (#/idekyc, PC + phones; potentials #189) end to end. The share-code ZIPs of
// tests/fixtures/idekyc (scripts/make-idekyc-fixtures.py, signed with a SELF-GENERATED test key — never UIDAI's) are
// opened by 7-Zip: nothing heavy fetched until a ZIP is opened; the AES ZIP → the fields, the photo, and "not checked"
// (no key here is UIDAI's for a test file); the test signer certificate added (a file) → "signed by the key you added";
// the mobile number and e-mail address matched against the file's hashes with the Share Code; the certificate removed;
// the classic ZipCrypto ZIP; a wrong Share Code; a ZIP with no XML; the exclusive-c14n variant verified in the browser
// with the added key; a tampered file → "changed after it was signed"; a different signer → still "not checked"; kept
// across a tab switch; nothing sent anywhere; WCAG 2.2 A / AA in both themes; the phone.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { phoneLayout } from './_phone.mjs';
const AXE = readFileSync(new URL('../../node_modules/axe-core/axe.min.js', import.meta.url), 'utf8');
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa'];
const F = (n) => fileURLToPath(new URL(`../fixtures/idekyc/${n}`, import.meta.url));
const truth = JSON.parse(readFileSync(F('truth.json'), 'utf8'));
const SIGNER = { name: 'signer.pem', mimeType: 'application/x-x509-ca-cert', buffer: Buffer.from(truth.signerCertPem) };

export default async ({ base, page: newPage, ok, devices }) => {
  const page = await newPage({ viewport: { width: 1280, height: 900 } });
  const asked = [];
  page.on('request', (r) => asked.push(r.url()));
  await page.goto(base + '#/idekyc');

  const zipInput = page.locator('input[type=file][accept*="zip"]');
  const certInput = page.locator('input[type=file][accept*="pem"]');
  const shareBox = page.locator('input[aria-label="Share Code"]');
  await zipInput.waitFor({ state: 'attached' });
  await page.waitForTimeout(300);
  ok(!asked.some((u) => /\.wasm(\?|$)/.test(u)), `no engine (.wasm) fetched as the tab opens (${asked.filter((u) => /\.wasm/.test(u)).map((u) => u.split('/').pop()).join(', ') || 'no .wasm'})`);

  const cardTitle = page.locator('.ek-result .card-title');
  const verdictEl = page.locator('.ek-result .ek-verdict strong');
  const noteEl = page.locator('.ek-result .note');
  const field = (label) => page.locator('.ek-kv dt', { hasText: new RegExp(`^${label}$`) }).locator('xpath=following-sibling::dd[1]').first().innerText();
  const status = page.locator('.ek-status');
  const openZip = async (name, code) => {
    await zipInput.setInputFiles(F(name));
    await shareBox.fill(code);
    await page.getByRole('button', { name: 'Open', exact: true }).click();
  };

  // ---- the AES share-code ZIP (kavya): fields, photo, "not checked" without an added key
  await openZip('kavya-aes.zip', truth.zips['kavya-aes'].share);
  await cardTitle.waitFor({ timeout: 30000 });
  ok(/Offline e-KYC · kavya-aes\.zip/.test(await cardTitle.innerText()), `the ZIP opened: “${await cardTitle.innerText()}”`);
  ok(await field('Name') === 'Kavya Iyer' && await field('Date of birth') === '15/08/1990' && await field('Gender') === 'Female', 'its name, date of birth, gender');
  ok(/S\/O Rahul Iyer/.test(await field('Address')) && /Bengaluru/.test(await field('Address')) && /560038/.test(await field('Address')), `its address: ${await field('Address')}`);
  ok(/^XXXX XXXX 1795/.test(await field('Aadhaar number')), 'the number masked: its last 4 digits only');
  ok(/1 Dec 2023, 12:00:00/.test(await field('Made by UIDAI on')), `made 1 Dec 2023, 12:00:00 (${await field('Made by UIDAI on')})`);
  await page.waitForFunction(() => { const i = document.querySelector('.ek-result .ek-photo img'); return i && i.complete && i.naturalWidth > 0; }, null, { timeout: 30000 });
  ok(await page.locator('.ek-photo img').getAttribute('src').then((s) => /^data:image\/jpeg;base64,/.test(s || '')), 'its photo drawn from the file (a data: URL, not fetched)');
  ok(/not one this page knows|no key here could verify|not checked/i.test(await verdictEl.innerText()) && /note-warn/.test(await noteEl.getAttribute('class')), `without a key: not verified — “${await verdictEl.innerText()}”`);
  ok(asked.some((u) => /7zz|sevenzip/.test(u)) && asked.some((u) => /devcore-ekyc/.test(u)), '7-Zip and devcore-ekyc fetched only after a ZIP was opened');

  // ---- add the test signer certificate → "signed by the key you added"
  await certInput.setInputFiles(SIGNER);
  await page.locator('.ek-keys li', { hasText: 'added by you' }).waitFor({ timeout: 30000 });
  await page.waitForFunction(() => /Signed by the key you added/.test(document.querySelector('.ek-result .ek-verdict strong')?.textContent || ''), null, { timeout: 30000 });
  ok(true, 'the test certificate added: “Signed by the key you added”');

  // ---- the mobile number and e-mail address matched against the file's hashes (with the kept Share Code)
  const checkOf = (label) => { const row = page.locator('.ek-check', { has: page.getByLabel(label) }); return { box: row.getByLabel(label), btn: row.getByRole('button', { name: 'Check', exact: true }), out: row.locator('.ek-match') }; };
  const mob = checkOf('Check a mobile number');
  await mob.box.fill(truth.files['kavya-inc-prefixed'].mobile); await mob.btn.click();
  await mob.out.locator('xpath=self::*[contains(@class,"ek-yes")]').waitFor({ timeout: 10000 });
  ok(/It matches/.test(await mob.out.innerText()), `the right mobile number matches: “${await mob.out.innerText()}”`);
  await mob.box.fill('9999999999'); await mob.btn.click();
  await mob.out.locator('xpath=self::*[contains(@class,"ek-no")]').waitFor({ timeout: 10000 });
  ok(/does not match/.test(await mob.out.innerText()), 'a wrong mobile number does not match');
  const eml = checkOf('Check an e-mail address');
  await eml.box.fill('kavya@example.com'); await eml.btn.click();
  await eml.out.locator('xpath=self::*[contains(@class,"ek-yes")]').waitFor({ timeout: 10000 });
  ok(/It matches/.test(await eml.out.innerText()), 'the right e-mail address matches');

  // ---- remove the added certificate → back to "not checked"
  await page.locator('.ek-keys li', { hasText: 'added by you' }).getByRole('button').click();
  await page.waitForFunction(() => !/Signed by the key you added/.test(document.querySelector('.ek-result .ek-verdict strong')?.textContent || ''), null, { timeout: 30000 });
  ok(await page.locator('.ek-keys li', { hasText: 'added by you' }).count() === 0, 'the certificate removed: the verdict is "not checked" again');

  // ---- the classic ZipCrypto ZIP opens too (same file inside)
  if (truth.zips['kavya-zipcrypto']) {
    await page.goto('about:blank'); await page.goto(base + '#/idekyc'); await zipInput.waitFor({ state: 'attached' });
    await openZip('kavya-zipcrypto.zip', truth.zips['kavya-zipcrypto'].share);
    await cardTitle.waitFor({ timeout: 30000 });
    ok(await field('Name') === 'Kavya Iyer', 'a classic ZipCrypto ZIP opens too (same fields)');
  } else ok(true, 'ZipCrypto ZIP not built in this environment (skipped)');

  // ---- a wrong Share Code is refused in plain words
  await page.goto('about:blank'); await page.goto(base + '#/idekyc'); await zipInput.waitFor({ state: 'attached' });
  await openZip('kavya-aes.zip', '0000');
  await status.locator('xpath=self::*[contains(text(),"Share Code is wrong")]').waitFor({ timeout: 30000 });
  ok(true, 'a wrong Share Code: "The Share Code is wrong"');

  // ---- a ZIP with no XML is refused
  await openZip('no-xml.zip', '1234');
  await page.waitForFunction(() => /no XML/i.test(document.querySelector('.ek-status')?.textContent || ''), null, { timeout: 30000 });
  ok(true, 'a ZIP with no XML: said to be no offline e-KYC file');

  // ---- the exclusive-c14n variant (arjun) verifies in the browser with the added key
  await page.goto('about:blank'); await page.goto(base + '#/idekyc'); await zipInput.waitFor({ state: 'attached' });
  await certInput.setInputFiles(SIGNER);
  await page.locator('.ek-keys li', { hasText: 'added by you' }).waitFor({ timeout: 30000 });
  await openZip('arjun-exc-default.zip', truth.zips['arjun-exc-default'].share);
  await cardTitle.waitFor({ timeout: 30000 });
  await page.waitForFunction(() => /Signed by the key you added/.test(document.querySelector('.ek-result .ek-verdict strong')?.textContent || ''), null, { timeout: 30000 });
  ok(await field('Name') === 'Arjun Rao', 'the exclusive-canonicalisation file verifies in the browser (signed by the added key)');

  // ---- a tampered file: the signature is over an earlier version
  await openZip('tampered.zip', truth.zips['tampered'].share);
  await page.waitForFunction(() => /changed after it was signed/.test(document.querySelector('.ek-result .ek-verdict strong')?.textContent || ''), null, { timeout: 30000 });
  ok(/note-err/.test(await noteEl.getAttribute('class')), 'a tampered file: "changed after it was signed" (error)');

  // ---- a different signer is not accepted by the added key
  await openZip('other-signer.zip', truth.zips['other-signer'].share);
  await cardTitle.waitFor({ timeout: 30000 });
  await page.waitForTimeout(400);
  ok(!/Signed by the key you added|genuine/i.test(await verdictEl.innerText()), `a different signer: not accepted — “${await verdictEl.innerText()}”`);

  // ---- kept across a tab switch, nothing sent anywhere, no page errors
  await openZip('kavya-aes.zip', '1234'); await cardTitle.waitFor({ timeout: 30000 });
  await page.goto(base + '#/'); await page.waitForTimeout(100);
  await page.goto(base + '#/idekyc');
  await cardTitle.waitFor({ timeout: 30000 });
  ok(await field('Name') === 'Kavya Iyer', 'the last file is kept across a tab switch (shown again)');
  ok(!asked.some((u) => !u.startsWith(base) && !u.startsWith('data:') && !u.startsWith('blob:') && !u.startsWith('about:')), 'nothing asked of another site');
  ok(!page.errors.length, `no page errors ${page.errors.slice(0, 3).join(' | ')}`);

  // ---- WCAG 2.2 A / AA with a result, both themes
  for (const scheme of ['light', 'dark']) {
    const pg = await newPage({ viewport: { width: 1366, height: 900 }, colorScheme: scheme, bypassCSP: true });
    await pg.goto(base + '#/idekyc');
    await pg.locator('input[type=file][accept*="zip"]').waitFor({ state: 'attached' });
    await pg.locator('input[type=file][accept*="zip"]').setInputFiles(F('kavya-aes.zip'));
    await pg.locator('input[aria-label="Share Code"]').fill('1234');
    await pg.getByRole('button', { name: 'Open', exact: true }).click();
    await pg.locator('.ek-result .card-title').waitFor({ timeout: 30000 });
    await pg.waitForTimeout(600);
    await pg.addScriptTag({ content: AXE });
    const r = await pg.evaluate((tags) => window.axe.run(document.querySelector('.tool-body'), { runOnly: { type: 'tag', values: tags } }), TAGS);
    ok(!r.violations.length, `axe ${scheme}: no WCAG 2.2 A / AA violation ${r.violations.map((x) => `${x.id}: ${x.nodes.slice(0, 2).map((n) => n.target.join(' ')).join(', ')}`).join(' | ')}`);
  }

  // ---- the phone
  const ph = await phoneLayout({ base, page: newPage, devices, ok }, 'idekyc', { ready: '.tool-body .card' });
  await ph.locator('input[type=file][accept*="zip"]').setInputFiles(F('kavya-aes.zip'));
  await ph.locator('input[aria-label="Share Code"]').fill('1234');
  await ph.getByRole('button', { name: 'Open', exact: true }).click();
  await ph.locator('.ek-result .card-title').waitFor({ timeout: 30000 });
  await ph.waitForTimeout(400);
  ok(await ph.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'phone: a result shown — no sideways scroll');
  const small = await ph.locator('.ek-result button, .ek-result input, .ek-keys button').evaluateAll((els) => els.filter((x) => x.offsetParent && x.getBoundingClientRect().height < 44).map((x) => x.outerHTML.slice(0, 60)));
  ok(!small.length, `phone: every control of a result 44 px tall ${small.join(' | ')}`);
};
