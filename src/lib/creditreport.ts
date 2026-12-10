// Credit Report Reader (#194) — a CIBIL / Experian / Equifax / CRIF consumer report read on the device → every loan and
// card, the payment history (days past due), the enquiries, and WHAT TO DISPUTE flagged (an account overdue, a status
// that hurts the score, a closed loan still shown open — and a reminder to dispute any account you do not recognise), with
// the bureau's own dispute page linked. No tax or score is worked out; nothing is sent anywhere.
//
// Pure and DOM-free (CLAUDE.md §7: TypeScript glue over the PDF Tables engine — MuPDF + textcore give the words, ruled
// lines and tables; this file reads them). The reports are ruled grids, which the PDF Tables path extracts cleanly
// (confirmed on the fixture: two tables, exact headers and rows). Amounts and dates reuse statement.ts's tested readers.
import { paise, cellDate } from './statement';
import { linesOf } from './itforms';

export type Dpd = (number | null)[];   // recent → old; null = "XXX" (not reported / written off)

export interface Account {
  lender: string;
  type: string;        // 'Credit Card' | 'Home Loan' | 'Personal Loan' | 'Auto Loan' | …
  owner: string;       // 'Individual' | 'Joint' | 'Guarantor' | …
  opened: string;      // ISO or ''
  closed: string;      // ISO or ''
  limit: number;       // sanctioned / credit limit, rupees (0 = not shown)
  balance: number;     // current balance, rupees
  overdue: number;     // amount overdue, rupees
  status: string;      // as printed — 'Active' | 'Closed' | 'Written Off' | 'Settled' | 'Suit Filed' | 'Doubtful' | …
  dpd: Dpd;
  worstDpd: number | 'XXX';
  utilisation?: number;   // credit cards only: round(balance / limit × 100)
  highUtil?: boolean;
  closedButOpen?: boolean;
  badStatus?: boolean;    // written off / settled / suit filed / doubtful
  dispute: boolean;       // a candidate to dispute (overdue, bad status, or closed-but-open)
}

export interface Enquiry {
  date: string;        // ISO or ''
  lender: string;
  purpose: string;
  amount: number;      // rupees (0 = not shown)
  recent: boolean;     // within 6 months of the report date
}

export interface Report {
  bureau: string;
  disputeUrl: string;
  score: number | null;
  band: string;
  reportDate: string;  // ISO or ''
  name: string;
  pan: string;
  accounts: Account[];
  enquiries: Enquiry[];
  totals: { accounts: number; active: number; overdueTotal: number; totalBalance: number };
  recentEnquiries: number;
  flags: {
    overdue: string[];
    writtenOffOrSettled: string[];
    highUtilisation: string[];
    closedButOpen: string[];
    manyRecentEnquiries: boolean;
  };
}

export interface Table { head: string[]; rows: string[][]; pages?: number[]; }

// ---- the bureaus -------------------------------------------------------------------------------------------------
// detection patterns (what the report's header says) and each bureau's own consumer dispute page (a link the tab opens —
// nothing is fetched by the page). The pages as the four bureaus publish them for Indian consumers.
export const BUREAUS: { name: string; re: RegExp; dispute: string }[] = [
  { name: 'TransUnion CIBIL', re: /\b(transunion\s+cibil|cibil)\b/i, dispute: 'https://www.cibil.com/dispute' },
  { name: 'Experian', re: /\bexperian\b/i, dispute: 'https://www.experian.in/consumer/dispute-resolution' },
  { name: 'Equifax', re: /\bequifax\b/i, dispute: 'https://www.equifax.co.in/personal/products/credit-score-report/credit-dispute' },
  { name: 'CRIF High Mark', re: /\bcrif(\s+high\s*mark)?\b/i, dispute: 'https://www.crifhighmark.com/how-to/get-dispute-resolution/' },
];

export function detectBureau(lines: string[]): { name: string; dispute: string } {
  const text = lines.join('\n');
  for (const b of BUREAUS) if (b.re.test(text)) return { name: b.name, dispute: b.dispute };
  return { name: '', dispute: '' };
}

// ---- the score ---------------------------------------------------------------------------------------------------
/** The 3-digit score (300–900) after the word "score". */
export function scoreOf(lines: string[]): number | null {
  for (const ln of lines) {
    const m = /score[^0-9]{0,12}(\d{3})\b/i.exec(ln);
    if (m) { const n = +m[1]; if (n >= 300 && n <= 900) return n; }
  }
  return null;
}

