// EPF Passbook Reader (potentials #192): an EPFO member passbook's rows → each wage month's employee, employer and
// pension (EPS) shares, the interest credited each financial year, the months with no contribution or one credited
// late, the running balance over the years, and the totals. No DOM here: the PDF is read in the tab (the PDF Tables
// engine, MuPDF + textcore), Excel / CSV by sheet.wasm; this takes the extracted { head, rows } (cells as printed) and
// the analysis is pure. Column mapping and the classifying of EPFO's own particulars are string parsing — TS glue (the
// compute rule, §3a; like statement.ts, visitcard.ts), while every engine the tab feeds it is already WebAssembly.
// Amounts are integer paise so the sums are exact.
import { paise, rupees, cellDate } from './statement';
export { paise, rupees, cellDate };

export type EpfType = 'contribution' | 'interest' | 'opening' | 'transfer' | 'withdrawal' | 'vpf' | 'other';

export interface EpfRow {
  /** 0-based row in the source table */
  row: number;
  /** the wage month this row is for, YYYY-MM, from its own column or the particulars; null when none */
  wageMonth: string | null;
  /** the transaction / credit date, ISO YYYY-MM-DD; null when the passbook gives none */
  date: string | null;
  type: EpfType;
  /** the transaction type / particulars exactly as printed */
  particulars: string;
  /** employee share, signed paise — a deposit is positive, a withdrawal negative */
  ee: number;
  /** employer share (the PF part, i.e. 12 % less the pension slice) */
  er: number;
  /** pension share (EPS) */
  eps: number;
}

export interface EpfCol {
  wageMonth: number;      // -1 → taken from the particulars
  date: number;           // -1 → none
  text: number;           // particulars / transaction type
  // each share is a single signed column (…Wd = -1) or a deposit/withdrawal pair
  eeDep: number; eeWd: number;
  erDep: number; erWd: number;
  epsDep: number; epsWd: number;
  how: string;
}

export interface MonthRow { month: string; ee: number; er: number; eps: number; total: number; date: string | null; }
export interface YearRow { fy: string; ee: number; er: number; eps: number; interest: number; closing: number; }
export interface LateRow { month: string; date: string; days: number; }
export interface BalancePoint { date: string; pf: number; pension: number; }

export interface EpfAnalysis {
  rows: EpfRow[];
  /** contributions (and VPF) by wage month, earliest first */
  byMonth: MonthRow[];
  /** per financial year (Apr–Mar): contributions, the interest credited, the PF closing balance */
  byYear: YearRow[];
  /** the interest credited each financial year (its "upto 31/03/YYYY" row) */
  yearlyInterest: Array<{ fy: string; amount: number; date: string | null }>;
  /** wage months in the range [first, last] with no contribution */
  missing: string[];
  /** contributions credited well after the wage month (more than ~2 months after they were due) */
  late: LateRow[];
  /** the running PF and pension balance after each dated row, in order */
  balance: BalancePoint[];
  totalEE: number; totalER: number; totalEPS: number; totalInterest: number;
  /** EE + ER + EPS of the contribution / VPF rows */
  totalContribution: number;
  /** total money withdrawn (a positive number) */
  withdrawals: number;
  /** the PF corpus: EE + ER contributions + interest − withdrawals (what the opening balance seeds) */
  pfBalance: number;
  /** the pension (EPS) balance: EPS deposits − withdrawals */
  pensionBalance: number;
  /** how many wage months have a contribution */
  months: number;
  /** the wage-month range */
  from: string | null; to: string | null;
  /** rows that could not be read, with why */
  problems: string[];
}

// ---- wage months --------------------------------------------------------------------------------------------------

const MON3: Record<string, number> = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };

/** Read an EPFO wage-month cell → YYYY-MM, or null. Takes "Mar-2021", "Mar 2021", "March2021", "03/2021", "03-2021",
 *  "2021-03", "032021" (MMYYYY) and "202103" (YYYYMM). */
