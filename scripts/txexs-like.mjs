// The txfonts test paper's extension font made to look as newtx's txexs does in an arXiv paper (2612.02936): its FontDescriptor
// says Ascent 1444, Descent −2960 (MuPDF then gives every glyph of the font a box 4.4 em tall), and its Unicode map names the
// integrals, sums and radicals — the larger sizes with a variation selector after the sign, as pdfTeX's built-in map for txexs
// does ("∑︁") — and leaves the wide hats and tildes unnamed. Run by scripts/make-maths-pdf.sh after pdflatex:
//   node scripts/txexs-like.mjs tests/fixtures/pdf/maths-tx.pdf
import { readFileSync, writeFileSync } from 'node:fs';
import * as m from 'mupdf';
const file = process.argv[2];
const doc = m.Document.openDocument(readFileSync(file), 'application/pdf').asPDF();
// OMX positions (txex keeps cmex's): ∫ text 0x52, display 0x5A; ∑ text 0x50, display 0x58; ∏ 0x51, 0x59; √ 0x70 – 0x74
const map = { '52': '222B', '5A': '222BFE01', '50': '2211', '58': '2211FE01', '51': '220F', '59': '220FFE01', '70': '221A', '71': '221AFE01', '72': '221AFE02', '73': '221AFE03', '74': '221AFE04' };
const cmap = `/CIDInit /ProcSet findresource begin 12 dict begin begincmap /CIDSystemInfo << /Registry (TeX) /Ordering (txexs-like) /Supplement 0 >> def
/CMapName /TeX-txexs-like def /CMapType 2 def 1 begincodespacerange <00> <FF> endcodespacerange
${Object.keys(map).length} beginbfchar ${Object.entries(map).map(([k, v]) => `<${k}> <${v}>`).join(' ')} endbfchar
endcmap CMapName currentdict /CMap defineresource pop end end`;
let n = 0;
for (let i = 0; i < doc.countPages(); i++) {
  const fonts = doc.loadPage(i).getObject().getInheritable('Resources').get('Font');
  if (!fonts.isDictionary()) continue;
  fonts.forEach((v) => {
    const f = v.resolve();
    if (!/\+txex$/.test(String(f.get('BaseFont')))) return;
    const fd = f.get('FontDescriptor').resolve();
    fd.put('Ascent', 1444); fd.put('Descent', -2960); fd.put('CapHeight', 1444);
    f.put('ToUnicode', doc.addStream(cmap, {}));
    n++;
  });
}
if (!n) throw new Error('no txex font in ' + file);
writeFileSync(file, doc.saveToBuffer('compress').asUint8Array());
console.log(`described txex as newtx's txexs in ${file}`);
