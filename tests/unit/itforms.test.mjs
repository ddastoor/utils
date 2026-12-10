// Form 16 / AIS / 26AS Reader (src/lib/itforms.ts). The three made-up documents (tests/fixtures/itforms,
// scripts/make-itforms-fixtures.py) are extracted with the real PDF Tables engine (MuPDF + textcore) and parsed; every
// field and the reconciliation are held to truth.json. The AIS JSON path and its safe decline are checked too.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const F = (n) => fileURLToPath(new URL(`../fixtures/itforms/${n}`, import.meta.url));
const TRUTH = JSON.parse(readFileSync(F('truth.json'), 'utf8'));

export default async (t, { load, wasm }) => {
  const T = await load('/src/lib/pdftables.ts');
  const { readRules } = await load('/src/lib/pdf2epub.ts');
  const { bindTextcore } = await load('/src/wasm/textcore.ts');
  const tc = bindTextcore(await wasm('textcore'));
  const mupdf = await import('mupdf');
  const find = (w, n, r, force) => tc.tables(w, n, r, force);
  const I = await load('/src/lib/itforms.ts');

  const extract = (name) => {
    const doc = mupdf.Document.openDocument(readFileSync(F(name)), 'application/pdf');
    const lines = [], tables = [];
    for (let i = 0; i < doc.countPages(); i++) {
      const p = doc.loadPage(i), rl = readRules(mupdf, p, doc.asPDF());
      const words = T.pageWords(p), rules = T.rulesOf(rl); rl.release();
      lines.push(...I.linesOf(words));
      tables.push(...T.pageTables(words, rules, i, find));
    }
    return { lines, tables };
  };
  const R = (p) => I.rupees(p);   // paise → "₹…"

  // ---- classify -------------------------------------------------------------------------------------------------
  const x16 = extract('form16.pdf'), x26 = extract('form26as.pdf'), xais = extract('ais.pdf');
  t.eq(I.classify(x16.lines), 'form16', 'classify Form 16');
  t.eq(I.classify(x26.lines), 'form26as', 'classify Form 26AS');
  t.eq(I.classify(xais.lines), 'ais', 'classify AIS');
  t.eq(I.classify(['Some unrelated document', 'with no tax words']), 'unknown', 'classify unknown');
  // linesOf groups words into top-to-bottom lines
  t.eq(I.linesOf([{ text: 'b', box: [50, 10, 60, 18] }, { text: 'a', box: [10, 10, 20, 18] }, { text: 'next', box: [10, 40, 40, 48] }]), ['a b', 'next'], 'linesOf: left-to-right, top-to-bottom');

  // ---- Form 16 --------------------------------------------------------------------------------------------------
  const f16 = I.parseForm16(x16);
  t.eq(f16.ay, TRUTH.ay, `Form 16 AY ${f16.ay}`);
  t.eq(f16.employee.pan, TRUTH.pan, `Form 16 employee PAN ${f16.employee.pan}`);
  t.eq(f16.employer.tan, TRUTH.form16.employer.tan, `Form 16 employer TAN ${f16.employer.tan}`);
  t.ok((f16.employer.name || '').startsWith('Kaveri Software Services'), `Form 16 employer name ${f16.employer.name}`);
  t.eq(R(f16.grossSalary), TRUTH.form16.grossSalary, `gross salary ${R(f16.grossSalary)}`);
  t.eq(R(f16.section10Exempt), TRUTH.form16.section10, `section 10 exempt ${R(f16.section10Exempt)}`);
  t.eq(R(f16.section16), TRUTH.form16.section16, `section 16 ${R(f16.section16)}`);
  t.eq(R(f16.taxableIncome), TRUTH.form16.taxableIncome, `taxable income ${R(f16.taxableIncome)}`);
  t.eq(R(f16.netTaxPayable), TRUTH.form16.netTaxPayable, `net tax payable ${R(f16.netTaxPayable)}`);
  // Chapter VI-A
  const c6 = Object.fromEntries(f16.chapter6a.map((d) => [d.section, R(d.amount)]));
  t.eq(c6['80C'], TRUTH.form16.chapter6a['80C'], `80C ${c6['80C']}`);
  t.eq(c6['80D'], TRUTH.form16.chapter6a['80D'], `80D ${c6['80D']}`);
  t.eq(R(f16.chapter6aTotal), TRUTH.form16.chapter6a.total, `Chapter VI-A total ${R(f16.chapter6aTotal)}`);
  // quarterly TDS
  t.eq(f16.tdsByQuarter.map((q) => q.quarter), ['Q1', 'Q2', 'Q3', 'Q4'], 'four quarters');
  t.eq(f16.tdsByQuarter.map((q) => R(q.tds)), TRUTH.form16.tdsByQuarter, 'TDS by quarter');
  t.eq(R(f16.tdsTotal), TRUTH.form16.tdsTotal, `TDS total ${R(f16.tdsTotal)}`);

  // ---- Form 26AS ------------------------------------------------------------------------------------------------
  const f26 = I.parse26AS(x26);
  t.eq(f26.assessee.pan, TRUTH.pan, `26AS PAN ${f26.assessee.pan}`);
  t.eq(f26.deductors.length, 2, `26AS: two deductors (${f26.deductors.length})`);
  for (let i = 0; i < 2; i++) {
    const d = f26.deductors[i], w = TRUTH.form26as.deductors[i];
    t.ok((d.name || '').includes(w.name.split(' ')[0]), `26AS deductor ${i} name ${d.name}`);
    t.eq(d.tan, w.tan, `26AS deductor ${i} TAN ${d.tan}`);
    t.eq(d.section, w.section, `26AS deductor ${i} section ${d.section}`);
    t.eq(R(d.paid), w.paid, `26AS deductor ${i} paid ${R(d.paid)}`);
    t.eq(R(d.tds), w.tds, `26AS deductor ${i} TDS ${R(d.tds)}`);
  }
  t.eq(R(f26.totalTds), TRUTH.form26as.totalTds, `26AS total TDS ${R(f26.totalTds)}`);

  // ---- AIS (PDF) ------------------------------------------------------------------------------------------------
  const ais = I.parseAIS(xais);
  t.eq(ais.pan, TRUTH.pan, `AIS PAN ${ais.pan}`);
  t.eq(ais.tds.length, 2, `AIS: two TDS rows (${ais.tds.length})`);
  const aisTds = Object.fromEntries(ais.tds.map((x) => [x.id, R(x.amount)]));
  t.eq(aisTds[TRUTH.form16.employer.tan], TRUTH.ais.tds[TRUTH.form16.employer.tan], 'AIS salary TDS by employer TAN');
  t.eq(R(ais.interest), TRUTH.ais.interest, `AIS interest ${R(ais.interest)}`);
  t.eq(R(ais.dividend), TRUTH.ais.dividend, `AIS dividend ${R(ais.dividend)}`);

  // ---- AIS (JSON): the known shape, and the safe decline --------------------------------------------------------
  const aisJ = I.parseAISJson(JSON.parse(readFileSync(F('ais.json'), 'utf8')));
  t.ok(aisJ && aisJ.fromJson, 'AIS JSON parsed');
  t.eq(R(aisJ.interest), TRUTH.ais.interest, `AIS JSON interest ${R(aisJ.interest)}`);
  t.eq(R(aisJ.dividend), TRUTH.ais.dividend, `AIS JSON dividend ${R(aisJ.dividend)}`);
  t.eq(aisJ.tds.length, 2, 'AIS JSON: two TDS rows');
  t.eq(I.parseAISJson({ foo: 1 }), null, 'AIS JSON safe decline: unknown object');
  t.eq(I.parseAISJson({ PartB: { information: [{ nope: 1 }] } }), null, 'AIS JSON safe decline: items without amount/category');
  t.eq(I.parseAISJson('not json'), null, 'AIS JSON safe decline: not an object');

  // ---- reconcile ------------------------------------------------------------------------------------------------
  const rec = I.reconcile({ form16: f16, f26, ais });
  t.eq(rec.salaryTds.matches, TRUTH.reconcile.salaryTdsMatches, 'salary TDS matches Form 16 vs 26AS');
  t.eq(rec.extraDeductors.length, 1, `one extra deductor (${rec.extraDeductors.length})`);
  t.eq(rec.extraDeductors[0].tan, TRUTH.reconcile.extraDeductors[0].tan, 'extra deductor is the bank (TAN)');
  t.eq(R(rec.extraDeductors[0].tds), TRUTH.reconcile.extraDeductors[0].tds, 'extra deductor TDS');
  t.eq(rec.incomeToDeclare.map((o) => R(o.amount)).sort(), TRUTH.reconcile.incomeToDeclare.map((o) => o.amount).sort(), 'income to declare: interest + dividend');
  t.ok(rec.mismatches.some((m) => m.kind === 'salary-tds' && /agrees/.test(m.text)), 'a "salary TDS agrees" note');
  t.ok(rec.mismatches.some((m) => m.kind === 'extra-deductor' && /State Bank/.test(m.text)), 'a note about the bank TDS');
  t.ok(rec.mismatches.some((m) => m.kind === 'income-to-declare' && /interest/i.test(m.text)), 'a note to declare interest');

  // a mismatch is flagged when the numbers disagree
  const f16b = { ...f16, tdsTotal: f16.tdsTotal - 100 };
  const recB = I.reconcile({ form16: f16b, f26 });
  t.eq(recB.salaryTds.matches, false, 'salary TDS mismatch flagged when Form 16 ≠ 26AS');
  t.ok(recB.mismatches.some((m) => m.kind === 'salary-tds' && /differs|check which/.test(m.text)), 'a mismatch note when they differ');
};
