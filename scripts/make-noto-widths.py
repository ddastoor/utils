#!/usr/bin/env python3
"""Noto Sans's advance widths for the Printable Paper tab → src/lib/notowidths.json (committed).

The tab sets its planners' and headers' words in Noto Sans (on the site: public/vendor/fonts, from
@expo-google-fonts/noto-sans), embedded in the PDF as a simple font in WinAnsi (Windows-1252). It places and centres
them by these widths — the PDF's /Widths are the same numbers, so the preview and the PDF agree. For each of the 224
codes 32 … 255 of Windows-1252: the glyph's advance in thousandths of an em (rounded, as a PDF's /Widths are), for the
regular and the bold face; a code Windows-1252 leaves empty gets the width of "?" (the tab writes "?" for it).
Needs fontTools (pip install fonttools). Run: python3 scripts/make-noto-widths.py"""
import json
import os
from fontTools.ttLib import TTFont

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
FONTS = os.path.join(ROOT, 'public', 'vendor', 'fonts')
OUT = os.path.join(ROOT, 'src', 'lib', 'notowidths.json')


def widths(path):
    f = TTFont(path)
    upm = f['head'].unitsPerEm
    cmap = f.getBestCmap()
    hmtx = f['hmtx']
    q = round(hmtx[cmap[ord('?')]][0] * 1000 / upm)
    out = []
    for code in range(32, 256):
        try:
            ch = bytes([code]).decode('cp1252')
        except UnicodeDecodeError:
            out.append(q)
            continue
        if code == 0xa0:
            ch = ' '  # MuPDF's WinAnsi writes the no-break space as "space"
        g = cmap.get(ord(ch))
        out.append(round(hmtx[g][0] * 1000 / upm) if g is not None else q)
    os2 = f['OS/2']
    return out, {'ascent': round(os2.sTypoAscender * 1000 / upm), 'descent': round(os2.sTypoDescender * 1000 / upm), 'cap': round(os2.sCapHeight * 1000 / upm), 'x': round(os2.sxHeight * 1000 / upm)}


reg, metrics = widths(os.path.join(FONTS, 'NotoSans_400Regular.ttf'))
bold, _ = widths(os.path.join(FONTS, 'NotoSans_700Bold.ttf'))
data = {'source': 'Noto Sans 400 and 700 (public/vendor/fonts); scripts/make-noto-widths.py', 'first': 32, 'regular': reg, 'bold': bold, **metrics}
with open(OUT, 'w') as fh:
    json.dump(data, fh, separators=(',', ':'))
    fh.write('\n')
print(f'wrote {OUT}: {len(reg)} widths a face, cap {metrics["cap"]}, x {metrics["x"]}')
