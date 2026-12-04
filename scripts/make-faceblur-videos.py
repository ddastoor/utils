#!/usr/bin/env python3
"""Test videos of Video Face Blur (tests/fixtures/faceblur/), made here — no network — from the astronaut's portrait
(tests/fixtures/images/astronaut.png, NASA, public domain): copies of it, one mirrored and tinted (another "person"), moving across a still
textured scene on known paths. Encoded by the native FFmpeg (libx264). truth.json gives, for every frame, each face's box — the portrait's
face (the copy's box shrunk to where the face is in the portrait: its fringe to its chin, cheek to cheek) — so that the suite can check
that every face — the oval inscribed in its box, as far as it is in the frame — is covered in every frame — and each person's whole
picture's box (`people`: what moves), so that it can check that the still scene round them kept every detail.

- walk.mp4     960 × 540, 25 fps, 6 s, on a still scene: A walks from the left to the right (its face 150 px, growing to 190 px);
               B stands at the right and walks out of the frame from 3.5 s (gone at 4.6 s); C, small (a face of 56 px), comes in at
               the top left at 2 s and stays. The frame's number at its bottom right (eight blocks, bit 0 first, white 1 — as the Best
               Shot videos). Sound: a 440 Hz tone in AAC (an MP4 keeps it as it is).
- portrait.mp4 stored 960 × 540 with a display rotation of 90° (a phone held upright): shown 540 × 960, 25 fps, 3 s; one face
               moving down the frame. Sound: a 660 Hz tone in Opus (made AAC for an MP4 that plays everywhere).
- noface.mp4   960 × 540, 25 fps, 2 s: the scene alone.

    python3 scripts/make-faceblur-videos.py      (needs Pillow and ffmpeg)
"""
import json, os, subprocess, tempfile
from PIL import Image, ImageDraw, ImageOps, ImageEnhance

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
OUT = os.path.join(ROOT, 'tests', 'fixtures', 'faceblur')
SRC = Image.open(os.path.join(ROOT, 'tests', 'fixtures', 'images', 'astronaut.png')).convert('RGB')
# the face in the 512 px portrait: its fringe to its chin, cheek to cheek (measured on a grid over the photo: the hair from y 15, the brow at
# 75, the eyes at 103, the chin at 178; the cheeks from x 178 to 282) — the oval inscribed in this box is what a cover must hold
FACE = (165, 35, 295, 180)
BLOCK, BITS = 16, 8


def counter(im, i, x0, y0):
    """the frame's number as BITS blocks of BLOCK px (bit 0 first): black 0, white 1, on a grey frame"""
    d = ImageDraw.Draw(im)
    d.rectangle([x0 - 4, y0 - 4, x0 + BITS * BLOCK + 3, y0 + BLOCK + 3], fill=(128, 128, 128))
    for k in range(BITS):
        d.rectangle([x0 + k * BLOCK, y0, x0 + (k + 1) * BLOCK - 1, y0 + BLOCK - 1], fill=(245, 245, 245) if (i >> k) & 1 else (15, 15, 15))
    return im


def scene(w, h):
    """a still scene with detail everywhere (so that a change shows): a gradient, a brick wall, a few posts"""
    g = Image.new('RGB', (w, h)); px = g.load()
    for y in range(h):
        for x in range(w):
            t = (x / w + y / h) / 2
            px[x, y] = (int(90 + 110 * t), int(110 + 80 * t), int(140 + 40 * t))
    d = ImageDraw.Draw(g)
    for row, y in enumerate(range(0, h, 30)):
        off = 30 if row % 2 else 0
        d.line([0, y, w, y], fill=(70, 70, 80), width=2)
        for x in range(off, w, 60):
            d.line([x, y, x, y + 30], fill=(70, 70, 80), width=2)
    for x in range(40, w, 230):
        d.rectangle([x, h - 160, x + 14, h], fill=(60, 45, 40))
    return g


def person(size, mirrored=False, tint=None):
    """a copy of the portrait `size` px wide, cut to an oval (a head and shoulders on the scene); its face box within it"""
    im = SRC.resize((size, size), Image.LANCZOS)
    if mirrored:
        im = ImageOps.mirror(im)
    if tint:
        im = ImageEnhance.Color(im).enhance(tint[0])
        im = ImageEnhance.Brightness(im).enhance(tint[1])
    mask = Image.new('L', (size, size), 0)
    ImageDraw.Draw(mask).ellipse([size * 0.08, 0, size * 0.92, size], fill=255)
    k = size / 512
    fx0, fy0, fx1, fy1 = FACE
    if mirrored:
        fx0, fx1 = 512 - fx1, 512 - fx0
    return im, mask, (fx0 * k, fy0 * k, (fx1 - fx0) * k, (fy1 - fy0) * k)


