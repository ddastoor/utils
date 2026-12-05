// The PDF / EPUB Creator's text (no DOM: the unit suite runs it in Node on parse5's trees, the tab on the browser's). One walker turns any
// HTML into the small set of elements the Creator keeps — for a paste (a Word document, Google Docs, LibreOffice, a web page: their formatting
// kept, their clutter left out) and for the document itself (the editor's content → XHTML for MuPDF's layout and for an EPUB).
//
// Kept: paragraphs, headings 1 – 4, quotes, code blocks, lists (nested), tables (colspan / rowspan), rules; bold, italic, underline,
// strike-through, sub- and superscript, code, links (http, https, mailto, tel), line breaks; the alignment of a block; pictures. Our own blocks —
// a page break, an embedded PDF, a picture of the store — only where the editor made them. Everything else is unwrapped (its text kept) or
// left out (scripts, styles, forms, embedded players, Word's VML shapes, comments).

/** an HTML element as a plain tree: lower-case tag, its attributes, its children (text as strings; comments left out) */
export interface T { tag: string; attrs: Record<string, string>; kids: Array<T | string> }

/** what a paste left behind: the HTML (pictures it carried as data: URLs are ⟦paste:k⟧, in order), and the pictures it pointed to that a page
 *  cannot fetch — on a web server (`web`) or on the computer (`local`: Word's file:/// pictures) */
export interface Cleaned { html: string; pasted: string[]; web: number; local: number; blocks: number }

/** a top-level block of the document */
export type Block =
  | { kind: 'html'; tag: string; html: string; text: string }
  | { kind: 'break' }
  | { kind: 'pdf'; id: string };

type Mark = 'strong' | 'em' | 'u' | 's' | 'sub' | 'sup' | 'code';

const DROP = new Set(['script', 'style', 'head', 'meta', 'link', 'title', 'noscript', 'template', 'iframe', 'frame', 'frameset', 'object', 'embed', 'video', 'audio', 'svg', 'math',
  'canvas', 'input', 'button', 'select', 'textarea', 'option', 'optgroup', 'datalist', 'map', 'area', 'xml', 'param', 'source', 'track', 'base', 'dialog', 'colgroup', 'col', 'wbr', 'rp', 'rt']);
const CONTAINERS = new Set(['div', 'section', 'article', 'header', 'footer', 'nav', 'aside', 'main', 'address', 'center', 'figure', 'details', 'summary', 'form', 'fieldset', 'legend',
  'dl', 'dd', 'body', 'html', 'hgroup', 'search', 'figcaption', 'caption']);
