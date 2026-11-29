#!/usr/bin/env python3
"""Test photos for the Old Photo Album Scanner (tests/fixtures/album/), drawn so that the truth is known exactly:

- glare-1.jpg … glare-4.jpg: one glossy 6 × 4 inch print (150 × 100 mm; scikit-image's Chelsea, CC0) lying on a table, photographed four times
  through a pinhole camera from different places; a ceiling lamp and a window shine on it — the reflection of each is where the print acts
  as a mirror between the camera and the light, so it moves with the camera. Each shot has its own exposure and white balance, a slight
  blur, a phone's noise and JPEG. glare-truth.jpg: the print as the first shot's camera would see it with no reflection, straight, 900 × 600.
- table.jpg: four prints on a dark wooden table, seen at a slant (a square one with a white border).
- album.jpg: three old prints with white borders on a black album page, the first held by black photo corners over its corners, the last one
  faded.
- flatbed.jpg: three borderless prints on a scanner's white lid, scanned at 150 dpi (a thin shadow along their lower edges).

truth.json: every print's corners in the photo's pixels (TL, TR, BR, BL of the print as it stands), its size in mm, where each shot's glare is.

    python3 scripts/make-album-photos.py            (needs numpy, scipy, Pillow and scikit-image)
"""
import json, math, os, sys
import numpy as np
from PIL import Image, ImageFilter
from scipy.ndimage import map_coordinates
from skimage import data

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'tests', 'fixtures', 'album')
W, H = 1600, 1200
F35 = 26.0
F = F35 * math.hypot(W, H) / 43.267
rng = np.random.default_rng(20261129)


def camera(yaw, pitch, roll, dist, cx, cy, f=F):
    """a camera dist mm from the point (cx, cy) of the plane z = 0 it looks at, turned by yaw, pitch and roll; at(X, Y) → the photo's pixel,
    back(u, v) → the plane's point, C its centre (the plane's front faces −z)"""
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

    C = np.array([cx - dist * R[2, 0], cy - dist * R[2, 1], -dist * R[2, 2]])
    return at, back, C


def look_at(C, target, roll=0.0, f=F):
    """a camera at C (mm; the plane's front faces −z) looking at the plane's point target, turned by roll degrees about its axis"""
    C = np.asarray(C, float)
    z = np.array([target[0], target[1], 0.0]) - C
    z /= np.linalg.norm(z)
    x = np.array([1.0, 0, 0]) - z[0] * z
    x /= np.linalg.norm(x)
    y = np.cross(z, x)
    r = math.radians(roll)
    x, y = math.cos(r) * x + math.sin(r) * y, -math.sin(r) * x + math.cos(r) * y
    R = np.stack([x, y, z])

    def at(X, Y):
        d = np.stack([np.asarray(X, float) - C[0], np.asarray(Y, float) - C[1], np.full_like(np.asarray(X, float), -C[2])])
        Pc = np.tensordot(R, d, axes=1)
        return f * Pc[0] / Pc[2] + W / 2, f * Pc[1] / Pc[2] + H / 2

    def back(u, v):
        d = np.tensordot(R.T, np.stack([(u - W / 2) / f, (v - H / 2) / f, np.ones_like(u)]), axes=1)
        k = -C[2] / d[2]
        return C[0] + k * d[0], C[1] + k * d[1], k

    return at, back, C


def photo(rgb, path, blur=0.6, noise=2.2, quality=88, w=W, h=H):
    img = rgb + rng.normal(0, noise, (h, w, 1))
    pic = Image.fromarray(np.clip(img, 0, 255).astype(np.uint8))
    if blur:
        pic = pic.filter(ImageFilter.GaussianBlur(blur))
    exif = Image.Exif()
    exif[0x010F] = 'SuperUtilsTest'
    exif.get_ifd(0x8769)[0xA405] = int(F35)
    pic.save(path, quality=quality, exif=exif.tobytes())


