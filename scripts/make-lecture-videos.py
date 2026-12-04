#!/usr/bin/env python3
"""Test videos of Lecture Video → Slides (tests/fixtures/lecture/), made here — no network: slides drawn by Pillow in Noto Sans (the
site's font, node_modules/@expo-google-fonts/noto-sans, OFL), a speaker in a corner — the astronaut's portrait (tests/fixtures/
images/astronaut.png, NASA, public domain) moving a little every frame —, a mouse pointer, a cross-fade. Encoded by the native FFmpeg
(libx264, BT.709 and tagged so, a key frame every 5 s, crf 28 — a screen recording's blocks). truth.json says when each slide is shown
and what it says; slides/<id>.png is each slide as drawn (640 px wide, in its video's shape), so that the suites can tell which slide a
picture shows.

- lecture.mp4  1280 × 720, 10 fps, 70 s, a 440 Hz tone (AAC): S1 the title; S2 a build — its bullets come one at a time (S2a, S2b,
               S2c); S3 a diagram, reached by a 0.6-s cross-fade; S4 with a mouse pointer moving over it; S5 a summary; S3 shown again;
               S6 questions. The speaker (256 × 144) in the bottom right corner all through.
- sidecam.mp4  1280 × 720, 10 fps, 24 s: a meeting's layout — the slides 960 × 540 on the left, the speaker in a band 320 px wide on
               the right, black bars above and below (90 px); slides T1, T2, T3. The speaker moves only now and then (1.5 s in every 5 —
               still the rest of the time, with a webcam's grain).
- cutaway.mp4  1280 × 720, 10 fps, 30 s: 4 : 3 slides in a dark theme between black bars at the sides (160 px), and the camera cutting
               away to the speaker full frame from 8 to 18 s: D1, the camera, D1 again, D2.
- talking.mp4  1280 × 720, 10 fps, 8 s: the speaker alone, full frame — no slides.

    python3 scripts/make-lecture-videos.py      (needs Pillow, NumPy and ffmpeg)
"""
import json, math, os, subprocess, tempfile
import numpy as np
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
OUT = os.path.join(ROOT, 'tests', 'fixtures', 'lecture')
FONTS = os.path.join(ROOT, 'node_modules', '@expo-google-fonts', 'noto-sans')
SRC = Image.open(os.path.join(ROOT, 'tests', 'fixtures', 'images', 'astronaut.png')).convert('RGB')
REG = os.path.join(FONTS, '400Regular', 'NotoSans_400Regular.ttf')
BOLD = os.path.join(FONTS, '700Bold', 'NotoSans_700Bold.ttf')

# the slides: a title and lines; a bullet line starts with "• "
SLIDES = {
    'S1': ('Introduction to Photosynthesis', ['Biology 101 · Lecture 3', 'Dr. Anita Rao']),
    'S2a': ('What a plant needs', ['• Light from the sun']),
    'S2b': ('What a plant needs', ['• Light from the sun', '• Water from the roots']),
    'S2c': ('What a plant needs', ['• Light from the sun', '• Water from the roots', '• Carbon dioxide from the air']),
    'S3': ('The light reactions', ['• Chlorophyll absorbs light', '• Water is split; oxygen is released']),
    'S4': ('The Calvin cycle', ['• Carbon dioxide is fixed by RuBisCO', '• Sugars are built from the carbon', '• It runs in the stroma']),
    'S5': ('Summary', ['• Light reactions make ATP and NADPH', '• The Calvin cycle makes sugar', '• Oxygen is a by-product',
                       '• Read chapter 8 for Thursday']),
    'S6': ('Questions?', ['Office hours: Thursday 3 pm, Room 204', 'anita.rao@example.edu']),
    'T1': ('Quarterly review', ['Sales grew 12 percent', 'Two new offices opened']),
    'T2': ('Next quarter', ['• Hire four engineers', '• Launch the mobile app']),
    'T3': ('Thank you', ['Questions to the team channel']),
    'D1': ('Plate tectonics', ['• The crust is broken into plates', '• Plates move a few centimetres a year']),
    'D2': ('Earthquakes', ['• Stress builds up along faults', '• Its sudden release shakes the ground']),
}
# lecture.mp4: (slide, start, end); S3 shown twice
LECTURE = [('S1', 0, 8), ('S2a', 8, 12), ('S2b', 12, 16), ('S2c', 16, 22), ('S3', 22, 32), ('S4', 32, 44), ('S5', 44, 56), ('S3', 56, 62),
           ('S6', 62, 70)]
SIDECAM = [('T1', 0, 8), ('T2', 8, 16), ('T3', 16, 24)]
CUTAWAY = [('D1', 0, 8), (None, 8, 18), ('D1', 18, 22), ('D2', 22, 30)]
DARK = {'D1', 'D2'}