export function wageMonthOf(raw: string): string | null {
  if (raw == null) return null;
  const s = String(raw).trim();
  if (!s) return null;
  let m = /^([A-Za-z]{3,9})[-/ ]?(\d{4})$/.exec(s);                 // Mar-2021 / Mar 2021 / March2021
  if (m && MON3[m[1].slice(0, 3).toLowerCase()]) return `${m[2]}-${String(MON3[m[1].slice(0, 3).toLowerCase()]).padStart(2, '0')}`;
  m = /^(\d{1,2})[-/ ](\d{4})$/.exec(s);                            // 03/2021 / 03-2021 / 3 2021
  if (m && +m[1] >= 1 && +m[1] <= 12) return `${m[2]}-${String(+m[1]).padStart(2, '0')}`;
  m = /^(\d{4})[-/](\d{1,2})$/.exec(s);                             // 2021-03
  if (m && +m[2] >= 1 && +m[2] <= 12) return `${m[1]}-${String(+m[2]).padStart(2, '0')}`;
  m = /^(\d{6})$/.exec(s);                                          // 032021 (MMYYYY) or 202103 (YYYYMM)
  if (m) {
    const a = +s.slice(0, 2), b = +s.slice(0, 4);
    if (a >= 1 && a <= 12) return `${s.slice(2)}-${s.slice(0, 2)}`;          // MMYYYY
    if (b >= 1900 && b <= 2100 && +s.slice(4) >= 1 && +s.slice(4) <= 12) return `${s.slice(0, 4)}-${s.slice(4)}`; // YYYYMM
  }
  return null;
}

/** A wage month named inside the particulars, e.g. "Cont. For Due-Month 032021" / "due month 03/2021" / "Mar-2021". */
export function wageInParticulars(text: string): string | null {
  const m = /due[-\s]?month[:\s]*([A-Za-z]{3,9}[-/ ]?\d{4}|\d{1,2}[-/]\d{4}|\d{6}|\d{4}[-/]\d{1,2})/i.exec(text || '');
  return m ? wageMonthOf(m[1]) : null;
}

// ---- classifying a row --------------------------------------------------------------------------------------------

/** What an EPFO passbook row is, from its particulars. Interest is tested first (an "By Int. CR" row holds "CR" too).
 *  The direction of the money comes from the signed amounts, not from this. */
export function classify(text: string): EpfType {
  const t = (text || '').toLowerCase();
  if (/\bint\b|\binterest\b|int\.?\s*(updated|upto|up to|as on|credit)/.test(t)) return 'interest';
  if (/withdraw|final settlement|\bform\s*(19|10-?c|31|51)\b|claim|settled|advance|pmgky|covid|debit\b/.test(t)) return 'withdrawal';
  if (/transfer|annexure\s*k|tran-?in|trf\s*in/.test(t)) return 'transfer';
  if (/\bvpf\b|voluntary/.test(t)) return 'vpf';
  if (/\bo\.?b\.?\b|opening balance|balance b\/?f|brought forward|^ob /.test(t)) return 'opening';
  if (/cont|contribution|due.?month|\bcr\b/.test(t)) return 'contribution';
  return 'other';
}

const TOTAL = /\btotal\b|grand total|total of contribution|closing balance|^closing\b/i;

// ---- column mapping -----------------------------------------------------------------------------------------------

const HE = {
  wage: /wage\s*month|wages?\s*month|^month$|w\.?\s*month/i,
  date: /transaction\s*date|date of (credit|transaction|debit)|approved\s*on|posted|^date$|credit\s*date|^dt$/i,
  text: /particular|transaction\s*type|^type$|description|narration|nature|remark/i,
  ee: /employee|member(?!\s*id)|^ee\b|\bee\s*(share|amount|contribution)|emp(?!loyer)/i,
  er: /employer|^er\b|\ber\s*(share|amount|contribution)/i,
  eps: /pension|\beps\b|p\.?\s*share/i,
  dep: /deposit|credit|^cr\b|paid in|in\b/i,
  wd: /withdraw|debit|^dr\b|paid out|out\b/i,
};

