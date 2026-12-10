#!/usr/bin/env python3
"""Test PDFs for the Statement PDF Unlocker (tests/fixtures/pdfpass/), each locked with an open password built by one
issuer's documented format, plus truth.json:

    python3 scripts/make-pdfpass-pdfs.py        (pip install reportlab pypdf)

Every "detail" (name, PAN, mobile, date of birth, customer ID, card digits) is made up. pypdf is the independent tool
that locks each file, with a different encryption each time (RC4-128, AES-128, AES-256), so the tab's own MuPDF really
opens them. Each file carries a known line of text so the e2e suite can check the unlocked copy keeps its content.
"""
import io, json
from pathlib import Path
from reportlab.pdfgen import canvas
from reportlab.lib.pagesizes import A4
from pypdf import PdfReader, PdfWriter

OUT = Path(__file__).resolve().parent.parent / 'tests/fixtures/pdfpass'
OUT.mkdir(parents=True, exist_ok=True)
W, H = A4

def page(marker: str) -> bytes:
    buf = io.BytesIO()
    c = canvas.Canvas(buf, pagesize=A4)
    c.setFont('Helvetica', 14)
    c.drawString(72, H - 96, 'SuperUtils statement')
    c.drawString(72, H - 130, marker)        # a unique line the e2e suite reads back
    c.drawString(72, H - 164, 'Opening balance 10,000.00   Closing balance 12,345.67')
    c.showPage(); c.save()
    return buf.getvalue()

def lock(plain: bytes, user: str, algorithm: str, owner: str | None = None) -> bytes:
    r = PdfReader(io.BytesIO(plain))
    w = PdfWriter(); w.append(r)
    w.encrypt(user_password=user, owner_password=owner or (user + 'OWNER'), algorithm=algorithm)
    out = io.BytesIO(); w.write(out); return out.getvalue()

# file, issuer, details, the password that issuer's format builds, the rule id that builds it, encryption, protected
CASES = [
    ('aadhaar.pdf', 'aadhaar', {'name': 'Priya Nair', 'dob': '1995-03-10'}, 'PRIY1995', 'aadhaar', 'AES-128', True),
    ('aadhaar-short.pdf', 'aadhaar', {'name': 'Jia', 'dob': '1999-07-02'}, 'JIA1999', 'aadhaar', 'RC4-128', True),
    ('ais.pdf', 'ais', {'pan': 'ABCDE1234F', 'dob': '1991-01-21'}, 'abcde1234f21011991', 'pan_dob_lower', 'AES-256', True),
    ('itrv.pdf', 'itrv', {'pan': 'PQRSX9876K', 'dob': '1988-12-05'}, 'pqrsx9876k05121988', 'pan_dob_lower', 'AES-128', True),
    ('cdsl.pdf', 'cdsl', {'pan': 'ABCDE1234F'}, 'ABCDE1234F', 'pan_upper', 'AES-256', True),
    ('sbi.pdf', 'sbi', {'mobile': '+91 98765 43210', 'dob': '1995-03-10'}, '43210100395', 'mobile5_dob6', 'RC4-128', True),
    ('hdfc.pdf', 'hdfc', {'customerId': '51234567'}, '51234567', 'customerId', 'AES-128', True),
    ('axis.pdf', 'axis', {'name': 'Rahul Verma', 'dob': '1990-10-03'}, 'RAHU0310', 'name4u_ddmm', 'RC4-128', True),
    ('icici.pdf', 'icici', {'dob': '1992-06-15'}, '15061992', 'dob8', 'AES-128', True),
    ('card.pdf', 'card', {'cardLast4': '4321', 'dob': '1990-10-03'}, '432103101990', 'card4_ddmmyyyy', 'AES-128', True),
    ('cibil.pdf', 'cibil', {'dob': '1985-08-12'}, '12081985', 'dob8', 'AES-256', True),
    ('cams.pdf', 'cams', {'custom': 'MySecret@2026'}, 'MySecret@2026', 'custom', 'AES-128', True),
    # an owner-password-only PDF (restrictions, empty open password) and a plain one — the "no open password" path
    ('restrictions.pdf', 'general', {}, '', '', 'AES-256-owner', True),
    ('plain.pdf', 'general', {}, None, '', 'none', False),
    # a password no documented format builds, so "none of the formats opened it" with the details given
    ('unknown.pdf', 'general', {'name': 'Priya Nair', 'dob': '1995-03-10'}, 'Zx9!kLmQ', '', 'AES-256', True),
]

truth = []
for name, issuer, details, pw, rule, enc, protected in CASES:
    marker = f'MARK-{name.split(".")[0].upper()}-7788'
    plain = page(marker)
    if enc == 'none':
        OUT.joinpath(name).write_bytes(plain)
    elif enc == 'AES-256-owner':
        OUT.joinpath(name).write_bytes(lock(plain, '', 'AES-256', owner='ownerOnly#42'))
    else:
        OUT.joinpath(name).write_bytes(lock(plain, pw, enc))
    truth.append({'file': name, 'issuer': issuer, 'details': details, 'password': pw, 'rule': rule,
                  'encryption': enc, 'protected': protected, 'marker': marker})

OUT.joinpath('truth.json').write_text(json.dumps(truth, indent=1, ensure_ascii=False))
print(f'wrote {len(CASES)} PDFs + truth.json to {OUT}')
