// PDF / EPUB Creator (potentials #72; the owner, 21 Nov 2026: "kind of like a rich text editor where the user can either type, copy, paste, and even
// embed another PDF and copy paste pictures, insert pictures, and finally there should be an option to convert to either PDF or EPUB. Use all the
// existing functionality that is already there" — PC only).
// The editor is the browser's own editing (contentEditable; its undo); what is pasted, dropped or opened is cleaned by src/lib/richtext.ts (Word,
// Google Docs, LibreOffice, web pages); the PDF and the EPUB are src/lib/docmake.ts (MuPDF's HTML layout in Literata or Noto Sans; an embedded PDF's
// pages grafted exactly as they are, or drawn as pictures). The document is kept while the page is open (through other tabs); a draft is an .html
// file (pictures and PDFs inside) that opens here again. Nothing leaves the device.
import { h, ic, card, button, note, actions, errMsg, progress, select, segmented, field, input, toggle, downloadBlob, pickFiles, filePicker, readBytes, type Mount } from '../ui';
import { onLeave } from '../lifecycle';
import { imagePicker } from '../lib/imgtools';
import { passwordAsker, openWithPassword, stem, type LoadedPdf } from '../lib/pdfui';
import { parseRanges, pageThumb, savePdf, openPdf } from '../lib/pdf';
import { loadImg, resizeImg, encodeImg } from '../lib/imgio';
import { readExif } from '../lib/exif';
import { pictureType } from '../lib/articles';
import { give } from '../lib/handoff';
import { readTextFile } from '../lib/textfile';
import { cleanPaste, docBlocks, textToHtml, wordCount, escAttr, escText, type T } from '../lib/richtext';
import type { PicMime, DocOptions } from '../lib/docmake';
import './creator.css';

interface PicEntry { id: string; bytes: Uint8Array; mime: PicMime; w: number; h: number }
interface EmbedEntry { id: string; name: string; bytes: Uint8Array; count: number; pages: number[]; mode: 'pages' | 'pictures' }
type Settings = Required<Pick<DocOptions, 'size' | 'margin' | 'font' | 'fontSize' | 'numbers'>> & { cover: boolean };

