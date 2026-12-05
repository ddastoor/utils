// Fonts for the PDFs MuPDF writes from HTML (the PDF / EPUB Creator).

/** A TrueType / OpenType font with its standard ligatures off: the 'liga' features of its GSUB table renamed 'xlig' (a tag no shaper applies
 *  by itself). MuPDF's PDF writer gives a glyph that is not in the font's cmap no Unicode, and HarfBuzz sets Literata's "Th", "ff", "ffi",
 *  "ffl" and "ft" as such glyphs: the PDF's text read back "�e", "o�ce" — a reader could neither search nor copy those words (measured with
 *  MuPDF and poppler). The font is otherwise byte for byte the same; a font without GSUB, or without 'liga', comes back as it was. */
export function withoutLigatures(font: Uint8Array): Uint8Array {
  const v = new DataView(font.buffer, font.byteOffset, font.byteLength);
  const u16 = (o: number) => v.getUint16(o), u32 = (o: number) => v.getUint32(o);
  const tag = (o: number) => String.fromCharCode(font[o], font[o + 1], font[o + 2], font[o + 3]);
  if (font.length < 12) return font;
  const n = u16(4);
  for (let i = 0; i < n; i++) {
    const r = 12 + 16 * i;
    if (r + 16 > font.length || tag(r) !== 'GSUB') continue;
    const off = u32(r + 8);
    if (off + 10 > font.length) return font;
    const fl = off + u16(off + 6);
    if (fl + 2 > font.length) return font;
    const count = u16(fl);
    let out: Uint8Array | null = null;
    for (let k = 0; k < count; k++) {
      const rec = fl + 2 + 6 * k;
      if (rec + 6 > font.length) break;
      if (tag(rec) === 'liga') { out ||= font.slice(); out.set([0x78, 0x6c, 0x69, 0x67], rec); } // 'xlig'
    }
    return out || font;
  }
  return font;
}
