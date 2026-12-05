#!/usr/bin/env python3
"""Test data for the Aadhaar & e-Invoice QR Verifier → tests/fixtures/idqr/.

Every card here is made up and signed with a test key made by this script — never UIDAI's: its certificate says
"SuperUtils test key — not UIDAI" and is valid only as a key the tests add. UIDAI's own published test QR
(uidai-sample.txt, Sumit Kumar, signed by UIDAI's key of 2017) is copied as it is.

The Secure QR as UIDAI lays it out (its "Secure QR Code" specification, as UIDAI's sample and the open-source readers
agree): the decimal number is the big-endian form of GZIP-compressed bytes; fields end with 0xFF; legacy: the 16 fields
(email / mobile indicator, reference ID = the Aadhaar number's last 4 digits + YYYYMMDDhhmmssSSS, name, date of birth,
gender, care of, district, landmark, house, location, PIN code, post office, state, street, sub-district, VTC), the photo
(a JPEG 2000 codestream), the e-mail hash (32 bytes) if the indicator is 1 or 3, the mobile hash if it is 2 or 3, and
256 bytes of RSA signature (SHA-256, PKCS #1 v1.5) over everything before it; version 2 and later: "V2" first, the last
4 digits of the mobile number after the VTC. Whether a V2 card still carries the hashes, readers disagree (pyaadhaar and
Anon Aadhaar: yes; itxshakil/aadhaar-offline: no) — both shapes are made here, and the reader tells them apart by where
the photo's codestream ends. A hash is SHA-256 of the value as hex, repeated as often as the Aadhaar number's last digit
says (0 and 1: once).

Needs: pip install cryptography segno pillow reportlab pypdf python-stdnum   (Pillow with OpenJPEG for JPEG 2000)
Run:   python3 scripts/make-idqr-fixtures.py
"""
import base64, datetime, gzip, hashlib, io, json, os, random, shutil, sys

from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import padding, rsa
from cryptography.hazmat.primitives.serialization import pkcs7
from cryptography.x509.oid import NameOID
from PIL import Image, ImageDraw, ImageFilter, ImageFont
import segno
from stdnum.in_ import gstin as gst

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'tests', 'fixtures', 'idqr')
SAMPLE = os.path.join(ROOT, 'scripts', 'data', 'idqr', 'uidai-sample.txt')
os.makedirs(OUT, exist_ok=True)
rnd = random.Random(30)


def key_and_cert(cn):
    k = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    name = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, cn), x509.NameAttribute(NameOID.ORGANIZATION_NAME, 'SuperUtils tests')])
    c = (x509.CertificateBuilder().subject_name(name).issuer_name(name).public_key(k.public_key())
         .serial_number(x509.random_serial_number())
         .not_valid_before(datetime.datetime(2020, 1, 1, tzinfo=datetime.timezone.utc))
         .not_valid_after(datetime.datetime(2040, 1, 1, tzinfo=datetime.timezone.utc))
         .sign(k, hashes.SHA256()))
    return k, c


TEST_KEY, TEST_CERT = key_and_cert('SuperUtils test key — not UIDAI')
OTHER_KEY, OTHER_CERT = key_and_cert('Another test key — not UIDAI')


def sign(key, data):
    return key.sign(data, padding.PKCS1v15(), hashes.SHA256())


def iterated(value, last_digit):
    n = max(1, int(last_digit))
    s = value
    for _ in range(n):
        s = hashlib.sha256(s.encode()).hexdigest()
    return bytes.fromhex(s)


def photo_j2k():
    """A small portrait as UIDAI's cards carry it: about 60 × 75 pixels, a JPEG 2000 codestream of under a kilobyte."""
    img = Image.open(os.path.join(ROOT, 'tests', 'fixtures', 'images', 'astronaut.png')).convert('RGB')
    w, h = img.size
    img = img.crop((int(w * 0.22), int(h * 0.02), int(w * 0.78), int(h * 0.72))).resize((60, 75), Image.LANCZOS)
    b = io.BytesIO()
    img.save(b, 'JPEG2000', irreversible=True, quality_mode='rates', quality_layers=[35], no_jp2=True)
    data = b.getvalue()
    assert data[:4] == b'\xff\x4f\xff\x51' and data[-2:] == b'\xff\xd9', 'not a JPEG 2000 codestream'
    return data


