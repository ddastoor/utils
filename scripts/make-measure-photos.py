#!/usr/bin/env python3
"""Test photos for Measure from a Photo (tests/fixtures/measure/): scenes drawn through a pinhole camera, so the truth is the scene's own
millimetres — a wall with a window and an A4 sheet taped beside it, a table with a bank card and a book, a TV with a sheet taped on the
wall beside it (the sheet lying across), a rug on a floor of 600 mm tiles. Each photo: 1800 × 1350 px, 2 × 2 samples a pixel, a slight
blur and a phone's noise, JPEG with FocalLengthIn35mmFilm in its EXIF (the lens the tab reads). truth.json: for each photo the
reference's corners and every object's corners in the photo's pixels (TL, TR, BR, BL as seen), and their sizes in mm.

    python3 scripts/make-measure-photos.py            (needs numpy and Pillow)
"""
import json, math, os, sys
import numpy as np
from PIL import Image, ImageFilter

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'tests', 'fixtures', 'measure')
W, H = 1800, 1350
F35 = 26.0                                     # a phone's main camera (26 mm equivalent)
F = F35 * math.hypot(W, H) / 43.267            # in pixels
rng = np.random.default_rng(20261129)


def camera(yaw, pitch, roll, dist, cx, cy, f=F):
    a, b, c = (math.radians(v) for v in (yaw, pitch, roll))
    Ry = np.array([[math.cos(a), 0, math.sin(a)], [0, 1, 0], [-math.sin(a), 0, math.cos(a)]])
    Rx = np.array([[1, 0, 0], [0, math.cos(b), -math.sin(b)], [0, math.sin(b), math.cos(b)]])
    Rz = np.array([[math.cos(c), -math.sin(c), 0], [math.sin(c), math.cos(c), 0], [0, 0, 1]])
    R = Rz @ Rx @ Ry

    def at(X, Y):
        x, y = X - cx, Y - cy
        Xc, Yc, Zc = R[0, 0] * x + R[0, 1] * y, R[1, 0] * x + R[1, 1] * y, R[2, 0] * x + R[2, 1] * y + dist
        return f * Xc / Zc + W / 2, f * Yc / Zc + H / 2

    def back(u, v):
        d = np.stack([(u - W / 2) / f, (v - H / 2) / f, np.ones_like(u)])
        rd = np.tensordot(R.T, d, axes=1)
        rt = R[2, :] * dist
        k = rt[2] / rd[2]
        return k * rd[0] - rt[0] + cx, k * rd[1] - rt[1] + cy, k

    return at, back


def shoot(back, color, path):
    ys, xs = np.mgrid[0:H, 0:W].astype(np.float64)
    acc = np.zeros((H, W, 3))
    for sy in range(2):
        for sx in range(2):
            X, Y, k = back(xs + (sx + 0.5) / 2, ys + (sy + 0.5) / 2)
            acc += color(X, Y)
    img = acc / 4 + rng.normal(0, 2.2, (H, W, 1))
    pic = Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.6))
    exif = Image.Exif()
    exif[0x010F] = 'SuperUtilsTest'                  # Make
    exif.get_ifd(0x8769)[0xA405] = int(F35)          # FocalLengthIn35mmFilm
    pic.save(path, quality=88, exif=exif.tobytes())


def inside(X, Y, x0, y0, w, h):
    return (X >= x0) & (X <= x0 + w) & (Y >= y0) & (Y <= y0 + h)


def print_lines(lx, ly, w, h, margin=25, top=30):
    """thin strokes of letters in lines, as a printed page has them (about a third of each line's band inked)"""
    band = ((ly - top) % 7.0) < 2.6
    return (lx > margin) & (lx < w - margin) & (ly > top) & (ly < h - 37) & band & ((lx % 1.3) < 0.38)


def corners(at, x0, y0, w, h, rot=0.0, about=None):
    pts = [(x0, y0), (x0 + w, y0), (x0 + w, y0 + h), (x0, y0 + h)]
    if rot:
        ax, ay = about or (x0 + w / 2, y0 + h / 2)
        c, s = math.cos(math.radians(rot)), math.sin(math.radians(rot))
        pts = [(ax + (x - ax) * c - (y - ay) * s, ay + (x - ax) * s + (y - ay) * c) for x, y in pts]
    out = []
    for X, Y in pts:
        u, v = at(X, Y)
        out += [round(float(u), 3), round(float(v), 3)]
    return out


