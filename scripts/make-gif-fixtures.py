#!/usr/bin/env python3
"""The GIF Maker's test files (tests/fixtures/gif), with truth.json saying what is in them:
- count30.mp4 — 640 × 360, 30 frames a second, 4 s (120 frames): a still background of colour bands (so that a crop's place can be
  checked), a ball moving across, and each frame's number in eight blocks at the bottom middle (white = 1, bit 0 first; on a black strip,
  inside every crop of the tab's shapes) — the GIF's frames are read back by their numbers;
- red.png (800 × 600), green.png (600 × 800), blue.jpg (1000 × 500): photos of one colour each, of three shapes;
- turned.jpg — stored 800 × 400 (left half yellow, right half purple) with EXIF orientation 6: shown 400 × 800, yellow above purple.
Needs numpy, Pillow and the native ffmpeg."""
import json, os, subprocess, sys
import numpy as np
from PIL import Image

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'tests', 'fixtures', 'gif')
os.makedirs(OUT, exist_ok=True)
W, H, FPS, N = 640, 360, 30, 120
COUNTER = {'x': 224, 'y': 328, 'block': 24, 'bits': 8}

def background():
    y, x = np.mgrid[0:H, 0:W]
    img = np.zeros((H, W, 3), np.uint8)
    band = (x * 8) // W  # eight bands across
    colours = np.array([[230, 60, 50], [240, 150, 40], [230, 220, 60], [80, 190, 80], [50, 170, 200], [60, 90, 210], [150, 70, 200], [220, 90, 160]], np.uint8)
    img[:] = colours[band]
    img[(y // 45) % 2 == 1] = (img[(y // 45) % 2 == 1] * 0.8).astype(np.uint8)  # rows a little darker: a crop's height checked too
    return img

def frame(k, bg):
    img = bg.copy()
    cx, cy, r = int(40 + (W - 80) * k / (N - 1)), 150, 28
    y, x = np.ogrid[0:H, 0:W]
    img[(x - cx) ** 2 + (y - cy) ** 2 <= r * r] = (255, 255, 255)
    c = COUNTER
    img[c['y'] - 6:c['y'] + c['block'] + 6, c['x'] - 8:c['x'] + c['bits'] * c['block'] + 8] = 0
    for b in range(c['bits']):
        v = 255 if (k >> b) & 1 else 32
        img[c['y'] + 2:c['y'] + c['block'] - 2, c['x'] + b * c['block'] + 2:c['x'] + (b + 1) * c['block'] - 2] = v
    return img

def video():
    bg = background()
    p = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-',
                          '-c:v', 'libx264', '-preset', 'slow', '-crf', '20', '-pix_fmt', 'yuv420p', '-g', '30', '-bf', '2', '-movflags', '+faststart',
                          '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
                          os.path.join(OUT, 'count30.mp4')], stdin=subprocess.PIPE)
    for k in range(N):
        p.stdin.write(frame(k, bg).tobytes())
    p.stdin.close()
    if p.wait():
        sys.exit('ffmpeg failed')

def photos():
    Image.new('RGB', (800, 600), (220, 30, 30)).save(os.path.join(OUT, 'red.png'))
    Image.new('RGB', (600, 800), (30, 180, 60)).save(os.path.join(OUT, 'green.png'))
    Image.new('RGB', (1000, 500), (30, 60, 220)).save(os.path.join(OUT, 'blue.jpg'), quality=95)
    t = Image.new('RGB', (800, 400), (240, 210, 30))
    t.paste((120, 40, 160), (400, 0, 800, 400))
    exif = Image.Exif()
    exif[0x0112] = 6  # rotate 90° clockwise to show
    t.save(os.path.join(OUT, 'turned.jpg'), quality=95, exif=exif.tobytes())

video()
photos()
json.dump({
    'count30.mp4': {'width': W, 'height': H, 'fps': FPS, 'frames': N, 'counter': COUNTER},
    'photos': {'red.png': [220, 30, 30], 'green.png': [30, 180, 60], 'blue.jpg': [30, 60, 220],
               'turned.jpg': {'shown': [400, 800], 'top': [240, 210, 30], 'bottom': [120, 40, 160]}},
}, open(os.path.join(OUT, 'truth.json'), 'w'), indent=1)
print('made', sorted(os.listdir(OUT)))