def slide(sid, w, h):
    """a slide drawn at w × h: white, a blue band at the top with the title, the lines below; S3 a diagram"""
    title, lines = SLIDES[sid]
    k = w / 1280
    dark = sid in DARK      # a dark theme: light text on deep blue
    im = Image.new('RGB', (w, h), (18, 32, 64) if dark else (255, 255, 255))
    d = ImageDraw.Draw(im)
    d.rectangle([0, 0, w, int(118 * k)], fill=(240, 170, 40) if dark else (28, 64, 140))
    d.text((int(60 * k), int(26 * k)), title, font=ImageFont.truetype(BOLD, int(54 * k)), fill=(18, 32, 64) if dark else (255, 255, 255))
    f = ImageFont.truetype(REG, int(40 * k))
    for i, line in enumerate(lines):
        d.text((int(70 * k), int((170 + i * 70) * k)), line, font=f, fill=(235, 238, 245) if dark else (25, 25, 30))
    if sid == 'S1':
        d.rectangle([int(60 * k), int(600 * k), int(700 * k), int(608 * k)], fill=(28, 64, 140))
    if sid == 'S3':   # the sun → a leaf, "chloroplast"
        d.ellipse([int(140 * k), int(360 * k), int(280 * k), int(500 * k)], fill=(250, 200, 40), outline=(200, 140, 0), width=max(1, int(4 * k)))
        d.line([int(300 * k), int(430 * k), int(520 * k), int(430 * k)], fill=(40, 40, 40), width=max(1, int(8 * k)))
        d.polygon([(int(520 * k), int(400 * k)), (int(570 * k), int(430 * k)), (int(520 * k), int(460 * k))], fill=(40, 40, 40))
        d.polygon([(int(600 * k), int(430 * k)), (int(720 * k), int(350 * k)), (int(860 * k), int(380 * k)), (int(900 * k), int(430 * k)),
                   (int(860 * k), int(480 * k)), (int(720 * k), int(510 * k))], fill=(60, 160, 70), outline=(30, 100, 40))
        d.text((int(640 * k), int(530 * k)), 'chloroplast', font=ImageFont.truetype(REG, int(32 * k)), fill=(30, 100, 40))
    return im


def speaker(w, h, t, grain=0):
    """the speaker's picture at t: the portrait's head and shoulders, moving a little and breathing, its light flickering; `grain`: a
    webcam's noise (its standard deviation in levels, the same every run)"""
    s = 1.0 + 0.04 * math.sin(t * 1.7)
    cw, ch = int(360 / s), int(360 * h / w / s)
    cx = 256 + 18 * math.sin(t * 2.3) + 6 * math.sin(t * 7.1)
    cy = 200 + 10 * math.cos(t * 1.9)
    im = SRC.crop((int(cx - cw / 2), int(cy - ch / 2), int(cx + cw / 2), int(cy + ch / 2))).resize((w, h), Image.LANCZOS)
    v = 1.0 + 0.05 * math.sin(t * 5.3)
    im = im.point(lambda p: max(0, min(255, int(p * v))))
    if grain:
        q = np.random.default_rng(int(t * 1000)).normal(0, grain, (h, w, 1))
        im = Image.fromarray(np.clip(np.asarray(im, dtype=np.float32) + q, 0, 255).astype(np.uint8))
    return im


def now_and_then(t):
    """the speaker's own clock for one who moves 1.5 s in every 5 and is still between: it runs only while they move"""
    return math.floor(t / 5) * 1.5 + min(t % 5, 1.5)


ARROW = [(0, 0), (0, 34), (9, 26), (16, 41), (22, 38), (15, 24), (27, 24)]


def pointer(f, x, y):
    d = ImageDraw.Draw(f)
    pts = [(x + a, y + b) for a, b in ARROW]
    d.polygon(pts, fill=(10, 10, 10), outline=(255, 255, 255))


def encode(frames, name, fps, tone=None):
    with tempfile.TemporaryDirectory() as tmp:
        for i, f in enumerate(frames):
            f.save(os.path.join(tmp, f'{i:05d}.png'))
        cmd = ['ffmpeg', '-v', 'error', '-y', '-framerate', str(fps), '-i', os.path.join(tmp, '%05d.png')]
        if tone:
            cmd += ['-f', 'lavfi', '-i', f'sine=frequency={tone}:sample_rate=48000:duration={len(frames) / fps}']
        cmd += ['-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709',
                '-color_trc', 'bt709', '-color_range', 'tv', '-c:v', 'libx264', '-preset', 'medium', '-crf', '28', '-g', str(fps * 5)]
        if tone:
            cmd += ['-c:a', 'aac', '-b:a', '64k']
        cmd += ['-movflags', '+faststart', os.path.join(OUT, name)]
        subprocess.run(cmd, check=True)


