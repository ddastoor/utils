// Form 16 / AIS / 26AS Reader (#/itforms, PC + phones; potentials #191) end to end. The three made-up documents
// (tests/fixtures/itforms — a Form 16, a Form 26AS and an AIS PDF, with a coherent story) are read together through the
// PDF Tables engine (MuPDF + textcore): the salary and tax from Form 16, the TDS by quarter and by deductor across all
// three, and the reconciliation (salary TDS agrees, the bank is an extra deductor, interest + dividend to declare). The
// AIS JSON path is read on its own. Copy summary and Save summary are read back, and the WCAG and phone sweeps run.
// Nothing is fetched as the tab opens, and no request leaves the device.
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { phoneLayout } from './_phone.mjs';
const F = (n) => fileURLToPath(new URL(`../fixtures/itforms/${n}`, import.meta.url));
const F16 = F('form16.pdf'), F26 = F('form26as.pdf'), AIS = F('ais.pdf'), AISJSON = F('ais.json');
const T = JSON.parse(readFileSync(F('truth.json'), 'utf8'));
const AXE = readFileSync(new URL('../../node_modules/axe-core/axe.min.js', import.meta.url), 'utf8');
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa'];

export default async ({ base, page: newPage, ok, info, download, devices }) => {
  const cardText = (page, title) => page.locator('.card', { hasText: title }).first().innerText();
  const readThree = async (page) => {
    await page.locator('input[type=file]').waitFor({ state: 'attached' });
    await page.locator('input[type=file]').setInputFiles([F16, F26, AIS]);
    await page.locator('.it-doc-on').nth(2).waitFor({ timeout: 120000 });
  };

  // ---- lazy at open ----------------------------------------------------------------------------------------------
  const page = await newPage({ viewport: { width: 1280, height: 1000 }, permissions: ['clipboard-read', 'clipboard-write'] });
  const asked = []; page.on('request', (r) => asked.push(r.url()));
  await page.goto(base + '#/itforms');
  await page.locator('input[type=file]').waitFor({ state: 'attached' });
  await page.waitForTimeout(300);
  const early = asked.filter((u) => /\.wasm(\?|$)|\/vendor\/|\/models\/|\/data\//.test(u));
  ok(!early.length, `nothing fetched as the tab opens — MuPDF and textcore come with the first PDF ${early.join(' ')}`);

  // ---- read all three documents ---------------------------------------------------------------------------------
  await readThree(page);
  ok(await page.locator('.it-doc-on').count() === 3, `all three documents read (${await page.locator('.it-doc-on').count()})`);

  // reconciliation (the headline)
  const rec = await cardText(page, 'What to put right before filing');
  ok(/Salary TDS agrees[\s\S]*₹1,80,000\.00/.test(rec), `reconcile: salary TDS agrees at ₹1,80,000.00`);
  ok(/State Bank of India[\s\S]*₹18,000\.00[\s\S]*not in your Form 16/.test(rec), `reconcile: the bank is an extra deductor (₹18,000.00)`);
  ok(/reports interest from deposit of ₹1,80,000\.00[\s\S]*declare/i.test(rec), `reconcile: declare the interest ₹1,80,000.00`);
  ok(/dividend of ₹12,000\.00/i.test(rec), `reconcile: declare the dividend ₹12,000.00`);

  // Form 16
  const f16 = await cardText(page, 'Form 16 — salary and tax');
  ok(new RegExp(`Gross salary[\\s\\S]*${esc(T.form16.grossSalary)}`).test(f16), `Form 16: gross salary ${T.form16.grossSalary}`);
  ok(new RegExp(`Total taxable income[\\s\\S]*${esc(T.form16.taxableIncome)}`).test(f16), `Form 16: taxable income ${T.form16.taxableIncome}`);
  ok(new RegExp(`Net tax payable[\\s\\S]*${esc(T.form16.netTaxPayable)}`).test(f16), `Form 16: net tax payable ${T.form16.netTaxPayable}`);
  ok(/Section 80C[\s\S]*₹1,50,000\.00/.test(f16), `Form 16: Chapter VI-A 80C ₹1,50,000.00`);
  const qRows = await page.locator('.card', { hasText: 'Form 16 — salary and tax' }).first().locator('tbody tr').count();
  ok(qRows === 5, `Form 16: quarterly TDS table has 4 quarters + total (${qRows})`);
  ok(new RegExp(`Total[\\s\\S]*${esc(T.form16.tdsTotal)}`).test(f16), `Form 16: TDS total ${T.form16.tdsTotal}`);

  // TDS from every source
  const tds = await cardText(page, 'TDS from every source');
  ok(/your employer/.test(tds), `TDS card: the employer is marked`);
  ok(new RegExp(`Total[\\s\\S]*${esc(T.form26as.totalTds)}`).test(tds), `TDS card: total across sources ${T.form26as.totalTds}`);
  const tdsRows = await page.locator('.card', { hasText: 'TDS from every source' }).first().locator('tbody tr').count();
  ok(tdsRows === 3, `TDS card: two deductors + total (${tdsRows})`);

  // AIS income
  const ais = await cardText(page, 'AIS — income reported');
  ok(new RegExp(`Interest from deposits[\\s\\S]*${esc(T.ais.interest)}`).test(ais), `AIS: interest ${T.ais.interest}`);
  ok(new RegExp(`Dividend[\\s\\S]*${esc(T.ais.dividend)}`).test(ais), `AIS: dividend ${T.ais.dividend}`);

  // ---- Copy summary → clipboard ---------------------------------------------------------------------------------
  await page.getByRole('button', { name: 'Copy summary', exact: true }).click();
  await page.waitForTimeout(150);
  const clip = await page.evaluate(() => navigator.clipboard.readText().catch(() => '')).catch(() => '');
  if (clip) {
    ok(new RegExp(`Net tax payable: ${esc(T.form16.netTaxPayable)}`).test(clip), `clipboard: net tax payable`);
    ok(/TO CHECK BEFORE FILING/.test(clip) && /State Bank of India/.test(clip), `clipboard: the to-check section names the bank`);
  } else info('clipboard read not available — Copy summary clicked without error');

  // ---- Save summary (.txt), read it back ------------------------------------------------------------------------
  const txtPath = await download(page, () => page.getByRole('button', { name: 'Save summary (.txt)', exact: true }).click());
  const txt = readFileSync(txtPath, 'utf8');
  ok(new RegExp(`FORM 16[\\s\\S]*${esc(T.form16.grossSalary)}`).test(txt), `saved .txt: Form 16 gross salary`);
  ok(/AIS — income reported[\s\S]*Interest/.test(txt) && /TO CHECK BEFORE FILING/.test(txt), `saved .txt: AIS income and the to-check section`);

  // ---- no request ever left the device --------------------------------------------------------------------------
  const external = asked.filter((u) => !u.startsWith(base) && !u.startsWith('data:') && !u.startsWith('blob:'));
  ok(!external.length, `no request leaves the device ${external.slice(0, 3).join(' ')}`);

  // ---- the AIS JSON path on its own -----------------------------------------------------------------------------
  const page2 = await newPage({ viewport: { width: 1280, height: 1000 } });
  await page2.goto(base + '#/itforms');
  await page2.locator('input[type=file]').waitFor({ state: 'attached' });
  await page2.locator('input[type=file]').setInputFiles(AISJSON);
  await page2.locator('.it-doc-on').first().waitFor({ timeout: 20000 });
  ok(await page2.locator('.it-doc-on').count() === 1, `AIS JSON: just the AIS read (${await page2.locator('.it-doc-on').count()})`);
  const ais2 = await cardText(page2, 'AIS — income reported');
  ok(new RegExp(`Interest from deposits[\\s\\S]*${esc(T.ais.interest)}`).test(ais2), `AIS JSON: interest ${T.ais.interest}`);
  ok(new RegExp(`Dividend[\\s\\S]*${esc(T.ais.dividend)}`).test(ais2), `AIS JSON: dividend ${T.ais.dividend}`);
  ok(!(await page2.locator('.card', { hasText: 'What to put right before filing' }).count()), `one document alone: no reconciliation card`);

  // ---- WCAG 2.2 A / AA, both themes -----------------------------------------------------------------------------
  for (const scheme of ['light', 'dark']) {
    const pg = await newPage({ viewport: { width: 1280, height: 1000 }, colorScheme: scheme, bypassCSP: true });
    await pg.goto(base + '#/itforms');
    await readThree(pg);
    await pg.addScriptTag({ content: AXE });
    const res = await pg.evaluate((tags) => window.axe.run(document.querySelector('.tool-body'), { runOnly: { type: 'tag', values: tags } }), TAGS);
    ok(!res.violations.length, `axe ${scheme}: no WCAG 2.2 A / AA violation ${res.violations.map((v) => `${v.id}: ${v.nodes.slice(0, 2).map((x) => x.target.join(' ')).join(', ')}`).join(' | ')}`);
    await pg.close();
  }

  // ---- phone -----------------------------------------------------------------------------------------------------
  await phoneLayout({ base, page: newPage, devices, ok }, 'itforms', {
    ready: '.drop',
    before: async (ph) => { await ph.locator('input[type=file]').setInputFiles([F16, F26, AIS]); await ph.locator('.it-doc-on').nth(2).waitFor({ timeout: 120000 }); },
    buttons: ['Copy summary', 'Save summary (.txt)'],
  });
};

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
