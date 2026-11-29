#!/usr/bin/env python3
"""Test pages for Handwriting Analysis (tests/fixtures/hand/), drawn so that the truth is known:

Eight handwritten pages, each written word by word in a handwriting font (open licences: below) with known measures — the letters'
size, their slant (a shear on top of the font's own, jittered word by word), the space between words, the line spacing, each line's
baseline rising or falling (and a little wave), the margins (a left margin that may widen down the page), the pen's width (the strokes
grown or thinned) and the ink's colour — on white, cream or ruled notebook paper; then photographed through a pinhole camera on a desk
(or scanned flat, or photographed with the phone held sideways, or from close up without the page's edges). The truth is measured on
the clean page at 12 px/mm with numpy, scipy and scikit-image — not with the engine under test:

- the x-height (the font's 'x' in ink × the size), the tops of b d h k l and the bottoms of g j p q y (their medians);
- each word's slant: the font's own (the shear that makes the most of its strokes vertical, Vinciarelli & Luettin's criterion, on the
  word drawn plain) and the shear added — tan(total) = tan(own) + tan(shear); measured relative to the line's baseline;
- the gaps between words and between the pieces of a word, in the frame of the word's slant; how many of a word's letters are joined
  (its pieces in the clean drawing against its letters);
- the stroke width (ink area ÷ skeleton length) and the ink's darkness (1 − its luma ÷ the paper's);
- the loops (holes in the ink) above the mean line and below the baseline;
- margins, line spacing, the baselines' slopes, the lines and words written.

truth.json: per page the paper, how it was taken, the page's corners in the photo, and the measures above.

    python3 scripts/make-hand-pages.py      (numpy, scipy, Pillow, scikit-image; npm for the fonts)

The fonts — @expo-google-fonts packages, fetched by `npm pack` into node_modules/.cache/superutils-hand-fonts and checked against their
npm integrity (SHA-512); they are not part of the site: Kalam (Indian Type Foundry, OFL-1.1), Caveat (Impallari Type, OFL-1.1), Dancing
Script (Impallari Type, OFL-1.1), Homemade Apple (Font Diner, Apache-2.0), Indie Flower (Kimberly Geswein, OFL-1.1), Patrick Hand
(Patrick Wagesreiter, OFL-1.1), Cedarville Cursive (Kimberly Geswein, OFL-1.1), Shadows Into Light (Kimberly Geswein, OFL-1.1). The texts
are public domain (Austen 1813, Carroll 1865, Jerome 1889, Dickens 1859, Grahame 1908, Wilde 1888, Burnett 1911, Kipling 1894).
"""
import base64, hashlib, io, json, math, os, subprocess, sys, tarfile
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from scipy import ndimage as ndi
from scipy.ndimage import map_coordinates
from skimage.morphology import skeletonize

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
OUT = os.path.join(ROOT, 'tests', 'fixtures', 'hand')
CACHE = os.path.join(ROOT, 'node_modules', '.cache', 'superutils-hand-fonts')
R = 12.0  # the clean page's pixels per mm

FONTS = {
    'kalam': ('kalam', '0.4.1', 'sha512-A5LZoojqb9OCzOI/2WDRofaIQGGzC5zzmKxqxCFIx1jSYOO8g7q+5fZdd+QfJ6pY6VLzO4j5xoJq0ptcHFpQSg==', '400Regular/Kalam_400Regular.ttf'),
    'caveat': ('caveat', '0.4.2', 'sha512-kCG35tRUX8Wi+u0Jh5ck3K1u7vZkdLnwRTuKMrEnlVmikvxQFXN1KjF5cL2vqRG7Hwm7648Zl8xe1BWAoIsPCA==', '400Regular/Caveat_400Regular.ttf'),
    'dancing': ('dancing-script', '0.4.2', 'sha512-5ASbxOM81Xm6nR9I0eE//l1PGgHtR4uGyMX3eUIw2Jeh+1LnlkrDPg55qjChGnkFfVwMge31vXEUyOZJiy9rxQ==', '400Regular/DancingScript_400Regular.ttf'),
    'homemade': ('homemade-apple', '0.4.1', 'sha512-Uxjnkgf+iwv1wMUFaQhgndGXvpOAoNBtgQGBp3U78MLkKjgymUh6RoI9pzmkV14OOeBaK7JedPh9raJx3FfDCg==', '400Regular/HomemadeApple_400Regular.ttf'),
    'indie': ('indie-flower', '0.4.1', 'sha512-rgCHDBUVxAJ23If7vpmd/Oyg92X6JzUvwB+TJO4ICnXYYI7NNr9/A5Ulik/s7UdAB+l7Q+rOV6/pVpx9AIxuqA==', '400Regular/IndieFlower_400Regular.ttf'),
    'patrick': ('patrick-hand', '0.4.1', 'sha512-Z/gioyynhzrsF6Od8E2QKpQooHnEzUmfen9ohVT6uaeWAmQy3pkl9r7AGdJx9ersDSLUciCNFV442leHIieJqQ==', '400Regular/PatrickHand_400Regular.ttf'),
    'cedarville': ('cedarville-cursive', '0.4.1', 'sha512-PthE/nYd0Fl6E54eaGvfB6V3Fhr6RoWN8ANkj4IkgZTqVRrf/lcLw7NYBW6f2PPInR6GMe+YVDn45pnIbXk47w==', '400Regular/CedarvilleCursive_400Regular.ttf'),
    'shadows': ('shadows-into-light', '0.4.1', 'sha512-Iuv25UDxHXpLF1b8YCJqRIxKtr+JGLCoRNldDDpKS1B6N5zuMdQyB9H/83ajT9oSBpfs8jR1XFVfpcFDQ15Y3A==', '400Regular/ShadowsIntoLight_400Regular.ttf'),
}