PHOTO = photo_j2k()


def field(s):
    return s.encode('latin-1') + b'\xff'


def card(p, version=None, hashes_kept=True, key=TEST_KEY):
    """The signed bytes and the QR's digits of a made-up card `p`."""
    body = b''
    if version:
        body += field(version)
    ind = ('1' if p.get('email') else '0') if not p.get('mobile') else ('3' if p.get('email') else '2')
    ref = p['last4'] + p['stamp']
    for v in [ind, ref, p['name'], p['dob'], p['gender'], p['careof'], p['dist'], p['landmark'], p['house'], p['loc'],
              p['pc'], p['po'], p['state'], p['street'], p['subdist'], p['vtc']]:
        body += field(v)
    if version:
        body += field(p['mobile'][-4:] if p.get('mobile') else '')
    body += PHOTO
    if hashes_kept:
        if p.get('email'):
            body += iterated(p['email'], p['last4'][3])
        if p.get('mobile'):
            body += iterated(p['mobile'], p['last4'][3])
    return body, digits(body + sign(key, body))


def digits(raw):
    gz = gzip.compress(raw, mtime=0)
    return str(int.from_bytes(gz, 'big'))


ASHA = dict(last4='5627', stamp='20261201103015123', name='Asha Verma', dob='15-08-1990', gender='F',
            careof='D/O Raman Verma', dist='Pune', landmark='Near City Library', house='Flat 12, Lotus Apartments',
            loc='Kothrud', pc='411038', po='Kothrud', state='Maharashtra', street='Paud Road', subdist='Haveli', vtc='Pune',
            mobile='9876504321', email='asha.verma@example.com')
RAHUL = dict(last4='3410', stamp='20190715093000250', name='Rahul Nair', dob='1985', gender='M', careof='S/O K Nair',
             dist='Ernakulam', landmark='', house='14/220', loc='Edappally', pc='682024', po='Edappally', state='Kerala',
             street='NH Bypass', subdist='Kanayannur', vtc='Kochi', email='rahul.nair@example.in')
MEERA = dict(last4='8852', stamp='20250310154500000', name='Meera Iyer', dob='02-02-2002', gender='F',
             careof='W/O Arjun Iyer', dist='Chennai', landmark='Opp. Temple', house='7', loc='Mylapore', pc='600004',
             po='Mylapore', state='Tamil Nadu', street='North Mada Street', subdist='Mylapore', vtc='Chennai', mobile='9123456789')

