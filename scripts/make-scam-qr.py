# make-scam-qr.py — the QR pictures of the Scam & QR Check suite (tests/e2e/scamcheck.e2e.mjs) → tests/fixtures/links/:
#   qr-refund.png  a "refund" QR: a UPI request that asks YOU to pay ₹4,999 to "SBI Refund" (the scam: a QR only ever takes money);
#   qr-shop.jpg    a shop's counter sticker photographed on a desk — turned a little, soft, a JPEG: Ram Stores' UPI QR (no amount);
#   qr-two.png     two codes in one picture: a link to hdfcbаnk.com (a Cyrillic а) and the bank's real address.
# Made up, every one (the UPI IDs and the look-alike are invented). Needs: pip install segno pillow (and the DejaVu fonts).
from pathlib import Path
import io
import segno
from PIL import Image, ImageDraw, ImageFilter, ImageFont

OUT = Path(__file__).resolve().parent.parent / 'tests/fixtures/links'
FONT = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
BOLD = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'

REFUND = 'upi://pay?pa=refund.desk@ybl&pn=SBI%20Refund&am=4999&cu=INR&tn=Refund%20of%20extra%20charge'
SHOP = 'upi://pay?pa=ramstores@okicici&pn=Ram%20Stores&mc=5411'
FAKE = 'https://hdfcbаnk.com/login'
REAL = 'https://www.hdfcbank.com/'


def qr(text, scale):
    buf = io.BytesIO()
    segno.make(text, error='m', micro=False).save(buf, kind='png', scale=scale, border=4)
    return Image.open(io.BytesIO(buf.getvalue())).convert('RGB')


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    qr(REFUND, 8).save(OUT / 'qr-refund.png', optimize=True)

    # the shop's sticker: a card with the code and its name, on a wooden-ish desk, turned 7°, soft
    code = qr(SHOP, 7)
    card = Image.new('RGB', (code.width + 80, code.height + 190), '#fdf6e3')
    d = ImageDraw.Draw(card)
    d.text((40, 28), 'Ram Stores', fill='#1d3557', font=ImageFont.truetype(BOLD, 44))
    card.paste(code, (40, 100))
    d.text((40, code.height + 118), 'Scan & Pay with any UPI app', fill='#333', font=ImageFont.truetype(FONT, 26))
    desk = Image.new('RGB', (card.width + 360, card.height + 300), '#8b5a2b')
    dd = ImageDraw.Draw(desk)
    for y in range(0, desk.height, 9):  # the grain of the desk
        dd.line([(0, y), (desk.width, y + 14)], fill='#7a4e24' if (y // 9) % 3 else '#94643a', width=3)
    turned = card.convert('RGBA').rotate(7, expand=True, resample=Image.BICUBIC)
    desk.paste(turned, (170, 140), turned)
    desk = desk.filter(ImageFilter.GaussianBlur(1.1))
    desk.save(OUT / 'qr-shop.jpg', quality=84)

    # two codes side by side
    a, b = qr(FAKE, 6), qr(REAL, 6)
    two = Image.new('RGB', (a.width + b.width + 60, max(a.height, b.height) + 90), 'white')
    two.paste(a, (20, 70)); two.paste(b, (a.width + 40, 70))
    d = ImageDraw.Draw(two)
    d.text((20, 18), 'Login to NetBanking', fill='#111', font=ImageFont.truetype(BOLD, 30))
    two.save(OUT / 'qr-two.png', optimize=True)
    print('made', *sorted(p.name for p in OUT.glob('qr-*')))


main()
