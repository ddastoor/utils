#!/usr/bin/env python3
# A made-up EPFO member passbook for the EPF Passbook Reader (tests/e2e/epf.e2e.mjs; names, member IDs and figures all
# invented; Noto Sans — OFL). A ruled grid (the style the PDF Tables engine reads cleanly, like statement-ruled.pdf):
# columns Wage Month / Transaction Date / Transaction Type / Employee Share / Employer Share / Pension Share, an opening
# balance, 24 wage months over two financial years with Aug 2022 missing and Jan 2023 credited late, the interest
# credited at each 31 March, and a totals row — with every expected figure in truth.json.
# Needs: pip install reportlab.   python3 scripts/make-epf-fixtures.py
import json
from pathlib import Path
from reportlab.pdfgen import canvas
from reportlab.lib.pagesizes import A4
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'tests/fixtures/epf'
OUT.mkdir(parents=True, exist_ok=True)
FONTS = ROOT / 'node_modules/@expo-google-fonts/noto-sans'
pdfmetrics.registerFont(TTFont('Noto', str(FONTS / '400Regular/NotoSans_400Regular.ttf')))
pdfmetrics.registerFont(TTFont('NotoB', str(FONTS / '700Bold/NotoSans_700Bold.ttf')))
W, H = A4

MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']


def inr(v):
    """1,26,250.00 — Indian grouping, two decimals"""
    s = f'{v:.2f}'
    whole, frac = s.split('.')
    if len(whole) > 3:
        head, tail = whole[:-3], whole[-3:]
        parts = []
        while len(head) > 2:
            parts.insert(0, head[-2:]); head = head[:-2]
        if head:
            parts.insert(0, head)
        whole = ','.join(parts + [tail])
    return f'{whole}.{frac}'


# the realistic shares for a basic wage of ~Rs 25,000: employee 12 %, employer 12 % less the Rs 1,250 pension slice
EE, ER, EPS = 3000.00, 1750.00, 1250.00
rows = []   # [wage month label, credit date, particulars, ee, er, eps]
rows.append(['', '01-04-2022', 'OB', 5000.00, 3000.00, 0.00])
# 24 wage months Apr 2022 – Mar 2023 – Mar 2024, one missing, one late
y, m = 2022, 4
for _ in range(24):
    lab = f'{MON[m - 1]}-{y}'
    cy, cm = (y + 1, 1) if m == 12 else (y, m + 1)
    credit = f'15-{cm:02d}-{cy}'
    missing = (y == 2022 and m == 8)
    if y == 2023 and m == 1:
        credit = '20-05-2023'            # credited late
    if not missing:
        rows.append([lab, credit, f'Cont. For Due-Month {m:02d}{y}', EE, ER, EPS])
    m += 1
    if m > 12:
        m = 1; y += 1
rows.append(['', '31-03-2023', 'Int. Updated upto 31/03/2023', 2200.00, 1300.00, 0.00])
rows.append(['', '31-03-2024', 'Int. Updated upto 31/03/2024', 3400.00, 2100.00, 0.00])
# the totals line the EPFO passbook prints at the foot (left out of the analysis: a total, no wage month)
contrib = [r for r in rows if r[2].startswith('Cont')]
tot_ee = sum(r[3] for r in contrib)
tot_er = sum(r[4] for r in contrib)
tot_eps = sum(r[5] for r in contrib)
rows.append(['', '', 'Total Contributions', tot_ee, tot_er, tot_eps])

HEAD = ['Wage Month', 'Transaction Date', 'Transaction Type', 'Employee Share (Rs.)', 'Employer Share (Rs.)', 'Pension Share (Rs.)']
COLS = [(40, 52, 'l'), (96, 70, 'l'), (170, 150, 'l'), (324, 78, 'r'), (404, 78, 'r'), (484, 78, 'r')]  # x, width, align


def draw(path):
    cv = canvas.Canvas(str(path), pagesize=A4)
    size, lead = 7.6, 15.0
    # layout across pages
    pages, cur, y = [], [], None
    top = H - 150
    for r in rows:
        if y is None or y - lead < 70:
            if cur:
                pages.append(cur)
            cur, y = [], (top if not pages else H - 90) - 20
        cur.append((r, y)); y -= lead
    pages.append(cur)
    for pn, pg in enumerate(pages, 1):
        if pn == 1:
            cv.setFont('NotoB', 13); cv.drawString(40, H - 56, "Employees' Provident Fund Organisation")
            cv.setFont('Noto', 8.5)
            for k, t in enumerate(['Member Passbook (for information only)',
                                   'Member ID: MHBAN0012345000 0000012345    ·    Ms Asha Deshpande',
                                   'Establishment: Kaveri Foods Pvt Ltd    ·    UAN: 100123456789']):
                cv.drawString(40, H - 76 - 12 * k, t)
            hy = top
        else:
            cv.setFont('Noto', 8); cv.drawString(40, H - 56, 'EPFO Member Passbook — Ms Asha Deshpande (continued)')
            hy = H - 90
        x0, x1 = COLS[0][0] - 3, COLS[-1][0] + COLS[-1][1] + 3
        # shaded header
        cv.setFillGray(0.88); cv.rect(x0, hy - 5, x1 - x0, 20, stroke=0, fill=1); cv.setFillGray(0)
        cv.setFont('NotoB', size)
        for (x, w, al), t in zip(COLS, HEAD):
            (cv.drawRightString(x + w - 2, hy, t) if al == 'r' else cv.drawString(x, hy, t))
        cv.setFont('Noto', size)
        gridy = [hy + 15, hy - 5]
        for r, yy in pg:
            cells = [r[0], r[1], r[2], inr(r[3]) if r[3] else '0.00', inr(r[4]) if r[4] else '0.00', inr(r[5]) if r[5] else '0.00']
            if r[2] == 'Total Contributions':
                cv.setFont('NotoB', size)
            for (x, w, al), t in zip(COLS, cells):
                (cv.drawRightString(x + w - 2, yy, t) if al == 'r' else cv.drawString(x, yy, t))
            cv.setFont('Noto', size)
            gridy.append(yy - 5)
        # the ruled grid
        cv.setLineWidth(0.5)
        for gy in gridy:
            cv.line(x0, gy, x1, gy)
        for x, w, al in COLS:
            cv.line(x - 3, gridy[0], x - 3, gridy[-1])
        cv.line(x1, gridy[0], x1, gridy[-1])
        cv.setFont('Noto', 7); cv.drawRightString(W - 40, 36, f'Page {pn} of {len(pages)}')
        cv.showPage()
    cv.save()
    return len(pages)


pages = draw(OUT / 'passbook.pdf')

truth = {
    'passbook': {
        'pages': pages,
        'months': 23,
        'from': '2022-04', 'to': '2024-03',
        'employee': '₹69,000.00', 'employer': '₹40,250.00', 'pension': '₹28,750.00', 'interest': '₹9,000.00',
        'pfBalance': '₹1,26,250.00',
        'missing': ['2022-08'],
        'late': {'month': '2023-01', 'date': '2023-05-20'},
        'byYear': [
            {'fy': '2022-23', 'interest': '₹3,500.00', 'closing': '₹63,750.00'},
            {'fy': '2023-24', 'interest': '₹5,500.00', 'closing': '₹1,26,250.00'},
        ],
    },
}
(OUT / 'truth.json').write_text(json.dumps(truth, indent=1, ensure_ascii=False) + '\n')
print('pages', pages, '·', sorted(p.name for p in OUT.iterdir()))
