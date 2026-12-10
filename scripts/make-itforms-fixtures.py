#!/usr/bin/env python3
# Made-up Income-Tax documents for the Form 16 / AIS / 26AS Reader (tests/e2e/itforms.e2e.mjs). Everything is invented —
# the PAN / TAN are format-valid dummies, never a real person's; Noto Sans (OFL). Three ruled-table PDFs (the style the
# PDF Tables engine reads cleanly) carrying the real TRACES / 26AS / AIS labels, an AIS JSON, and truth.json.
#   form16.pdf    — Form 16 Part A (quarterly TDS summary) + Part B (section 17 salary, section 10 exempt, section 16,
#                   Chapter VI-A deductions, taxable income, tax) for a salary from one employer
#   form26as.pdf  — Form 26AS Part A: two deductors — the employer (section 192 salary) and a bank (section 194A interest)
#   ais.pdf       — AIS: Part A (taxpayer) + Part B (TDS, interest, dividend)
#   ais.json      — the same AIS as JSON (a plausible offline-utility shape; the reader also safely declines unknown JSON)
# Coherent story: the employer's salary TDS matches Form 16 and 26AS; the bank's interest TDS and the dividend are in
# 26AS / AIS but NOT in Form 16 — the reconciliation flags them to declare before filing. No tax is worked out.
# Needs: pip install reportlab.   python3 scripts/make-itforms-fixtures.py
import json
from pathlib import Path
from reportlab.pdfgen import canvas
from reportlab.lib.pagesizes import A4
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'tests/fixtures/itforms'
OUT.mkdir(parents=True, exist_ok=True)
FONTS = ROOT / 'node_modules/@expo-google-fonts/noto-sans'
pdfmetrics.registerFont(TTFont('Noto', str(FONTS / '400Regular/NotoSans_400Regular.ttf')))
pdfmetrics.registerFont(TTFont('NotoB', str(FONTS / '700Bold/NotoSans_700Bold.ttf')))
W, H = A4

# ---- the made-up people, employers and numbers (all fabricated) ----------------------------------------------------
AY = '2025-26'
EMP_PAN = 'ABCPI1234K'          # individual (4th letter P); format-valid dummy
EMP_NAME = 'Ananya Iyer'
EMP_DOB = '14-03-1990'
ER_NAME = 'Kaveri Software Services Private Limited'
ER_TAN = 'BLRK01234D'
ER_PAN = 'AABCK5678L'
BANK_NAME = 'State Bank of India'
BANK_TAN = 'MUMS09876F'

SAL_17_1 = 1800000.0            # salary u/s 17(1)
HRA_EXEMPT = 120000.0          # 10(13A)
STD_DED = 50000.0              # 16(ia)
PROF_TAX = 2500.0             # 16(iii)
OTHER_INCOME = 0.0
C80C = 150000.0
C80D = 25000.0
GROSS_SALARY = SAL_17_1
NET_SALARY = GROSS_SALARY - HRA_EXEMPT
SAL_CHARGEABLE = NET_SALARY - STD_DED - PROF_TAX
GTI = SAL_CHARGEABLE + OTHER_INCOME
CH6A = C80C + C80D
TAXABLE = GTI - CH6A
TAX_PAYABLE = 236340.0        # as printed on the form (the tool does NOT recompute this)

SAL_TDS_Q = [45000.0, 45000.0, 45000.0, 45000.0]
SAL_TDS = sum(SAL_TDS_Q)       # 1,80,000 — matches 26AS employer block
INT_INCOME = 180000.0          # bank interest (AIS); behind the bank's TDS
INT_TDS = 18000.0              # 194A TDS by the bank (in 26AS + AIS, NOT in Form 16)
DIVIDEND = 12000.0             # AIS, no TDS


def inr(v):
    s = f'{v:.2f}'; whole, frac = s.split('.')
    if len(whole) > 3:
        head, tail = whole[:-3], whole[-3:]
        parts = []
        while len(head) > 2: parts.insert(0, head[-2:]); head = head[:-2]
        if head: parts.insert(0, head)
        whole = ','.join(parts + [tail])
    return f'{whole}.{frac}'


