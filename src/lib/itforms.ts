// Form 16 / AIS / 26AS Reader (potentials #191): the three income-tax documents a salaried taxpayer gathers before
// filing → the salary and deductions from Form 16, the TDS by quarter and by deductor across all three, and where they
// disagree (TDS in Form 16 missing from 26AS; a deductor or income in 26AS / AIS that Form 16 does not cover — e.g. bank
// interest) — to put right before filing. No tax is worked out. No DOM here: the tab extracts each page's text lines and
// ruled tables with the PDF Tables engine (MuPDF + textcore) and passes them in; this reads the fields, reconciles, and
// is pure. The reading is string parsing over the extracted cells — TS glue (the §7 compute rule, like statement.ts, from
// which it re-uses paise / rupees / cellDate); every engine the tab feeds it is already WebAssembly. Amounts are integer
// paise so the sums are exact. All processing is on the device; the documents never leave it.
import { paise, rupees, cellDate } from './statement';
export { paise, rupees, cellDate };

export type DocKind = 'form16' | 'form26as' | 'ais' | 'unknown';

/** one row of a ruled table, cells as printed */
export interface Table { head: string[]; rows: string[][] }
/** what the tab extracts from a document's pages and passes in: the free-text lines (top to bottom) and the ruled tables */
export interface Extracted { lines: string[]; tables: Table[] }

export interface Deduction { section: string; amount: number }
export interface QuarterTds { quarter: string; paid: number; tds: number; deposited: number }

export interface Form16 {
  ay: string | null;
  employee: { name: string | null; pan: string | null };
  employer: { name: string | null; pan: string | null; tan: string | null };
  period: { from: string | null; to: string | null };
  salary17_1: number; perquisites: number; profits: number; grossSalary: number;
  section10Exempt: number; section16: number;
  salaryChargeable: number; otherIncome: number; grossTotalIncome: number;
  chapter6a: Deduction[]; chapter6aTotal: number;
  taxableIncome: number;
  taxPayable: number; netTaxPayable: number;
  tdsByQuarter: QuarterTds[]; tdsTotal: number;
}

export interface Deductor26AS { name: string | null; tan: string | null; section: string; paid: number; tds: number; deposited: number }
export interface Form26AS { assessee: { name: string | null; pan: string | null }; ay: string | null; deductors: Deductor26AS[]; totalTds: number }

export interface AisTds { source: string | null; id: string | null; section: string; amount: number }
export interface AisIncome { category: string; source: string | null; id: string | null; amount: number }
export interface AIS {
  pan: string | null; name: string | null; fromJson: boolean;
  tds: AisTds[];
  interest: number; dividend: number; salary: number;
  other: AisIncome[];
}

export interface Mismatch { kind: 'salary-tds' | 'extra-deductor' | 'income-to-declare' | 'note'; text: string; amount?: number }
export interface Reconcile {
  salaryTds: { form16: number | null; in26AS: number | null; matches: boolean | null };
  extraDeductors: Deductor26AS[];        // in 26AS / AIS, not the Form 16 employer
  incomeToDeclare: AisIncome[];          // AIS income beyond salary (interest, dividend, …)
  totalTdsAllSources: number;
  mismatches: Mismatch[];
}

// ---- small helpers ------------------------------------------------------------------------------------------------

const PAN = /\b([A-Z]{5}\d{4}[A-Z])\b/;
const TAN = /\b([A-Z]{4}\d{5}[A-Z])\b/;
const amt = (s: string | undefined): number => (s == null ? 0 : paise(s) ?? 0);
const norm = (s: string) => s.replace(/\s+/g, ' ').trim();

/** Group extracted words into text lines, top to bottom, left to right. The tab builds this from pageWords; a word is
 *  `{ text, box: [x0, y0, x1, y1] }`. */
export function linesOf(words: Array<{ text: string; box: number[] }>): string[] {
  const rows = new Map<number, Array<{ text: string; box: number[] }>>();
  for (const w of words) { const k = Math.round(w.box[1] / 3); const a = rows.get(k); if (a) a.push(w); else rows.set(k, [w]); }
  return [...rows.entries()].sort((a, b) => a[0] - b[0]).map(([, ws]) => norm(ws.sort((a, b) => a.box[0] - b.box[0]).map((w) => w.text).join(' ')));
}

