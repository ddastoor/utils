#!/usr/bin/env python3
"""Test videos of Best Shot from a Video (tests/fixtures/bestshot/), made here — no network — from the astronaut's portrait
(tests/fixtures/images/astronaut.png, NASA, public domain): its eyes painted shut and its smile painted neutral where a frame needs it
(MediaPipe's Face Landmarker then reads eyeBlink 0.6 and mouthSmile 0.1 — open and smiling read 0.03 and 0.9; only the painted parts
softened, so that the rest of a face stays as sharp as the photo), whole frames blurred where the camera "shook". Encoded by the native FFmpeg (libx264). truth.json says what each second of each video holds.

- group.mp4   960 × 540, 10 fps, 8 s, two faces: 0 s shaken · 1 s A's eyes shut · 2 s both open, smiling (the best) · 3 s B's eyes shut ·
              4 s both open, neutral · 5 s soft · 6 s A gone (one face) · 7 s both eyes shut. The scene pans 2 px a frame.
- portrait.mp4  stored 960 × 540 with a display rotation of 90° (a phone held upright): shown 540 × 960; one face: 0 – 2 s eyes shut,
              2 – 3 s open and sharp (the best), 3 – 4 s shaken.
- scene.mp4   960 × 540, 10 fps, 4 s, no face: a checkered card on a gradient, sharp only from 1.5 s to 2.5 s.

Every frame carries its number at the bottom right (truth.json's `counter`: where, as the picture is shown): seven blocks of 16 px, bit 0
first, black 0 and white 1, on a grey frame — drawn after the blur, so that the test can read which frame a saved photo is, and that it
stands upright.

    python3 scripts/make-bestshot-videos.py      (needs Pillow and ffmpeg)
"""
import json, os, subprocess, tempfile
from PIL import Image, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
OUT = os.path.join(ROOT, 'tests', 'fixtures', 'bestshot')
SRC = Image.open(os.path.join(ROOT, 'tests', 'fixtures', 'images', 'astronaut.png')).convert('RGB')


def softened(im, painted, boxes, r):
    """the painted picture blurred a little (no hard painted edges) — inside the painted boxes only, so that the rest of the face stays
    exactly as sharp as the photo"""
    mask = Image.new('L', im.size, 0); md = ImageDraw.Draw(mask)
    for (x0, y0, x1, y1) in boxes:
        md.ellipse([x0 - 3, y0 - 3, x1 + 3, y1 + 3], fill=255)
    return Image.composite(painted.filter(ImageFilter.GaussianBlur(r)), im, mask.filter(ImageFilter.GaussianBlur(1.5)))


