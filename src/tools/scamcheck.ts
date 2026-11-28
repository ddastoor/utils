// Scam & QR Check (potentials #83): a message someone sent — an SMS, a WhatsApp or e-mail text —, a link, a UPI ID, or a QR code
// photographed before paying → where every link really goes (the site's own name by the Public Suffix List; a look-alike of a bank's,
// a shop's or a government office's address — Unicode's confusables, UTS #39; the brand's name in front of another site; one letter
// away), short links, sites anyone can make, apps to install, a QR that asks YOU to pay; and the wording scams use (an OTP asked for,
// a KYC update, "your electricity will be cut tonight", a digital arrest, a prize with a fee …), with a verdict and what to do. The
// checks are devcore-links.wasm's (src/lib/links.ts); a QR code is read by zxing-cpp. Everything happens on the device: nothing is
// sent, and a short link cannot be followed here (said). PC and phones.
import { h, card, button, note, clear, errMsg, copy, textarea, type Mount } from '../ui';
import { imageInput } from '../lib/imgtools';
import { findCodes } from '../lib/codesread';
import { describeCode } from '../lib/qrdata';
import * as L from '../lib/links';
import { take } from '../lib/handoff';
import type { Devcore } from '../wasm/devcore';
import './scamcheck.css';

// what was checked, kept while the page is open (another tab and back)
let kept = '';
const LEVEL_TITLE: Record<string, string> = { danger: 'Signs of a scam', warn: 'Be careful', good: 'Good to know', info: 'Good to know' };

