// Aadhaar & e-Invoice QR Verifier (potentials #30): the Secure QR of an Aadhaar card, letter or e-Aadhaar PDF — its details,
// the photo, and whether UIDAI signed it (RSA, SHA-256, checked with WebCrypto against UIDAI's own keys) —, the older XML
// QR of Aadhaar letters (not signed: said), and the signed QR of a GST e-invoice (its details; its signature against a
// certificate the reader adds). Codes come from a picture (or the camera, or the clipboard), a PDF (its pages drawn by
// MuPDF; an e-Aadhaar's password asked for) or text a QR scanner app read. The readers and checks: src/lib/idqr.ts.
// Nothing is stored or sent. PC and phones. CLAUDE.md §3 "Aadhaar & e-Invoice QR Verifier".
import { h, card, button, note, clear, errMsg, textarea, input, filePicker, toast, type Mount } from '../ui';
import { imageInput } from '../lib/imgtools';
import { findCodes } from '../lib/codesread';
import { pdfInput, type LoadedPdf } from '../lib/pdfui';
import { mupdf, signatureContents } from '../lib/pdf';
import { devcore, type Devcore } from '../wasm/devcore';
import * as Q from '../lib/idqr';
import './idqr.css';

// kept while the page is open (another tab and back), never stored: the codes checked and the certificates added
let keptCodes: Array<{ text: string; from: string }> = [];
let added: Q.Key[] = [];
let pdfKeys: Q.Key[] = [];