def wall_texture(X, Y, base, light):
    tex = 3.5 * np.sin(X * 0.21 + 1.3 * np.sin(Y * 0.013)) * np.sin(Y * 0.17) + 2.0 * np.sin(X * 0.043) * np.sin(Y * 0.031)
    return np.stack([(base[0] + tex) * light, (base[1] + tex) * light, (base[2] + tex) * light], -1)


def scene_wall():
    """a cream wall with a window (1,200 × 1,350 mm, its frame's outside) and an A4 sheet taped beside it, seen from the right"""
    at, back = camera(yaw=26, pitch=-7, roll=2.5, dist=2700, cx=-80, cy=-20)
    A4 = (520.0, -80.0, 210.0, 297.0)
    WIN = (-900.0, -700.0, 1200.0, 1350.0)

    def color(X, Y):
        light = 1.06 - 0.00011 * (X + 900)
        out = wall_texture(X, Y, (220, 205, 176), light)
        win = inside(X, Y, *WIN)
        glass = inside(X, Y, WIN[0] + 60, WIN[1] + 60, WIN[2] - 120, WIN[3] - 120)
        bar = glass & (np.abs(X - (WIN[0] + WIN[2] / 2)) < 25)   # the middle of the frame between its two panes
        t = np.clip((Y - WIN[1]) / WIN[3], 0, 1)
        sky = np.stack([150 - 70 * t + 8 * np.sin(X * 0.05), 182 - 60 * t + 10 * np.sin(Y * 0.07 + X * 0.02), 214 - 140 * t], -1)
        frame = np.stack([np.full_like(X, 236.0), np.full_like(X, 238.0), np.full_like(X, 240.0)], -1)
        out = np.where(win[..., None], frame, out)
        out = np.where((glass & ~bar)[..., None], sky, out)
        a4 = inside(X, Y, *A4)
        lx, ly = X - A4[0], Y - A4[1]
        ink = print_lines(lx, ly, A4[2], A4[3])
        paper = np.stack([248 * light, 247 * light, 242 * light], -1)
        paper = np.where(ink[..., None], np.stack([46 * light, 46 * light, 56 * light], -1), paper)
        tape = (np.abs(lx - 105) < 22) & (ly > -12) & (ly < 14)    # a strip of tape over its top
        out = np.where(a4[..., None], paper, out)
        out = np.where(tape[..., None], out * 0.93 + 14, out)
        return out

    return at, back, color, {
        'ref': 'a4', 'refCorners': corners(at, *A4), 'refMm': [210, 297],
        'tap': [round(float(v), 2) for v in at(A4[0] + 105, A4[1] + 160)],
        'items': [{'name': 'window', 'kind': 'rect', 'corners': corners(at, *WIN), 'mm': [1200, 1350]}],
    }


def scene_table():
    """a wooden table seen from above at a slant: a bank card and a book (152 × 229 mm) lying turned beside it"""
    at, back = camera(yaw=-8, pitch=32, roll=14, dist=520, cx=380, cy=260)
    CARD = (300.0, 200.0, 85.6, 53.98)
    BOOK = (420.0, 150.0, 152.0, 229.0)
    rot = -17.0
    bc = (BOOK[0] + BOOK[2] / 2, BOOK[1] + BOOK[3] / 2)

    def color(X, Y):
        grain = 13 * np.sin(Y * 0.9 + 3 * np.sin(X * 0.05)) + 6 * np.sin(X * 0.31) + 4 * np.sin(Y * 0.23 + X * 0.07)
        out = np.stack([146 + grain, 99 + grain * 0.7, 60 + grain * 0.4], -1)
        # the book, turned about its middle
        c, s = math.cos(math.radians(-rot)), math.sin(math.radians(-rot))
        bx = bc[0] + (X - bc[0]) * c - (Y - bc[1]) * s - BOOK[0]
        by = bc[1] + (X - bc[0]) * s + (Y - bc[1]) * c - BOOK[1]
        book = (bx >= 0) & (bx <= BOOK[2]) & (by >= 0) & (by <= BOOK[3])
        cover = np.stack([np.full_like(X, 186.0), np.full_like(X, 58.0), np.full_like(X, 52.0)], -1)
        title = (by > 30) & (by < 46) & (bx > 18) & (bx < 134) & ((bx % 3.2) < 1.6)
        band = (by > 175) & (by < 195)
        cover = np.where(band[..., None], np.stack([np.full_like(X, 232.0), np.full_like(X, 214.0), np.full_like(X, 170.0)], -1), cover)
        cover = np.where(title[..., None], np.stack([np.full_like(X, 245.0), np.full_like(X, 238.0), np.full_like(X, 220.0)], -1), cover)
        out = np.where(book[..., None], cover, out)
        # the card
        lx, ly = X - CARD[0], Y - CARD[1]
        card = inside(X, Y, *CARD)
        cc = np.stack([np.full_like(X, 26.0), np.full_like(X, 62.0), np.full_like(X, 148.0)], -1)
        stripe = (ly > 5) & (ly < 11)
        chip = (lx > 8) & (lx < 20) & (ly > 18) & (ly < 27)
        num = (ly > 36) & (ly < 41) & (lx > 8) & (lx < 70) & ((lx % 2.4) < 1.5)
        cc = np.where(stripe[..., None], np.stack([np.full_like(X, 64.0), np.full_like(X, 112.0), np.full_like(X, 198.0)], -1), cc)
        cc = np.where(chip[..., None], np.stack([np.full_like(X, 210.0), np.full_like(X, 172.0), np.full_like(X, 82.0)], -1), cc)
        cc = np.where(num[..., None], np.stack([np.full_like(X, 232.0), np.full_like(X, 232.0), np.full_like(X, 238.0)], -1), cc)
        out = np.where(card[..., None], cc, out)
        return out

    book = corners(at, *BOOK, rot=rot, about=bc)
    return at, back, color, {
        'ref': 'card', 'refCorners': corners(at, *CARD), 'refMm': [85.6, 53.98],
        'tap': [round(float(v), 2) for v in at(CARD[0] + 50, CARD[1] + 32)],
        'items': [{'name': 'book', 'kind': 'rect', 'corners': book, 'mm': [152, 229]},
                  {'name': 'book', 'kind': 'area', 'corners': book, 'mm2': 152 * 229}],
    }