/** Which of the three documents this is, from its text. */
export function classify(lines: string[]): DocKind {
  const t = lines.join('\n');
  if (/form\s*no\.?\s*16\b|part\s*b\s*\(annexure\)|certificate under section 203/i.test(t)) return 'form16';
  if (/form\s*26as|annual tax statement|details of tax deducted at source/i.test(t)) return 'form26as';
  if (/annual information statement|\bais\b/i.test(t)) return 'ais';
  return 'unknown';
}

// the 2-column (label, amount) table of Form 16 Part B — find a row whose label matches, read its amount
function labelled(tables: Table[], re: RegExp): number | null {
  for (const tb of tables) for (const r of tb.rows) {
    if (r.length >= 2 && re.test(r[0])) { const p = paise(r[r.length - 1]); if (p != null) return p; }
  }
  return null;
}
function lineAmount(lines: string[], re: RegExp): number | null {
  for (const ln of lines) { const m = re.exec(ln); if (m) { const p = paise(ln.slice(m.index + m[0].length)); if (p != null) return p; } }
  return null;
}

// ---- Form 16 ------------------------------------------------------------------------------------------------------

export function parseForm16(x: Extracted): Form16 {
  const { lines, tables } = x;
  const text = lines.join('\n');
  const find = (re: RegExp) => { const m = re.exec(text); return m ? m[1].trim() : null; };

  // the label→amount lookup works over the Part B table rows, falling back to the lines
  const at = (re: RegExp): number => labelled(tables, re) ?? lineAmount(lines, re) ?? 0;

  const salary17_1 = at(/section 17\(1\)/i);
  const perquisites = at(/section 17\(2\)/i);
  const profits = at(/section 17\(3\)/i);
  const grossSalary = at(/^\(d\) total$/i) || (salary17_1 + perquisites + profits);
  const section10Exempt = at(/(total amount of exemption claimed under section 10|exempt(ion)? under section 10[^0-9]*$)/i)
    || at(/total.*section 10/i);
  // section 16: a total if printed, else the sum of the sub-rows
  const s16a = at(/16\(ia\)/i), s16ii = at(/16\(ii\)(?!i)/i), s16iii = at(/16\(iii\)/i);
  const section16 = (s16a + s16ii + s16iii) || at(/deductions under section 16/i);
  const salaryChargeable = at(/income chargeable under the head/i);
  const otherIncome = at(/any other income reported/i);
  const grossTotalIncome = at(/gross total income/i);
  const chapter6aTotal = at(/aggregate of deductible amount under chapter vi-?a/i);
  const taxableIncome = at(/total taxable income/i);
  const taxPayable = at(/^tax payable/i) || at(/tax payable \(including/i);
  const netTaxPayable = at(/net tax payable/i) || taxPayable;

  // Chapter VI-A: the labelled rows that name an 80-section with a positive amount (not the aggregate line)
  const chapter6a: Deduction[] = [];
  for (const tb of tables) for (const r of tb.rows) {
    if (r.length < 2) continue;
    const m = /section\s*(80[A-Z]{1,4}(?:\([0-9a-z]+\))?)/i.exec(r[0]);
    if (m && !/aggregate/i.test(r[0])) { const p = paise(r[r.length - 1]); if (p != null && p !== 0) chapter6a.push({ section: m[1].toUpperCase(), amount: p }); }
  }

  // the quarterly TDS table (rows whose first cell is Q1…Q4), + its Total row
  const tdsByQuarter: QuarterTds[] = [];
  let tdsTotal = 0;
  for (const tb of tables) {
    const qRows = tb.rows.filter((r) => /^q[1-4]$/i.test((r[0] || '').trim()));
    if (!qRows.length) continue;
    for (const r of qRows) tdsByQuarter.push({ quarter: r[0].toUpperCase(), paid: amt(r[r.length - 3]), tds: amt(r[r.length - 2]), deposited: amt(r[r.length - 1]) });
    const tot = tb.rows.find((r) => /^total$/i.test((r[0] || '').trim()));
    tdsTotal = tot ? amt(tot[tot.length - 2]) : tdsByQuarter.reduce((s, q) => s + q.tds, 0);
    break;
  }
  if (!tdsByQuarter.length) tdsTotal = at(/amount of tax deducted/i);

  return {
    ay: find(/assessment year[:\s]+(\d{4}-\d{2,4})/i),
    employee: { name: find(/name and address of the employee[^:]*:\s*([^,\n]+)/i), pan: (text.match(/pan of the employee[:\s]+/i) ? find(/pan of the employee[:\s]+([A-Z]{5}\d{4}[A-Z])/i) : find(PAN)) },
    employer: {
      name: find(/name and address of the employer[^:]*:\s*([^,\n]+)/i),
      pan: find(/pan of the deductor[:\s]+([A-Z]{5}\d{4}[A-Z])/i),
      tan: find(/tan of the deductor[:\s]+([A-Z]{4}\d{5}[A-Z])/i),
    },
    period: { from: find(/from\s*(\d{2}-[A-Za-z]{3}-\d{4})/i), to: find(/to\s*(\d{2}-[A-Za-z]{3}-\d{4})/i) },
    salary17_1, perquisites, profits, grossSalary,
    section10Exempt, section16,
    salaryChargeable, otherIncome, grossTotalIncome,
    chapter6a, chapter6aTotal: chapter6aTotal || chapter6a.reduce((s, d) => s + d.amount, 0),
    taxableIncome, taxPayable, netTaxPayable,
    tdsByQuarter, tdsTotal,
  };
}

// ---- Form 26AS ----------------------------------------------------------------------------------------------------

const SECTION = /^\d{3}[A-Z]{0,2}$/;

function isTdsTable(tb: Table): boolean {
  if (/tax deducted|tds deposited|amount paid/i.test(tb.head.join(' '))) return true;
  return tb.rows.some((r) => r.some((c) => SECTION.test((c || '').trim())));
}
function totalsOf(tb: Table): { paid: number; tds: number; deposited: number } {
  const tot = tb.rows.find((r) => r.some((c) => /^total$/i.test((c || '').trim())));
  if (tot) return { paid: amt(tot[tot.length - 3]), tds: amt(tot[tot.length - 2]), deposited: amt(tot[tot.length - 1]) };
  let paid = 0, tds = 0, deposited = 0;
  for (const r of tb.rows) { if (!r.some((c) => SECTION.test((c || '').trim()))) continue; paid += amt(r[r.length - 3]); tds += amt(r[r.length - 2]); deposited += amt(r[r.length - 1]); }
  return { paid, tds, deposited };
}
function sectionOf(tb: Table): string {
  for (const r of tb.rows) for (const c of r) { const s = (c || '').trim(); if (SECTION.test(s)) return s; }
  return '';
}

export function parse26AS(x: Extracted): Form26AS {
  const { lines, tables } = x;
  const text = lines.join('\n');
  const find = (re: RegExp) => { const m = re.exec(text); return m ? m[1].trim() : null; };
  // the deductor name/TAN lines, top to bottom
  const heads: Array<{ name: string; tan: string }> = [];
  for (const ln of lines) {
    const m = /name of deductor[:\s]+(.*?)\s+tan of deductor[:\s]+([A-Z]{4}\d{5}[A-Z])/i.exec(ln);
    if (m) heads.push({ name: norm(m[1]), tan: m[2] });
  }
  const tdsTables = tables.filter(isTdsTable);
  const deductors: Deductor26AS[] = [];
  tdsTables.forEach((tb, i) => {
    const h = heads[i];
    const { paid, tds, deposited } = totalsOf(tb);
    deductors.push({ name: h ? h.name : null, tan: h ? h.tan : null, section: sectionOf(tb), paid, tds, deposited });
  });
  return {
    assessee: { name: find(/name of assessee[:\s]+([^\n]+?)(?:\s{2,}|$)/i), pan: find(/permanent account number \(pan\)[:\s]+([A-Z]{5}\d{4}[A-Z])/i) || find(PAN) },
    ay: find(/assessment year[:\s]+(\d{4}-\d{2,4})/i),
    deductors,
    totalTds: deductors.reduce((s, d) => s + d.tds, 0),
  };
}

// ---- AIS (PDF table) ----------------------------------------------------------------------------------------------

export function parseAIS(x: Extracted): AIS {
  const { lines, tables } = x;
  const text = lines.join('\n');
  const find = (re: RegExp) => { const m = re.exec(text); return m ? m[1].trim() : null; };
  const out: AIS = { pan: find(/\bpan[:\s]+([A-Z]{5}\d{4}[A-Z])/i) || find(PAN), name: find(/\bname[:\s]+([^\n]+?)(?:\s+masked|\s{2,}|$)/i), fromJson: false, tds: [], interest: 0, dividend: 0, salary: 0, other: [] };
  // the Part B table: Category | Source | TAN/PAN | Amount
  for (const tb of tables) {
    const hasAmount = /amount/i.test(tb.head.join(' ')) || tb.rows.some((r) => paise(r[r.length - 1]) != null);
    if (!hasAmount) continue;
    for (const r of tb.rows) {
      if (r.length < 2) continue;
      const cat = norm(r[0]); const a = paise(r[r.length - 1]); if (!cat || a == null) continue;
      const id = r.length >= 4 ? (TAN.exec(r[r.length - 2])?.[1] || PAN.exec(r[r.length - 2])?.[1] || norm(r[r.length - 2])) : null;
      const source = r.length >= 3 ? norm(r[1]) : null;
      addAisRow(out, cat, source, id, a);
    }
  }
  return out;
}

function addAisRow(out: AIS, category: string, source: string | null, id: string | null, amount: number) {
  if (/tds|tcs|tax deducted|tax collected/i.test(category)) { const sec = /section\s*(\d{3}[A-Z]{0,2})/i.exec(category)?.[1] || ''; out.tds.push({ source, id, section: sec, amount }); return; }
  if (/interest/i.test(category)) { out.interest += amount; out.other.push({ category: 'Interest from deposit', source, id, amount }); return; }
  if (/dividend/i.test(category)) { out.dividend += amount; out.other.push({ category: 'Dividend', source, id, amount }); return; }
  if (/^salary/i.test(category)) { out.salary += amount; return; }
  out.other.push({ category, source, id, amount });
}

// ---- AIS (JSON) — best-effort, safe decline -----------------------------------------------------------------------

/** Read the AIS JSON the compliance portal's offline utility consumes. Its exact key schema is not publicly documented,
 *  so this reads the shape our tooling knows and **returns null** for anything it does not recognise — never a silent
 *  mis-read (the tab then tells the user to use the AIS PDF). */
export function parseAISJson(obj: unknown): AIS | null {
  if (!obj || typeof obj !== 'object') return null;
  const o = obj as Record<string, any>;
  const partB = o.PartB ?? o.partB ?? o.part_b;
  const info: any[] | null = Array.isArray(partB?.information) ? partB.information
    : Array.isArray(o.information) ? o.information : null;
  if (!info || !info.length) return null;
  // every item must look like an AIS information row (a category/description and an amount)
  const ok = info.every((it) => it && typeof it === 'object' && ('amount' in it || 'value' in it) && ('category' in it || 'description' in it || 'informationCategory' in it));
  if (!ok) return null;
  const partA = o.PartA ?? o.partA ?? o.part_a ?? {};
  const out: AIS = { pan: partA.pan ?? partA.PAN ?? o.pan ?? null, name: partA.name ?? partA.Name ?? o.name ?? null, fromJson: true, tds: [], interest: 0, dividend: 0, salary: 0, other: [] };
  for (const it of info) {
    const category = String(it.category ?? it.informationCategory ?? '');
    const description = String(it.description ?? '');
    const section = String(it.section ?? '').match(/\d{3}[A-Z]{0,2}/)?.[0] || '';
    const source = it.source ?? it.informationSource ?? it.deductor ?? null;
    const id = it.sourceId ?? it.tan ?? it.TAN ?? it.pan ?? null;
    const S = (v: unknown) => (v == null ? null : String(v));
    const amount = toPaise(it.amount ?? it.value);
    const tax = toPaise(it.taxDeducted ?? it.tdsAmount ?? it.tds ?? 0);
    // the tax deducted (or a bare TDS/TCS line) is a TDS entry; an AIS TDS row still carries its gross income in `amount`
    if (tax > 0 || /tds|tcs|tax deducted|tax collected/i.test(category)) out.tds.push({ source: S(source), id: S(id), section, amount: tax || amount });
    if (!amount) continue;
    // the gross amount is income — classify it by what it is (description, then section, then category), never by the
    // "TDS" wrapper a §194A interest row wears in the JSON
    const income = /interest/i.test(description) || section === '194A' || section === '193' ? 'Interest'
      : /dividend/i.test(description) || section === '194' ? 'Dividend'
      : /salary/i.test(description) || /salary/i.test(category) || section === '192' ? 'Salary'
      : /tds|tcs|tax deducted|tax collected/i.test(category) ? '' // a TDS row with no income clue → leave the income out
      : /interest/i.test(category) ? 'Interest'
      : /dividend/i.test(category) ? 'Dividend'
      : (category || description);
    if (income === 'Interest') { out.interest += amount; out.other.push({ category: 'Interest from deposit', source: S(source), id: S(id), amount }); }
    else if (income === 'Dividend') { out.dividend += amount; out.other.push({ category: 'Dividend', source: S(source), id: S(id), amount }); }
    else if (income === 'Salary') { out.salary += amount; }
    else if (income) out.other.push({ category: income, source: S(source), id: S(id), amount });
  }
  return out;
}
function toPaise(v: unknown): number {
  if (typeof v === 'number' && Number.isFinite(v)) return Math.round(v * 100);
  if (typeof v === 'string') return paise(v) ?? 0;
  return 0;
}

// ---- reconcile ----------------------------------------------------------------------------------------------------

export function reconcile(docs: { form16?: Form16; f26?: Form26AS; ais?: AIS }): Reconcile {
  const { form16, f26, ais } = docs;
  const mismatches: Mismatch[] = [];
  const empTan = form16?.employer.tan || null;

  // salary TDS: Form 16 total vs the matching employer block in 26AS
  let in26AS: number | null = null;
  if (f26 && empTan) { const d = f26.deductors.find((x) => x.tan === empTan); in26AS = d ? d.tds : null; }
  const f16Tds = form16 ? form16.tdsTotal : null;
  let matches: boolean | null = null;
  if (f16Tds != null && in26AS != null) {
    matches = f16Tds === in26AS;
    if (matches) mismatches.push({ kind: 'salary-tds', text: `Salary TDS agrees: Form 16 and Form 26AS both show ${rupees(f16Tds)} deducted by ${form16!.employer.name || 'your employer'}.` });
    else mismatches.push({ kind: 'salary-tds', text: `Salary TDS differs: Form 16 shows ${rupees(f16Tds)} but Form 26AS shows ${rupees(in26AS)} for ${form16!.employer.name || 'your employer'} — check which is right before filing.`, amount: Math.abs(f16Tds - in26AS) });
  } else if (f16Tds != null && f26 && empTan && !f26.deductors.some((x) => x.tan === empTan)) {
    mismatches.push({ kind: 'salary-tds', text: `Form 16 shows ${rupees(f16Tds)} TDS by ${form16!.employer.name || 'your employer'} (TAN ${empTan}), but no such deductor is in Form 26AS — the TDS may not have reached the tax department.`, amount: f16Tds });
  }

  // deductors in 26AS that are not the Form 16 employer (income Form 16 does not cover)
  const extraDeductors: Deductor26AS[] = [];
  if (f26) for (const d of f26.deductors) {
    if (empTan && d.tan === empTan) continue;
    if (form16 && d.section === '192') continue;            // another salary block is still salary
    extraDeductors.push(d);
    mismatches.push({ kind: 'extra-deductor', text: `${d.name || 'A deductor'}${d.tan ? ` (TAN ${d.tan})` : ''} deducted ${rupees(d.tds)} TDS${d.section ? ` under section ${d.section}` : ''} that is not in your Form 16 — the income behind it may need to be declared.`, amount: d.tds });
  }
  // a deductor the AIS shows but 26AS / Form 16 do not (rare, but surface it)
  if (ais) for (const t of ais.tds) {
    if (empTan && t.id === empTan) continue;
    if (f26 && f26.deductors.some((d) => d.tan && t.id && d.tan === t.id)) continue;
    extraDeductors.push({ name: t.source, tan: t.id, section: t.section, paid: 0, tds: t.amount, deposited: t.amount });
    mismatches.push({ kind: 'extra-deductor', text: `AIS shows ${t.source || 'a source'}${t.id ? ` (${t.id})` : ''} deducted ${rupees(t.amount)} TDS that is not in your Form 16.`, amount: t.amount });
  }

  // income the AIS reports beyond salary — declare it
  const incomeToDeclare: AisIncome[] = [];
  if (ais) {
    for (const o of ais.other) { incomeToDeclare.push(o); mismatches.push({ kind: 'income-to-declare', text: `AIS reports ${o.category.toLowerCase()} of ${rupees(o.amount)}${o.source ? ` from ${o.source}` : ''} — Form 16 only covers your salary, so declare this in your return.`, amount: o.amount }); }
  }

  const totalTdsAllSources = (f26 ? f26.totalTds : 0) || (f16Tds || 0) + extraDeductors.reduce((s, d) => s + d.tds, 0);
  if (!mismatches.length) mismatches.push({ kind: 'note', text: 'Nothing to flag from the documents provided.' });
  return { salaryTds: { form16: f16Tds, in26AS, matches }, extraDeductors, incomeToDeclare, totalTdsAllSources, mismatches };
}