TEXTS = {
    'austen': "It is a truth universally acknowledged, that a single man in possession of a good fortune, must be in want of a wife. However little known the feelings or views of such a man may be on his first entering a neighbourhood, this truth is so well fixed in the minds of the surrounding families, that he is considered the rightful property of some one or other of their daughters. My dear Mr. Bennet, said his lady to him one day, have you heard that Netherfield Park is let at last? Mr. Bennet replied that he had not. But it is, returned she; for Mrs. Long has just been here, and she told me all about it.",
    'carroll': "Alice was beginning to get very tired of sitting by her sister on the bank, and of having nothing to do: once or twice she had peeped into the book her sister was reading, but it had no pictures or conversations in it, and what is the use of a book, thought Alice, without pictures or conversations? So she was considering in her own mind, as well as she could, for the hot day made her feel very sleepy and stupid, whether the pleasure of making a daisy chain would be worth the trouble of getting up and picking the daisies, when suddenly a White Rabbit with pink eyes ran close by her.",
    'jerome': "There were four of us, George, and William Samuel Harris, and myself, and Montmorency. We were sitting in my room, smoking, and talking about how bad we were, bad from a medical point of view I mean, of course. We were all feeling seedy, and we were getting quite nervous about it. Harris said he felt such extraordinary fits of giddiness come over him at times, that he hardly knew what he was doing; and then George said that he had fits of giddiness too, and hardly knew what he was doing. With me, it was my liver that was out of order.",
    'dickens': "It was the best of times, it was the worst of times, it was the age of wisdom, it was the age of foolishness, it was the epoch of belief, it was the epoch of incredulity, it was the season of Light, it was the season of Darkness, it was the spring of hope, it was the winter of despair, we had everything before us, we had nothing before us, we were all going direct to Heaven, we were all going direct the other way.",
    'grahame': "The Mole had been working very hard all the morning, spring cleaning his little home. First with brooms, then with dusters; then on ladders and steps and chairs, with a brush and a pail of whitewash; till he had dust in his throat and eyes, and splashes of whitewash all over his black fur, and an aching back and weary arms. Spring was moving in the air above and in the earth below and around him, penetrating even his dark and lowly little house with its spirit of divine discontent and longing.",
    'wilde': "Far off in a little street there is a poor house. One of the windows is open, and through it I can see a woman seated at a table. Her face is thin and worn, and she has coarse, red hands, all pricked by the needle, for she is a seamstress. She is embroidering passion flowers on a satin gown for the loveliest of the Queen's maids of honour to wear at the next Court ball.",
    'burnett': "When Mary Lennox was sent to Misselthwaite Manor to live with her uncle everybody said she was the most disagreeable looking child ever seen. It was true, too. She had a little thin face and a little thin body, thin light hair and a sour expression. Her hair was yellow, and her face was yellow because she had been born in India and had always been ill in one way or another.",
    'kipling': "It was seven o'clock of a very warm evening in the Seeonee hills when Father Wolf woke up from his day's rest, scratched himself, yawned, and spread out his paws one after the other to get rid of the sleepy feeling in their tips. Mother Wolf lay with her big gray nose dropped across her four tumbling, squealing cubs, and the moon shone into the mouth of the cave where they all lived.",
}