export const mount: Mount = (root, ctx) => {
  const phone = ctx.isMobile;
  let engine: Devcore | null = null, loading: Promise<Devcore> | null = null, timer = 0, seq = 0, gone = false, from = '';
  const box = textarea({ rows: phone ? 5 : 6, placeholder: 'Paste the message, the link or the UPI ID here' });
  box.setAttribute('aria-label', 'The message, link or UPI ID to check');
  box.setAttribute('maxlength', String(L.MAX_TEXT));
  box.value = take<string>('scamcheck') ?? kept; // a link handed over by Clean Link
  const status = h('div', { class: 'field-hint', 'aria-live': 'polite' });
  const out = h('div', { class: 'stack sc-out' });

  const load = () => (loading ||= L.linkEngine().then((d) => (engine = d)).catch((e) => { loading = null; throw e; }));
  const setText = (t: string, how = '') => { box.value = t.slice(0, L.MAX_TEXT); kept = box.value; from = how; void run(); };

  const paste = async () => {
    let t = '';
    try { t = await navigator.clipboard.readText(); }
    catch { status.textContent = phone ? 'This browser did not let the page read the clipboard — press and hold in the box, then Paste.' : 'This browser did not let the page read the clipboard — press Ctrl+V in the box (⌘V on a Mac).'; box.focus(); return; }
    if (!t.trim()) { status.textContent = 'The clipboard holds no text.'; return; }
    setText(t);
  };
  const examples = h('div', { class: 'sc-examples', role: 'group', 'aria-label': 'Examples to try' },
    h('span', { class: 'field-hint' }, 'Try:'),
    ...L.SCAM_EXAMPLES.map(([what, v]) => h('button', { type: 'button', class: 'chip chip-btn', title: v, onclick: () => { setText(v); box.focus(); } }, what)));

  // ---------------------------------------------------------------- a QR code: read, and its text checked
  const qrSay = h('div', { class: 'small sc-qrsay', role: 'status' });
  const qr = imageInput(async (img, file) => {
    qrSay.textContent = 'Reading the QR code…';
    try {
      const codes = (await findCodes(img, 8)).filter((c) => c.text.trim());
      if (gone) return;
      if (!codes.length) { qrSay.textContent = `No QR code found in ${file.name}. Hold the phone so that the whole code is in view and sharp — or crop the picture to the code.`; return; }
      const what = codes.map((c) => CODE_WORDS[describeCode(c.text).kind] ?? 'text');
      qrSay.textContent = codes.length === 1 ? `The QR code holds ${what[0]}. Checked below.` : `${codes.length} codes in the picture: ${what.join(', ')}. Checked below.`;
      setText(codes.map((c) => c.text).join('\n'), 'qr');
    } catch (e) { qrSay.textContent = `The picture could not be read: ${errMsg(e)}`; }
  }, { label: 'Choose a picture of the QR code', paste: true, hint: phone ? 'a screenshot of it, or the camera' : 'or drop a screenshot here, or paste it (Ctrl+V) · JPG, PNG, WebP, HEIC' });

  // ---------------------------------------------------------------- the answer
  function signList(signs: Array<L.Sign & { where?: string }>): HTMLElement {
    const groups = (['danger', 'warn', 'info'] as const).map((lv) => {
      const xs = signs.filter((s) => (lv === 'info' ? s.level === 'info' || s.level === 'good' : s.level === lv));
      if (!xs.length) return null;
      return h('section', { class: `sc-group sc-${lv}` }, h('h4', null, LEVEL_TITLE[lv]),
        h('ul', null, ...xs.map((s) => h('li', { 'data-sign': s.id }, s.where ? h('strong', { class: 'sc-where' }, s.where) : null, s.where ? ' — ' : null, s.text))));
    }).filter(Boolean) as HTMLElement[];
    return h('div', { class: 'sc-signs' }, ...groups);
  }

  function linkCard(l: L.Link, n: number, many: boolean): HTMLElement {
    const v = L.VERDICT_WORDS[l.verdict] ?? L.VERDICT_WORDS.none;
    const pill = h('span', { class: `pill ${v.tone === 'info' ? '' : `pill-${v.tone}`}` }, l.verdict === 'good' ? 'The real site' : l.verdict === 'none' ? 'No sign found' : v.title);
    const title = many ? `Link ${n}` : l.kind === 'upi' ? 'The payment request' : 'The link';
    const body: Array<Node | null> = [];
    if (l.kind === 'upi' && l.upi) {
      const u = l.upi, money = L.rupees(u.am, u.cu) || 'money';
      body.push(h('p', { class: 'sc-upi' }, h('strong', null, `It asks YOU to pay ${money}`), ` to ${u.pn ? `${u.pn} ` : ''}`, h('span', { class: 'mono' }, u.pa || '—'), '. A QR code or a UPI link can only take money from you — never pay you.'));
      body.push(h('dl', { class: 'kv sc-kv' }, ...[['To (UPI ID)', u.pa], ['Name it gives', u.pn], ['Amount', money === 'money' ? 'not filled in (you type it)' : money], ['Note', u.tn], ['UPI app or bank', u.handle ?? '']].filter(([, x]) => x).flatMap(([a, b]) => [h('dt', null, a), h('dd', null, b)])));
    } else if (l.kind === 'web' && l.site) {
      body.push(h('p', { class: 'sc-site' }, h('span', { class: 'sc-label' }, 'The site it really goes to: '), h('strong', { class: 'sc-domain', dir: 'ltr' }, l.siteUnicode || l.site),
        l.siteUnicode && l.siteUnicode !== l.site ? h('span', { class: 'small muted' }, ` (as the address travels: ${l.site})`) : null));
      if (l.brand && !l.brand.open) body.push(h('p', { class: 'sc-brand sc-own' }, `${l.brand.name}'s own address.`));
      if (l.imitates) body.push(h('p', { class: 'sc-brand sc-fake' }, imitation(l.imitates)));
    }
    body.push(h('p', { class: 'sc-written small' }, h('span', { class: 'sc-label' }, 'As written: '), h('span', { class: 'mono sc-break', dir: 'ltr' }, l.input.length > 300 ? l.input.slice(0, 300) + '…' : l.input)));
    body.push(signList(l.signs));
    if (l.leadsTo) {
      const t = l.leadsTo;
      body.push(h('div', { class: 'sc-leads' }, h('p', null, h('span', { class: 'sc-label' }, 'It leads to: '), h('strong', { class: 'mono sc-break', dir: 'ltr' }, t.siteUnicode || t.site || t.url),
        h('span', { class: `pill ${(L.VERDICT_WORDS[t.verdict] ?? L.VERDICT_WORDS.none).tone === 'info' ? '' : `pill-${(L.VERDICT_WORDS[t.verdict] ?? L.VERDICT_WORDS.none).tone}`}` }, t.verdict === 'none' ? 'No sign found' : (L.VERDICT_WORDS[t.verdict] ?? L.VERDICT_WORDS.none).title)), signList(t.signs)));
    }
    const c = l.clean;
    if (c && c.changed && l.verdict !== 'danger') {
      const b = button('Copy the clean link', () => copy(c.url), { small: true, variant: 'ghost', icon: 'Copy' });
      body.push(h('p', { class: 'sc-clean small' }, h('span', { class: 'sc-label' }, 'Without its tracking parts: '), h('span', { class: 'mono sc-break', dir: 'ltr' }, c.url), ' ', b));
    }
    return h('article', { class: `card sc-link sc-v-${l.verdict}`, 'data-verdict': l.verdict, 'data-kind': l.kind }, h('div', { class: 'sc-link-head' }, h('h3', { class: 'card-title' }, title), pill), ...body);
  }

  /** the message with its links, numbers, UPI IDs and the scam's wording marked — spans in UTF-16 units (the string's own). Where
   *  a link, number or UPI ID lies inside words scams use ("call our officer 9876543210"), the piece carries both marks. */
  function marked(text: string, s: L.Scan): HTMLElement {
    const level = new Map(s.words.map((w) => [w.id, w.level]));
    const rank = (lv: string) => ['danger', 'warn', 'info'].indexOf(lv);
    const n = text.length, at = (x: number) => Math.max(0, Math.min(n, x));
    const cuts = [...new Set([0, n, ...s.items.flatMap((i) => [at(i.start), at(i.end)])])].sort((a, b) => a - b);
    const pre = h('div', { class: 'sc-msg', dir: 'auto' });
    let last: { key: string; el: HTMLElement } | null = null;
    for (let i = 0; i + 1 < cuts.length; i++) {
      const a = cuts[i], b = cuts[i + 1], piece = text.slice(a, b);
      const over = s.items.filter((it) => it.start <= a && it.end >= b && it.end > it.start);
      const thing = over.find((it) => it.kind !== 'words');
      const words = over.filter((it) => it.kind === 'words').map((w) => level.get(w.id || '') || 'info').sort((x, y) => rank(x) - rank(y));
      if (!thing && !words.length) { pre.append(piece); last = null; continue; }
      const cls = ['sc-m', ...(thing ? [`sc-m-${thing.kind}`] : []), ...(words.length ? ['sc-m-words', `sc-m-${words[0]}`] : [])].join(' ');
      const key = `${cls}|${thing ? `${thing.start}-${thing.end}` : ''}`;
      if (last && last.key === key) { last.el.append(piece); continue; } // one span on: one mark
      const what = thing ? (thing.kind === 'link' ? 'a link' : thing.kind === 'email' ? 'an e-mail address' : thing.kind === 'upi' ? 'a UPI ID' : 'a phone number') : '';
      const el = h('mark', { class: cls, title: [what, words.length ? 'words scams use' : ''].filter(Boolean).join(', in '), 'data-kind': thing?.kind ?? 'words', ...(thing && words.length ? { 'data-words': words[0] } : {}) }, piece);
      pre.append(el); last = { key, el };
    }
    return pre;
  }

  function advice(v: string): HTMLElement {
    if (v === 'danger' || v === 'warn') {
      return note(h('span', null, h('strong', null, 'What to do: '), 'do not open the link, call the number in it or pay. Call the bank or company on the number printed on your card, bill or its own site. ',
        'Already paid, or shared a code? Call your bank at once, and India’s cyber-fraud helpline ', h('strong', null, '1930'), ' — or report it at ', h('span', { class: 'mono' }, 'cybercrime.gov.in'), '. ',
        'Report the message itself on Sanchar Saathi’s Chakshu (', h('span', { class: 'mono' }, 'sancharsaathi.gov.in'), ').'), v === 'danger' ? 'err' : 'warn');
    }
    return note('No sign found does not make it safe: a scam can use none of these tricks. A message that asks for money, a code or an app — check it with the sender on a number you already have.', 'info');
  }

  async function run() {
    kept = box.value;
    const my = ++seq, text = box.value;
    if (!text.trim()) { clear(out); out.dataset.for = ''; status.textContent = ''; return; }
    if (!engine) {
      status.textContent = 'Getting the checks ready…';
      try { await load(); } catch (e) { if (my === seq && !gone) status.textContent = `The checks could not be fetched: ${errMsg(e)}. Type again to try once more.`; return; }
      if (my !== seq || gone) return;
    }
    let s: L.Scan;
    try { s = L.scanText(engine!, text); } catch (e) { engine = null; loading = null; status.textContent = `This could not be checked: ${errMsg(e)}`; return; }
    if (my !== seq || gone) return;
    // a link or a UPI ID alone, not found as a link inside text (a bare name like "sbi-kyc.in" is one): checked as a link
    if (!s.links.length && !s.upis.length && /^\S+$/.test(text.trim()) && /[.:]/.test(text)) {
      try { const l = L.analyseLink(engine!, text.trim()); if (l.kind !== 'bad') s = { ...s, links: [l], verdict: l.verdict === 'good' ? 'none' : (l.verdict as any) }; } catch { /* not a link */ }
    }
    show(text, s);
    out.dataset.for = text; // what the answer is for (the tests wait on it)
    status.textContent = text.length >= L.MAX_TEXT ? `Only the first ${L.MAX_TEXT.toLocaleString('en-IN')} characters are checked.` : '';
  }

  function show(text: string, s: L.Scan) {
    const single = s.links.length === 1 && s.items.filter((i) => i.kind === 'link').length <= 1 && text.trim() === (s.items.find((i) => i.kind === 'link')?.text ?? s.links[0]?.input ?? '').trim();
    const linkVerdict = single ? s.links[0].verdict : null;
    const v = linkVerdict === 'good' ? 'good' : s.verdict;
    const w = L.VERDICT_WORDS[v] ?? L.VERDICT_WORDS.none;
    const strong = [...s.words, ...s.signs, ...s.links.flatMap((l) => l.signs)].filter((x) => x.level === 'danger' || x.level === 'warn');
    const summary = v === 'good' ? `${s.links[0].brand?.name}'s own address — the site is ${s.links[0].siteUnicode || s.links[0].site}.`
      : v === 'none' ? (s.links.length || s.upis.length || s.phones.length ? 'Nothing in it uses the tricks this tab knows.' : 'No link, number or wording that scams use.')
        : signsLine(strong);
    const banner = h('section', { class: `sc-verdict sc-verdict-${v}`, role: 'status', 'data-verdict': v },
      h('h2', null, w.title), h('p', null, summary),
      s.together ? h('p', { class: 'small' }, 'Each of these alone may be innocent; together — with a link or a number to act on — they are what scam messages look like.') : null);
    const parts: Node[] = [banner];
    const words = s.words.map((x) => ({ ...x }));
    const msgSigns = [...words, ...s.signs];
    if (!single) {
      const kinds = new Set(s.items.map((i) => (i.kind === 'email' ? 'link' : i.kind)));
      const key = ([['link', 'sc-m-link', 'links'], ['phone', 'sc-m-phone', 'phone numbers'], ['upi', 'sc-m-upi', 'UPI IDs'], ['words', 'sc-m-words sc-m-warn', 'words scams use']] as const)
        .filter(([k]) => kinds.has(k)).map(([, cls, what]) => h('li', null, h('mark', { class: `sc-m ${cls}` }, what)));
      parts.push(card(from === 'qr' ? 'What the QR code holds' : 'The message', marked(text, s),
        key.length ? h('ul', { class: 'sc-key small', 'aria-label': 'What is marked' }, ...key) : null));
      if (msgSigns.length) parts.push(card('In the message', signList(msgSigns)));
    }
    const seen = new Set<string>();
    const uniq = s.links.filter((l) => !seen.has(l.url) && !!seen.add(l.url));
    uniq.forEach((l, i) => parts.push(linkCard(l, i + 1, uniq.length > 1)));
    if (s.phones.length && !single) {
      parts.push(card('Phone numbers', h('ul', { class: 'sc-phones' }, ...s.phones.map((p) => h('li', null, h('span', { class: 'mono' }, p.text), ' — ',
        p.tollFree ? 'a toll-free number in India' : p.abroad ? h('strong', null, `a number abroad: ${p.country}`) : p.code === '91' ? 'an Indian number' : p.country || 'a number')))));
    }
    parts.push(advice(v), note('Checked on this device: nothing is sent anywhere. A short link (bit.ly …) cannot be followed here — where it leads shows only when it is opened.', 'info'));
    clear(out).append(...parts);
  }
  box.addEventListener('input', () => { from = ''; clearTimeout(timer); timer = window.setTimeout(() => void run(), 250); });

  const clearBtn = button('Clear', () => { box.value = ''; kept = ''; from = ''; void run(); box.focus(); }, { variant: 'ghost', icon: 'X' });
  root.append(
    card(null,
      h('p', { class: 'muted' }, 'Paste a message someone sent you — an SMS, a WhatsApp or e-mail text —, a link or a UPI ID, or check a QR code before you pay: where every link really goes, look-alike letters, and the tricks scams use.'),
      box, h('div', { class: 'row sc-buttons' }, button('Paste', () => void paste(), { icon: 'ClipboardPaste' }), clearBtn), status, examples),
    card('Or a QR code', qr.el, qrSay),
    out);
  if (box.value.trim()) void run();
  return () => { gone = true; clearTimeout(timer); qr.dispose(); };
};

