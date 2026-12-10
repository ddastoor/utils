// Clean Link (#/cleanlink, PC + phones; potentials #101) end to end: nothing of the checker fetched until there is a link; every
// example made clean exactly — held to ClearURLs 1.28.0 itself (its own cleaning code run in Node, tests/lib/clearurls-ref.mjs),
// and Amazon's and Flipkart's product links cut further to the product's own address; what was taken off and why; a redirect
// unwrapped and where it really leads; Copy, a text with several links made clean (the text, all the links), a link without
// tracking parts, a short link, a scam's link (no Open, a way to Scam & QR Check that carries the link over); Paste; nothing sent;
// the text kept while the page is open; WCAG 2.2 A / AA in both themes; the phone.
import { readFileSync } from 'node:fs';
import { phoneLayout } from './_phone.mjs';
import { clearurls } from '../lib/clearurls-ref.mjs';
const AXE = readFileSync(new URL('../../node_modules/axe-core/axe.min.js', import.meta.url), 'utf8');
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa'];

/** each example chip → the clean link, and whether ClearURLs alone gives exactly that (Amazon and Flipkart: cut further) */
const EXPECT = {
  Amazon: ['https://www.amazon.in/dp/B0CHX1W1XY', false, /Amazon's product link cut to the product's own address/],
  // the variant (pid: colour, storage) kept, as Flipkart's own Share gives it; the words searched (q) taken off
  Flipkart: ['https://www.flipkart.com/apple-iphone-15-black-128-gb/p/itm6ac6485515ae4?pid=MOBGTAGPTB3VS24W', false, /Flipkart's product link cut/],
  YouTube: ['https://youtu.be/dQw4w9WgXcQ?t=42', true, /si=EyQ4dWx9kLm2 — the share ID — tells the site who shared the link \(ClearURLs' rule for YouTube\)/],
  Instagram: ['https://www.instagram.com/reel/C2xyzAbC/', true, /igsh=/],
  'A Google link': ['https://www.example.org/news', true, /It went through Google's redirect — unwrapped to the address it leads to/],
};

export default async ({ base, page: newPage, ok, devices, info }) => {
  const ref = await clearurls();
  const page = await newPage({ permissions: ['clipboard-read', 'clipboard-write'] });
  const asked = [];
  page.on('request', (r) => asked.push(r.url()));
  await page.goto(base + '#/cleanlink');
  const box = page.getByLabel('The link, or a text with links, to clean');
  await box.waitFor();
  await page.waitForTimeout(300);
  ok(!asked.some((u) => /devcore-links/.test(u)), 'nothing of the checker fetched as the tab opens');
  const answered = (t) => page.waitForFunction((t) => document.querySelector('.cl-out')?.dataset.for === t, t, { timeout: 30000 });
  const type = async (text) => { await box.fill(text); await answered(text); };
  const urls = () => page.locator('.cl-url').allInnerTexts();
  const clip = () => page.evaluate(() => navigator.clipboard.readText()).then((x) => x.replace(/\r\n/g, '\n')); // Windows' clipboard keeps CRLF

  // ---- every example: the clean link — ClearURLs' own answer, or the product's own address — and what is said of it
  for (const [chip, [want, same, said]] of Object.entries(EXPECT)) {
    await page.getByRole('button', { name: chip, exact: true }).click();
    const input = await box.inputValue();
    await answered(input);
    const got = (await urls())[0], card = await page.locator('.cl-link').first().innerText();
    const byRef = ref.clean(input);
    // ClearURLs alone keeps other parts (Amazon: the product's name, Flipkart: the words searched) — the product's code is in both
    const refOk = same ? byRef === got : byRef !== got && byRef.includes(got.match(/\/(?:dp|p)\/(\w+)/)[1]);
    ok(got === want && refOk && said.test(card), `example “${chip}”: ${got}${same ? ' — ClearURLs gives the same' : ` — ClearURLs alone: ${byRef}`}${said.test(card) ? '' : ` (card: ${card.replace(/\n/g, ' / ').slice(0, 200)})`}`);
  }
  ok(asked.filter((u) => /devcore-links/.test(u)).length === 1, 'the checker fetched once, with the first link');
  await page.getByRole('button', { name: 'A Google link', exact: true }).click(); await answered(await box.inputValue());
  ok(/It goes to\s+example\.org\./.test(await page.locator('.cl-link').first().innerText()), 'a redirect: “It goes to example.org” — where it leads, not the redirect’s own site');
  await page.getByRole('button', { name: 'Amazon', exact: true }).click(); await answered(await box.inputValue());
  const removed = await page.locator('.cl-removed li').evaluateAll((els) => els.map((e) => e.textContent)); // folded: textContent
  ok(removed.length === 7 && removed.some((r) => /in the path: \/ref=sr_1_1 — a tracking piece of the address's path \(ClearURLs' rule for Amazon\)/.test(r)) && removed.some((r) => /Apple-iPhone-15-128-GB — the product's name in the address .* \(not part of the product's address\)/.test(r)),
    `Amazon: the seven parts taken off, each with what it is and whose rule (${removed.length}: ${removed[0]})`);
  ok(!(await page.locator('.cl-removed').getAttribute('open')), '…a list longer than six starts folded');
  ok(/It goes to\s+amazon\.in — Amazon's own address\./.test(await page.locator('.cl-link').first().innerText()), '…and it goes to amazon.in, Amazon’s own address');

  // ---- Copy and Open
  await page.locator('.cl-link').first().getByRole('button', { name: 'Copy', exact: true }).click();
  ok((await clip()) === 'https://www.amazon.in/dp/B0CHX1W1XY', 'Copy: the clean link on the clipboard');
  const open = page.locator('.cl-link').first().getByRole('link', { name: 'Open' });
  ok((await open.getAttribute('href')) === 'https://www.amazon.in/dp/B0CHX1W1XY' && (await open.getAttribute('target')) === '_blank' && /noopener/.test(await open.getAttribute('rel')) && /noreferrer/.test(await open.getAttribute('rel')),
    'Open: the clean link in a new tab, with noopener and noreferrer');

  // ---- a text with several links: the text made clean, all the links, the count
  const TEXT = 'Look: https://news.example.com/story?id=7&utm_source=twitter&utm_medium=social&fbclid=IwAR0abc\nand the reel https://www.instagram.com/reel/C2xyzAbC/?igsh=MTZ3bXlqZ2l6YQ==\nor https://www.wikipedia.org/';
  await type(TEXT);
  const outText = await page.getByLabel('The text with clean links').inputValue();
  const wantText = 'Look: https://news.example.com/story?id=7\nand the reel https://www.instagram.com/reel/C2xyzAbC/\nor https://www.wikipedia.org/';
  ok(outText === wantText, `a text with three links: the text with each link made clean, the rest as it was (${JSON.stringify(outText)})`);
  ok(/3 links · 2 cleaned/.test(await page.locator('.field-hint[aria-live]').first().innerText()), 'the line under the box: 3 links · 2 cleaned');
  ok((await urls()).join('|') === 'https://news.example.com/story?id=7|https://www.instagram.com/reel/C2xyzAbC/|https://www.wikipedia.org/', 'a card for each link, its clean form');
  await page.getByRole('button', { name: 'Copy the text' }).click();
  ok((await clip()) === wantText, 'Copy the text: the whole text with clean links');
  await page.getByRole('button', { name: 'Copy all the clean links' }).click();
  ok((await clip()) === 'https://news.example.com/story?id=7\nhttps://www.instagram.com/reel/C2xyzAbC/\nhttps://www.wikipedia.org/', 'Copy all the clean links: one a line');
  for (const u of ['https://news.example.com/story?id=7&utm_source=twitter&utm_medium=social&fbclid=IwAR0abc', 'https://www.instagram.com/reel/C2xyzAbC/?igsh=MTZ3bXlqZ2l6YQ==']) {
    if (!(await urls()).includes(ref.clean(u))) ok(false, `ClearURLs cleans ${u} to ${ref.clean(u)} — the tab does not`);
  }
  ok(/It has no tracking parts: it is clean already/.test(await page.locator('.cl-link').nth(2).innerText()), 'a link without tracking parts: “clean already”');

  // ---- a short link, a bare address, a scam's link
  await type('https://bit.ly/3abcDEF');
  ok(/A short link \(.+\): where it leads shows only when it is opened\. This page sends nothing to the internet, so it cannot look\./.test(await page.locator('.cl-link').innerText()), 'a short link: where it leads cannot be seen here, and why');
  await type('amazon.in/dp/B0CHX1W1XY?ref_=abc&tag=foo-21');
  ok((await urls())[0] === 'https://amazon.in/dp/B0CHX1W1XY', `an address typed without https:// — read as a link, made clean (${(await urls())[0]})`);
  await type('Your KYC is pending: https://sbi-kyc-update.in/login?utm_source=sms');
  const scam = page.locator('.cl-link').first();
  ok(/This link looks like a scam\./.test(await scam.innerText()) && !(await scam.getByRole('link', { name: 'Open' }).count()), 'a scam’s link: “looks like a scam”, and no Open');
  await scam.getByRole('button', { name: 'Check it in Scam & QR Check' }).click();
  await page.waitForFunction(() => location.hash === '#/scamcheck' && document.querySelector('.sc-verdict')?.dataset.verdict === 'danger', null, { timeout: 30000 });
  ok((await page.getByLabel('The message, link or UPI ID to check').inputValue()) === 'https://sbi-kyc-update.in/login?utm_source=sms', '“Check it in Scam & QR Check”: the link carried over and checked there — a scam');

  // ---- Paste; kept while the page is open; nothing sent
  await page.goto(base + '#/cleanlink'); await box.waitFor();
  ok((await box.inputValue()) === 'Your KYC is pending: https://sbi-kyc-update.in/login?utm_source=sms', 'the text kept while the page is open (another tab and back)');
  await page.evaluate(() => navigator.clipboard.writeText('https://youtu.be/dQw4w9WgXcQ?si=Zz9'));
  await page.getByRole('button', { name: 'Paste', exact: true }).click();
  await answered('https://youtu.be/dQw4w9WgXcQ?si=Zz9');
  ok((await urls())[0] === 'https://youtu.be/dQw4w9WgXcQ', 'Paste: the clipboard’s link made clean');
  const hosts = new Set(asked.map((u) => new URL(u).host));
  ok([...hosts].every((h) => h === new URL(base).host), `nothing sent anywhere: every request to this site (${[...hosts].join(', ')})`);
  ok(!page.errors.length, `no page errors ${page.errors.slice(0, 3).join(' | ')}`);

  // ---- WCAG 2.2 A / AA with results, light and dark
  const ax = await newPage({ viewport: { width: 1280, height: 900 }, bypassCSP: true });
  const RICH = TEXT + '\nhttps://sbi-kyc-update.in/login?utm_source=sms\nhttps://www.amazon.in/Apple-iPhone-15-128-GB/dp/B0CHX1W1XY/ref=sr_1_1?crid=2X3';
  for (const scheme of ['light', 'dark']) {
    await ax.emulateMedia({ colorScheme: scheme });
    await ax.goto('about:blank'); await ax.goto(base + '#/cleanlink');
    const b = ax.getByLabel('The link, or a text with links, to clean'); await b.waitFor();
    await b.fill(RICH);
    await ax.waitForFunction((t) => document.querySelector('.cl-out')?.dataset.for === t, RICH, { timeout: 30000 });
    await ax.waitForFunction(() => !document.getAnimations().length);
    if (!(await ax.evaluate(() => !!window.axe))) await ax.addScriptTag({ content: AXE });
    const v = await ax.evaluate(async (tags) => (await window.axe.run(document, { runOnly: { type: 'tag', values: tags }, resultTypes: ['violations'] })).violations.map((x) => `${x.id}: ${x.nodes.slice(0, 2).map((n) => n.target.join(' ')).join(', ')}`), TAGS);
    ok(!v.length, `${scheme} theme, five links (one a scam’s): no WCAG 2.2 A / AA violation ${v.join(' | ')}`);
  }

  // ---- the phone
  const ph = await phoneLayout({ base, page: newPage, devices, ok }, 'cleanlink', {
    ready: '.cl-examples', buttons: ['Paste', 'Clear'],
    before: async (p) => { await p.getByRole('button', { name: 'Amazon', exact: true }).click(); await p.locator('.cl-url').first().waitFor({ timeout: 30000 }); },
  });
  const small = await ph.locator('.cl-out button, .cl-out a.btn, .cl-examples button').evaluateAll((els) => els.filter((e) => e.getClientRects().length && (e.getBoundingClientRect().height < 44 || e.getBoundingClientRect().width < 44)).length);
  ok(!small, `phone: every button of the examples and the results at least 44 × 44 px (${small} smaller)`);
  ok(await ph.getByRole('button', { name: 'Share', exact: true }).count() === 1 || !(await ph.evaluate(() => typeof navigator.share === 'function')), 'phone: Share where the browser can share');
  info('every cleaning is held to ClearURLs 1.28.0 itself in tests/unit/links.test.mjs (400 links) and here');
};