def scene_tv():
    """a TV on a wall (a 55-inch screen, 1,217.6 × 684.9 mm) with an A4 sheet taped beside it, lying across; seen from a little below"""
    at, back = camera(yaw=-14, pitch=9, roll=-2, dist=2400, cx=250, cy=0)
    TV = (-400.0, -350.0, 1217.6, 684.9)
    A4 = (1000.0, -60.0, 297.0, 210.0)

    def color(X, Y):
        light = 1.0 - 0.00006 * np.abs(X - 300)
        out = wall_texture(X, Y, (206, 212, 214), light)
        bez = inside(X, Y, TV[0] - 9, TV[1] - 9, TV[2] + 18, TV[3] + 18)
        scr = inside(X, Y, *TV)
        refl = np.clip(18 + 14 * np.exp(-((X - TV[0] - 300) ** 2 + (Y - TV[1] - 150) ** 2) / 90000.0), 0, 60)
        out = np.where(bez[..., None], np.stack([np.full_like(X, 52.0), np.full_like(X, 52.0), np.full_like(X, 56.0)], -1), out)
        out = np.where(scr[..., None], np.stack([refl, refl, refl + 4], -1), out)
        a4 = inside(X, Y, *A4)
        lx, ly = X - A4[0], Y - A4[1]
        ink = print_lines(lx, ly, A4[2], A4[3], margin=30, top=28)
        paper = np.stack([250 * light, 249 * light, 244 * light], -1)
        paper = np.where(ink[..., None], np.stack([50 * light, 50 * light, 58 * light], -1), paper)
        out = np.where(a4[..., None], paper, out)
        return out

    return at, back, color, {
        'ref': 'a4', 'refCorners': corners(at, *A4), 'refMm': [297, 210],
        'tap': [round(float(v), 2) for v in at(A4[0] + 150, A4[1] + 120)],
        'items': [{'name': 'screen', 'kind': 'rect', 'corners': corners(at, *TV), 'mm': [1217.6, 684.9], 'inches': 55}],
    }


