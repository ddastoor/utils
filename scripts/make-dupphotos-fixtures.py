#!/usr/bin/env python3
"""The Duplicate Photo Finder's test gallery: tests/fixtures/dupphotos/gallery/ and truth.json.

A folder "Photos" as a phone or a PC holds one: the camera's photos, WhatsApp's copies, downloads, edited copies, screenshots —
and in it six groups of copies made here from the repository's own test pictures, and pictures that only look alike (two
screenshots of one app, two chats, two photos of one desk with a different card on it). truth.json says what each group is,
the photo each keeps and each member's relation to it, as the tab must say it.

Files that are copies of existing fixtures byte for byte are not stored again: truth.json names them ("from") and the e2e
suite copies them into its gallery. What this script makes is stored (small JPEGs, a broken file, a text file).

Needs: pip install pillow pillow-heif   (pillow-heif reads the HEIC photo)
Run:   python3 scripts/make-dupphotos-fixtures.py
"""
import io, json, os, random, sys
from PIL import Image, ImageDraw, ImageEnhance, ImageOps

try:
    import pillow_heif
    pillow_heif.register_heif_opener()
except ImportError:
    sys.exit('needs pillow-heif: pip install pillow-heif')

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'tests', 'fixtures')
OUT = os.path.join(ROOT, 'dupphotos', 'gallery')
FX = lambda p: os.path.join(ROOT, p)


def load(p):
    return ImageOps.exif_transpose(Image.open(FX(p))).convert('RGB')


def save(rel, im, q=85, fmt='JPEG'):
    path = os.path.join(OUT, rel)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    b = io.BytesIO()
    # no EXIF, no ICC: a plain file whose bytes depend only on its pixels and this script
    im.save(b, fmt, quality=q, optimize=True) if fmt == 'JPEG' else im.save(b, fmt)
    open(path, 'wb').write(b.getvalue())
    return rel


def crop(im, f):
    w, h = im.size
    dx, dy = round(w * f), round(h * f)
    return im.crop((dx, dy, w - dx, h - dy))


def sticker(im):
    im = im.copy()
    d = ImageDraw.Draw(im)
    w, h = im.size
    r = min(w, h) * 0.14
    d.ellipse((w * 0.08, h * 0.08, w * 0.08 + r, h * 0.08 + r), fill=(240, 60, 90), outline=(255, 255, 255), width=3)
    return im


files, groups = [], []


def f(path, time, **kw):
    files.append({'path': path, 'time': time, **kw})
    return path


# ---- 1. coffee: the camera's photo, the same file twice (copied by hand), WhatsApp's copy (smaller, saved again) and a PNG
coffee = load('images/coffee.jpg')
k1 = f('Camera/IMG_20261102_190712.jpg', '2026-11-02T19:07:12Z', **{'from': 'images/coffee.jpg'})
c1 = f('Camera/IMG_20261102_190712 (1).jpg', '2026-11-20T10:00:00Z', **{'from': 'images/coffee.jpg'})
c2 = f(save('WhatsApp Images/IMG-20261103-WA0007.jpg', coffee.resize((360, 240), Image.LANCZOS), q=70), '2026-11-03T08:15:00Z')
c3 = f('Downloads/coffee.png', '2026-11-04T12:00:00Z', **{'from': 'images/coffee.png'})
# … and a copy whose pixels are stored sideways with an EXIF turn (6: shown upright): the same picture, upright, no turn
c9 = f('Downloads/IMG_20261102_190712-exif.jpg', '2026-11-05T09:00:00Z', **{'from': 'images/coffee-orientation6.jpg'})
groups.append({'name': 'coffee', 'keeper': k1, 'kind': 'same', 'members': {
    c1: 'The same file', c2: 'The same picture', c3: 'The same picture', c9: 'The same picture'}, 'marked': [c1, c2, c3, c9]})

# ---- 2. the cat: its photo, a copy turned a quarter to the right (the phone held sideways), and an edited copy (cropped 3 %,
#         a sticker on it — never marked at first)
cat = load('images/chelsea.png')
k2 = f('Camera/IMG_20261106_090102.png', '2026-11-06T09:01:02Z', **{'from': 'images/chelsea.png'})
c4 = f(save('WhatsApp Images/IMG-20261107-WA0012.jpg', cat.transpose(Image.Transpose.ROTATE_270), q=88), '2026-11-07T10:30:00Z')
c5 = f(save('Edited/cat-sticker.jpg', sticker(crop(cat, 0.03)), q=90), '2026-11-08T18:45:00Z')
groups.append({'name': 'cat', 'keeper': k2, 'kind': 'edited', 'members': {
    c4: 'The same picture, turned a quarter to the right', c5: 'An edited copy'}, 'marked': [c4]})

# ---- 3. the astronaut and a mirrored copy (a selfie flipped)
astro = load('images/astronaut.png')
k3 = f('Camera/IMG_20261105_081530.png', '2026-11-05T08:15:30Z', **{'from': 'images/astronaut.png'})
c6 = f(save('Edited/astronaut-mirrored.jpg', ImageOps.mirror(astro), q=85), '2026-11-09T11:00:00Z')
groups.append({'name': 'astronaut', 'keeper': k3, 'kind': 'same', 'members': {c6: 'The same picture, mirrored'}, 'marked': [c6]})