/** Decide which column is which from the header, with a content-based fallback. EPFO passbooks put the three shares
 *  (employee, employer, pension) in that order; some split each into a deposit and a withdrawal column (6 money
 *  columns), most give one signed amount per share (3). */
export function mapColumns(head: string[], rows: string[][]): EpfCol {
  const w = Math.max(head.length, ...rows.map((r) => r.length), 1);
  const col: EpfCol = { wageMonth: -1, date: -1, text: -1, eeDep: -1, eeWd: -1, erDep: -1, erWd: -1, epsDep: -1, epsWd: -1, how: '' };
  const H: string[] = []; for (let i = 0; i < w; i++) H[i] = (head[i] || '').trim();
  const hasHeader = H.some((h) => /wage|month|particular|transaction|employee|employer|pension|deposit|withdraw|\bee\b|\ber\b|\beps\b/i.test(h));

  const sample = rows.slice(0, Math.min(rows.length, 80));
  const score = { wage: new Array(w).fill(0), date: new Array(w).fill(0), amt: new Array(w).fill(0), text: new Array(w).fill(0) };
  for (const r of sample) for (let i = 0; i < w; i++) {
    const c = (r[i] || '').trim(); if (!c) continue;
    if (wageMonthOf(c)) score.wage[i]++;
    if (cellDate(c)) score.date[i]++;
    if (paise(c) != null && /\d/.test(c)) score.amt[i]++;
    if (/[a-z]{3,}/i.test(c)) score.text[i] += c.length;
  }
  const taken = new Set<number>();
  if (hasHeader) {
    H.forEach((h, i) => {
      if (!h) return;
      if (col.wageMonth < 0 && HE.wage.test(h)) { col.wageMonth = i; taken.add(i); }
      else if (col.date < 0 && HE.date.test(h) && !HE.wage.test(h)) { col.date = i; taken.add(i); }
      else if (col.text < 0 && HE.text.test(h)) { col.text = i; taken.add(i); }
    });
    col.how = 'the columns named in the header';
  }
  const best = (s: number[]) => { let bi = -1, bv = 0; for (let i = 0; i < w; i++) if (!taken.has(i) && s[i] > bv) { bv = s[i]; bi = i; } return bi; };
  const need = Math.max(1, Math.floor(sample.length * 0.3));
  if (col.wageMonth < 0) { const b = best(score.wage); if (b >= 0 && score.wage[b] >= need) { col.wageMonth = b; taken.add(b); } }
  if (col.date < 0) { const b = best(score.date); if (b >= 0 && score.date[b] >= need) { col.date = b; taken.add(b); } }
  if (col.text < 0) { const b = best(score.text); if (b >= 0) { col.text = b; taken.add(b); } }

  // the money columns: numeric columns not yet taken, left to right
  const money: number[] = [];
  for (let i = 0; i < w; i++) if (!taken.has(i) && score.amt[i] >= need) money.push(i);
  assignShares(col, money, H);
  if (!col.how) col.how = 'the columns read from their contents';
  return col;
}