/** An indicative band for a CIBIL-style 300–900 score (the bureaus describe the ranges roughly like this). */
export function bandOf(score: number | null): string {
  if (score == null) return 'No score';
  if (score < 550) return 'Poor';
  if (score < 650) return 'Fair';
  if (score < 750) return 'Good';
  if (score < 800) return 'Very good';
  return 'Excellent';
}

function fieldOf(lines: string[], label: RegExp): string {
  for (const ln of lines) {
    const m = label.exec(ln);
    if (m) return m[1].trim();
  }
  return '';
}

// ---- the accounts table ------------------------------------------------------------------------------------------
// match each column by its header word (robust to extra columns or another order).
const HEAD = {
  lender: /\b(lender|member|institution|bank|creditor|account\s*holder\s*name)\b/i,
  type: /\b(type|account\s*type|product)\b/i,
  owner: /\b(owner(ship)?|holder\s*type|guarantor)\b/i,
  opened: /\b(opened|open\s*date|date\s*opened|sanction\s*date|disburs)/i,
  closed: /\b(closed|close\s*date|date\s*closed)\b/i,
  limit: /\b(limit|sanction(ed)?|high\s*credit|loan\s*amount)\b/i,
  balance: /\b(balance|outstanding|current\s*bal)/i,
  overdue: /\b(overdue|past\s*due|amount\s*due|dpd\s*amount)\b/i,
  status: /\b(status|asset\s*class)\b/i,
  dpd: /\b(dpd|days\s*past\s*due|payment\s*history)\b/i,
};

function colMap(head: string[]): Record<keyof typeof HEAD, number> {
  const m = {} as Record<keyof typeof HEAD, number>;
  (Object.keys(HEAD) as (keyof typeof HEAD)[]).forEach((k) => (m[k] = -1));
  head.forEach((h, i) => {
    (Object.keys(HEAD) as (keyof typeof HEAD)[]).forEach((k) => {
      if (m[k] < 0 && HEAD[k].test(h)) m[k] = i;
    });
  });
  return m;
}

/** Rupees from a printed amount (₹2,00,000 / 2,00,000 / 0 / —), via statement.ts's paise reader. */
export function amount(s: string | undefined): number {
  const p = paise(String(s ?? ''));
  return p == null ? 0 : Math.round(p / 100);
}

/** A dash-joined DPD string (recent→old; digits are days, "XXX"/"STD" markers) → the list and the worst. "XXX" (not
 *  reported, usual on a written-off account) counts as the worst state. */
export function parseDpd(s: string | undefined): { list: Dpd; worst: number | 'XXX' } {
  const list: Dpd = [];
  let worst: number | 'XXX' = 0, sawXxx = false;
  for (const raw of String(s ?? '').split(/[-\s,|/]+/)) {
    const p = raw.trim();
    if (!p) continue;
    if (/^x+$/i.test(p)) { list.push(null); sawXxx = true; }
    else if (/^std$/i.test(p)) list.push(0);
    else if (/^\d+$/.test(p)) { const n = +p; list.push(n); if (n > (typeof worst === 'number' ? worst : 0)) worst = n; }
  }
  if (sawXxx) worst = 'XXX';
  return { list, worst };
}

const ACTIVE = /\b(active|open|current|standard|std|regular)\b/i;
const BAD = /\b(written\s*off|writeoff|settled|suit\s*filed|wilful|doubtful|sub\s*-?standard|loss|dpd\s*90\+?|restructured)\b/i;
const CLOSEDST = /\bclosed\b/i;

export function accountsFrom(table: Table | null): Account[] {
  if (!table) return [];
  const c = colMap(table.head);
  const out: Account[] = [];
  for (const r of table.rows) {
    const lender = (r[c.lender] ?? r[0] ?? '').trim();
    if (!lender) continue;
    const type = (r[c.type] ?? '').trim();
    const status = (r[c.status] ?? '').trim();
    const { list, worst } = parseDpd(r[c.dpd]);
    const limit = amount(r[c.limit]);
    const balance = amount(r[c.balance]);
    const overdue = amount(r[c.overdue]);
    const opened = cellDate(r[c.opened] ?? '') ?? '';
    const closed = cellDate(r[c.closed] ?? '') ?? '';
    const a: Account = {
      lender, type, owner: (r[c.owner] ?? '').trim(), opened, closed, limit, balance, overdue,
      status, dpd: list, worstDpd: worst, dispute: false,
    };
    if (/card|overdraft|revolv/i.test(type) && limit > 0) {
      a.utilisation = Math.round((balance / limit) * 100);
      a.highUtil = a.utilisation >= 30;
    }
    a.badStatus = BAD.test(status) || worst === 'XXX';
    // a closed date is shown, yet the status is not "closed" (it still reads active/open) → a closed loan shown open
    a.closedButOpen = !!closed && !CLOSEDST.test(status) && (ACTIVE.test(status) || !BAD.test(status));
    a.dispute = overdue > 0 || !!a.badStatus || !!a.closedButOpen;
    out.push(a);
  }
  return out;
}