# the pages: paper, font, how they are written, how they are taken
PAGES = [
    dict(name='kalam', pen=0.42, font='kalam', text='austen', paper='A4', mm=(210, 297), stock='white', xh=2.8, slant=8, slantJ=2.0, sizeJ=0.05,
         gap=3.2, gapJ=0.15, spacing=10.0, slope=0.0, slopeJ=0.25, wave=0.2, left=25, leftTrend=0, leftJ=0.8, right=18, top=28, lines=15,
         ink=(35, 55, 150), width=0.0, take='photo', seed=1),
    dict(name='dancing-ruled', pen=0.36, font='dancing', text='carroll', paper='A4', mm=(210, 297), stock='ruled', xh=2.4, slant=20, slantJ=3.0, sizeJ=0.06,
         gap=1.9, gapJ=0.2, spacing=8.0, slope=0.0, slopeJ=0.15, wave=0.15, left=33, leftTrend=0, leftJ=0.6, right=12, top=30, lines=17,
         ink=(22, 22, 28), width=0.10, take='photo', seed=2),
    dict(name='patrick-left', pen=0.5, font='patrick', text='jerome', paper='A4', mm=(210, 297), stock='ruled', rule=7.0, ruleDark=True, xh=3.8, slant=-14, slantJ=2.5, sizeJ=0.05,
         gap=7.0, gapJ=0.15, spacing=14.0, slope=-1.5, slopeJ=0.3, wave=0.25, left=20, leftTrend=2.0, leftJ=0.8, right=24, top=26, lines=12,
         ink=(105, 105, 112), width=-0.05, take='photo', seed=3),
    dict(name='homemade-scan', font='homemade', text='dickens', paper='A4', mm=(210, 297), stock='cream', xh=2.6, slant=None, slantJ=5.0, sizeJ=0.10,
         gap=2.8, gapJ=0.35, spacing=10.0, slope=0.6, slopeJ=0.5, wave=0.9, left=22, leftTrend=0.3, leftJ=2.0, right=15, top=24, lines=16,
         ink=(30, 40, 95), width=0.0, take='scan', seed=4),
    dict(name='indie-sideways', pen=0.32, font='indie', text='grahame', paper='A4', mm=(210, 297), stock='white', xh=3.2, slant=0, slantJ=2.0, sizeJ=0.05,
         gap=3.6, gapJ=0.15, spacing=11.0, slope=1.0, slopeJ=0.25, wave=0.2, left=24, leftTrend=0, leftJ=0.8, right=20, top=26, lines=14,
         ink=(70, 95, 175), width=0.0, take='sideways', seed=5),
    dict(name='cedarville-close', pen=0.38, font='cedarville', text='wilde', paper='A4', mm=(210, 297), stock='white', xh=2.5, slant=12, slantJ=2.5, sizeJ=0.06,
         gap=2.6, gapJ=0.15, spacing=9.0, slope=0.0, slopeJ=0.2, wave=0.2, left=25, leftTrend=0, leftJ=0.8, right=16, top=30, lines=14,
         ink=(20, 20, 24), width=0.0, take='close', seed=6),
    dict(name='shadows-letter', pen=0.55, font='shadows', text='burnett', paper='Letter', mm=(215.9, 279.4), stock='white', xh=3.0, slant=2, slantJ=2.0, sizeJ=0.05,
         gap=3.0, gapJ=0.15, spacing=7.0, slope=0.0, slopeJ=0.2, wave=0.2, left=15, leftTrend=0, leftJ=0.6, right=8, top=22, lines=16,
         ink=(18, 18, 22), width=0.18, take='photo', seed=7),
    dict(name='caveat-a5', pen=0.36, font='caveat', text='kipling', paper='A5', mm=(148, 210), stock='white', xh=2.2, slant=None, slantJ=2.0, sizeJ=0.05,
         gap=2.2, gapJ=0.15, spacing=7.0, slope=0.3, slopeJ=0.2, wave=0.15, left=14, leftTrend=0, leftJ=0.6, right=10, top=18, lines=14,
         ink=(40, 60, 160), width=0.0, take='photo', seed=8),
]


def font_path(key):
    pkg, ver, integrity, member = FONTS[key]
    os.makedirs(CACHE, exist_ok=True)
    tgz = os.path.join(CACHE, f'expo-google-fonts-{pkg}-{ver}.tgz')
    if not os.path.exists(tgz):
        subprocess.run(['npm', 'pack', f'@expo-google-fonts/{pkg}@{ver}'], cwd=CACHE, check=True, stdout=subprocess.DEVNULL)
    digest = 'sha512-' + base64.b64encode(hashlib.sha512(open(tgz, 'rb').read()).digest()).decode()
    if digest != integrity:
        sys.exit(f'{tgz}: its hash is not the one pinned')
    ttf = os.path.join(CACHE, f'{pkg}-{ver}.ttf')
    if not os.path.exists(ttf):
        with tarfile.open(tgz) as t:
            open(ttf, 'wb').write(t.extractfile('package/' + member).read())
    return ttf


# ---------------------------------------------------------------- the slant criterion (the truth's own implementation)
def vl_slant(mask, lo=-50.0, hi=50.0, step=0.5):
    """Vinciarelli & Luettin's slant: the shear angle (degrees, + to the right) at which most of the ink stands in columns of one
    unbroken stroke (each such column counts the square of its ink)"""
    ys, xs = np.nonzero(mask)
    if len(xs) < 30:
        return None
    yref = ys.mean()
    best, ba = -1, 0.0
    for a in np.arange(lo, hi + 1e-9, step):
        xp = np.rint(xs + (ys - yref) * math.tan(math.radians(a))).astype(np.int64)
        o = np.lexsort((ys, xp))
        xo, yo = xp[o], ys[o]
        starts = np.r_[0, np.flatnonzero(np.diff(xo)) + 1]
        cnt = np.diff(np.r_[starts, len(xo)])
        ymin, ymax = yo[starts], yo[np.r_[starts[1:], len(xo)] - 1]
        span = ymax - ymin + 1
        ok = span - cnt <= np.maximum(1, cnt // 10)
        s = float(np.sum(cnt[ok].astype(np.float64) ** 2))
        if s > best:
            best, ba = s, a
    return float(ba)


def holes(mask):
    """background regions enclosed by the ink (4-connected background, not touching the frame)"""
    bg = ~mask
    lab, n = ndi.label(bg, structure=[[0, 1, 0], [1, 1, 1], [0, 1, 0]])
    border = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]])))
    out = []
    for i, sl in enumerate(ndi.find_objects(lab), start=1):
        if i in border or sl is None:
            continue
        m = lab[sl] == i
        a = int(m.sum())
        ys, xs = np.nonzero(m)
        out.append((sl[1].start + xs.mean(), sl[0].start + ys.mean(), sl[1].stop - sl[1].start, sl[0].stop - sl[0].start, a))
    return out


