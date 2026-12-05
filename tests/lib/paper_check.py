"""A PDF of the Printable Paper tab read by pdfplumber (pdfminer.six) — an independent reader of its lines, dots, polylines,
rectangles and words — as JSON on stdout: for every page its size and what is drawn on it, in points from its top left.
Run: python3 -I tests/lib/paper_check.py FILE.pdf (pip install pdfplumber)."""
import json
import sys

import pdfplumber


def col(c):
    if c is None:
        return None
    if isinstance(c, (int, float)):
        return [round(float(c), 4)] * 3
    c = [round(float(v), 4) for v in c]
    return c * 3 if len(c) == 1 else c[:3]


def dash(d):
    return None if not d or not d[0] else [round(float(v), 3) for v in d[0]]


out = []
with pdfplumber.open(sys.argv[1]) as pdf:
    for p in pdf.pages:
        pg = {'w': round(float(p.width), 3), 'h': round(float(p.height), 3), 'lines': [], 'curves': [], 'rects': [], 'words': []}
        for o in p.lines:
            (x0, y0), (x1, y1) = o['pts'][0], o['pts'][-1]
            pg['lines'].append([round(x0, 3), round(y0, 3), round(x1, 3), round(y1, 3), round(o['linewidth'], 3), col(o['stroking_color']), dash(o.get('dash'))])
        for o in p.curves:
            pg['curves'].append({'pts': [round(v, 3) for xy in o['pts'] for v in xy], 'lw': round(o['linewidth'], 3), 'color': col(o['stroking_color']), 'dash': dash(o.get('dash'))})
        for o in p.rects:
            pg['rects'].append({'box': [round(o['x0'], 3), round(o['top'], 3), round(o['x1'], 3), round(o['bottom'], 3)], 'fill': bool(o['fill']), 'stroke': bool(o['stroke']),
                                'lw': round(o['linewidth'], 3), 'color': col(o['stroking_color'] if o['stroke'] else o['non_stroking_color'])})
        for w in p.extract_words(keep_blank_chars=True, extra_attrs=['size', 'fontname']):
            pg['words'].append({'text': w['text'], 'x0': round(w['x0'], 3), 'x1': round(w['x1'], 3), 'top': round(w['top'], 3), 'bottom': round(w['bottom'], 3), 'size': round(w['size'], 2), 'font': w['fontname']})
        out.append(pg)
json.dump(out, sys.stdout)