// ---- the enquiries table -----------------------------------------------------------------------------------------
const EHEAD = {
  date: /\b(date|enquiry\s*date|enquired\s*on)\b/i,
  lender: /\b(lender|member|institution|enquiring|bank)\b/i,
  purpose: /\b(purpose|type|product|reason)\b/i,
  amount: /\b(amount|loan\s*amount|value)\b/i,
};

/** months before `iso` (ISO date). Negative/invalid → false. */
function withinMonths(dateIso: string, ref: string, months: number): boolean {
  if (!dateIso || !ref) return false;
  const d = new Date(dateIso + 'T00:00:00Z').getTime();
  const r = new Date(ref + 'T00:00:00Z');
  r.setUTCMonth(r.getUTCMonth() - months);
  return d >= r.getTime() && d <= new Date(ref + 'T00:00:00Z').getTime();
}

export function enquiriesFrom(table: Table | null, reportDate: string): Enquiry[] {
  if (!table) return [];
  const idx = {} as Record<keyof typeof EHEAD, number>;
  (Object.keys(EHEAD) as (keyof typeof EHEAD)[]).forEach((k) => (idx[k] = -1));
  table.head.forEach((h, i) => (Object.keys(EHEAD) as (keyof typeof EHEAD)[]).forEach((k) => {
    if (idx[k] < 0 && EHEAD[k].test(h)) idx[k] = i;
  }));
  const out: Enquiry[] = [];
  for (const r of table.rows) {
    const date = cellDate(r[idx.date] ?? r[0] ?? '') ?? '';
    const lender = (r[idx.lender] ?? '').trim();
    if (!date && !lender) continue;
    out.push({
      date, lender, purpose: (r[idx.purpose] ?? '').trim(), amount: amount(r[idx.amount]),
      recent: withinMonths(date, reportDate, 6),
    });
  }
  return out;
}

// which table is the accounts one (the most account-like), which the enquiries one
function scoreAccounts(t: Table): number {
  const c = colMap(t.head);
  return (c.lender >= 0 ? 1 : 0) + (c.balance >= 0 ? 2 : 0) + (c.status >= 0 ? 2 : 0) + (c.limit >= 0 ? 1 : 0) + (c.dpd >= 0 ? 1 : 0);
}
function isEnquiries(t: Table): boolean {
  const h = t.head.join(' ').toLowerCase();
  return /enquir/.test(h) || (EHEAD.date.test(h) && EHEAD.purpose.test(h) && !HEAD.balance.test(h) && !HEAD.status.test(h));
}

// ---- the whole report --------------------------------------------------------------------------------------------
export function analyse(accounts: Account[], enquiries: Enquiry[]): Report['flags'] & {
  totals: Report['totals']; recentEnquiries: number;
} {
  const overdue: string[] = [], bad: string[] = [], high: string[] = [], cbo: string[] = [];
  let overdueTotal = 0, totalBalance = 0, active = 0;
  for (const a of accounts) {
    if (a.overdue > 0) overdue.push(a.lender);
    if (a.badStatus) bad.push(a.lender);
    if (a.highUtil) high.push(a.lender);
    if (a.closedButOpen) cbo.push(a.lender);
    overdueTotal += a.overdue;
    totalBalance += a.balance;
    // active = the status the report prints reads active and is not a closed or bad one (a closed DATE on an "Active"
    // account is the closed-but-open dispute, flagged separately — it still counts in what the report claims is active)
    if (ACTIVE.test(a.status) && !BAD.test(a.status) && !CLOSEDST.test(a.status)) active++;
  }
  const recentEnquiries = enquiries.filter((e) => e.recent).length;
  return {
    overdue, writtenOffOrSettled: bad, highUtilisation: high, closedButOpen: cbo,
    manyRecentEnquiries: recentEnquiries >= 3,
    totals: { accounts: accounts.length, active, overdueTotal, totalBalance },
    recentEnquiries,
  };
}