# ---------------------------------------------------------------- a page written
def pen_tile(t, P):
    """the letters as the page's pen draws them"""
    if P.get('pen'):
        # a ballpoint's or a pencil's line: the letters' middle drawn with a round pen of one width (a calligraphy font's hairlines
        # and swells are a broad nib's, not a ballpoint's)
        sk = skeletonize(t > 0.5)
        dist = ndi.distance_transform_edt(~sk)
        return np.clip(P['pen'] * R / 2 + 0.5 - dist, 0, 1).astype(np.float32)
    if P['width'] > 0:
        r = P['width'] * R / 2
        k = int(math.ceil(r))
        yy, xx = np.mgrid[-k:k + 1, -k:k + 1]
        return ndi.grey_dilation(t, footprint=(xx * xx + yy * yy) <= r * r + 0.25)
    if P['width'] < 0:
        r = -P['width'] * R / 2
        k = int(math.ceil(r))
        yy, xx = np.mgrid[-k:k + 1, -k:k + 1]
        return ndi.grey_erosion(t, footprint=(xx * xx + yy * yy) <= r * r + 0.25)
    return t


_GLYPH = {}


def glyph_ink(P, ch, size):
    """a letter alone, drawn by the page's pen at a font size (whole pixels, as the words are): its ink's top and bottom edges against
    the baseline (px, down positive) — the truth of the heights is the ink's, not the font's outlines (a bold font's strokes, drawn
    along their middle by a thinner pen, stand lower than its outlines)"""
    key = (P['name'], ch, size)
    if key not in _GLYPH:
        F = ImageFont.truetype(font_path(P['font']), size)
        asc, des = F.getmetrics()
        pad = int(size * 0.6) + 8
        tile = Image.new('L', (int(F.getlength(ch) + 2 * pad), int(asc + des + 2 * pad)), 0)
        ImageDraw.Draw(tile).text((pad, pad + asc), ch, font=F, fill=255, anchor='ls')
        t = pen_tile(np.asarray(tile, np.float32) / 255.0, P)
        rows = np.nonzero((t > 0.5).any(1))[0]
        _GLYPH[key] = (float(rows.min() - (pad + asc)), float(rows.max() + 1 - (pad + asc))) if len(rows) else None
    return _GLYPH[key]


XS, AS, DS = 'acemnorsuvwxz', 'bdhkl', 'gjpqy'


def ink_zone(P, pg, scale):
    """the ink's baseline (the middle letters' bottoms, against the drawing's baseline) and x-height at a word's size, px"""
    size = max(6, int(round(pg['em_px'] * scale)))
    e = [glyph_ink(P, c, size) for c in XS]
    base = float(np.median([b for (_, b) in e]))
    return size, base, float(np.median([base - t for (t, _) in e]))