def grid(cv, cols, rows, x0, y0, rowh=16, size=8, head_bold=True, head_shade=True):
    """Draw a ruled table. cols = [(x, width, align)]; rows = list of cell-lists (row 0 = header)."""
    x1 = cols[-1][0] + cols[-1][1]
    gy = [y0 + rowh]
    y = y0
    for ri, r in enumerate(rows):
        if ri == 0 and head_shade:
            cv.setFillGray(0.88); cv.rect(x0, y - 4, x1 - x0, rowh, stroke=0, fill=1); cv.setFillGray(0)
        cv.setFont('NotoB' if (ri == 0 and head_bold) else 'Noto', size)
        for (cx, cw, al), t in zip(cols, r):
            if t is None: continue
            if al == 'r': cv.drawRightString(cx + cw - 3, y, str(t))
            elif al == 'c': cv.drawCentredString(cx + cw / 2, y, str(t))
            else: cv.drawString(cx + 2, y, str(t))
        gy.append(y - 4)
        y -= rowh
    cv.setLineWidth(0.5)
    for g in gy: cv.line(x0, g, x1, g)
    for cx, cw, al in cols: cv.line(cx, gy[0], cx, gy[-1])
    cv.line(x1, gy[0], gy[-1] and x1, gy[-1])
    return y


# ---- Form 16 -------------------------------------------------------------------------------------------------------
def form16():
    cv = canvas.Canvas(str(OUT / 'form16.pdf'), pagesize=A4)
    # Part A
    cv.setFont('NotoB', 12); cv.drawCentredString(W / 2, H - 50, 'FORM NO. 16')
    cv.setFont('Noto', 8); cv.drawCentredString(W / 2, H - 63, '[See rule 31(1)(a)]  ·  PART A  ·  Certificate under section 203 of the Income-tax Act, 1961')
    cv.setFont('Noto', 8.5)
    info = [
        f'Certificate No.: LTACERH  ·  Last updated on: 15-Jun-2025',
        f'Name and address of the Employer: {ER_NAME}, 4th Floor, Prestige Tech Park, Bengaluru 560103',
        f'Name and address of the Employee: {EMP_NAME}, 14 Gangapur Road, Nashik 422013',
        f'PAN of the Deductor: {ER_PAN}      TAN of the Deductor: {ER_TAN}',
        f'PAN of the Employee: {EMP_PAN}      Assessment Year: {AY}',
        f'Period with the Employer:  From 01-Apr-2024   To 31-Mar-2025',
    ]
    for i, t in enumerate(info): cv.drawString(42, H - 90 - 13 * i, t)
    cv.setFont('NotoB', 8.5); cv.drawString(42, H - 185, 'Summary of amount paid/credited and tax deducted at source thereon in respect of the employee')
    cols = [(42, 70, 'l'), (112, 150, 'l'), (262, 100, 'r'), (362, 95, 'r'), (457, 96, 'r')]
    rows = [['Quarter', 'Receipt Numbers of original quarterly statements', 'Amount paid/credited', 'Amount of tax deducted (Rs.)', 'Amount of tax deposited (Rs.)']]
    recs = ['QABCDE01', 'QABCDE02', 'QABCDE03', 'QABCDE04']
    for i, q in enumerate(['Q1', 'Q2', 'Q3', 'Q4']):
        rows.append([q, recs[i], inr(SAL_17_1 / 4), inr(SAL_TDS_Q[i]), inr(SAL_TDS_Q[i])])
    rows.append(['Total', '', inr(SAL_17_1), inr(SAL_TDS), inr(SAL_TDS)])
    grid(cv, cols, rows, 42, H - 205, rowh=15, size=7.5)
    cv.setFont('Noto', 7.5); cv.drawString(42, 60, 'This is a computer generated certificate (made-up data for testing). Verify on TRACES.')
    cv.showPage()

    # Part B
    cv.setFont('NotoB', 11); cv.drawCentredString(W / 2, H - 50, 'FORM NO. 16  ·  PART B (Annexure)')
    cv.setFont('Noto', 8); cv.drawCentredString(W / 2, H - 62, 'Details of Salary Paid and any other income and tax deducted')
    cv.setFont('Noto', 8.5); cv.drawString(42, H - 80, f'Name of Employee: {EMP_NAME}   PAN: {EMP_PAN}   Assessment Year: {AY}')
    L = [(42, 430, 'l'), (472, 81, 'r')]
    rows = [
        ['Gross Salary', None],
        ['(a) Salary as per provisions contained in section 17(1)', inr(SAL_17_1)],
        ['(b) Value of perquisites under section 17(2)', inr(0)],
        ['(c) Profits in lieu of salary under section 17(3)', inr(0)],
        ['(d) Total', inr(GROSS_SALARY)],
        ['Less: Allowances to the extent exempt under section 10', None],
        ['House rent allowance under section 10(13A)', inr(HRA_EXEMPT)],
        ['Total amount of exemption claimed under section 10', inr(HRA_EXEMPT)],
        ['Total amount of salary received from employer', inr(NET_SALARY)],
        ['Less: Deductions under section 16', None],
        ['(a) Standard deduction under section 16(ia)', inr(STD_DED)],
        ['(c) Tax on employment under section 16(iii)', inr(PROF_TAX)],
        ['Income chargeable under the head "Salaries"', inr(SAL_CHARGEABLE)],
        ['Add: Any other income reported by the employee', inr(OTHER_INCOME)],
        ['Gross total income', inr(GTI)],
        ['Deductions under Chapter VI-A', None],
        ['(a) Deduction under section 80C (PPF, LIC, etc.)', inr(C80C)],
        ['(b) Deduction under section 80D (health insurance)', inr(C80D)],
        ['Aggregate of deductible amount under Chapter VI-A', inr(CH6A)],
        ['Total taxable income', inr(TAXABLE)],
        ['Tax payable (including health and education cess)', inr(TAX_PAYABLE)],
        ['Net tax payable', inr(TAX_PAYABLE)],
    ]
    grid(cv, L, rows, 42, H - 110, rowh=16, size=8, head_bold=False, head_shade=False)
    cv.showPage()
    cv.save()


