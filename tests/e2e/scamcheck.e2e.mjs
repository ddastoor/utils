// Scam & QR Check (#/scamcheck, PC + phones; potentials #83) end to end: nothing of the checker fetched until there is something to
// check; every example read as it should be (the verdict, what is marked in the message, the signs, the link's real site, the
// payment request); single links typed — the bank's own site, a look-alike in Cyrillic letters, a short link; QR pictures
// (tests/fixtures/links, `python3 scripts/make-scam-qr.py` — a "refund" UPI request, a shop's sticker photographed, two codes in one
// picture) chosen, pasted from the clipboard and snapped with the webcam; the clipboard's text; broken text (a lone surrogate);
// the length cut; the text kept while the page is open; nothing sent anywhere; the pictures let go on leave; WCAG 2.2 A / AA with
// results in both themes; the phone. The engine's answers are held to ClearURLs, the Public Suffix List and Unicode's own data
// in the unit suite (tests/unit/links.test.mjs); zbar (zbarimg) reads the fixtures as the tab does.
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { phoneLayout } from './_phone.mjs';
import { live, snap } from './_camera.mjs';
const AXE = readFileSync(new URL('../../node_modules/axe-core/axe.min.js', import.meta.url), 'utf8');
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa'];
const F = (n) => fileURLToPath(new URL(`../fixtures/links/${n}`, import.meta.url));
const REFUND = 'upi://pay?pa=refund.desk@ybl&pn=SBI%20Refund&am=4999&cu=INR&tn=Refund%20of%20extra%20charge';
const SHOP = 'upi://pay?pa=ramstores@okicici&pn=Ram%20Stores&mc=5411';

