#!/usr/bin/env python3
"""Test photos of the Social Media Sizer (tests/fixtures/social/), made here from the repository's own pictures — no network:

- people.jpg  3000 × 2000: a soft gradient with a faint texture and two copies of the astronaut's portrait (tests/fixtures/images/
              astronaut.png, NASA, public domain) right of the middle — faces far from the middle that every crop must follow.
- scene.jpg   2400 × 1600: the same kind of ground, no face, and a checkered block — the busiest part — at a known place.
- tall.jpg    1200 × 2400: a phone's photo held upright, one portrait near the top.
- pano.jpg    4000 × 1000: a panorama for a carousel, a checkered block at each end and the portrait in the middle.
truth.json records where each portrait and block was put (pixels of the photo).

    python3 scripts/make-social-photos.py
"""
import json, os, random
from PIL import Image, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
OUT = os.path.join(ROOT, 'tests', 'fixtures', 'social')
ASTRO = Image.open(os.path.join(ROOT, 'tests', 'fixtures', 'images', 'astronaut.png')).convert('RGB')


def ground(w, h, seed, a=(70, 110, 150), b=(210, 190, 160)):
    """a soft diagonal gradient with a faint, blurred texture (no part of it busier than another)"""
    small = Image.new('RGB', (w // 8, h // 8))
    px = small.load(); rnd = random.Random(seed)
    for y in range(small.height):
        for x in range(small.width):
            t = (x / small.width + y / small.height) / 2
            n = rnd.randint(-2, 2)
            px[x, y] = tuple(int(a[i] + (b[i] - a[i]) * t + n) for i in range(3))
    return small.resize((w, h), Image.BICUBIC).filter(ImageFilter.GaussianBlur(6))


def portrait(img, x, y, size):
    p = ASTRO.resize((size, size), Image.LANCZOS)
    img.paste(p, (x, y))
    return {'x': x, 'y': y, 'w': size, 'h': size}


def checker(img, x0, y0, w, h, cell=20):
    d = ImageDraw.Draw(img)
    for y in range(y0, y0 + h, cell):
        for x in range(x0, x0 + w, cell):
            if ((x - x0) // cell + (y - y0) // cell) % 2 == 0:
                d.rectangle([x, y, min(x + cell, x0 + w) - 1, min(y + cell, y0 + h) - 1], fill=(20, 20, 20))
            else:
                d.rectangle([x, y, min(x + cell, x0 + w) - 1, min(y + cell, y0 + h) - 1], fill=(245, 245, 245))
    return {'x': x0, 'y': y0, 'w': w, 'h': h}


def main():
    os.makedirs(OUT, exist_ok=True)
    truth = {}
    im = ground(3000, 2000, 1)
    truth['people.jpg'] = {'portraits': [portrait(im, 1900, 300, 820), portrait(im, 1350, 1150, 560)]}
    im.save(os.path.join(OUT, 'people.jpg'), quality=82)
    im = ground(2400, 1600, 2, (120, 140, 90), (220, 225, 200))
    truth['scene.jpg'] = {'block': checker(im, 1500, 300, 400, 400)}
    im.save(os.path.join(OUT, 'scene.jpg'), quality=82)
    im = ground(1200, 2400, 3, (60, 70, 120), (200, 170, 200))
    truth['tall.jpg'] = {'portraits': [portrait(im, 300, 250, 620)]}
    im.save(os.path.join(OUT, 'tall.jpg'), quality=82)
    im = ground(4000, 1000, 4, (40, 90, 140), (230, 200, 120))
    truth['pano.jpg'] = {'portraits': [portrait(im, 1750, 220, 500)], 'blocks': [checker(im, 100, 300, 300, 300), checker(im, 3600, 300, 300, 300)]}
    im.save(os.path.join(OUT, 'pano.jpg'), quality=82)
    with open(os.path.join(OUT, 'truth.json'), 'w') as f:
        json.dump(truth, f, indent=1)
        f.write('\n')
    for n in sorted(os.listdir(OUT)):
        print(n, os.path.getsize(os.path.join(OUT, n)))


if __name__ == '__main__':
    main()
