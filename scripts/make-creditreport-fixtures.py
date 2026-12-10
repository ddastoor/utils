#!/usr/bin/env python3
# A made-up consumer credit report for the Credit Report Reader (#194; tests/e2e/creditreport.e2e.mjs). Names, PAN,
# account numbers and figures are all invented — not any real person or bureau's data; Noto Sans (OFL). CIBIL-style
# layout, built as ruled grids (the style the PDF Tables engine reads cleanly, like statement-ruled.pdf / passbook.pdf):
#   - free-text header: bureau name, report date, the CIBIL score and name / PAN;
#   - an Accounts grid: Lender | Type | Owner | Opened | Closed | Limit | Balance | Overdue | Status | DPD;
#   - an Enquiries grid: Date | Lender | Purpose | Amount.
# The story (so the engine's flags and dispute candidates have something to find): a credit card at 75 % utilisation; a
# home loan all STD; a personal loan with ₹5,000 overdue and a 30-DPD month; an auto loan that shows a Closed date yet
# Status "Active" (a closed loan still shown open — dispute); a consumer loan "Written Off" (hurts the score — dispute if
# not yours); three enquiries, two in the last six months. Every expected value is in truth.json.
# Needs: pip install reportlab.   python3 scripts/make-creditreport-fixtures.py
import json
from pathlib import Path
from reportlab.pdfgen import canvas
from reportlab.lib.pagesizes import A4
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'tests/fixtures/creditreport'
OUT.mkdir(parents=True, exist_ok=True)
FONTS = ROOT / 'node_modules/@expo-google-fonts/noto-sans'
pdfmetrics.registerFont(TTFont('Noto', str(FONTS / '400Regular/NotoSans_400Regular.ttf')))
pdfmetrics.registerFont(TTFont('NotoB', str(FONTS / '700Bold/NotoSans_700Bold.ttf')))
W, H = A4


def inr(v):
    """2,50,000 — Indian grouping, no decimals (rupees)"""
    s = f'{int(round(v))}'
    neg = s.startswith('-')
    if neg:
        s = s[1:]
    if len(s) > 3:
        head, tail = s[:-3], s[-3:]
        parts = []
        while len(head) > 2:
            parts.insert(0, head[-2:]); head = head[:-2]
        if head:
            parts.insert(0, head)
        s = ','.join(parts + [tail])
    return ('-' if neg else '') + s


REPORT_DATE = '01-12-2026'

# accounts: [lender, type, owner, opened, closed, limit, balance, overdue, status, dpd(recent→old, dash-joined)]
ACCOUNTS = [
    ['HDFC Bank', 'Credit Card', 'Individual', '01-06-2019', '', 200000, 150000, 0, 'Active', '000-000-000-000-000-000'],
    ['SBI', 'Home Loan', 'Joint', '15-03-2018', '', 4000000, 2500000, 0, 'Active', '000-000-000-000-000-000'],
    ['Bajaj Finance', 'Personal Loan', 'Individual', '10-01-2023', '', 300000, 120000, 5000, 'Active', '030-000-000-000-000-000'],
    ['ICICI Bank', 'Auto Loan', 'Individual', '05-07-2019', '20-08-2023', 600000, 0, 0, 'Active', '000-000-000-000-000-000'],
    ['Kotak Mahindra Bank', 'Consumer Loan', 'Individual', '12-09-2021', '', 50000, 15000, 15000, 'Written Off', 'XXX-180-150-120-090-060'],
]
ACC_HEAD = ['Lender', 'Type', 'Owner', 'Opened', 'Closed', 'Limit', 'Balance', 'Overdue', 'Status', 'DPD']

ENQUIRIES = [
    ['12-11-2026', 'HDFC Bank', 'Credit Card', 200000],
    ['02-10-2026', 'Bajaj Finance', 'Personal Loan', 300000],
    ['15-02-2024', 'SBI', 'Home Loan', 4000000],
]
ENQ_HEAD = ['Date', 'Lender', 'Purpose', 'Amount']

# accounts grid geometry: x, width, align — sum of widths 540, from x=40 to 580
ACOLS = [(40, 72, 'l'), (112, 58, 'l'), (170, 36, 'l'), (206, 46, 'l'), (252, 46, 'l'),
         (298, 50, 'r'), (348, 50, 'r'), (398, 46, 'r'), (444, 70, 'l'), (514, 66, 'l')]
ECOLS = [(40, 70, 'l'), (110, 150, 'l'), (260, 160, 'l'), (420, 90, 'r')]


def grid(cv, x0, x1, head, cols, data, top, size=7):
    lead = 15.0
    cv.setFillGray(0.88); cv.rect(x0, top - 5, x1 - x0, 20, stroke=0, fill=1); cv.setFillGray(0)
    cv.setFont('NotoB', size)
    for (x, w, al), t in zip(cols, head):
        (cv.drawRightString(x + w - 2, top, t) if al == 'r' else cv.drawString(x, top, t))
    cv.setFont('Noto', size)
    gridy = [top + 15, top - 5]
    y = top - 5
    for row in data:
        y -= lead
        for (x, w, al), t in zip(cols, row):
            (cv.drawRightString(x + w - 2, y, t) if al == 'r' else cv.drawString(x, y, t))
        gridy.append(y - 5)
    cv.setLineWidth(0.5)
    for gy in gridy:
        cv.line(x0, gy, x1, gy)
    for x, w, al in cols:
        cv.line(x - 3, gridy[0], x - 3, gridy[-1])
    cv.line(x1, gridy[0], x1, gridy[-1])
    return gridy[-1]