# ---- Form 26AS -----------------------------------------------------------------------------------------------------
def form26as():
    cv = canvas.Canvas(str(OUT / 'form26as.pdf'), pagesize=A4)
    cv.setFont('NotoB', 11); cv.drawCentredString(W / 2, H - 48, 'Form 26AS  ·  Annual Tax Statement under Section 203AA')
    cv.setFont('Noto', 8.5)
    for i, t in enumerate([f'Permanent Account Number (PAN): {EMP_PAN}      Name of Assessee: {EMP_NAME}',
                           f'Assessment Year: {AY}      Current Status of PAN: Active']):
        cv.drawString(42, H - 66 - 12 * i, t)
    cv.setFont('NotoB', 9); cv.drawString(42, H - 100, 'PART A - Details of Tax Deducted at Source')
    y = H - 118
    cols = [(42, 36, 'l'), (78, 70, 'l'), (148, 120, 'l'), (268, 95, 'r'), (363, 95, 'r'), (458, 95, 'r')]
    for (name, tan, section, paid, ded, dep, rows_detail) in [
        (ER_NAME, ER_TAN, '192', SAL_17_1, SAL_TDS, SAL_TDS,
         [('192', f'Q{i+1}', SAL_17_1 / 4, SAL_TDS_Q[i], SAL_TDS_Q[i]) for i in range(4)]),
        (BANK_NAME, BANK_TAN, '194A', INT_INCOME, INT_TDS, INT_TDS,
         [('194A', '30-Jun-2024', INT_INCOME / 2, INT_TDS / 2, INT_TDS / 2),
          ('194A', '31-Dec-2024', INT_INCOME / 2, INT_TDS / 2, INT_TDS / 2)]),
    ]:
        cv.setFont('NotoB', 8); cv.drawString(42, y, f'Name of Deductor: {name}')
        cv.drawString(360, y, f'TAN of Deductor: {tan}'); y -= 15
        rows = [['Sr.', 'Section', 'Transaction Date', 'Amount Paid/Credited', 'Tax Deducted', 'TDS Deposited']]
        for j, (sec, dt, p, d, dp) in enumerate(rows_detail, 1):
            rows.append([str(j), sec, dt, inr(p), inr(d), inr(dp)])
        rows.append(['', '', 'Total', inr(paid), inr(ded), inr(dep)])
        y = grid(cv, cols, rows, 42, y, rowh=14, size=7.5) - 18
    cv.setFont('Noto', 7.5); cv.drawString(42, 60, 'Made-up data for testing. Verify on TRACES / the e-filing portal.')
    cv.showPage(); cv.save()