def write_page(P, rng):
    Wmm, Hmm = P['mm']
    W, H = int(round(Wmm * R)), int(round(Hmm * R))
    cov = np.zeros((H, W), np.float32)
    wid = np.full((H, W), -1, np.int32)
    F0 = ImageFont.truetype(font_path(P['font']), 400)
    def glyph(ch):
        b = F0.getbbox(ch, anchor='ls')
        return -b[1] / 400.0, b[3] / 400.0  # top above the baseline, bottom below it (of the em)
    # the x-height: the median top of the letters that stand in the middle zone (one letter alone can be flourished: Homemade Apple's 'x')
    xh_em = float(np.median([glyph(c)[0] for c in 'acemnorsuvwxz']))
    asc_em = float(np.median([glyph(c)[0] for c in 'bdhkl']))
    desc_em = float(np.median([glyph(c)[1] for c in 'gjpqy']))
    # the page's text, then the others in turn, until its lines are full
    order = [P['text']] + [k for k in TEXTS if k != P['text']]
    words = ' '.join(TEXTS[k] for k in order).split()
    xh_px = P['xh'] * R
    em_px = xh_px / xh_em
    lines, recs = [], []
    wi = 0
    y_base = (P['top'] * R) + asc_em * em_px
    for li in range(P['lines']):
        if wi >= len(words):
            break
        slope = P['slope'] + rng.normal(0, P['slopeJ'])
        th = math.radians(slope)
        left = (P['left'] + P['leftTrend'] * li + rng.normal(0, P['leftJ'])) * R
        right = W - P['right'] * R
        phase, lam = rng.uniform(0, 2 * math.pi), rng.uniform(60, 120) * R
        x = left
        line_words = []
        while wi < len(words):
            wtxt = words[wi]
            scale = 1 + rng.normal(0, P['sizeJ'])
            size = em_px * scale
            F = ImageFont.truetype(font_path(P['font']), max(6, int(round(size))))
            adv = F.getlength(wtxt)
            if x + adv > right and line_words:
                break
            # the word drawn plain: its baseline at (pad, base)
            asc, des = F.getmetrics()
            pad = int(size * 0.6) + 8
            tw, th_ = int(adv + 2 * pad), int(asc + des + 2 * pad)
            tile = Image.new('L', (tw, th_), 0)
            ImageDraw.Draw(tile).text((pad, pad + asc), wtxt, font=F, fill=255, anchor='ls')
            t = pen_tile(np.asarray(tile, np.float32) / 255.0, P)
            own = vl_slant(t > 0.5)
            own = own if own is not None else 0.0
            # the shear that brings the word's slant to the page's (jittered) slant; a page without one keeps the font's own
            want = (P['slant'] if P['slant'] is not None else own) + rng.normal(0, P['slantJ'])
            k_sh = math.tan(math.radians(want)) - math.tan(math.radians(own))
            total = math.degrees(math.atan(math.tan(math.radians(own)) + k_sh))
            jy = rng.normal(0, 0.08 * xh_px)  # the word a little above or below the line
            yb = y_base + jy + math.tan(-th) * (x - left) + P['wave'] * R * math.sin(2 * math.pi * (x - left) / lam + phase)
            # tile (u, v) with the baseline at v = 0, u = 0 at the word's start; page = O + x'·(cosθ, −sinθ) + v·(sinθ, cosθ), x' = u − v·k
            O = np.array([x, yb])
            ex, ey = np.array([math.cos(th), -math.sin(th)]), np.array([math.sin(th), math.cos(th)])
            corners = []
            for (u, v) in [(-pad, -pad - asc), (tw - pad, -pad - asc), (tw - pad, th_ - pad - asc), (-pad, th_ - pad - asc)]:
                xp = u - v * k_sh
                corners.append(O + xp * ex + v * ey)
            corners = np.array(corners)
            bx0, by0 = np.floor(corners.min(0)).astype(int)
            bx1, by1 = np.ceil(corners.max(0)).astype(int)
            bx0, by0 = max(0, bx0), max(0, by0)
            bx1, by1 = min(W - 1, bx1), min(H - 1, by1)
            gy, gx = np.mgrid[by0:by1 + 1, bx0:bx1 + 1].astype(np.float64)
            dx, dy = gx - O[0], gy - O[1]
            xp = dx * ex[0] + dy * ex[1]
            v = dx * ey[0] + dy * ey[1]
            u = xp + v * k_sh
            col, row = u + pad, v + pad + asc
            vals = map_coordinates(t, [row, col], order=1, cval=0.0).astype(np.float32)
            sub = cov[by0:by1 + 1, bx0:bx1 + 1]
            np.maximum(sub, vals, out=sub)
            wsub = wid[by0:by1 + 1, bx0:bx1 + 1]
            wsub[vals > 0.5] = len(recs)
            recs.append(dict(i=len(recs), line=li, text=wtxt, x=float(x), yb=float(yb), slant=total, own=own, scale=scale, theta=slope,
                             box=[int(bx0), int(by0), int(bx1), int(by1)], letters=sum(c.isalpha() for c in wtxt)))
            line_words.append(len(recs) - 1)
            gap = P['gap'] * R * max(0.3, 1 + rng.normal(0, P['gapJ']))
            x += adv + gap
            wi += 1
        lines.append(dict(index=li, slope=slope, left=left, x_end=x, y0=y_base, phase=phase, lam=lam, words=line_words, theta=th))
        y_base += P['spacing'] * R
    return dict(W=W, H=H, cov=cov, wid=wid, words=recs, lines=lines, xh_em=xh_em, asc_em=asc_em, desc_em=desc_em, em_px=em_px)


