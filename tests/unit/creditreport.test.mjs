// Credit Report Reader (#194; src/lib/creditreport.ts) — held to:
//   · known answers: bureau detection (all four), score bands, DPD parsing, rupee amounts, dispute reasons, the summary;
//   · the fixture PDF (tests/fixtures/creditreport, scripts/make-creditreport-fixtures.py) extracted with the real PDF
//     Tables engine (MuPDF + textcore), every account / enquiry / flag / total as truth.json says.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const F = (n) => fileURLToPath(new URL(`../fixtures/creditreport/${n}`, import.meta.url));
const TRUTH = JSON.parse(readFileSync(F('truth.json'), 'utf8'));

export default async (t, { load, wasm }) => {
  const C = await load('/src/lib/creditreport.ts');
  const PT = await load('/src/lib/pdftables.ts');
  const { readRules } = await load('/src/lib/pdf2epub.ts');
  const { linesOf } = await load('/src/lib/itforms.ts');
  const { bindTextcore } = await load('/src/wasm/textcore.ts');
  const tc = bindTextcore(await wasm('textcore'));
  const find = (w, n, r, force) => tc.tables(w, n, r, force);
  const mupdf = await import('mupdf');

  // ---- known answers -------------------------------------------------------------------------------------------
  for (const [txt, name, url] of [
    ['TransUnion CIBIL Consumer Credit Information Report', 'TransUnion CIBIL', 'https://www.cibil.com/dispute'],
    ['Experian Credit Report', 'Experian', 'https://www.experian.in/consumer/dispute-resolution'],
    ['EQUIFAX Credit Information Report', 'Equifax', 'https://www.equifax.co.in/personal/products/credit-score-report/credit-dispute'],
    ['CRIF High Mark Credit Report', 'CRIF High Mark', 'https://www.crifhighmark.com/how-to/get-dispute-resolution/'],
    ['Some other report', '', ''],
  ]) {
    const b = C.detectBureau([txt]);
    t.eq(b.name, name, `bureau: “${txt}” → ${name || '(none)'}`);
    t.eq(b.dispute, url, `dispute page for ${name || '(none)'}`);
  }
  t.eq(C.scoreOf(['CIBIL Score: 712']), 712, 'score read');
  t.eq(C.scoreOf(['Experian Score 806 of 900']), 806, 'score read (Experian wording)');
  t.eq(C.scoreOf(['no number here']), null, 'no score → null');
  for (const [s, band] of [[290, 'Poor'], [549, 'Poor'], [550, 'Fair'], [649, 'Fair'], [650, 'Good'], [712, 'Good'], [749, 'Good'], [750, 'Very good'], [799, 'Very good'], [800, 'Excellent'], [900, 'Excellent']])
    t.eq(C.bandOf(s), band, `band(${s}) = ${band}`);
  t.eq(C.bandOf(null), 'No score', 'band(null)');
  for (const [dpd, list, worst] of [
    ['000-000-030-000-000-000', [0, 0, 30, 0, 0, 0], 30],
    ['000-000-000-000-000-000', [0, 0, 0, 0, 0, 0], 0],
    ['XXX-180-150-120-090-060', [null, 180, 150, 120, 90, 60], 'XXX'],
    ['STD-030-STD', [0, 30, 0], 30],
    ['', [], 0],
  ]) {
    const d = C.parseDpd(dpd);
    t.eq(d.list, list, `DPD list: ${dpd || '(empty)'}`);
    t.eq(d.worst, worst, `worst DPD: ${dpd || '(empty)'} → ${worst}`);
  }
  for (const [s, r] of [['2,00,000', 200000], ['₹ 40,00,000', 4000000], ['0', 0], ['—', 0], ['5,000', 5000], ['', 0]])
    t.eq(C.amount(s), r, `amount “${s}” → ${r}`);
  t.eq(C.money(200000), '₹2,00,000', 'money: 2,00,000');
  t.eq(C.money(4000000), '₹40,00,000', 'money: 40,00,000');
  t.eq(C.money(0), '₹0', 'money: 0');
  t.eq(C.worstDpdText('XXX'), 'Written off / not reported', 'worstDpdText XXX');
  t.eq(C.worstDpdText(0), 'On time (0 DPD)', 'worstDpdText 0');
  t.eq(C.worstDpdText(30), '30 days past due', 'worstDpdText 30');

  // closed-but-open detection (a closed date, status still Active) and bad status, on hand-made tables
  const accT = {
    head: ['Lender', 'Type', 'Owner', 'Opened', 'Closed', 'Limit', 'Balance', 'Overdue', 'Status', 'DPD'],
    rows: [['X Bank', 'Auto Loan', 'Individual', '05-07-2019', '20-08-2023', '6,00,000', '0', '0', 'Active', '000-000']],
  };
  const acc = C.accountsFrom(accT);
  t.ok(acc[0].closedButOpen && acc[0].dispute, 'a closed date but status Active → closed-but-open, a dispute candidate');
  const wo = C.accountsFrom({ head: accT.head, rows: [['Y Bank', 'Consumer Loan', 'Individual', '12-09-2021', '', '50,000', '15,000', '15,000', 'Written Off', 'XXX-180']] });
  t.ok(wo[0].badStatus && wo[0].dispute && wo[0].worstDpd === 'XXX', 'Written Off → bad status, dispute, worst XXX');

  // ---- the fixture report --------------------------------------------------------------------------------------
  const doc = mupdf.Document.openDocument(readFileSync(F('creditreport.pdf')), 'application/pdf');
  let lines = [], tables = [];
  for (let i = 0; i < doc.countPages(); i++) {
    const p = doc.loadPage(i), rl = readRules(mupdf, p, doc.asPDF());
    const words = PT.pageWords(p);
    lines = lines.concat(linesOf(words));
    tables = tables.concat(PT.pageTables(words, PT.rulesOf(rl), i, find));
    rl.release();
  }
  const rep = C.read({ lines, tables });

  t.eq(rep.bureau, TRUTH.bureau, `bureau: ${rep.bureau}`);
  t.eq(rep.disputeUrl, 'https://www.cibil.com/dispute', 'CIBIL dispute page');
  t.eq(rep.score, TRUTH.score, `score: ${rep.score}`);
  t.eq(rep.band, TRUTH.band, `band: ${rep.band}`);
  t.eq(rep.reportDate, TRUTH.reportDate, `report date: ${rep.reportDate}`);
  t.eq(rep.name, TRUTH.name, `name: ${rep.name}`);
  t.eq(rep.pan, TRUTH.pan, `PAN: ${rep.pan}`);

  t.eq(rep.accounts.length, TRUTH.accounts.length, `${rep.accounts.length} accounts`);
  for (const want of TRUTH.accounts) {
    const a = rep.accounts.find((x) => x.lender === want.lender);
    t.ok(a, `account present: ${want.lender}`);
    if (!a) continue;
    t.eq(a.type, want.type, `${want.lender}: type ${a.type}`);
    t.eq(a.limit, want.limit, `${want.lender}: limit ${a.limit}`);
    t.eq(a.balance, want.balance, `${want.lender}: balance ${a.balance}`);
    t.eq(a.overdue, want.overdue, `${want.lender}: overdue ${a.overdue}`);
    t.eq(a.status, want.status, `${want.lender}: status ${a.status}`);
    t.eq(a.worstDpd, want.worstDpd, `${want.lender}: worst DPD ${a.worstDpd}`);
    t.eq(a.dispute, want.dispute, `${want.lender}: dispute ${a.dispute}`);
    if (want.closed) t.eq(a.closed, want.closed, `${want.lender}: closed ${a.closed}`);
    if (want.utilisation != null) t.eq(a.utilisation, want.utilisation, `${want.lender}: ${a.utilisation}% used`);
    if (want.highUtil) t.ok(a.highUtil, `${want.lender}: high utilisation`);
  }

  t.eq(rep.totals.accounts, TRUTH.totals.accounts, 'total accounts');
  t.eq(rep.totals.active, TRUTH.totals.active, `active accounts: ${rep.totals.active}`);
  t.eq(rep.totals.overdueTotal, TRUTH.totals.overdueTotal, `overdue total: ${rep.totals.overdueTotal}`);
  t.eq(rep.totals.totalBalance, TRUTH.totals.totalBalance, `total balance: ${rep.totals.totalBalance}`);

  t.eq(rep.enquiries.length, TRUTH.enquiries.length, `${rep.enquiries.length} enquiries`);
  for (const want of TRUTH.enquiries) {
    const e = rep.enquiries.find((x) => x.date === want.date && x.lender === want.lender);
    t.ok(e, `enquiry present: ${want.lender} ${want.date}`);
    if (e) { t.eq(e.amount, want.amount, `${want.lender} enquiry amount`); t.eq(e.recent, want.recent, `${want.lender} enquiry recent=${want.recent}`); }
  }
  t.eq(rep.recentEnquiries, TRUTH.recentEnquiries, `recent enquiries: ${rep.recentEnquiries}`);

  t.eq(rep.flags.overdue.sort(), TRUTH.flags.overdue.sort(), 'flag: overdue lenders');
  t.eq(rep.flags.writtenOffOrSettled.sort(), TRUTH.flags.writtenOffOrSettled.sort(), 'flag: written-off / settled');
  t.eq(rep.flags.highUtilisation.sort(), TRUTH.flags.highUtilisation.sort(), 'flag: high utilisation');
  t.eq(rep.flags.closedButOpen.sort(), TRUTH.flags.closedButOpen.sort(), 'flag: closed but open');
  t.eq(rep.flags.manyRecentEnquiries, TRUTH.flags.manyRecentEnquiries, 'flag: many recent enquiries');

  // the summary names the dispute candidates and the dispute page
  const sum = C.summaryText(rep);
  for (const lender of ['Bajaj Finance', 'ICICI Bank', 'Kotak Mahindra Bank'])
    t.ok(sum.includes(lender), `summary names dispute candidate ${lender}`);
  t.ok(sum.includes('https://www.cibil.com/dispute'), 'summary gives the dispute page');
  t.ok(/do not recognise/i.test(sum), 'summary reminds to dispute unrecognised accounts');
};