# ---- AIS (PDF) -----------------------------------------------------------------------------------------------------
def ais_pdf():
    cv = canvas.Canvas(str(OUT / 'ais.pdf'), pagesize=A4)
    cv.setFont('NotoB', 11); cv.drawCentredString(W / 2, H - 46, 'Annual Information Statement (AIS)')
    cv.setFont('NotoB', 9); cv.drawString(42, H - 70, 'PART A - General Information')
    cv.setFont('Noto', 8.5)
    for i, t in enumerate([f'PAN: {EMP_PAN}      Masked Aadhaar: XXXX XXXX 2697      Name: {EMP_NAME}',
                           f'Date of Birth: {EMP_DOB}      Financial Year: 2024-25      Assessment Year: {AY}']):
        cv.drawString(42, H - 86 - 12 * i, t)
    cv.setFont('NotoB', 9); cv.drawString(42, H - 120, 'PART B - Information')
    cols = [(42, 150, 'l'), (192, 170, 'l'), (362, 95, 'l'), (457, 96, 'r')]
    rows = [['Information Category', 'Information Source', 'TAN / PAN', 'Amount (Rs.)'],
            ['TDS - Salary (section 192)', ER_NAME, ER_TAN, inr(SAL_TDS)],
            ['TDS - Interest (section 194A)', BANK_NAME, BANK_TAN, inr(INT_TDS)],
            ['Interest from deposit', BANK_NAME, BANK_TAN, inr(INT_INCOME)],
            ['Dividend', 'Infosys Limited', 'AAACI1234P', inr(DIVIDEND)],
            ['Salary', ER_NAME, ER_TAN, inr(SAL_17_1)]]
    grid(cv, cols, rows, 42, H - 140, rowh=16, size=8)
    cv.setFont('Noto', 7.5); cv.drawString(42, 60, 'Made-up data for testing. Download your real AIS from the compliance portal.')
    cv.showPage(); cv.save()


# ---- AIS (JSON) ----------------------------------------------------------------------------------------------------
def ais_json():
    # A plausible offline-utility shape. The reader handles this and safely declines JSON it does not recognise.
    data = {
        'PartA': {'pan': EMP_PAN, 'name': EMP_NAME, 'dob': EMP_DOB, 'financialYear': '2024-25', 'ay': AY},
        'PartB': {
            'information': [
                {'category': 'TDS', 'section': '192', 'description': 'Salary received', 'source': ER_NAME, 'sourceId': ER_TAN, 'amount': SAL_17_1, 'taxDeducted': SAL_TDS},
                {'category': 'TDS', 'section': '194A', 'description': 'Interest from deposit', 'source': BANK_NAME, 'sourceId': BANK_TAN, 'amount': INT_INCOME, 'taxDeducted': INT_TDS},
                {'category': 'Dividend', 'description': 'Dividend received', 'source': 'Infosys Limited', 'sourceId': 'AAACI1234P', 'amount': DIVIDEND, 'taxDeducted': 0.0},
            ],
        },
    }
    (OUT / 'ais.json').write_text(json.dumps(data, indent=1) + '\n')


form16(); form26as(); ais_pdf(); ais_json()

truth = {
    'ay': AY, 'pan': EMP_PAN, 'employee': EMP_NAME,
    'form16': {
        'grossSalary': '₹18,00,000.00', 'taxableIncome': '₹' + inr(TAXABLE), 'netTaxPayable': '₹' + inr(TAX_PAYABLE),
        'section10': '₹1,20,000.00', 'section16': '₹52,500.00',
        'chapter6a': {'80C': '₹1,50,000.00', '80D': '₹25,000.00', 'total': '₹1,75,000.00'},
        'tdsByQuarter': ['₹45,000.00', '₹45,000.00', '₹45,000.00', '₹45,000.00'], 'tdsTotal': '₹1,80,000.00',
        'employer': {'name': ER_NAME, 'tan': ER_TAN},
    },
    'form26as': {
        'deductors': [
            {'name': ER_NAME, 'tan': ER_TAN, 'section': '192', 'paid': '₹18,00,000.00', 'tds': '₹1,80,000.00'},
            {'name': BANK_NAME, 'tan': BANK_TAN, 'section': '194A', 'paid': '₹1,80,000.00', 'tds': '₹18,000.00'},
        ],
        'totalTds': '₹1,98,000.00',
    },
    'ais': {
        'tds': {ER_TAN: '₹1,80,000.00', BANK_TAN: '₹18,000.00'},
        'interest': '₹1,80,000.00', 'dividend': '₹12,000.00',
    },
    'reconcile': {
        'salaryTdsMatches': True,              # Form 16 ₹1,80,000 == 26AS employer ₹1,80,000
        'extraDeductors': [{'name': BANK_NAME, 'tan': BANK_TAN, 'tds': '₹18,000.00'}],   # in 26AS/AIS, not in Form 16
        'incomeToDeclare': [{'what': 'Interest from deposit', 'amount': '₹1,80,000.00'},
                            {'what': 'Dividend', 'amount': '₹12,000.00'}],
    },
}
(OUT / 'truth.json').write_text(json.dumps(truth, indent=1, ensure_ascii=False) + '\n')
print('wrote', sorted(p.name for p in OUT.iterdir()))