export function read(input: { lines: string[]; tables: Table[] }): Report {
  const { lines } = input;
  const { name: bureau, dispute: disputeUrl } = detectBureau(lines);
  const score = scoreOf(lines);
  const reportDate = (() => {
    for (const ln of lines) { const m = /\breport\s*date[:\s]+(.+)$/i.exec(ln); if (m) { const d = cellDate(m[1]); if (d) return d; } }
    for (const ln of lines) { const m = /\b(?:generated|as\s*on|date)[:\s]+([0-9][0-9\-/. A-Za-z]{6,})$/i.exec(ln); if (m) { const d = cellDate(m[1]); if (d) return d; } }
    return '';
  })();
  const tables = input.tables.slice();
  const enqTable = tables.find(isEnquiries) ?? null;
  const accTable = tables.filter((t) => t !== enqTable).sort((a, b) => scoreAccounts(b) - scoreAccounts(a))[0] ?? null;
  const accounts = accountsFrom(accTable && scoreAccounts(accTable) >= 3 ? accTable : null);
  const enquiries = enquiriesFrom(enqTable, reportDate);
  const a = analyse(accounts, enquiries);
  return {
    bureau, disputeUrl, score, band: bandOf(score), reportDate,
    name: fieldOf(lines, /\bname[:\s]+(.+)$/i),
    pan: (fieldOf(lines, /\bpan[:\s]+([A-Z]{5}\d{4}[A-Z])\b/i) || '').toUpperCase(),
    accounts, enquiries,
    totals: a.totals, recentEnquiries: a.recentEnquiries,
    flags: {
      overdue: a.overdue, writtenOffOrSettled: a.writtenOffOrSettled, highUtilisation: a.highUtilisation,
      closedButOpen: a.closedButOpen, manyRecentEnquiries: a.manyRecentEnquiries,
    },
  };
}

// ---- display helpers (shared by the tab and Copy summary) --------------------------------------------------------
/** Rupees, Indian grouping, no decimals — 200000 → "₹2,00,000". */
export function money(r: number): string {
  const neg = r < 0; let s = String(Math.abs(Math.round(r)));
  if (s.length > 3) {
    const last3 = s.slice(-3); let rest = s.slice(0, -3); const parts: string[] = [];
    while (rest.length > 2) { parts.unshift(rest.slice(-2)); rest = rest.slice(0, -2); }
    if (rest) parts.unshift(rest);
    s = parts.join(',') + ',' + last3;
  }
  return (neg ? '-' : '') + '₹' + s;
}

export function worstDpdText(w: number | 'XXX'): string {
  if (w === 'XXX') return 'Written off / not reported';
  if (w === 0) return 'On time (0 DPD)';
  return `${w} days past due`;
}

export function disputeReasons(a: Account): string[] {
  const r: string[] = [];
  if (a.overdue > 0) r.push(`reported overdue (${money(a.overdue)})`);
  if (a.badStatus) r.push(`status “${a.status}” — this hurts your score; dispute if it is wrong or not yours`);
  if (a.closedButOpen) r.push('shows a closed date but is still marked open — dispute if the account is closed');
  return r;
}

export function summaryText(rep: Report): string {
  const L: string[] = [];
  L.push(`${rep.bureau || 'Credit report'}${rep.reportDate ? ` · ${rep.reportDate}` : ''}`);
  if (rep.score != null) L.push(`Score: ${rep.score} (${rep.band})`);
  if (rep.name) L.push(`Name: ${rep.name}${rep.pan ? ` · PAN: ${rep.pan}` : ''}`);
  L.push('');
  L.push(`Accounts: ${rep.totals.accounts} (${rep.totals.active} active) · total balance ${money(rep.totals.totalBalance)} · overdue ${money(rep.totals.overdueTotal)}`);
  for (const a of rep.accounts) {
    const bits = [a.type, a.status, `bal ${money(a.balance)}`];
    if (a.overdue > 0) bits.push(`overdue ${money(a.overdue)}`);
    if (a.utilisation != null) bits.push(`${a.utilisation}% used`);
    bits.push(worstDpdText(a.worstDpd));
    L.push(`- ${a.lender}: ${bits.join(' · ')}${a.dispute ? '  [DISPUTE?]' : ''}`);
  }
  L.push('');
  L.push(`Enquiries: ${rep.enquiries.length} (${rep.recentEnquiries} in the last 6 months)`);
  const cand = rep.accounts.filter((a) => a.dispute);
  if (cand.length) {
    L.push('');
    L.push('What to check / dispute:');
    for (const a of cand) L.push(`- ${a.lender}: ${disputeReasons(a).join('; ')}`);
    L.push('- and any account you do not recognise.');
    if (rep.disputeUrl) L.push(`Dispute at: ${rep.disputeUrl}`);
  }
  return L.join('\n');
}
