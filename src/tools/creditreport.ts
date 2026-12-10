// Credit Report Reader (potentials #194): a CIBIL / Experian / Equifax / CRIF consumer report PDF (free once a year) →
// every loan and card, the payment history month by month (days past due), the enquiries, and WHAT TO DISPUTE flagged (an
// account overdue, a status that hurts the score, a closed loan still shown open — and a reminder to dispute any account
// you do not recognise), with the bureau's own dispute page linked. Everything is read on the device through the PDF Tables
// engine (MuPDF + textcore); the reading and the flags are src/lib/creditreport.ts. Nothing is uploaded or stored.
import './creditreport.css';
import { h, card, stack, filePicker, button, note, actions, toast, copy, clear, errMsg, reveal, downloadBlob, type Mount } from '../ui';
import * as C from '../lib/creditreport';
import { openWithPassword, passwordAsker } from '../lib/pdfui';
import { mupdf } from '../lib/pdf';
import { pageKind } from '../lib/redact';
import { readRules } from '../lib/pdf2epub';
import { pageWords, rulesOf, pageTables, joinPages } from '../lib/pdftables';
import { linesOf } from '../lib/itforms';
import { textcore } from '../wasm/textcore';

export const mount: Mount = (root) => {
  let seq = 0, gone = false;
  let report: C.Report | null = null;

  const prog = h('p', { class: 'small cr-prog', role: 'status', 'aria-live': 'polite' });
  const asker = passwordAsker();
  const pick = filePicker({
    accept: '.pdf',
    label: 'Choose your credit report',
    hint: 'A CIBIL, Experian, Equifax or CRIF report (PDF). Drop it here.',
    onFiles: async (files) => { for (const f of files) { await onFile(f); break; } },
  });

  const inCard = card('Your credit report',
    pick, asker.el,
    note('Get your report free once a year from each bureau (CIBIL, Experian, Equifax, CRIF High Mark). It is read here on your device — the file never leaves it, and nothing is saved. A password-protected report asks for its password here.', 'info'),
    prog,
  );
  const results = h('div', { class: 'cr-results', hidden: true });
  root.append(stack(inCard, results));

  async function onFile(f: File) {
    try {
      const x = await openWithPassword(f, asker.ask);
      if (x) await fromPdf(x, f.name);
    } catch (e) { if (!gone) toast(errMsg(e), 'err'); }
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
      lines.push(...linesOf(words));
      const rl = readRules(m, page, pdf);
      pages.push({ words, rules: rulesOf(rl) });
      rl.release();
      if (i % 4 === 3) await new Promise((r) => setTimeout(r));
    }
    const tables = joinPages(pages.flatMap((p, i) => pageTables(p.words, p.rules, i, (w, nm, r) => tc.tables(w, nm, r))));
    prog.textContent = '';
    if (scanned === n && n > 0) { toast(`“${fname}” looks like a scan — this reader needs the text PDF from the bureau.`, 'info'); return; }
    report = C.read({ lines, tables });
    if (!report.accounts.length && !report.score) { toast(`No accounts or score were read from “${fname}” — is it a consumer credit report PDF?`, 'info'); return; }
    render();
    toast(report.bureau ? `Read the ${report.bureau} report.` : 'Read the report.', 'ok');
  }

  // ---- rendering -----------------------------------------------------------------------------------------------
  function render() {
    clear(results);
    const rep = report!;
    results.append(headerCard(rep));
    const candidates = rep.accounts.filter((a) => a.dispute);
    results.append(disputeCard(rep, candidates));
    if (rep.accounts.length) { results.append(accountsCard(rep)); results.append(historyCard(rep)); }
    if (rep.enquiries.length) results.append(enquiriesCard(rep));
    results.append(saveCard());
    results.hidden = false;
    reveal(results);
  }

  function headerCard(rep: C.Report): HTMLElement {
    const meta = [rep.name, rep.pan ? `PAN ${rep.pan}` : '', rep.reportDate ? `report date ${rep.reportDate}` : ''].filter(Boolean).join(' · ');
    let score: HTMLElement | null = null;
    if (rep.score != null) {
      const pct = Math.max(0, Math.min(100, ((rep.score - 300) / 600) * 100));
      score = h('div', { class: 'cr-score' },
        h('div', { class: 'cr-score-n' }, h('span', { class: 'cr-score-v' }, String(rep.score)), h('span', { class: 'cr-score-band' }, rep.band)),
        h('div', { class: 'cr-track', role: 'img', 'aria-label': `Score ${rep.score} of 900 — ${rep.band}` },
          h('div', { class: 'cr-track-fill', style: `width:${pct.toFixed(1)}%` }),
          h('div', { class: 'cr-track-mark', style: `left:${pct.toFixed(1)}%` })),
        h('div', { class: 'cr-track-ends small' }, h('span', null, '300'), h('span', null, '900')),
      );
    }
    return card(rep.bureau || 'Credit report',
      meta ? h('p', { class: 'small cr-meta' }, meta) : null,
      score,
      h('p', { class: 'small cr-sum' },
        `${rep.totals.accounts} account${rep.totals.accounts === 1 ? '' : 's'} (${rep.totals.active} active) · total balance ${C.money(rep.totals.totalBalance)}`
        + (rep.totals.overdueTotal > 0 ? ` · overdue ${C.money(rep.totals.overdueTotal)}` : '')),
    );
  }

  function disputeCard(rep: C.Report, candidates: C.Account[]): HTMLElement {
    const head = candidates.length
      ? `${candidates.length} thing${candidates.length > 1 ? 's' : ''} to check — dispute anything wrong`
      : 'Nothing stands out to dispute';
    const list = candidates.length
      ? h('ul', { class: 'cr-notes' }, ...candidates.map((a) =>
          h('li', { class: 'cr-note cr-warn' },
            h('span', { class: 'cr-note-i', 'aria-hidden': 'true' }, '!'),
            h('span', null, h('strong', null, a.lender), ' — ', C.disputeReasons(a).join('; ')))),
          )
      : null;
    return card('What to dispute',
      h('p', { class: 'cr-rec-head' }, head),
      list,
      h('ul', { class: 'cr-notes' },
        h('li', { class: 'cr-note cr-info' }, h('span', { class: 'cr-note-i', 'aria-hidden': 'true' }, '?'),
          h('span', null, 'Check every account and enquiry is really yours. An account you do not recognise, a loan you closed still shown open, or a wrong amount can all be disputed — and a mistake here can cost you a loan.')),
        rep.disputeUrl ? h('li', { class: 'cr-note cr-info' }, h('span', { class: 'cr-note-i', 'aria-hidden': 'true' }, '→'),
          h('span', null, 'Raise a dispute at ', h('a', { href: rep.disputeUrl, target: '_blank', rel: 'noopener noreferrer' }, `${rep.bureau}’s dispute page`),
            '. The bureau must look into it, usually within 30 days.')) : null,
      ),
      note('This reads what the report says — it cannot know an entry is wrong. You decide what to dispute.', 'info'),
    );
  }

  function accountsCard(rep: C.Report): HTMLElement {
    return card('Loans and cards',
      h('div', { class: 'cr-tablewrap' }, h('table', { class: 'cr-table' },
        h('thead', null, h('tr', null, th('Lender'), th('Type'), th('Status'), th('Limit', 'cr-ar'), th('Balance', 'cr-ar'), th('Overdue', 'cr-ar'), th('Used', 'cr-ar'), th('Worst DPD'))),
        h('tbody', null, ...rep.accounts.map((a) => h('tr', { class: a.dispute ? 'cr-row-flag' : null },
          h('td', null, a.lender, a.dispute ? h('span', { class: 'cr-chip' }, 'check') : null),
          h('td', null, a.type),
          h('td', null, h('span', { class: ['cr-st', a.badStatus ? 'cr-st-bad' : a.closedButOpen ? 'cr-st-warn' : null] }, a.status || '—')),
          h('td', { class: 'cr-ar' }, a.limit ? C.money(a.limit) : '—'),
          h('td', { class: 'cr-ar' }, C.money(a.balance)),
          h('td', { class: 'cr-ar' }, a.overdue ? C.money(a.overdue) : '—'),
          h('td', { class: 'cr-ar' }, a.utilisation != null ? `${a.utilisation}%` : '—'),
          h('td', null, C.worstDpdText(a.worstDpd)))))) ),
      note('“Used” is how much of a card’s limit is owed — under 30% helps your score. “Worst DPD” is the most days a payment was ever past due on that account.', 'info'),
    );
  }

  function historyCard(rep: C.Report): HTMLElement {
    const withHist = rep.accounts.filter((a) => a.dpd.length);
    if (!withHist.length) return h('div');
    return card('Payment history (days past due, recent → older)',
      h('div', { class: 'cr-hist' }, ...withHist.map((a) =>
        h('div', { class: 'cr-hist-row' },
          h('div', { class: 'cr-hist-name small' }, a.lender),
          h('div', { class: 'cr-hist-cells' }, ...a.dpd.map((d) =>
            h('span', {
              class: ['cr-dpd', d == null ? 'cr-dpd-bad' : d === 0 ? 'cr-dpd-ok' : d <= 30 ? 'cr-dpd-late' : 'cr-dpd-bad'],
              title: d == null ? 'Not reported / written off' : d === 0 ? 'On time' : `${d} days past due`,
            }, d == null ? 'XX' : String(d)))))) ),
      note('Each box is one month, the most recent on the left. 0 = paid on time; a number = days late; XX = not reported (often a written-off account).', 'info'),
    );
  }

  function enquiriesCard(rep: C.Report): HTMLElement {
    return card('Enquiries',
      h('p', { class: 'small cr-meta' }, `${rep.enquiries.length} in all · ${rep.recentEnquiries} in the last 6 months`
        + (rep.flags.manyRecentEnquiries ? ' — many recent enquiries can lower your score and may mean someone applied in your name' : '')),
      h('div', { class: 'cr-tablewrap' }, h('table', { class: 'cr-table' },
        h('thead', null, h('tr', null, th('Date'), th('Lender'), th('Purpose'), th('Amount', 'cr-ar'))),
        h('tbody', null, ...rep.enquiries.map((e) => h('tr', { class: e.recent ? 'cr-row-recent' : null },
          h('td', null, e.date || '—'), h('td', null, e.lender), h('td', null, e.purpose), h('td', { class: 'cr-ar' }, e.amount ? C.money(e.amount) : '—')))))),
      note('An enquiry is logged when you apply for credit. One you did not make is worth disputing — it can mean an application in your name.', 'info'),
    );
  }

  function saveCard(): HTMLElement {
    return card('Save or copy', actions(
      button('Copy summary', () => copy(C.summaryText(report!)), { variant: 'primary', icon: 'Copy' }),
      button('Save summary (.txt)', () => downloadBlob(new Blob([C.summaryText(report!)], { type: 'text/plain' }), 'credit-report-summary.txt'), { icon: 'Download' }),
    ));
  }
};

const th = (t: string, cls?: string) => h('th', cls ? { class: cls } : null, t);