def page_truth(P, pg):
    """the measures of the clean page (mm unless said)"""
    W, H, cov, wid = pg['W'], pg['H'], pg['cov'], pg['wid']
    ink = cov > 0.5
    words, lines = pg['words'], pg['lines']
    t = {}
    t['lines'] = len([l for l in lines if l['words']])
    t['words'] = len(words)
    # the heights of the ink: each letter of the page's text as the pen drew it, against the ink's baseline at its word's size (so a
    # page's x-height is its own letters', weighted as often as they are written)
    xs_, as_, ds_ = [], [], []
    for w in words:
        size, base, _ = ink_zone(P, pg, w['scale'])
        for c in w['text']:
            if c in XS:
                xs_.append(base - glyph_ink(P, c, size)[0])
            elif c in AS:
                as_.append(base - glyph_ink(P, c, size)[0])
            elif c in DS:
                ds_.append(glyph_ink(P, c, size)[1] - base)
    t['xHeightMm'] = float(np.median(xs_) / R)
    t['ascenderMm'] = float(np.median(as_) / R)
    t['descenderMm'] = float(np.median(ds_) / R)
    t['xHeightOutlineMm'] = float(np.median(P['xh'] * np.array([w['scale'] for w in words])))
    sl = np.array([w['slant'] for w in words])
    t['slantDeg'] = float(np.median(sl))
    t['slantSpread'] = float(np.std(sl))
    t['slantRight'] = float(np.mean(sl > 5)); t['slantUpright'] = float(np.mean(np.abs(sl) <= 5)); t['slantLeft'] = float(np.mean(sl < -5))
    # gaps in the frame of the words' slant: each line's ink sheared upright by its words' median slant, rotated level
    wgaps, lgaps, joined = [], [], []
    for L in lines:
        ws = L['words']
        if not ws:
            continue
        a = math.radians(float(np.median([words[i]['slant'] for i in ws])))
        th = L['theta']
        cols = {}
        for i in ws:
            x0, y0, x1, y1 = words[i]['box']
            m = wid[y0:y1 + 1, x0:x1 + 1] == i
            ys, xs = np.nonzero(m)
            # the line's frame: its baseline level (the turn undone), then the slant sheared away about the baseline
            dx, dy = xs + x0 - L['left'], ys + y0 - L['y0']
            xl = dx * math.cos(th) - dy * math.sin(th)
            yl = dx * math.sin(th) + dy * math.cos(th)
            cols[i] = np.unique(np.floor(xl + yl * math.tan(a)).astype(np.int64))
        ordered = sorted(ws, key=lambda i: words[i]['x'])
        for p, q in zip(ordered, ordered[1:]):
            g = cols[q].min() - cols[p].max() - 1
            wgaps.append(g / R)
        # pieces of each word: its ink's 8-connected components, dots (under 2 % of the word's ink) left out
        for i in ws:
            x0, y0, x1, y1 = words[i]['box']
            m = wid[y0:y1 + 1, x0:x1 + 1] == i
            lab, n = ndi.label(m, structure=np.ones((3, 3)))
            if n == 0:
                continue
            sizes = ndi.sum(m, lab, range(1, n + 1))
            big = [k + 1 for k, s in enumerate(sizes) if s >= 0.02 * m.sum()]
            nl = words[i]['letters']
            if nl >= 3:
                joined.append(max(0.0, min(1.0, 1 - (len(big) - 1) / (nl - 1))))
            # gaps between the pieces (in the word's deslanted frame)
            ys, xs = np.nonzero(m)
            dx, dy = xs + x0 - words[i]['x'], ys + y0 - words[i]['yb']
            xl = dx * math.cos(th) - dy * math.sin(th)
            yl = dx * math.sin(th) + dy * math.cos(th)
            xd = np.floor(xl + yl * math.tan(a)).astype(np.int64)
            occupied = np.zeros(xd.max() - xd.min() + 1, bool)
            # only the pieces count (dots stand over a piece)
            keep = np.isin(lab[ys, xs], big)
            occupied[(xd - xd.min())[keep]] = True
            runs = np.diff(np.concatenate([[0], (~occupied).astype(np.int8), [0]]))
            st, en = np.nonzero(runs == 1)[0], np.nonzero(runs == -1)[0]
            for s_, e_ in zip(st, en):
                if s_ > 0 and e_ < len(occupied):
                    lgaps.append((e_ - s_) / R)
    t['wordGapMm'] = float(np.median(wgaps))
    t['letterGapMm'] = float(np.median(lgaps)) if lgaps else None
    t['letterGaps'] = len(lgaps)
    t['joined'] = float(np.median(joined)) if joined else None
    t['joinedMean'] = float(np.mean(joined)) if joined else None
    # line spacing: between neighbouring baselines over the stretch both lines cover
    sp = []
    for a_, b_ in zip(lines, lines[1:]):
        if not a_['words'] or not b_['words']:
            continue
        xs = np.linspace(max(a_['left'], b_['left']), min(a_['x_end'], b_['x_end']), 20)
        ya = a_['y0'] + np.tan(-a_['theta']) * (xs - a_['left'])
        yb = b_['y0'] + np.tan(-b_['theta']) * (xs - b_['left'])
        sp.append(float(np.mean(yb - ya)) / R)
    t['lineSpacingMm'] = float(np.median(sp)) if sp else None
    t['baselineSlopes'] = [round(l['slope'], 3) for l in lines if l['words']]
    t['baselineDeg'] = float(np.median(t['baselineSlopes']))
    # margins: each line's first and last ink
    lefts, rights = [], []
    for L in lines:
        if not L['words']:
            continue
        m = np.isin(wid, L['words'])
        xs = np.nonzero(m.any(0))[0]
        lefts.append(xs.min() / R); rights.append((W - 1 - xs.max()) / R)
    t['leftMarginsMm'] = [round(v, 2) for v in lefts]
    t['leftMarginMm'] = float(np.median(lefts))
    idx = np.arange(len(lefts))
    t['leftMarginTrendMm'] = float(np.polyfit(idx, lefts, 1)[0]) if len(lefts) >= 3 else 0.0
    t['rightMarginMm'] = float(np.median(rights[:-1])) if len(rights) > 1 else float(rights[0])
    rows = np.nonzero(ink.any(1))[0]
    t['topMarginMm'] = float(rows.min() / R)
    t['bottomMarginMm'] = float((H - 1 - rows.max()) / R)
    # stroke width: the ink's area over its skeleton's length; darkness from the ink's colour against the paper's
    sk = skeletonize(ink)
    n_sk = int(sk.sum())
    # the skeleton's length: its steps between neighbours, a diagonal step √2
    diag = 0
    for dy, dx in [(1, 1), (1, -1)]:
        a = sk[0:H - 1, max(0, -dx):W - max(0, dx)]
        b = sk[1:H, max(0, dx):W - max(0, -dx)]
        diag += int(np.sum(a & b))
    orth = int(np.sum(sk[:, :-1] & sk[:, 1:])) + int(np.sum(sk[:-1, :] & sk[1:, :]))
    skl = orth + diag * math.sqrt(2)
    area = float(cov.sum())
    t['strokeMm'] = float(area / max(1.0, skl) / R)
    t['strokeMmPixels'] = float(area / max(1, n_sk) / R)
    return t


def ink_rgb(P):
    paper = {'white': (246, 246, 243), 'cream': (247, 240, 222), 'ruled': (247, 247, 244)}[P['stock']]
    return np.array(paper, np.float64), np.array(P['ink'], np.float64)


def luma(c):
    return 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]