const inr = (n: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(n);
const kv = (rows: Array<[string, Node | string] | null>) =>
  h('dl', { class: 'kv iq-kv' }, ...rows.filter(Boolean).flatMap((r) => [h('dt', null, r![0]), h('dd', null, r![1])]));
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
/** a result card with what it is and its verdict on it (data-kind, data-verdict) */
const marked = (el: HTMLElement, kind: string, verdict: string) => { el.dataset.kind = kind; el.dataset.verdict = verdict; return el; };

export const mount: Mount = (root, ctx) => {
  const phone = ctx.isMobile;
  let alive = true, seq = 0;
  const urls: string[] = [];
  let x509P: Promise<Devcore> | null = null, idsP: Promise<Devcore> | null = null;
  const x509 = () => (x509P ||= devcore('x509').catch((e) => { x509P = null; throw e; }));
  const ids = () => (idsP ||= devcore('ids').catch((e) => { idsP = null; throw e; }));
  const keys = () => [...Q.BUNDLED, ...added, ...pdfKeys];

  const status = h('div', { class: 'small iq-status', role: 'status', 'aria-live': 'polite' });
  const list = h('div', { class: 'stack iq-list' });
  const say = (t: string) => { status.textContent = t; };

  // ---------------------------------------------------------------- one code: what it is, and its card
  interface Entry { text: string; from: string; el: HTMLElement }
  const entries: Entry[] = [];

  async function photoOf(qr: Q.SecureQr): Promise<HTMLElement | null> {
    if (!qr.photo) return null;
    const box = h('figure', { class: 'iq-photo' }, h('figcaption', { class: 'muted small' }, 'Photo in the QR'));
    try {
      const m: any = await mupdf();
      const img = new m.Image(Q.jp2Of(qr.photo.slice())), pix = img.toPixmap();
      const png = pix.asPNG().slice();
      pix.destroy?.(); img.destroy?.();
      const url = URL.createObjectURL(new Blob([png], { type: 'image/png' }));
      urls.push(url);
      box.prepend(h('img', { src: url, alt: `The photo in the QR${qr.name ? ` (${qr.name})` : ''}`, width: 120 }));
    } catch (e) { box.append(h('p', { class: 'small' }, `The photo could not be drawn: ${errMsg(e)}`)); }
    return box;
  }

  function verdictNote(v: Q.Verdict): HTMLElement {
    return note(h('div', { class: 'iq-verdict' }, h('strong', null, v.title), ...v.lines.map((l) => h('p', null, l))), v.level === 'ok' ? 'ok' : v.level === 'warn' ? 'warn' : 'err');
  }

  /** the check of a typed mobile number or e-mail address against the QR's hash */
  function hashCheck(kind: 'mobile' | 'email', qr: Q.SecureQr): HTMLElement {
    const label = kind === 'mobile' ? 'Check a mobile number' : 'Check an e-mail address';
    const box = input({ type: kind === 'mobile' ? 'tel' : 'email', placeholder: kind === 'mobile' ? '98765 43210' : 'name@example.com', attrs: { 'aria-label': label, autocomplete: 'off', maxlength: kind === 'mobile' ? 20 : 120 } }) as HTMLInputElement;
    const out = h('p', { class: 'small iq-match', role: 'status' });
    const run = async () => {
      const r = await Q.matches(kind, box.value, qr);
      out.className = `small iq-match ${r === true ? 'iq-yes' : r === false ? 'iq-no' : ''}`;
      out.textContent = r === true ? (kind === 'mobile' ? '✓ It matches: this is the mobile number registered with this Aadhaar.' : '✓ It matches: this is the e-mail address registered with this Aadhaar.')
        : r === false ? (kind === 'mobile' ? '✗ It does not match the mobile number registered with this Aadhaar.' : '✗ It does not match the e-mail address registered with this Aadhaar.')
        : (kind === 'mobile' ? 'Type the 10 digits of the mobile number.' : 'Type the whole e-mail address.');
    };
    box.addEventListener('keydown', (e) => { if (e.key === 'Enter') void run(); });
    return h('div', { class: 'iq-check' }, h('label', { class: 'field-label' }, label), h('div', { class: 'row' }, box, button('Check', () => run(), { small: true })), out);
  }

  async function secureCard(e: Entry, qr: Q.SecureQr): Promise<HTMLElement> {
    const all = keys(), k = await Q.whoSigned(qr.signed, qr.signature, all);
    const v = Q.verdictSecure(qr, k, all);
    const registered = { '0': 'neither', '1': 'an e-mail address', '2': 'a mobile number', '3': 'a mobile number and an e-mail address' }[qr.indicator];
    const rows: Array<[string, Node | string] | null> = [
      ['Name', qr.name || '—'],
      [/^\d{4}$/.test(qr.dob) ? 'Year of birth' : 'Date of birth', Q.dobText(qr.dob) || '—'],
      ['Gender', Q.GENDER[qr.gender.toUpperCase()] || qr.gender || '—'],
      ['Address', Q.addressLine(qr) || '—'],
      ['Aadhaar number', h('span', null, h('span', { class: 'mono' }, qr.last4 ? Q.masked(qr.last4) : '—'), h('span', { class: 'muted small' }, ' — the QR holds only the last 4 digits'))],
      qr.mobileLast4 ? ['Mobile number', h('span', { class: 'mono' }, `ending ${qr.mobileLast4}`)] : null,
      ['Registered with it', registered],
      qr.made ? ['Made by UIDAI on', Q.madeText(qr.made)] : null,
      ['Layout', qr.version ? `version ${qr.version.slice(1)} (2022 and later)` : 'the first (2019 – 2022)'],
    ];
    const checks = [qr.mobileHash ? hashCheck('mobile', qr) : null, qr.emailHash ? hashCheck('email', qr) : null].filter(Boolean) as HTMLElement[];
    const photo = await photoOf(qr);
    return marked(card(`Aadhaar Secure QR${e.from ? ` · ${e.from}` : ''}`,
      verdictNote(v),
      h('div', { class: 'iq-body' }, photo, kv(rows)),
      ...qr.notes.map((n) => h('p', { class: 'muted small' }, n)),
      checks.length ? h('div', { class: 'stack iq-checks' }, h('p', { class: 'small' }, 'The QR holds a scrambled form (a hash) of the registered details — type one to see if it matches. Nothing leaves this device.'), ...checks) : null), 'secure', v.level);
  }

  async function xmlCard(e: Entry, x: Q.XmlQr): Promise<HTMLElement> {
    const num = h('span', { class: 'mono' }, x.uid ? Q.masked(x.uid) : '—');
    const show: HTMLButtonElement | null = x.uid ? button('Show', () => { const full = num.textContent === Q.masked(x.uid!); num.textContent = full ? x.uid!.replace(/(\d{4})(?=\d)/g, '$1 ') : Q.masked(x.uid!); show!.textContent = full ? 'Hide' : 'Show'; }, { small: true, variant: 'ghost' }) : null;
    const check = h('span', { class: 'small iq-numcheck' });
    if (x.uid) {
      ids().then((d) => {
        const r = d.json<any>('ids', { text: x.uid }).readings.find((y: any) => y.kind === 'aadhaar');
        check.textContent = r?.verdict === 'valid' ? ' ✓ it passes Aadhaar’s check digit (Verhoeff) — so it was not mistyped; not proof that it was issued' : r ? ` ✗ ${r.summary}` : '';
      }).catch(() => {});
    }
    return marked(card(`Older Aadhaar QR (XML)${e.from ? ` · ${e.from}` : ''}`,
      note(h('div', { class: 'iq-verdict' }, h('strong', null, 'Not signed — it cannot be verified'), h('p', null, 'This is the QR of Aadhaar letters made before 2018: plain text that anyone can make. Compare it with the card; the Secure QR of newer cards and of the e-Aadhaar is signed by UIDAI and can be checked here.')), 'warn'),
      kv([['Aadhaar number', h('span', null, num, show ? ' ' : null, show, check)], ...x.fields.map((f) => [f[0], f[1]] as [string, string]), x.address ? ['Address', x.address] : null])), 'xml', 'warn');
  }

  async function invoiceCard(e: Entry, j: Q.Jwt): Promise<HTMLElement> {
    const mine = [...added, ...pdfKeys];
    const k = await Q.whoSignedJwt(j, mine);
    const v = Q.verdictInvoice(j, k, keys());
    const rows = Q.invoiceFields(j.invoice!, inr).map(([key, label, val]) => {
      if (key === 'SellerGstin' || key === 'BuyerGstin') {
        const c = h('span', { class: 'small iq-numcheck' });
        ids().then((d) => {
          const r = d.json<any>('ids', { text: val }).readings.find((y: any) => y.kind === 'gstin');
          c.textContent = r ? ` ${r.verdict === 'valid' ? '✓' : '✗'} ${r.summary}` : ' ✗ not a GSTIN';
        }).catch(() => {});
        return [label, h('span', null, h('span', { class: 'mono' }, val), c)] as [string, Node];
      }
      if (key === 'Irn') return [label, h('span', { class: 'mono iq-irn' }, val, /^[0-9a-f]{64}$/i.test(val) ? null : h('span', { class: 'small' }, ' — an IRN is 64 characters of 0–9 and a–f'))] as [string, Node];
      return [label, val] as [string, string];
    });
    const tp = Q.thumbprint(j);
    return marked(card(`GST e-invoice QR${e.from ? ` · ${e.from}` : ''}`,
      verdictNote(v),
      kv([...rows, typeof j.payload.iss === 'string' ? ['Issued by', j.payload.iss] : null, tp ? ['Signing certificate (SHA-1 thumbprint)', h('span', { class: 'mono iq-irn' }, tp)] : null])), 'einvoice', v.level);
  }

  function otherCard(e: Entry, why?: string): HTMLElement {
    const t = e.text.length > 400 ? e.text.slice(0, 400) + '…' : e.text;
    return marked(card(`Another kind of code${e.from ? ` · ${e.from}` : ''}`,
      note(why || 'This is not the QR of an Aadhaar card or of a GST e-invoice.', why ? 'err' : 'info'),
      h('pre', { class: 'iq-raw' }, t)), 'other', why ? 'err' : 'info');
  }

  async function render(e: Entry): Promise<void> {
    const my = seq;
    let el: HTMLElement;
    try {
      const kind = Q.kindOf(e.text);
      el = kind === 'secure' ? await secureCard(e, await Q.readSecure(e.text))
        : kind === 'xml' ? await xmlCard(e, Q.readXml(e.text))
          : kind === 'einvoice' ? await invoiceCard(e, Q.readJwt(e.text))
            : otherCard(e, kind === 'jwt' ? 'A signed token, but not a GST e-invoice’s (it has no invoice details).' : undefined);
    } catch (err) { el = otherCard(e, err instanceof Q.IdqrError ? err.message : `It could not be read: ${errMsg(err)}`); }
    if (!alive || my !== seq) return;
    el.classList.add('iq-entry');
    e.el.replaceWith(el); e.el = el;
  }

  async function add(text: string, from: string) {
    const t = text.trim();
    if (!t) return;
    const same = entries.find((x) => x.text === t);
    if (same) { same.el.scrollIntoView({ block: 'nearest' }); say('That code is shown already.'); return; }
    const e: Entry = { text: t, from, el: h('div', { class: 'muted small' }, 'Reading…') };
    entries.unshift(e); keptCodes = entries.map((x) => ({ text: x.text, from: x.from }));
    list.prepend(e.el);
    await render(e);
  }
  const rerender = () => { seq++; for (const e of entries) void render(e); };

  // ---------------------------------------------------------------- codes in: a picture, a PDF, or text
  const pic = imageInput(async (img, file) => {
    say(`Looking for the QR code in ${file.name}…`);
    try {
      const codes = (await findCodes(img, 8)).filter((c) => c.text.trim());
      if (!alive) return;
      if (!codes.length) { say(`No QR code found in ${file.name}. Hold the camera so that the whole code is in view, flat and sharp — or crop the picture to the code.`); return; }
      say(codes.length === 1 ? `One code found in ${file.name}.` : `${codes.length} codes found in ${file.name}.`);
      for (const c of codes) await add(c.text, file.name);
    } catch (e) { say(`The picture could not be read: ${errMsg(e)}`); }
  }, { label: 'Choose a picture of the QR code', paste: true, hint: phone ? 'or the camera — the whole code in view, close and sharp' : 'or drop a picture here, or paste a screenshot (Ctrl+V) · the camera reads a card held to it' });

  const readPdf = async (x: LoadedPdf) => {
    try {
      const m: any = await mupdf(), doc: any = x.doc, n = Math.min(x.pages, 6);
      let signedBy = '';
      // the certificates of its signatures: one whose fingerprint is UIDAI's checks the QR
      const sigs = signatureContents(doc);
      if (sigs.length) {
        const d = await x509().catch(() => null);
        const signers: string[] = [];
        for (const c of sigs) {
          try {
            for (const it of d ? d.bytesJson<any>('x509', c).items : []) {
              const k = Q.keyOf(it, 'pdf');
              if (!k) continue;
              if (k.uidai && !keys().some((y) => y.sha256 === k.sha256)) { pdfKeys.push(k); rerender(); }
              if (!signers.includes(k.cn)) signers.push(k.cn);
            }
          } catch { /* not a PKCS #7 the reader knows */ }
        }
        if (signers.length) signedBy = ` It is digitally signed by ${signers.join(', ')} — the PDF’s own signature is not checked here.`;
      }
      let found = 0, seen = 0;
      const look = async (scale: number, tiles: number) => {
        for (let i = 0; i < n && alive; i++) {
          const page = doc.loadPage(i), b = page.getBounds(), W = b[2] - b[0], H = b[3] - b[1];
          for (let ty = 0; ty < tiles; ty++) for (let tx = 0; tx < tiles; tx++) {
            say(`${x.name}: looking for the QR code on page ${i + 1} of ${x.pages}…`);
            // a tile with a quarter of overlap, so that a code across a seam is whole in one of them
            const tw = W / tiles, th = H / tiles, ox = Math.max(0, tx * tw - tw * 0.25), oy = Math.max(0, ty * th - th * 0.25);
            const cw = Math.min(W - ox, tw * 1.5), ch = Math.min(H - oy, th * 1.5);
            const mtx = m.Matrix.concat(m.Matrix.translate(-b[0] - ox, -b[1] - oy), m.Matrix.scale(scale, scale));
            const pix = new m.Pixmap(m.ColorSpace.DeviceRGB, [0, 0, Math.ceil(cw * scale), Math.ceil(ch * scale)], false);
            pix.clear(255);
            const dev = new m.DrawDevice(mtx, pix); page.run(dev, m.Matrix.identity); dev.close(); dev.destroy?.();
            const rgb = pix.getPixels(), pw = pix.getWidth(), ph = pix.getHeight(), data = new Uint8ClampedArray(pw * ph * 4);
            for (let a = 0, c = 0; a < rgb.length; a += 3, c += 4) { data[c] = rgb[a]; data[c + 1] = rgb[a + 1]; data[c + 2] = rgb[a + 2]; data[c + 3] = 255; }
            pix.destroy?.();
            const codes = (await findCodes({ data, width: pw, height: ph }, 8)).filter((c) => c.text.trim());
            for (const c of codes) { seen++; if (!entries.some((y) => y.text === c.text.trim())) { found++; await add(c.text, `${x.name}${x.pages > 1 ? `, page ${i + 1}` : ''}`); } }
          }
        }
      };
      await look(300 / 72, 1);
      if (!seen && alive) await look(600 / 72, 2); // a small code: closer, in quarters
      if (alive) say((found ? `${plural(found, 'code')} found in ${x.name}.` : seen ? `The code in ${x.name} is shown already.` : `No QR code found in ${x.name}.`) + signedBy);
    } catch (e) { if (alive) say(`${x.name}: ${errMsg(e)}`); }
  };
  const pdfIn = pdfInput({ label: 'Choose an e-Aadhaar or e-invoice PDF', onLoad: (xs) => { for (const x of xs) void readPdf(x); } });

  const box = textarea({ rows: 3, placeholder: 'Or paste the text a QR scanner app read (the long number of an Aadhaar QR, or an e-invoice’s token)' });
  box.setAttribute('aria-label', 'Text a QR scanner read');
  box.setAttribute('maxlength', String(Q.MAX_DIGITS + 4000));
  const check = () => { const t = box.value.trim(); if (t) { void add(t, 'pasted'); box.value = ''; } };
  box.addEventListener('paste', () => setTimeout(check, 0));
  box.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); check(); } });

  // ---------------------------------------------------------------- the keys it checks with
  const keyList = h('ul', { class: 'iq-keys' });
  const keySay = h('p', { class: 'small', role: 'status' });
  const fmtDay = (iso: string) => (iso ? new Date(iso + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '');
  const showKeys = () => {
    clear(keyList).append(
      ...Q.BUNDLED.map((k) => h('li', null, h('strong', null, k.name), ` — ${k.cn}, valid ${fmtDay(k.from)} – ${fmtDay(k.to)}`, h('span', { class: 'muted small' }, ' · built in'))),
      ...Q.PINNED.filter((p) => !keys().some((k) => k.sha256 === p.sha256)).map((p) => h('li', { class: 'iq-missing' }, h('strong', null, p.name), ` — not in this page: QRs made since February 2026 need it. Download `, h('span', { class: 'mono' }, p.file), ' from UIDAI’s Data and Downloads page and add it here; it is used only if its fingerprint is UIDAI’s (', h('span', { class: 'mono iq-fp' }, p.sha256), ').')),
      ...pdfKeys.map((k) => h('li', null, h('strong', null, k.name), ` — ${k.cn}`, h('span', { class: 'muted small' }, ' · found in a PDF’s signature (its fingerprint is UIDAI’s)'))),
      ...added.map((k) => h('li', null, h('strong', null, k.uidai ? k.name : k.cn), k.uidai ? ` — ${k.cn}` : '', k.from ? `, valid ${fmtDay(k.from)} – ${fmtDay(k.to)}` : '',
        h('span', { class: 'muted small' }, k.uidai ? ' · added by you — its fingerprint is UIDAI’s' : ' · added by you — not a key this page knows as UIDAI’s'), ' ',
        button('', () => { added = added.filter((y) => y !== k); showKeys(); rerender(); }, { icon: 'X', small: true, variant: 'ghost', title: `Remove ${k.cn}` }))));
  };
  const addCert = async (bytes: Uint8Array, name: string) => {
    try {
      const d = await x509();
      const items = d.bytesJson<any>('x509', bytes).items;
      let n = 0;
      for (const it of items) {
        if (it.key?.type && it.key.type !== 'RSA') { keySay.textContent = `${name}: a ${it.key.type} key — these QRs are signed with RSA keys.`; continue; }
        const k = Q.keyOf(it, 'added');
        if (!k) continue;
        if (keys().some((y) => y.sha256 === k.sha256)) { keySay.textContent = `${k.cn} is in the list already.`; continue; }
        added.push(k); n++;
      }
      if (n) { keySay.textContent = `${plural(n, 'key')} added from ${name}. Kept while this page is open; nothing is stored.`; showKeys(); rerender(); }
      else if (!keySay.textContent) keySay.textContent = `${name} holds no certificate or public key.`;
    } catch (e) { keySay.textContent = `${name}: ${errMsg(e)}`; }
  };
  const certPick = filePicker({ accept: '.cer,.crt,.pem,.der,.p7b,.p7c,.key,.pub,.txt,application/x-x509-ca-cert,application/pkix-cert', label: 'Add a certificate', hint: '.cer, .crt, .pem, .p7b — UIDAI’s, or an e-invoice portal’s', compact: true,
    onFiles: async (fs) => { keySay.textContent = ''; for (const f of fs) await addCert(new Uint8Array(await f.arrayBuffer()), f.name); } });
  const pem = textarea({ rows: 4, placeholder: '-----BEGIN CERTIFICATE-----\n…\n-----END CERTIFICATE-----', mono: true });
  pem.setAttribute('aria-label', 'A certificate or public key as text (PEM)');
  const pemAdd = button('Add', () => { if (pem.value.trim()) { keySay.textContent = ''; void addCert(new TextEncoder().encode(pem.value), 'the pasted text').then(() => { pem.value = ''; }); } }, { small: true });
  showKeys();

  root.append(h('div', { class: 'stack' },
    card(null,
      h('p', { class: 'iq-lead' }, 'Scan the QR on an Aadhaar card, letter or e-Aadhaar — or on a GST e-invoice — to see what it holds and whether it is genuine.'),
      pic.el, pdfIn.el,
      h('p', { class: 'muted small' }, 'An e-Aadhaar PDF’s password: the first four letters of the name in capitals and the year of birth — e.g. ASHA1990.'),
      box, h('div', { class: 'row' }, button('Check', check, { small: true })), status),
    list,
    card('The keys it checks with',
      h('p', { class: 'small' }, 'UIDAI signs every Secure QR with its key of the time; the page carries UIDAI’s public keys. An e-invoice is signed by the invoice registration portal (IRP) that made it — add that portal’s certificate to check one.'),
      keyList, certPick, h('details', null, h('summary', null, 'Paste a certificate or public key (PEM)'), pem, h('div', { class: 'row' }, pemAdd)), keySay),
    note('Everything happens on this device: the codes, the photo and what you type are never sent anywhere.', 'info')));

  // the codes of the last visit to the tab (while the page is open)
  for (const c of [...keptCodes].reverse()) void add(c.text, c.from);
  return () => { alive = false; pic.dispose(); for (const u of urls) URL.revokeObjectURL(u); urls.length = 0; };
};
