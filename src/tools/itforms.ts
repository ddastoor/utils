// Form 16 / AIS / 26AS Reader (potentials #191): drop the three income-tax documents a salaried taxpayer gathers before
// filing — Form 16 (the TDS certificate), Form 26AS (the tax statement) and the AIS (Annual Information Statement) — and
// see the salary and deductions, the TDS by quarter and by deductor across all three, and what to put right before
// filing (TDS that does not match, a deductor or income the Form 16 does not cover — bank interest, dividend). No tax is
// worked out. Everything is read on the device: a PDF through the PDF Tables engine (MuPDF + textcore), an AIS JSON
// read directly; the reading and reconciliation are src/lib/itforms.ts. Nothing is uploaded or stored.
import './itforms.css';
import { h, card, stack, button, filePicker, note, actions, toast, copy, clear, errMsg, reveal, downloadBlob, type Mount } from '../ui';
import * as I from '../lib/itforms';
import { openWithPassword, passwordAsker } from '../lib/pdfui';
import { mupdf } from '../lib/pdf';
import { pageKind } from '../lib/redact';
import { readRules } from '../lib/pdf2epub';
import { pageWords, rulesOf, pageTables, joinPages } from '../lib/pdftables';
import { textcore } from '../wasm/textcore';

const KIND_LABEL: Record<I.DocKind, string> = { form16: 'Form 16', form26as: 'Form 26AS', ais: 'AIS', unknown: 'document' };