def draw(path, bureau='TransUnion CIBIL', score=712, score_label='CIBIL Score'):
    cv = canvas.Canvas(str(path), pagesize=A4)
    cv.setFont('NotoB', 15); cv.drawString(40, H - 54, bureau)
    cv.setFont('Noto', 9)
    cv.drawString(40, H - 72, 'Consumer Credit Information Report (CIR)')
    cv.drawString(40, H - 86, f'Report date: {REPORT_DATE}')
    cv.setFont('NotoB', 20); cv.drawString(40, H - 120, f'{score_label}: {score}')
    cv.setFont('Noto', 8.5)
    cv.drawString(40, H - 138, 'Score range 300–900. A higher score helps you borrow on better terms.')
    for k, t in enumerate(['Name: Ravi Kumar', 'PAN: ABCPK1234L', 'Date of birth: 14-03-1988',
                           'Scoring factors: high credit utilisation; an account reported overdue']):
        cv.drawString(40, H - 158 - 12 * k, t)

    cv.setFont('NotoB', 11); cv.drawString(40, H - 220, 'Accounts')
    acc_rows = [[a[0], a[1], a[2], a[3], a[4] or '—', inr(a[5]), inr(a[6]), inr(a[7]), a[8], a[9]] for a in ACCOUNTS]
    bottom = grid(cv, 37, 580, ACC_HEAD, ACOLS, acc_rows, H - 240)

    cv.setFont('NotoB', 11); cv.drawString(40, bottom - 22, 'Enquiries')
    enq_rows = [[e[0], e[1], e[2], inr(e[3])] for e in ENQUIRIES]
    grid(cv, 37, 510, ENQ_HEAD, ECOLS, enq_rows, bottom - 42)

    cv.setFont('Noto', 7)
    cv.drawString(40, 40, 'To dispute an entry, raise a request on the bureau’s consumer dispute page. This is an information report only.')
    cv.showPage(); cv.save()


draw(OUT / 'creditreport.pdf')

# worst DPD per account: the largest number in the dash-joined DPD, XXX counted as a write-off marker (worst)
def worst_dpd(dpd):
    best = 0
    for p in dpd.split('-'):
        if p == 'XXX':
            return 'XXX'
        if p.isdigit():
            best = max(best, int(p))
    return best


truth = {
    'bureau': 'TransUnion CIBIL',
    'score': 712,
    'band': 'Good',            # 650–749
    'reportDate': '2026-12-01',
    'name': 'Ravi Kumar',
    'pan': 'ABCPK1234L',
    'accounts': [
        {'lender': 'HDFC Bank', 'type': 'Credit Card', 'limit': 200000, 'balance': 150000, 'overdue': 0,
         'status': 'Active', 'worstDpd': 0, 'utilisation': 75, 'highUtil': True, 'dispute': False},
        {'lender': 'SBI', 'type': 'Home Loan', 'limit': 4000000, 'balance': 2500000, 'overdue': 0,
         'status': 'Active', 'worstDpd': 0, 'dispute': False},
        {'lender': 'Bajaj Finance', 'type': 'Personal Loan', 'limit': 300000, 'balance': 120000, 'overdue': 5000,
         'status': 'Active', 'worstDpd': 30, 'dispute': True},     # overdue
        {'lender': 'ICICI Bank', 'type': 'Auto Loan', 'limit': 600000, 'balance': 0, 'overdue': 0,
         'closed': '2023-08-20', 'status': 'Active', 'worstDpd': 0, 'dispute': True},   # closed date but Active
        {'lender': 'Kotak Mahindra Bank', 'type': 'Consumer Loan', 'limit': 50000, 'balance': 15000, 'overdue': 15000,
         'status': 'Written Off', 'worstDpd': 'XXX', 'dispute': True},     # written off
    ],
    'totals': {'accounts': 5, 'active': 4, 'overdueTotal': 20000, 'totalBalance': 2785000},
    'enquiries': [
        {'date': '2026-11-12', 'lender': 'HDFC Bank', 'purpose': 'Credit Card', 'amount': 200000, 'recent': True},
        {'date': '2026-10-02', 'lender': 'Bajaj Finance', 'purpose': 'Personal Loan', 'amount': 300000, 'recent': True},
        {'date': '2024-02-15', 'lender': 'SBI', 'purpose': 'Home Loan', 'amount': 4000000, 'recent': False},
    ],
    'recentEnquiries': 2,       # within 6 months of the report date
    'flags': {
        'overdue': ['Bajaj Finance', 'Kotak Mahindra Bank'],
        'writtenOffOrSettled': ['Kotak Mahindra Bank'],
        'highUtilisation': ['HDFC Bank'],
        'closedButOpen': ['ICICI Bank'],
        'manyRecentEnquiries': False,   # 2 is not "many" (threshold ≥ 3 in 6 months)
    },
}
(OUT / 'truth.json').write_text(json.dumps(truth, indent=1, ensure_ascii=False) + '\n')
print('wrote', sorted(p.name for p in OUT.iterdir()), '· worst DPD check',
      [worst_dpd(a[9]) for a in ACCOUNTS])