def page_rgb(P, pg, rng):
    W, H, cov = pg['W'], pg['H'], pg['cov']
    paper, ink = ink_rgb(P)
    img = np.ones((H, W, 3)) * paper
    # the paper's own unevenness
    low = ndi.gaussian_filter(rng.normal(0, 1, (H // 24 + 1, W // 24 + 1)), 3)
    low = np.kron(low, np.ones((24, 24)))[:H, :W]
    img *= (1 + 0.012 * low / max(1e-6, low.std()))[..., None]
    if P['stock'] == 'ruled':
        # the rules a notebook has, every `rule` mm through the first line's baseline (the writing sits on them), from the top to near
        # the foot; a red margin line 30 mm in
        dark = P.get('ruleDark', False)
        blue, a = (np.array([90, 120, 180.0]), 0.85) if dark else (np.array([150, 185, 228.0]), 0.75)
        step = P.get('rule', P['spacing']) * R
        y = pg['lines'][0]['y0']
        while y - step > 12 * R:
            y -= step
        while y < H - 10 * R:
            y0 = int(round(y - 0.13 * R)); y1 = int(round(y + 0.13 * R))
            img[y0:y1 + 1, :] = img[y0:y1 + 1, :] * (1 - a) + blue * a
            y += step
        mx = int(round(30 * R))
        red, ra = (np.array([200, 60, 60.0]), 0.85) if dark else (np.array([226, 118, 118.0]), 0.7)
        img[:, mx - 2:mx + 2] = img[:, mx - 2:mx + 2] * (1 - ra) + red * ra
    # the ink over the paper: multiplied, with a ballpoint's slight unevenness
    tex = 1 - 0.12 * np.clip(ndi.gaussian_filter(rng.normal(0, 1, (H, W)), 1.2) * 2.5, -1, 1)
    c = np.clip(cov * tex, 0, 1)[..., None]
    img = img * (1 - c * (1 - ink / paper))
    return np.clip(img, 0, 255)


# ---------------------------------------------------------------- the camera
def look_at(C, target, roll, f, Wp, Hp):
    C = np.asarray(C, float)
    z = np.array([target[0], target[1], 0.0]) - C
    z /= np.linalg.norm(z)
    x = np.array([1.0, 0, 0]) - z[0] * z
    x /= np.linalg.norm(x)
    y = np.cross(z, x)
    r = math.radians(roll)
    x, y = math.cos(r) * x + math.sin(r) * y, -math.sin(r) * x + math.cos(r) * y
    Rm = np.stack([x, y, z])

    def at(X, Y):
        d = np.stack([np.asarray(X, float) - C[0], np.asarray(Y, float) - C[1], np.full_like(np.asarray(X, float), -C[2])])
        Pc = np.tensordot(Rm, d, axes=1)
        return f * Pc[0] / Pc[2] + Wp / 2, f * Pc[1] / Pc[2] + Hp / 2

    def back(u, v):
        d = np.tensordot(Rm.T, np.stack([(u - Wp / 2) / f, (v - Hp / 2) / f, np.ones_like(u)]), axes=1)
        k = -C[2] / d[2]
        return C[0] + k * d[0], C[1] + k * d[1]
    return at, back


def desk(Hp, Wp, rng):
    """a wooden desk: grain along x, darker than paper"""
    yy, xx = np.mgrid[0:Hp, 0:Wp].astype(np.float64)
    grain = np.sin(yy / 9.0 + 2.5 * np.sin(xx / 210.0) + ndi.gaussian_filter(rng.normal(0, 1, (Hp, Wp)), 18) * 9)
    base = np.array([128, 92, 62.0])
    img = base[None, None, :] * (0.92 + 0.08 * grain[..., None])
    return img


def photograph(page, Pmm, take, rng, Wp=2800, Hp=2100):
    """the page (H × W × 3 at R px/mm, its size Pmm) on a desk through a pinhole camera — a phone's main camera (26 mm), held so that the
    page fills most of the frame, a little to one side and tilted; 'close': the 2× lens (52 mm) near the writing, the page's edges out of
    the frame; 'sideways': the phone turned a quarter. Returns the photo and the page's corners in it."""
    Hpg, Wpg = page.shape[:2]
    Wmm, Hmm = Pmm
    portrait = take != 'sideways'
    if portrait:
        Wp, Hp = Hp, Wp
    f35 = 52.0 if take == 'close' else 26.0
    f = f35 * math.hypot(Wp, Hp) / 43.267
    cx, cy = Wmm / 2, Hmm / 2
    # the distance at which the page's long side fills 86 % of the photo's long side (a close-up: 24 px a mm)
    dist = f / (0.86 * max(Wp, Hp) / Hmm) if take != 'close' else f / 24.0
    if take == 'close':
        C, target, roll = (cx + 4, cy - 40, -dist), (cx - 2, cy - 42), 1.5
    elif take == 'sideways':
        C, target, roll = (cx + 0.06 * dist, cy + 0.10 * dist, -dist), (cx, cy + 2), 90.0 + 3.0
    else:
        C, target, roll = (cx - 0.05 * dist, cy + 0.14 * dist, -dist), (cx, cy + 3), -2.5
    at, back = look_at(C, target, roll, f, Wp, Hp)
    vv, uu = np.mgrid[0:Hp, 0:Wp].astype(np.float64)
    X, Y = back(uu + 0.5, vv + 0.5)
    col, row = X * R - 0.5, Y * R - 0.5
    inside = (col >= 0) & (row >= 0) & (col <= Wpg - 1) & (row <= Hpg - 1)
    # the page drawn smaller first where the camera sees it at less than its own resolution (no aliasing)
    scale = np.median(np.hypot(*np.gradient(col)) )
    src = page
    if scale > 1.2:
        s = float(scale) * 0.45
        src = np.stack([ndi.gaussian_filter(page[..., c], s) for c in range(3)], -1)
    out = desk(Hp, Wp, rng)
    for c in range(3):
        v = map_coordinates(src[..., c], [row, col], order=1, cval=0.0)
        out[..., c] = np.where(inside, v, out[..., c])
    # a soft edge on the page (the paper's thickness) and its shadow on the desk
    # light: brighter towards one corner, a phone's shadow
    light = 0.86 + 0.16 * (1 - (vv / Hp) * 0.6 - (uu / Wp) * 0.4)
    sh = np.exp(-(((uu - Wp * 0.85) / (Wp * 0.18)) ** 2 + ((vv - Hp * 0.95) / (Hp * 0.12)) ** 2))
    light *= 1 - 0.18 * sh
    out *= light[..., None]
    corners = [at(0, 0), at(Wmm, 0), at(Wmm, Hmm), at(0, Hmm)]
    return out, [float(v) for c in corners for v in c]


def save_jpeg(rgb, path, blur=0.7, noise=2.0, quality=86, rng=None):
    im = np.clip(rgb, 0, 255)
    im = np.stack([ndi.gaussian_filter(im[..., c], blur) for c in range(3)], -1)
    im = im + rng.normal(0, noise, im.shape)
    Image.fromarray(np.clip(np.rint(im), 0, 255).astype(np.uint8)).save(path, quality=quality, optimize=True)


def main():
    os.makedirs(OUT, exist_ok=True)
    truth = {}
    only = sys.argv[1:]
    for P in PAGES:
        if only and P['name'] not in only:
            continue
        rng = np.random.default_rng(20261129 + P['seed'])
        pg = write_page(P, rng)
        t = page_truth(P, pg)
        rgb = page_rgb(P, pg, rng)
        path = os.path.join(OUT, P['name'] + '.jpg')
        info = dict(paper=P['paper'], paperMm=list(P['mm']), font=P['font'], take=P['take'], stock=P['stock'])
        if P['take'] == 'scan':
            # scanned at 300 dpi: the page alone, the picture its own size
            dpi = 300 / 25.4
            w, h = int(round(P['mm'][0] * dpi)), int(round(P['mm'][1] * dpi))
            im = Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8)).resize((w, h), Image.LANCZOS)
            save_jpeg(np.asarray(im, np.float64), path, blur=0.4, noise=1.2, quality=84, rng=rng)
            info['corners'] = [0, 0, w, 0, w, h, 0, h]
            info['turns'] = 0
        else:
            photo, corners = photograph(rgb, P['mm'], P['take'], rng)
            save_jpeg(photo, path, rng=rng)
            info['corners'] = [round(v, 2) for v in corners]
            info['turns'] = 1 if P['take'] == 'sideways' else 0
        # darkness of the ink against the paper
        paper, ink = ink_rgb(P)
        t['darkness'] = float(1 - luma(ink) / luma(paper))
        # loops: holes in the ink by zone (the zone of the hole's middle against its word's baseline and mean line)
        ink_m = pg['cov'] > 0.5
        up, mid, low = [], [], []
        for (hx, hy, hw, hh, a) in holes(ink_m):
            if a < (0.25 * R) ** 2 * 0.5:
                continue
            i = pg['wid'][int(round(hy)), int(round(hx))]
            # the word whose box holds it
            cands = [w for w in pg['words'] if w['box'][0] <= hx <= w['box'][2] and w['box'][1] <= hy <= w['box'][3]]
            if not cands:
                continue
            w = min(cands, key=lambda w: abs(w['yb'] - hy))
            _, b0, xh = ink_zone(P, pg, w['scale'])
            base = w['yb'] + math.tan(-math.radians(w['theta'])) * (hx - w['x']) + b0
            if hy < base - xh - 0.15 * xh:
                up.append((hw / R, hh / R))
            elif hy > base + 0.15 * xh:
                low.append((hw / R, hh / R))
            else:
                mid.append((hw / R, hh / R))
        t['loops'] = dict(upper=len(up), middle=len(mid), lower=len(low),
                          upperW=float(np.median([u[0] for u in up])) if up else None, upperH=float(np.median([u[1] for u in up])) if up else None,
                          lowerW=float(np.median([u[0] for u in low])) if low else None, lowerH=float(np.median([u[1] for u in low])) if low else None)
        truth[P['name']] = dict(info, **{k: (round(v, 4) if isinstance(v, float) else v) for k, v in t.items()})
        print(P['name'], json.dumps({k: truth[P['name']][k] for k in ('lines', 'words', 'xHeightMm', 'slantDeg', 'wordGapMm', 'joined', 'lineSpacingMm', 'baselineDeg', 'leftMarginMm', 'strokeMm', 'darkness')}))
    tp = os.path.join(OUT, 'truth.json')
    if only and os.path.exists(tp):
        old = json.load(open(tp))
        old.update(truth)
        truth = old
    json.dump(truth, open(tp, 'w'), indent=1)


if __name__ == '__main__':
    main()
