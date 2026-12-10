// UPI & Bank Statement Analyser (potentials #193): a statement (PDF, Excel, CSV, or a pasted range) → each UPI / IMPS /
// NEFT / ATM narration decoded, spending by month and by kind, recurring payments, cash withdrawals, the largest
// payments — graphs and an Excel / CSV export. The reading is all on the device: a PDF through the PDF Tables engine
// (MuPDF + textcore), Excel / CSV through sheet.wasm; the analysis is src/lib/statement.ts; the graphs are ECharts.
// Nothing is uploaded or stored.
import './statement.css';
import { h, card, stack, button, filePicker, note, actions, toast, downloadBlob, shareOrDownload, copy, clear, errMsg, reveal, baseName, input, type Mount } from '../ui';
import { onLeave } from '../lifecycle';
import * as S from '../lib/statement';
import { openWithPassword, passwordAsker, stem, type LoadedPdf } from '../lib/pdfui';
import { mupdf } from '../lib/pdf';
import { pageKind } from '../lib/redact';
import { readRules } from '../lib/pdf2epub';
import { pageWords, rulesOf, pageTables, joinPages } from '../lib/pdftables';
import { textcore } from '../wasm/textcore';
import { sheetEngine } from '../wasm/sheet';
import { readSpreadsheet, rowsAsText } from '../lib/sheetdata';
import type * as Charts from '../lib/charts';

