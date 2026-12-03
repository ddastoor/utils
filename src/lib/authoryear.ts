/** Author–year citations (to-do #42i — the owner, 3 Dec 2026: "In the pdf to epub work your doing, don't leave out any material
 *  from the pdf.. I want, citations , footnotes, everything!!!"): what an entry of an author–year bibliography is known by (its
 *  first author and its year), the citations in a sentence that name an entry so ("Dzib et al. (2018)", "(Cody & Hillenbrand
 *  2018; Fischer et al. 2023)", "Liu, Mei, and Shi (2015)", "Hunt & Reffert 2021, 2023", "Smith 2014a, b", "Lorden's (1971)"),
 *  and the links written into a paragraph's HTML. No DOM: the unit suite runs it in Node. */

/** Letters only, in lower case, without accents: "Ábrahám" → "abraham", "van der Walt" → "vanderwalt", "O’Brien" → "obrien". */
export const nameKey = (s: string): string => s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}]/gu, '');

/** What an entry is known by: its first author (as `nameKey` writes it), all its authors (the same, run together — a second
 *  author is looked for in it), its year and the letter after it (2014a), and whether it has more than two authors. */
export type EntryKey = { first: string; authors: string; year: string; suffix: string; etal: boolean;
  /** the first author's name as a citation may give it: the whole name, and its last word or words — an entry that writes the
   *  given names first ("Orevaoghene Ahia, Sachin Kumar, … 2023." — ACL's, NeurIPS's) is cited by the surname, "Ahia et al." */
  firsts: string[] };

/** A year as a citation or an entry writes it: 1500 – 2099, a letter after it for a second work of one author in one year; not a
 *  part of a number, a date written with slashes or dashes, an identifier (arXiv:2307.14282, 10.1093/…) or a word. */
const YEAR = /(?<![\p{L}\p{N}:/.\-–_])(1[5-9]\d\d|20\d\d)([a-z]?)(?![\p{L}\p{N}/]|\.\d)/gu;

/** Initials: "J.", "J.-P.", "JA", "M. M." — a name's given part written short. */
const INITIALS = /^(?:\p{Lu}\.?(?:[-‐]\p{Lu}\.?)?\s*){1,4}$/u;

/** The key of an entry of a bibliography from its text (its label, if any, first: "[12]", "12."). The authors are what stands
 *  before its first year — "Audard, M., Ábrahám, P., Dunham, M. M., et al. 2014, in …" (A&A), "Aastveit, K. A., H. C.
 *  Bjørnland, and J. L. Cross (2023). …" (Econometrica), "Agrawal, Shipra, and Navin Goyal. 2013. …" (Chicago), "Roze D,
 *  Barton NH. 2006 …" (Vancouver), "ACER (2022, April). …" (a body), "Gaia Collaboration, Vallenari, A., … 2023". */
