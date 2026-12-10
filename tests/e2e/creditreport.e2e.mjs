// Credit Report Reader (#/creditreport, PC + phones; potentials #194) end to end. A made-up CIBIL-style report
// (tests/fixtures/creditreport/creditreport.pdf, with a coherent dispute story) is read through the PDF Tables engine
// (MuPDF + textcore): the score and band, every loan and card, the payment history (DPD), the enquiries, and the dispute
// candidates (an overdue personal loan, an auto loan shown closed-but-open, a written-off account) with the bureau's
// dispute page linked. Copy / Save summary are read back; the WCAG and phone sweeps run; nothing leaves the device.
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { phoneLayout } from './_phone.mjs';
const F = (n) => fileURLToPath(new URL(`../fixtures/creditreport/${n}`, import.meta.url));
const PDF = F('creditreport.pdf');
const T = JSON.parse(readFileSync(F('truth.json'), 'utf8'));
const AXE = readFileSync(new URL('../../node_modules/axe-core/axe.min.js', import.meta.url), 'utf8');
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa'];
const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export default async ({ base, page: newPage, ok, info, download, devices }) => {
  const cardText = (page, title) => page.locator('.card', { hasText: title }).first().innerText();
  const read = async (page) => {
    await page.locator('input[type=file]').waitFor({ state: 'attached' });
    await page.locator('input[type=file]').setInputFiles(PDF);
    await page.locator('.cr-score-v').waitFor({ timeout: 120000 });
  };

  // ---- lazy at open ----------------------------------------------------------------------------------------------
  const page = await newPage({ viewport: { width: 1280, height: 1000 }, permissions: ['clipboard-read', 'clipboard-write'] });
  const asked = []; page.on('request', (r) => asked.push(r.url()));
  await page.goto(base + '#/creditreport');
  await page.locator('input[type=file]').waitFor({ state: 'attached' });
  await page.waitForTimeout(300);
  const early = asked.filter((u) => /\.wasm(\?|$)|\/vendor\/|\/models\/|\/data\//.test(u));
  ok(!early.length, `nothing fetched as the tab opens — MuPDF and textcore come with the first PDF ${early.join(' ')}`);

  // ---- read the report -------------------------------------------------------------------------------------------
  await read(page);
  const header = await cardText(page, T.bureau);
  ok(new RegExp(`\\b${T.score}\\b`).test(header) && new RegExp(esc(T.band)).test(header), `header: score ${T.score} (${T.band})`);
  ok(new RegExp(esc(T.name)).test(header) && new RegExp(esc(T.pan)).test(header), `header: name and PAN`);
  ok(new RegExp(`${T.totals.accounts} accounts \\(${T.totals.active} active\\)`).test(header), `header: ${T.totals.accounts} accounts, ${T.totals.active} active`);

  // what to dispute: the three candidates named, the dispute page linked
  const dis = await cardText(page, 'What to dispute');
  ok(/3 things to check/.test(dis), `dispute: 3 things to check (${(dis.match(/\d+ things? to check/) || [''])[0]})`);
  for (const lender of ['Bajaj Finance', 'ICICI Bank', 'Kotak Mahindra Bank'])
    ok(new RegExp(esc(lender)).test(dis), `dispute names ${lender}`);
  ok(/do not recognise/i.test(dis), `dispute reminds to check unrecognised accounts`);
  const link = page.locator('.card', { hasText: 'What to dispute' }).first().locator('a[href="https://www.cibil.com/dispute"]');
  ok(await link.count() === 1 && (await link.getAttribute('rel')).includes('noopener'), `dispute page linked (CIBIL), opens safely`);

  // loans and cards: the rows, HDFC utilisation, overdue, flagged rows
  const acc = await cardText(page, 'Loans and cards');
  ok(/HDFC Bank[\s\S]*75%/.test(acc), `accounts: HDFC card shows 75% used`);
  ok(/Bajaj Finance[\s\S]*₹5,000/.test(acc), `accounts: Bajaj shows ₹5,000 overdue`);
  ok(/Kotak Mahindra Bank[\s\S]*Written Off/.test(acc), `accounts: Kotak shows Written Off`);
  const accRows = await page.locator('.card', { hasText: 'Loans and cards' }).first().locator('tbody tr').count();
  ok(accRows === T.accounts.length, `accounts: ${accRows} rows`);
  const flagged = await page.locator('.cr-row-flag').count();
  ok(flagged === 3, `accounts: three rows flagged to check (${flagged})`);

  // payment history: a DPD strip per account, Bajaj's 30 shown, Kotak's XX shown
  const hist = await cardText(page, 'Payment history');
  ok(/Bajaj Finance[\s\S]*30/.test(hist), `history: Bajaj shows a 30-day-late month`);
  const xx = await page.locator('.card', { hasText: 'Payment history' }).first().locator('.cr-dpd-bad', { hasText: 'XX' }).count();
  ok(xx >= 1, `history: a written-off month shown as XX (${xx})`);

  // enquiries
  const enq = await cardText(page, 'Enquiries');
  ok(new RegExp(`${T.enquiries.length} in all`).test(enq) && new RegExp(`${T.recentEnquiries} in the last 6 months`).test(enq), `enquiries: ${T.enquiries.length} in all, ${T.recentEnquiries} recent`);

  // ---- Copy summary → clipboard ----------------------------------------------------------------------------------
  await page.getByRole('button', { name: 'Copy summary', exact: true }).click();
  await page.waitForTimeout(150);
  const clip = await page.evaluate(() => navigator.clipboard.readText().catch(() => '')).catch(() => '');
  if (clip) {
    ok(new RegExp(`Score: ${T.score}`).test(clip), `clipboard: the score`);
    ok(/What to check \/ dispute:/.test(clip) && /Bajaj Finance/.test(clip) && /cibil\.com\/dispute/.test(clip), `clipboard: dispute section + page`);
  } else info('clipboard read not available — Copy summary clicked without error');

  // ---- Save summary (.txt) ---------------------------------------------------------------------------------------
  const txtPath = await download(page, () => page.getByRole('button', { name: 'Save summary (.txt)', exact: true }).click());
  const txt = readFileSync(txtPath, 'utf8');
  ok(new RegExp(`${T.bureau}`).test(txt) && new RegExp(`Score: ${T.score}`).test(txt), `saved .txt: bureau and score`);
  ok(/HDFC Bank/.test(txt) && /\[DISPUTE\?\]/.test(txt), `saved .txt: accounts with dispute marks`);

  // ---- no request ever left the device ---------------------------------------------------------------------------
  const external = asked.filter((u) => !u.startsWith(base) && !u.startsWith('data:') && !u.startsWith('blob:'));
  ok(!external.length, `no request leaves the device ${external.slice(0, 3).join(' ')}`);

  // ---- WCAG 2.2 A / AA, both themes ------------------------------------------------------------------------------
  for (const scheme of ['light', 'dark']) {
    const pg = await newPage({ viewport: { width: 1280, height: 1000 }, colorScheme: scheme, bypassCSP: true });
    await pg.goto(base + '#/creditreport');
    await read(pg);
    await pg.addScriptTag({ content: AXE });
    const res = await pg.evaluate((tags) => window.axe.run(document.querySelector('.tool-body'), { runOnly: { type: 'tag', values: tags } }), TAGS);
    ok(!res.violations.length, `axe ${scheme}: no WCAG 2.2 A / AA violation ${res.violations.map((v) => `${v.id}: ${v.nodes.slice(0, 2).map((x) => x.target.join(' ')).join(', ')}`).join(' | ')}`);
    await pg.close();
  }

  // ---- phone -----------------------------------------------------------------------------------------------------
  await phoneLayout({ base, page: newPage, devices, ok }, 'creditreport', {
    ready: '.drop',
    before: async (ph) => { await ph.locator('input[type=file]').setInputFiles(PDF); await ph.locator('.cr-score-v').waitFor({ timeout: 120000 }); },
    buttons: ['Copy summary', 'Save summary (.txt)'],
  });
};
