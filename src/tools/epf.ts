// EPF Passbook Reader (potentials #192): an EPFO member passbook (PDF, Excel, CSV, or a pasted range) → each wage
// month's employee, employer and pension (EPS) shares, the interest credited each financial year, the months with no
// contribution or one credited late, the balance over the years as a graph, and the totals — with an Excel / CSV
// export. The reading is all on the device: a PDF through the PDF Tables engine (MuPDF + textcore), Excel / CSV through
// sheet.wasm; the analysis is src/lib/epf.ts; the graph is ECharts. Nothing is uploaded or stored.
import './epf.css';
import { h, card, stack, button, filePicker, note, actions, toast, downloadBlob, shareOrDownload, copy, clear, errMsg, reveal, baseName, input, type Mount } from '../ui';
import { onLeave } from '../lifecycle';
import * as E from '../lib/epf';
import { openWithPassword, passwordAsker, stem, type LoadedPdf } from '../lib/pdfui';
import { mupdf } from '../lib/pdf';
import { pageKind } from '../lib/redact';
import { readRules } from '../lib/pdf2epub';
import { pageWords, rulesOf, pageTables, joinPages } from '../lib/pdftables';
import { textcore } from '../wasm/textcore';
import { sheetEngine } from '../wasm/sheet';
import { readSpreadsheet, rowsAsText } from '../lib/sheetdata';
import type * as Charts from '../lib/charts';

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const inr = (n: number) => '₹' + n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dr = (p: number) => inr(p / 100);
function fmtDay(iso: string): string { const [y, m, d] = iso.split('-'); return `${+d} ${MON[+m - 1]} ${y}`; }
function shortMon(iso: string): string { const [y, m] = iso.split('-'); return `${MON[+m - 1]} '${y.slice(2)}`; }
function shortINR(n: number): string {
  const a = Math.abs(n);
  if (a >= 1e7) return '₹' + (n / 1e7).toFixed(a >= 1e8 ? 0 : 1) + 'Cr';
  if (a >= 1e5) return '₹' + (n / 1e5).toFixed(a >= 1e6 ? 0 : 1) + 'L';
  if (a >= 1e3) return '₹' + (n / 1e3).toFixed(a >= 1e4 ? 0 : 1) + 'k';
  return '₹' + n.toFixed(0);
}

// a tiny made-up passbook so the tab can be tried with no file: two financial years, one missing month (Nov 2023),
// one credited late (Jan 2024), the interest credited at each 31 March.
function sampleCsv(): string {
  const EE = '1,800.00', ER = '550.00', EPS = '1,250.00';
  const out: string[] = ['Wage Month,Transaction Date,Transaction Type,Employee Share,Employer Share,Pension Share'];
  out.push(',01-04-2023,OB,"50,000.00","38,000.00",0.00');
  for (let y = 2023, m = 4, i = 0; i < 24; i++, (m === 12 ? (m = 1, y++) : m++)) {
    if (y === 2023 && m === 11) continue;                         // Nov 2023 missing
    const cy = m === 12 ? y + 1 : y, cm = m === 12 ? 1 : m + 1;
    let credit = `15-${String(cm).padStart(2, '0')}-${cy}`;
    if (y === 2024 && m === 1) credit = '10-05-2024';             // credited late
    out.push(`${MON[m - 1]}-${y},${credit},Cont. For Due-Month ${String(m).padStart(2, '0')}${y},"${EE}","${ER}","${EPS}"`);
  }
  out.push(',31-03-2024,Int. Updated upto 31/03/2024,"5,000.00","3,800.00",0.00');
  out.push(',31-03-2025,Int. Updated upto 31/03/2025,"6,500.00","4,900.00",0.00');
  out.push(',,Total Contributions,"41,400.00","12,650.00","28,750.00"');
  return out.join('\n');
}

