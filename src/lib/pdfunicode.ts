/** MuPDF 1.28.6 cuts a ToUnicode target beyond U+FFFF to its low 16 bits, in simple and CID fonts alike, from a bfrange or a
 *  bfchar: the mathematical italic 𝐾 (U+1D43E) comes out as the Hangul syllable 퐾 (U+D43E), the blackboard 𝔼 (U+1D53C) as 피, an
 *  emoji 😀 (U+1F600) as U+F600 — the owner's Z2 gauge-theory paper (newtxmath) had 1,138 such characters in its text, and every
 *  paper set with AMS's MSBM10 has a few (poppler reads them right). Each font's own map is read here — its ToUnicode stream, or the
 *  uXXXXX names of a simple font's Differences when it has none — and what MuPDF cut is put back, font by font. A cut value that is
 *  also a target of the same font within U+FFFF is left as it is (it cannot be told apart); so is a font whose map cannot be read.
 *  No DOM: the unit suite runs it in Node on MuPDF. */

export type UnicodeRepair = { fix(c: string, font: string): string; fonts: number; values: number };

type Font = { cut: Map<number, number>; bmp: Array<[number, number]> };

const hexBytes = (h: string) => {
  const s = h.replace(/[^0-9A-Fa-f]/g, '');
  const out: number[] = [];
  for (let i = 0; i + 1 < s.length; i += 2) out.push(parseInt(s.slice(i, i + 2), 16));
  if (s.length % 2) out.push(parseInt(s[s.length - 1] + '0', 16));   // an odd digit is followed by 0 (PDF 7.3.4.3)
  return out;
};
const units = (h: string) => { const b = hexBytes(h), u: number[] = []; for (let i = 0; i + 1 < b.length; i += 2) u.push((b[i] << 8) | b[i + 1]); return u; };
const num = (h: string) => hexBytes(h).reduce((a, x) => a * 256 + x, 0);

/** The targets of one ToUnicode map: those beyond U+FFFF, and the ranges of those within it (to see a collision). */
export function readToUnicode(text: string, font: Font = { cut: new Map(), bmp: [] }): Font {
  const t = text.replace(/%[^\r\n]*/g, '');
  // one destination string: a single code point beyond U+FFFF (a surrogate pair), or a single unit within it
  const one = (u: number[], k: number) => {
    if (u.length === 2 && u[0] >= 0xd800 && u[0] < 0xdc00) {
      const lo = u[1] + k;
      if (lo >= 0xdc00 && lo <= 0xdfff) { const cp = 0x10000 + ((u[0] - 0xd800) << 10) + (lo - 0xdc00); font.cut.set(cp & 0xffff, cp); }
    }
  };
  for (const blk of t.matchAll(/beginbfchar([\s\S]*?)endbfchar/g)) {
    for (const m of blk[1].matchAll(/<([0-9A-Fa-f\s]*)>\s*<([0-9A-Fa-f\s]*)>/g)) {
      const u = units(m[2]);
      if (u.length === 1) font.bmp.push([u[0], 1]); else one(u, 0);
    }
  }
  for (const blk of t.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) {
    // <lo> <hi> <dst> | <lo> <hi> [<d1> <d2> …]
    for (const m of blk[1].matchAll(/<([0-9A-Fa-f\s]*)>\s*<([0-9A-Fa-f\s]*)>\s*(<[0-9A-Fa-f\s]*>|\[[^\]]*\])/g)) {
      const lo = num(m[1]), hi = num(m[2]), n = hi - lo + 1;
      if (!(n >= 1 && n <= 65536)) continue;
      if (m[3][0] === '[') {
        for (const d of m[3].matchAll(/<([0-9A-Fa-f\s]*)>/g)) { const u = units(d[1]); if (u.length === 1) font.bmp.push([u[0], 1]); else one(u, 0); }
      } else {
        const u = units(m[3].slice(1, -1));
        if (u.length === 1) font.bmp.push([u[0], n]);
        else if (u.length === 2) for (let k = 0; k < n; k++) one(u, k);
      }
    }
  }
  return font;
}