def shut(im):
    """the portrait's eyes painted shut (lids the colour of the skin below them, a dark lash line)"""
    out = im.copy(); d = ImageDraw.Draw(out)
    eyes = [(192, 95, 217, 108, 204, 112), (233, 98, 258, 111, 246, 116)]
    for (x0, y0, x1, y1, cx, cy) in eyes:
        skin = out.getpixel((cx, cy + 4))
        d.ellipse([x0, y0, x1, y1], fill=tuple(int(c * 0.85) for c in skin))
        d.line([x0 + 1, (y0 + y1) // 2 + 2, x1 - 1, (y0 + y1) // 2 + 2], fill=(60, 40, 35), width=1)
    return softened(im, out, [e[:4] for e in eyes], 0.6)


def neutral(im):
    """the smile painted over: skin, and a closed straight mouth"""
    out = im.copy(); d = ImageDraw.Draw(out)
    skin = tuple((a + b) // 2 for a, b in zip(out.getpixel((224, 165)), out.getpixel((200, 150))))
    d.ellipse([196, 132, 252, 160], fill=skin)
    d.line([208, 146, 240, 146], fill=(150, 85, 80), width=3)
    return softened(im, out, [(196, 132, 252, 160)], 0.7)


def ground(w, h, a=(70, 100, 140), b=(200, 185, 160)):
    g = Image.new('RGB', (w, h)); px = g.load()
    for y in range(h):
        for x in range(w):
            t = (x / w + y / h) / 2
            px[x, y] = tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))
    d = ImageDraw.Draw(g)
    for k in range(0, w, 48):                      # a striped wall: detail the whole frame's sharpness can see
        d.line([k, 0, k, h], fill=tuple(int(c * 0.9) for c in a), width=2)
    return g


BLOCK, BITS = 16, 7


def counter(im, i, x0, y0):
    """the frame's number as BITS blocks of BLOCK px (bit 0 first): black 0, white 1, on a grey frame"""
    d = ImageDraw.Draw(im)
    d.rectangle([x0 - 4, y0 - 4, x0 + BITS * BLOCK + 3, y0 + BLOCK + 3], fill=(128, 128, 128))
    for k in range(BITS):
        d.rectangle([x0 + k * BLOCK, y0, x0 + (k + 1) * BLOCK - 1, y0 + BLOCK - 1], fill=(245, 245, 245) if (i >> k) & 1 else (15, 15, 15))
    return im


def encode(frames, name, fps, rotate=0):
    with tempfile.TemporaryDirectory() as tmp:
        for i, f in enumerate(frames):
            f.save(os.path.join(tmp, f'{i:04d}.png'))
        cmd = ['ffmpeg', '-v', 'error', '-y']
        if rotate:   # the frames stored as they are, the display matrix saying "turn me `rotate`° clockwise" (FFmpeg counts counter-clockwise)
            cmd += ['-display_rotation', str(-rotate), '-noautorotate']
        cmd += ['-framerate', str(fps), '-i', os.path.join(tmp, '%04d.png'), '-c:v', 'libx264', '-preset', 'slow', '-crf', '24',
                '-pix_fmt', 'yuv420p', '-movflags', '+faststart', os.path.join(OUT, name)]
        subprocess.run(cmd, check=True)


def group():
    W, H, fps = 960, 540, 10
    bg = ground(W + 200, H)
    open_, a_shut, neut = SRC.resize((420, 420), Image.LANCZOS), shut(SRC).resize((420, 420), Image.LANCZOS), neutral(SRC).resize((420, 420), Image.LANCZOS)
    both_shut_neut = shut(neutral(SRC)).resize((420, 420), Image.LANCZOS)
    seg = ['shaken', 'A shut', 'best', 'B shut', 'neutral', 'soft', 'A gone', 'both shut']
    frames = []
    for i in range(8 * fps):
        s = seg[i // fps]
        f = bg.crop((i * 2, 0, i * 2 + W, H))
        A = a_shut if s in ('A shut', 'both shut') else neut if s == 'neutral' else open_
        B = a_shut if s in ('B shut', 'both shut') else neut if s == 'neutral' else open_
        if s != 'A gone':
            f.paste(A, (40, 60))
        f.paste(B, (500, 60))
        if s == 'shaken':
            f = f.filter(ImageFilter.BoxBlur(4))
        elif s == 'soft':
            f = f.filter(ImageFilter.GaussianBlur(1.6))
        frames.append(counter(f, i, 820, 500))
    encode(frames, 'group.mp4', fps)
    return {'fps': fps, 'width': W, 'height': H, 'seconds': seg, 'faces': [{'x': 40, 'y': 60, 'w': 420, 'h': 420}, {'x': 500, 'y': 60, 'w': 420, 'h': 420}],
            'counter': {'x': 820, 'y': 500, 'block': BLOCK, 'bits': BITS}}


def portrait():
    W, H, fps = 540, 960, 10                         # as shown; stored turned a quarter
    bg = ground(W, H + 100, (90, 120, 90), (210, 200, 170))
    p, ps = SRC.resize((480, 480), Image.LANCZOS), shut(SRC).resize((480, 480), Image.LANCZOS)
    seg = ['shut', 'shut', 'best', 'shaken']
    frames = []
    for i in range(4 * fps):
        s = seg[i // fps]
        f = bg.crop((0, i * 2, W, i * 2 + H))
        f.paste(ps if s == 'shut' else p, (30, 200))
        if s == 'shaken':
            f = f.filter(ImageFilter.BoxBlur(4))
        counter(f, i, 400, 920)
        frames.append(f.transpose(Image.ROTATE_90))  # stored as a phone's sensor gives it (landscape), shown turned upright
    encode(frames, 'portrait.mp4', fps, rotate=90)
    return {'fps': fps, 'width': W, 'height': H, 'seconds': seg, 'counter': {'x': 400, 'y': 920, 'block': BLOCK, 'bits': BITS}}


def scene():
    W, H, fps = 960, 540, 10
    bg = ground(W, H, (120, 140, 90), (220, 225, 200))
    d = ImageDraw.Draw(bg)
    for y in range(160, 380, 20):
        for x in range(380, 600, 20):
            d.rectangle([x, y, x + 19, y + 19], fill=(20, 20, 20) if ((x - 380) // 20 + (y - 160) // 20) % 2 == 0 else (240, 240, 240))
    frames = []
    for i in range(4 * fps):
        t = i / fps
        f = bg.copy() if 1.5 <= t < 2.5 else bg.filter(ImageFilter.GaussianBlur(2.5 if (t < 1 or t >= 3) else 1.2))
        frames.append(counter(f, i, 820, 500))
    encode(frames, 'scene.mp4', fps)
    return {'fps': fps, 'width': W, 'height': H, 'sharp': [1.5, 2.5], 'counter': {'x': 820, 'y': 500, 'block': BLOCK, 'bits': BITS}}


def main():
    os.makedirs(OUT, exist_ok=True)
    truth = {'group.mp4': group(), 'portrait.mp4': portrait(), 'scene.mp4': scene()}
    with open(os.path.join(OUT, 'truth.json'), 'w') as f:
        json.dump(truth, f, indent=1); f.write('\n')
    for n in sorted(os.listdir(OUT)):
        print(n, os.path.getsize(os.path.join(OUT, n)))


if __name__ == '__main__':
    main()