def render(back, color):
    """2 × 2 samples a pixel"""
    ys, xs = np.mgrid[0:H, 0:W].astype(np.float64)
    acc = np.zeros((H, W, 3))
    for sy in range(2):
        for sx in range(2):
            X, Y, _ = back(xs + (sx + 0.5) / 2, ys + (sy + 0.5) / 2)
            acc += color(X, Y)
    return acc / 4


class Print:
    """a picture printed w × h mm (a white border of `border` mm round it, its paper's colour `paper`), its top-left corner at (x0, y0),
    turned by rot degrees about its middle"""

    def __init__(self, name, img, x0, y0, w, h, rot=0.0, border=0.0, paper=(244, 242, 236), fade=0.0):
        self.name, self.img, self.x0, self.y0, self.w, self.h, self.rot, self.border, self.paper, self.fade = name, img.astype(np.float64), x0, y0, w, h, rot, border, np.array(paper, float), fade
        self.cx, self.cy = x0 + w / 2, y0 + h / 2

    def local(self, X, Y):
        c, s = math.cos(math.radians(-self.rot)), math.sin(math.radians(-self.rot))
        return self.cx + (X - self.cx) * c - (Y - self.cy) * s - self.x0, self.cy + (X - self.cx) * s + (Y - self.cy) * c - self.y0

    def inside(self, X, Y):
        lx, ly = self.local(X, Y)
        return (lx >= 0) & (lx <= self.w) & (ly >= 0) & (ly <= self.h)

    def color(self, X, Y):
        """the print's colour at the plane's points (its picture, its border); call where inside()"""
        lx, ly = self.local(X, Y)
        b = self.border
        ih, iw = self.img.shape[:2]
        u = (lx - b) / (self.w - 2 * b) * iw - 0.5
        v = (ly - b) / (self.h - 2 * b) * ih - 0.5
        out = np.stack([map_coordinates(self.img[..., k], [np.clip(v, 0, ih - 1), np.clip(u, 0, iw - 1)], order=1) for k in range(3)], -1)
        if self.fade:
            # an old print: its contrast gone towards a warm middle, a yellowed cast
            out = out * (1 - self.fade) + self.fade * np.array([196.0, 172.0, 128.0])
        pic = (lx >= b) & (lx <= self.w - b) & (ly >= b) & (ly <= self.h - b)
        return np.where(pic[..., None], out, self.paper)

    def corners(self, at=None, scale=None):
        pts = [(self.x0, self.y0), (self.x0 + self.w, self.y0), (self.x0 + self.w, self.y0 + self.h), (self.x0, self.y0 + self.h)]
        c, s = math.cos(math.radians(self.rot)), math.sin(math.radians(self.rot))
        out = []
        for x, y in pts:
            X, Y = self.cx + (x - self.cx) * c - (y - self.cy) * s, self.cy + (x - self.cx) * s + (y - self.cy) * c
            u, v = at(X, Y) if at else (X * scale, Y * scale)
            out += [round(float(u), 3), round(float(v), 3)]
        return out


def wood(X, Y, base=(118, 78, 48), k=1.0):
    grain = 12 * np.sin(Y * 0.8 + 3 * np.sin(X * 0.04)) + 6 * np.sin(X * 0.29) + 4 * np.sin(Y * 0.21 + X * 0.06)
    return np.stack([base[0] + grain * k, base[1] + grain * 0.7 * k, base[2] + grain * 0.4 * k], -1)


# ---------------------------------------------------------------- one print, four shots, the glare moving
LAMP = np.array([80.0, -60.0, -900.0])        # a ceiling lamp above the table (the plane's front faces −z)
WINDOW = np.array([-900.0, 400.0, -500.0])    # a window to one side


def angle_to(Q, C, L):
    """the angle (radians) between the view ray mirrored at the print's points Q and the way to the light L"""
    rx, ry, rz = Q[0] - C[0], Q[1] - C[1], np.full_like(Q[0], C[2])      # the ray C → Q mirrored in z = 0
    vx, vy, vz = L[0] - Q[0], L[1] - Q[1], np.full_like(Q[0], L[2])
    dot = (rx * vx + ry * vy + rz * vz) / np.sqrt(rx * rx + ry * ry + rz * rz) / np.sqrt(vx * vx + vy * vy + vz * vz)
    return np.arccos(np.clip(dot, -1, 1))