/** the first words of a sign, for the banner's one line — in small letters unless they begin with a name in capitals (SBI, UPI) */
function headline(s: L.Sign): string {
  const t = s.text.replace(/^It /, '');
  const low = /^[A-Z][a-z]/.test(t) ? t[0].toLowerCase() + t.slice(1) : t;
  const cut = low.split(/\.\s|:\s|\s—\s/)[0].replace(/\.$/, '').trim();
  return cut.length > 70 ? cut.slice(0, 68) + '…' : cut;
}

/** "4 signs — a; b; c; and 1 more." (signs that read alike are one) */
function signsLine(strong: L.Sign[]): string {
  const heads = [...new Set(strong.map((x) => headline(x)))];
  const more = heads.length - 3;
  return `${heads.length} sign${heads.length === 1 ? '' : 's'} — ${heads.slice(0, 3).join('; ')}${more > 0 ? `; and ${more} more` : ''}.`;
}

/** why a site is not the brand it looks like */
function imitation(b: L.Brand): string {
  const own = `${b.name}'s site is ${b.domain}`;
  switch (b.how) {
    case 'letters': return `Not ${b.name}: it imitates ${b.domain} with look-alike letters.`;
    case 'front': return `Not ${b.name}: it puts “${b.domain}” in front of its own name to look like it.`;
    case 'typo': return `Not ${b.name}: one letter away from ${b.domain}.`;
    case 'path': return `Not ${b.name}: the name is only in the rest of the address — ${own}.`;
    default: return `Not ${b.name}: it only uses the name — ${own}.`;
  }
}
/** what a code holds, in words */
const CODE_WORDS: Record<string, string> = { upi: 'a UPI payment request', link: 'a link', wifi: 'a Wi-Fi network', contact: 'a contact', event: 'a calendar event', email: 'an e-mail', sms: 'a text message', tel: 'a phone number', geo: 'a place', text: 'text' };
