#!/usr/bin/env python3
"""The Photo Organizer's test folder: tests/fixtures/photoorg/Holiday/ and truth.json.

A folder "Holiday" as a PC holds one after a trip: a Canon camera whose clock was an hour behind (its photos, a RAW and its JPEG
with a sidecar, a burst of two in one second), a phone with the right clock (a photo, a video — its date in UTC, as QuickTime
writes it — and a photo already named by its date), an iPhone's photo and its Live Photo video, WhatsApp images and screenshots
(no date inside: the date in their names), a scan with only the date it was edited, a download with no date at all, a note and a
broken file. truth.json says, for each file, the date the tab must find (wall-clock), where from, the camera, and the new names.

Dates are set with the native exiftool (apt install libimage-exiftool-perl); the pictures are small copies of the repository's
test pictures (Pillow). Files that are copies of existing fixtures byte for byte are not stored again: truth.json names them
("from") and the suites copy them into their folder.

Needs: pip install pillow; exiftool on the PATH.
Run:   python3 scripts/make-photoorg-fixtures.py
"""
import io, json, os, shutil, subprocess, sys
from PIL import Image, ImageOps

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'tests', 'fixtures')
OUT = os.path.join(ROOT, 'photoorg', 'Holiday')
FX = lambda p: os.path.join(ROOT, p)

if not shutil.which('exiftool'):
    sys.exit('needs the native exiftool: apt install libimage-exiftool-perl')


def small(src, w=320):
    im = ImageOps.exif_transpose(Image.open(FX(src))).convert('RGB')
    h = round(im.height * w / im.width)
    return im.resize((w, h), Image.LANCZOS)


def save(rel, im, fmt='JPEG'):
    path = os.path.join(OUT, rel)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    b = io.BytesIO()
    if fmt == 'JPEG':
        im.save(b, 'JPEG', quality=80)
    elif fmt == 'TIFF':
        im.save(b, 'TIFF')
    else:
        im.save(b, fmt)
    open(path, 'wb').write(b.getvalue())
    return path


def exif(path, *args):
    subprocess.run(['exiftool', '-q', '-q', '-overwrite_original', *args, path], check=True)


shutil.rmtree(OUT, ignore_errors=True)
files = []          # every file of the folder: path, and "from" for a copy of another fixture
truth = {}          # path → {date, src, camera}

def add(rel, date=None, src=None, camera='', frm=None, mtime=None):
    files.append({'path': f'Holiday/{rel}', **({'from': frm} if frm else {}), **({'mtime': mtime} if mtime else {})})
    truth[f'Holiday/{rel}'] = {'date': date, 'src': src, 'camera': camera}

# a Canon whose clock was an hour behind (the true times are an hour later): four photos, the last two in one second (a burst)
canon = ['-Make=Canon', '-Model=Canon EOS 600D', '-SerialNumber=083021009876']
for n, (src, t, sub) in enumerate([('images/coffee.jpg', '2026:11:02 18:07:12', '00'), ('images/astronaut.png', '2026:11:02 18:08:41', '00'),
                                   ('images/chelsea.png', '2026:11:02 18:09:30', '10'), ('images/flower.jpg', '2026:11:02 18:09:30', '55')], 1):
    p = save(f'Canon/IMG_000{n}.JPG', small(src))
    exif(p, *canon, f'-DateTimeOriginal={t}', f'-CreateDate={t}', f'-ModifyDate={t}', f'-SubSecTimeOriginal={sub}')
    add(f'Canon/IMG_000{n}.JPG', t.replace(':', '-', 2) + (f'.{int(sub) * 10:03d}' if sub != '00' else ''), 'original', 'Canon EOS 600D')
# the third photo's RAW (a TIFF-based DNG of the same picture) and a sidecar of the second: renamed with their photos
p = save('Canon/IMG_0003.DNG', small('images/chelsea.png', 160), 'TIFF')
exif(p, '-DNGVersion=1 4 0 0', *canon, '-DateTimeOriginal=2026:11:02 18:09:30', '-CreateDate=2026:11:02 18:09:30', '-SubSecTimeOriginal=10')
add('Canon/IMG_0003.DNG', '2026-11-02 18:09:30.100', 'original', 'Canon EOS 600D')
open(os.path.join(OUT, 'Canon/IMG_0002.xmp'), 'w').write(
    '<?xpacket begin="" id="W5M0MpCehiHzreSzNTczkc9d"?>\n<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">'
    '<rdf:Description rdf:about="" xmlns:xmp="http://ns.adobe.com/xap/1.0/" xmlns:exif="http://ns.adobe.com/exif/1.0/"'
    ' xmlns:photoshop="http://ns.adobe.com/photoshop/1.0/" xmp:Rating="4" xmp:CreateDate="2026-11-02T18:08:41"'
    ' exif:DateTimeOriginal="2026-11-02T18:08:41" photoshop:DateCreated="2026-11-02T18:08:41"/></rdf:RDF></x:xmpmeta>\n<?xpacket end="w"?>\n')