export const mount: Mount = (root) => {
  let charts: typeof Charts | null = null;
  const drawn: Charts.Drawn[] = [];
  let seq = 0, gone = false;
  onLeave('epf-passbook', () => { gone = true; for (const d of drawn) try { d.dispose(); } catch { /* */ } drawn.length = 0; });

  const prog = h('p', { class: 'small ep-prog', role: 'status', 'aria-live': 'polite' });
  const pasteArea = h('textarea', { class: 'input textarea ep-paste', rows: '3', spellcheck: 'false', 'aria-label': 'Paste passbook rows here', placeholder: 'Or paste rows copied from your EPFO passbook / Excel here, then “Read this text”.' }) as HTMLTextAreaElement;
  const pick = filePicker({
    accept: '.pdf,.xlsx,.xlsm,.xlsb,.xls,.ods,.csv,.tsv,.txt',
    label: 'Choose an EPF passbook', hint: 'the PDF from the EPFO member portal / UMANG, or Excel / CSV — or drop here',
    onFiles: ([f]) => f && onFile(f),
  });
  const readBtn = button('Read this text', () => { const t = pasteArea.value.trim(); if (t) fromPaste(t); else toast('Paste some rows first.', 'info'); }, { icon: 'FileText' });
  const sampleBtn = button('Try a sample', () => fromPaste(sampleCsv()), { variant: 'ghost', small: true, icon: 'Sparkles' });
  const asker = passwordAsker();

  const inCard = card('The passbook',
    pick,
    asker.el,
    h('div', { class: 'ep-or' }, 'or'),
    pasteArea,
    actions(readBtn, sampleBtn),
    note('Everything is read on your device — the passbook never leaves it, and nothing is saved. Download your passbook from the EPFO member portal or the UMANG app (one file per employer / member ID).', 'info'),
    prog,
  );

  const results = h('div', { class: 'ep-results', hidden: true });
  root.append(stack(inCard, results));

  // ---- reading a PDF: the PDF Tables engine, the passbook table picked -----------------------------------------
  async function fromPdf(x: LoadedPdf) {
    const my = ++seq;
    prog.textContent = 'Reading the PDF…';
    try {
      const m: any = await mupdf();
      if (gone || my !== seq) return;
      const doc: any = x.doc;
      const n = x.pages;
      const tc = await textcore();
      if (gone || my !== seq) return;
      const pdf = doc.asPDF?.() ?? doc;
      const pages: Array<{ words: ReturnType<typeof pageWords>; rules: number[][] }> = [];
      let scanned = 0;
      for (let i = 0; i < n; i++) {
        if (gone || my !== seq) return;
        const page = doc.loadPage(i);
        prog.textContent = `Reading the PDF… page ${i + 1} of ${n}`;
        if (pageKind(page).scanned) { scanned++; continue; }
        const rl = readRules(m, page, pdf);
        pages.push({ words: pageWords(page), rules: rulesOf(rl) });
        rl.release();
        if (i % 4 === 3) await new Promise((r) => setTimeout(r));
      }
      const tables = joinPages(pages.flatMap((p, i) => pageTables(p.words, p.rules, i, (w, nm, r) => tc.tables(w, nm, r))));
      const best = pickTable(tables);
      if (!best) {
        prog.textContent = ''; results.hidden = true;
        toast(scanned === n && n > 0 ? 'This looks like a scanned passbook — open it in PDF Tables → Excel first, then bring the Excel here.' : 'No passbook table was found in this PDF. Try the Excel the EPFO portal also offers.', 'info');
        return;
      }
      show(E.analyse(best.head, best.rows, best.col), x.name, scanned);
    } catch (e) { prog.textContent = ''; if (!gone) toast(errMsg(e), 'err'); }
  }

  function pickTable(tables: Array<{ head: string[]; rows: string[][] }>) {
    let best: { head: string[]; rows: string[][]; col: E.EpfCol } | null = null, bestN = 0;
    for (const t of tables) {
      const col = E.mapColumns(t.head, t.rows);
      if (col.text < 0 || (col.eeDep < 0 && col.erDep < 0 && col.epsDep < 0)) continue;
      const { rows } = E.parseRows(t.head, t.rows, col);
      const relevant = rows.filter((r) => r.type === 'contribution' || r.type === 'vpf' || r.type === 'interest' || r.type === 'opening' || r.type === 'transfer').length;
      if (relevant > bestN) { bestN = relevant; best = { head: t.head, rows: t.rows, col }; }
    }
    return bestN >= 1 ? best : null;
  }

  // ---- Excel / CSV / paste --------------------------------------------------------------------------------------
  async function onFile(f: File) {
    const name = f.name, lc = name.toLowerCase();
    if (lc.endsWith('.pdf')) { const x = await openWithPassword(f, asker.ask); if (x) fromPdf(x); return; }
    const bytes = new Uint8Array(await f.arrayBuffer());
    const my = ++seq;
    prog.textContent = 'Reading the file…';
    try {
      const sh = await sheetEngine();
      if (gone || my !== seq) return;
      const r = readSpreadsheet(bytes, name, sh);
      const best = bestSheet(r.book.sheets.map((s) => rowsAsText(s.rows)));
      if (!best) { prog.textContent = ''; toast('No passbook rows were found in this file.', 'info'); return; }
      show(best.a, name, 0);
    } catch (e) { prog.textContent = ''; if (!gone) toast(errMsg(e), 'err'); }
  }

  async function fromPaste(text: string) {
    const my = ++seq;
    prog.textContent = 'Reading the rows…';
    try {
      const sh = await sheetEngine();
      if (gone || my !== seq) return;
      const book = sh.csv(new TextEncoder().encode(text.replace(/^﻿/, '')), text.includes('\t') ? '\t' : '');
      const best = bestSheet([rowsAsText(book.sheets[0]?.rows ?? [])]);
      if (!best) { prog.textContent = ''; toast('These rows do not look like an EPF passbook (a wage month or a date column and the share amounts are needed).', 'info'); return; }
      show(best.a, 'pasted passbook', 0);
    } catch (e) { prog.textContent = ''; if (!gone) toast(errMsg(e), 'err'); }
  }

  function bestSheet(grids: string[][][]) {
    let best: { a: E.EpfAnalysis } | null = null, bestN = 0;
    for (const g of grids) {
      const { head, body } = splitHeader(g);
      const a = E.analyse(head, body);
      const relevant = a.byMonth.length + a.yearlyInterest.length + a.rows.filter((r) => r.type === 'opening' || r.type === 'transfer' || r.type === 'withdrawal').length;
      if (relevant > bestN) { bestN = relevant; best = { a }; }
    }
    return bestN >= 1 ? best : null;
  }

  // find the header row (EPFO puts member-info rows above it); everything after it is the body
  function splitHeader(rows: string[][]): { head: string[]; body: string[][] } {
    const headerish = (r: string[]) => r.filter((c) => /wage\s*month|^month$|particular|transaction\s*(type|date)|employee|employer|pension|deposit|withdraw|\bee\b|\ber\b|\beps\b/i.test((c || '').trim())).length >= 2;
    for (let i = 0; i < Math.min(rows.length, 25); i++) if (headerish(rows[i])) return { head: rows[i], body: rows.slice(i + 1) };
    return { head: [], body: rows };
  }

  // ---- rendering -----------------------------------------------------------------------------------------------
  async function show(a: E.EpfAnalysis, name: string, scanned: number) {
    prog.textContent = '';
    for (const d of drawn) try { d.dispose(); } catch { /* */ } drawn.length = 0;
    if (!a.rows.length || (!a.months && !a.yearlyInterest.length)) { results.hidden = true; toast('No EPF transactions were found.', 'info'); return; }
    if (!charts) charts = await import('../lib/charts');
    const cs = getComputedStyle(document.body);
    const fg = cs.getPropertyValue('--text').trim() || '#111827', sub = cs.getPropertyValue('--hint').trim() || '#6b7280', grid = cs.getPropertyValue('--border').trim() || '#e5e7eb';

    clear(results);
    const base = stem(baseName(name));

    // summary
    const span = a.from && a.to ? ` · ${E.monthName(a.from)} – ${E.monthName(a.to)}` : '';
    const sum = card('Summary',
      h('p', { class: 'ep-sum' }, h('strong', null, `${a.months} contribution month${a.months === 1 ? '' : 's'}`), span),
      h('div', { class: 'ep-stats' },
        stat('PF balance', dr(a.pfBalance), 'big'),
        stat('Employee share', dr(a.totalEE)),
        stat('Employer share', dr(a.totalER)),
        stat('Interest', dr(a.totalInterest)),
        stat('Pension (EPS)', dr(a.totalEPS)),
        a.withdrawals ? stat('Withdrawn', dr(a.withdrawals), 'out') : null,
      ),
      scanned ? note(`${scanned} scanned page${scanned > 1 ? 's were' : ' was'} skipped. For a scanned passbook, open it in PDF Tables → Excel first.`, 'warn') : null,
      a.problems.length ? note(`${a.problems.length} row${a.problems.length > 1 ? 's were' : ' was'} left out (not a transaction).`, 'info') : null,
      note('The figures are read automatically from your passbook — check them against the EPFO figures. The PF balance is employee + employer share + interest. The pension (EPS) amount is the sum of the monthly pension contributions: EPFO pays it as a monthly pension and credits no interest on it, so your actual pension value differs.', 'info'),
    );

    // the balance over the years
    const balBox = h('div', { class: 'ep-chart', role: 'img', 'aria-label': 'The PF and pension balance over time' });
    const chartCard = a.balance.length >= 2 ? card('Balance over the years', balBox) : null;

    // gaps & late credits
    let gapsCard: HTMLElement | null = null;
    if (a.missing.length || a.late.length) {
      gapsCard = card('Gaps & late credits',
        a.missing.length ? h('p', { class: 'ep-gap' }, h('strong', null, `No contribution recorded for ${a.missing.length} month${a.missing.length === 1 ? '' : 's'}: `), a.missing.map(E.monthName).join(', ') + '.') : null,
        a.late.length ? h('div', null,
          h('p', { class: 'ep-gap' }, h('strong', null, `${a.late.length} contribution${a.late.length === 1 ? ' was' : 's were'} credited well after being due:`)),
          h('ul', { class: 'ep-list' }, ...a.late.slice(0, 20).map((l) => h('li', null,
            h('span', { class: 'ep-rp' }, E.monthName(l.month)),
            h('span', { class: 'ep-rk' }, `credited ${fmtDay(l.date)} — about ${l.days} day${l.days === 1 ? '' : 's'} late`)))),
        ) : null,
        note('EPF is due by the 15th of the month after the wage month. A gap, or a credit much later than that, can mean the employer did not deposit on time — worth checking with them or on the EPFO portal.', 'info'),
      );
    } else if (a.months >= 2) {
      gapsCard = card('Gaps & late credits', note('Every month from ' + E.monthName(a.from!) + ' to ' + E.monthName(a.to!) + ' has a contribution, and none was credited unusually late.', 'ok'));
    }

    // by financial year
    const yearCard = a.byYear.length ? card('By financial year',
      tableWrap('By financial year', h('table', { class: 'ep-table' },
        h('thead', null, h('tr', null, th('Financial year'), th('Employee', 'ep-ar'), th('Employer', 'ep-ar'), th('Pension', 'ep-ar'), th('Interest', 'ep-ar'), th('PF closing', 'ep-ar'))),
        h('tbody', null, ...a.byYear.map((y) => h('tr', null,
          h('td', null, E.fyLabel(y.fy)),
          h('td', { class: 'ep-ar' }, dr(y.ee)), h('td', { class: 'ep-ar' }, dr(y.er)), h('td', { class: 'ep-ar' }, dr(y.eps)),
          h('td', { class: 'ep-ar' }, y.interest ? dr(y.interest) : '—'),
          h('td', { class: 'ep-ar ep-bal' }, dr(y.closing))))))),
    ) : null;

    // contributions by month
    const monthCard = a.byMonth.length ? card('Contributions by month',
      tableWrap('Contributions by month', h('table', { class: 'ep-table' },
        h('thead', null, h('tr', null, th('Wage month'), th('Employee', 'ep-ar'), th('Employer', 'ep-ar'), th('Pension', 'ep-ar'), th('Total', 'ep-ar'), th('Credited'))),
        h('tbody', null, ...a.byMonth.map((mo) => h('tr', { class: a.missing.includes(mo.month) ? '' : undefined },
          h('td', null, E.monthName(mo.month)),
          h('td', { class: 'ep-ar' }, dr(mo.ee)), h('td', { class: 'ep-ar' }, dr(mo.er)), h('td', { class: 'ep-ar' }, dr(mo.eps)),
          h('td', { class: 'ep-ar' }, dr(mo.total)),
          h('td', { class: 'ep-td-date' }, mo.date ? fmtDay(mo.date) : '—')))))),
    ) : null;

    // all transactions
    const filterInp = input({ placeholder: 'Filter transactions…', attrs: { class: 'input ep-filter', 'aria-label': 'Filter transactions', autocomplete: 'off' } }) as HTMLInputElement;
    const tbody = h('tbody');
    const txTable = tableWrap('Transactions', h('table', { class: 'ep-table' },
      h('thead', null, h('tr', null, th('Type'), th('Wage month'), th('Date'), th('Particulars'), th('Employee', 'ep-ar'), th('Employer', 'ep-ar'), th('Pension', 'ep-ar'))),
      tbody));
    const shownNote = h('p', { class: 'small' });
    const dlActions = actions(
      button('Save as Excel', () => saveXlsx(a, base), { variant: 'primary', icon: 'Sheet' }),
      button('Save CSV', () => saveCsv(a, base), { icon: 'Download' }),
      button('Copy summary', () => copySummary(a), { icon: 'Copy', small: true }),
    );
    const txCard = card('All transactions', filterInp, txTable, shownNote, dlActions);
    const renderRows = () => {
      const q = filterInp.value.trim().toLowerCase();
      const list = q ? a.rows.filter((r) => rowText(r).toLowerCase().includes(q)) : a.rows;
      const cap = Math.min(list.length, 400);
      clear(tbody);
      for (let i = 0; i < cap; i++) tbody.append(txRow(list[i]));
      shownNote.textContent = list.length > cap ? `Showing ${cap} of ${list.length.toLocaleString('en-IN')} — narrow with the filter, or save the full list.` : `${list.length.toLocaleString('en-IN')} row${list.length === 1 ? '' : 's'}.`;
    };
    filterInp.addEventListener('input', renderRows);
    renderRows();

    results.append(sum, ...(chartCard ? [chartCard] : []), ...(gapsCard ? [gapsCard] : []), ...(yearCard ? [yearCard] : []), ...(monthCard ? [monthCard] : []), txCard);
    results.hidden = false;

    // draw the balance line (after it is in the DOM so it has a size)
    if (chartCard) {
      const pts = a.balance;
      drawn.push(charts.drawChart(balBox, {
        aria: { enabled: true },
        title: { text: 'PF and pension balance over time', left: 'center', top: 6, textStyle: { color: fg, fontSize: 14, fontWeight: 600 } },
        tooltip: { trigger: 'axis', valueFormatter: (v: number) => inr(v) },
        legend: { top: 30, textStyle: { color: fg }, data: ['PF balance', 'Pension (EPS)'] },
        grid: { left: 64, right: 18, top: 60, bottom: 54, containLabel: true },
        xAxis: { type: 'category', data: pts.map((p) => shortMon(p.date)), axisLabel: { color: sub, rotate: 40, hideOverlap: true }, axisLine: { lineStyle: { color: grid } } },
        yAxis: { type: 'value', axisLabel: { color: sub, formatter: (v: number) => shortINR(v) }, splitLine: { lineStyle: { color: grid } } },
        series: [
          { type: 'line', name: 'PF balance', smooth: false, symbol: 'none', lineStyle: { width: 2, color: '#2563eb' }, itemStyle: { color: '#2563eb' }, areaStyle: { color: 'rgba(37,99,235,0.12)' }, data: pts.map((p) => p.pf / 100) },
          { type: 'line', name: 'Pension (EPS)', smooth: false, symbol: 'none', lineStyle: { width: 2, color: '#16a34a' }, itemStyle: { color: '#16a34a' }, data: pts.map((p) => p.pension / 100) },
        ],
      }));
    }
    reveal(results);
  }

  // ---- downloads -----------------------------------------------------------------------------------------------
  function txRows(a: E.EpfAnalysis): string[][] {
    const amt = (p: number) => p ? (p / 100).toFixed(2) : '';
    return [['Type', 'Wage month', 'Date', 'Particulars', 'Employee', 'Employer', 'Pension'],
      ...a.rows.map((r) => [E.TYPE_LABEL[r.type], r.wageMonth || '', r.date || '', r.particulars, amt(r.ee), amt(r.er), amt(r.eps)])];
  }
  async function saveXlsx(a: E.EpfAnalysis, base: string) {
    const sh = await sheetEngine();
    const book = {
      sheets: [
        { name: 'Transactions', rows: txRows(a) },
        { name: 'By month', rows: [['Wage month', 'Employee', 'Employer', 'Pension', 'Total', 'Credited'], ...a.byMonth.map((m) => [m.month, (m.ee / 100).toFixed(2), (m.er / 100).toFixed(2), (m.eps / 100).toFixed(2), (m.total / 100).toFixed(2), m.date || ''])] },
        { name: 'By year', rows: [['Financial year', 'Employee', 'Employer', 'Pension', 'Interest', 'PF closing'], ...a.byYear.map((y) => [y.fy, (y.ee / 100).toFixed(2), (y.er / 100).toFixed(2), (y.eps / 100).toFixed(2), (y.interest / 100).toFixed(2), (y.closing / 100).toFixed(2)])] },
        { name: 'Summary', rows: [['Item', 'Amount'], ['Employee share', (a.totalEE / 100).toFixed(2)], ['Employer share', (a.totalER / 100).toFixed(2)], ['Pension (EPS)', (a.totalEPS / 100).toFixed(2)], ['Interest', (a.totalInterest / 100).toFixed(2)], ['Withdrawn', (a.withdrawals / 100).toFixed(2)], ['PF balance', (a.pfBalance / 100).toFixed(2)], ['Contribution months', String(a.months)], ['Missing months', a.missing.join(' ')]] },
      ],
    };
    const bytes = sh.xlsx(book, { numbers: true, dates: true, header: true });
    downloadBlob(new Blob([bytes as BlobPart], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `${base}-epf.xlsx`);
  }
  async function saveCsv(a: E.EpfAnalysis, base: string) {
    const sh = await sheetEngine();
    const csv = '﻿' + sh.csvWrite(txRows(a));
    shareOrDownload(new Blob([csv], { type: 'text/csv' }), `${base}-epf.csv`);
  }
  function copySummary(a: E.EpfAnalysis) {
    const lines = [
      `EPF passbook: ${a.months} contribution months${a.from ? `, ${E.monthName(a.from)} – ${E.monthName(a.to!)}` : ''}`,
      `Employee ${dr(a.totalEE)} · Employer ${dr(a.totalER)} · Pension (EPS) ${dr(a.totalEPS)} · Interest ${dr(a.totalInterest)}`,
      `PF balance: ${dr(a.pfBalance)}${a.withdrawals ? ` · Withdrawn ${dr(a.withdrawals)}` : ''}`,
      '', 'By financial year:',
      ...a.byYear.map((y) => `  ${E.fyLabel(y.fy)}: employee ${dr(y.ee)}, employer ${dr(y.er)}, pension ${dr(y.eps)}, interest ${dr(y.interest)} — PF closing ${dr(y.closing)}`),
    ];
    if (a.missing.length) lines.push('', `No contribution for: ${a.missing.map(E.monthName).join(', ')}`);
    if (a.late.length) lines.push('', 'Credited late: ' + a.late.map((l) => `${E.monthName(l.month)} (${l.days}d)`).join(', '));
    copy(lines.join('\n'));
  }

  function rowText(r: E.EpfRow) { return `${E.TYPE_LABEL[r.type]} ${r.wageMonth || ''} ${r.date || ''} ${r.particulars}`; }
  function txRow(r: E.EpfRow) {
    const amt = (p: number) => p ? h('span', { class: p < 0 ? 'ep-out' : undefined }, (p < 0 ? '−' : '') + inr(Math.abs(p) / 100)) : h('span', { class: 'ep-zero' }, '—');
    return h('tr', { title: r.particulars },
      h('td', null, h('span', { class: 'ep-chip' }, E.TYPE_LABEL[r.type])),
      h('td', { class: 'ep-td-date' }, r.wageMonth ? E.monthName(r.wageMonth) : '—'),
      h('td', { class: 'ep-td-date' }, r.date ? fmtDay(r.date) : '—'),
      h('td', { class: 'ep-part' }, r.particulars || '—'),
      h('td', { class: 'ep-ar' }, amt(r.ee)), h('td', { class: 'ep-ar' }, amt(r.er)), h('td', { class: 'ep-ar' }, amt(r.eps)));
  }
};

const stat = (label: string, value: string, mod?: 'big' | 'out') => h('div', { class: ['ep-stat', mod === 'big' && 'ep-stat-big'] }, h('div', { class: 'ep-stat-l' }, label), h('div', { class: ['ep-stat-v', mod === 'out' && 'ep-out'] }, value));
const th = (label: string, cls?: string) => h('th', { class: cls || undefined, scope: 'col' }, label);
const tableWrap = (label: string, table: HTMLElement) => h('div', { class: 'ep-tablewrap', tabindex: '0', role: 'group', 'aria-label': label }, table);
