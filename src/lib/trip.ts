// Trip Settle-Up (potentials #111): a trip's people and expenses → each one's share in whole paise and the fewest payments that settle
// everyone (mathcore: m_trip_split rounds the shares, m_settle finds the payments); here the splits as people type them, the reckoning,
// the summary to share and the details file (Save details / Load details: nothing is kept between visits). No DOM.
import { paiseOf, inr, rupees } from './billsplit';
export { paiseOf, inr, rupees };

export type SplitKind = 'equal' | 'some' | 'shares' | 'percent' | 'exact';
export interface Person { name: string; upi: string }
export interface Expense {
  what: string; paise: number; payer: number; date: string; kind: SplitKind;
  /** who shared it ("some of them") */
  among: boolean[];
  /** each one's shares, percentage or amount (rupees) as typed */
  values: string[];
}
export interface Trip { name: string; people: Person[]; expenses: Expense[] }

export const MAX_PEOPLE = 60, MAX_EXPENSES = 2000;
export const KINDS: Array<[SplitKind, string]> = [
  ['equal', 'Everyone equally'], ['some', 'Some of them equally'], ['shares', 'By shares'], ['percent', 'By percentages'], ['exact', 'By exact amounts'],
];
export const emptyExpense = (np: number, payer = 0): Expense => ({ what: '', paise: 0, payer, date: '', kind: 'equal', among: Array(np).fill(true), values: Array(np).fill('') });

export const nameOf = (t: Trip, p: number) => t.people[p]?.name.trim() || `Person ${p + 1}`;
export const labelOf = (e: Expense, i: number) => (e.what.trim() ? `“${e.what.trim()}”` : `expense ${i + 1}`);
const pct = (bp: number) => (bp / 100).toFixed(2).replace(/\.?0+$/, '');

/** a number with up to two decimals as hundredths (1.5 shares → 150, 33.33 % → 3,333); empty → 0; null when it is no such number */
export function hundredths(s: string): number | null {
  const t = s.replace(/[%\s,]/g, '');
  if (!t) return 0;
  const m = /^(\d{1,9})(?:\.(\d{1,2}))?$/.exec(t);
  return m ? +m[1] * 100 + (m[2] ? +m[2].padEnd(2, '0') : 0) : null;
}

/** An expense's weights for the engine: 1 each for an equal share among those who shared it, hundredths of shares, basis points, or
 *  each one's paise (`exact`). An error in words where the split cannot be (no one chosen, percentages not adding up to 100, amounts
 *  not adding up to the expense, something that is not a number). */
export function weightsOf(e: Expense, i: number, np: number): { w: number[]; exact: boolean } | { error: string } {
  const L = labelOf(e, i);
  switch (e.kind) {
    case 'some': {
      const w = Array.from({ length: np }, (_, p) => (e.among[p] ? 1 : 0));
      return w.some(Boolean) ? { w, exact: false } : { error: `Choose who shared ${L}.` };
    }
    case 'shares': case 'percent': {
      const w: number[] = [];
      for (let p = 0; p < np; p++) {
        const v = hundredths(e.values[p] ?? '');
        if (v === null) return { error: `“${(e.values[p] ?? '').trim()}” is not ${e.kind === 'shares' ? 'a number of shares' : 'a percentage'} (${L}).` };
        w.push(v);
      }
      const sum = w.reduce((a, b) => a + b, 0);
      if (e.kind === 'shares') return sum ? { w, exact: false } : { error: `Give each one's shares of ${L} (2, 1, 1 …).` };
      return sum === 10000 ? { w, exact: false } : { error: `The percentages of ${L} add up to ${pct(sum)} %, not 100 %.` };
    }
    case 'exact': {
      const w: number[] = [];
      for (let p = 0; p < np; p++) {
        const s = (e.values[p] ?? '').trim(), v = s ? paiseOf(s) : 0;
        if (v === null) return { error: `“${s}” is not an amount (${L}).` };
        w.push(v);
      }
      const sum = w.reduce((a, b) => a + b, 0);
      return sum === e.paise ? { w, exact: true } : { error: `The amounts of ${L} add up to ${inr(sum)}; the expense is ${inr(e.paise)}.` };
    }
    default: return { w: Array(np).fill(1), exact: false };
  }
}

