"""The sheets of labels the Label & Sticker Sheets tab offers (src/lib/labelsheets.json), from the layouts their makers publish.

A4 (millimetres): Label Planet's template pages (labelplanet.co.uk/label-templates-for-rounded-rectangle-labels/…) for its sheets of
the same layout as Avery UK's (Avery UK publishes no margins in its pages' text); the corner radii OnlineLabels UK gives
(uk.onlinelabels.com/products/eu30015 …) where it gives one. US Letter (inches): Avery's own blank-sheet ("Presta") pages
(avery.com/blank/labels/94200 …), which Avery's compatibility chart puts on the same template as the retail code; those pages give the
margins only, so a pitch is the label and the gap, the gaps equal (they add up exactly). A sheet whose layout is a third party's of
the same size and count, not confirmed identical, says so ("check": the tab asks for a test print).

Every row is checked: the labels inside the page, the margins equal on both sides (as all these sheets are made). Gathered 5 Dec 2026.
Run: python3 scripts/make-label-sheets.py (writes src/lib/labelsheets.json)."""
import json
import os

IN = 25.4
# id, name, codes, use, across, down, w, h, top, left, hp, vp, shape, radius, check
A4 = [
    ('l7160', '21 labels (63.5 × 38.1 mm)', 'Avery L7160, J8160; Label Planet LP21/63', 'addresses', 3, 7, 63.5, 38.1, 15.15, 7.25, 66.0, 38.1, 'round', 2, None),
    ('l7159', '24 labels (63.5 × 33.9 mm)', 'Avery L7159, J8159; Label Planet LP24/63', 'addresses', 3, 8, 63.5, 33.9, 12.9, 7.25, 66.0, 33.9, 'round', 2, None),
    ('l7161', '18 labels (63.5 × 46.6 mm)', 'Avery L7161, J8161; Label Planet LP18/63', 'addresses and jars', 3, 6, 63.5, 46.6, 8.7, 7.25, 66.0, 46.6, 'round', 2, None),
    ('l7162', '16 labels (99.1 × 33.9 mm)', 'Avery L7162, J8162; Label Planet LP16/99', 'addresses', 2, 8, 99.1, 33.9, 12.9, 4.65, 101.6, 33.9, 'round', 2, None),
    ('l7163', '14 labels (99.1 × 38.1 mm)', 'Avery L7163, J8163; Label Planet LP14/99', 'addresses and parcels', 2, 7, 99.1, 38.1, 15.15, 4.65, 101.6, 38.1, 'round', 2, None),
    ('l7164', '12 labels (63.5 × 72 mm)', 'Avery L7164; Label Planet LP12/63', 'jars and products', 3, 4, 63.5, 72.0, 4.5, 7.25, 66.0, 72.0, 'round', 2, None),
    ('l7173', '10 labels (99.1 × 57 mm)', 'Avery L7173, J8173; Label Planet LP10/99', 'parcels and products', 2, 5, 99.1, 57.0, 6.0, 4.65, 101.6, 57.0, 'round', 2, None),
    ('l7165', '8 labels (99.1 × 67.7 mm)', 'Avery L7165, J8165; Label Planet LP8/99', 'parcels', 2, 4, 99.1, 67.7, 13.1, 4.65, 101.6, 67.7, 'round', 2, None),
    ('l7166', '6 labels (99.1 × 93.1 mm)', 'Avery L7166, J8166; Label Planet LP6/99', 'parcels', 2, 3, 99.1, 93.1, 8.85, 4.65, 101.6, 93.1, 'round', 2, None),
    ('l7169', '4 labels (99.1 × 139 mm)', 'Avery L7169, J8169; Label Planet LP4/99', 'parcels and shipping', 2, 2, 99.1, 139.0, 9.5, 4.65, 101.6, 139.0, 'round', 2, None),
    ('l7168', '2 labels (199.6 × 143.5 mm)', 'Avery L7168, J8168; Label Planet LP2/199', 'shipping', 1, 2, 199.6, 143.5, 5.0, 5.2, 199.6, 143.5, 'round', 2, None),
    ('l7167', '1 label (199.6 × 289.1 mm)', 'Avery L7167, J8167; Label Planet LP1/199', 'a whole sheet', 1, 1, 199.6, 289.1, 3.95, 5.2, 199.6, 289.1, 'round', 2, None),
    ('l7651', '65 labels (38.1 × 21.2 mm)', 'Avery L7651, J8651; Label Planet LP65/38', 'small labels, prices and return addresses', 5, 13, 38.1, 21.2, 10.7, 4.75, 40.6, 21.2, 'round', 2, None),
    ('l7636', '48 labels (45.7 × 21.2 mm)', 'Avery L7636; Label Planet LP48/45', 'small labels and prices', 4, 12, 45.7, 21.2, 21.3, 9.85, 48.2, 21.2, 'round', 2, None),
    ('l7654', '40 labels (45.7 × 25.4 mm)', 'Avery L7654; Label Planet LP40/45', 'small labels', 4, 10, 45.7, 25.4, 21.5, 9.7, 48.3, 25.4, 'round', 2, None),
    ('l7656', '84 labels (46 × 11.1 mm)', 'Avery L7656; Label Planet LP84/46', 'very small labels and file names', 4, 21, 46.0, 11.1, 15.95, 5.95, 50.7, 12.7, 'round', 1, None),
    ('l7780', '24 round labels (40 mm across)', 'Avery L7780; Label Planet LP24/40R', 'round stickers', 4, 6, 40.0, 40.0, 13.5, 16.0, 46.0, 46.0, 'circle', None, None),
    ('l7120', '35 square labels (35 × 35 mm)', 'the size of Avery L7120; OnlineLabels EU30082', 'square stickers', 5, 7, 35.0, 35.0, 17.0, 11.5, 38.0, 38.0, 'round', 2,
     'Laid out as OnlineLabels EU30082, the same size and count as Avery L7120 — print a test page first.'),
]
# inches, as published
LETTER = [
    ('5160', '30 labels (1 × 2⅝ in)', 'Avery 5160, 8160, 5260, 18160', 'addresses', 3, 10, 2.625, 1, 0.5, 0.1875, 2.75, 1, 'round', 0.125, None),
    ('5161', '20 labels (1 × 4 in)', 'Avery 5161, 8161', 'addresses', 2, 10, 4, 1, 0.5, 0.167, 4.166, 1, 'round', 0.0625, None),
    ('5162', '14 labels (1⅓ × 4 in)', 'Avery 5162, 8162', 'addresses', 2, 7, 4, 4 / 3, 0.833, 0.156, 4.188, 4 / 3, 'round', 0.094, None),
    ('5163', '10 labels (2 × 4 in)', 'Avery 5163, 8163', 'shipping', 2, 5, 4, 2, 0.5, 0.156, 4.188, 2, 'round', 0.172, None),
    ('5164', '6 labels (3⅓ × 4 in)', 'Avery 5164, 8164', 'shipping', 2, 3, 4, 10 / 3, 0.5, 0.156, 4.188, 10 / 3, 'round', 0.156, None),
    ('5168', '4 labels (3½ × 5 in)', 'Avery 5168, 8168', 'shipping', 2, 2, 3.5, 5, 0.5, 0.5, 4.0, 5, 'round', 0.0625, None),
    ('5165', '1 label (8½ × 11 in)', 'Avery 5165, 8165', 'a whole sheet', 1, 1, 8.5, 11, 0, 0, 8.5, 11, 'rect', None, None),
    ('5167', '80 labels (½ × 1¾ in)', 'Avery 5167, 8167', 'return addresses', 4, 20, 1.75, 0.5, 0.5, 0.3, 2.05, 0.5, 'round', 0.047, None),
    ('5195', '60 labels (⅔ × 1¾ in)', 'Avery 5195, 8195', 'return addresses', 4, 15, 1.75, 2 / 3, 0.5, 0.3, 2.05, 2 / 3, 'round', 0.078, None),
    ('22806', '12 square labels (2 in)', 'Avery 22806, 94107', 'square stickers', 3, 4, 2, 2, 0.625, 0.625, 2.625, 2 + 1.75 / 3, 'round', 0.031, None),
    ('22807', '12 round labels (2 in across)', 'Avery 22807, 94501', 'round stickers', 3, 4, 2, 2, 0.625, 0.625, 2.625, 2 + 1.75 / 3, 'circle', None, None),
    ('22805', '24 square labels (1½ in)', 'the size of Avery 22805; OnlineLabels OL2681', 'square stickers', 4, 6, 1.5, 1.5, 0.5, 0.78125, 1.8125, 1.7, 'rect', None,
     'Laid out as OnlineLabels OL2681, the same size and count as Avery 22805 — print a test page first.'),
    ('5294', '12 round labels (2½ in across)', 'the size of Avery 5294; OnlineLabels OL350WS', 'round stickers', 3, 4, 2.4375, 2.4375, 0.579, 0.343, 2.6875, 2.46875, 'circle', None,
     'Laid out as OnlineLabels OL350WS (its labels are 2 7/16 in across), the same size and count as Avery 5294 — print a test page first.'),
]