def mirror_point(C, L):
    """where the print shows the light L to a camera at C (the plane z = 0)"""
    Lm = np.array([L[0], L[1], -L[2]])
    t = -C[2] / (Lm[2] - C[2])
    return C + t * (Lm - C)


def light(X, Y):
    """the room's light on the table: brighter towards the lamp"""
    return 1.0 - 0.00045 * np.hypot(X - 60, Y - 20)


SHOTS = [  # where the lamp shows on the print (mm), the camera's height, roll, where it looks, exposure, white balance
    dict(glare=(42.0, 32.0), height=195, roll=1.5, look=(76, 52), exposure=1.00, wb=(1.00, 1.00, 1.00)),
    dict(glare=(112.0, 70.0), height=205, roll=-3.0, look=(73, 48), exposure=0.94, wb=(1.04, 1.00, 0.95)),
    dict(glare=(118.0, 24.0), height=188, roll=4.0, look=(78, 50), exposure=1.05, wb=(0.97, 1.00, 1.05)),
    dict(glare=(34.0, 78.0), height=210, roll=-1.0, look=(75, 47), exposure=0.98, wb=(1.02, 1.01, 0.98)),
]


def shot_camera(s):
    """the camera that shows the lamp at s['glare'] on the print from s['height'] mm: P = C + t (L' − C), t = h / (h + |L_z|)"""
    h = s['height']
    t = h / (h - LAMP[2])
    cx = (s['glare'][0] - t * LAMP[0]) / (1 - t)
    cy = (s['glare'][1] - t * LAMP[1]) / (1 - t)
    return look_at((cx, cy, -h), s['look'], s['roll'])
GLARE_PRINT = dict(x0=0.0, y0=0.0, w=150.0, h=100.0)


def glare_scene(chelsea):
    pr = Print('chelsea', chelsea, **GLARE_PRINT)
    info = []
    for i, s in enumerate(SHOTS):
        at, back, C = shot_camera(s)
        gain = s['exposure'] * np.array(s['wb'])

        def color(X, Y, C=C, gain=gain):
            out = wood(X, Y, (104, 70, 44)) * light(X, Y)[..., None] * 0.9
            ins = pr.inside(X, Y)
            Q = (X, Y)
            lamp = 255 * np.exp(-(angle_to(Q, C, LAMP) / math.radians(4.2)) ** 2)
            sheen = 46 * np.exp(-(angle_to(Q, C, WINDOW) / math.radians(16)) ** 2)
            p = pr.color(X, Y) * light(X, Y)[..., None]
            p = p + (lamp + sheen)[..., None] * np.array([1.0, 0.985, 0.95])
            out = np.where(ins[..., None], p, out)
            return out * gain

        path = os.path.join(OUT, f'glare-{i + 1}.jpg')
        photo(render(back, color), path)
        P = mirror_point(C, LAMP)
        u, v = at(P[0], P[1])
        info.append({'file': f'glare-{i + 1}.jpg', 'corners': pr.corners(at), 'lampMm': [round(float(P[0]), 2), round(float(P[1]), 2)],
                     'lampPx': [round(float(u), 2), round(float(v), 2)], 'exposure': s['exposure'], 'wb': list(s['wb'])})
        print(path, os.path.getsize(path), 'bytes; the lamp at', info[-1]['lampMm'], 'mm', file=sys.stderr)
    # the truth: the print as the first shot's camera sees it, straight, with no reflection — and each shot's glare on that frame
    TW, TH = 900, 600
    ys, xs = np.mgrid[0:TH, 0:TW].astype(np.float64)
    X, Y = (xs + 0.5) / TW * pr.w + pr.x0, (ys + 0.5) / TH * pr.h + pr.y0
    s0 = SHOTS[0]
    truth = pr.color(X, Y) * light(X, Y)[..., None] * s0['exposure'] * np.array(s0['wb'])
    Image.fromarray(np.clip(truth + 0.5, 0, 255).astype(np.uint8)).save(os.path.join(OUT, 'glare-truth.jpg'), quality=95)
    masks = []
    for i, s in enumerate(SHOTS):
        _, _, C = shot_camera(s)
        g = 255 * np.exp(-(angle_to((X, Y), C, LAMP) / math.radians(4.2)) ** 2)
        masks.append(g > 24)
        info[i]['glareShare'] = round(float(masks[-1].mean()), 4)
    every = np.logical_and.reduce(masks)
    first = masks[0]
    return {'print': 'chelsea', 'mm': [pr.w, pr.h], 'truth': 'glare-truth.jpg', 'truthSize': [TW, TH],
            'note': 'glare: where the lamp adds more than 24 levels; everyGlare: the share of the print that shines in every shot',
            'everyGlare': round(float(every.mean()), 5), 'shots': info,
            'firstGlareBox': [int(xs[first].min()), int(ys[first].min()), int(xs[first].max()) + 1, int(ys[first].max()) + 1] if first.any() else None}