def lecture():
    W, H, fps, n = 1280, 720, 10, 700
    pip = (1000, 552, 256, 144)
    drawn = {sid: slide(sid, W, H) for sid in {s for s, _, _ in LECTURE}}
    frames = []
    for i in range(n):
        t = i / fps
        sid = next(s for s, a, b in LECTURE if a <= t < b)
        f = drawn[sid].copy()
        # the cross-fade into S3 (the first time): 0.6 s from S2c
        if sid == 'S3' and 22 <= t < 22.6:
            f = Image.blend(drawn['S2c'], drawn['S3'], (t - 22) / 0.6)
        # the mouse pointer over S4, 34 – 42 s
        if sid == 'S4' and 34 <= t < 42:
            u = (t - 34) / 8
            pointer(f, int(200 + 700 * u), int(300 + 160 * math.sin(u * math.pi * 2)))
        f.paste(speaker(pip[2], pip[3], t), (pip[0], pip[1]))
        frames.append(f)
    encode(frames, 'lecture.mp4', fps, tone=440)
    return {'fps': fps, 'width': W, 'height': H, 'frames': n, 'shown': [[s, a, b] for s, a, b in LECTURE], 'speaker': list(pip),
            'fade': [22, 22.6], 'pointer': [34, 42], 'builds': {'S2a': 'S2c', 'S2b': 'S2c'}}


def sidecam():
    W, H, fps, n = 1280, 720, 10, 240
    area, cam = (0, 90, 960, 540), (960, 90, 320, 540)
    drawn = {sid: slide(sid, area[2], area[3]) for sid, _, _ in SIDECAM}
    frames = []
    for i in range(n):
        t = i / fps
        sid = next(s for s, a, b in SIDECAM if a <= t < b)
        f = Image.new('RGB', (W, H), (0, 0, 0))
        f.paste(drawn[sid], (area[0], area[1]))
        f.paste(speaker(cam[2], cam[3], now_and_then(t), grain=2), (cam[0], cam[1]))
        frames.append(f)
    encode(frames, 'sidecam.mp4', fps)
    return {'fps': fps, 'width': W, 'height': H, 'frames': n, 'shown': [[s, a, b] for s, a, b in SIDECAM], 'slides': list(area),
            'speaker': list(cam), 'moves': [[a, a + 1.5] for a in range(0, 24, 5)]}


def cutaway():
    W, H, fps, n = 1280, 720, 10, 300
    area = (160, 0, 960, 720)
    drawn = {sid: slide(sid, area[2], area[3]) for sid, _, _ in CUTAWAY if sid}
    frames = []
    for i in range(n):
        t = i / fps
        sid = next(s for s, a, b in CUTAWAY if a <= t < b)
        if sid is None:
            frames.append(speaker(W, H, t * 1.6, grain=2))
            continue
        f = Image.new('RGB', (W, H), (0, 0, 0))
        f.paste(drawn[sid], (area[0], area[1]))
        frames.append(f)
    encode(frames, 'cutaway.mp4', fps)
    return {'fps': fps, 'width': W, 'height': H, 'frames': n, 'shown': [[s, a, b] for s, a, b in CUTAWAY if s], 'slides': list(area),
            'camera': [[a, b] for s, a, b in CUTAWAY if s is None]}


def talking():
    W, H, fps, n = 1280, 720, 10, 80
    encode([speaker(W, H, i / fps) for i in range(n)], 'talking.mp4', fps)
    return {'fps': fps, 'width': W, 'height': H, 'frames': n, 'shown': []}


def main():
    os.makedirs(os.path.join(OUT, 'slides'), exist_ok=True)
    truth = {'lecture.mp4': lecture(), 'sidecam.mp4': sidecam(), 'cutaway.mp4': cutaway(), 'talking.mp4': talking(),
             'text': {sid: [title, *lines] for sid, (title, lines) in SLIDES.items()}}
    for sid in SLIDES:   # each slide as drawn, at 640 px wide in its video's shape (the dark ones are 4 : 3)
        slide(sid, 640, 480 if sid in DARK else 360).save(os.path.join(OUT, 'slides', f'{sid}.png'), optimize=True)
    with open(os.path.join(OUT, 'truth.json'), 'w') as f:
        json.dump(truth, f, indent=1, ensure_ascii=False); f.write('\n')
    for name in sorted(os.listdir(OUT)):
        p = os.path.join(OUT, name)
        if os.path.isfile(p):
            print(name, os.path.getsize(p))


if __name__ == '__main__':
    main()