function assignShares(col: EpfCol, money: number[], H: string[]) {
  const lab = (i: number) => H[i] || '';
  const eeCols = money.filter((i) => HE.ee.test(lab(i)) && !HE.er.test(lab(i)) && !HE.eps.test(lab(i)));
  const erCols = money.filter((i) => HE.er.test(lab(i)) && !HE.eps.test(lab(i)));
  const epsCols = money.filter((i) => HE.eps.test(lab(i)));
  if (eeCols.length || erCols.length || epsCols.length) {
    // within a share's labelled columns, a "withdrawal/debit" one is the Wd, else the first is the deposit
    const setPair = (cols: number[], dep: 'eeDep' | 'erDep' | 'epsDep', wd: 'eeWd' | 'erWd' | 'epsWd') => {
      if (!cols.length) return;
      const wdc = cols.find((i) => HE.wd.test(lab(i)));
      const depc = cols.find((i) => i !== wdc);
      col[dep] = depc != null ? depc : cols[0];
      if (wdc != null && wdc !== col[dep]) col[wd] = wdc;
    };
    setPair(eeCols, 'eeDep', 'eeWd'); setPair(erCols, 'erDep', 'erWd'); setPair(epsCols, 'epsDep', 'epsWd');
    return;
  }
  // no share labels: map by count — 3 single, 6 deposit/withdrawal pairs
  if (money.length >= 6) {
    [col.eeDep, col.eeWd, col.erDep, col.erWd, col.epsDep, col.epsWd] = [money[0], money[1], money[2], money[3], money[4], money[5]];
  } else if (money.length === 4 || money.length === 5) {
    [col.eeDep, col.erDep, col.epsDep] = [money[0], money[1], money[2]];   // + a trailing balance / total, ignored
  } else if (money.length === 3) {
    [col.eeDep, col.erDep, col.epsDep] = money as [number, number, number];
  } else if (money.length === 2) {
    [col.eeDep, col.erDep] = money as [number, number];
  } else if (money.length === 1) {
    col.eeDep = money[0];
  }
}

// ---- parsing the rows ---------------------------------------------------------------------------------------------

function shareOf(r: string[], dep: number, wd: number): number {
  let v = 0;
  if (dep >= 0) { const d = paise(r[dep] || ''); if (d != null) v += d; }         // a single column may itself be signed
  if (wd >= 0) { const x = paise(r[wd] || ''); if (x != null) v -= Math.abs(x); }
  return v;
}

export function parseRows(head: string[], rows: string[][], col = mapColumns(head, rows)): { rows: EpfRow[]; problems: string[] } {
  const out: EpfRow[] = [];
  const problems: string[] = [];
  rows.forEach((r, i) => {
    const particulars = ((col.text >= 0 ? r[col.text] : '') || '').trim();
    const wageMonth = (col.wageMonth >= 0 ? wageMonthOf(r[col.wageMonth] || '') : null) || wageInParticulars(particulars);
    const date = col.date >= 0 ? cellDate(r[col.date] || '') : null;
    let ee = shareOf(r, col.eeDep, col.eeWd);
    let er = shareOf(r, col.erDep, col.erWd);
    let eps = shareOf(r, col.epsDep, col.epsWd);
    const type = classify(particulars);
    // a single-column layout cannot show a withdrawal's minus: a settlement / withdrawal row's amounts are money out
    if (type === 'withdrawal' && col.eeWd < 0 && col.erWd < 0 && col.epsWd < 0) { ee = -Math.abs(ee); er = -Math.abs(er); eps = -Math.abs(eps); }
    const empty = ee === 0 && er === 0 && eps === 0;
    // a totals / closing-balance summary row (big sums, no wage month) is not a transaction
    if (TOTAL.test(particulars) && !wageMonth) return;
    if (empty && !wageMonth && !date) { if (particulars && !TOTAL.test(particulars)) problems.push(`Row ${i + 1}: not a transaction — left out`); return; }
    if (empty && !wageMonth) return;                 // a heading / note row with a date but no money and no month
    out.push({ row: i, wageMonth, date, type, particulars, ee, er, eps });
  });
  return { rows: out, problems };
}

// ---- financial years ----------------------------------------------------------------------------------------------