# ---------------------------------------------------------------- several prints in one picture
def table_scene(pics):
    prints = [
        Print('astronaut', pics['astronaut'], 18.0, 20.0, 89.0, 89.0, rot=-6.0, border=5.0),
        Print('chelsea', pics['chelsea'], 135.0, 12.0, 152.0, 102.0, rot=4.0),
        Print('coffee', pics['coffee'], 20.0, 140.0, 127.0, 89.0, rot=3.0),
        Print('rocket', pics['rocket'], 170.0, 150.0, 140.0, 93.0, rot=-5.0),
    ]
    at, back, _ = camera(yaw=-6, pitch=16, roll=3, dist=390, cx=165, cy=128)

    def color(X, Y):
        out = wood(X, Y, (62, 40, 28), 0.6) * light(X - 100, Y - 100)[..., None]
        for p in prints:
            out = np.where(p.inside(X, Y)[..., None], p.color(X, Y) * light(X - 100, Y - 100)[..., None], out)
        return out

    photo(render(back, color), os.path.join(OUT, 'table.jpg'))
    return {'file': 'table.jpg', 'prints': [{'name': p.name, 'corners': p.corners(at), 'mm': [p.w, p.h], 'border': p.border, 'rot': p.rot} for p in prints]}


def album_scene(pics):
    prints = [
        Print('rocket', pics['rocket'], 22.0, 25.0, 127.0, 89.0, rot=-2.5, border=6.0, paper=(238, 231, 212)),
        Print('chelsea', pics['chelsea'], 165.0, 30.0, 102.0, 76.0, rot=3.5, border=5.0, paper=(240, 233, 216)),
        Print('coffee', pics['coffee'], 60.0, 150.0, 140.0, 95.0, rot=1.5, border=6.0, paper=(236, 228, 206), fade=0.55),
    ]
    first = prints[0]
    at, back, _ = camera(yaw=4, pitch=-10, roll=-2, dist=400, cx=146, cy=122)

    def color(X, Y):
        tex = 3.0 * np.sin(X * 1.7 + 2 * np.sin(Y * 0.9)) * np.sin(Y * 1.3)
        out = np.stack([24 + tex, 23 + tex, 26 + tex], -1) * light(X - 120, Y - 100)[..., None]
        for p in prints:
            out = np.where(p.inside(X, Y)[..., None], p.color(X, Y) * light(X - 120, Y - 100)[..., None], out)
        # black photo corners over the first print's corners: triangles of 14 mm legs, a pocket a corner
        lx, ly = first.local(X, Y)
        leg = 14.0
        mount = np.zeros_like(X, dtype=bool)
        for ax, ay, sx, sy in [(0, 0, 1, 1), (first.w, 0, -1, 1), (first.w, first.h, -1, -1), (0, first.h, 1, -1)]:
            dx, dy = (lx - ax) * sx, (ly - ay) * sy
            mount |= (dx >= -1.5) & (dy >= -1.5) & (dx + dy <= leg)
        return np.where(mount[..., None], np.stack([np.full_like(X, 16.0), np.full_like(X, 15.0), np.full_like(X, 18.0)], -1), out)

    photo(render(back, color), os.path.join(OUT, 'album.jpg'))
    return {'file': 'album.jpg', 'prints': [{'name': p.name, 'corners': p.corners(at), 'mm': [p.w, p.h], 'border': p.border, 'rot': p.rot, 'fade': p.fade} for p in prints],
            'note': 'the first print is held by black photo corners (14 mm legs) over its four corners; the last is faded'}