export interface Payment { from: number; to: number; paise: number }
export interface Reckoning {
  /** expenses whose split cannot be, with the reason (left out of the reckoning) */
  errors: Array<{ expense: number; message: string }>;
  /** the expenses reckoned (indexes), and each one's share of each */
  used: number[]; cells: Map<number, number[]>;
  paid: number[]; share: number[]; balance: number[]; spent: number;
  payments: Payment[]; proven: boolean; groups: number; approx: boolean;
}
interface Engine {
  tripSplit(amounts: number[], weights: number[][], exact: boolean[], people: number): { cells: number[][]; totals: number[]; approx: boolean };
  settle(balances: number[]): { payments: Payment[]; proven: boolean; groups: number };
}

/** Each one's paid, share and balance (paise: above zero gets money back, below zero owes) and the fewest payments that settle everyone. */
export function reckon(t: Trip, m: Engine): Reckoning {
  const np = t.people.length;
  const errors: Reckoning['errors'] = [], used: number[] = [], amounts: number[] = [], weights: number[][] = [], exact: boolean[] = [];
  t.expenses.forEach((e, i) => {
    if (!e.paise) return; // an expense still being typed
    if (!(Number.isInteger(e.payer) && e.payer >= 0 && e.payer < np)) { errors.push({ expense: i, message: `Choose who paid ${labelOf(e, i)}.` }); return; }
    const w = weightsOf(e, i, np);
    if ('error' in w) { errors.push({ expense: i, message: w.error }); return; }
    used.push(i); amounts.push(e.paise); weights.push(w.w); exact.push(w.exact);
  });
  const none = { errors, used, cells: new Map<number, number[]>(), paid: Array(np).fill(0), share: Array(np).fill(0), balance: Array(np).fill(0), spent: 0, payments: [], proven: true, groups: 0, approx: false };
  if (!np) return none;
  const sp = m.tripSplit(amounts, weights, exact, np);
  const paid: number[] = Array(np).fill(0);
  used.forEach((i, k) => { paid[t.expenses[i].payer] += amounts[k]; });
  const balance = paid.map((x, p) => x - sp.totals[p]);
  const st = m.settle(balance);
  const payments = [...st.payments].sort((a, b) => a.from - b.from || b.paise - a.paise || a.to - b.to);
  return {
    errors, used, cells: new Map(used.map((i, k) => [i, sp.cells[k]])), paid, share: sp.totals, balance,
    spent: amounts.reduce((a, b) => a + b, 0), payments, proven: st.proven, groups: st.groups, approx: sp.approx,
  };
}

/** The UPI note of a payment (at most 50 characters: some apps cut a longer one). */
export const upiNote = (t: Trip, p: Payment) => `${t.name.trim() || 'Trip'} — settle-up from ${nameOf(t, p.from)}`.slice(0, 50);

/** The settle-up as text, to share on WhatsApp or copy. */
export function summary(t: Trip, r: Reckoning): string {
  const n = r.used.length;
  const lines = [`${t.name.trim() || 'The trip'} — settle up`, `${inr(r.spent)} spent in ${n} expense${n === 1 ? '' : 's'}`];
  if (r.payments.length) {
    lines.push('', r.payments.length === 1 ? 'One payment settles everyone:' : `${r.payments.length} payments settle everyone:`);
    for (const p of r.payments) {
      const upi = t.people[p.to]?.upi.trim();
      lines.push(`• ${nameOf(t, p.from)} pays ${nameOf(t, p.to)} ${inr(p.paise)}${upi ? ` — UPI ${upi}` : ''}`);
    }
  } else lines.push('', 'Everyone is settled: no payment is needed.');
  lines.push('', 'Each one:');
  t.people.forEach((_, p) => {
    const b = r.balance[p];
    lines.push(`${nameOf(t, p)}: paid ${inr(r.paid[p])}, share ${inr(r.share[p])} — ${b > 0 ? `gets back ${inr(b)}` : b < 0 ? `owes ${inr(-b)}` : 'settled'}`);
  });
  return lines.join('\n');
}