/** the document, kept while the page is open (through other tabs): its content (pictures without their addresses, PDFs as empty blocks) */
const kept = {
  html: '', title: '', author: '', next: 1,
  pics: new Map<string, PicEntry>(), embeds: new Map<string, EmbedEntry>(),
  o: { size: 'a4', margin: 'normal', font: 'serif', fontSize: 11, numbers: 'plain', cover: true } as Settings,
  /** what was last saved (a PDF, an EPUB or a draft): leaving with other content asks first */
  saved: '',
};
const MAX_SIDE = 3200;
const SIZES: Array<[string, string]> = [['w25', '25 %'], ['w33', '33 %'], ['w50', 'Half'], ['w75', '75 %'], ['w100', 'Full width'], ['', 'Own size']];
const BLOCKS: Array<[string, string]> = [['div', 'Paragraph'], ['h1', 'Heading 1'], ['h2', 'Heading 2'], ['h3', 'Heading 3'], ['h4', 'Heading 4'], ['blockquote', 'Quote'], ['pre', 'Code block']];
const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-GB')} ${n === 1 ? one : many}`;
const kb = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1e3))} KB`);
const bump = (el: HTMLElement, k: string) => { el.dataset[k] = String(+(el.dataset[k] || 0) + 1); };
const newId = (p: string) => `${p}${kept.next++}`;
/** pages (0-based) in words: "all 12 pages", "pages 1–3, 5 of 12" */
export function pagesWords(pages: number[], count: number): string {
  if (pages.length === count && pages.every((p, i) => p === i)) return count === 1 ? 'its page' : `all ${count} pages`;
  const runs: string[] = [];
  for (let i = 0; i < pages.length;) {
    let j = i;
    while (j + 1 < pages.length && pages[j + 1] === pages[j] + 1) j++;
    runs.push(j > i ? `${pages[i] + 1}–${pages[j] + 1}` : `${pages[i] + 1}`);
    i = j + 1;
  }
  return `${pages.length === 1 ? 'page' : 'pages'} ${runs.join(', ')} of ${count}`;
}
/** an element of the browser's DOM as the walker's tree (elements 400 deep: their text) */
function toT(el: Element, depth = 0): T {
  return {
    tag: el.localName.toLowerCase(), attrs: Object.fromEntries([...el.attributes].map((a) => [a.name.toLowerCase(), a.value])),
    kids: depth > 400 ? [el.textContent || ''] : [...el.childNodes].flatMap<T | string>((n) => (n.nodeType === 3 ? [n.nodeValue || ''] : n.nodeType === 1 ? [toT(n as Element, depth + 1)] : [])),
  };
}
const dataUrlBytes = (u: string) => { const b = atob(u.slice(u.indexOf(',') + 1)); const out = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) out[i] = b.charCodeAt(i); return out; };
const b64 = (bytes: Uint8Array) => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s); };

/** a picture for the document: JPEG, PNG or GIF as it came (turned upright where its EXIF says so, at most 3,200 px long), any other kind made
 *  a JPEG (a PNG where it is see-through) */
async function makePicture(f: Blob): Promise<PicEntry> {
  const bytes = await readBytes(f), type = pictureType(bytes);
  let keep = (type === 'image/jpeg' || type === 'image/png' || type === 'image/gif') && bytes.length <= 12e6;
  if (keep && type === 'image/jpeg') { try { const o = (await readExif(f)).orientation; if (o && o !== 1) keep = false; } catch { /* no EXIF */ } }
  if (keep) {
    try {
      const bmp = await createImageBitmap(new Blob([bytes as BlobPart], { type }), { imageOrientation: 'none' } as any);
      const w = bmp.width, hh = bmp.height; bmp.close();
      if (Math.max(w, hh) <= MAX_SIDE && w > 0 && hh > 0) return { id: newId('p'), bytes, mime: type as PicMime, w, h: hh };
    } catch { /* decoded below */ }
  }
  let img = await loadImg(f);
  const s = Math.min(1, MAX_SIDE / Math.max(img.width, img.height));
  if (s < 1) img = await resizeImg(img, Math.round(img.width * s), Math.round(img.height * s));
  let alpha = false;
  for (let i = 3; i < img.data.length; i += 4) if (img.data[i] < 250) { alpha = true; break; }
  const blob = await encodeImg(img, alpha ? 'png' : 'jpeg', 88);
  return { id: newId('p'), bytes: await readBytes(blob), mime: alpha ? 'image/png' : 'image/jpeg', w: img.width, h: img.height };
}

/** an EPUB's cover: the title and the author on a 2 : 3 picture */
async function drawCover(title: string, author: string): Promise<{ bytes: Uint8Array; mime: 'image/jpeg' }> {
  const W = 1200, H = 1800, c = new OffscreenCanvas(W, H), g = c.getContext('2d')!;
  g.fillStyle = '#f5f1e8'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#28324a'; g.fillRect(0, 0, W, 90); g.fillRect(0, H - 90, W, 90);
  const lines = (text: string, font: string, max: number, most: number) => {
    g.font = font; const out: string[] = []; let line = '';
    for (const word of text.split(/\s+/)) { const t = line ? `${line} ${word}` : word; if (g.measureText(t).width <= max || !line) line = t; else { out.push(line); line = word; } }
    if (line) out.push(line);
    return out.length > most ? [...out.slice(0, most - 1), `${out.slice(most - 1).join(' ').slice(0, 40)} …`] : out;
  };
  g.fillStyle = '#1b1b1b'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const tl = lines(title, 'bold 100px Georgia, "Times New Roman", serif', W - 200, 6);
  let y = H * 0.4 - (tl.length - 1) * 60;
  for (const l of tl) { g.fillText(l, W / 2, y); y += 120; }
  if (author) { g.fillStyle = '#444'; for (const l of lines(author, '54px Georgia, "Times New Roman", serif', W - 240, 2)) { g.fillText(l, W / 2, y + 80); y += 70; } }
  const blob = await c.convertToBlob({ type: 'image/jpeg', quality: 0.9 });
  return { bytes: new Uint8Array(await blob.arrayBuffer()), mime: 'image/jpeg' };
}

const fontLoader = (f: string) => fetch(new URL(`vendor/fonts/${f}`, document.baseURI).href).then((r) => { if (!r.ok) throw new Error('Could not load the document’s font — check the connection and try again.'); return r.arrayBuffer(); }).then((b) => new Uint8Array(b));

// the page asks before it is closed while the document has changes not saved (also after the tab is left: the document is still here)
const snapshotOf = (html: string) => `${kept.title}\n${kept.author}\n${html}`;
/** the document holds something: a picture, an embedded PDF or a letter (not only blank lines and page breaks) */
const hasContent = (html: string) => /<img\b|\bcr-pdf\b/.test(html)
  || /\S/.test(html.replace(/<div[^>]*\bcr-break\b[^>]*>[^<]*<\/div>/g, '').replace(/<[^>]*>/g, '').replace(/&nbsp;|&#160;/g, ' '));
const dirty = () => hasContent(kept.html) && snapshotOf(kept.html) !== kept.saved;
const onUnload = (e: BeforeUnloadEvent) => { if (dirty()) { e.preventDefault(); e.returnValue = ''; } };
const watchUnload = () => { window.removeEventListener('beforeunload', onUnload); if (dirty()) window.addEventListener('beforeunload', onUnload); };

export const mount: Mount = (root) => {
  let alive = true;
  const urls = new Map<string, string>();
  const urlOf = (id: string) => { let u = urls.get(id); const p = kept.pics.get(id); if (!u && p) { u = URL.createObjectURL(new Blob([p.bytes as BlobPart], { type: p.mime })); urls.set(id, u); } return u || ''; };
  const docs = new Map<string, Promise<any>>(); // the embedded PDFs opened (for their thumbnails)
  const docOf = (e: EmbedEntry) => { let d = docs.get(e.id); if (!d) { d = openPdf(e.bytes); docs.set(e.id, d); } return d; };

  // ---------------------------------------------------------------- the editor
  const editor = h('div', { class: ['dc-page', kept.o.font === 'sans' && 'dc-sans'], contenteditable: 'true', role: 'textbox', 'aria-multiline': 'true', 'aria-label': 'Your document', spellcheck: 'true', 'data-placeholder': 'Type here, or paste from Word, Google Docs or a web page…' });
  const status = h('div', { class: 'dc-status muted small', 'aria-live': 'polite' });
  const said = h('div', { class: 'dc-said', role: 'status' });
  const say = (text: string, kind: 'info' | 'warn' | 'ok' | 'err' = 'info') => { said.replaceChildren(text ? note(text, kind) : ''); };
  let saved: Range | null = null;
  const inEditor = (n: Node | null) => !!n && (n === editor || editor.contains(n));
  const onSel = () => {
    const s = getSelection();
    if (s && s.rangeCount && inEditor(s.anchorNode)) { saved = s.getRangeAt(0).cloneRange(); syncBars(); }
  };
  document.addEventListener('selectionchange', onSel);
  /** the caret back where it was (a toolbar's select or a panel took the focus) — at the end when there was none */
  const restore = () => {
    const s = getSelection()!;
    // the document has the focus: its own selection is the one to act on (a selectionchange may not have arrived yet — keys typed fast)
    if (document.activeElement === editor && s.rangeCount && inEditor(s.anchorNode)) { saved = s.getRangeAt(0).cloneRange(); return; }
    editor.focus({ preventScroll: true });
    if (saved && inEditor(saved.startContainer)) { s.removeAllRanges(); s.addRange(saved); return; }
    const r = document.createRange(); r.selectNodeContents(editor); r.collapse(false); s.removeAllRanges(); s.addRange(r);
  };
  const exec = (cmd: string, value?: string) => { restore(); document.execCommand(cmd, false, value); changed(); };
  // the editor's paragraphs are <div>s: Chrome puts a list made of a paragraph inside it, and <p><ul> is no HTML (a draft opened again would
  // break it apart); <div><ul> is — so what comes in as <p> becomes a <div> (src/lib/richtext.ts reads a <div> as a paragraph)
  const asDivs = (html: string) => html.replace(/<p(\s[^>]*)?>/g, '<div$1>').replace(/<\/p>/g, '</div>');
  const insertHtml = (html: string) => { restore(); document.execCommand('insertHTML', false, asDivs(html)); hydrate(); changed(); };
  /** the whole document set at once (a file opened in its place) */
  const setDoc = (html: string) => { editor.innerHTML = asDivs(html) || '<div><br></div>'; hydrate(); changed(); };
  /** a block (an embedded PDF, a page break, a table) where the caret is, at the document's top level — never inside a list, a heading or a table:
   *  in place of a blank line; else a blank line is made before or after the block the caret is in (a paragraph split at the caret first) and the
   *  block goes into it. Chrome moves a caret put between two blocks into the end of the first (a list's last item) — inside a paragraph it stays. */
  const insertBlock = (html: string) => {
    restore();
    const s = getSelection()!;
    let top: Node | null = s.anchorNode;
    while (top && top.parentNode !== editor) top = top.parentNode;
    const el = top && top.nodeType === 1 ? top as Element : null;
    const plain = !!el && /^(DIV|P)$/.test(el.nodeName) && !el.classList.contains('cr-break') && !el.classList.contains('cr-pdf') && !el.querySelector('img, .cr-pdf, .cr-break, ul, ol, table, h1, h2, h3, h4, blockquote, pre');
    const blankLine = () => { const d = document.createElement('div'); d.append(document.createElement('br')); return d; };
    let target: Element | null = plain && !(el!.textContent || '').trim() ? el : null;
    if (!target) {
      target = blankLine();
      if (!top) editor.append(target);
      else if (plain && s.isCollapsed && s.anchorNode) {
        const side = (atStart: boolean) => { const r = document.createRange(); r.selectNodeContents(top!); if (atStart) r.setEnd(s.anchorNode!, s.anchorOffset); else r.setStart(s.anchorNode!, s.anchorOffset); return r.toString().trim(); };
        if (!side(true)) top.parentNode!.insertBefore(target, top);
        else if (!side(false)) top.parentNode!.insertBefore(target, top.nextSibling);
        else { document.execCommand('insertParagraph'); let half: Node | null = getSelection()!.anchorNode; while (half && half.parentNode !== editor) half = half.parentNode; editor.insertBefore(target, half); }
      } else top.parentNode!.insertBefore(target, top.nextSibling);
    }
    const r = document.createRange(); r.setStart(target, 0); r.collapse(true);
    s.removeAllRanges(); s.addRange(r);
    document.execCommand('insertHTML', false, html);
    hydrate(); changed();
  };

  /** the content as kept: pictures without their addresses, embedded PDFs as empty blocks, no marks of the editor's own */
  const snapshot = () => {
    const c = editor.cloneNode(true) as HTMLElement;
    c.querySelectorAll('img[data-pic]').forEach((im) => { im.removeAttribute('src'); im.classList.remove('sel'); if (!im.getAttribute('class')) im.removeAttribute('class'); });
    c.querySelectorAll('.cr-pdf').forEach((d) => d.replaceChildren());
    c.querySelectorAll('.cr-break').forEach((d) => d.replaceChildren('Page break'));
    return c.innerHTML;
  };
  /** pictures their addresses, embedded PDFs their face, page breaks their label (after the content was set or changed) */
  const hydrate = () => {
    editor.querySelectorAll<HTMLImageElement>('img[data-pic]').forEach((im) => { const u = urlOf(im.dataset.pic || ''); if (u) { if (im.getAttribute('src') !== u) im.src = u; } else im.remove(); });
    editor.querySelectorAll<HTMLElement>('.cr-pdf').forEach((d) => { if (!kept.embeds.has(d.dataset.pdf || '')) d.remove(); else if (!d.firstChild) fillEmbed(d); });
    editor.querySelectorAll<HTMLElement>('.cr-break').forEach((d) => { d.contentEditable = 'false'; if (d.textContent !== 'Page break') d.replaceChildren('Page break'); });
  };
  const counts = () => {
    const words = wordCount(editor.innerText || '') - [...editor.querySelectorAll<HTMLElement>('.cr-pdf, .cr-break')].reduce((n, b) => n + wordCount(b.innerText || ''), 0), pics = editor.querySelectorAll('img[data-pic]').length, pdfs = [...editor.querySelectorAll<HTMLElement>('.cr-pdf')].map((d) => kept.embeds.get(d.dataset.pdf || '')).filter(Boolean) as EmbedEntry[];
    const breaks = editor.querySelectorAll('.cr-break').length;
    editor.toggleAttribute('data-empty', !hasContent(kept.html));
    status.textContent = [plural(words, 'word'), pics && plural(pics, 'picture'), pdfs.length && `${plural(pdfs.length, 'PDF')} (${plural(pdfs.reduce((n, e) => n + e.pages.length, 0), 'page')})`, breaks && plural(breaks, 'page break'), dirty() ? 'not saved yet' : kept.saved && hasContent(kept.html) ? 'saved' : ''].filter(Boolean).join(' · ');
  };
  let changeTimer = 0;
  const changed = () => {
    clearTimeout(changeTimer);
    changeTimer = window.setTimeout(() => { if (!alive) return; kept.html = snapshot(); watchUnload(); counts(); }, 150);
    syncBars();
  };
  editor.addEventListener('input', changed);

  // ---------------------------------------------------------------- the toolbar
  const tb = h('div', { class: 'dc-toolbar', role: 'toolbar', 'aria-label': 'Formatting' });
  const blockSel = select(BLOCKS as Array<[string, string]>, 'div', (v) => { exec('formatBlock', `<${v}>`); }, 'Paragraph style');
  const press: Record<string, HTMLButtonElement> = {};
  const tool = (label: string, iconName: string, fn: () => void, state?: string, key?: string) => {
    const b = button('', fn, { icon: iconName, title: key ? `${label} (${key})` : label, small: true });
    b.setAttribute('aria-label', label);
    if (state) { b.setAttribute('aria-pressed', 'false'); press[state] = b; }
    return b;
  };
  const sep = () => h('span', { class: 'dc-sep', 'aria-hidden': 'true' });
  tb.append(
    blockSel, sep(),
    tool('Bold', 'Bold', () => exec('bold'), 'bold', 'Ctrl+B'), tool('Italic', 'Italic', () => exec('italic'), 'italic', 'Ctrl+I'),
    tool('Underline', 'Underline', () => exec('underline'), 'underline', 'Ctrl+U'), tool('Strike-through', 'Strikethrough', () => exec('strikeThrough'), 'strikeThrough'),
    tool('Superscript', 'Superscript', () => exec('superscript'), 'superscript'), tool('Subscript', 'Subscript', () => exec('subscript'), 'subscript'),
    tool('Code', 'Code', () => toggleCode()), sep(),
    tool('Bulleted list', 'List', () => exec('insertUnorderedList'), 'insertUnorderedList'), tool('Numbered list', 'ListOrdered', () => exec('insertOrderedList'), 'insertOrderedList'),
    tool('Indent less', 'ListIndentDecrease', () => exec('outdent'), undefined, 'Shift+Tab in a list'), tool('Indent more', 'ListIndentIncrease', () => exec('indent'), undefined, 'Tab in a list'), sep(),
    tool('Align left', 'AlignLeft', () => exec('justifyLeft'), 'justifyLeft'), tool('Centre', 'AlignCenter', () => exec('justifyCenter'), 'justifyCenter'),
    tool('Align right', 'AlignRight', () => exec('justifyRight'), 'justifyRight'), tool('Justify', 'AlignJustify', () => exec('justifyFull'), 'justifyFull'), sep(),
    tool('Link', 'Link', () => openLink(), undefined, 'Ctrl+K'), tool('Remove link', 'Unlink', () => exec('unlink')),
    tool('Table', 'Table', () => insertBlock('<table><tbody><tr><th>Heading</th><th>Heading</th><th>Heading</th></tr><tr><td><br></td><td><br></td><td><br></td></tr><tr><td><br></td><td><br></td><td><br></td></tr></tbody></table><div><br></div>')),
    tool('Line across', 'Minus', () => exec('insertHorizontalRule')),
    tool('Page break', 'SeparatorHorizontal', () => insertBlock('<div class="cr-break" contenteditable="false">Page break</div><div><br></div>')), sep(),
    tool('Insert picture', 'ImagePlus', () => openPics()), tool('Insert a PDF', 'FilePlus', () => openPdfPanel()), sep(),
    tool('Clear formatting', 'RemoveFormatting', () => exec('removeFormat')),
    tool('Undo', 'Undo2', () => exec('undo'), undefined, 'Ctrl+Z'), tool('Redo', 'Redo2', () => exec('redo'), undefined, 'Ctrl+Y'),
  );
  // the toolbar's buttons leave the caret in the document
  tb.addEventListener('mousedown', (e) => { if ((e.target as Element).closest('button')) e.preventDefault(); });
  // one stop for Tab: the style list, then the buttons as one group the arrow keys move through (the toolbar pattern of WAI-ARIA)
  const btns = [...tb.querySelectorAll<HTMLButtonElement>('button')];
  const rove = (i: number) => { btns.forEach((b, j) => { b.tabIndex = j === i ? 0 : -1; }); btns[i].focus(); };
  btns.forEach((b, j) => { b.tabIndex = j ? -1 : 0; });
  tb.addEventListener('keydown', (e) => {
    const i = btns.indexOf(e.target as HTMLButtonElement);
    if (i < 0) return;
    const to = e.key === 'ArrowRight' ? (i + 1) % btns.length : e.key === 'ArrowLeft' ? (i - 1 + btns.length) % btns.length : e.key === 'Home' ? 0 : e.key === 'End' ? btns.length - 1 : -1;
    if (to >= 0) { e.preventDefault(); rove(to); }
  });
  const blockOf = (n: Node | null): string => {
    for (let x: Node | null = n; x && x !== editor; x = x.parentNode) if (x.nodeType === 1 && /^(p|h[1-6]|blockquote|pre|li|td|th|div)$/i.test((x as Element).localName)) {
      const t = (x as Element).localName.toLowerCase();
      if (t === 'li' || t === 'td' || t === 'th' || t === 'div' || t === 'p') return 'div';
      return t === 'h5' || t === 'h6' ? 'h4' : t;
    }
    return 'div';
  };
  const closest = (sel: string) => { const s = getSelection(); const n = s && s.rangeCount ? s.anchorNode : null; const el = n ? (n.nodeType === 1 ? n as Element : n.parentElement) : null; return el && inEditor(el) ? el.closest(sel) : null; };

  // ---------------------------------------------------------------- bars that follow the caret: a picture chosen, a table, a link
  const picBar = h('div', { class: 'dc-bar', hidden: true, role: 'group', 'aria-label': 'The picture chosen' });
  const tableBar = h('div', { class: 'dc-bar', hidden: true, role: 'group', 'aria-label': 'The table' });
  const linkBar = h('div', { class: 'dc-bar', hidden: true, role: 'group', 'aria-label': 'Link' });
  let chosenPic: HTMLImageElement | null = null;
  const choosePic = (im: HTMLImageElement | null) => {
    editor.querySelectorAll('img.sel').forEach((x) => x.classList.remove('sel'));
    chosenPic = im;
    if (!im) { picBar.hidden = true; return; }
    im.classList.add('sel');
    const cur = SIZES.find(([c]) => c && im.classList.contains(c))?.[0] || '';
    const alt = input({ value: im.alt, placeholder: 'What the picture shows', attrs: { 'aria-label': 'Description of the picture (for screen readers and e-readers)' }, onInput: (v) => { im.alt = v; changed(); } });
    picBar.replaceChildren(h('span', { class: 'dc-bar-title' }, ic('Image'), 'Picture'),
      h('div', { class: 'seg', role: 'radiogroup', 'aria-label': 'Its width' }, SIZES.map(([c, l]) => h('button', {
        type: 'button', role: 'radio', class: ['seg-btn', c === cur && 'on'], 'aria-checked': String(c === cur),
        onclick: () => { SIZES.forEach(([x]) => x && im.classList.remove(x)); if (c) im.classList.add(c); choosePic(im); changed(); },
      }, l))),
      field('Description', alt),
      button('Remove picture', () => { im.remove(); choosePic(null); changed(); }, { icon: 'Trash2', small: true, variant: 'ghost' }));
    picBar.hidden = false;
  };
  const cellOp = (op: string) => {
    const cell = closest('td, th') as HTMLTableCellElement | null, tr = cell?.parentElement as HTMLTableRowElement | null, table = cell?.closest('table');
    if (!cell || !tr || !table) return;
    const col = cell.cellIndex;
    const rows = [...table.rows];
    const blank = (tag: string) => { const c = document.createElement(tag); c.append(document.createElement('br')); return c; };
    if (op === 'rowAbove' || op === 'rowBelow') { const r = document.createElement('tr'); for (const c of [...tr.cells]) r.append(blank(c.localName === 'th' && tr === table.rows[0] && op === 'rowAbove' ? 'th' : 'td')); tr.parentElement!.insertBefore(r, op === 'rowAbove' ? tr : tr.nextSibling); }
    if (op === 'colLeft' || op === 'colRight') for (const r of rows) { const ref = r.cells[Math.min(col, r.cells.length - 1)]; const c = blank(ref?.localName === 'th' ? 'th' : 'td'); r.insertBefore(c, op === 'colLeft' ? ref : ref?.nextSibling || null); }
    if (op === 'delRow') { tr.remove(); if (!table.rows.length) table.remove(); }
    if (op === 'delCol') { for (const r of rows) r.cells[Math.min(col, r.cells.length - 1)]?.remove(); if (![...table.rows].some((r) => r.cells.length)) table.remove(); }
    if (op === 'header') { const first = table.rows[0]; if (first) for (const c of [...first.cells]) { const n = document.createElement(c.localName === 'th' ? 'td' : 'th'); n.append(...c.childNodes); c.replaceWith(n); } }
    if (op === 'delTable') table.remove();
    changed();
  };
  tableBar.append(h('span', { class: 'dc-bar-title' }, ic('Table'), 'Table'),
    ...([['rowAbove', 'Row above'], ['rowBelow', 'Row below'], ['colLeft', 'Column left'], ['colRight', 'Column right'], ['header', 'Header row on / off'], ['delRow', 'Delete row'], ['delCol', 'Delete column'], ['delTable', 'Delete table']] as const)
      .map(([op, l]) => { const b = button(l, () => cellOp(op), { small: true, variant: op.startsWith('del') ? 'ghost' : 'secondary' }); b.addEventListener('mousedown', (e) => e.preventDefault()); return b; }));
  const linkIn = input({ placeholder: 'https://… or an e-mail address', attrs: { 'aria-label': 'The link’s address' } });
  const linkErr = h('span', { class: 'small err-text', role: 'status' });
  /** an address as a person types it made a link: a site → https://, an e-mail address → mailto:, a phone number → tel: */
  const hrefOf = (v: string): string | null => {
    v = v.trim();
    if (/^(https?:\/\/|mailto:|tel:)\S+$/i.test(v)) return v;
    if (/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(v)) return `mailto:${v}`;
    if (/^\+?[\d\s()-]{6,}$/.test(v)) return `tel:${v.replace(/[\s()-]/g, '')}`;
    if (/^(www\.)?[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?$/i.test(v)) return `https://${v}`;
    return null;
  };
  const doLink = () => {
    const href = hrefOf(linkIn.value);
    if (!href) { linkErr.textContent = 'Type a web address (example.org), an e-mail address or a phone number.'; return; }
    linkBar.hidden = true;
    restore();
    const s = getSelection()!;
    if (s.isCollapsed) document.execCommand('insertHTML', false, `<a href="${escAttr(href)}">${escText(linkIn.value.trim())}</a>`);
    else document.execCommand('createLink', false, href);
    changed();
  };
  linkIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); doLink(); } if (e.key === 'Escape') { linkBar.hidden = true; restore(); } });
  linkBar.append(h('span', { class: 'dc-bar-title' }, ic('Link'), 'Link'), linkIn, button('Add link', doLink, { small: true, variant: 'primary' }), button('Cancel', () => { linkBar.hidden = true; restore(); }, { small: true, variant: 'ghost' }), linkErr);
  const openLink = () => {
    const a = closest('a') as HTMLAnchorElement | null, s = getSelection();
    linkIn.value = a?.getAttribute('href') || (s && !s.isCollapsed && inEditor(s.anchorNode) && hrefOf(s.toString()) ? s.toString().trim() : '');
    linkErr.textContent = '';
    linkBar.hidden = false; linkIn.focus(); linkIn.select();
  };
  const toggleCode = () => {
    restore();
    const code = closest('code');
    if (code) { const r = document.createRange(); r.selectNode(code); const s = getSelection()!; s.removeAllRanges(); s.addRange(r); document.execCommand('insertText', false, code.textContent || ''); }
    else { const s = getSelection()!; const t = s.toString(); if (t) document.execCommand('insertHTML', false, `<code>${escText(t)}</code>`); }
    changed();
  };
  const syncBars = () => {
    for (const [k, b] of Object.entries(press)) { let on = false; try { on = document.queryCommandState(k); } catch { /* not supported */ } b.setAttribute('aria-pressed', String(on)); b.classList.toggle('on', on); }
    const s = getSelection();
    if (s && s.rangeCount && inEditor(s.anchorNode)) blockSel.value = blockOf(s.anchorNode);
    tableBar.hidden = !closest('td, th');
    if (chosenPic && !editor.contains(chosenPic)) choosePic(null);
  };

  // ---------------------------------------------------------------- typing: keys, pasting, dropping
  editor.addEventListener('keydown', (e) => {
    const mod = e.ctrlKey || e.metaKey;
    if (mod && !e.shiftKey && e.key.toLowerCase() === 'k') { e.preventDefault(); openLink(); return; }
    if (mod && !e.shiftKey && e.key.toLowerCase() === 's') { e.preventDefault(); void saveDraft(); return; }
    if (e.key === 'Tab' && closest('li')) { e.preventDefault(); exec(e.shiftKey ? 'outdent' : 'indent'); return; }
    const cell = e.key === 'Tab' ? closest('td, th') as HTMLTableCellElement | null : null;
    if (cell) { // Tab and Shift+Tab move from cell to cell, as in a word processor; Tab in the last cell adds a row
      e.preventDefault();
      const table = cell.closest('table')!, cells = () => [...table.querySelectorAll<HTMLTableCellElement>('td, th')].filter((c) => c.closest('table') === table);
      let i = cells().indexOf(cell) + (e.shiftKey ? -1 : 1);
      if (i < 0) return;
      if (i >= cells().length) { cellOp('rowBelow'); i = cells().indexOf(cell) + 1; }
      const to = cells()[i];
      if (!to) return;
      const r = document.createRange(); r.selectNodeContents(to); r.collapse(false);
      const sel = getSelection()!; sel.removeAllRanges(); sel.addRange(r);
      return;
    }
    if ((e.key === 'Delete' || e.key === 'Backspace') && chosenPic) { e.preventDefault(); chosenPic.remove(); choosePic(null); changed(); }
  });
  editor.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const act = t.closest<HTMLElement>('[data-act]');
    if (act) {
      e.preventDefault();
      const block = act.closest<HTMLElement>('.cr-pdf'), em = block && kept.embeds.get(block.dataset.pdf || '');
      if (act.dataset.act === 'remove' && block) { block.remove(); changed(); }
      if (act.dataset.act === 'change' && block && em) openPdfPanel(em, block);
      return;
    }
    choosePic(t instanceof HTMLImageElement && t.dataset.pic ? t : null);
  });
  /** what a paste or a drop holds, put in at the caret: pictures as pictures, HTML cleaned, text as paragraphs */
  const takeIn = async (dt: DataTransfer, how: 'paste' | 'drop') => {
    const files = [...dt.files], html = dt.getData('text/html'), text = dt.getData('text/plain');
    const pics = files.filter((f) => f.type.startsWith('image/') || /\.(heic|heif|avif)$/i.test(f.name));
    const pdfs = files.filter((f) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name));
    const docsIn = files.filter((f) => /\.(html?|md|markdown|txt)$/i.test(f.name));
    const htmlText = html ? (new DOMParser().parseFromString(html, 'text/html').body.textContent || '').trim() : '';
    if (pics.length && !htmlText) { await insertPictures(pics); return; }
    if (pdfs.length) { openPdfPanel(undefined, undefined, pdfs[0]); return; }
    if (docsIn.length) { for (const f of docsIn) await insertFile(f); return; }
    if (html) { await insertCleaned(html, how); return; }
    if (text) {
      if (/\n/.test(text)) insertHtml(textToHtml(text));
      else { restore(); document.execCommand('insertText', false, text); changed(); }
    }
  };
  editor.addEventListener('paste', (e) => {
    if (!e.clipboardData) return;
    e.preventDefault();
    void takeIn(e.clipboardData, 'paste').catch((err) => say(errMsg(err), 'err')).finally(() => bump(editor, 'pasted'));
  });
  let dragInside = false;
  editor.addEventListener('dragstart', () => { dragInside = true; });
  editor.addEventListener('dragend', () => { dragInside = false; });
  editor.addEventListener('dragover', (e) => { if (!dragInside) e.preventDefault(); });
  editor.addEventListener('drop', (e) => {
    if (dragInside || !e.dataTransfer) return; // text moved inside the document: the browser's own
    e.preventDefault();
    const r = (document as any).caretRangeFromPoint?.(e.clientX, e.clientY) as Range | null;
    if (r && inEditor(r.startContainer)) saved = r;
    void takeIn(e.dataTransfer, 'drop').catch((err) => say(errMsg(err), 'err')).finally(() => bump(editor, 'dropped'));
  });
  /** HTML from a paste, a drop or a file, cleaned (Word, Google Docs, LibreOffice, web pages); the pictures it carries kept */
  const insertCleaned = async (html: string, how: 'paste' | 'drop' | 'file', replace = false) => {
    const at = saved?.cloneRange() || null;
    const c = cleanPaste(toT(new DOMParser().parseFromString(html, 'text/html').body));
    let out = c.html, lost = 0;
    for (let k = 0; k < c.pasted.length; k++) {
      let pic: PicEntry | null = null;
      try { pic = await makePicture(new Blob([dataUrlBytes(c.pasted[k]) as BlobPart])); kept.pics.set(pic.id, pic); } catch { lost++; }
      out = out.replace(`<img src="⟦paste:${k}⟧"`, pic ? `<img data-pic="${pic.id}" src="${urlOf(pic.id)}"` : '<img data-gone="1"');
    }
    out = out.replace(/<img data-gone="1"[^>]*\/>/g, '');
    if (!alive) return;
    if (at) saved = at;
    if (replace) setDoc(out);
    else if (out) insertHtml(out);
    const away = c.web + c.local + lost;
    const what = how === 'paste' ? 'pasted' : how === 'drop' ? 'dropped' : 'opened';
    if (away) say(`${plural(away, 'picture')} of what you ${what} could not come along: ${c.local ? 'pictures on your computer (Word copies them as files a page cannot read) ' : ''}${c.web ? `${c.local ? 'and ' : ''}pictures on a website (this page fetches nothing from other sites) ` : ''}${lost ? 'pictures this browser cannot open ' : ''}— save ${away === 1 ? 'it' : 'each'} and use “Insert picture”.`, 'warn');
    else say('');
  };
  const insertPictures = async (files: File[]) => {
    const at = saved?.cloneRange() || null;
    const ids: string[] = [], bad: string[] = [];
    for (const f of files) {
      try { const p = await makePicture(f); kept.pics.set(p.id, p); ids.push(p.id); } catch (e) { bad.push(`${f.name}: ${errMsg(e)}`); }
    }
    if (!alive) return;
    if (at) saved = at;
    if (ids.length) insertHtml(ids.map((id) => `<img data-pic="${id}" src="${urlOf(id)}" alt="">`).join(' '));
    say(bad.length ? `Not put in — ${bad.join('; ')}` : '', bad.length ? 'warn' : 'info');
    bump(editor, 'pictures');
  };
  /** a file opened into the document at the caret: .html (a draft of this tab or any page), .md, .txt */
  const insertFile = async (f: File, replace = false) => {
    const text = await readTextFile(f);
    if (/\.(md|markdown)$/i.test(f.name)) {
      const { markdown } = await import('../wasm/markdown');
      await insertCleaned((await markdown()).html(text), 'file', replace);
    } else if (/\.html?$/i.test(f.name)) {
      if (/<meta name="superutils-creator"/.test(text)) await openDraft(text, f.name, replace);
      else await insertCleaned(text, 'file', replace);
    } else if (replace) setDoc(textToHtml(text));
    else insertHtml(textToHtml(text) || '<div><br></div>');
  };

  // ---------------------------------------------------------------- pictures: chosen, or taken with the camera
  const picPanel = h('div', { class: 'dc-panel', hidden: true });
  const openPics = () => {
    const pick = imagePicker({ multiple: true, label: 'Choose pictures', hint: 'or drop them here · JPG, PNG, GIF, WebP, HEIC…', accept: 'image/*,.heic,.heif',
      onFiles: async (fs, how) => { await insertPictures(fs); if (how === 'file') picPanel.hidden = true; } });
    picPanel.replaceChildren(h('div', { class: 'dc-panel-head' }, h('strong', null, 'Insert pictures'), button('Close', () => { pick.camera?.stop(); picPanel.hidden = true; restore(); }, { small: true, variant: 'ghost', icon: 'X' })), pick);
    picPanel.hidden = false; pdfPanel.hidden = true;
    picPanel.scrollIntoView({ block: 'nearest' });
  };

  // ---------------------------------------------------------------- another PDF: its pages chosen, as its own pages or as pictures
  const pdfPanel = h('div', { class: 'dc-panel', hidden: true });
  const asker = passwordAsker();
  const openPdfPanel = (em?: EmbedEntry, block?: HTMLElement, file?: File) => {
    const at = saved?.cloneRange() || null;
    pdfPanel.hidden = false; picPanel.hidden = true;
    const head = h('div', { class: 'dc-panel-head' }, h('strong', null, em ? `Pages of ${em.name}` : 'Insert a PDF'), button('Close', () => { pdfPanel.hidden = true; restore(); }, { small: true, variant: 'ghost', icon: 'X' }));
    const body = h('div', { class: 'stack' });
    pdfPanel.replaceChildren(head, asker.el, body);
    const choose = (name: string, bytes: Uint8Array, doc: any, count: number) => {
      let pages = em ? em.pages.slice() : [...Array(count).keys()], mode: EmbedEntry['mode'] = em?.mode || 'pages';
      const tiles: HTMLButtonElement[] = [];
      const rangeIn = input({ value: em ? '' : '', placeholder: `e.g. 1-3, 5 (of ${count})`, attrs: { 'aria-label': 'Pages, as numbers and ranges' } });
      const rangeErr = h('span', { class: 'small err-text', role: 'status' });
      const line = h('div', { class: 'muted small', role: 'status' });
      const ok = button(em ? 'Use these pages' : 'Insert into the document', () => done(), { variant: 'primary', icon: em ? 'Check' : 'FilePlus' });
      const show = () => {
        tiles.forEach((t, i) => { const on = pages.includes(i); t.setAttribute('aria-pressed', String(on)); t.classList.toggle('on', on); });
        line.textContent = pages.length ? `${pagesWords(pages, count)} — ${mode === 'pages' ? 'put in as pages of their own, exactly as they are (their text stays text)' : 'put in as pictures in the text'}` : 'No page chosen.';
        ok.disabled = !pages.length;
      };
      rangeIn.addEventListener('input', () => {
        rangeErr.textContent = '';
        if (!rangeIn.value.trim()) return;
        try { pages = parseRanges(rangeIn.value, count).flat(); show(); } catch (e) { rangeErr.textContent = errMsg(e); }
      });
      const grid = h('div', { class: 'dc-thumbs', role: 'group', 'aria-label': 'Pages' });
      for (let i = 0; i < count; i++) {
        const t = h('button', { type: 'button', class: 'dc-tile', 'aria-pressed': 'false', 'aria-label': `Page ${i + 1}`,
          onclick: () => { pages = pages.includes(i) ? pages.filter((p) => p !== i) : [...pages, i].sort((a, b) => a - b); rangeIn.value = ''; show(); } },
        h('span', { class: 'dc-tile-pic' }), h('span', { class: 'dc-tile-n' }, String(i + 1)));
        tiles.push(t); grid.append(t);
      }
      // the thumbnails as they come into view
      const io = new IntersectionObserver((xs) => {
        for (const x of xs) {
          if (!x.isIntersecting) continue;
          io.unobserve(x.target);
          const i = tiles.indexOf(x.target as HTMLButtonElement);
          void pageThumb(doc, i, 120).then((c) => { if (alive) (x.target.querySelector('.dc-tile-pic') as HTMLElement).replaceChildren(c); }).catch(() => { /* a page MuPDF cannot draw keeps its number */ });
        }
      }, { root: null, rootMargin: '200px' });
      tiles.forEach((t) => io.observe(t));
      onLeave('creator-thumbs', () => io.disconnect());
      const modeSeg = segmented([['pages', 'As its own pages'], ['pictures', 'As pictures in the text']], mode, (v) => { mode = v; show(); });
      const done = async () => {
        if (!pages.length) return;
        io.disconnect();
        if (em && block) { em.pages = pages; em.mode = mode; fillEmbed(block); pdfPanel.hidden = true; changed(); return; }
        const e: EmbedEntry = { id: newId('e'), name, bytes, count, pages, mode };
        kept.embeds.set(e.id, e);
        pdfPanel.hidden = true;
        if (at) saved = at;
        insertBlock(`<div class="cr-pdf" contenteditable="false" data-pdf="${e.id}"></div><div><br></div>`);
        bump(editor, 'embedded');
      };
      body.replaceChildren(
        h('div', null, h('strong', null, name), ` — ${plural(count, 'page')}`),
        h('div', { class: 'row' }, button('All pages', () => { pages = [...Array(count).keys()]; rangeIn.value = ''; show(); }, { small: true }), button('No pages', () => { pages = []; rangeIn.value = ''; show(); }, { small: true, variant: 'ghost' }), field('Pages', rangeIn), rangeErr),
        grid,
        field('In the PDF', modeSeg, 'In an EPUB its pages are pictures either way.'),
        line, h('div', { class: 'row' }, ok));
      show();
    };
    if (em) { void docOf(em).then((d) => { if (alive) choose(em.name, em.bytes, d, em.count); }).catch((e) => body.replaceChildren(note(errMsg(e), 'err'))); return; }
    const take = async (f: File) => {
      body.replaceChildren(h('div', { class: 'muted small' }, `Opening ${f.name}…`));
      const lp: LoadedPdf | null = await openWithPassword(f, asker.ask);
      if (!lp || !alive) { body.replaceChildren(); pickBox(); return; }
      // a password-protected PDF is kept without its password (only in this page's memory): the draft and the new PDF need none
      const bytes = lp.password !== undefined ? savePdf(lp.doc, 'encrypt=none') : lp.bytes;
      choose(f.name, bytes, lp.password !== undefined ? await openPdf(bytes) : lp.doc, lp.pages);
    };
    const pickBox = () => {
      body.replaceChildren(filePicker({ accept: 'application/pdf,.pdf', label: 'Choose a PDF', hint: 'or drop it here', compact: true, onFiles: (fs) => take(fs[0]) }));
    };
    if (file) void take(file); else pickBox();
    pdfPanel.scrollIntoView({ block: 'nearest' });
  };
  /** an embedded PDF's face in the document: its name, its pages, how it goes in, the first pages small */
  const fillEmbed = (div: HTMLElement) => {
    const e = kept.embeds.get(div.dataset.pdf || '');
    if (!e) return;
    div.contentEditable = 'false';
    const thumbs = h('div', { class: 'dc-pdf-thumbs', 'aria-hidden': 'true' });
    div.replaceChildren(
      h('div', { class: 'dc-pdf-head' }, ic('FileText'), h('strong', null, e.name), h('span', null, ` — ${pagesWords(e.pages, e.count)} · ${e.mode === 'pages' ? 'as pages of their own' : 'as pictures in the text'}`)),
      thumbs,
      h('div', { class: 'dc-pdf-btns' },
        h('button', { type: 'button', class: 'btn btn-secondary btn-sm', 'data-act': 'change' }, ic('Pencil'), h('span', null, 'Change pages')),
        h('button', { type: 'button', class: 'btn btn-ghost btn-sm', 'data-act': 'remove' }, ic('Trash2'), h('span', null, 'Remove'))));
    void docOf(e).then(async (d) => {
      for (const p of e.pages.slice(0, 6)) { if (!alive || !div.isConnected) return; thumbs.append(await pageThumb(d, p, 90)); }
      if (e.pages.length > 6) thumbs.append(h('span', { class: 'muted small' }, `+ ${e.pages.length - 6}`));
    }).catch(() => { /* its name says what it is */ });
  };

  // ---------------------------------------------------------------- drafts: save, open, new
  const draftHtml = () => {
    const c = editor.cloneNode(true) as HTMLElement;
    c.querySelectorAll<HTMLImageElement>('img[data-pic]').forEach((im) => { const p = kept.pics.get(im.dataset.pic || ''); if (p) im.setAttribute('src', `data:${p.mime};base64,${b64(p.bytes)}`); im.classList.remove('sel'); if (!im.getAttribute('class')) im.removeAttribute('class'); });
    const used = new Set<string>();
    c.querySelectorAll<HTMLElement>('.cr-pdf').forEach((d) => { const e = kept.embeds.get(d.dataset.pdf || ''); d.replaceChildren(e ? `PDF: ${e.name} — ${pagesWords(e.pages, e.count)}` : ''); if (e) used.add(e.id); });
    const scripts = [...used].map((id) => { const e = kept.embeds.get(id)!; return `<script type="application/pdf" data-pdf="${id}" data-name="${escAttr(e.name)}" data-count="${e.count}" data-pages="${e.pages.join(',')}" data-mode="${e.mode}">${b64(e.bytes)}</script>`; }).join('\n');
    const meta = escAttr(JSON.stringify({ v: 1, title: kept.title, author: kept.author, o: kept.o }));
    return `<!DOCTYPE html>\n<html lang="en"><head><meta charset="utf-8"><title>${escText(kept.title || 'Document')}</title>\n<meta name="generator" content="SuperUtils PDF / EPUB Creator">\n<meta name="superutils-creator" content="${meta}">\n`
      + '<style>body{font-family:Georgia,serif;max-width:46em;margin:2em auto;padding:0 1em;line-height:1.5}img{max-width:100%}.w25{width:25%}.w33{width:33%}.w50{width:50%}.w75{width:75%}.w100{width:100%}.cr-break{border-top:2px dashed #999;color:#777;font:12px sans-serif;margin:1.5em 0;padding-top:.3em}.cr-pdf{border:1px solid #999;padding:.6em;margin:1em 0;font:14px sans-serif}table{border-collapse:collapse}td,th{border:1px solid #999;padding:.2em .4em}</style>\n'
      + `</head><body>\n<div id="document">${c.innerHTML}</div>\n${scripts}\n</body></html>\n`;
  };
  const saveDraft = async () => {
    const name = `${stem((kept.title || firstHeading() || 'document') + '.html')}.html`;
    downloadBlob(new Blob([draftHtml()], { type: 'text/html' }), name);
    kept.html = snapshot(); kept.saved = snapshotOf(kept.html); watchUnload(); counts();
    say(`Draft saved as ${name} — open it here again with “Open…” to go on.`, 'ok');
    bump(editor, 'drafts');
  };
  /** a draft of this tab: its content, pictures, PDFs and settings (in place of the document, or at the caret) */
  const openDraft = async (text: string, name: string, replace: boolean) => {
    const d = new DOMParser().parseFromString(text, 'text/html');
    const holder = d.getElementById('document');
    if (!holder) throw new Error(`${name} is not a draft of this tab.`);
    const ids = new Map<string, string>();
    for (const s of d.querySelectorAll<HTMLScriptElement>('script[type="application/pdf"][data-pdf]')) {
      try {
        const bytes = dataUrlBytes(`,${(s.textContent || '').trim()}`), count = +(s.dataset.count || 0);
        const pages = (s.dataset.pages || '').split(',').filter(Boolean).map(Number).filter((p) => p >= 0 && p < count);
        const e: EmbedEntry = { id: newId('e'), name: s.dataset.name || 'document.pdf', bytes, count, pages: pages.length ? pages : [...Array(count).keys()], mode: s.dataset.mode === 'pictures' ? 'pictures' : 'pages' };
        await openPdf(bytes); // a PDF that is not one is left out
        kept.embeds.set(e.id, e); ids.set(s.dataset.pdf || '', e.id);
      } catch { /* left out */ }
    }
    holder.querySelectorAll<HTMLElement>('.cr-pdf').forEach((x) => { const id = ids.get(x.dataset.pdf || ''); if (id) { x.dataset.pdf = id; x.replaceChildren(); x.setAttribute('contenteditable', 'false'); } else x.remove(); });
    for (const im of holder.querySelectorAll<HTMLImageElement>('img')) {
      const src = im.getAttribute('src') || '';
      if (!/^data:image\//.test(src)) { im.remove(); continue; }
      try { const p = await makePicture(new Blob([dataUrlBytes(src) as BlobPart])); kept.pics.set(p.id, p); im.setAttribute('data-pic', p.id); im.setAttribute('src', urlOf(p.id)); } catch { im.remove(); }
    }
    if (replace) {
      try { const m = JSON.parse(d.querySelector('meta[name="superutils-creator"]')?.getAttribute('content') || '{}'); if (m.o) Object.assign(kept.o, m.o); kept.title = String(m.title || ''); kept.author = String(m.author || ''); } catch { /* the settings stay */ }
      editor.innerHTML = asDivs(holder.innerHTML) || '<div><br></div>';
      hydrate(); kept.html = snapshot(); kept.saved = snapshotOf(kept.html); syncSettings(); watchUnload(); counts();
    } else insertHtml(holder.innerHTML);
  };
  const isEmpty = () => !hasContent(snapshot());
  const replaceOk = (what: string) => isEmpty() || !dirty() || confirm(`Your document has changes that are not saved. ${what} anyway?`);
  const openBtn = button('Open…', async () => {
    const [f] = await pickFiles('.html,.htm,.md,.markdown,.txt,text/html,text/markdown,text/plain');
    if (!f) return;
    if (!replaceOk(`Open ${f.name}`)) return;
    const text = await readTextFile(f);
    if (/<meta name="superutils-creator"/.test(text)) { clearDoc(); await openDraft(text, f.name, true); say(`Opened the draft ${f.name}.`, 'ok'); }
    else { clearDoc(); saved = null; await insertFile(f, true); say(`Opened ${f.name}.`, 'ok'); }
    bump(editor, 'opened');
  }, { icon: 'FolderOpen', title: 'Open a draft of this tab (.html), a web page, Markdown or plain text — in place of the document' });
  const clearDoc = () => {
    editor.innerHTML = '<div><br></div>'; kept.pics.clear(); kept.embeds.clear();
    for (const u of urls.values()) URL.revokeObjectURL(u);
    urls.clear(); docs.clear(); choosePic(null); kept.html = ''; kept.saved = '';
  };
  const newBtn = button('New', () => { if (!replaceOk('Start a new document')) return; clearDoc(); kept.title = ''; kept.author = ''; syncSettings(); watchUnload(); counts(); say(''); editor.focus(); }, { icon: 'FilePlus2', variant: 'ghost', title: 'Start a new document' });
  const draftBtn = button('Save draft', () => saveDraft(), { icon: 'Save', title: 'Save the document as an .html file — open it here again to go on (Ctrl+S)' });

  // ---------------------------------------------------------------- the settings, and saving as PDF or EPUB
  const titleIn = input({ value: kept.title, placeholder: 'The document’s title', onInput: (v) => { kept.title = v; changed(); } });
  const authorIn = input({ value: kept.author, placeholder: 'Your name', onInput: (v) => { kept.author = v; changed(); } });
  const sizeSel = select([['a4', 'A4'], ['letter', 'US Letter']], kept.o.size, (v) => { kept.o.size = v; });
  const marginSel = select([['narrow', 'Narrow (1.27 cm)'], ['normal', 'Normal (2.54 cm)'], ['wide', 'Wide (3.81 cm)']], kept.o.margin, (v) => { kept.o.margin = v; });
  const fontSel = select([['serif', 'Serif — Literata'], ['sans', 'Sans — Noto Sans']], kept.o.font, (v) => { kept.o.font = v; editor.classList.toggle('dc-sans', v === 'sans'); });
  const fsSel = select(['10', '11', '12', '13', '14'].map((v) => [v, `${v} pt`] as [string, string]), String(kept.o.fontSize), (v) => { kept.o.fontSize = +v; });
  const numSel = select([['none', 'None'], ['plain', '3'], ['of', 'Page 3 of 12']], kept.o.numbers, (v) => { kept.o.numbers = v; });
  const coverT = toggle('A cover with the title (EPUB)', kept.o.cover, (v) => { kept.o.cover = v; });
  const syncSettings = () => {
    titleIn.value = kept.title; authorIn.value = kept.author; sizeSel.value = kept.o.size; marginSel.value = kept.o.margin; fontSel.value = kept.o.font;
    fsSel.value = String(kept.o.fontSize); numSel.value = kept.o.numbers; coverT.checked = kept.o.cover; editor.classList.toggle('dc-sans', kept.o.font === 'sans');
  };
  const firstHeading = () => (editor.querySelector('h1, h2, h3, h4')?.textContent || '').trim();
  const prog = progress();
  const result = h('div', { class: 'stack dc-result', role: 'status', 'aria-live': 'polite' });
  let lastEpub: File | null = null;
  const blocksNow = () => {
    kept.html = snapshot();
    return docBlocks(toT(editor), { pics: new Set(kept.pics.keys()), pdfs: new Set(kept.embeds.keys()) });
  };
  const options = (): DocOptions => {
    const { cover: _cover, ...o } = kept.o;
    return { title: kept.title.trim() || firstHeading(), author: kept.author.trim(), lang: (navigator.language || 'en').split('-')[0] || 'en', ...o };
  };
  const nameFor = (ext: string) => `${stem(`${kept.title.trim() || firstHeading() || 'document'}.x`)}.${ext}`;
  const embedsUsed = () => new Map([...kept.embeds].map(([k, e]) => [k, { ...e }]));
  let busy = false;
  const make = async (kind: 'pdf' | 'epub') => {
    if (busy) return;
    busy = true; result.replaceChildren(); say('');
    try {
      const blocks = blocksNow();
      const D = await import('../lib/docmake');
      const tick = (w: string, d: number, n: number) => prog.set(n ? d / n : null, w);
      prog.set(null, kind === 'pdf' ? 'Laying out the text…' : 'Making the EPUB…');
      if (kind === 'pdf') {
        const r = await D.makePdf(blocks, kept.pics, embedsUsed(), options(), fontLoader, tick);
        if (!alive) return;
        const name = nameFor('pdf');
        downloadBlob(new Blob([r.bytes as BlobPart], { type: 'application/pdf' }), name);
        result.replaceChildren(note(h('span', null, h('strong', null, name), ` — ${plural(r.pages, 'page')}${r.embeddedPages ? ` (${r.embeddedPages} from other PDFs)` : ''}, ${kb(r.bytes.length)}${r.bookmarks ? `, ${plural(r.bookmarks, 'bookmark')}` : ''}${r.links ? `, ${plural(r.links, 'link')}` : ''}.`), 'ok'));
      } else {
        const o = options(), cover = kept.o.cover ? await drawCover(o.title || 'Document', o.author || '') : undefined;
        const r = await D.makeEpub(blocks, kept.pics, embedsUsed(), { ...o, cover }, tick);
        if (!alive) return;
        const name = nameFor('epub');
        const blob = new Blob([r.bytes as BlobPart], { type: 'application/epub+zip' });
        lastEpub = new File([blob], name, { type: 'application/epub+zip' });
        downloadBlob(blob, name);
        result.replaceChildren(note(h('span', null, h('strong', null, name), ` — ${plural(r.chapters, 'chapter')}${r.pictures ? `, ${plural(r.pictures, 'picture')}` : ''}${r.pdfPages ? `, ${plural(r.pdfPages, 'PDF page')} as pictures` : ''}, ${kb(r.bytes.length)}. Send it to a Kindle with Send to Kindle, or read it on any e-reader.`), 'ok'),
          h('div', { class: 'row' }, button('Read it here', () => { if (lastEpub) { give('ebook', lastEpub); location.hash = '#/ebook'; } }, { icon: 'BookOpenText' })));
      }
      kept.saved = snapshotOf(kept.html); watchUnload(); counts();
      bump(editor, kind === 'pdf' ? 'pdfs' : 'epubs');
    } catch (e) {
      result.replaceChildren(note(errMsg(e), 'err'));
    } finally { busy = false; prog.done(); }
  };
  const pdfBtn = button('Save as PDF', () => make('pdf'), { variant: 'primary', icon: 'FileDown' });
  const epubBtn = button('Save as EPUB', () => make('epub'), { icon: 'BookOpen' });

  // ---------------------------------------------------------------- the page
  // what is scrolled into view (a panel, a control reached with Tab) stops below the tab's own sticky toolbar too (WCAG 2.4.11)
  const sticky = h('div', { class: 'dc-sticky' }, tb, linkBar, picBar, tableBar);
  const page = h('div', { class: 'dc-root' });
  const ro = new ResizeObserver(() => page.style.setProperty('--dc-tools', `${Math.ceil(sticky.getBoundingClientRect().height)}px`));
  ro.observe(sticky);
  root.append(page);
  page.append(
    card(null,
      h('p', { class: 'muted' }, 'Type, or paste from Word, Google Docs, LibreOffice or a web page — the formatting comes along, cleaned. Add pictures (or take one with the webcam) and other PDFs, then save it as a PDF or an EPUB. Nothing leaves this computer.'),
      h('div', { class: 'row dc-files' }, openBtn, draftBtn, newBtn),
      sticky,
      picPanel, pdfPanel, said,
      editor, status),
    card('Save',
      h('div', { class: 'dc-settings' },
        field('Title', titleIn, 'Empty: the first heading'), field('Author', authorIn),
        field('Page size', sizeSel), field('Margins', marginSel), field('Font', fontSel), field('Text size', fsSel), field('Page numbers', numSel), coverT),
      actions(pdfBtn, epubBtn), prog, result),
  );
  editor.innerHTML = kept.html || '<div><br></div>';
  hydrate(); counts(); watchUnload();
  document.execCommand('defaultParagraphSeparator', false, 'div');

  onLeave('creator', () => {
    alive = false; ro.disconnect();
    clearTimeout(changeTimer);
    kept.html = snapshot(); watchUnload();
    document.removeEventListener('selectionchange', onSel);
    for (const u of urls.values()) URL.revokeObjectURL(u);
    urls.clear(); docs.clear();
  });
};