add('Canon/IMG_0002.xmp')

# a phone with the right clock, in India (+05:30): a photo, a video (its date in UTC), a photo already named by its date
p = save('Phone/PXL_20261102_190912345.jpg', small('images/coffee-gps.jpg'))
exif(p, '-Make=Google', '-Model=Pixel 8', '-DateTimeOriginal=2026:11:02 19:09:12', '-CreateDate=2026:11:02 19:09:12', '-SubSecTimeOriginal=345',
     '-OffsetTimeOriginal=+05:30')
add('Phone/PXL_20261102_190912345.jpg', '2026-11-02 19:09:12.345', 'original', 'Google Pixel 8')
v = os.path.join(OUT, 'Phone/PXL_20261102_191500123.mp4')
shutil.copy(FX('media/dot.mp4'), v)
exif(v, '-QuickTime:CreateDate=2026:11:02 13:45:00', '-QuickTime:ModifyDate=2026:11:02 13:45:00', '-Keys:Make=Google', '-Keys:Model=Pixel 8')
add('Phone/PXL_20261102_191500123.mp4', 'utc 2026-11-02 13:45:00', 'video-utc', 'Google Pixel 8')
p = save('Phone/2026-11-02 19.10.00.jpg', small('images/kindle-page.jpg'))
exif(p, '-Make=Google', '-Model=Pixel 8', '-DateTimeOriginal=2026:11:02 19:10:00', '-OffsetTimeOriginal=+05:30')
add('Phone/2026-11-02 19.10.00.jpg', '2026-11-02 19:10:00', 'original', 'Google Pixel 8')

# an iPhone's photo (a copy of images/pug.heic: 2023-02-21 14:33:08.302 at +03:00) and its Live Photo video (Apple's Keys date)
add('iPhone/IMG_4471.HEIC', '2023-02-21 14:33:08.302', 'original', 'Apple iPhone 13 Pro', frm='images/pug.heic')
v = os.path.join(OUT, 'iPhone/IMG_4471.MOV')
os.makedirs(os.path.dirname(v), exist_ok=True)
shutil.copy(FX('media/dot.mp4'), v)
exif(v, '-Keys:CreationDate=2023:02:21 14:33:08+03:00', '-QuickTime:CreateDate=2023:02:21 11:33:08', '-Keys:Make=Apple', '-Keys:Model=iPhone 13 Pro')
add('iPhone/IMG_4471.MOV', '2023-02-21 14:33:08', 'video', 'Apple iPhone 13 Pro')

# no date inside: WhatsApp images (the day in the name), a screenshot (day and time in the name), a scan (only the date it was
# edited), a download (only the file's date: set by the suites)
save('WhatsApp/IMG-20261103-WA0007.jpg', small('images/flower.jpg', 240))
add('WhatsApp/IMG-20261103-WA0007.jpg', '2026-11-03 00:00:00', 'name')
save('WhatsApp/IMG-20261103-WA0008.jpg', small('images/coffee.jpg', 240))
add('WhatsApp/IMG-20261103-WA0008.jpg', '2026-11-03 00:00:00', 'name')
save('Screenshots/Screenshot_20261104-101244_Maps.png', small('images/page.png', 300), 'PNG')
add('Screenshots/Screenshot_20261104-101244_Maps.png', '2026-11-04 10:12:44', 'name')
p = save('Scans/scan-001.jpg', small('images/book-page.jpg', 300))
exif(p, '-ModifyDate=2026:10:01 09:00:00', '-Software=Scanner')
add('Scans/scan-001.jpg', '2026-10-01 09:00:00', 'edited')
save('Downloads/sunset.jpg', small('images/flower.jpg', 200))
add('Downloads/sunset.jpg', 'file 2026-11-06T08:00:00Z', 'file', mtime='2026-11-06T08:00:00Z')
open(os.path.join(OUT, 'Downloads/notes.txt'), 'w').write('Things to print: the hotel booking, the train tickets.\n')
add('Downloads/notes.txt')
open(os.path.join(OUT, 'Canon/broken.jpg'), 'wb').write(b'not a picture at all\n' * 20)
add('Canon/broken.jpg')

doc = {
    'folder': 'Holiday',
    'note': 'Made by scripts/make-photoorg-fixtures.py. "date": the date taken the tab must find — wall-clock; "utc …" a UTC time the tab shows '
            'in the computer\'s zone; "file …" the file\'s own date (mtime, set by the suites). "src": where it comes from. The Canon\'s clock was '
            'an hour behind.',
    'files': files,
    'truth': truth,
    'canonShift': 3600,
}
json.dump(doc, open(os.path.join(ROOT, 'photoorg', 'truth.json'), 'w'), indent=1, ensure_ascii=False)
print(f'{len(files)} files written to {OUT}')