/** each example chip → the verdict, a word of the banner's line, and what the cards must say */
const EXPECT = {
  'A KYC scam': ['danger', /4 signs — asks you to update your KYC, PAN or Aadhaar/, { marks: ['link', 'words'], cards: [['danger', 'web', /Not State Bank of India: it only uses the name — State Bank of India's site is sbi\.co\.in/]] }],
  Electricity: ['danger', /says your electricity will be cut off/, { marks: ['phone', 'words'], together: true, phones: /9876543210 — an Indian number/ }],
  'A “refund” QR': ['danger', /asks YOU to pay ₹4,999 to SBI Refund/, { cards: [['danger', 'upi', /It asks YOU to pay ₹4,999 to SBI Refund refund\.desk@ybl/]] }],
  'A look-alike': ['danger', /says a parcel is held/, { marks: ['link', 'words'], cards: [['danger', 'web', /Not India Post: it puts “indiapost\.gov\.in” in front of its own name/]] }],
  'A real bank SMS': ['none', /No link, number or wording that scams use/, {}],
};

export default async ({ base, page: newPage, ok, devices, info, released }) => {
  const page = await newPage({ permissions: ['clipboard-read', 'clipboard-write'] });
  const asked = [];
  page.on('request', (r) => asked.push(r.url()));
  await page.goto(base + '#/scamcheck');
  const box = page.getByLabel('The message, link or UPI ID to check');
  await box.waitFor();
  await page.waitForTimeout(300);
  ok(!asked.some((u) => /devcore-links/.test(u)), 'nothing of the checker fetched as the tab opens');
  const verdict = () => page.locator('.sc-verdict').getAttribute('data-verdict');
  const answered = (t) => page.waitForFunction((t) => document.querySelector('.sc-out')?.dataset.for === t && !!document.querySelector('.sc-verdict'), t, { timeout: 30000 });
  const type = async (text) => { await box.fill(text); await answered(text); };
  const cards = () => page.locator('.sc-link').evaluateAll((els) => els.map((e) => [e.dataset.verdict, e.dataset.kind, e.innerText]));

  // ---- every example: the verdict, the banner's line, the marks, the cards
  for (const [chip, [v, line, want]] of Object.entries(EXPECT)) {
    await page.getByRole('button', { name: chip, exact: true }).click();
    await answered(await box.inputValue());
    const banner = await page.locator('.sc-verdict').innerText(), got = await verdict();
    const marks = [...new Set(await page.locator('.sc-msg mark').evaluateAll((els) => els.flatMap((e) => [e.dataset.kind, ...(e.dataset.words ? ['words'] : [])])))].sort();
    const cs = await cards();
    const bad = [];
    if (got !== v || !line.test(banner)) bad.push(`banner ${got}: ${banner.replace(/\n/g, ' / ')}`);
    if (want.marks && marks.join() !== [...want.marks].sort().join()) bad.push(`marks ${marks.join(',')}`);
    for (const [cv, kind, text] of want.cards || []) if (!cs.some(([a, b, c]) => a === cv && b === kind && text.test(c))) bad.push(`no ${cv} ${kind} card saying ${text} (${cs.map((c) => c.slice(0, 2).join(' ')).join('; ')})`);
    if (want.together && !/together — with a link or a number to act on/.test(banner)) bad.push('no “together” line');
    if (want.phones && !want.phones.test(await page.locator('.sc-phones').innerText())) bad.push('phone list');
    ok(!bad.length, `example “${chip}”: ${v}${bad.length ? ' — ' + bad.join(' | ') : ` — ${banner.split('\n')[1]?.slice(0, 90)}`}`);
  }
  ok(asked.filter((u) => /devcore-links/.test(u)).length === 1, 'the checker fetched once, with the first text');
  // the legend names only what the message has
  await page.getByRole('button', { name: 'Electricity', exact: true }).click(); await answered(await box.inputValue());
  const key = await page.locator('.sc-key li').allInnerTexts();
  ok(key.join('|') === 'phone numbers|words scams use', `the legend under the message: only what it has (${key.join(', ')})`);
  // a real bank SMS: the advice that nothing found is no proof
  await page.getByRole('button', { name: 'A real bank SMS', exact: true }).click(); await answered(await box.inputValue());
  ok(/No sign found does not make it safe/.test(await page.locator('.sc-out').innerText()), 'no sign found: “does not make it safe” said');

  // ---- single links: the bank's own site, a look-alike, a short link, a link an app opens
  await type('https://www.hdfcbank.com/');
  ok((await verdict()) === 'good' && /HDFC Bank's own address — the site is hdfcbank\.com/.test(await page.locator('.sc-verdict').innerText()), 'the bank’s own site: “This is the real site”, HDFC Bank’s own address');
  ok(!(await page.locator('.sc-msg').count()), '…a link alone is not shown again as a message');
  await type('hdfcbаnk.com/login');
  const look = (await cards())[0] || [];
  ok((await verdict()) === 'danger' && look[0] === 'danger' && /‘а’ \(Cyrillic letters\) where hdfcbank has ‘a’/.test(look[2]) && /Not HDFC Bank: it imitates hdfcbank\.com with look-alike letters/.test(look[2]),
    `a bare look-alike with a Cyrillic а: a scam, the letter and its alphabet named (${(look[2] || '').split('\n').slice(0, 3).join(' / ')})`);
  ok(/as the address travels: xn--/.test(look[2] || ''), '…and the name as it travels (xn--…) beside it');
  await type('https://bit.ly/3abcDEF');
  ok((await verdict()) === 'warn' && /short link/i.test((await cards())[0]?.[2] || ''), 'a short link: “be careful”, it cannot be followed here');
  await type('Click to claim: https://sbi-rewards.web.app/claim');
  ok((await verdict()) === 'danger' && /anyone can make/i.test((await cards())[0]?.[2] || ''), 'a bank’s name on a site anyone can make (web.app): a scam');

  // ---- a UPI ID in a message, an amount, the clean link offered
  await type('Pay the token amount to verify.officer@ybl now to get your refund of Rs 25,000');
  const msgMarks = await page.locator('.sc-msg mark').evaluateAll((els) => els.map((e) => e.dataset.kind));
  ok(msgMarks.includes('upi') && (await verdict()) === 'danger', `a UPI ID inside a message is marked and the refund trick found (${msgMarks.join(', ')}, ${await verdict()})`);
  await type('Our new menu: https://www.swiggy.com/restaurants/x?utm_source=whatsapp&utm_medium=share');
  const swig = page.locator('.sc-link').first();
  await swig.getByRole('button', { name: 'Copy the clean link' }).click();
  ok((await page.evaluate(() => navigator.clipboard.readText())) === 'https://www.swiggy.com/restaurants/x', 'a link with tracking parts: “Copy the clean link” copies it without them');
  await type('Login now: https://sbi-kyc-update.in/?utm_source=sms');
  ok(!(await page.getByRole('button', { name: 'Copy the clean link' }).count()), '…but no clean copy is offered for a scam’s link');

  // ---- QR pictures: chosen, two codes, a photo of a sticker, a picture without a code
  const qrInput = page.locator('.card', { hasText: 'Or a QR code' }).locator('input[type=file]');
  const qrSay = page.locator('.sc-qrsay');
  const pick = async (file, text) => { await qrInput.setInputFiles(F(file)); if (text) await answered(text); };
  await pick('qr-refund.png', REFUND);
  ok((await box.inputValue()) === REFUND && /The QR code holds a UPI payment request\. Checked below\./.test(await qrSay.innerText()), `a QR picture: its text in the box, “The QR code holds a UPI payment request” (${await qrSay.innerText()})`);
  ok((await verdict()) === 'danger' && /The payment request/.test(await page.locator('.sc-link').first().innerText()) && /Amount\s*₹4,999/.test(await page.locator('.sc-link').first().innerText()), 'the “refund” QR: a scam — the payment request, ₹4,999');
  await pick('qr-shop.jpg', SHOP);
  const shop = (await cards())[0] || [];
  ok((await verdict()) === 'warn' && shop[1] === 'upi' && /It asks YOU to pay money to Ram Stores/.test(shop[2]) && /not filled in \(you type it\)/.test(shop[2]),
    `a shop’s sticker photographed (turned, soft, a JPEG): read, “be careful” — it asks you to pay; the amount is yours to type (${(shop[2] || '').split('\n')[1]})`);
  await qrInput.setInputFiles(F('qr-two.png'));
  await page.waitForFunction(() => /2 codes in the picture/.test(document.querySelector('.sc-out')?.closest('.tool-body')?.innerText || ''), null, { timeout: 30000 });
  await answered(await box.inputValue());
  const two = await cards();
  ok(two.length === 2 && two.some(([v, k, t]) => v === 'danger' && /imitates hdfcbank\.com/.test(t)) && two.some(([v]) => v === 'good') && (await verdict()) === 'danger',
    `two codes in one picture: both checked — the look-alike a scam, the bank’s own address the real site (${two.map((c) => c[0]).join(', ')})`);
  ok(/What the QR code holds/.test(await page.locator('.sc-out').innerText()), '…shown as “What the QR code holds”');
  await qrInput.setInputFiles(fileURLToPath(new URL('../fixtures/images/coffee.jpg', import.meta.url)));
  await page.waitForFunction(() => /No QR code found in/.test([...document.querySelectorAll('[role=status]')].map((e) => e.textContent).join(' ')), null, { timeout: 30000 }).catch(() => {});
  ok(/No QR code found in .+\. Hold the phone so that the whole code is in view/.test(await qrSay.innerText()), `a picture without a code: said (${await qrSay.innerText()})`);
  const zbar = spawnSync('zbarimg', ['-q', '--raw', F('qr-two.png')], { encoding: 'utf8' });
  if (zbar.error) info('zbarimg is not installed — the fixtures were not read by it here');
  else ok(zbar.stdout.trim().split('\n').sort().join('|') === ['https://hdfcbаnk.com/login', 'https://www.hdfcbank.com/'].sort().join('|'), 'zbar reads the two codes as the tab does');

  // ---- the clipboard: its text (Paste) and a picture of a code (Paste image)
  await page.evaluate(() => navigator.clipboard.writeText('Your KBC lottery prize of Rs 25,00,000 is ready. Pay the processing fee of Rs 12,500 to claim.'));
  await page.getByRole('button', { name: 'Paste', exact: true }).click();
  await answered('Your KBC lottery prize of Rs 25,00,000 is ready. Pay the processing fee of Rs 12,500 to claim.');
  ok((await verdict()) === 'danger' && /prize/i.test(await page.locator('.sc-verdict').innerText()), 'Paste: the clipboard’s text checked — a prize with a fee');
  const png = readFileSync(F('qr-refund.png')).toString('base64');
  await page.evaluate(async (b64) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': new Blob([bytes], { type: 'image/png' }) })]);
  }, png);
  await box.fill('');
  await page.getByRole('button', { name: 'Paste image' }).click();
  await answered(REFUND);
  ok((await verdict()) === 'danger', 'Paste image: a picture of a code on the clipboard read and checked');

  // ---- broken text and the length cut
  await page.evaluate(() => { const b = document.querySelector('textarea'); b.value = '\ud83d Update now: https://sbi-kyc-update.in/'; b.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.waitForFunction(() => document.querySelector('.sc-out')?.dataset.for?.startsWith('\ud83d'), null, { timeout: 30000 });
  ok((await verdict()) === 'danger', 'text with half of an emoji (a lone surrogate): still checked, no error');
  const long = 'All well here. '.repeat(1400).slice(0, 20000);
  await page.evaluate((t) => { const b = document.querySelector('textarea'); b.value = t; b.dispatchEvent(new Event('input', { bubbles: true })); }, long);
  await answered(long);
  ok(/Only the first 20,000 characters are checked/.test(await page.locator('.field-hint[aria-live]').first().innerText()), 'a text of 20,000 characters: the cut is said');

  // ---- nothing sent; kept while the page is open; the QR pictures let go on leave
  const hosts = new Set(asked.map((u) => new URL(u).host));
  ok([...hosts].every((h) => h === new URL(base).host), `nothing sent anywhere: every request to this site (${[...hosts].join(', ')})`);
  await type('Dear Customer, your SBI account will be blocked today. Update your PAN immediately: https://sbi-kyc-update.in/login');
  await page.goto(base + '#/qr'); await page.locator('.tool-body').first().waitFor();
  await page.goto(base + '#/scamcheck');
  await page.getByLabel('The message, link or UPI ID to check').waitFor();
  await page.waitForFunction(() => document.querySelector('.sc-verdict')?.dataset.verdict === 'danger', null, { timeout: 30000 });
  ok(/sbi-kyc-update\.in/.test(await page.getByLabel('The message, link or UPI ID to check').inputValue()), 'the text and its answer kept while the page is open (another tab and back)');
  await page.locator('.card', { hasText: 'Or a QR code' }).locator('input[type=file]').setInputFiles(F('qr-refund.png'));
  await answered(REFUND);
  const held = await released(page, 'scamcheck');
  ok(!held.length, `leaving the tab lets the QR picture go (${held.length} held)`);
  ok(!page.errors.length, `no page errors ${page.errors.slice(0, 3).join(' | ')}`);

  // ---- the webcam: a QR code held up to it, snapped, read and checked
  const cam = await newPage();
  await cam.addInitScript((src) => {
    window.__tracks = [];
    navigator.mediaDevices.getUserMedia = async () => {
      const img = new Image(); img.src = src; await img.decode();
      const cv = document.createElement('canvas'); cv.width = 1280; cv.height = 720; const g = cv.getContext('2d');
      const paint = () => { g.fillStyle = '#fff'; g.fillRect(0, 0, 1280, 720); g.drawImage(img, (1280 - img.width) / 2, (720 - img.height) / 2); };
      paint(); setInterval(paint, 100);
      const s = cv.captureStream(10); window.__tracks.push(s.getVideoTracks()[0]); return s;
    };
    navigator.mediaDevices.enumerateDevices = async () => [{ deviceId: 'cam-a', kind: 'videoinput', label: 'cam-a', groupId: 'cam-a' }];
  }, `data:image/png;base64,${png}`);
  await cam.goto(base + '#/scamcheck');
  await cam.getByRole('button', { name: /^Use (webcam|camera)$/ }).first().click();
  await live(cam); await snap(cam);
  await cam.waitForFunction((t) => document.querySelector('.sc-out')?.dataset.for === t, REFUND, { timeout: 30000 });
  ok((await cam.locator('.sc-verdict').getAttribute('data-verdict')) === 'danger' && await cam.evaluate(() => window.__tracks.every((t) => t.readyState === 'ended')),
    'the webcam: a QR code held up to it, snapped — read, checked (a scam), the camera closed');

  // ---- WCAG 2.2 A / AA with results, light and dark
  const ax = await newPage({ viewport: { width: 1280, height: 900 }, bypassCSP: true });
  const RICH = 'Dear Customer, your SBI account will be blocked today. Update KYC: https://sbi-kyc-update.in/login or call 9876543210. Pay Rs 10 to verify.desk@ybl. Real site: https://www.onlinesbi.sbi/';
  for (const scheme of ['light', 'dark']) {
    await ax.emulateMedia({ colorScheme: scheme });
    await ax.goto('about:blank'); await ax.goto(base + '#/scamcheck');
    const b = ax.getByLabel('The message, link or UPI ID to check'); await b.waitFor();
    await b.fill(RICH);
    await ax.waitForFunction((t) => document.querySelector('.sc-out')?.dataset.for === t, RICH, { timeout: 30000 });
    await ax.waitForFunction(() => !document.getAnimations().length);
    if (!(await ax.evaluate(() => !!window.axe))) await ax.addScriptTag({ content: AXE });
    const v = await ax.evaluate(async (tags) => (await window.axe.run(document, { runOnly: { type: 'tag', values: tags }, resultTypes: ['violations'] })).violations.map((x) => `${x.id}: ${x.nodes.slice(0, 2).map((n) => n.target.join(' ')).join(', ')}`), TAGS);
    ok(!v.length, `${scheme} theme, a message with links, a number, a UPI ID and its signs: no WCAG 2.2 A / AA violation ${v.join(' | ')}`);
  }

  // ---- the phone
  const ph = await phoneLayout({ base, page: newPage, devices, ok }, 'scamcheck', {
    ready: '.sc-examples', buttons: ['Paste', 'Clear', 'Use camera'],
    before: async (p) => { await p.getByRole('button', { name: 'A KYC scam', exact: true }).click(); await p.waitForFunction(() => document.querySelector('.sc-verdict')?.dataset.verdict === 'danger', null, { timeout: 30000 }); },
  });
  const small = await ph.locator('.sc-out button, .sc-examples button').evaluateAll((els) => els.filter((e) => e.getClientRects().length && (e.getBoundingClientRect().height < 44 || e.getBoundingClientRect().width < 44)).length);
  ok(!small, `phone: every button of the examples and the results at least 44 × 44 px (${small} smaller)`);
  info('the checker’s answers are held to ClearURLs, the Public Suffix List and Unicode’s own data in tests/unit/links.test.mjs');
};
