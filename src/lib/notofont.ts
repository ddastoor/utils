// Noto Sans for the vector pages of Printable Paper and the label sheets (src/lib/vecpage.ts): its bytes for the PDF (MuPDF embeds
// them, subset) and a FontFace for the preview's canvas — each fetched from this site once, on first use, and shared by the two tabs.
const fontUrl = (f: string) => new URL(`vendor/fonts/${f}`, document.baseURI).href;
const FILES = ['NotoSans_400Regular.ttf', 'NotoSans_700Bold.ttf'];
/** the canvas's family name for the preview */
export const NOTO_FAMILY = 'SU Noto Sans';

let bytes: Promise<{ regular: Uint8Array; bold: Uint8Array }> | null = null;
export const loadNotoBytes = () => (bytes ||= Promise.all(FILES.map((f) => fetch(fontUrl(f)).then((r) => {
  if (!r.ok) throw new Error('Could not load the font for the words — check the connection and try again.');
  return r.arrayBuffer();
}))).then(([a, b]) => ({ regular: new Uint8Array(a), bold: new Uint8Array(b) })).catch((e) => { bytes = null; throw e; }));

let face: Promise<void> | null = null;
export const loadNotoFace = () => (face ||= Promise.all(FILES.map(async (f, i) => {
  const ff = new FontFace(NOTO_FAMILY, `url(${fontUrl(f)})`, { weight: i ? '700' : '400' });
  await ff.load(); document.fonts.add(ff);
})).then(() => undefined).catch((e) => { face = null; throw e; }));