const NAMED = /^u([0-9A-Fa-f]{5,6})$/;
const strip = (s: string) => s.replace(/^[A-Z]{6}\+/, '');

/** Reads every font of the document's pages (their resources, forms, patterns and Type 3 fonts) once. */
export function unicodeRepair(doc: any): UnicodeRepair {
  const byName = new Map<string, Map<number, number>>(), seen = new Set<number>();
  const add = (names: string[], f: Font) => {
    if (!f.cut.size) return;
    const clash = (v: number) => f.bmp.some(([s, n]) => v >= s && v < s + n);
    const good = new Map([...f.cut].filter(([v]) => !clash(v)));
    if (!good.size) return;
    for (const raw of names) for (const nm of new Set([raw, strip(raw)])) {
      const had = byName.get(nm);
      if (!had) { byName.set(nm, new Map(good)); continue; }
      // two fonts of one name with other maps: a value they disagree on is left as it is
      for (const [v, cp] of good) { if (had.has(v) && had.get(v) !== cp) had.set(v, -1); else had.set(v, cp); }
    }
  };
  const nameOf = (o: any) => { try { const v = o.get('BaseFont'); if (v?.isName?.()) return v.asName(); const n = o.get('Name'); return n?.isName?.() ? n.asName() : ''; } catch { return ''; } };
  const font = (fd: any, depth: number) => {
    let f: Font = { cut: new Map(), bmp: [] };
    const names = [nameOf(fd)];
    try {
      const sub = fd.get('Subtype'), type0 = sub?.isName?.() && sub.asName() === 'Type0';
      if (type0) { const d = fd.get('DescendantFonts'); const d0 = d?.isArray?.() ? d.get(0)?.resolve?.() : null; if (d0) names.push(nameOf(d0)); }
      const tu = fd.get('ToUnicode');
      if (tu?.isStream?.()) f = readToUnicode(tu.readStream().asString(), f);
      else if (!type0) {
        const enc = fd.get('Encoding'), diff = enc?.isDictionary?.() ? enc.get('Differences') : null;
        if (diff?.isArray?.()) for (let i = 0; i < diff.length; i++) {
          const v = diff.get(i);
          if (!v.isName()) continue;
          const m = NAMED.exec(v.asName()), cp = m ? parseInt(m[1], 16) : 0;
          if (cp > 0xffff && cp <= 0x10ffff) f.cut.set(cp & 0xffff, cp);
        }
      }
      if (sub?.isName?.() && sub.asName() === 'Type3') walk(fd.get('Resources'), depth + 1);
    } catch { return; }
    add(names.filter(Boolean), f);
  };
  const walk = (res: any, depth: number) => {
    if (!res?.isDictionary?.() || depth > 8) return;
    const each = (key: string, fn: (v: any) => void) => {
      let d: any; try { d = res.get(key); } catch { return; }
      if (!d?.isDictionary?.()) return;
      d.forEach((v: any) => {
        try {
          if (v.isIndirect()) { const k = v.asIndirect(); if (seen.has(k)) return; seen.add(k); }
          fn(v.resolve());
        } catch { /* an object MuPDF cannot read */ }
      });
    };
    each('Font', (fd) => font(fd, depth));
    each('XObject', (x) => { const st = x.get('Subtype'); if (st?.isName?.() && st.asName() === 'Form') walk(x.get('Resources'), depth + 1); });
    each('Pattern', (p) => walk(p.get('Resources'), depth + 1));
  };
  for (let i = 0; i < doc.countPages(); i++) {
    try { const p = doc.loadPage(i); walk(p.getObject().getInheritable('Resources'), 0); } catch { /* a page MuPDF cannot load */ }
  }
  let values = 0;
  for (const m of byName.values()) for (const [v, cp] of m) if (cp < 0) m.delete(v); else values++;
  return {
    fonts: byName.size, values,
    fix(c: string, name: string) {
      if (!byName.size || c.length !== 1) return c;
      const m = byName.get(name) ?? byName.get(strip(name));
      const cp = m?.get(c.charCodeAt(0));
      return cp ? String.fromCodePoint(cp) : c;
    },
  };
}
