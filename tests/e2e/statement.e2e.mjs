// UPI & Bank Statement Analyser (#/statement, PC + phones; potentials #193) end to end. The built-in sample (a made-up
// HDFC-style CSV with known totals) drives the summary, the two graphs, recurring payments, cash and the table; then a
// pasted range, a CSV file, and a real statement PDF (tests/fixtures/tables/statement.pdf — MuPDF + the PDF Tables
// engine) are read; the saved CSV and Excel are read back (the decoded To-from / Category / Channel columns), Copy
// summary is read from the clipboard, the filter narrows the table, and the WCAG and phone sweeps run. Nothing is
// fetched as the tab opens, and no request leaves the device.
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from '../lib/child.mjs';
import { phoneLayout } from './_phone.mjs';
const TB = fileURLToPath(new URL('../fixtures/tables/statement.pdf', import.meta.url));
const AXE = readFileSync(new URL('../../node_modules/axe-core/axe.min.js', import.meta.url), 'utf8');
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa'];

export default async ({ base, page: newPage, ok, info, download, tmp, devices }) => {
  // read every .st-stat as a label → value map
  const stats = (page) => page.evaluate(() => {
    const m = {};
    for (const s of document.querySelectorAll('.st-stat')) m[s.querySelector('.st-stat-l')?.textContent?.trim()] = s.querySelector('.st-stat-v')?.textContent?.trim();
    return m;
  });
  const sampleReady = async (page) => {
    await page.getByRole('button', { name: 'Try a sample', exact: true }).click();
    await page.locator('.st-results:not([hidden]) .st-stats').waitFor({ timeout: 20000 });
    await page.locator('.st-charts .st-chart canvas').first().waitFor({ timeout: 20000 });
  };

  // ---- lazy at open + the sample's known numbers -----------------------------------------------------------------
  const page = await newPage({ viewport: { width: 1280, height: 1000 }, permissions: ['clipboard-read', 'clipboard-write'] });
  const asked = []; page.on('request', (r) => asked.push(r.url()));
  await page.goto(base + '#/statement');
  await page.locator('.st-paste').waitFor({ state: 'attached' });
  await page.waitForTimeout(300);
  const early = asked.filter((u) => /\.wasm(\?|$)|\/vendor\/|\/models\/|\/data\//.test(u));
  ok(!early.length, `nothing fetched as the tab opens — MuPDF, textcore, the spreadsheet engine and the charts come with the first statement ${early.join(' ')}`);

  await sampleReady(page);
  const m = await stats(page);
  ok(m['Spent'] === '₹54,595.40', `the sample: Spent ${m['Spent']}`);
  ok(m['Received'] === '₹2,40,000.00', `Received ${m['Received']}`);
  ok(m['Net'] === '₹1,85,404.60', `Net ${m['Net']}`);
  ok(m['Income'] === '₹2,40,000.00', `Income ${m['Income']}`);
  ok(m['Opening balance'] === '₹1,00,000.00', `Opening balance ${m['Opening balance']}`);
  ok(m['Closing balance'] === '₹2,85,404.60', `Closing balance ${m['Closing balance']}`);
  ok(/21 transactions/.test(await page.locator('.st-sum').innerText()), `21 transactions (${(await page.locator('.st-sum').innerText()).replace(/\s+/g, ' ').trim()})`);

  // two graphs drawn
  ok(await page.locator('.st-charts .st-chart canvas').count() >= 2, 'both graphs drawn (spending by month, where it went)');

  // recurring payments — EMI, subscription (auto-debit), and a steady monthly transfer
  const recT = await page.locator('.card', { hasText: 'Recurring payments' }).first().innerText();
  ok(/Bajaj Finance.*\n.*EMIs & loans · monthly · auto-debit · 3×/s.test(recT) || /Bajaj Finance[\s\S]*EMIs & loans[\s\S]*auto-debit[\s\S]*3×/.test(recT), `recurring: Bajaj EMI (auto, 3×)`);
  ok(/Netflix[\s\S]*Subscriptions[\s\S]*auto-debit/.test(recT), `recurring: Netflix (subscription, auto)`);
  ok(/Priya Sharma[\s\S]*People[\s\S]*monthly[\s\S]*3×/.test(recT), `recurring: Priya Sharma (people, monthly, 3×)`);

  // cash
  const bigT = await page.locator('.card', { hasText: 'Biggest payments & cash' }).first().innerText();
  ok(/₹20,000\.00 in 2 ATM withdrawals/.test(bigT), `cash: ₹20,000 in 2 ATM withdrawals`);

  // the table: a decoded Swiggy row (Food & dining, UPI, −₹455.00)
  const sw = page.locator('.st-table tbody tr', { hasText: 'Swiggy' }).first();
  await sw.waitFor();
  const swT = await sw.innerText();
  ok(/Food & dining/.test(swT) && /UPI/.test(swT) && /−₹455\.00/.test(swT), `Swiggy decoded: Food & dining · UPI · −₹455.00 (${swT.replace(/\s+/g, ' ').trim()})`);
  // every row carries a category chip
  ok(await page.locator('.st-table tbody tr .st-chip').count() >= 8, 'every transaction row shows a category chip');

  // filter narrows the table
  await page.locator('.st-filter').fill('netflix');
  await page.waitForTimeout(150);
  ok(await page.locator('.st-table tbody tr').count() === 3, `filter “netflix” → the 3 Netflix rows (${await page.locator('.st-table tbody tr').count()})`);
  await page.locator('.st-filter').fill('');
  await page.waitForTimeout(100);

  // ---- Save CSV, read it back ------------------------------------------------------------------------------------
  const csvPath = await download(page, () => page.getByRole('button', { name: 'Save CSV', exact: true }).click());
  const csv = readFileSync(csvPath, 'utf8').replace(/^﻿/, '');
  ok(/To \/ from,Category,Channel/.test(csv), `saved CSV has the decoded columns`);
  ok(/Swiggy,Food & dining,UPI/.test(csv.replace(/"/g, '')), `CSV: Swiggy → Food & dining, UPI`);
  ok(/Netflix Entertainment Services,Subscriptions,Auto-debit/.test(csv.replace(/"/g, '')) || /,Subscriptions,Auto-debit/.test(csv.replace(/"/g, '')), `CSV: Netflix → Subscriptions, Auto-debit`);
  ok(/Cash \(ATM\),ATM/.test(csv.replace(/"/g, '')), `CSV: ATM → Cash (ATM), ATM channel`);

  // ---- Save Excel, read it back with openpyxl (skips if missing) -------------------------------------------------
  const xlsxPath = await download(page, () => page.getByRole('button', { name: 'Save as Excel', exact: true }).click());
  const py = `import sys,json\nfrom openpyxl import load_workbook\nwb=load_workbook(sys.argv[1])\nout={'sheets':wb.sheetnames}\nws=wb['Transactions']\nout['head']=[c.value for c in ws[1]]\nout['rows']=ws.max_row-1\nprint(json.dumps(out))`;
  const r = spawnSync('python3', ['-I', '-c', py, xlsxPath], { encoding: 'utf8' });
  if (r.status === 0) {
    const x = JSON.parse(r.stdout.trim());
    ok(JSON.stringify(x.sheets) === JSON.stringify(['Transactions', 'By month', 'By category', 'Recurring']), `Excel: four sheets (${x.sheets.join(', ')})`);
    ok(x.head.includes('To / from') && x.head.includes('Category') && x.head.includes('Channel') && x.head.includes('Bank'), `Excel Transactions header has the decoded columns`);
    ok(x.rows === 21, `Excel Transactions: 21 rows (${x.rows})`);
  } else info(`Excel read-back skipped: ${(r.stderr || 'python3/openpyxl not available').split('\n')[0]}`);

  // ---- Copy summary, read the clipboard --------------------------------------------------------------------------
  await page.getByRole('button', { name: 'Copy summary', exact: true }).click();
  await page.waitForTimeout(150);
  const clip = await page.evaluate(() => navigator.clipboard.readText().catch(() => '')).catch(() => '');
  if (clip) {
    ok(/Spent ₹54,595\.40 · Received ₹2,40,000\.00/.test(clip), `clipboard: the totals line`);
    ok(/Recurring:/.test(clip) && /Cash \(ATM\): ₹20,000\.00 in 2/.test(clip), `clipboard: recurring and cash`);
  } else info('clipboard read not available in this context — Copy summary clicked without error');

  // ---- no request ever left the device --------------------------------------------------------------------------
  const external = asked.filter((u) => !u.startsWith(base) && !u.startsWith('data:') && !u.startsWith('blob:'));
  ok(!external.length, `no request leaves the device ${external.slice(0, 3).join(' ')}`);

  // ---- a pasted range --------------------------------------------------------------------------------------------
  const page2 = await newPage({ viewport: { width: 1200, height: 900 } });
  await page2.goto(base + '#/statement');
  await page2.locator('.st-paste').waitFor();
  await page2.locator('.st-paste').fill(['Date,Narration,Withdrawal,Deposit,Balance',
    '01/07/2026,UPI/P2M/900000000001/AMAZON/UTIB/amazon@apl,2499.00,,97501.00',
    '03/07/2026,NEFT-EMPLR-ACME TECHNOLOGIES-SALARY,,80000.00,177501.00',
    '05/07/2026,ATW/900000000002/SELF/SBI ATM,5000.00,,172501.00'].join('\n'));
  await page2.getByRole('button', { name: 'Read this text', exact: true }).click();
  await page2.locator('.st-results:not([hidden]) .st-stats').waitFor({ timeout: 20000 });
  ok(/3 transactions/.test(await page2.locator('.st-sum').innerText()), `pasted range: 3 transactions`);
  ok(await page2.locator('.st-table tbody tr', { hasText: 'Amazon' }).count() >= 1, `pasted: Amazon decoded`);

  // ---- a CSV file ------------------------------------------------------------------------------------------------
  const page3 = await newPage({ viewport: { width: 1200, height: 900 } });
  await page3.goto(base + '#/statement');
  await page3.locator('input[type=file]').waitFor({ state: 'attached' });
  const csvFile = join(tmp, 'mini-statement.csv');
  const { writeFileSync } = await import('node:fs');
  writeFileSync(csvFile, ['Txn Date,Description,Debit,Credit,Balance',
    '10/08/2026,UPI-ZOMATO-zomato@paytm-YESB-700000000001-ORDER,345.00,,54000.00',
    '12/08/2026,ACH D- BAJAJ FINANCE LTD EMI,5000.00,,49000.00'].join('\n'));
  await page3.locator('input[type=file]').setInputFiles(csvFile);
  await page3.locator('.st-results:not([hidden]) .st-stats').waitFor({ timeout: 20000 });
  ok(/2 transactions/.test(await page3.locator('.st-sum').innerText()), `CSV file: 2 transactions`);
  ok(await page3.locator('.st-table tbody tr', { hasText: 'Zomato' }).count() >= 1, `CSV file: Zomato decoded`);

  // ---- a real statement PDF (MuPDF + the PDF Tables engine) ------------------------------------------------------
  const page4 = await newPage({ viewport: { width: 1280, height: 1000 } });
  await page4.goto(base + '#/statement');
  await page4.locator('input[type=file]').waitFor({ state: 'attached' });
  await page4.locator('input[type=file]').setInputFiles(TB);
  await page4.locator('.st-results:not([hidden]) .st-stats').waitFor({ timeout: 120000 });
  const n = Number((await page4.locator('.st-sum').innerText()).replace(/[^0-9]/g, '').slice(0, 2));
  ok(n >= 30, `PDF: a transaction table found and decoded (${n} transactions)`);
  const zoRow = page4.locator('.st-table tbody tr', { hasText: 'Zomato' }).first();
  await zoRow.waitFor({ timeout: 10000 });
  ok(/Food & dining/.test(await zoRow.innerText()) && /UPI/.test(await zoRow.innerText()), `PDF: Zomato decoded (Food & dining · UPI)`);
  ok(await page4.locator('.st-table tbody tr', { hasText: 'Ravi Kumar' }).count() >= 1, `PDF: Ravi Kumar decoded`);
  const pcsv = readFileSync(await download(page4, () => page4.getByRole('button', { name: 'Save CSV', exact: true }).click()), 'utf8').replace(/"/g, '');
  ok(/Zomato Order,Food & dining,UPI/.test(pcsv) && /Ravi Kumar,People,UPI/.test(pcsv), `PDF → CSV: the decoded rows`);

  // ---- WCAG 2.2 A / AA, both themes ------------------------------------------------------------------------------
  for (const scheme of ['light', 'dark']) {
    const pg = await newPage({ viewport: { width: 1280, height: 1000 }, colorScheme: scheme, bypassCSP: true });
    await pg.goto(base + '#/statement');
    await pg.locator('.st-paste').waitFor();
    await sampleReady(pg);
    await pg.addScriptTag({ content: AXE });
    const res = await pg.evaluate((tags) => window.axe.run(document.querySelector('.tool-body'), { runOnly: { type: 'tag', values: tags } }), TAGS);
    ok(!res.violations.length, `axe ${scheme}: no WCAG 2.2 A / AA violation ${res.violations.map((v) => `${v.id}: ${v.nodes.slice(0, 2).map((x) => x.target.join(' ')).join(', ')}`).join(' | ')}`);
    await pg.close();
  }

  // ---- phone -----------------------------------------------------------------------------------------------------
  await phoneLayout({ base, page: newPage, devices, ok }, 'statement', {
    ready: '.st-paste',
    before: async (ph) => { await ph.getByRole('button', { name: 'Try a sample', exact: true }).click(); await ph.locator('.st-results:not([hidden]) .st-charts .st-chart canvas').first().waitFor({ timeout: 20000 }); },
    buttons: ['Save as Excel', 'Save CSV'],
  });
};
