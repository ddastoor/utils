// Aadhaar Paperless Offline e-KYC Reader (potentials #189): open the share-code ZIP you downloaded from myAadhaar,
// read the signed XML (name, DOB, sex, address, photo), check UIDAI's digital signature (RSA + SHA-256 over the
// canonical XML, WebCrypto, against UIDAI's bundled keys) and the enveloped-document digest, and check a mobile number
// or e-mail against the file's hashes with your Share Code. The ZIP is opened by 7-Zip; the XML is read and canonicalised
// by devcore-ekyc; the keys and helpers are the Aadhaar & e-Invoice QR tab's. Nothing leaves the device.
// CLAUDE.md §3 "Aadhaar Offline e-KYC Reader".
import { h, card, field, input, button, filePicker, clear, stack, note, errMsg, toast, type Mount } from '../ui';
import { listArchive, extractArchive, type ArchiveList } from '../lib/sevenzip-client';
import { devcore } from '../wasm/devcore';
import { readEkyc, digestOk, whoSignedXml, verdictEkyc, matchContact, keyList, type Ekyc } from '../lib/idekyc';
import * as Q from '../lib/idqr';
import './idekyc.css';

// kept while the page is open (another tab and back), never stored: the last file read and any certificates added
let kept: { bytes: Uint8Array; share: string; name: string } | null = null;
let added: Q.Key[] = [];

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
const fmtDay = (iso: string) => (iso ? new Date(iso + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '');

export const mount: Mount = (root, _ctx) => {
  let alive = true, seq = 0;
  const keys = () => keyList(added);

  const zipError = (m: string, code: string): string => {
    if (/^WRONG_PASSWORD/.test(m)) return 'The Share Code is wrong — type the 4-digit code you set when you downloaded the file.';
    if (/^PASSWORD/.test(m)) return 'This ZIP needs the Share Code — type it above and press Open.';
    if (/^NOT_ARCHIVE/.test(m)) return 'This is not a ZIP. Choose the .zip you downloaded from myAadhaar.';
    if (/^DAMAGED/.test(m)) return 'The ZIP is damaged or cut short.';
    if (/internal error/i.test(m) && /[^\x20-\x7e]/.test(code)) return 'The Share Code has letters beyond English; UIDAI’s code is four digits.';
    return m;
  };

  // ---- the result card -------------------------------------------------------------------------
  const result = h('div', { class: 'stack ek-result', role: 'status', 'aria-live': 'polite' });

  function hashCheck(kind: 'mobile' | 'email', e: Ekyc, share: string): HTMLElement {
    const label = kind === 'mobile' ? 'Check a mobile number' : 'Check an e-mail address';
    const box = input({ type: kind === 'mobile' ? 'tel' : 'email', placeholder: kind === 'mobile' ? '98765 43210' : 'name@example.com', attrs: { 'aria-label': label, autocomplete: 'off', maxlength: kind === 'mobile' ? '20' : '120' } }) as HTMLInputElement;
    const out = h('p', { class: 'small ek-match', role: 'status' });
    const run = async () => {
      const r = await matchContact(kind, box.value, share, e);
      out.className = `small ek-match ${r === true ? 'ek-yes' : r === false ? 'ek-no' : ''}`;
      out.textContent = r === true ? (kind === 'mobile' ? '✓ It matches: this is the mobile number registered with this Aadhaar.' : '✓ It matches: this is the e-mail address registered with this Aadhaar.')
        : r === false ? (kind === 'mobile' ? '✗ It does not match the registered mobile number.' : '✗ It does not match the registered e-mail address.')
        : (kind === 'mobile' ? 'Type the 10 digits of the mobile number.' : 'Type the whole e-mail address.');
    };
    box.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') void run(); });
    return h('div', { class: 'ek-check' }, h('label', { class: 'field-label' }, label), h('div', { class: 'row' }, box, button('Check', () => run(), { small: true })), out);
  }

  async function render() {
    const my = ++seq;
    clear(result);
    if (!kept) return;
    const dev = await devcore('ekyc').catch((e) => { if (alive && my === seq) clear(result).append(note(`The reader could not be loaded: ${errMsg(e)}`, 'err')); return null; });
    if (!dev || !alive || my !== seq) return;
    let e: Ekyc;
    try { e = readEkyc(kept.bytes, dev); } catch (err) { clear(result).append(note(`The XML could not be read: ${errMsg(err)}`, 'err')); return; }
    if (!e.ok) { clear(result).append(note(e.error || 'This file is not an Aadhaar offline e-KYC XML.', 'err')); return; }

    const all = keys();
    const who = e.sig ? await whoSignedXml(e.sig, all) : null;
    const dig = e.sig ? await digestOk(e.sig) : false;
    if (!alive || my !== seq) return;
    const v = verdictEkyc(e, who, dig);

    const rows: Array<[string, Node | string] | null> = [
      ['Name', e.name || '—'],
      [/^\d{4}$/.test(e.dob) ? 'Year of birth' : 'Date of birth', Q.dobText(e.dob) || '—'],
      ['Gender', Q.GENDER[e.gender.toUpperCase()] || e.gender || '—'],
      ['Address', Q.addressLine(e.poa) || '—'],
      ['Aadhaar number', h('span', null, h('span', { class: 'mono' }, e.last4 ? Q.masked(e.last4) : '—'), h('span', { class: 'muted small' }, ' — the file holds only the last 4 digits'))],
      e.made ? ['Made by UIDAI on', h('span', null, `${fmtDay(e.made.date)}, ${e.made.time}`, h('span', { class: 'muted small' }, ' · India time'))] : null,
    ];
    const kv = h('dl', { class: 'kv ek-kv' }, ...rows.filter(Boolean).flatMap((r) => [h('dt', null, r![0]), h('dd', null, r![1])]));

    let photo: HTMLElement | null = null;
    if (e.photoBase64) {
      photo = h('figure', { class: 'ek-photo' }, h('img', { src: `data:image/jpeg;base64,${e.photoBase64}`, alt: `The photo in the file${e.name ? ` (${e.name})` : ''}`, width: 120 }), h('figcaption', { class: 'muted small' }, 'Photo'));
    }
    const checks = [e.mobileHash ? hashCheck('mobile', e, kept.share) : null, e.emailHash ? hashCheck('email', e, kept.share) : null].filter(Boolean) as HTMLElement[];

    const vnote = note(h('div', { class: 'ek-verdict' }, h('strong', null, v.title), ...v.lines.map((l) => h('p', null, l))), v.level === 'ok' ? 'ok' : v.level === 'warn' ? 'warn' : 'err');
    const copyText = () => [`Name: ${e.name}`, `${/^\d{4}$/.test(e.dob) ? 'Year of birth' : 'Date of birth'}: ${Q.dobText(e.dob)}`, `Gender: ${Q.GENDER[e.gender.toUpperCase()] || e.gender}`, `Address: ${Q.addressLine(e.poa)}`, `Aadhaar: ${e.last4 ? Q.masked(e.last4) : ''}`, e.made ? `Made by UIDAI: ${fmtDay(e.made.date)} ${e.made.time} IST` : '', `Signature: ${v.title}`].filter(Boolean).join('\n');

    clear(result).append(card(`Offline e-KYC${kept.name ? ` · ${kept.name}` : ''}`,
      vnote,
      h('div', { class: 'ek-body' }, photo, kv),
      h('div', { class: 'row' }, button('Copy the details', () => { navigator.clipboard?.writeText(copyText()).then(() => toast('Details copied'), () => {}); }, { small: true, variant: 'ghost', icon: 'Copy' })),
      checks.length ? h('div', { class: 'stack ek-checks' }, h('p', { class: 'small' }, 'The file holds a scrambled form (a hash) of the registered mobile number and e-mail — made from the value and your Share Code. Type one to see if it matches. Nothing leaves this device.'), ...checks) : null));
  }

  // ---- open the ZIP ----------------------------------------------------------------------------
  let file: { blob: Blob; name: string } | null = null;
  const status = h('div', { class: 'small ek-status', role: 'status', 'aria-live': 'polite' });
  const say = (t: string) => { status.textContent = t; };
  const shareIn = input({ type: 'text', placeholder: '4-digit Share Code', attrs: { inputmode: 'numeric', autocomplete: 'off', 'aria-label': 'Share Code', maxlength: '32' } }) as HTMLInputElement;

  const open = async () => {
    if (!file) { say('Choose the ZIP you downloaded from myAadhaar first.'); return; }
    const code = shareIn.value.trim();
    if (!code) { say('Type the Share Code — the code you set when you downloaded the file.'); shareIn.focus(); return; }
    say('Opening the ZIP…');
    let listing: ArchiveList;
    try { listing = await listArchive(file.blob, file.name, code); }
    catch (err) { say(zipError(errMsg(err), code)); return; }
    const xmlEntry = listing.entries.find((x) => !x.dir && /\.xml$/i.test(x.path));
    if (!xmlEntry) { say('The ZIP has no XML in it — this is not an Aadhaar offline e-KYC file.'); return; }
    let bytes: Uint8Array | undefined;
    try {
      const ex = await extractArchive(file.blob, file.name, code, [xmlEntry.path]);
      bytes = ex.find((x) => x.path === xmlEntry.path)?.data;
    } catch (err) { say(zipError(errMsg(err), code)); return; }
    if (!bytes) { say('Could not read the XML from the ZIP.'); return; }
    kept = { bytes, share: code, name: file.name };
    say('');
    await render();
  };
  shareIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') void open(); });

  const pic = filePicker({
    accept: '.zip,application/zip,application/x-zip-compressed', label: 'Choose the offline e-KYC ZIP',
    hint: 'the .zip you downloaded from myAadhaar (Offline e-KYC)',
    onFiles: (fs) => { if (fs[0]) { file = { blob: fs[0], name: fs[0].name }; say(`${fs[0].name} chosen. Type the Share Code and press Open.`); if (shareIn.value.trim()) void open(); else shareIn.focus(); } },
  });

  // ---- the keys it checks with (add a certificate) ---------------------------------------------
  const keyUl = h('ul', { class: 'ek-keys' });
  const keySay = h('p', { class: 'small', role: 'status' });
  const showKeys = () => {
    clear(keyUl).append(
      ...Q.BUNDLED.map((k) => h('li', null, h('strong', null, k.name), ` — ${k.cn}, valid ${fmtDay(k.from)} – ${fmtDay(k.to)}`, h('span', { class: 'muted small' }, ' · built in'))),
      ...Q.PINNED.filter((p) => !keys().some((k) => k.sha256 === p.sha256)).map((p) => h('li', { class: 'ek-missing' }, h('strong', null, p.name), ` — not in this page: files made since February 2026 need it. Download `, h('span', { class: 'mono' }, p.file), ' from UIDAI’s Data and Downloads page and add it here (used only if its fingerprint is UIDAI’s: ', h('span', { class: 'mono ek-fp' }, p.sha256), ').')),
      ...added.map((k) => h('li', null, h('strong', null, k.uidai ? k.name : k.cn), k.uidai ? ` — ${k.cn}` : '', k.from ? `, valid ${fmtDay(k.from)} – ${fmtDay(k.to)}` : '',
        h('span', { class: 'muted small' }, k.uidai ? ' · added by you — its fingerprint is UIDAI’s' : ' · added by you — not a key this page knows as UIDAI’s'), ' ',
        button('', () => { added = added.filter((y) => y !== k); showKeys(); void render(); }, { icon: 'X', small: true, variant: 'ghost', title: `Remove ${k.cn}` }))));
  };
  const addCert = async (bytes: Uint8Array, name: string) => {
    try {
      const d = await devcore('x509');
      const items = d.bytesJson<any>('x509', bytes).items;
      let n = 0;
      for (const it of items) {
        if (it.key?.type && it.key.type !== 'RSA') { keySay.textContent = `${name}: a ${it.key.type} key — UIDAI signs with RSA keys.`; continue; }
        const k = Q.keyOf(it, 'added');
        if (!k) continue;
        if (keys().some((y) => y.sha256 === k.sha256)) { keySay.textContent = `${k.cn} is in the list already.`; continue; }
        added.push(k); n++;
      }
      if (n) { keySay.textContent = `${plural(n, 'key')} added from ${name}. Kept while this page is open; nothing is stored.`; showKeys(); void render(); }
      else if (!keySay.textContent) keySay.textContent = `${name} holds no certificate or public key.`;
    } catch (e) { keySay.textContent = `${name}: ${errMsg(e)}`; }
  };
  const certPick = filePicker({ accept: '.cer,.crt,.pem,.der,.p7b,.p7c,.txt,application/x-x509-ca-cert,application/pkix-cert', label: 'Add a certificate', hint: 'UIDAI’s current certificate (.cer, .crt, .pem)', compact: true,
    onFiles: async (fs) => { keySay.textContent = ''; for (const f of fs) await addCert(new Uint8Array(await f.arrayBuffer()), f.name); } });
  showKeys();

  root.append(stack(
    card(null,
      h('p', { class: 'ek-lead' }, 'Open the Aadhaar Paperless Offline e-KYC file you downloaded from myAadhaar — a ZIP locked with your Share Code — to see its details and photo and whether UIDAI signed it. Everything happens on this device; nothing is sent anywhere.'),
      pic,
      field('Share Code', h('div', { class: 'row' }, shareIn, button('Open', () => void open(), { small: true }))),
      status),
    result,
    card('The keys it checks with',
      h('p', { class: 'small' }, 'UIDAI signs every offline e-KYC file with its key of the time; the page carries UIDAI’s public keys. A file newer than them needs UIDAI’s current certificate — add it below.'),
      keyUl, certPick, keySay),
    note(h('div', null,
      h('p', null, h('strong', null, 'What “genuine” means here:'), ' UIDAI signed the file and it has not been changed since. It does not prove the holder’s identity — only that the data came from UIDAI, unaltered.'),
      h('p', null, 'The file carries only the last four digits of the Aadhaar number (already masked). The mobile and e-mail check needs the same Share Code used to download the file. Nothing you open or type is sent anywhere.')), 'info')));

  if (kept) void render();
  return () => { alive = false; };
};