export function entryKey(text: string): EntryKey | null {
  const t = text.replace(/\s+/g, ' ').replace(/^\s*(?:\[\d{1,4}\]|\(\d{1,4}\)|\d{1,4}\.)\s*/, '').trim();
  YEAR.lastIndex = 0;
  const m = YEAR.exec(t);
  if (!m || m.index > 600) return null;
  const authors = t.slice(0, m.index).replace(/[\s(,.;:[]+$/u, '').trim();
  if (!authors || !/^\p{L}/u.test(authors) || authors.length < 2) return null;
  // the first author: before the first comma or "and" ("Surname, I."); without the initials after it (Vancouver: "Roze D") or
  // before it ("J. Smith and …")
  let first = authors.split(/\s*[,;]\s*|\s+(?:and|&)\s+/u)[0].trim();
  const tail = /(?:\s+\p{Lu}{1,3}\.?(?:[-‐]\p{Lu}\.?)?)+$/u.exec(first);
  if (tail && /\p{Ll}/u.test(first.slice(0, tail.index))) first = first.slice(0, tail.index);
  first = first.replace(/^(?:\p{Lu}\.(?:[-‐]\p{Lu}\.)?\s*)+/u, '').trim();
  if (!first || !/\p{L}/u.test(first)) return null;
  const parts = authors.split(/\s*,\s*|\s+(?:and|&)\s+|\s*&\s*/u).map((x) => x.trim()).filter((x) => x && !/^et al\.?$/i.test(x) && !INITIALS.test(x));
  const etal = /\bet\.? al\b/i.test(authors) || parts.length >= 3;
  const ws = first.split(/\s+/).filter(Boolean), firsts = [nameKey(first)];
  for (let k = 1; k < ws.length; k++) { const key = nameKey(ws.slice(k).join(' ')); if (key && !firsts.includes(key)) firsts.push(key); }
  return { first: nameKey(first), authors: nameKey(authors), year: m[1], suffix: m[2] || '', etal, firsts };
}

/** A citation found in a text: the author part [a0, a1) — empty for a year that goes on from the one before ("2021, 2023") —,
 *  the year with its letter [y0, y1), the names it gives (each a run of words with where it starts), whether it says "et al.". */
export type Cite = { a0: number; a1: number; y0: number; y1: number; year: string; suffix: string; names: Array<{ at: number; words: Array<{ at: number; w: string }> }>; etal: boolean };

const PARTICLE = /^(?:van|von|der|den|de|del|della|degli|di|da|das|dos|du|la|le|ten|ter|zu|zur|bin|ibn|al|el|y|e)$/;
const NAME_WORD = /^\p{Lu}[\p{L}\p{M}'’\-‐]*$/u;
/** Words that begin a sentence or name a thing, never an author: "In 2022, …", "Since 1990", "Table 3 (2019)", "March 2022". */
const NOT_NAME = /^(?:In|The|This|That|These|Those|Since|For|From|By|As|At|On|Of|And|But|Or|Also|Then|Thus|Hence|Here|There|When|While|Where|After|Before|During|Until|Between|Among|With|Without|Within|Over|Under|To|Up|Its|Their|Our|We|It|See|Cf|Eq|Eqs|Fig|Figs|Figure|Figures|Table|Tables|Section|Sections|Sec|Chapter|Appendix|Ref|Refs|Note|January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec|Spring|Summer|Autumn|Fall|Winter)$/;

/** The citations in a text (a paragraph's, as read). Each year is looked at with what stands before it: a name or names (with
 *  "and", "&", commas, "et al."), and a bracket between them in a sentence's citation ("Smith (2019)"). A year right after
 *  another year and a comma goes with the same names ("Hunt & Reffert 2021, 2023"); a letter after a year with a letter is the
 *  same names' next work ("2014a, b"). */
export function findCites(text: string): Cite[] {
  const out: Cite[] = [];
  YEAR.lastIndex = 0;
  for (let m = YEAR.exec(text); m; m = YEAR.exec(text)) {
    const y0 = m.index, y1 = y0 + m[0].length;
    let q = y0;
    while (q > 0 && text[q - 1] === ' ') q--;
    const before = text[q - 1];
    // a year going on from the one before ("2021, 2023", "2019a, 2020")
    if (before === ',' || before === ';') {
      const prev = out[out.length - 1];
      let k = q - 1;
      while (k > 0 && text[k - 1] === ' ') k--;
      if (prev && prev.y1 === k && before === ',') { out.push({ a0: y0, a1: y0, y0, y1, year: m[1], suffix: m[2] || '', names: prev.names, etal: prev.etal }); continue; }
    }
    if (before === '(' || before === '[') { q--; while (q > 0 && text[q - 1] === ' ') q--; }
    else if (before === ',') { q--; while (q > 0 && text[q - 1] === ' ') q--; }
    // the names, read backwards: words of a name (a capital first; a particle inside a name: "van der Walt"), "et al.",
    // separators ("and", "&", ","), a possessive ("Lorden's")
    const words: Array<{ at: number; w: string; kind: 'name' | 'sep' | 'etal' | 'particle' }> = [];
    let p = q;
    for (let n = 0; n < 40; n++) {
      // the word before p
      let e = p;
      while (e > 0 && /\s/.test(text[e - 1])) e--;
      let at = e;
      while (at > 0 && !/\s/.test(text[at - 1])) at--;
      if (at === e) break;
      let w = text.slice(at, e), stop = false;
      // an opening bracket or quotation mark before a name ends the citation there ("(Dzib et al. 2018")
      const lead = /^[([“‘"']+/u.exec(w);
      if (lead) { w = w.slice(lead[0].length); at += lead[0].length; stop = true; }
      // a comma stuck to a word: the comma first (read backwards), then the word
      if (w.length > 1 && w.endsWith(',')) { words.push({ at: at + w.length - 1, w: ',', kind: 'sep' }); w = w.slice(0, -1); }
      if (!w) break;
      if (w === ',' || w === '&' || w === 'and') words.push({ at, w, kind: 'sep' });
      else if (/^al\.?$/.test(w) && /\bet\s*$/.test(text.slice(Math.max(0, at - 4), at))) {
        const k = text.lastIndexOf('et', at);
        words.push({ at: k, w: 'et al.', kind: 'etal' });
        p = k; if (stop) break; continue;
      } else if (NAME_WORD.test(w.replace(/['’]s$/u, '')) && !NOT_NAME.test(w)) words.push({ at, w: w.replace(/['’]s$/u, ''), kind: 'name' });
      else if (PARTICLE.test(w) && words.length && words[words.length - 1].kind !== 'sep' && words[words.length - 1].kind !== 'etal') words.push({ at, w, kind: 'particle' });
      else break;
      p = at;
      if (stop) break;
    }
    while (words.length && words[words.length - 1].kind === 'sep') words.pop();
    words.reverse();
    // names: runs of name words and particles; "et al." after the first
    const names: Cite['names'] = [];
    let etal = false, cur: Cite['names'][number] | null = null;
    for (const w of words) {
      if (w.kind === 'name' || w.kind === 'particle') { if (!cur) { cur = { at: w.at, words: [] }; names.push(cur); } cur.words.push({ at: w.at, w: w.w }); }
      else { cur = null; if (w.kind === 'etal') etal = true; }
    }
    // (a particle at a name's start that belongs to no name before it: "and van der Walt" is fine; a lone "de" is no name)
    while (names.length && names[0].words.every((x) => PARTICLE.test(x.w))) names.shift();
    if (!names.length) continue;
    // the author part ends where its last word ends (not at the bracket or comma before the year)
    const last = words[words.length - 1];
    const a1 = last.at + (last.kind === 'etal' ? /et\s*al\.?/.exec(text.slice(last.at))![0].length : last.w.length);
    out.push({ a0: names[0].at, a1, y0, y1, year: m[1], suffix: m[2] || '', names, etal });
    // "2014a, b": the same names' next work
    if (m[2]) {
      const rest = /^(\s*,\s*|\s*)([a-z])(?![\p{L}\p{N}])/u.exec(text.slice(y1));
      if (rest && rest[2] > m[2]) {
        const s0 = y1 + rest[1].length;
        out.push({ a0: s0, a1: s0, y0: s0, y1: s0 + 1, year: m[1], suffix: rest[2], names, etal });
      }
    }
  }
  return out;
}

/** The entry a citation names, among `entries` (an entry's index, or null when none or more than one fits): the year and its
 *  letter; the first author — the earliest of the citation's names that is an entry's first author (a word before a name at a
 *  sentence's start is dropped: "Following Bertanha (2020)"); a second name given must be among the entry's authors; "et al."
 *  prefers an entry of three authors and more; `allowed` (the entries the PDF's own links on the paragraph lead to) decides
 *  between the rest. Returns where the author part starts. */
export function resolveCite(c: Cite, entries: Array<EntryKey | null>, allowed?: Set<number>): { entry: number; a0: number } | null {
  const byYear: number[] = [];
  entries.forEach((e, i) => { if (e && e.year === c.year && (!c.suffix || e.suffix === c.suffix)) byYear.push(i); });
  if (!byYear.length) return null;
  for (let k = 0; k < c.names.length; k++) {
    const ws = c.names[k].words;
    for (let d = 0; d < ws.length; d++) {
      if (PARTICLE.test(ws[d].w) && d > 0) continue;
      const key = nameKey(ws.slice(d).map((x) => x.w).join(' '));
      if (!key) continue;
      let pick = byYear.filter((i) => entries[i]!.first === key);
      // (else the surname of an entry that gives the first names first)
      if (!pick.length) pick = byYear.filter((i) => entries[i]!.firsts.includes(key));
      if (!pick.length) continue;
      const next = c.names[k + 1];
      if (pick.length > 1 && next) { const n2 = nameKey(next.words.map((x) => x.w).join(' ')); const p2 = pick.filter((i) => entries[i]!.authors.includes(n2)); if (p2.length) pick = p2; }
      if (pick.length > 1 && !c.suffix) { const p2 = pick.filter((i) => !entries[i]!.suffix); if (p2.length) pick = p2; }
      if (pick.length > 1) { const p2 = pick.filter((i) => entries[i]!.etal === c.etal); if (p2.length) pick = p2; }
      if (pick.length > 1 && allowed) { const p2 = pick.filter((i) => allowed.has(i)); if (p2.length) pick = p2; }
      // (a year going on from the one before has no author part of its own)
      return pick.length === 1 ? { entry: pick[0], a0: c.a0 === c.y0 ? c.y0 : ws[d].at } : null;
    }
  }
  return null;
}

/** The text of a paragraph's HTML with where each of its characters stands in the HTML; characters inside a link, a raised or a
 *  lowered mark are `blocked` (a footnote's mark, a citation linked already). */
function textOf(html: string): { text: string; hs: number[]; he: number[]; blocked: boolean[] } {
  let text = '';
  const hs: number[] = [], he: number[] = [], blocked: boolean[] = [];
  let depth = 0;
  const re = /<[^>]*>|&(?:amp|lt|gt|quot|apos|#\d+|#x[\da-fA-F]+);|[\s\S]/g;
  for (let m = re.exec(html); m; m = re.exec(html)) {
    const s = m[0];
    if (s.startsWith('<')) {
      if (/^<(sup|sub|a)\b/.test(s) && !s.endsWith('/>')) depth++;
      else if (/^<\/(sup|sub|a)>/.test(s)) depth = Math.max(0, depth - 1);
      else if (/^<img\b/.test(s)) { text += '￼'; hs.push(m.index); he.push(m.index + s.length); blocked.push(true); }
      continue;
    }
    const ch = s.length === 1 ? s : s === '&amp;' ? '&' : s === '&lt;' ? '<' : s === '&gt;' ? '>' : s === '&quot;' ? '"' : s === '&apos;' ? "'" : String.fromCodePoint(s[2] === 'x' ? parseInt(s.slice(3, -1), 16) : parseInt(s.slice(2, -1), 10));
    // (a control character is a marker of the converter's — a paragraph's place in the references' pass —, no part of a word)
    text += /[\u0000-\u0008\u000e-\u001f]/.test(ch) ? ' ' : ch; hs.push(m.index); he.push(m.index + s.length); blocked.push(depth > 0);
  }
  return { text, hs, he, blocked };
}

/** Whether a stretch of HTML opens and closes its own tags (a link wrapped round it stays well formed). */
function balanced(html: string): boolean {
  const stack: string[] = [];
  for (const m of html.matchAll(/<(\/?)([a-zA-Z][\w:-]*)[^>]*?(\/?)>/g)) {
    if (m[3] === '/') continue;
    if (m[1]) { if (stack.pop() !== m[2]) return false; } else stack.push(m[2]);
  }
  return stack.length === 0;
}

/** A paragraph's HTML with its author–year citations linked: `link(entry)` gives the link's opening tag for a citation of that
 *  entry, or null not to link it. The author part and the year are one link when only spaces or a comma stand between them
 *  ("Dzib et al. 2018"), two when a bracket does ("Bertanha (2020)" — as natbib links them); a year going on from another, a
 *  letter after a year, alone. Nothing inside a link, a raised or a lowered mark is linked; a stretch that would cut a tag in
 *  two is linked in its pieces, or its year alone. */
export function linkCitations(html: string, resolve: (c: Cite) => { entry: number; a0: number } | null, link: (entry: number) => string | null): { html: string; linked: number[] } {
  const { text, hs, he, blocked } = textOf(html);
  const spans: Array<[number, number, string]> = [], linked: number[] = [];
  const free = (a: number, b: number) => { for (let i = a; i < b; i++) if (blocked[i]) return false; return b > a; };
  const ok = (a: number, b: number) => free(a, b) && balanced(html.slice(hs[a], he[b - 1]));
  for (const c of findCites(text)) {
    const r = resolve(c);
    if (!r) continue;
    const a0 = c.a0 === c.y0 ? c.y0 : r.a0, a1 = c.a1;
    const between = a1 <= c.y0 ? text.slice(a1, c.y0) : '';
    let pieces: Array<[number, number]>;
    if (a0 === c.y0 || a1 > c.y0) pieces = ok(c.y0, c.y1) ? [[c.y0, c.y1]] : [];
    else if (/^[\s,]*$/.test(between) && ok(a0, c.y1)) pieces = [[a0, c.y1]];
    else if (ok(a0, a1) && ok(c.y0, c.y1)) pieces = [[a0, a1], [c.y0, c.y1]];
    else pieces = ok(c.y0, c.y1) ? [[c.y0, c.y1]] : [];
    let any = false;
    for (const [a, b] of pieces) { const open = link(r.entry); if (open) { spans.push([a, b, open]); any = true; } }
    if (any) linked.push(r.entry);
  }
  // (from the end, so that the places before stay where they were)
  let out = html;
  for (const [a, b, open] of spans.sort((x, y) => y[0] - x[0])) out = out.slice(0, hs[a]) + open + out.slice(hs[a], he[b - 1]) + '</a>' + out.slice(he[b - 1]);
  return { html: out, linked };
}
