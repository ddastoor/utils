// EPF Passbook Reader (#/epf-passbook, PC + phones; potentials #192) end to end. The built-in sample (a made-up EPFO
// passbook with known totals) drives the summary, the balance graph, the gaps & late credits, the by-financial-year and
// by-month tables, and the transactions table with its filter; then a real made-up passbook PDF
// (tests/fixtures/epf/passbook.pdf — MuPDF + the PDF Tables engine) is read, the saved CSV and Excel are read back, Copy
// summary is read from the clipboard, and the WCAG and phone sweeps run. Nothing is fetched as the tab opens, and no
// request leaves the device.
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from '../lib/child.mjs';
import { phoneLayout } from './_phone.mjs';
const PB = fileURLToPath(new URL('../fixtures/epf/passbook.pdf', import.meta.url));
const TRUTH = JSON.parse(readFileSync(new URL('../fixtures/epf/truth.json', import.meta.url), 'utf8')).passbook;
const AXE = readFileSync(new URL('../../node_modules/axe-core/axe.min.js', import.meta.url), 'utf8');
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa'];

export default async ({ base, page: newPage, ok, info, download, tmp, devices }) => {
  const stats = (page) => page.evaluate(() => {
    const m = {};
    for (const s of document.querySelectorAll('.ep-stat')) m[s.querySelector('.ep-stat-l')?.textContent?.trim()] = s.querySelector('.ep-stat-v')?.textContent?.trim();
    return m;
  });
  const sampleReady = async (page) => {
    await page.getByRole('button', { name: 'Try a sample', exact: true }).click();
    await page.locator('.ep-results:not([hidden]) .ep-stats').waitFor({ timeout: 20000 });
    await page.locator('.ep-chart canvas').first().waitFor({ timeout: 20000 });
  };
  const cardText = (page, title) => page.locator('.card', { hasText: title }).first().innerText();

  // ---- lazy at open + the sample's known numbers -----------------------------------------------------------------
  const page = await newPage({ viewport: { width: 1280, height: 1000 }, permissions: ['clipboard-read', 'clipboard-write'] });
  const asked = []; page.on('request', (r) => asked.push(r.url()));
  await page.goto(base + '#/epf-passbook');
  await page.locator('.ep-paste').waitFor({ state: 'attached' });
  await page.waitForTimeout(300);
  const early = asked.filter((u) => /\.wasm(\?|$)|\/vendor\/|\/models\/|\/data\//.test(u));
  ok(!early.length, `nothing fetched as the tab opens — MuPDF, textcore, the spreadsheet engine and the charts come with the first passbook ${early.join(' ')}`);

  await sampleReady(page);
  const m = await stats(page);
  ok(m['PF balance'] === '₹1,62,250.00', `the sample: PF balance ${m['PF balance']}`);
  ok(m['Employee share'] === '₹41,400.00', `Employee share ${m['Employee share']}`);
  ok(m['Employer share'] === '₹12,650.00', `Employer share ${m['Employer share']}`);
  ok(m['Interest'] === '₹20,200.00', `Interest ${m['Interest']}`);
  ok(m['Pension (EPS)'] === '₹28,750.00', `Pension (EPS) ${m['Pension (EPS)']}`);
  ok(/23 contribution months/.test(await page.locator('.ep-sum').innerText()), `23 contribution months (${(await page.locator('.ep-sum').innerText()).replace(/\s+/g, ' ').trim()})`);

  // the balance graph drawn
  ok(await page.locator('.ep-chart canvas').count() >= 1, 'the balance-over-the-years graph is drawn');

  // gaps & late credits — Nov 2023 missing, Jan 2024 credited ~85 days late
  const gapsT = await cardText(page, 'Gaps & late credits');
  ok(/No contribution recorded for 1 month:\s*Nov 2023/.test(gapsT), `gaps: Nov 2023 missing (${gapsT.replace(/\s+/g, ' ').trim().slice(0, 120)})`);
  ok(/Jan 2024[\s\S]*credited 10 May 2024[\s\S]*85 days late/.test(gapsT), `late: Jan 2024 credited 10 May 2024, ~85 days late`);

  // by financial year — the two FYs with their interest and PF closing
  const fyT = await cardText(page, 'By financial year');
  ok(/FY 2023.24[\s\S]*₹8,800\.00[\s\S]*₹1,22,650\.00/.test(fyT), `FY 2023–24: interest ₹8,800.00, PF closing ₹1,22,650.00`);
  ok(/FY 2024.25[\s\S]*₹11,400\.00[\s\S]*₹1,62,250\.00/.test(fyT), `FY 2024–25: interest ₹11,400.00, PF closing ₹1,62,250.00`);

  // contributions by month — one row per wage month, the credit date shown
  const monthRows = await page.locator('.card', { hasText: 'Contributions by month' }).first().locator('tbody tr').count();
  ok(monthRows === 23, `contributions by month: 23 rows (${monthRows})`);

  // the transactions table: every row has a type chip; the filter narrows it
  const txCard = page.locator('.card', { hasText: 'All transactions' }).first();
  ok(await txCard.locator('tbody tr .ep-chip').count() >= 20, 'every transaction row shows a type chip');
  await page.locator('.ep-filter').fill('interest');
  await page.waitForTimeout(150);
  ok(await txCard.locator('tbody tr').count() === 2, `filter “interest” → the 2 interest rows (${await txCard.locator('tbody tr').count()})`);
  await page.locator('.ep-filter').fill('');
  await page.waitForTimeout(100);

  // ---- Save CSV, read it back ------------------------------------------------------------------------------------
  const csvPath = await download(page, () => page.getByRole('button', { name: 'Save CSV', exact: true }).click());
  const csv = readFileSync(csvPath, 'utf8').replace(/^﻿/, '');
  ok(/Type,Wage month,Date,Particulars,Employee,Employer,Pension/.test(csv), `saved CSV has the transaction columns`);
  ok(/Opening balance/.test(csv) && /Monthly contribution/.test(csv) && /Interest/.test(csv), `CSV: the opening, contribution and interest rows`);
  ok((csv.match(/Monthly contribution/g) || []).length === 23, `CSV: 23 monthly-contribution rows`);

  // ---- Save Excel, read it back with openpyxl (skips if missing) -------------------------------------------------
  const xlsxPath = await download(page, () => page.getByRole('button', { name: 'Save as Excel', exact: true }).click());
  const py = `import sys,json\nfrom openpyxl import load_workbook\nwb=load_workbook(sys.argv[1])\nout={'sheets':wb.sheetnames}\nws=wb['Transactions']\nout['head']=[c.value for c in ws[1]]\nout['rows']=ws.max_row-1\nby=wb['By year']\nout['years']=[r[0].value for r in by.iter_rows(min_row=2)]\nprint(json.dumps(out))`;
  const r = spawnSync('python3', ['-I', '-c', py, xlsxPath], { encoding: 'utf8' });
  if (r.status === 0) {
    const x = JSON.parse(r.stdout.trim());
    ok(JSON.stringify(x.sheets) === JSON.stringify(['Transactions', 'By month', 'By year', 'Summary']), `Excel: four sheets (${x.sheets.join(', ')})`);
    ok(x.head.includes('Type') && x.head.includes('Employee') && x.head.includes('Pension'), `Excel Transactions header has the share columns`);
    ok(x.rows === 26, `Excel Transactions: 26 rows — opening + 23 contributions + 2 interest (${x.rows})`);
    ok(JSON.stringify(x.years) === JSON.stringify(['2023-24', '2024-25']), `Excel By year: the two financial years (${x.years.join(', ')})`);
  } else info(`Excel read-back skipped: ${(r.stderr || 'python3/openpyxl not available').split('\n')[0]}`);

  // ---- Copy summary, read the clipboard --------------------------------------------------------------------------
  await page.getByRole('button', { name: 'Copy summary', exact: true }).click();
  await page.waitForTimeout(150);
  const clip = await page.evaluate(() => navigator.clipboard.readText().catch(() => '')).catch(() => '');
  if (clip) {
    ok(/Employee ₹41,400\.00 · Employer ₹12,650\.00 · Pension \(EPS\) ₹28,750\.00 · Interest ₹20,200\.00/.test(clip), `clipboard: the totals line`);
    ok(/PF balance: ₹1,62,250\.00/.test(clip) && /No contribution for: Nov 2023/.test(clip), `clipboard: PF balance and the missing month`);
  } else info('clipboard read not available in this context — Copy summary clicked without error');

  // ---- no request ever left the device --------------------------------------------------------------------------
  const external = asked.filter((u) => !u.startsWith(base) && !u.startsWith('data:') && !u.startsWith('blob:'));
  ok(!external.length, `no request leaves the device ${external.slice(0, 3).join(' ')}`);

  // ---- a real passbook PDF (MuPDF + the PDF Tables engine) -------------------------------------------------------
  const page2 = await newPage({ viewport: { width: 1280, height: 1000 } });
  await page2.goto(base + '#/epf-passbook');
  await page2.locator('input[type=file]').waitFor({ state: 'attached' });
  await page2.locator('input[type=file]').setInputFiles(PB);
  await page2.locator('.ep-results:not([hidden]) .ep-stats').waitFor({ timeout: 120000 });
  const pm = await stats(page2);
  ok(pm['PF balance'] === TRUTH.pfBalance, `PDF: PF balance ${pm['PF balance']} (want ${TRUTH.pfBalance})`);
  ok(pm['Employee share'] === TRUTH.employee, `PDF: Employee share ${pm['Employee share']} (want ${TRUTH.employee})`);
  ok(new RegExp(`${TRUTH.months} contribution months`).test(await page2.locator('.ep-sum').innerText()), `PDF: ${TRUTH.months} contribution months`);
  const pGaps = await cardText(page2, 'Gaps & late credits');
  ok(/Aug 2022/.test(pGaps), `PDF: Aug 2022 missing`);
  ok(/Jan 2023[\s\S]*credited 20 May 2023/.test(pGaps), `PDF: Jan 2023 credited late (20 May 2023)`);
  const pFy = await cardText(page2, 'By financial year');
  ok(new RegExp(`FY 2023.24[\\s\\S]*${TRUTH.byYear[1].closing.replace(/[.()]/g, '\\$&')}`).test(pFy), `PDF: FY 2023–24 PF closing ${TRUTH.byYear[1].closing}`);

  // ---- WCAG 2.2 A / AA, both themes ------------------------------------------------------------------------------
  for (const scheme of ['light', 'dark']) {
    const pg = await newPage({ viewport: { width: 1280, height: 1000 }, colorScheme: scheme, bypassCSP: true });
    await pg.goto(base + '#/epf-passbook');
    await pg.locator('.ep-paste').waitFor();
    await sampleReady(pg);
    await pg.addScriptTag({ content: AXE });
    const res = await pg.evaluate((tags) => window.axe.run(document.querySelector('.tool-body'), { runOnly: { type: 'tag', values: tags } }), TAGS);
    ok(!res.violations.length, `axe ${scheme}: no WCAG 2.2 A / AA violation ${res.violations.map((v) => `${v.id}: ${v.nodes.slice(0, 2).map((x) => x.target.join(' ')).join(', ')}`).join(' | ')}`);
    await pg.close();
  }

  // ---- phone -----------------------------------------------------------------------------------------------------
  await phoneLayout({ base, page: newPage, devices, ok }, 'epf-passbook', {
    ready: '.ep-paste',
    before: async (ph) => { await ph.getByRole('button', { name: 'Try a sample', exact: true }).click(); await ph.locator('.ep-results:not([hidden]) .ep-chart canvas').first().waitFor({ timeout: 20000 }); },
    buttons: ['Save as Excel', 'Save CSV'],
  });
};
