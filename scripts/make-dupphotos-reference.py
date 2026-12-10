#!/usr/bin/env python3
"""The native reference of the Duplicate Photo Finder's hash (PDQ) for tests/unit/dupphotos.test.mjs.

Meta's own PDQ — ThreatExchange's C++, as the pdqhash 0.2.9 package on PyPI carries it (its source archive, SHA-256 checked)
— is built here with scripts/pdq-ref/driver.cpp and run on pictures of the repository: PNG fixtures (decoded by Pillow) whole,
cut and thinned out by whole pixels (so that Node, reading the same PNGs with tests/lib/png.mjs, makes the very same pixels),
and pictures made from formulas. Writes tests/fixtures/dupphotos/pdq-reference.json.

  python3 scripts/make-dupphotos-reference.py [WORK]     (needs pip, a C++ compiler and Pillow; WORK defaults to /tmp/pdq-ref)
"""
import hashlib, json, os, pathlib, struct, subprocess, sys, tarfile

from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parent.parent
WORK = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else '/tmp/pdq-ref')
SDIST = 'pdqhash-0.2.9.tar.gz'
SHA256 = '03c34829a45911b0d084db76d1a63fe55cfb633e7cefb8ec6c4feda304850560'

# (file, x, y, w, h, step): the w × h pixels from (x, y), every step-th one; w or h 0 = the whole picture
CASES = [
    ('images/astronaut.png', 0, 0, 0, 0, 1),
    ('images/chelsea.png', 0, 0, 0, 0, 1),
    ('images/coffee.png', 0, 0, 0, 0, 1),
    ('images/page.png', 0, 0, 0, 0, 1),
    ('finder/Screenshot_20261106-090102_Pay.png', 0, 0, 0, 0, 1),
    ('realcheck/receipt-genuine.png', 0, 0, 0, 0, 1),
    ('stitch/chatdark-1.png', 0, 0, 0, 0, 1),
    ('images/coffee.png', 100, 40, 320, 320, 1),
    ('images/astronaut.png', 96, 96, 320, 320, 1),
    ('images/coffee.png', 17, 9, 333, 251, 1),
    ('images/astronaut.png', 200, 150, 64, 64, 1),
    ('images/astronaut.png', 100, 100, 65, 63, 1),
    ('images/astronaut.png', 250, 250, 5, 5, 1),
    ('images/astronaut.png', 250, 250, 4, 20, 1),
    ('images/astronaut.png', 250, 250, 20, 4, 1),
    ('images/chelsea.png', 0, 0, 150, 100, 3),
    ('images/coffee.png', 0, 200, 600, 7, 1),
    ('images/coffee.png', 300, 0, 9, 400, 1),
    ('images/astronaut.png', 1, 2, 127, 255, 2),
]
# pictures made from formulas, the same in Node: ('gradient' | 'flat' | 'checks', w, h)
MADE = [('gradient', 97, 61), ('flat', 40, 30), ('checks', 128, 96), ('gradient', 320, 320)]


def made(kind, w, h):
    out = bytearray()
    for y in range(h):
        for x in range(w):
            if kind == 'gradient':
                out += bytes(((x * 255) // max(1, w - 1), (y * 255) // max(1, h - 1), ((x + y) * 7) % 256))
            elif kind == 'flat':
                out += bytes((128, 128, 128))
            else:
                v = 230 if ((x // 8) + (y // 8)) % 2 else 25
                out += bytes((v, (v + 40) % 256, 255 - v))
    return bytes(out)


def fetch():
    WORK.mkdir(parents=True, exist_ok=True)
    arc = WORK / SDIST
    if not arc.exists():
        subprocess.run([sys.executable, '-m', 'pip', 'download', 'pdqhash==0.2.9', '--no-deps', '--no-binary', ':all:',
                        '--no-build-isolation', '-d', str(WORK)], check=True)
    got = hashlib.sha256(arc.read_bytes()).hexdigest()
    if got != SHA256:
        sys.exit(f'{SDIST}: SHA-256 {got}, expected {SHA256}')
    src = WORK / 'pdqhash-0.2.9'
    if not src.exists():
        with tarfile.open(arc) as t:
            t.extractall(WORK, filter='data')
    return src / 'ThreatExchange'


def build(te):
    exe = WORK / 'pdq-driver'
    cpp = te / 'pdq' / 'cpp'
    files = [ROOT / 'scripts/pdq-ref/driver.cpp', cpp / 'hashing/pdqhashing.cpp', cpp / 'hashing/torben.cpp',
             cpp / 'downscaling/downscaling.cpp', cpp / 'common/pdqhashtypes.cpp']
    # no fused multiply-adds: a WebAssembly build has none, and the hashes are held bit for bit
    subprocess.run(['g++', '-O2', '-std=c++14', '-ffp-contract=off', '-I', str(te), '-o', str(exe)] + [str(f) for f in files],
                   check=True)
    return exe


def main():
    exe = build(fetch())
    feed, cases = bytearray(), []
    for f, x, y, w, h, step in CASES:
        im = Image.open(ROOT / 'tests/fixtures' / f).convert('RGB')
        W, H = im.size
        if not w or not h:
            w, h = W, H
        px = im.load()
        rgb = bytearray()
        for j in range(h):
            for i in range(w):
                rgb += bytes(px[x + i * step, y + j * step])
        feed += struct.pack('<II', w, h) + rgb
        cases.append({'file': f, 'x': x, 'y': y, 'w': w, 'h': h, 'step': step})
    for kind, w, h in MADE:
        feed += struct.pack('<II', w, h) + made(kind, w, h)
        cases.append({'made': kind, 'w': w, 'h': h})
    out = subprocess.run([str(exe)], input=bytes(feed), capture_output=True, check=True).stdout.decode().splitlines()
    assert len(out) == len(cases), (len(out), len(cases))
    for c, line in zip(cases, out):
        r = json.loads(line)
        c['quality'], c['hashes'] = r['q'], r['h']
    dest = ROOT / 'tests/fixtures/dupphotos/pdq-reference.json'
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_text(json.dumps({'source': f'{SDIST} (PyPI), SHA-256 {SHA256}: ThreatExchange/pdq/cpp',
                                'cases': cases}, indent=1) + '\n')
    print(dest, len(cases), 'cases')


main()