const BLOCKS = new Set(['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'pre', 'ul', 'ol', 'li', 'table', 'thead', 'tbody', 'tfoot', 'tr', 'td', 'th', 'hr', 'dt', ...CONTAINERS]);
const ALIGN = /^(center|right|justify)$/;
const SAFE_URL = /^(https?:|mailto:|tel:)/i;
const NS_DROP = /^(v|w|m|x):/; // Word's VML shapes, its XML, Office maths

export const escText = (s: string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f￾￿]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export const escAttr = (s: string) => escText(s).replace(/"/g, '&quot;');
/** the text of an XHTML fragment (tags out, the five entities read) */
export const plainOf = (html: string) => html.replace(/<br\/>/g, ' ').replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

/** a style attribute as its properties (lower case) */
export function styleOf(t: T): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of (t.attrs.style || '').split(';')) {
    const i = part.indexOf(':');
    if (i > 0) out[part.slice(0, i).trim().toLowerCase()] = part.slice(i + 1).trim().toLowerCase().replace(/\s*!important$/, '');
  }
  return out;
}
const ignored = (t: T) => /mso-list:\s*ignore/i.test(t.attrs.style || '');
/** a Word list paragraph ("mso-list: l0 level2 lfo1" in its style; its marker in a span marked mso-list: Ignore) */
function wordList(t: T): { level: number } | null {
  if (t.tag !== 'p') return null;
  const m = /mso-list:\s*l\d+\s+level(\d+)\s+lfo\d+/i.exec(t.attrs.style || '');
  return m ? { level: Math.max(1, Math.min(9, +m[1])) } : null;
}
/** the text Word sets before a list paragraph or a numbered heading ("1.", "a)", "·", "o", "§") */
function wordMarker(t: T): string {
  let out = '';
  const walk = (n: T | string, on: boolean) => { if (typeof n === 'string') { if (on) out += n; } else n.kids.forEach((k) => walk(k, on || ignored(n))); };
  walk(t, false);
  return out.replace(/[\s ]+/g, ' ').trim();
}
const hasImg = (t: T, depth = 0): boolean => depth < 64 && t.kids.some((k) => typeof k !== 'string' && (k.tag === 'img' || hasImg(k, depth + 1)));
const isBlock = (k: T | string): boolean => typeof k !== 'string' && BLOCKS.has(k.tag);
function hasBlock(t: T, depth = 0): boolean {
  if (depth > 64) return false;
  return t.kids.some((k) => typeof k !== 'string' && !DROP.has(k.tag) && (isBlock(k) || (k.tag !== 'a' && k.tag !== 'img' && hasBlock(k, depth + 1))));
}
/** the marks an element gives its text, from its tag and its style (Google Docs and Word say most of it in styles: a <b style="font-weight:
 *  normal"> wraps a whole paste, a <span style="font-weight:700"> is bold) */
function marksOf(t: T): Mark[] {
  const st = styleOf(t), out: Mark[] = [];
  const w = st['font-weight'];
  const heavy = (v: string) => v === 'bold' || v === 'bolder' || (+v >= 600);
  if ((t.tag === 'b' || t.tag === 'strong') ? !(w && !heavy(w)) : !!w && heavy(w)) out.push('strong');
  const fs = st['font-style'];
  if (['i', 'em', 'cite', 'var', 'dfn'].includes(t.tag) ? fs !== 'normal' : fs === 'italic' || fs === 'oblique') out.push('em');
  const td = `${st['text-decoration'] || ''} ${st['text-decoration-line'] || ''}`;
  if (t.tag === 'u' || t.tag === 'ins' ? !/\bnone\b/.test(td) || /underline/.test(td) : /underline/.test(td)) out.push('u');
  if (t.tag === 's' || t.tag === 'strike' || t.tag === 'del' || /line-through/.test(td)) out.push('s');
  const va = st['vertical-align'];
  if (t.tag === 'sup' || va === 'super') out.push('sup');
  else if (t.tag === 'sub' || va === 'sub') out.push('sub');
  if (['code', 'kbd', 'samp', 'tt'].includes(t.tag)) out.push('code');
  return out;
}
function alignOf(t: T): string {
  const a = (styleOf(t)['text-align'] || t.attrs.align || '').toLowerCase().replace(/^-webkit-/, '').replace(/^end$/, 'right').replace(/^middle$/, 'center');
  return ALIGN.test(a) ? a : '';
}
const wrap = (marks: Iterable<Mark>, inner: string) => { let s = inner; for (const m of [...marks].reverse()) s = `<${m}>${s}</${m}>`; return s; };
const trim = (s: string) => s.replace(/^(\s|<br\/>)+|(\s|<br\/>)+$/g, '');
const tagOpen = (tag: string, align: string, extra = '') => `<${tag}${extra}${align ? ` style="text-align: ${align}"` : ''}>`;
const hasContent = (html: string) => !!plainOf(html) || /<img /.test(html);

export interface WalkOptions {
  /** the document (the editor's own content): its pictures, page breaks and embedded PDFs are kept; a paste keeps only what any page has */
  own?: boolean;
  /** the ids of the pictures and PDFs the store has (an id it does not have is left out) */
  pics?: Set<string>; pdfs?: Set<string>;
}

class Walker {
  out: string[] = [];
  blocks: Block[] = [];
  pasted: string[] = [];
  web = 0; local = 0;
  /** marks of an inline element that wraps blocks (<b><p>…</p></b>, <span style="font-style: italic"><div>…</div></span>) */
  inherited: Mark[] = [];
  constructor(private o: WalkOptions) {}

  /** inline content of `kids`: text, marks, links, pictures, line breaks; `pre` keeps white space and line breaks */
  inline(kids: Array<T | string>, active: Set<Mark>, inLink: boolean, pre: boolean, depth = 0): string {
    let s = '';
    for (const k of kids) {
      if (typeof k === 'string') {
        let t = pre ? k : k.replace(/[\t\n\r\f ]+/g, ' ');
        // the editor's own text: a browser writes a space it must keep as a no-break space (after a bold word, at a line's end) — a plain space
        // again where it stands alone (two spaces typed keep theirs)
        if (this.o.own && !pre) t = t.replace(/(?<![ \u00a0])\u00a0(?![ \u00a0])/g, ' ');
        s += escText(t); continue;
      }
      if (DROP.has(k.tag) || NS_DROP.test(k.tag) || ignored(k)) continue;
      if (k.tag === 'br') { s += pre ? '\n' : '<br/>'; continue; }
      if (k.tag === 'img') { s += this.img(k); continue; }
      if (k.tag === 'hr') continue;
      if (depth > 200) { s += escText(textOf(k)); continue; }
      if (k.tag === 'a') {
        const href = (k.attrs.href || '').trim(), inner = this.inline(k.kids, active, true, pre, depth + 1);
        s += !inLink && SAFE_URL.test(href) && plainOf(inner) ? `<a href="${escAttr(href)}">${inner}</a>` : inner;
        continue;
      }
      if (isBlock(k)) {
        // a block inside inline content (a paragraph in a list item or a cell, a cell in a cell): its content, after a line break
        const inner = trim(this.inline(k.kids, active, inLink, pre || k.tag === 'pre', depth + 1));
        if (inner) s += (trim(s) ? '<br/>' : '') + inner;
        continue;
      }
      // (a link is underlined already: Google Docs and Word underline its text again)
      const marks = pre ? [] : marksOf(k).filter((m) => !active.has(m) && !(m === 'u' && inLink));
      const inner = this.inline(k.kids, new Set([...active, ...marks]), inLink, pre, depth + 1);
      if (inner) s += hasContent(inner) ? wrap(marks, inner) : inner;
    }
    return s;
  }
  /** a block's inline content with the marks it inherits from an element round it */
  content(kids: Array<T | string>, skip: Mark[] = []) {
    const inh = this.inherited.filter((m) => !skip.includes(m));
    const inner = trim(this.inline(kids, new Set([...inh, ...skip]), false, false));
    return inner && inh.length ? wrap(inh, inner) : inner;
  }
  img(k: T): string {
    const alt = escAttr((k.attrs.alt || '').replace(/\s+/g, ' ').trim());
    const id = k.attrs['data-pic'];
    if (this.o.own) {
      if (!id || (this.o.pics && !this.o.pics.has(id))) return '';
      const cls = (k.attrs.class || '').split(/\s+/).filter((c) => /^w(25|33|50|75|100)$/.test(c)).join(' ');
      return `<img src="⟦pic:${escAttr(id)}⟧" alt="${alt}"${cls ? ` class="${cls}"` : ''}/>`;
    }
    const src = (k.attrs.src || '').trim();
    if (/^data:image\/(png|jpe?g|gif|webp|bmp|avif);base64,/i.test(src)) { this.pasted.push(src); return `<img src="⟦paste:${this.pasted.length - 1}⟧" alt="${alt}"/>`; }
    if (/^https?:/i.test(src)) this.web++;
    else if (src && !/^data:/i.test(src)) this.local++;
    return '';
  }
  push(tag: string, html: string, text = '') { this.blocks.push({ kind: 'html', tag, html, text }); this.out.push(html); }

  /** the children of a container, in block context: loose inline content collected into paragraphs */
  blocksOf(kids: Array<T | string>, align: string, depth = 0) {
    let para: Array<T | string> | null = null;
    const flush = () => {
      const p = para; para = null;
      if (!p) return;
      const inner = this.content(p);
      if (hasContent(inner)) this.push('p', `${tagOpen('p', align)}${inner}</p>`, inner);
    };
    for (let i = 0; i < kids.length; i++) {
      const k = kids[i];
      if (typeof k === 'string') { if (k.trim() || para) (para ||= []).push(k); continue; }
      if (DROP.has(k.tag) || NS_DROP.test(k.tag)) continue;
      if (k.tag === 'br' && !para) { if (this.o.own) this.push('p', '<p><br/></p>'); continue; } // a blank line between blocks (the editor's)
      if (!isBlock(k) && !(k.tag !== 'a' && hasBlock(k))) { (para ||= []).push(k); continue; }
      flush();
      if (wordList(k)) { // a run of Word's list paragraphs is one list
        let j = i; const run: T[] = [];
        for (; j < kids.length; j++) {
          const x = kids[j];
          if (typeof x === 'string') { if (x.trim()) break; continue; }
          if (!wordList(x)) break;
          run.push(x);
        }
        this.wordListOf(run); i = j - 1; continue;
      }
      this.block(k, align, depth);
    }
    flush();
  }

  block(k: T, align: string, depth: number) {
    const own = this.o.own, cls = k.attrs.class || '', al = alignOf(k) || align;
    if (/\bcr-break\b/.test(cls)) { if (own) this.blocks.push({ kind: 'break' }); return; }
    if (/\bcr-pdf\b/.test(cls)) {
      const id = k.attrs['data-pdf'];
      if (own && id && (!this.o.pdfs || this.o.pdfs.has(id))) this.blocks.push({ kind: 'pdf', id });
      return;
    }
    if (depth > 200) { const t = textOf(k).trim(); if (t) this.push('p', `<p>${escText(t)}</p>`, escText(t)); return; }
    const heading = /^h[1-6]$/.test(k.tag) ? Math.min(4, +k.tag[1]) : /\bMsoTitle\b/.test(cls) ? 1 : 0;
    if (heading) {
      if (hasBlock(k)) { this.blocksOf(k.kids, al, depth + 1); return; }
      const marker = /mso-list/i.test(k.attrs.style || '') ? wordMarker(k) : '';
      const inner = (marker ? `${escText(marker)} ` : '') + this.content(k.kids, ['strong']);
      if (plainOf(inner)) this.push(`h${heading}`, `${tagOpen(`h${heading}`, al)}${inner}</h${heading}>`, inner);
      return;
    }
    if (k.tag === 'blockquote' || /\bMso(Intense)?Quote\b/.test(cls)) {
      const sub = new Walker(this.o); sub.inherited = this.inherited;
      sub.blocksOf(k.tag === 'blockquote' ? k.kids : [{ tag: 'p', attrs: {}, kids: k.kids }], '', depth + 1);
      this.adopt(sub);
      const inner = sub.blocks.filter((b): b is Extract<Block, { kind: 'html' }> => b.kind === 'html' && b.html !== '<p><br/></p>').map((b) => b.html).join('');
      if (inner) this.push('blockquote', `<blockquote>${inner}</blockquote>`);
      return;
    }
    if (k.tag === 'p') {
      if (hasBlock(k)) { this.blocksOf(k.kids, al, depth + 1); return; }
      const inner = this.content(k.kids);
      if (hasContent(inner)) this.push('p', `${tagOpen('p', al)}${inner}</p>`, inner);
      else if (!hasImg(k)) this.push('p', '<p><br/></p>'); // a blank line (a document's spacing) — not a picture left out
      return;
    }
    if (k.tag === 'pre') {
      const inner = this.inline(k.kids, new Set(), false, true).replace(/^\n/, '').replace(/\s+$/, '');
      if (inner) this.push('pre', `<pre>${inner}</pre>`, inner);
      return;
    }
    if (k.tag === 'ul' || k.tag === 'ol' || k.tag === 'li') { const html = this.list(k.tag === 'li' ? { tag: 'ul', attrs: {}, kids: [k] } : k, depth); if (html) this.push(k.tag === 'li' ? 'ul' : k.tag, html); return; }
    if (['table', 'thead', 'tbody', 'tfoot', 'tr', 'td', 'th'].includes(k.tag)) { this.table(k.tag === 'table' ? k : { tag: 'table', attrs: {}, kids: [k] }); return; }
    if (k.tag === 'hr') { this.push('hr', '<hr/>'); return; }
    if (k.tag === 'dt') { const inner = this.content(k.kids, ['strong']); if (plainOf(inner)) this.push('p', `<p><strong>${inner}</strong></p>`, inner); return; }
    // a container (or an inline element round blocks): what it holds, with its alignment and its marks
    const marks = marksOf(k).filter((m) => !this.inherited.includes(m));
    const was = this.inherited;
    this.inherited = [...was, ...marks];
    this.blocksOf(k.kids, k.tag === 'center' ? 'center' : al, depth + 1);
    this.inherited = was;
  }
  adopt(sub: Walker) { this.pasted.push(...sub.pasted); this.web += sub.web; this.local += sub.local; }

  /** a list: its items, a list inside a list put into the item before it (Chrome and Google Docs write it beside it) */
  list(k: T, depth: number): string {
    if (depth > 60) return '';
    const items: Array<{ head: Array<T | string>; subs: T[]; align: string }> = [];
    const last = () => items[items.length - 1] || items[items.push({ head: [], subs: [], align: '' }) - 1];
    for (const c of k.kids) {
      if (typeof c === 'string') { if (c.trim()) last().head.push(c); continue; }
      if (DROP.has(c.tag) || NS_DROP.test(c.tag)) continue;
      if (c.tag === 'ul' || c.tag === 'ol') { last().subs.push(c); continue; }
      if (c.tag === 'li') {
        const head: Array<T | string> = [], subs: T[] = [];
        for (const x of c.kids) if (typeof x !== 'string' && (x.tag === 'ul' || x.tag === 'ol')) subs.push(x); else head.push(x);
        items.push({ head, subs, align: alignOf(c) });
        continue;
      }
      last().head.push(c);
    }
    let s = '';
    for (const it of items) {
      const inner = this.content(it.head), subs = it.subs.map((x) => this.list(x, depth + 1)).join('');
      if (!hasContent(inner) && !subs) continue;
      s += `${tagOpen('li', it.align)}${inner}${subs}</li>`;
    }
    if (!s) return '';
    const start = k.tag === 'ol' && /^\d+$/.test(k.attrs.start || '') && +k.attrs.start !== 1 ? ` start="${+k.attrs.start}"` : '';
    return `<${k.tag}${start}>${s}</${k.tag}>`;
  }

  /** Word's list paragraphs made a list: by their level, numbered where the marker is a number or a letter (from the number it starts at) */
  wordListOf(run: T[]) {
    type Node = { tag: 'ul' | 'ol'; start: number; items: Array<{ html: string; kids: Node[] }> };
    const root: Node[] = [], stack: Array<{ level: number; node: Node }> = [];
    for (const p of run) {
      const { level } = wordList(p)!, marker = wordMarker(p);
      const num = /^\(?(\d{1,4})[.)]$/.exec(marker);
      const tag = num || /^\(?([a-z]{1,3}|[ivxlcdm]{1,6})[.)]$/i.test(marker) ? 'ol' : 'ul';
      const html = this.content(p.kids).replace(/^(&nbsp;| )+/, '');
      while (stack.length && stack[stack.length - 1].level > level) stack.pop();
      let top = stack[stack.length - 1];
      if (!top || top.level < level || top.node.tag !== tag) {
        if (top && top.level === level) stack.pop(); // another kind of list at the same level: a new list
        const node: Node = { tag, start: num ? +num[1] : 1, items: [] };
        const parent = stack[stack.length - 1];
        if (parent) { const it = parent.node.items[parent.node.items.length - 1] || parent.node.items[parent.node.items.push({ html: '', kids: [] }) - 1]; it.kids.push(node); } else root.push(node);
        stack.push({ level, node }); top = stack[stack.length - 1];
      }
      top.node.items.push({ html, kids: [] });
    }
    const ser = (n: Node): string => `<${n.tag}${n.tag === 'ol' && n.start > 1 ? ` start="${n.start}"` : ''}>${n.items.map((i) => `<li>${i.html}${i.kids.map(ser).join('')}</li>`).join('')}</${n.tag}>`;
    for (const n of root) this.push(n.tag, ser(n));
  }

  /** a table: its rows (from its head, bodies and foot), each cell's content inline; a caption a paragraph before it */
  table(k: T) {
    const rows: T[] = [], caps: T[] = [];
    const collect = (n: T, depth: number) => {
      if (depth > 4) return;
      for (const c of n.kids) {
        if (typeof c === 'string') continue;
        if (c.tag === 'tr') rows.push(c);
        else if (c.tag === 'thead' || c.tag === 'tbody' || c.tag === 'tfoot') collect(c, depth + 1);
        else if (c.tag === 'caption') caps.push(c);
        else if (c.tag === 'td' || c.tag === 'th') rows.push({ tag: 'tr', attrs: {}, kids: [c] });
      }
    };
    collect(k, 0);
    for (const c of caps) { const inner = this.content(c.kids, ['strong']); if (plainOf(inner)) this.push('p', `<p><strong>${inner}</strong></p>`, inner); }
    let body = '', cells = 0;
    for (const r of rows) {
      let tr = '';
      for (const c of r.kids) {
        if (typeof c === 'string' || (c.tag !== 'td' && c.tag !== 'th')) continue;
        const span = (a: string) => (/^\d+$/.test(c.attrs[a] || '') && +c.attrs[a] > 1 ? ` ${a}="${Math.min(+c.attrs[a], 100)}"` : '');
        const inner = this.content(c.kids, c.tag === 'th' ? ['strong'] : []);
        tr += `${tagOpen(c.tag, alignOf(c), span('colspan') + span('rowspan'))}${hasContent(inner) ? inner : '<br/>'}</${c.tag}>`;
        cells++;
      }
      if (tr) body += `<tr>${tr}</tr>`;
    }
    if (cells) this.push('table', `<table><tbody>${body}</tbody></table>`);
  }
}

/** the text of a tree */
export function textOf(t: T | string): string {
  if (typeof t === 'string') return t;
  let s = '';
  const stack: Array<T | string> = [t];
  while (stack.length) { const n = stack.pop()!; if (typeof n === 'string') s += n; else if (!DROP.has(n.tag)) for (let i = n.kids.length - 1; i >= 0; i--) stack.push(n.kids[i]); }
  return s;
}

/** HTML pasted or dropped (any page's: Word, Google Docs, LibreOffice, a web page), cleaned for the editor */
export function cleanPaste(root: T): Cleaned {
  const w = new Walker({});
  w.blocksOf(root.kids, '');
  while (w.out.length && w.out[0] === '<p><br/></p>') w.out.shift();
  while (w.out.length && w.out[w.out.length - 1] === '<p><br/></p>') w.out.pop();
  return { html: w.out.join(''), pasted: w.pasted, web: w.web, local: w.local, blocks: w.out.length };
}

/** The editor's own content as blocks of XHTML (pictures as ⟦pic:id⟧, embedded PDFs and page breaks as blocks of their own) */
export function docBlocks(root: T, o: Omit<WalkOptions, 'own'> = {}): Block[] {
  const w = new Walker({ ...o, own: true });
  w.blocksOf(root.kids, '');
  // blank lines at the start and the end of the document, and right before a page break or an embedded PDF, are no content
  const b = w.blocks, blank = (x: Block | undefined) => !!x && x.kind === 'html' && x.html === '<p><br/></p>';
  while (b.length && blank(b[0])) b.shift();
  while (b.length && blank(b[b.length - 1])) b.pop();
  return b.filter((x, i) => !(blank(x) && b[i + 1] && b[i + 1].kind !== 'html'));
}

/** Plain text as paragraphs (a blank line apart; a line break inside one kept) */
export function textToHtml(text: string): string {
  return text.replace(/\r\n?/g, '\n').split(/\n(?:[ \t]*\n)+/).map((p) => p.replace(/^\n+|\s+$/g, '')).filter((p) => p.trim())
    .map((p) => `<p>${p.split('\n').map(escText).join('<br/>')}</p>`).join('');
}

/** the words of a text (a rough count, for the line under the editor) */
export const wordCount = (text: string) => (text.match(/[\p{L}\p{N}][\p{L}\p{N}\p{M}'’-]*/gu) || []).length;