files = {}
signed_v2, files['v2.txt'] = card(ASHA, 'V2')
_, files['v2-nohash.txt'] = card(ASHA, 'V2', hashes_kept=False)
_, files['v1.txt'] = card(RAHUL)
_, files['v5.txt'] = card(MEERA, 'V5')
_, files['unknown.txt'] = card(ASHA, 'V2', key=OTHER_KEY)
# a changed name keeps the old signature: the check must fail
sig = sign(TEST_KEY, signed_v2)
files['altered.txt'] = digits(signed_v2.replace(b'Asha Verma', b'Asha Varma') + sig)
files['cut.txt'] = files['v2.txt'][:1500]
shutil.copy(SAMPLE, os.path.join(OUT, 'uidai-sample.txt'))
# UIDAI's sample with one letter of the name changed, its signature kept (made in 2019: UIDAI's 2017 key must refuse it)
_n = int(open(SAMPLE).read().strip())
_raw = gzip.decompress(_n.to_bytes((_n.bit_length() + 7) // 8, 'big'))
assert b'Sumit Kumar' in _raw
files['sample-altered.txt'] = digits(_raw.replace(b'Sumit Kumar', b'Sumit Kumer'))

# The older QR of Aadhaar letters (before 2018): XML, not signed. The number passes Verhoeff (the Number Detective's example).
files['old-xml.txt'] = ('<?xml version="1.0" encoding="UTF-8"?>\n<PrintLetterBarcodeData uid="234123412346" name="Kiran Kumar" '
                        'gender="M" yob="1979" co="S/O: Mohan Kumar" house="12" street="MG Road" lm="Opp. Bus Stand" '
                        'loc="Indiranagar" vtc="Bengaluru" po="Indiranagar" dist="Bengaluru" subdist="" state="Karnataka" '
                        'pc="560038" dob="03/04/1979"/>')


def gstin_with_check(first14):
    for c in '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ':
        if gst.is_valid(first14 + c):
            return first14 + c
    raise ValueError(first14)


SELLER = gstin_with_check('29AAACT2727Q1Z')
BUYER = '27AAPFU0939F1ZV'


def b64u(b):
    return base64.urlsafe_b64encode(b).rstrip(b'=').decode()


def jwt(data, key, cert, iss='NIC Sandbox'):
    der = cert.public_bytes(serialization.Encoding.DER)
    header = {'alg': 'RS256', 'kid': hashlib.sha1(der).hexdigest().upper(), 'typ': 'JWT', 'x5t': b64u(hashlib.sha1(der).digest())}
    payload = {'data': json.dumps(data, separators=(',', ':')), 'iss': iss}
    head = b64u(json.dumps(header, separators=(',', ':')).encode()) + '.' + b64u(json.dumps(payload, separators=(',', ':')).encode())
    return head + '.' + b64u(sign(key, head.encode()))


INVOICE = {'SellerGstin': SELLER, 'BuyerGstin': BUYER, 'DocNo': 'KS/2026-27/0418', 'DocTyp': 'INV', 'DocDt': '02/12/2026',
           'TotInvVal': 118000, 'ItemCnt': 2, 'MainHsnCode': '8471',
           'Irn': hashlib.sha256(f'{SELLER}2026-27INVKS/2026-27/0418'.encode()).hexdigest(), 'IrnDt': '2026-12-02 11:20:00'}
files['einvoice.txt'] = jwt(INVOICE, TEST_KEY, TEST_CERT)
files['einvoice-other.txt'] = jwt(INVOICE, OTHER_KEY, OTHER_CERT)
# the amount changed and the token put together again with the old signature
h, p, s = files['einvoice.txt'].split('.')
changed = json.loads(base64.urlsafe_b64decode(p + '=' * (-len(p) % 4)))
changed['data'] = changed['data'].replace('118000', '11800')
files['einvoice-tampered.txt'] = h + '.' + b64u(json.dumps(changed, separators=(',', ':')).encode()) + '.' + s

for name, text in files.items():
    with open(os.path.join(OUT, name), 'w', encoding='utf-8', newline='\n') as f:
        f.write(text)

for name, c in [('test-cert.pem', TEST_CERT), ('other-cert.pem', OTHER_CERT)]:
    with open(os.path.join(OUT, name), 'wb') as f:
        f.write(c.public_bytes(serialization.Encoding.PEM))
with open(os.path.join(OUT, 'test-cert.cer'), 'wb') as f:
    f.write(TEST_CERT.public_bytes(serialization.Encoding.DER))


# ---------------------------------------------------------------- pictures of the codes
def qr_png(text, name, scale=4):
    q = segno.make(text, error='m', micro=False)
    q.save(os.path.join(OUT, name), scale=scale, border=4)
    return q


qr_png(files['v2.txt'], 'v2-qr.png')
qr_png(files['einvoice.txt'], 'einvoice-qr.png')
qr_png(files['old-xml.txt'], 'old-xml-qr.png')
qr_png(open(SAMPLE).read().strip(), 'uidai-sample-qr.png')

# a phone's photo of a card on a desk: the code and some print on white, turned, tilted, soft, with grain, JPEG
q = segno.make(files['v2.txt'], error='m')
buf = io.BytesIO(); q.save(buf, kind='png', scale=4, border=4); buf.seek(0)
code = Image.open(buf).convert('RGB')
cardimg = Image.new('RGB', (code.width + 520, code.width + 160), (250, 250, 246))
cardimg.paste(code, (40, 80))
d = ImageDraw.Draw(cardimg)
try:
    font = ImageFont.truetype('DejaVuSans.ttf', 34)
except OSError:
    font = ImageFont.load_default()
d.text((code.width + 80, 120), 'Asha Verma', fill=(20, 20, 20), font=font)
d.text((code.width + 80, 180), 'DOB: 15/08/1990', fill=(20, 20, 20), font=font)
d.text((code.width + 80, 240), 'FEMALE', fill=(20, 20, 20), font=font)
desk = Image.new('RGB', (cardimg.width + 400, cardimg.height + 400), (96, 72, 54))
desk.paste(cardimg, (200, 200))
desk = desk.rotate(7, resample=Image.BICUBIC, expand=False, fillcolor=(96, 72, 54))
w, h = desk.size
# a slight tilt (perspective): the far edge narrower
src = [(0, 0), (w, 0), (w, h), (0, h)]
dst = [(int(w * 0.03), int(h * 0.02)), (int(w * 0.97), 0), (w, h), (0, int(h * 0.985))]
def coeffs(pa, pb):
    import numpy as np
    m = []
    for (x, y), (X, Y) in zip(pa, pb):
        m.append([x, y, 1, 0, 0, 0, -X * x, -X * y]); m.append([0, 0, 0, x, y, 1, -Y * x, -Y * y])
    A = np.array(m, dtype=float); B = np.array(pb, dtype=float).reshape(8)
    return np.linalg.solve(A, B).tolist()
desk = desk.transform((w, h), Image.PERSPECTIVE, coeffs(dst, src), Image.BICUBIC, fillcolor=(96, 72, 54))
desk = desk.filter(ImageFilter.GaussianBlur(0.8))
px = desk.load()
for y in range(h):
    for x in range(w):
        r, g, b = px[x, y]; n = rnd.randint(-4, 4)
        px[x, y] = (max(0, min(255, r + n)), max(0, min(255, g + n)), max(0, min(255, b + n)))
desk.save(os.path.join(OUT, 'v2-photo.jpg'), quality=80)


# ---------------------------------------------------------------- an e-Aadhaar-like PDF, behind a password
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.pdfgen import canvas
from reportlab.lib.utils import ImageReader
from pypdf import PdfReader, PdfWriter
from pypdf.generic import ArrayObject, ByteStringObject, DictionaryObject, NameObject, NumberObject, TextStringObject


def letter(path):
    c = canvas.Canvas(path, pagesize=A4)
    c.setTitle('e-Aadhaar — made-up test copy')
    c.setFont('Helvetica-Bold', 16); c.drawString(20 * mm, 275 * mm, 'e-Aadhaar (a made-up test copy, not issued by UIDAI)')
    c.setFont('Helvetica', 12)
    for i, t in enumerate(['Asha Verma', 'DOB: 15/08/1990', 'Female', 'Flat 12, Lotus Apartments, Paud Road, Kothrud, Pune 411038']):
        c.drawString(20 * mm, (250 - 8 * i) * mm, t)
    b = io.BytesIO(); segno.make(files['v2.txt'], error='m').save(b, kind='png', scale=6, border=4); b.seek(0)
    c.drawImage(ImageReader(b), 120 * mm, 150 * mm, 70 * mm, 70 * mm)
    c.drawString(20 * mm, 140 * mm, 'XXXX XXXX 5627')
    c.showPage(); c.save()


plain = os.path.join(OUT, '_plain.pdf')
letter(plain)
w = PdfWriter(clone_from=PdfReader(plain))
w.encrypt(user_password='ASHA1990', owner_password='owner-' + 'ASHA1990', algorithm='AES-256')
w.write(os.path.join(OUT, 'e-aadhaar.pdf'))

# the same letter with a signature field whose PKCS #7 holds the test certificate and UIDAI's 2024 certificate (as an
# e-Aadhaar's signature holds UIDAI's) — the tab reads the certificates of a PDF's signature; this one is not encrypted
uidai24 = x509.load_pem_x509_certificate(open(os.path.join(ROOT, 'scripts', 'data', 'idqr', 'uidai_offline_publickey_17022026.pem'), 'rb').read())
p7 = (pkcs7.PKCS7SignatureBuilder().set_data(b'the signed byte ranges').add_signer(TEST_CERT, TEST_KEY, hashes.SHA256())
      .add_certificate(uidai24).sign(serialization.Encoding.DER, [pkcs7.PKCS7Options.DetachedSignature]))
w = PdfWriter(clone_from=PdfReader(plain))
sigv = DictionaryObject({NameObject('/Type'): NameObject('/Sig'), NameObject('/Filter'): NameObject('/Adobe.PPKLite'),
                         NameObject('/SubFilter'): NameObject('/adbe.pkcs7.detached'),
                         NameObject('/Contents'): ByteStringObject(p7 + b'\x00' * 512),
                         NameObject('/ByteRange'): ArrayObject([NumberObject(0), NumberObject(0), NumberObject(0), NumberObject(0)]),
                         NameObject('/Name'): TextStringObject('SuperUtils test key')})
field_ = DictionaryObject({NameObject('/FT'): NameObject('/Sig'), NameObject('/T'): TextStringObject('Signature1'),
                           NameObject('/V'): w._add_object(sigv), NameObject('/Type'): NameObject('/Annot'),
                           NameObject('/Subtype'): NameObject('/Widget'), NameObject('/Rect'): ArrayObject([NumberObject(0)] * 4),
                           NameObject('/P'): w.pages[0].indirect_reference})
fref = w._add_object(field_)
w.pages[0][NameObject('/Annots')] = ArrayObject([fref])
w._root_object[NameObject('/AcroForm')] = DictionaryObject({NameObject('/Fields'): ArrayObject([fref]), NameObject('/SigFlags'): NumberObject(3)})
w.write(os.path.join(OUT, 'signed.pdf'))
os.remove(plain)

truth = {
    'sample': {'name': 'Sumit Kumar', 'dob': '01-01-1984', 'gender': 'M', 'last4': '2697', 'pc': '110051', 'key': 'uidai-2017',
               'stamp': '2019-03-08T11:44:07.437', 'email': None, 'mobile': None, 'indicator': '3'},
    'v2': {**{k: v for k, v in ASHA.items()}, 'version': 'V2', 'indicator': '3', 'hashes': True},
    'v2-nohash': {'version': 'V2', 'hashes': False},
    'v1': {**{k: v for k, v in RAHUL.items()}, 'indicator': '1', 'hashes': True},
    'v5': {**{k: v for k, v in MEERA.items()}, 'version': 'V5', 'indicator': '2', 'hashes': True},
    'photo': {'bytes': len(PHOTO), 'width': 60, 'height': 75, 'sha256': hashlib.sha256(PHOTO).hexdigest()},
    'einvoice': INVOICE, 'test_cert_sha256': ':'.join(f'{b:02X}' for b in hashlib.sha256(TEST_CERT.public_bytes(serialization.Encoding.DER)).digest()),
    'password': 'ASHA1990',
}
with open(os.path.join(OUT, 'truth.json'), 'w', encoding='utf-8') as f:
    json.dump(truth, f, indent=1, ensure_ascii=False); f.write('\n')
print('wrote', sorted(os.listdir(OUT)))