def encode(frames, name, fps, rotate=0, tone=None):
    """the frames as H.264; `tone` = (Hz, 'aac' | 'opus'): a sine of that pitch as the sound, as long as the video"""
    with tempfile.TemporaryDirectory() as tmp:
        for i, f in enumerate(frames):
            f.save(os.path.join(tmp, f'{i:04d}.png'))
        cmd = ['ffmpeg', '-v', 'error', '-y']
        if rotate:
            cmd += ['-display_rotation', str(-rotate), '-noautorotate']
        cmd += ['-framerate', str(fps), '-i', os.path.join(tmp, '%04d.png')]
        if tone:
            cmd += ['-f', 'lavfi', '-i', f'sine=frequency={tone[0]}:sample_rate=48000:duration={len(frames) / fps}']
        # BT.709, limited range, and tagged so: a browser and FFmpeg then read the colours alike (an untagged video is BT.601 to FFmpeg and
        # may be BT.709 to a browser — 1.5 levels of green apart)
        cmd += ['-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709',
                '-color_trc', 'bt709', '-color_range', 'tv', '-c:v', 'libx264', '-preset', 'slow', '-crf', '20', '-g', '25']
        if tone:
            cmd += ['-c:a', 'aac', '-b:a', '96k'] if tone[1] == 'aac' else ['-c:a', 'libopus', '-b:a', '64k']
        cmd += ['-movflags', '+faststart', os.path.join(OUT, name)]
        subprocess.run(cmd, check=True)


def paste(f, who, x, y, people=None, key=None):
    """a person pasted at x, y; its face's box (and, into `people`, the whole picture's box: what moves)"""
    im, mask, (fx, fy, fw, fh) = who
    f.paste(im, (int(round(x)), int(round(y))), mask)
    if people is not None:
        people[key] = [int(round(x)), int(round(y)), im.width, im.height]
    return [round(x + fx, 1), round(y + fy, 1), round(fw, 1), round(fh, 1)]


def walk():
    W, H, fps, n = 960, 540, 25, 150
    bg = scene(W, H)
    frames, boxes, people = [], [], []
    for i in range(n):
        t = i / fps
        f = bg.copy(); fb = {}; pb = {}
        # C: small, top left, from 2 s
        if t >= 2:
            fb['C'] = paste(f, person(130, tint=(0.6, 1.1)), 70, 40, pb, 'C')
        # B: stands at the right, walks out from 3.5 s
        bx = 640 if t < 3.5 else 640 + (t - 3.5) * 300
        if bx < W:
            fb['B'] = paste(f, person(300, mirrored=True, tint=(1.3, 0.9)), bx, 170, pb, 'B')
        # A: walks left to right, nearer the camera as it goes (its portrait 330 → 420 px)
        s = int(330 + 90 * t / 6)
        fb['A'] = paste(f, person(s), -40 + t * 95, 150 - (s - 330) * 0.5, pb, 'A')
        # a face cut by the frame's edge keeps its whole box (the part in the frame is what counts); one with under 8 px in it is gone
        for k, (x, y, w, h) in list(fb.items()):
            if min(W, x + w) - max(0, x) < 8 or min(H, y + h) - max(0, y) < 8:
                del fb[k]
        frames.append(counter(f, i, 800, 510))
        boxes.append(fb); people.append(pb)
    encode(frames, 'walk.mp4', fps, tone=(440, 'aac'))
    return {'fps': fps, 'width': W, 'height': H, 'frames': n, 'boxes': boxes, 'people': people, 'counter': {'x': 800, 'y': 510, 'block': BLOCK, 'bits': BITS}}


def portrait():
    W, H, fps, n = 540, 960, 25, 75                 # as shown; stored turned a quarter
    bg = scene(W, H)
    frames, boxes, people = [], [], []
    who = person(360)
    for i in range(n):
        t = i / fps
        f = bg.copy(); pb = {}
        b = paste(f, who, 90, 120 + t * 120, pb, 'A')
        counter(f, i, 380, 930)
        frames.append(f.transpose(Image.ROTATE_90))  # stored as a phone's sensor gives it (landscape), shown turned upright
        boxes.append({'A': b}); people.append(pb)
    encode(frames, 'portrait.mp4', fps, rotate=90, tone=(660, 'opus'))
    return {'fps': fps, 'width': W, 'height': H, 'frames': n, 'boxes': boxes, 'people': people, 'counter': {'x': 380, 'y': 930, 'block': BLOCK, 'bits': BITS}}


def noface():
    W, H, fps, n = 960, 540, 25, 50
    bg = scene(W, H)
    encode([counter(bg.copy(), i, 800, 510) for i in range(n)], 'noface.mp4', fps)
    return {'fps': fps, 'width': W, 'height': H, 'frames': n, 'counter': {'x': 800, 'y': 510, 'block': BLOCK, 'bits': BITS}}


def main():
    os.makedirs(OUT, exist_ok=True)
    truth = {'walk.mp4': walk(), 'portrait.mp4': portrait(), 'noface.mp4': noface()}
    with open(os.path.join(OUT, 'truth.json'), 'w') as f:
        json.dump(truth, f, separators=(',', ':')); f.write('\n')
    for name in sorted(os.listdir(OUT)):
        print(name, os.path.getsize(os.path.join(OUT, name)))


if __name__ == '__main__':
    main()