# ---- 4. the flower and a brighter copy (its colours changed)
flower = load('images/flower.jpg')
k4 = f('Camera/IMG_20261012_073000.jpg', '2026-10-12T07:30:00Z', **{'from': 'images/flower.jpg'})
c7 = f(save('Edited/flower-brighter.jpg', ImageEnhance.Brightness(flower).enhance(1.15), q=90), '2026-10-13T20:00:00Z')
groups.append({'name': 'flower', 'keeper': k4, 'kind': 'same', 'members': {c7: 'The same picture'}, 'marked': [c7]})

# ---- 5. an iPhone's HEIC photo and the JPEG it became (smaller): the HEIC kept — it has the most pixels
pug = Image.open(FX('images/pug.heic')).convert('RGB')
k5 = f('Camera/IMG_4471.HEIC', '2026-11-12T16:20:00Z', **{'from': 'images/pug.heic'})
s = 1024 / max(pug.size)
c8 = f(save('WhatsApp Images/IMG-20261112-WA0031.jpg', pug.resize((round(pug.width * s), round(pug.height * s)), Image.LANCZOS), q=78), '2026-11-12T16:25:00Z')
groups.append({'name': 'pug', 'keeper': k5, 'kind': 'same', 'members': {c8: 'The same picture'}, 'marked': [c8]})

# ---- 6. a payment app's receipt, the copy WhatsApp made of it (two thirds the size, a JPEG) and the same screen with another
#         amount (₹1,250 made ₹7,250 — "Is This Screenshot Real?"'s test pictures): at 320 × 320 the three are the same picture;
#         the finer look at their own resolution sees the amount changed — an edited copy, never marked at first
k6 = f('Screenshots/Screenshot_20261106-090130_KaveriPay.png', '2026-11-06T09:01:30Z', **{'from': 'realcheck/receipt-genuine.png'})
c10 = f('WhatsApp Images/IMG-20261106-WA0007.jpg', '2026-11-06T09:20:00Z', **{'from': 'realcheck/IMG-20261106-WA0007.jpg'})
c11 = f('Screenshots/Screenshot_20261106-091544_KaveriPay.png', '2026-11-06T09:15:44Z', **{'from': 'realcheck/receipt-photoshop.png'})
groups.append({'name': 'receipt', 'keeper': k6, 'kind': 'edited', 'members': {c10: 'The same picture', c11: 'An edited copy'}, 'marked': [c10]})

# ---- pictures that only look alike: no group
alone = []
for path, src, t in [
    ('Screenshots/Screenshot_20261106-090102_Pay.png', 'finder/Screenshot_20261106-090102_Pay.png', '2026-11-06T09:01:02Z'),
    ('Screenshots/Screenshot_20261101-120001_Mail.png', 'finder/Screenshot_20261101-120001_Mail.png', '2026-11-01T12:00:01Z'),
    ('Screenshots/Screenshot_20261020-213344_WhatsApp.png', 'finder/Screenshot_20261020-213344_WhatsApp.png', '2026-10-20T21:33:44Z'),
    ('Screenshots/Screenshot_20261102-190712_WhatsApp.png', 'finder/Screenshot_20261102-190712_WhatsApp.png', '2026-11-02T19:07:12Z'),
    ('Screenshots/chat-1.png', 'stitch/chat-1.png', '2026-11-10T21:00:00Z'),
    ('Screenshots/chat-2.png', 'stitch/chat-2.png', '2026-11-10T21:00:05Z'),
    ('Camera/IMG_20261115_101500.jpg', 'snaps/card-g-front.jpg', '2026-11-15T10:15:00Z'),
    ('Camera/IMG_20261115_101530.jpg', 'snaps/card-g-back.jpg', '2026-11-15T10:15:30Z'),
]:
    alone.append(f(path, t, **{'from': src}))

# ---- a file that is no picture, though it is named like one; and a file that is no photo at all
rel = 'Camera/IMG_20261116_000000.jpg'
os.makedirs(os.path.join(OUT, 'Camera'), exist_ok=True)
open(os.path.join(OUT, rel), 'wb').write(bytes(random.Random(20).randrange(256) for _ in range(2048)))
broken = f(rel, '2026-11-16T00:00:00Z', broken=True)
rel = 'Downloads/notes.txt'
os.makedirs(os.path.join(OUT, 'Downloads'), exist_ok=True)
open(os.path.join(OUT, rel), 'w', newline='\n').write('Shopping list: coffee, cat food, flowers.\n')
other = f(rel, '2026-11-16T00:00:00Z', other=True)

json.dump({
    'folder': 'Photos',
    'note': 'made by scripts/make-dupphotos-fixtures.py; "from": a copy of that fixture byte for byte (made by the e2e suite)',
    'files': files, 'groups': groups, 'alone': alone, 'broken': [broken], 'other': [other],
}, open(os.path.join(ROOT, 'dupphotos', 'truth.json'), 'w'), indent=1, ensure_ascii=False)
made = [x['path'] for x in files if 'from' not in x]
print(f'{len(files)} files ({len(made)} made here), {len(groups)} groups, {len(alone)} alone')