def flatbed_scene(pics):
    dpi = 150
    k = dpi / 25.4
    FW, FH = int(round(210 * k)), int(round(297 * k))
    prints = [
        Print('rocket', pics['rocket'], 12.0, 12.0, 152.0, 102.0, rot=1.8),
        Print('chelsea', pics['chelsea'], 30.0, 124.0, 152.0, 102.0, rot=-2.2),
        Print('astronaut', pics['astronaut'], 132.0, 234.0, 58.0, 58.0, rot=1.0),
    ]
    ys, xs = np.mgrid[0:FH, 0:FW].astype(np.float64)
    acc = np.zeros((FH, FW, 3))
    for sy in range(2):
        for sx in range(2):
            X, Y = (xs + (sx + 0.5) / 2) / k, (ys + (sy + 0.5) / 2) / k
            lid = 243 - 4 * np.sin(X * 0.05) * np.sin(Y * 0.04) - 0.01 * Y
            out = np.stack([lid, lid - 1, lid - 3], -1)
            for p in prints:
                # the print's thickness: a thin shadow below its lower edge (the scanner's lamp lights it from above)
                lx, ly = p.local(X, Y)
                shadow = (lx >= 0) & (lx <= p.w) & (ly > p.h) & (ly < p.h + 0.4)
                out = np.where(shadow[..., None], out * 0.72, out)
            for p in prints:
                out = np.where(p.inside(X, Y)[..., None], p.color(X, Y), out)
            acc += out
    photo(acc / 4, os.path.join(OUT, 'flatbed.jpg'), blur=0.45, noise=1.4, quality=90, w=FW, h=FH)
    return {'file': 'flatbed.jpg', 'dpi': dpi, 'size': [FW, FH], 'prints': [{'name': p.name, 'corners': p.corners(scale=k), 'mm': [p.w, p.h], 'rot': p.rot} for p in prints]}


def main():
    os.makedirs(OUT, exist_ok=True)
    pics = {n: getattr(data, n)() for n in ['astronaut', 'chelsea', 'coffee', 'rocket']}
    truth = {'note': 'made by scripts/make-album-photos.py: corners TL, TR, BR, BL of each print as it stands, in the photo’s pixels; sizes in mm',
             'width': W, 'height': H, 'glare': glare_scene(pics['chelsea']), 'table': table_scene(pics), 'album': album_scene(pics), 'flatbed': flatbed_scene(pics)}
    for key in ['table', 'album']:
        for p in truth[key]['prints']:
            c = p['corners']
            for i in range(4):
                assert 20 < c[2 * i] < W - 20 and 20 < c[2 * i + 1] < H - 20, f'{key}: a corner out of the picture: {p}'
    for s in truth['glare']['shots']:
        c = s['corners']
        for i in range(4):
            assert 20 < c[2 * i] < W - 20 and 20 < c[2 * i + 1] < H - 20, f'glare: a corner out of the picture: {s}'
    with open(os.path.join(OUT, 'truth.json'), 'w') as f:
        json.dump(truth, f, indent=1, ensure_ascii=False)
        f.write('\n')
    print('the share of the print that shines in every shot:', truth['glare']['everyGlare'], file=sys.stderr)


if __name__ == '__main__':
    main()
