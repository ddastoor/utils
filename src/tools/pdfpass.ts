// Statement PDF Unlocker (#190) — PC + mobile. The password-protected PDFs India sends (e-Aadhaar, e-PAN, AIS/26AS,
// ITR-V, bank and card statements, CAS, CIBIL) are locked with a password built from the holder's own details by a
// format each issuer publishes. The user picks the document kind and types their own details; the tab builds the
// password by that rule and tries it locally with MuPDF (src/lib/pdf.ts tryPasswords), then saves a copy that opens
// without a password. Nothing is sent anywhere; the password and the file never leave the browser.
import { h, card, field, stack, note, actions, button, input, filePicker, downloadBlob, shareOrDownload, baseName, errMsg, type Mount } from '../ui';
import { tryPasswords, savePdf, signatureCount } from '../lib/pdf';
import { zipFiles } from '../lib/zip';
import { candidates, fieldsFor, ISSUERS, ISSUER, type Details } from '../lib/pdfpass';
import './pdfpass.css';

interface Pick { name: string; bytes: Uint8Array }
const stem = (name: string) => baseName(name).replace(/[\\/:*?"<>|]+/g, '_') || 'document';

// the detail boxes (only the ones the chosen document needs are shown)
const FIELDS: { key: keyof Details; label: string; type: string; placeholder?: string; hint?: string; maxlength?: number }[] = [
  { key: 'name', label: 'Name (as printed on the document)', type: 'text', placeholder: 'e.g. Priya Nair' },
  { key: 'dob', label: 'Date of birth (date of incorporation for a company)', type: 'date' },
  { key: 'pan', label: 'PAN', type: 'text', placeholder: 'ABCDE1234F', hint: 'Ten characters, e.g. ABCDE1234F.' },
  { key: 'mobile', label: 'Registered mobile number', type: 'tel', placeholder: '98765 43210' },
  { key: 'customerId', label: 'Customer ID / CRN / Client ID', type: 'text' },
  { key: 'account', label: 'Account number', type: 'text' },
  { key: 'cardLast4', label: 'Last 4 digits of the card', type: 'text', placeholder: '1234', maxlength: 4 },
  { key: 'custom', label: 'The password you set when you requested the statement', type: 'password' },
];

export const unlockStatement: Mount = (root, ctx) => {
  const picks: Pick[] = [];
  const details: Details = {};
  let issuerId = 'general';

  // ---- the file picker + chosen list
  const list = h('div', { class: 'stack' });
  const renderList = () => {
    list.replaceChildren(...picks.map((p, i) => h('div', { class: 'row pp-file' },
      h('span', { class: 'pp-name' }, p.name),
      button('Remove', () => { picks.splice(i, 1); renderList(); }, { variant: 'ghost', small: true }))));
  };
  const addFiles = async (files: File[]) => {
    for (const f of files) picks.push({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) });
    renderList();
  };
  const picker = filePicker({ accept: 'application/pdf,.pdf', multiple: true, label: 'Choose protected PDFs', hint: 'or drop them here', onFiles: addFiles });

  // ---- the document-kind chooser (grouped) and the per-kind note
  const groups = [...new Set(ISSUERS.map((i) => i.group))];
  const sel = h('select', { class: 'input select', 'aria-label': 'Kind of document' },
    groups.map((g) => h('optgroup', { label: g }, ISSUERS.filter((i) => i.group === g).map((i) => h('option', { value: i.id }, i.label))))) as HTMLSelectElement;
  sel.value = issuerId;
  const kindNote = h('div', { class: 'muted small' });

  // ---- the detail boxes, shown by the chosen kind
  const boxes: Partial<Record<keyof Details, HTMLInputElement>> = {};
  const wraps: Partial<Record<keyof Details, HTMLElement>> = {};
  const form = h('div', { class: 'stack' });
  for (const f of FIELDS) {
    const el = input({ type: f.type, placeholder: f.placeholder, attrs: { name: `pp-${f.key}`, autocomplete: 'off', ...(f.maxlength ? { maxlength: String(f.maxlength) } : {}) } }) as HTMLInputElement;
    el.addEventListener('input', () => { (details as any)[f.key] = el.value; });
    boxes[f.key] = el;
    wraps[f.key] = field(f.label, el, f.hint);
    form.append(wraps[f.key]!);
  }
  const syncFields = () => {
    const need = new Set(fieldsFor(issuerId));
    for (const f of FIELDS) wraps[f.key]!.hidden = !need.has(f.key);
    const n = ISSUER[issuerId]?.note || '';
    kindNote.textContent = n;
  };
  sel.addEventListener('change', () => { issuerId = sel.value; syncFields(); });
  syncFields();

  // ---- unlock
  const out = h('div', { class: 'stack' });
  const run = async () => {
    out.replaceChildren();
    if (!picks.length) throw new Error('Choose at least one PDF first.');
    const opened: { name: string; bytes: Uint8Array }[] = [];
    const rows: HTMLElement[] = [];
    for (const p of picks) {
      const cands = candidates(issuerId, details);
      let res;
      try { res = await tryPasswords(p.bytes, cands.map((c) => c.pw)); }
      catch (e) { rows.push(note(`${p.name}: ${errMsg(e)}`, 'err')); continue; }
      if (!res.needsPassword) { rows.push(note(`${p.name} opens without a password already — there is nothing to remove. (If it only has restrictions on printing or copying, use the Unlock PDF tab.)`, 'info')); continue; }
      if (res.index < 0) {
        rows.push(note(cands.length
          ? `${p.name}: none of the formats for this document opened it. Check the spelling of the name and the date of birth, try “Try common formats”, or read the exact format in the statement’s own email.`
          : `${p.name}: fill in the details this document needs above, then try again.`, 'warn'));
        continue;
      }
      const c = cands[res.index];
      const sigs = signatureCount(res.doc);
      const bytes = savePdf(res.doc, 'encrypt=none');
      const name = `${stem(p.name)}-unlocked.pdf`;
      opened.push({ name, bytes });
      rows.push(h('div', { class: 'card pp-ok' },
        note(`${p.name}: opened with ${c.label}.`, 'ok'),
        sigs ? note(`It is digitally signed (${sigs} signature${sigs > 1 ? 's' : ''}). The unlocked copy no longer proves the signature — where that matters (an e-Aadhaar, a signed certificate), keep the original.`, 'warn') : null,
        actions(button('Save the unlocked copy', () => savePdfFile(bytes, name), { variant: 'primary', small: true, icon: 'LockOpen' }))));
    }
    if (opened.length > 1) rows.unshift(actions(button(`Save all ${opened.length} unlocked copies (.zip)`, async () => {
      const blob = await zipFiles(opened.map((o) => ({ name: o.name, blob: new Blob([o.bytes as BlobPart], { type: 'application/pdf' }) })));
      const zn = 'unlocked-pdfs.zip';
      ctx.isMobile ? await shareOrDownload(blob, zn) : downloadBlob(blob, zn);
    }, { variant: 'primary', icon: 'FileArchive' })));
    out.replaceChildren(...rows);
  };
  const savePdfFile = (bytes: Uint8Array, name: string) => {
    const blob = new Blob([bytes as BlobPart], { type: 'application/pdf' });
    return ctx.isMobile ? shareOrDownload(blob, name) : downloadBlob(blob, name);
  };

  root.append(
    card('The protected PDFs', stack(picker, list,
      note('Everything happens on this device. The password you type and the files never leave your browser.'))),
    card('What kind of document is it?', stack(
      field('Document', sel), kindNote, form,
      note('The password is built from your details by the format the issuer publishes, then tried here. “Try common formats” runs every format your details allow.'))),
    actions(button('Unlock', () => { void run(); }, { variant: 'primary', icon: 'LockOpen' })),
    out);
};