const PALETTE = ['#2563eb', '#f97316', '#16a34a', '#dc2626', '#9333ea', '#0891b2', '#ca8a04', '#db2777', '#4b5563', '#65a30d', '#7c3aed', '#0d9488'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const monthLabel = (ym: string) => { const [y, m] = ym.split('-'); return `${MON[+m - 1]} ${y}`; };
const inr = (n: number) => '₹' + n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
function shortINR(n: number): string {
  const a = Math.abs(n);
  if (a >= 1e7) return '₹' + (n / 1e7).toFixed(a >= 1e8 ? 0 : 1) + 'Cr';
  if (a >= 1e5) return '₹' + (n / 1e5).toFixed(a >= 1e6 ? 0 : 1) + 'L';
  if (a >= 1e3) return '₹' + (n / 1e3).toFixed(a >= 1e4 ? 0 : 1) + 'k';
  return '₹' + n.toFixed(0);
}

// a tiny made-up statement so the tab can be tried with no file (CSV, HDFC-style columns)
const SAMPLE = `Date,Narration,Chq/Ref No,Withdrawal Amt.,Deposit Amt.,Closing Balance
01/04/2026,OPENING BALANCE,,,,"1,00,000.00"
02/04/2026,NEFT-ACME0001234-ACME TECHNOLOGIES-SALARY APR,N0401,,"80,000.00","1,80,000.00"
03/04/2026,UPI-SWIGGY-swiggy@ybl-YESB0YBLUPI-412345670001-FOOD,UPI0401,"455.00",,"1,79,545.00"
05/04/2026,ACH D- NETFLIX ENTERTAINMENT SERVICES,ACH041,"199.00",,"1,79,346.00"
07/04/2026,ACH D- BAJAJ FINANCE LTD EMI,ACH042,"5,000.00",,"1,74,346.00"
09/04/2026,UPI/P2M/412345670002/BIGBASKET/UTIB/bigbasket@axl,UPI0402,"1,240.00",,"1,73,106.00"
15/04/2026,ATW/412345670003/SELF/HDFC ATM MUMBAI,ATM041,"10,000.00",,"1,63,106.00"
20/04/2026,UPI/DR/412345670004/PRIYA SHARMA/HDFC/priya@okhdfcbank,UPI0403,"1,000.00",,"1,62,106.00"
02/05/2026,NEFT-ACME0001234-ACME TECHNOLOGIES-SALARY MAY,N0501,,"80,000.00","2,42,106.00"
05/05/2026,ACH D- NETFLIX ENTERTAINMENT SERVICES,ACH051,"199.00",,"2,41,907.00"
07/05/2026,ACH D- BAJAJ FINANCE LTD EMI,ACH052,"5,000.00",,"2,36,907.00"
11/05/2026,UPI-ZOMATO-zomato@paytm-YESB0YBLUPI-412345670005-ORDER,UPI0501,"620.00",,"2,36,287.00"
14/05/2026,UPI/P2M/412345670006/IRCTC/SBIN/irctc@sbi,UPI0502,"2,150.00",,"2,34,137.00"
15/05/2026,ATW/412345670007/SELF/HDFC ATM MUMBAI,ATM051,"10,000.00",,"2,24,137.00"
20/05/2026,UPI/DR/412345670008/PRIYA SHARMA/HDFC/priya@okhdfcbank,UPI0503,"1,000.00",,"2,23,137.00"
02/06/2026,NEFT-ACME0001234-ACME TECHNOLOGIES-SALARY JUN,N0601,,"80,000.00","3,03,137.00"
05/06/2026,ACH D- NETFLIX ENTERTAINMENT SERVICES,ACH061,"199.00",,"3,02,938.00"
07/06/2026,ACH D- BAJAJ FINANCE LTD EMI,ACH062,"5,000.00",,"2,97,938.00"
12/06/2026,UPI/P2M/412345670009/AMAZON/UTIB/amazon@apl,UPI0601,"3,499.00",,"2,94,439.00"
18/06/2026,POS 412345 RELIANCE DIGITAL BANGALORE,POS061,"7,999.00",,"2,86,440.00"
20/06/2026,UPI/DR/412345670010/PRIYA SHARMA/HDFC/priya@okhdfcbank,UPI0602,"1,000.00",,"2,85,440.00"
28/06/2026,SMS CHG 01-06-2026 TO 30-06-2026 INCL GST,CHG061,"35.40",,"2,85,404.60"`;

export const mount: Mount = (root) => {
  let charts: typeof Charts | null = null;
  const drawn: Charts.Drawn[] = [];
  let seq = 0, gone = false;
  onLeave('statement', () => { gone = true; for (const d of drawn) try { d.dispose(); } catch { /* */ } drawn.length = 0; });

  const prog = h('p', { class: 'small st-prog', role: 'status', 'aria-live': 'polite' });
  const pasteArea = h('textarea', { class: 'input textarea st-paste', rows: '3', spellcheck: 'false', 'aria-label': 'Paste statement rows here', placeholder: 'Or paste rows copied from Excel / a statement here, then “Read this text”.' }) as HTMLTextAreaElement;
  const pick = filePicker({
    accept: '.pdf,.xlsx,.xlsm,.xlsb,.xls,.ods,.csv,.tsv,.txt',
    label: 'Choose a statement', hint: 'PDF, Excel or CSV — or drop here',
    onFiles: ([f]) => f && onFile(f),
  });
  const readBtn = button('Read this text', () => { const t = pasteArea.value.trim(); if (t) fromPaste(t); else toast('Paste some rows first.', 'info'); }, { icon: 'FileText' });
  const sampleBtn = button('Try a sample', () => fromPaste(SAMPLE), { variant: 'ghost', small: true, icon: 'Sparkles' });
  const asker = passwordAsker();

  const inCard = card('The statement',
    pick,
    asker.el,
    h('div', { class: 'st-or' }, 'or'),
    pasteArea,
    actions(readBtn, sampleBtn),
    note('Everything is read on your device — the file never leaves it, and nothing is saved. A password-protected PDF asks for its password here.', 'info'),
    prog,
  );

  const results = h('div', { class: 'st-results', hidden: true });
  root.append(stack(inCard, results));

  // ---- reading a PDF: the PDF Tables engine, the transaction table picked --------------------------------------
  async function fromPdf(x: LoadedPdf) {
    const my = ++seq;
    prog.textContent = 'Reading the PDF…';
    try {
      const m: any = await mupdf();
      if (gone || my !== seq) return;
      const doc: any = x.doc;                 // already opened and unlocked by openWithPassword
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
        if (pageKind(page).scanned) { scanned++; continue; }      // scanned statements: see the note below
        const rl = readRules(m, page, pdf);
        pages.push({ words: pageWords(page), rules: rulesOf(rl) });
        rl.release();
        if (i % 4 === 3) await new Promise((r) => setTimeout(r));
      }
      const tables = joinPages(pages.flatMap((p, i) => pageTables(p.words, p.rules, i, (w, nm, r) => tc.tables(w, nm, r))));
      const best = pickTable(tables);
      if (!best) {
        prog.textContent = '';
        results.hidden = true;
        toast(scanned === n && n > 0 ? 'This looks like a scanned statement — open it in PDF Tables → Excel first, then bring the Excel here.' : 'No transaction table was found in this PDF. Try the Excel or CSV your bank also offers.', 'info');
        return;
      }
      show(S.analyse(best.head, best.rows, best.col), x.name, scanned);
    } catch (e) {
      prog.textContent = '';
      if (!gone) toast(errMsg(e), 'err');
    }
  }

  function pickTable(tables: Array<{ head: string[]; rows: string[][] }>) {
    let best: { head: string[]; rows: string[][]; col: S.ColMap } | null = null, bestN = 0;
    for (const t of tables) {
      const col = S.mapColumns(t.head, t.rows);
      if (col.date < 0 || (col.debit < 0 && col.credit < 0 && col.amount < 0)) continue;
      const { txns } = S.buildTransactions(t.head, t.rows, col);
      if (txns.length > bestN) { bestN = txns.length; best = { head: t.head, rows: t.rows, col }; }
    }
    return bestN >= 1 ? best : null;
  }

  // ---- Excel / CSV / paste --------------------------------------------------------------------------------------
  async function onFile(f: File) {
    const name = f.name, lc = name.toLowerCase();
    if (lc.endsWith('.pdf')) {
      const x = await openWithPassword(f, asker.ask);
      if (x) fromPdf(x);
      return;
    }
    const bytes = new Uint8Array(await f.arrayBuffer());
    const my = ++seq;
    prog.textContent = 'Reading the file…';
    try {
      const sh = await sheetEngine();
      if (gone || my !== seq) return;
      const r = readSpreadsheet(bytes, name, sh);
      const best = bestSheet(r.book.sheets.map((s) => rowsAsText(s.rows)));
      if (!best) { prog.textContent = ''; toast('No transactions were found in this file.', 'info'); return; }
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
      if (!best) { prog.textContent = ''; toast('These rows do not look like a statement (a date column and an amount are needed).', 'info'); return; }
      show(best.a, 'pasted statement', 0);
    } catch (e) { prog.textContent = ''; if (!gone) toast(errMsg(e), 'err'); }
  }

  // the sheet (or the only pasted grid) with the most transactions
  function bestSheet(grids: string[][][]) {
    let best: { a: S.Analysis } | null = null, bestN = 0;
    for (const g of grids) {
      const { head, body } = splitHeader(g);
      const a = S.analyse(head, body);
      if (a.count > bestN) { bestN = a.count; best = { a }; }
    }
    return bestN >= 1 ? best : null;
  }

  // find the header row (banks put account-info rows above it); everything after it is the body
  function splitHeader(rows: string[][]): { head: string[]; body: string[][] } {
    const headerish = (r: string[]) => r.filter((c) => /date|narrat|descri|particular|debit|credit|withdraw|deposit|balance|^amount|chq|ref/i.test((c || '').trim())).length >= 2;
    for (let i = 0; i < Math.min(rows.length, 20); i++) if (headerish(rows[i])) return { head: rows[i], body: rows.slice(i + 1) };
    return { head: [], body: rows };
  }

  // ---- rendering -----------------------------------------------------------------------------------------------
  async function show(a: S.Analysis, name: string, scanned: number) {
    prog.textContent = '';
    for (const d of drawn) try { d.dispose(); } catch { /* */ } drawn.length = 0;
    if (!a.count) { results.hidden = true; toast('No transactions were found.', 'info'); return; }
    if (!charts) charts = await import('../lib/charts');
    const cs = getComputedStyle(document.body);
    const fg = cs.getPropertyValue('--text').trim() || '#111827', sub = cs.getPropertyValue('--hint').trim() || '#6b7280', grid = cs.getPropertyValue('--border').trim() || '#e5e7eb';

    clear(results);
    const base = stem(baseName(name));

    // summary
    const dr = (p: number) => inr(p / 100);
    const span = a.from && a.to ? `${fmtDay(a.from)} – ${fmtDay(a.to)}` : '';
    const sum = card('Summary',
      h('p', { class: 'st-sum' },
        h('strong', null, `${a.count.toLocaleString('en-IN')} transactions`), span ? ` · ${span}` : '',
      ),
      h('div', { class: 'st-stats' },
        stat('Spent', dr(a.totalDebit), 'out'),
        stat('Received', dr(a.totalCredit), 'in'),
        stat('Net', (a.net < 0 ? '−' : '') + inr(Math.abs(a.net) / 100), a.net < 0 ? 'out' : 'in'),
        a.income.count ? stat('Income', dr(a.income.total), 'in') : null,
        a.openingBalance != null ? stat('Opening balance', dr(a.openingBalance)) : null,
        a.closingBalance != null ? stat('Closing balance', dr(a.closingBalance)) : null,
      ),
      scanned ? note(`${scanned} scanned page${scanned > 1 ? 's were' : ' was'} skipped — the figures above are from the readable pages. For a scanned statement, open it in PDF Tables → Excel first.`, 'warn') : null,
      a.problems.length ? note(`${a.problems.length} row${a.problems.length > 1 ? 's were' : ' was'} left out (no date or amount).`, 'info') : null,
      note('Amounts and categories are read automatically and may need a second look — this is a summary, not an audited statement.', 'info'),
    );

    // charts
    const monthBox = h('div', { class: 'st-chart', role: 'img', 'aria-label': 'Spending and income by month' });
    const kindBox = h('div', { class: 'st-chart', role: 'img', 'aria-label': 'Where the money went, by category' });
    const chartCard = card('Graphs', h('div', { class: 'st-charts' }, monthBox, kindBox));

    // recurring
    const rec = a.recurring.slice(0, 20);
    const recCard = card('Recurring payments',
      rec.length ? h('ul', { class: 'st-list' }, ...rec.map((r) => h('li', null,
        h('span', { class: 'st-rp' }, r.party),
        h('span', { class: 'st-rk' }, `${S.KIND_LABEL[r.kind]} · ${r.cadence}${r.auto ? ' · auto-debit' : ''} · ${r.count}×`),
        h('span', { class: 'st-ra' }, dr(r.typical)),
      ))) : note('No clearly recurring payments were found.', 'info'),
      rec.length ? note('A recurring payment is an auto-debit (AutoPay, ACH, EMI), a subscription, or a steady monthly amount to the same payee.', 'info') : null,
    );

    // biggest + cash
    const big = a.largest.slice(0, 10);
    const bigCard = card('Biggest payments & cash',
      h('div', { class: 'st-two' },
        h('div', null, h('h4', { class: 'st-h' }, 'Biggest payments'),
          h('ul', { class: 'st-list' }, ...big.map((t) => h('li', null,
            h('span', { class: 'st-rp' }, t.narration.party || t.text.slice(0, 40)),
            h('span', { class: 'st-rk' }, `${fmtDay(t.date)} · ${S.KIND_LABEL[t.narration.kind]}`),
            h('span', { class: 'st-ra st-out' }, dr(-t.amount)),
          )))),
        h('div', null, h('h4', { class: 'st-h' }, 'Cash withdrawals'),
          h('p', { class: 'st-cash' }, a.cash.count ? `${dr(a.cash.total)} in ${a.cash.count} ATM withdrawal${a.cash.count > 1 ? 's' : ''}` : 'No ATM withdrawals.')),
      ),
    );

    // transactions table
    const filterInp = input({ placeholder: 'Filter transactions…', attrs: { class: 'input st-filter', 'aria-label': 'Filter transactions', autocomplete: 'off' } }) as HTMLInputElement;
    const tbody = h('tbody');
    const table = h('div', { class: 'st-tablewrap', tabindex: '0', role: 'group', 'aria-label': 'Transactions' }, h('table', { class: 'st-table' },
      h('thead', null, h('tr', null, th('Date'), th('To / from'), th('Category'), th('Amount', 'st-ar'), th('Balance', 'st-ar'))),
      tbody));
    const shownNote = h('p', { class: 'small' });
    const dlActions = actions(
      button('Save as Excel', () => saveXlsx(a, base), { variant: 'primary', icon: 'Sheet' }),
      button('Save CSV', () => saveCsv(a, base), { icon: 'Download' }),
      button('Copy summary', () => copySummary(a), { icon: 'Copy', small: true }),
    );
    const txCard = card('Transactions', filterInp, table, shownNote, dlActions);
    const renderRows = () => {
      const q = filterInp.value.trim().toLowerCase();
      const list = q ? a.txns.filter((t) => rowText(t).toLowerCase().includes(q)) : a.txns;
      const cap = Math.min(list.length, 300);
      clear(tbody);
      for (let i = 0; i < cap; i++) tbody.append(txRow(list[i], dr));
      shownNote.textContent = list.length > cap ? `Showing ${cap} of ${list.length.toLocaleString('en-IN')} — narrow with the filter, or save the full list.` : `${list.length.toLocaleString('en-IN')} transaction${list.length === 1 ? '' : 's'}.`;
    };
    filterInp.addEventListener('input', renderRows);
    renderRows();

    results.append(sum, chartCard, recCard, bigCard, txCard);
    results.hidden = false;

    // draw the charts (after they are in the DOM so they have a size)
    const months = a.byMonth;
    drawn.push(charts.drawChart(monthBox, {
      color: PALETTE, aria: { enabled: true },
      title: { text: 'Spending and income by month', left: 'center', top: 6, textStyle: { color: fg, fontSize: 14, fontWeight: 600 } },
      tooltip: { trigger: 'axis', valueFormatter: (v: number) => inr(v) },
      legend: { top: 30, textStyle: { color: fg }, data: ['Spent', 'Received'] },
      grid: { left: 58, right: 16, top: 58, bottom: 40, containLabel: true },
      xAxis: { type: 'category', data: months.map((x) => monthLabel(x.month)), axisLabel: { color: sub }, axisLine: { lineStyle: { color: grid } } },
      yAxis: { type: 'value', axisLabel: { color: sub, formatter: (v: number) => shortINR(v) }, splitLine: { lineStyle: { color: grid } } },
      series: [
        { type: 'bar', name: 'Spent', itemStyle: { color: '#dc2626' }, data: months.map((x) => x.debit / 100) },
        { type: 'bar', name: 'Received', itemStyle: { color: '#16a34a' }, data: months.map((x) => x.credit / 100) },
      ],
    }));
    const top = a.byKind.slice(0, 8), rest = a.byKind.slice(8).reduce((s, k) => s + k.total, 0);
    const kindData = [...top.map((k) => ({ name: S.KIND_LABEL[k.kind], value: k.total / 100 })), ...(rest > 0 ? [{ name: 'Other', value: rest / 100 }] : [])];
    drawn.push(charts.drawChart(kindBox, {
      color: PALETTE, aria: { enabled: true },
      title: { text: 'Where it went', left: 'center', top: 6, textStyle: { color: fg, fontSize: 14, fontWeight: 600 } },
      tooltip: { trigger: 'item', valueFormatter: (v: number) => inr(v) },
      legend: { type: 'scroll', bottom: 2, textStyle: { color: fg } },
      series: [{ type: 'pie', radius: ['42%', '70%'], center: ['50%', '50%'], avoidLabelOverlap: true, label: { color: fg, formatter: (x: { name: string; percent: number }) => (x.percent < 5 ? '' : `${x.name}\n${x.percent.toFixed(0)} %`) }, data: kindData }],
    }));
    reveal(results);
  }

  // ---- downloads -----------------------------------------------------------------------------------------------
  async function saveXlsx(a: S.Analysis, base: string) {
    const sh = await sheetEngine();
    const book = {
      sheets: [
        { name: 'Transactions', rows: [['Date', 'Narration', 'To / from', 'Category', 'Channel', 'Bank', 'App', 'Reference', 'Debit', 'Credit', 'Balance'], ...a.txns.map((t) => [t.date, t.text, t.narration.party || '', S.KIND_LABEL[t.narration.kind], S.CHANNEL_LABEL[t.narration.channel], t.narration.bank || '', t.narration.app || '', t.narration.ref || t.ref || '', t.amount < 0 ? (-t.amount / 100).toFixed(2) : '', t.amount > 0 ? (t.amount / 100).toFixed(2) : '', t.balance != null ? (t.balance / 100).toFixed(2) : ''])] },
        { name: 'By month', rows: [['Month', 'Spent', 'Received', 'Net'], ...a.byMonth.map((m) => [m.month, (m.debit / 100).toFixed(2), (m.credit / 100).toFixed(2), (m.net / 100).toFixed(2)])] },
        { name: 'By category', rows: [['Category', 'Spent', 'Transactions'], ...a.byKind.map((k) => [S.KIND_LABEL[k.kind], (k.total / 100).toFixed(2), String(k.count)])] },
        { name: 'Recurring', rows: [['Payee', 'Category', 'Cadence', 'Typical amount', 'Times', 'Auto-debit'], ...a.recurring.map((r) => [r.party, S.KIND_LABEL[r.kind], r.cadence, (r.typical / 100).toFixed(2), String(r.count), r.auto ? 'yes' : ''])] },
      ],
    };
    const bytes = sh.xlsx(book, { numbers: true, dates: true, header: true });
    downloadBlob(new Blob([bytes as BlobPart], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `${base}-analysis.xlsx`);
  }
  async function saveCsv(a: S.Analysis, base: string) {
    const sh = await sheetEngine();
    const rows = [['Date', 'Narration', 'To / from', 'Category', 'Channel', 'Bank', 'Reference', 'Debit', 'Credit', 'Balance'], ...a.txns.map((t) => [t.date, t.text, t.narration.party || '', S.KIND_LABEL[t.narration.kind], S.CHANNEL_LABEL[t.narration.channel], t.narration.ref || t.ref || '', t.amount < 0 ? (-t.amount / 100).toFixed(2) : '', t.amount > 0 ? (t.amount / 100).toFixed(2) : '', t.balance != null ? (t.balance / 100).toFixed(2) : ''])];
    const csv = '﻿' + sh.csvWrite(rows);
    shareOrDownload(new Blob([csv], { type: 'text/csv' }), `${base}-transactions.csv`);
  }
  function copySummary(a: S.Analysis) {
    const dr = (p: number) => inr(p / 100);
    const lines = [
      `Statement: ${a.count} transactions${a.from ? `, ${fmtDay(a.from)} – ${fmtDay(a.to!)}` : ''}`,
      `Spent ${dr(a.totalDebit)} · Received ${dr(a.totalCredit)} · Net ${(a.net < 0 ? '−' : '') + inr(Math.abs(a.net) / 100)}`,
      '', 'Where it went:',
      ...a.byKind.slice(0, 8).map((k) => `  ${S.KIND_LABEL[k.kind]}: ${dr(k.total)} (${k.count})`),
      '', 'Recurring:',
      ...a.recurring.slice(0, 12).map((r) => `  ${r.party} — ${S.KIND_LABEL[r.kind]}, ${r.cadence}, ${dr(r.typical)}${r.auto ? ', auto' : ''}`),
      `Cash (ATM): ${dr(a.cash.total)} in ${a.cash.count}`,
    ];
    copy(lines.join('\n'));
  }

  function rowText(t: S.Txn) { return `${t.date} ${t.text} ${t.narration.party || ''} ${S.KIND_LABEL[t.narration.kind]}`; }
  function txRow(t: S.Txn, dr: (p: number) => string) {
    const nn = t.narration;
    const sub = [S.CHANNEL_LABEL[nn.channel], nn.bank, nn.app].filter(Boolean).join(' · ');
    return h('tr', { title: t.text },
      h('td', { class: 'st-td-date' }, fmtDay(t.date)),
      h('td', null, h('div', { class: 'st-party' }, nn.party || t.text.slice(0, 48)), sub ? h('div', { class: 'st-sub' }, sub) : null),
      h('td', null, h('span', { class: 'st-chip' }, S.KIND_LABEL[nn.kind])),
      h('td', { class: ['st-ar', t.amount < 0 ? 'st-out' : 'st-in'] }, (t.amount < 0 ? '−' : '+') + inr(Math.abs(t.amount) / 100)),
      h('td', { class: 'st-ar st-bal' }, t.balance != null ? inr(t.balance / 100) : ''),
    );
  }
};

const stat = (label: string, value: string, dir?: 'in' | 'out') => h('div', { class: 'st-stat' }, h('div', { class: 'st-stat-l' }, label), h('div', { class: ['st-stat-v', dir === 'in' && 'st-in', dir === 'out' && 'st-out'] }, value));
const th = (t: string, cls?: string) => h('th', cls ? { class: cls } : null, t);
function fmtDay(iso: string): string { const [y, m, d] = iso.split('-'); return `${+d} ${MON[+m - 1]} ${y}`; }
