#!/usr/bin/env python3
"""Reference answers for the Plus Codes of the DIGIPIN & Plus Codes tab → tests/fixtures/plus/reference.json.

Google's own Python implementation of Open Location Code (`openlocationcode` 1.0.1 on PyPI, Apache-2.0) answers; Python's
`decimal` gives the exact integers a point is encoded from. Seeded, so the file is made the same each time.

    python3 -m venv /tmp/olc && /tmp/olc/bin/pip install openlocationcode==1.0.1
    /tmp/olc/bin/python -I scripts/make-plus-reference.py

What it writes:
- "integers": [lat, lon, latInt, lonInt] — the point as typed (a decimal string), and floor(decimal × precision) put in OLC's
  ranges (latitude clipped to 0 … 180 × 2.5e7 − 1, longitude taken modulo 360 × 8.192e6), worked out exactly in `decimal`;
  typed decimals with 0 – 8 places, doubles with all their digits, cell edges, the poles and the date line, longitudes
  beyond ±180.
- "encode": [lat, lon, digits, code] — Python's encode, for points whose exact product is not within a millionth of a
  whole number (on an edge the float arithmetic of any implementation decides; the integers above cover those).
- "decode": [code, south, west, north, east, digits] — Python's decode of valid full codes (padded ones too).
- "shorten": [code, lat, lon, short] and "recover": [short, lat, lon, code] — Python's shorten and recoverNearest, the
  reference point near the code (within a few cells), far and on the other side of the date line.
- "valid": [text, isValid, isShort, isFull] — random texts of the alphabet, padding and separators, and junk.
"""
import json, random
from decimal import Decimal, ROUND_FLOOR, getcontext
from pathlib import Path

import openlocationcode.openlocationcode as olc

getcontext().prec = 60
ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'tests/fixtures/plus/reference.json'
rnd = random.Random(31)
LAT_P, LON_P = 25_000_000, 8_192_000
ALPHABET = '23456789CFGHJMPQRVWX'


def exact_ints(lat_s, lon_s):
    lat = (Decimal(lat_s) * LAT_P).to_integral_value(rounding=ROUND_FLOOR) + 90 * LAT_P
    lat = max(0, min(lat, 180 * LAT_P - 1))
    lon = (Decimal(lon_s) * LON_P).to_integral_value(rounding=ROUND_FLOOR) + 180 * LON_P
    lon = int(lon) % (360 * LON_P)  # an int's remainder is never negative (a Decimal's takes the dividend's sign)
    return int(lat), lon


def near_edge(s, p):
    v = Decimal(s) * p
    f = v - v.to_integral_value(rounding=ROUND_FLOOR)
    return f < Decimal('1e-6') or f > 1 - Decimal('1e-6')


def typed(lo, hi, places):
    v = rnd.uniform(lo, hi)
    return f'{v:.{places}f}' if places else str(int(round(v)))


points = []
for _ in range(600):  # as people type them
    points.append((typed(-90, 90, rnd.randint(0, 8)), typed(-180, 180, rnd.randint(0, 8))))
for _ in range(600):  # as a GPS gives them: every digit of a double
    points.append((repr(rnd.uniform(-90, 90)), repr(rnd.uniform(-180, 180))))
for _ in range(200):   # on the edges of cells: multiples of a cell's size at some length
    k = rnd.choice([20, 1, 0.05, 0.0025, 0.000125, 0.000025, 0.000005, 0.000001, 0.0000002, 0.00000004])
    lat = Decimal(str(k)) * rnd.randint(-int(90 / k), int(90 / k))
    kl = rnd.choice([20, 1, 0.05, 0.0025, 0.000125, 0.00003125, 0.0000078125, 0.000001953125, 4.8828125e-7, 1.220703125e-7])
    lon = Decimal(repr(kl)) * rnd.randint(-int(180 / kl), int(180 / kl))
    points.append((str(lat.normalize()) if lat else '0', str(lon.normalize()) if lon else '0'))