def scene_floor():
    """a floor of 600 × 600 mm tiles (3 mm joints between them) seen standing, a rug of 1,600 × 2,300 mm on it; a tile beside the rug
    as the reference"""
    at, back = camera(yaw=10, pitch=-46, roll=1, dist=3000, cx=1000, cy=1800)
    P = 603.0                                  # a tile and a joint
    RUG = (-250.0, 760.0, 1600.0, 2300.0)
    TILE = (3 * P, 3 * P, 600.0, 600.0)

    def color(X, Y):
        joint = ((X % P) > 600) | ((Y % P) > 600)
        vein = 10 * np.sin(X * 0.011 + 2 * np.sin(Y * 0.007)) * np.sin(Y * 0.013 + X * 0.003)
        tile = np.stack([226 + vein, 218 + vein, 202 + vein], -1)
        out = np.where(joint[..., None], np.stack([np.full_like(X, 128.0), np.full_like(X, 124.0), np.full_like(X, 118.0)], -1), tile)
        rug = inside(X, Y, *RUG)
        border = rug & ~inside(X, Y, RUG[0] + 120, RUG[1] + 120, RUG[2] - 240, RUG[3] - 240)
        pat = 18 * np.sin(X * 0.05) * np.sin(Y * 0.05)
        out = np.where(rug[..., None], np.stack([150 + pat, 38 + pat * 0.4, 44 + pat * 0.4], -1), out)
        out = np.where(border[..., None], np.stack([np.full_like(X, 40.0), np.full_like(X, 48.0), np.full_like(X, 96.0)], -1), out)
        return out

    return at, back, color, {
        'ref': 'tile600', 'refCorners': corners(at, *TILE), 'refMm': [600, 600],
        'tap': [round(float(v), 2) for v in at(TILE[0] + 300, TILE[1] + 300)],
        'items': [{'name': 'rug', 'kind': 'rect', 'corners': corners(at, *RUG), 'mm': [1600, 2300]}],
    }


def scene_desk():
    """an A4 sheet large on a dark desk, seen at a slant from above, a phone (71.5 × 147 mm) lying beside it — the page finder's case"""
    at, back = camera(yaw=-6, pitch=24, roll=-9, dist=560, cx=150, cy=150)
    A4 = (0.0, 0.0, 210.0, 297.0)
    PHONE = (250.0, 60.0, 71.5, 147.0)

    def color(X, Y):
        grain = 4 * np.sin(Y * 0.7 + 2 * np.sin(X * 0.03)) + 2 * np.sin(X * 0.21)
        out = np.stack([58 + grain, 50 + grain, 46 + grain], -1)
        ph = inside(X, Y, *PHONE)
        scr = inside(X, Y, PHONE[0] + 3.5, PHONE[1] + 9, PHONE[2] - 7, PHONE[3] - 18)
        out = np.where(ph[..., None], np.stack([np.full_like(X, 160.0), np.full_like(X, 164.0), np.full_like(X, 172.0)], -1), out)
        out = np.where(scr[..., None], np.stack([np.full_like(X, 22.0), np.full_like(X, 24.0), np.full_like(X, 30.0)], -1), out)
        a4 = inside(X, Y, *A4)
        ink = print_lines(X - A4[0], Y - A4[1], A4[2], A4[3])
        paper = np.where(ink[..., None], np.stack([np.full_like(X, 48.0), np.full_like(X, 48.0), np.full_like(X, 58.0)], -1),
                         np.stack([246 - 0.03 * Y, 245 - 0.03 * Y, 240 - 0.03 * Y], -1))
        return np.where(a4[..., None], paper, out)

    return at, back, color, {
        'ref': 'a4', 'refCorners': corners(at, *A4), 'refMm': [210, 297],
        'tap': [round(float(v), 2) for v in at(A4[0] + 105, A4[1] + 150)],
        'items': [{'name': 'phone', 'kind': 'rect', 'corners': corners(at, *PHONE), 'mm': [71.5, 147]}],
    }


def main():
    os.makedirs(OUT, exist_ok=True)
    truth = {'note': 'made by scripts/make-measure-photos.py: corners TL, TR, BR, BL in the photo’s pixels, sizes in mm',
             'width': W, 'height': H, 'focal35': F35, 'focalPx': round(F, 3), 'photos': {}}
    for name, scene in [('wall-a4', scene_wall), ('table-card', scene_table), ('tv-a4', scene_tv), ('floor-tile', scene_floor), ('desk-a4', scene_desk)]:
        at, back, color, info = scene()
        for c in [info['refCorners']] + [it['corners'] for it in info['items']]:
            for i in range(4):
                assert 30 < c[2 * i] < W - 30 and 30 < c[2 * i + 1] < H - 30, f'{name}: a corner out of the picture: {c}'
        path = os.path.join(OUT, f'{name}.jpg')
        shoot(back, color, path)
        truth['photos'][name] = info
        print(name, os.path.getsize(path), 'bytes', file=sys.stderr)
    with open(os.path.join(OUT, 'truth.json'), 'w') as f:
        json.dump(truth, f, indent=1, ensure_ascii=False)
        f.write('\n')


if __name__ == '__main__':
    main()