def row(page, r, k):
    (i, name, codes, use, across, down, w, h, top, left, hp, vp, shape, radius, check) = r
    pw, ph = (210.0, 297.0) if page == 'a4' else (8.5 * IN, 11 * IN)
    s = {'id': i, 'name': name, 'codes': codes, 'use': use, 'page': page, 'across': across, 'down': down}
    for key, v in (('w', w), ('h', h), ('top', top), ('left', left), ('hp', hp), ('vp', vp)):
        s[key] = round(v * k, 4)
    s['shape'] = shape
    if radius is not None:
        s['radius'] = round(radius * k, 3)
    if check:
        s['check'] = check
    right = pw - (s['left'] + (across - 1) * s['hp'] + s['w'])
    bottom = ph - (s['top'] + (down - 1) * s['vp'] + s['h'])
    assert right >= -0.01 and bottom >= -0.01, (i, right, bottom)
    # the margins the same on both sides (to 0.15 mm): a slip in a number would show here
    assert abs(right - s['left']) < 0.15 or across == 1 and abs(right - s['left']) < 0.15, (i, 'left/right', s['left'], right)
    assert abs(bottom - s['top']) < 0.15, (i, 'top/bottom', s['top'], bottom)
    assert s['hp'] >= s['w'] - 1e-6 and s['vp'] >= s['h'] - 1e-6, i
    return s


sheets = [row('a4', r, 1) for r in A4] + [row('letter', r, IN) for r in LETTER]
out = {
    'note': 'Made by scripts/make-label-sheets.py from the makers\' published layouts — see the script for each source.',
    'sheets': sheets,
}
path = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'lib', 'labelsheets.json')
with open(path, 'w', encoding='utf-8') as f:  # a sheet a line
    f.write('{\n  "note": ' + json.dumps(out['note'], ensure_ascii=False) + ',\n  "sheets": [\n')
    f.write(',\n'.join('    ' + json.dumps(s, ensure_ascii=False) for s in sheets))
    f.write('\n  ]\n}\n')
print(f'{len(sheets)} sheets → {os.path.relpath(path)}')