points += [('90', '0'), ('-90', '0'), ('90', '180'), ('-90', '-180'), ('0', '180'), ('0', '-180'), ('12.5', '190'), ('-12.5', '-190'),
           ('45', '540'), ('45', '-540'), ('40.6', '129.7'), ('2.28', '65.18'), ('28.6139', '77.209'), ('89.9999999', '179.9999999')]

integers, encode = [], []
for lat_s, lon_s in points:
    li, gi = exact_ints(lat_s, lon_s)
    integers.append([lat_s, lon_s, li, gi])
    if near_edge(lat_s, LAT_P) or near_edge(lon_s, LON_P) or abs(float(lat_s)) >= 90:
        continue
    for n in rnd.sample([2, 4, 6, 8, 10, 11, 12, 13, 14, 15], 2):
        encode.append([lat_s, lon_s, n, olc.encode(float(lat_s), float(lon_s), n)])

decode = []
for row in encode[:800]:
    c = row[3]
    a = olc.decode(c)
    decode.append([c, a.latitudeLo, a.longitudeLo, a.latitudeHi, a.longitudeHi, a.codeLength])
for _ in range(200):  # random full codes of every length, padded ones too
    n = rnd.choice([2, 4, 6, 8, 10, 11, 12, 13, 14, 15])
    first = rnd.choice(ALPHABET[:9]) + rnd.choice(ALPHABET[:18])
    digits = first + ''.join(rnd.choice(ALPHABET) for _ in range(n - 2))
    c = digits[:8].ljust(8, '0') + '+' + digits[8:]
    if not olc.isValid(c):
        continue
    a = olc.decode(c)
    decode.append([c, a.latitudeLo, a.longitudeLo, a.latitudeHi, a.longitudeHi, a.codeLength])

shorten, recover = [], []
for _ in range(500):
    lat, lon = rnd.uniform(-85, 85), rnd.uniform(-180, 180)
    n = rnd.choice([10, 11, 12])
    code = olc.encode(lat, lon, n)
    d = rnd.choice([0.0001, 0.0005, 0.001, 0.01, 0.02, 0.1, 0.25, 0.4, 0.6, 2])
    rlat, rlon = lat + rnd.uniform(-d, d), lon + rnd.uniform(-d, d)
    if rlon > 180: rlon -= 360
    if rlon < -180: rlon += 360
    rlat, rlon = round(rlat, 7), round(rlon, 7)
    s = olc.shorten(code, rlat, rlon)
    shorten.append([code, rlat, rlon, s])
    recover.append([s, rlat, rlon, olc.recoverNearest(s, rlat, rlon)])
    for cut in (2, 4, 6):  # the same code cut by hand, recovered from the same place
        if cut <= 8:
            sc = code[cut:]
            if olc.isShort(sc):
                recover.append([sc, rlat, rlon, olc.recoverNearest(sc, rlat, rlon)])

valid = []
chars = ALPHABET + ALPHABET.lower() + '0+' + 'ABEIKLNOSUYZ1_ -'
for _ in range(2000):
    t = ''.join(rnd.choice(chars) for _ in range(rnd.randint(1, 13)))
    if rnd.random() < 0.6:  # mostly near-codes: a separator somewhere
        i = rnd.randint(0, len(t))
        t = t[:i] + '+' + t[i:]
    valid.append([t, olc.isValid(t), olc.isShort(t), olc.isFull(t)])

OUT.write_text(json.dumps({
    'source': 'openlocationcode 1.0.1 (Google, PyPI); integers by Python decimal; scripts/make-plus-reference.py, seed 31',
    'integers': integers, 'encode': encode, 'decode': decode, 'shorten': shorten, 'recover': recover, 'valid': valid,
}, separators=(',', ':')) + '\n')
print(OUT, len(integers), 'points,', len(encode), 'encodings,', len(decode), 'decodings,', len(shorten), 'shortened,', len(recover), 'recovered,', len(valid), 'texts')