/** The Indian financial year a wage month or date falls in: Apr 2020 … Mar 2021 → "2020-21". */
export function fyOf(ym: string): string {
  const [y, m] = ym.split('-').map(Number);
  const start = m >= 4 ? y : y - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, '0')}`;
}
/** The FY an interest credit belongs to: its "upto 31/03/YYYY" (the FY ending that March), else the date's / month's FY. */
function fyOfInterest(particulars: string, date: string | null, wageMonth: string | null): string {
  const m = /(?:up\s?to|as on|upto)\s*(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/i.exec(particulars || '');
  if (m) { const y = +m[3]; return `${y - 1}-${String(y % 100).padStart(2, '0')}`; }    // interest credited at FY end 31 Mar YYYY → FY (YYYY-1)
  const my = /(\d{4})/.exec(particulars || '');
  if (my && /int/i.test(particulars)) { const y = +my[1]; return `${y - 1}-${String(y % 100).padStart(2, '0')}`; }
  if (date) return fyOf(date.slice(0, 7));
  if (wageMonth) return fyOf(wageMonth);
  return '—';
}

// ---- helpers ------------------------------------------------------------------------------------------------------

function nextMonth(ym: string): string {
  let [y, m] = ym.split('-').map(Number);
  m++; if (m > 12) { m = 1; y++; }
  return `${y}-${String(m).padStart(2, '0')}`;
}
/** The day a contribution for a wage month was due: the 15th of the following month (EPF rule). */
function dueDate(ym: string): string {
  const [y, m] = ym.split('-').map(Number);
  const ny = m === 12 ? y + 1 : y, nm = m === 12 ? 1 : m + 1;
  return `${ny}-${String(nm).padStart(2, '0')}-15`;
}
const DAY = 86400000;
/** a contribution credited more than this many days after it was due is flagged late (≈ 1½ months past the due date,
 *  so about 2 months after the wage month) */
const LATE_DAYS = 45;

function sortKey(it: EpfRow): string {
  return (it.date || (it.wageMonth ? it.wageMonth + '-15' : '9999-99-99')) + '#' + String(it.row).padStart(6, '0');
}

// ---- the analysis -------------------------------------------------------------------------------------------------

export function analyse(head: string[], rows: string[][], col?: EpfCol): EpfAnalysis {
  const map = col || mapColumns(head, rows);
  const { rows: items, problems } = parseRows(head, rows, map);
  const CONTRIB = new Set<EpfType>(['contribution', 'vpf']);

  // by wage month (contributions / VPF)
  const mm = new Map<string, { ee: number; er: number; eps: number; date: string | null }>();
  for (const it of items) {
    if (!CONTRIB.has(it.type) || !it.wageMonth) continue;
    const e = mm.get(it.wageMonth) || { ee: 0, er: 0, eps: 0, date: it.date };
    e.ee += it.ee; e.er += it.er; e.eps += it.eps; if (!e.date) e.date = it.date;
    mm.set(it.wageMonth, e);
  }
  const byMonth: MonthRow[] = [...mm.entries()].sort((a, b) => a[0] < b[0] ? -1 : 1)
    .map(([month, e]) => ({ month, ee: e.ee, er: e.er, eps: e.eps, total: e.ee + e.er + e.eps, date: e.date }));

  // missing wage months in the range
  const have = new Set(byMonth.map((m) => m.month));
  const missing: string[] = [];
  if (byMonth.length >= 2) {
    const last = byMonth[byMonth.length - 1].month;
    for (let ym = byMonth[0].month; ym !== nextMonth(last); ym = nextMonth(ym)) if (!have.has(ym)) missing.push(ym);
  }

  // late contributions
  const late: LateRow[] = [];
  for (const it of items) {
    if (!CONTRIB.has(it.type) || !it.wageMonth || !it.date) continue;
    const days = Math.round((Date.parse(it.date) - Date.parse(dueDate(it.wageMonth))) / DAY);
    if (days > LATE_DAYS) late.push({ month: it.wageMonth, date: it.date, days });
  }
  late.sort((a, b) => b.days - a.days);

  // interest by financial year
  const yi = new Map<string, { amount: number; date: string | null }>();
  for (const it of items) {
    if (it.type !== 'interest') continue;
    const fy = fyOfInterest(it.particulars, it.date, it.wageMonth);
    const e = yi.get(fy) || { amount: 0, date: it.date };
    e.amount += it.ee + it.er + it.eps; if (!e.date) e.date = it.date;
    yi.set(fy, e);
  }
  const yearlyInterest = [...yi.entries()].sort((a, b) => a[0] < b[0] ? -1 : 1).map(([fy, e]) => ({ fy, amount: e.amount, date: e.date }));

  // running balance over time (for the graph)
  const seq = items.slice().sort((a, b) => sortKey(a) < sortKey(b) ? -1 : 1);
  let pf = 0, pen = 0;
  const balance: BalancePoint[] = [];
  for (const it of seq) {
    pf += it.ee + it.er; pen += it.eps;
    const when = it.date || (it.wageMonth ? it.wageMonth + '-28' : null);
    if (when) balance.push({ date: when, pf, pension: pen });
  }

  // per financial year: the contributions (by wage month), the interest credited, and the PF closing balance
  const ym = new Map<string, { ee: number; er: number; eps: number; interest: number }>();
  for (const m of byMonth) {
    const fy = fyOf(m.month);
    const e = ym.get(fy) || { ee: 0, er: 0, eps: 0, interest: 0 };
    e.ee += m.ee; e.er += m.er; e.eps += m.eps; ym.set(fy, e);
  }
  for (const i of yearlyInterest) { const e = ym.get(i.fy) || { ee: 0, er: 0, eps: 0, interest: 0 }; e.interest += i.amount; ym.set(i.fy, e); }
  // the PF balance at each FY's end: every row's EE+ER added into its own financial year (a contribution by its wage
  // month, interest by its "upto" year), then run cumulatively — so a credit posted late does not shift the closing
  const fyDelta = new Map<string, number>();
  for (const it of items) {
    const fy = it.type === 'interest' ? fyOfInterest(it.particulars, it.date, it.wageMonth)
      : it.wageMonth ? fyOf(it.wageMonth) : it.date ? fyOf(it.date.slice(0, 7)) : null;
    if (fy) fyDelta.set(fy, (fyDelta.get(fy) || 0) + it.ee + it.er);
  }
  const fys = [...new Set([...ym.keys(), ...fyDelta.keys()])].sort();
  const closeMap = new Map<string, number>(); let run = 0;
  for (const fy of fys) { run += fyDelta.get(fy) || 0; closeMap.set(fy, run); }
  const byYear: YearRow[] = [...ym.entries()].sort((a, b) => a[0] < b[0] ? -1 : 1)
    .map(([fy, e]) => ({ fy, ee: e.ee, er: e.er, eps: e.eps, interest: e.interest, closing: closeMap.get(fy) ?? 0 }));

  // totals
  const totalEE = sum(items.filter((it) => CONTRIB.has(it.type)), 'ee');
  const totalER = sum(items.filter((it) => CONTRIB.has(it.type)), 'er');
  const totalEPS = sum(items.filter((it) => CONTRIB.has(it.type)), 'eps');
  const totalInterest = items.filter((it) => it.type === 'interest').reduce((s, it) => s + it.ee + it.er + it.eps, 0);
  const withdrawals = -items.reduce((s, it) => s + Math.min(0, it.ee) + Math.min(0, it.er) + Math.min(0, it.eps), 0);
  const monthsArr = byMonth.map((m) => m.month);

  return {
    rows: items, byMonth, byYear, yearlyInterest, missing, late, balance,
    totalEE, totalER, totalEPS, totalInterest,
    totalContribution: totalEE + totalER + totalEPS,
    withdrawals,
    pfBalance: pf, pensionBalance: pen,
    months: byMonth.length,
    from: monthsArr[0] || null, to: monthsArr[monthsArr.length - 1] || null,
    problems,
  };
}

function sum(items: EpfRow[], k: 'ee' | 'er' | 'eps'): number { return items.reduce((s, it) => s + Math.max(0, it[k]), 0); }

export const TYPE_LABEL: Record<EpfType, string> = {
  contribution: 'Monthly contribution', interest: 'Interest', opening: 'Opening balance',
  transfer: 'Transfer-in', withdrawal: 'Withdrawal', vpf: 'VPF', other: 'Other',
};

/** "2020-21" → "FY 2020–21"; a month "2021-03" → "Mar 2021" */
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function monthName(ym: string): string { const [y, m] = ym.split('-'); return `${MONTH_NAMES[+m - 1]} ${y}`; }
export function fyLabel(fy: string): string { return `FY ${fy.replace('-', '–')}`; }