// ---------------------------------------------------------------- Save details / Load details
const FILE_KIND = 'trip-settle-up';
export function detailsFile(t: Trip, now = new Date()): string {
  return JSON.stringify({ app: 'SuperUtils', kind: FILE_KIND, format: 1, saved: now.toISOString(), trip: t }, null, 2);
}
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : typeof v === 'number' ? String(v).slice(0, max) : '');
/** A details file read back: every value checked (a wrong type left empty, an expense that cannot be left out), what was left out
 *  said. A file of another kind, of a newer format or not JSON is refused in words. */
export function readDetails(text: string): { trip: Trip; left: string[] } | { error: string } {
  let j: any;
  try { j = JSON.parse(text.replace(/^﻿/, '')); } catch { return { error: 'This file is not a details file of Trip Settle-Up (it is not JSON).' }; }
  if (!j || typeof j !== 'object' || Array.isArray(j)) return { error: 'This file is not a details file of Trip Settle-Up.' };
  if (j.kind !== FILE_KIND) return { error: j.kind ? `This file is not a details file of Trip Settle-Up: it holds other details (${String(j.kind).slice(0, 40)}).` : 'This file is not a details file of Trip Settle-Up.' };
  if (typeof j.format === 'number' && j.format > 1) return { error: 'This file was made by a newer version of this tab: reload the page and try again.' };
  const tr = j.trip;
  if (!tr || typeof tr !== 'object' || !Array.isArray(tr.people) || !tr.people.length) return { error: 'This file holds no trip.' };
  const left: string[] = [];
  if (tr.people.length > MAX_PEOPLE) left.push(`The file holds ${tr.people.length} people: the first ${MAX_PEOPLE} are read.`);
  const people: Person[] = tr.people.slice(0, MAX_PEOPLE).map((q: any) => ({ name: str(q?.name, 100), upi: str(q?.upi, 256) }));
  const np = people.length;
  const raw: any[] = Array.isArray(tr.expenses) ? tr.expenses : [];
  if (raw.length > MAX_EXPENSES) left.push(`The file holds ${raw.length} expenses: the first ${MAX_EXPENSES} are read.`);
  let dropped = 0, payers = 0, kinds = 0;
  const expenses: Expense[] = [];
  for (const q of raw.slice(0, MAX_EXPENSES)) {
    if (!q || typeof q !== 'object' || !Number.isSafeInteger(q.paise) || Math.abs(q.paise) > 1e15) { dropped++; continue; }
    let payer = q.payer;
    if (!(Number.isInteger(payer) && payer >= 0 && payer < np)) { payer = 0; payers++; }
    let kind: SplitKind = q.kind;
    if (!KINDS.some(([k]) => k === kind)) { kind = 'equal'; kinds++; }
    expenses.push({
      what: str(q.what, 200), paise: q.paise, payer,
      date: typeof q.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(q.date) ? q.date : '',
      kind,
      among: Array.from({ length: np }, (_, p) => (Array.isArray(q.among) ? q.among[p] !== false : true)),
      values: Array.from({ length: np }, (_, p) => (Array.isArray(q.values) ? str(q.values[p], 30) : '')),
    });
  }
  if (dropped) left.push(`${dropped === 1 ? 'An expense' : `${dropped} expenses`} in the file could not be read: left out.`);
  if (payers) left.push(`${payers === 1 ? 'An expense' : `${payers} expenses`} named no one of the trip as the payer: ${nameOf({ name: '', people, expenses: [] }, 0)} put in — check ${payers === 1 ? 'it' : 'them'}.`);
  if (kinds) left.push(`${kinds === 1 ? 'An expense' : `${kinds} expenses`} had a split this tab does not know: shared by everyone equally.`);
  return { trip: { name: str(tr.name, 100), people, expenses }, left };
}
