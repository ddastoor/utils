// Clean Link (potentials #101): paste a link — or a message with links — and get it back without its tracking parts (utm_ tags,
// fbclid, gclid, igsh, si, ref …: ClearURLs' rules, their file pinned), Amazon's and Flipkart's product links cut to the product's
// own address, a Google, Facebook or YouTube redirect unwrapped to where it leads — and where the link really goes, in plain words
// (the site's own name, the brand it is or imitates: the link checker of Scam & QR Check). Copy, share or open the clean link; a
// message with its links made clean. devcore-links.wasm (src/lib/links.ts); nothing is sent, so a short link cannot be followed
// (said). PC and phones.
import { h, card, button, note, clear, errMsg, copy, textarea, outputBox, type Mount } from '../ui';
import { give } from '../lib/handoff';
import * as L from '../lib/links';
import type { Devcore } from '../wasm/devcore';
import './cleanlink.css';

let kept = '';
const PLACE: Record<string, string> = { query: '', fragment: 'after the #: ', path: 'in the path: ' };

export const mount: Mount = (root, ctx) => {
  const phone = ctx.isMobile;
  let engine: Devcore | null = null, loading: Promise<Devcore> | null = null, timer = 0, seq = 0, gone = false;
  const box = textarea({ rows: phone ? 4 : 5, placeholder: 'Paste a link, or a message with links' });
  box.setAttribute('aria-label', 'The link, or a text with links, to clean');
  box.setAttribute('maxlength', String(L.MAX_TEXT));
  box.value = kept;
  const status = h('div', { class: 'field-hint', 'aria-live': 'polite' });
  const out = h('div', { class: 'stack cl-out' });
  const load = () => (loading ||= L.linkEngine().then((d) => (engine = d)).catch((e) => { loading = null; throw e; }));
  const setText = (t: string) => { box.value = t.slice(0, L.MAX_TEXT); kept = box.value; void run(); };

  const paste = async () => {
    let t = '';
    try { t = await navigator.clipboard.readText(); }
    catch { status.textContent = phone ? 'This browser did not let the page read the clipboard — press and hold in the box, then Paste.' : 'This browser did not let the page read the clipboard — press Ctrl+V in the box (⌘V on a Mac).'; box.focus(); return; }
    if (!t.trim()) { status.textContent = 'The clipboard holds no text.'; return; }
    setText(t);
  };
  const share = async (url: string) => {
    try { await navigator.share({ url }); } catch (e: any) { if (e?.name !== 'AbortError') { await copy(url); } }
  };
  const examples = h('div', { class: 'cl-examples', role: 'group', 'aria-label': 'Examples to try' },
    h('span', { class: 'field-hint' }, 'Try:'),
    ...L.CLEAN_EXAMPLES.map(([what, v]) => h('button', { type: 'button', class: 'chip chip-btn', title: v, onclick: () => { setText(v); box.focus(); } }, what)));

  function where(link: L.Link): HTMLElement | null {
    const l = link.leadsTo ?? link; // a redirect: where it leads
    const site = l.siteUnicode || l.site;
    if (l.kind !== 'web' || !site) return l.kind === 'upi' ? note('A UPI payment link: paying it sends money from your account. Scam & QR Check says more about it.', 'warn') : null;
    const bad = l.verdict === 'danger' || l.verdict === 'warn';
    const lines: Array<Node | string> = [h('span', { class: 'cl-label' }, 'It goes to '), h('strong', { class: 'mono', dir: 'ltr' }, site)];
    if (l.brand && !l.brand.open) lines.push(` — ${l.brand.name}'s own address.`);
    else if (l.brand?.open) lines.push(` — ${l.brand.name}'s address, but anyone can make ${l.brand.open} there.`);
    else if (l.imitates) lines.push(h('strong', { class: 'cl-fake' }, ` — not ${l.imitates.name}'s: ${l.imitates.how === 'letters' ? 'it imitates' : l.imitates.how === 'typo' ? 'one letter away from' : 'it uses the name of'} ${l.imitates.domain}.`));
    else lines.push('.');
    const p = h('p', { class: `cl-where ${bad ? 'cl-bad' : ''}` }, ...lines);
    if (!bad) return p;
    const strong = l.signs.filter((s) => s.level === 'danger' || s.level === 'warn');
    const check = button('Check it in Scam & QR Check', () => { give('scamcheck', link.input); location.hash = '#/scamcheck'; }, { small: true, variant: 'ghost', icon: 'ShieldAlert' });
    return h('div', { class: 'stack' }, p, note(h('span', null, h('strong', null, l.verdict === 'danger' ? 'This link looks like a scam. ' : 'Be careful with this link. '), strong.map((s) => s.text).join(' ')), l.verdict === 'danger' ? 'err' : 'warn'), check);
  }

  function linkCard(l: L.Link, n: number, many: boolean): HTMLElement {
    const c = l.clean;
    const url = c?.url ?? l.url;
    const urlEl = h('p', { class: 'cl-url mono', dir: 'ltr', tabindex: '0', 'aria-label': `The clean link: ${url}` }, url);
    urlEl.addEventListener('click', () => { const r = document.createRange(); r.selectNodeContents(urlEl); const s = getSelection(); s?.removeAllRanges(); s?.addRange(r); });
    const buttons = h('div', { class: 'row cl-buttons' },
      button('Copy', () => copy(url), { icon: 'Copy' }),
      phone && typeof navigator.share === 'function' ? button('Share', () => void share(url), { icon: 'Share2', variant: 'ghost' }) : null,
      l.kind === 'web' && l.verdict !== 'danger' ? h('a', { class: 'btn btn-ghost', href: url, target: '_blank', rel: 'noopener noreferrer' }, 'Open') : null);
    const said: Node[] = [];
    if (!c || !c.changed) said.push(h('p', { class: 'cl-same' }, c?.blocked ? 'Kept as it is.' : 'It has no tracking parts: it is clean already.'));
    if (c?.via?.length) {
      const names = [...new Set(c.via.filter((v) => v.provider !== 'globalRules').map((v) => L.providerName(v.provider)))];
      said.push(h('p', { class: 'small' }, `It went through ${names.length ? `${names.join(' and ')}'s redirect${c.via.length > 1 ? 's' : ''}` : 'a redirect'} — unwrapped to the address it leads to.`));
    }
    if (c?.product) said.push(h('p', { class: 'small' }, `${c.product}'s product link cut to the product's own address — the shop finds the product by its code.`));
    if (c?.removed?.length) {
      said.push(h('details', { class: 'cl-removed', open: c.removed.length <= 6 },
        h('summary', null, `Taken off: ${c.removed.length} part${c.removed.length === 1 ? '' : 's'}`),
        h('ul', null, ...c.removed.map((r) => h('li', null,
          h('span', { class: 'mono cl-part' }, PLACE[r.place] || '', r.place === 'path' ? r.value : `${r.key}${r.value ? '=' + (r.value.length > 40 ? r.value.slice(0, 40) + '…' : r.value) : ''}`),
          r.what ? ` — ${r.what}` : '', h('span', { class: 'small muted' }, ` (${r.by === 'the product\'s own address' ? 'not part of the product\'s address' : `ClearURLs' rule ${L.ruleName(r.by)}`})`))))));
    }
    if (c?.blocked) said.push(note('ClearURLs blocks this address outright: it is an advertising or tracking address, not a page.', 'info'));
    if (l.short) said.push(note(`A short link (${l.short}): where it leads shows only when it is opened. This page sends nothing to the internet, so it cannot look.`, 'info'));
    return h('article', { class: 'card cl-link', 'data-changed': String(!!c?.changed) },
      h('h3', { class: 'card-title' }, many ? `Link ${n}` : 'The clean link'), urlEl, buttons, ...said, where(l));
  }

  async function run() {
    kept = box.value;
    const my = ++seq, text = box.value;
    if (!text.trim()) { clear(out); out.dataset.for = ''; status.textContent = ''; return; }
    if (!engine) {
      status.textContent = 'Getting the rules ready…';
      try { await load(); } catch (e) { if (my === seq && !gone) status.textContent = `The rules could not be fetched: ${errMsg(e)}. Type again to try once more.`; return; }
      if (my !== seq || gone) return;
    }
    let s: L.Scan;
    try { s = L.scanText(engine!, text); } catch (e) { engine = null; loading = null; status.textContent = `This could not be read: ${errMsg(e)}`; return; }
    // a bare link the message reader does not take for one (no scheme and an ending it does not know): read as a link
    if (!s.links.length && /^\S+$/.test(text.trim())) {
      try { const l = L.analyseLink(engine!, text.trim()); if (l.kind !== 'bad') s = { ...s, links: [l], items: [{ kind: 'link', text: text.trim(), start: text.indexOf(text.trim()), end: text.indexOf(text.trim()) + text.trim().length, link: 0 }] }; } catch { /* not a link */ }
    }
    if (my !== seq || gone) return;
    const links = s.links.filter((l) => l.kind === 'web' || l.kind === 'upi');
    if (!links.length) { clear(out).append(note('No link found in this text. Paste a link that begins with https:// or www., or a whole message with links.', 'info')); out.dataset.for = text; status.textContent = ''; return; }
    const parts: Node[] = links.map((l, i) => linkCard(l, i + 1, links.length > 1));
    const alone = links.length === 1 && text.trim() === (s.items.find((i) => i.kind === 'link')?.text ?? '').trim();
    if (!alone) {
      const cleaned = L.replaceLinks(text, s.items, s.links);
      const ob = outputBox({ rows: Math.min(8, Math.max(3, cleaned.split('\n').length + 1)), label: 'The text with clean links' });
      ob.value = cleaned;
      const all = links.map((l) => l.clean?.url ?? l.url).join('\n');
      parts.unshift(card('The text with clean links', ob, h('div', { class: 'row cl-buttons' },
        button('Copy the text', () => copy(cleaned), { icon: 'Copy' }),
        links.length > 1 ? button('Copy all the clean links', () => copy(all), { icon: 'Copy', variant: 'ghost' }) : null,
        phone && typeof navigator.share === 'function' ? button('Share the text', () => navigator.share({ text: cleaned }).catch(() => {}), { icon: 'Share2', variant: 'ghost' }) : null)));
    }
    const changed = links.filter((l) => l.clean?.changed).length;
    status.textContent = links.length === 1 ? '' : `${links.length} links · ${changed} cleaned`;
    clear(out).append(...parts, note('Cleaned on this device — nothing is sent anywhere. The parts taken off are the ones ClearURLs (an open list of tracking parts) names, and what a product\'s address does not need.', 'info'));
    out.dataset.for = text;
  }
  box.addEventListener('input', () => { clearTimeout(timer); timer = window.setTimeout(() => void run(), 200); });

  root.append(
    card(null,
      h('p', { class: 'muted' }, 'Paste a link — or a message with links — and get it back without its tracking parts (utm_ tags, fbclid, gclid, igsh, si …): Amazon and Flipkart links cut to the product, Google and Facebook redirects unwrapped. Where the link really goes is said in plain words.'),
      box, h('div', { class: 'row cl-buttons' }, button('Paste', () => void paste(), { icon: 'ClipboardPaste' }), button('Clear', () => { box.value = ''; kept = ''; void run(); box.focus(); }, { variant: 'ghost', icon: 'X' })),
      status, examples),
    out);
  if (box.value.trim()) void run();
  return () => { gone = true; clearTimeout(timer); };
};