export const mount: Mount = (root) => {
  let seq = 0, gone = false;
  const state: { form16: I.Form16 | null; f26: I.Form26AS | null; ais: I.AIS | null } = { form16: null, f26: null, ais: null };
  const names: Partial<Record<Exclude<I.DocKind, 'unknown'>, string>> = {};

  const prog = h('p', { class: 'small it-prog', role: 'status', 'aria-live': 'polite' });
  const asker = passwordAsker();
  const pick = filePicker({
    accept: '.pdf,.json',
    multiple: true,
    label: 'Choose your documents',
    hint: 'Form 16, Form 26AS and AIS — PDF (or the AIS JSON). Drop them here.',
    onFiles: async (files) => { for (const f of files) await onFile(f); },  // one at a time: the "newest wins" guard cancels overlapping reads
  });

  const inCard = card('Your income-tax documents',
    pick,
    asker.el,
    note('Add your Form 16, Form 26AS and the AIS — one, two or all three. Everything is read on your device; the files never leave it, and nothing is saved. A password-protected Form 16 / AIS asks for its password here (the AIS PDF password is your PAN in capitals and your date of birth as ddmmyyyy).', 'info'),
    prog,
  );

  const results = h('div', { class: 'it-results', hidden: true });
  root.append(stack(inCard, results));

  // ---- reading a file ------------------------------------------------------------------------------------------
  async function onFile(f: File) {
    const lc = f.name.toLowerCase();
    try {
      if (lc.endsWith('.json')) { await fromJson(f); return; }
      const x = await openWithPassword(f, asker.ask);
      if (x) await fromPdf(x, f.name);
    } catch (e) { if (!gone) toast(errMsg(e), 'err'); }
  }

  async function fromJson(f: File) {
    const my = ++seq;
    prog.textContent = `Reading ${f.name}…`;
    let obj: unknown = null;
    try { obj = JSON.parse(await f.text()); } catch { /* not JSON */ }
    if (gone || my !== seq) return;
    const ais = obj != null ? I.parseAISJson(obj) : null;
    prog.textContent = '';
    if (!ais) { toast(`“${f.name}” is not a recognised AIS JSON — use the AIS PDF instead.`, 'info'); return; }
    state.ais = ais; names.ais = f.name;
    render();
    toast('Read the AIS (JSON).', 'ok');
  }

  async function fromPdf(x: { doc: any; pages: number; name: string }, fname: string) {
    const my = ++seq;
    prog.textContent = `Reading ${fname}…`;
    const m: any = await mupdf();
    if (gone || my !== seq) return;
    const tc = await textcore();
    if (gone || my !== seq) return;
    const doc = x.doc, n = x.pages, pdf = doc.asPDF?.() ?? doc;
    const lines: string[] = [];
    const pages: Array<{ words: ReturnType<typeof pageWords>; rules: number[][] }> = [];
    let scanned = 0;
    for (let i = 0; i < n; i++) {
      if (gone || my !== seq) return;
      const page = doc.loadPage(i);
      prog.textContent = `Reading ${fname}… page ${i + 1} of ${n}`;
      if (pageKind(page).scanned) { scanned++; continue; }
      const words = pageWords(page);
      lines.push(...I.linesOf(words));
      const rl = readRules(m, page, pdf);
      pages.push({ words, rules: rulesOf(rl) });
      rl.release();
      if (i % 4 === 3) await new Promise((r) => setTimeout(r));
    }
    const tables = joinPages(pages.flatMap((p, i) => pageTables(p.words, p.rules, i, (w, nm, r) => tc.tables(w, nm, r))));
    prog.textContent = '';
    if (scanned === n && n > 0) { toast(`“${fname}” looks like a scan — this reader needs the text PDF from the portal.`, 'info'); return; }
    const kind = I.classify(lines);
    const x2: I.Extracted = { lines, tables };
    if (kind === 'form16') { state.form16 = I.parseForm16(x2); names.form16 = fname; toast('Read the Form 16.', 'ok'); }
    else if (kind === 'form26as') { state.f26 = I.parse26AS(x2); names.form26as = fname; toast('Read the Form 26AS.', 'ok'); }
    else if (kind === 'ais') { state.ais = I.parseAIS(x2); names.ais = fname; toast('Read the AIS.', 'ok'); }
    else { toast(`“${fname}” was not recognised as a Form 16, Form 26AS or AIS.`, 'info'); return; }
    render();
  }

  // ---- rendering -----------------------------------------------------------------------------------------------
  const dr = (p: number) => I.rupees(p);

  function render() {
    clear(results);
    const have: I.DocKind[] = [];
    if (state.form16) have.push('form16');
    if (state.f26) have.push('form26as');
    if (state.ais) have.push('ais');
    if (!have.length) { results.hidden = true; return; }

    // which documents are in, which are still wanted
    const want = (['form16', 'form26as', 'ais'] as const).filter((k) => !have.includes(k));
    results.append(card('Documents read',
      h('div', { class: 'it-docs' },
        ...(['form16', 'form26as', 'ais'] as const).map((k) =>
          h('span', { class: ['it-doc', have.includes(k) ? 'it-doc-on' : 'it-doc-off'] }, `${have.includes(k) ? '✓ ' : '+ '}${KIND_LABEL[k]}`, names[k] ? h('span', { class: 'it-doc-f' }, names[k]!) : null))),
      want.length ? note(`Add your ${want.map((k) => KIND_LABEL[k]).join(' and ')} too to check everything together.`, 'info') : null,
    ));

    // the headline: what to put right before filing (needs at least two of the three to say anything)
    if (have.length >= 2) {
      const rec = I.reconcile({ form16: state.form16 || undefined, f26: state.f26 || undefined, ais: state.ais || undefined });
      results.append(reconcileCard(rec));
    }

    if (state.form16) results.append(form16Card(state.form16));
    if (state.f26 || state.ais) results.append(tdsCard());
    if (state.ais) results.append(aisCard(state.ais));
    if (have.length >= 1) results.append(dlCard());

    results.hidden = false;
    reveal(results);
  }

  function reconcileCard(rec: I.Reconcile): HTMLElement {
    const icon = (k: I.Mismatch['kind']) => k === 'note' ? '✓' : k === 'salary-tds' && rec.salaryTds.matches ? '✓' : '!';
    const flagged = rec.mismatches.filter((m) => m.kind !== 'note' && !(m.kind === 'salary-tds' && rec.salaryTds.matches));
    const head = flagged.length ? `${flagged.length} thing${flagged.length > 1 ? 's' : ''} to check before filing` : 'Nothing to flag';
    return card('What to put right before filing',
      h('p', { class: 'it-rec-head' }, head),
      h('ul', { class: 'it-notes' }, ...rec.mismatches.map((m) =>
        h('li', { class: ['it-note', icon(m.kind) === '✓' ? 'it-ok' : 'it-warn'] },
          h('span', { class: 'it-note-i', 'aria-hidden': 'true' }, icon(m.kind)), h('span', null, m.text)))),
      rec.incomeToDeclare.length ? note('“Declare” means include it in the income you report in your return — the TDS on it is already credited to you in Form 26AS / the AIS.', 'info') : null,
      note('This compares what the documents say; it does not work out your tax. Check anything flagged against the originals before you file.', 'info'),
    );
  }

  function form16Card(f: I.Form16): HTMLElement {
    const rows: Array<[string, number]> = [
      ['Gross salary', f.grossSalary],
      ['Exempt under section 10', f.section10Exempt],
      ['Deductions under section 16', f.section16],
      ['Income chargeable under “Salaries”', f.salaryChargeable],
      ['Any other income reported', f.otherIncome],
      ['Gross total income', f.grossTotalIncome],
      ['Deductions under Chapter VI-A', f.chapter6aTotal],
      ['Total taxable income', f.taxableIncome],
      ['Net tax payable', f.netTaxPayable],
    ];
    const ded = f.chapter6a.length
      ? h('div', { class: 'it-sub' }, h('h4', { class: 'it-h' }, 'Chapter VI-A deductions'),
          h('ul', { class: 'it-kv' }, ...f.chapter6a.map((d) => h('li', null, h('span', null, `Section ${d.section}`), h('span', { class: 'it-ar' }, dr(d.amount))))))
      : null;
    const q = f.tdsByQuarter.length
      ? h('div', { class: 'it-sub' }, h('h4', { class: 'it-h' }, 'TDS deducted, by quarter'),
          h('div', { class: 'it-tablewrap' }, h('table', { class: 'it-table' },
            h('thead', null, h('tr', null, th('Quarter'), th('Amount paid', 'it-ar'), th('Tax deducted', 'it-ar'), th('Tax deposited', 'it-ar'))),
            h('tbody', null,
              ...f.tdsByQuarter.map((x) => h('tr', null, h('td', null, x.quarter), h('td', { class: 'it-ar' }, dr(x.paid)), h('td', { class: 'it-ar' }, dr(x.tds)), h('td', { class: 'it-ar' }, dr(x.deposited)))),
              h('tr', { class: 'it-total' }, h('td', null, 'Total'), h('td', { class: 'it-ar' }, ''), h('td', { class: 'it-ar' }, dr(f.tdsTotal)), h('td', { class: 'it-ar' }, ''))))))
      : null;
    return card('Form 16 — salary and tax',
      h('p', { class: 'small it-meta' }, [f.employer.name, f.ay ? `AY ${f.ay}` : '', f.employer.tan ? `employer TAN ${f.employer.tan}` : ''].filter(Boolean).join(' · ')),
      h('ul', { class: 'it-kv it-kv-main' }, ...rows.map(([l, v]) => h('li', { class: /taxable|net tax/.test(l.toLowerCase()) ? 'it-kv-strong' : null }, h('span', null, l), h('span', { class: 'it-ar' }, dr(v))))),
      ded, q,
    );
  }

  function tdsCard(): HTMLElement {
    // every deductor the documents show, Form 16's employer first
    type Row = { name: string; tan: string; section: string; tds: number; where: string };
    const rows: Row[] = [];
    const seen = new Set<string>();
    const empTan = state.form16?.employer.tan || '';
    if (state.f26) for (const d of state.f26.deductors) {
      rows.push({ name: d.name || '—', tan: d.tan || '', section: d.section, tds: d.tds, where: d.tan === empTan ? '26AS (salary)' : '26AS' });
      if (d.tan) seen.add(d.tan);
    }
    if (state.ais) for (const t of state.ais.tds) {
      if (t.id && seen.has(t.id)) continue;
      rows.push({ name: t.source || '—', tan: t.id || '', section: t.section, tds: t.amount, where: 'AIS' });
    }
    const total = rows.reduce((s, r) => s + r.tds, 0);
    return card('TDS from every source',
      h('div', { class: 'it-tablewrap' }, h('table', { class: 'it-table' },
        h('thead', null, h('tr', null, th('Deductor'), th('TAN'), th('Section'), th('Tax deducted', 'it-ar'), th('From'))),
        h('tbody', null,
          ...rows.map((r) => h('tr', null,
            h('td', null, r.name, empTan && r.tan === empTan ? h('span', { class: 'it-chip' }, 'your employer') : null),
            h('td', { class: 'it-mono' }, r.tan), h('td', null, r.section), h('td', { class: 'it-ar' }, dr(r.tds)), h('td', { class: 'small' }, r.where))),
          h('tr', { class: 'it-total' }, h('td', null, 'Total'), h('td', null, ''), h('td', null, ''), h('td', { class: 'it-ar' }, dr(total)), h('td', null, ''))))),
      note('This adds up the TDS shown in Form 26AS and the AIS. It should match the total credit you claim in your return.', 'info'),
    );
  }

  function aisCard(a: I.AIS): HTMLElement {
    const rows: Array<[string, number]> = [];
    if (a.salary) rows.push(['Salary', a.salary]);
    if (a.interest) rows.push(['Interest from deposits', a.interest]);
    if (a.dividend) rows.push(['Dividend', a.dividend]);
    for (const o of a.other) if (!/interest|dividend/i.test(o.category)) rows.push([o.category, o.amount]);
    return card('AIS — income reported to the department',
      rows.length ? h('ul', { class: 'it-kv it-kv-main' }, ...rows.map(([l, v]) => h('li', null, h('span', null, l), h('span', { class: 'it-ar' }, dr(v)))))
        : note('No income lines were read from the AIS.', 'info'),
      note('The AIS lists income the department already knows about — salary, bank interest, dividends and more. Make sure your return includes all of it.', 'info'),
    );
  }

  function dlCard(): HTMLElement {
    return card('Save or copy', actions(
      button('Copy summary', () => copy(summaryText()), { variant: 'primary', icon: 'Copy' }),
      button('Save summary (.txt)', () => downloadBlob(new Blob([summaryText()], { type: 'text/plain' }), 'tax-documents-summary.txt'), { icon: 'Download' }),
    ));
  }

  function summaryText(): string {
    const L: string[] = ['Income-tax documents — summary (read on your device by SuperUtils; not tax advice)', ''];
    const f = state.form16;
    if (f) {
      L.push(`FORM 16${f.ay ? ` (AY ${f.ay})` : ''}${f.employer.name ? ` — ${f.employer.name}` : ''}`);
      L.push(`  Gross salary: ${dr(f.grossSalary)}`, `  Exempt u/s 10: ${dr(f.section10Exempt)}`, `  Deductions u/s 16: ${dr(f.section16)}`);
      for (const d of f.chapter6a) L.push(`  Section ${d.section}: ${dr(d.amount)}`);
      L.push(`  Total taxable income: ${dr(f.taxableIncome)}`, `  Net tax payable: ${dr(f.netTaxPayable)}`, `  TDS (Form 16): ${dr(f.tdsTotal)}`, '');
    }
    if (state.f26) { L.push('FORM 26AS — TDS by deductor'); for (const d of state.f26.deductors) L.push(`  ${d.name || '—'} (${d.tan || '—'}, §${d.section}): ${dr(d.tds)}`); L.push(`  Total TDS: ${dr(state.f26.totalTds)}`, ''); }
    if (state.ais) { L.push('AIS — income reported'); if (state.ais.salary) L.push(`  Salary: ${dr(state.ais.salary)}`); if (state.ais.interest) L.push(`  Interest: ${dr(state.ais.interest)}`); if (state.ais.dividend) L.push(`  Dividend: ${dr(state.ais.dividend)}`); L.push(''); }
    const have = [state.form16, state.f26, state.ais].filter(Boolean).length;
    if (have >= 2) {
      const rec = I.reconcile({ form16: state.form16 || undefined, f26: state.f26 || undefined, ais: state.ais || undefined });
      L.push('TO CHECK BEFORE FILING'); for (const m of rec.mismatches) L.push(`  - ${m.text}`);
    }
    return L.join('\n');
  }
};

const th = (t: string, cls?: string) => h('th', cls ? { class: cls } : null, t);
