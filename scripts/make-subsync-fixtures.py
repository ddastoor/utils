#!/usr/bin/env python3
"""Test material of Subtitle Sync (tests/fixtures/subsync/), made here from real speech: LibriSpeech's utterances (CC BY 4.0 — the
"librispeech_asr_dummy" sample of Hugging Face's test data, one narrator, 73 utterances; the parquet is fetched at a pinned revision
and checked by SHA-256) placed at known times in an "episode" with title music, a music bed under some scenes, a montage without
speech, a door slamming, room tone and closing music. Every cue's true time is written to truth.json; the subtitle files are those
times in five formats, and moved, stretched or cut the ways subtitles go wrong:

- episode.mp4       320 × 180 at 5 fps (a slate), AAC mono 64 kb/s at 48 kHz: the episode (about 3 minutes 40)
- episode-cut.m4a   AAC mono 48 kb/s at 44.1 kHz, no picture: the same with an 18-s advert (music and speech nobody subtitled) and a
                    second before it put in after the ninth utterance — subtitles made for the episode are 19 s early from there on
- episode.srt, .vtt, .ass, .sbv, .sub (MicroDVD at 23.976 fps): the true times, with the formats' own markup and settings
- late.srt          every cue 4.25 s late
- pal.srt           made for a 23.976-fps release, played at 25 fps: every time × 25 / 23.976, and 0.8 s late
- early-cp1252.srt  every cue 3.1 s early, Windows-1252 with CRLF line ends (café, naïve, résumé, an en dash)
- utf16.srt         every cue 1.5 s late, UTF-16 LE with a byte-order mark
- fr.srt            the true times with other words (a reference in another language)

    python3 scripts/make-subsync-fixtures.py      (needs NumPy, pyarrow and ffmpeg; fetches 9.2 MB from huggingface.co once)
"""
import hashlib, json, os, subprocess, tempfile, urllib.request
import numpy as np
import pyarrow.parquet as pq

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
OUT = os.path.join(ROOT, 'tests', 'fixtures', 'subsync')
CACHE = os.path.join(ROOT, 'node_modules', '.cache', 'superutils-assets')
REV = '5be91486e11a2d616f4ec5db8d3fd248585ac07a'
URL = f'https://huggingface.co/datasets/hf-internal-testing/librispeech_asr_dummy/resolve/{REV}/clean/validation-00000-of-00001.parquet'
SHA = '4e69a06fa5edc90921e5e7e39a7084881f8b3ed9c805c574f4f39c6fde27c603'
SR = 48000
FPS_SUB = 23.976

rng = np.random.default_rng(64)


def parquet():
    os.makedirs(CACHE, exist_ok=True)
    p = os.path.join(CACHE, f'librispeech-dummy-{SHA[:12]}.parquet')
    if not os.path.exists(p):
        with urllib.request.urlopen(URL) as r:
            data = r.read()
        if hashlib.sha256(data).hexdigest() != SHA:
            raise SystemExit('the parquet is not the one pinned')
        with open(p, 'wb') as f:
            f.write(data)
    return pq.read_table(p).to_pylist()


def decode(flac: bytes) -> np.ndarray:
    with tempfile.NamedTemporaryFile(suffix='.flac') as t:
        t.write(flac); t.flush()
        raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', t.name, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'],
                             check=True, capture_output=True).stdout
    return np.frombuffer(raw, np.float32).astype(np.float64)


def rms(x):
    return float(np.sqrt(np.mean(x * x))) if len(x) else 0.0


def trim(x):
    """the speech inside an utterance: frames of 20 ms above the peak frame's level − 35 dB (and −50 dBFS)"""
    f = SR // 50
    n = len(x) // f
    e = np.sqrt(np.mean(x[:n * f].reshape(n, f) ** 2, axis=1) + 1e-12)
    th = max(e.max() * 10 ** (-35 / 20), 10 ** (-50 / 20))
    on = np.nonzero(e > th)[0]
    return on[0] * f, (on[-1] + 1) * f


def sentence(t: str) -> str:
    s = t.lower().replace(' i ', ' I ').replace(" i'", " I'")
    s = s[0].upper() + s[1:]
    return s + '.'


def wrap(s: str, width=42):
    words, lines, cur = s.split(), [], ''
    for w in words:
        if cur and len(cur) + 1 + len(w) > width:
            lines.append(cur); cur = w
        else:
            cur = f'{cur} {w}' if cur else w
    lines.append(cur)
    if len(lines) > 2:   # two lines at most: the rest joins the second
        lines = [lines[0], ' '.join(lines[1:])]
    return lines


def music(seconds, level_db, seed):
    """a pad of chords (C, Am, F, G) with a soft kick on each beat, at level_db dBFS RMS"""
    r = np.random.default_rng(seed)
    n = int(seconds * SR)
    t = np.arange(n) / SR
    chords = [[261.63, 329.63, 392.0], [220.0, 261.63, 329.63], [174.61, 220.0, 261.63], [196.0, 246.94, 293.66]]
    x = np.zeros(n)
    bar = 2.0
    for k in range(int(np.ceil(seconds / bar))):
        a, b = int(k * bar * SR), min(n, int((k + 1) * bar * SR))
        if a >= n:
            break
        tt = t[a:b] - k * bar
        env = np.minimum(1, tt / 0.3) * np.minimum(1, (bar - tt) / 0.3)
        for f in chords[k % 4]:
            for h, g in ((1, 1.0), (2, 0.35), (3, 0.15)):
                x[a:b] += g * env * np.sin(2 * np.pi * f * h * tt + r.uniform(0, 6.28))
    beat = 0.5
    for k in range(int(seconds / beat)):
        a = int(k * beat * SR)
        m = min(n - a, int(0.18 * SR))
        tt = np.arange(m) / SR
        x[a:a + m] += 1.8 * np.exp(-tt / 0.05) * np.sin(2 * np.pi * (55 + 60 * np.exp(-tt / 0.02)) * tt)
    return x * (10 ** (level_db / 20) / max(rms(x), 1e-9))


def door(seed):
    r = np.random.default_rng(seed)
    m = int(0.35 * SR)
    tt = np.arange(m) / SR
    x = r.standard_normal(m) * np.exp(-tt / 0.06)
    x = np.convolve(x, np.ones(24) / 24, mode='same')            # a thud more than a hiss
    return x * (10 ** (-16 / 20) / rms(x))


def build(rows, advert=False):
    """the episode's sound and its cues (times in s). advert: an 18-s advert put in after the ninth utterance"""
    global rng
    rng = np.random.default_rng(64)   # both versions on one timeline up to the advert
    pick = [r for r in rows if 3.0 <= len(decode_cache(r)) / SR <= 13.0][:17]
    spare = [r for r in rows if r not in pick][0]
    parts, cues, t = [], [], 0.0
    log = {'utterances': []}

    def put(x, at):
        parts.append((int(round(at * SR)), x))

    intro = 9.0
    put(music(intro, -18, 1), 0.0)
    cues.append({'start': 0.6, 'end': 8.4, 'text': ['[Music]'], 'speech': False})
    t = intro + 0.8
    for i, r in enumerate(pick):
        x = decode_cache(r)
        x = x * (10 ** (-20 / 20) / rms(x[slice(*trim(x))]))
        a, b = trim(x)
        gap = float(rng.uniform(0.9, 3.2))
        at = t + gap
        put(x, at)
        s0, s1 = at + a / SR, at + b / SR
        log['utterances'].append({'id': r['id'], 'speech': [round(s0, 3), round(s1, 3)]})
        words = sentence(r['text'])
        lead, tail = float(rng.uniform(0.05, 0.15)), float(rng.uniform(0.2, 0.45))
        if s1 - s0 > 6.5:   # two cues, split at the word nearest the middle of the characters
            w = words.split()
            half = len(words) / 2
            acc, cut = 0, 1
            for j, ww in enumerate(w):
                acc += len(ww) + 1
                if acc >= half:
                    cut = j + 1; break
            m = s0 + (s1 - s0) * (len(' '.join(w[:cut])) + 1) / (len(words) + 1)
            cues.append({'start': s0 - lead, 'end': m - 0.08, 'text': wrap(' '.join(w[:cut])), 'speech': True})
            cues.append({'start': m + 0.04, 'end': s1 + tail, 'text': wrap(' '.join(w[cut:])), 'speech': True})
        else:
            cues.append({'start': s0 - lead, 'end': s1 + tail, 'text': wrap(words), 'speech': True})
        t = at + len(x) / SR
        if 3 <= i <= 7:   # a music bed under these scenes
            put(music(len(x) / SR + gap + 0.5, -32, 10 + i), at - gap)
        if i == 4:        # a door slams in the gap after
            d0 = t + 0.4
            put(door(5), d0)
            cues.append({'start': d0 - 0.1, 'end': d0 + 1.0, 'text': ['[Door slams]'], 'speech': False})
            t = d0 + 0.6
        if i == 6:        # a montage: music, no speech
            m0 = t + 1.0
            put(music(11.0, -17, 3), m0)
            cues.append({'start': m0 + 0.5, 'end': m0 + 10.0, 'text': ['♪ ♪'], 'speech': False})
            t = m0 + 11.0
        if i == 8 and advert:
            a0 = t + 1.0
            log['advert'] = [round(a0, 3), 18.0]
            log['advertShift'] = 19.0          # the second before it and the advert: what follows comes 19 s later
            log['firstAfter'] = len(cues)      # the first cue after it
            put(music(18.0, -19, 4), a0)
            y = decode_cache(spare)
            y = y * (10 ** (-18 / 20) / rms(y))
            put(y[: int(9 * SR)], a0 + 4.0)
            t = a0 + 18.0
    credits = t + 1.2
    put(music(9.0, -18, 2), credits)
    cues.append({'start': credits + 0.5, 'end': credits + 6.0, 'text': ['Subtitles by SuperUtils - superutils.example'], 'speech': False})
    total = credits + 9.5
    x = np.zeros(int(total * SR) + SR)
    for at, y in parts:
        x[at:at + len(y)] += y[: max(0, len(x) - at)]
    noise = np.cumsum(rng.standard_normal(len(x)))              # room tone: brown noise, high-passed a little
    noise -= np.convolve(noise, np.ones(4800) / 4800, mode='same')
    x += noise * (10 ** (-44 / 20) / rms(noise))
    x = x[: int(total * SR)]
    peak = np.max(np.abs(x))
    if peak > 0.98:
        x *= 0.98 / peak
    log['duration'] = round(total, 3)
    return x.astype(np.float32), cues, log


_cache = {}
def decode_cache(r):
    if r['id'] not in _cache:
        _cache[r['id']] = decode(r['audio']['bytes'])
    return _cache[r['id']]


# ------------------------------------------------------------------------------------------------ writers
def hms(t, sep=',', cs=False):
    t = max(0.0, t)
    if cs:
        c = int(round(t * 100)); h, c = divmod(c, 360000); m, c = divmod(c, 6000); s, c = divmod(c, 100)
        return f'{h}:{m:02d}:{s:02d}.{c:02d}'
    ms = int(round(t * 1000)); h, ms = divmod(ms, 3600000); m, ms = divmod(ms, 60000); s, ms = divmod(ms, 1000)
    return f'{h:02d}:{m:02d}:{s:02d}{sep}{ms:03d}'


def srt(cues, nl='\n'):
    out = []
    for i, c in enumerate(cues):
        lines = list(c['text'])
        if i == 3:
            lines = [f'<i>{x}</i>' for x in lines]
        if i == 6:
            lines[0] = f'<font color="#ffff00">{lines[0]}</font>'
        out += [str(i + 1), f"{hms(c['start'])} --> {hms(c['end'])}", *lines, '']
    return nl.join(out) + nl


def vtt(cues):
    out = ['WEBVTT - made by scripts/make-subsync-fixtures.py', '', 'NOTE the times are the truth of truth.json', '',
           'STYLE', '::cue(.yellow) { color: yellow; }', '']
    for i, c in enumerate(cues):
        a, b = hms(c['start'], '.'), hms(c['end'], '.')
        if i % 5 == 2:   # the short form, without the hours
            a, b = a[3:], b[3:]
        if i % 4 == 0:
            out.append(f'cue-{i + 1}')
        settings = ' line:85% align:center' if i % 3 == 1 else ''
        lines = list(c['text'])
        if i == 5:
            lines[0] = f'<v Narrator>{lines[0]}'
        if i == 7:
            lines = [f'<c.yellow>{x}</c>' for x in lines]
        out += [f'{a} --> {b}{settings}', *lines, '']
    return '\n'.join(out) + '\n'


def ass(cues):
    head = ['[Script Info]', '; made by scripts/make-subsync-fixtures.py', 'Title: Episode', 'ScriptType: v4.00+', 'PlayResX: 640',
            'PlayResY: 360', 'WrapStyle: 0', '', '[V4+ Styles]',
            'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, '
            'StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
            'Style: Default,Arial,22,&H00FFFFFF,&H000000FF,&H00000000,&H64000000,0,0,0,0,100,100,0,0,1,1.5,0.5,2,20,20,18,1',
            'Style: Sign,Arial,18,&H0000FFFF,&H000000FF,&H00000000,&H64000000,1,0,0,0,100,100,0,0,1,1,0,8,20,20,18,1', '',
            '[Events]', 'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text']
    ev = []
    for i, c in enumerate(cues):
        style = 'Default' if c['speech'] else 'Sign'
        text = '\\N'.join(c['text'])
        if i == 3:
            text = '{\\i1}' + text + '{\\i0}'
        ev.append(f"Dialogue: 0,{hms(c['start'], cs=True)},{hms(c['end'], cs=True)},{style},{'Narrator' if c['speech'] else ''},0,0,0,,{text}")
    ev.insert(4, 'Comment: 0,0:00:00.00,0:00:00.00,Default,,0,0,0,,a comment line is not shown')
    return '\n'.join(head + ev) + '\n'


def sbv(cues):
    out = []
    for c in cues:
        a, b = hms(c['start'], '.'), hms(c['end'], '.')
        out += [f'{a[1:]},{b[1:]}', *c['text'], '']
    return '\n'.join(out) + '\n'


def microdvd(cues):
    out = ['{1}{1}' + str(FPS_SUB)]
    for i, c in enumerate(cues):
        a, b = int(round(c['start'] * FPS_SUB)), int(round(c['end'] * FPS_SUB))
        text = '|'.join(c['text'])
        if i == 3:
            text = '{y:i}' + text
        out.append(f'{{{a}}}{{{b}}}{text}')
    return '\n'.join(out) + '\n'


def moved(cues, k=1.0, d=0.0):
    return [{**c, 'start': c['start'] * k + d, 'end': c['end'] * k + d} for c in cues]


def main():
    os.makedirs(OUT, exist_ok=True)
    rows = parquet()
    x, cues, log = build(rows)
    xc, cues_c, log_c = build(rows, advert=True)
    with tempfile.TemporaryDirectory() as tmp:
        raw = os.path.join(tmp, 'a.f32')
        x.tofile(raw)
        dur = len(x) / SR
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'lavfi', '-i', f'color=c=0x1d2433:s=320x180:r=5:d={dur:.3f}',
                        '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', raw, '-c:v', 'libx264', '-preset', 'medium', '-crf', '32',
                        '-g', '50', '-pix_fmt', 'yuv420p', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709',
                        '-c:a', 'aac', '-b:a', '64k', '-shortest', '-movflags', '+faststart', os.path.join(OUT, 'episode.mp4')], check=True)
        rawc = os.path.join(tmp, 'c.f32')
        xc.tofile(rawc)
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', rawc, '-ar', '44100',
                        '-c:a', 'aac', '-b:a', '48k', '-movflags', '+faststart', os.path.join(OUT, 'episode-cut.m4a')], check=True)
    w = lambda name, text, enc='utf-8': open(os.path.join(OUT, name), 'w', encoding=enc, newline='').write(text)
    w('episode.srt', srt(cues))
    w('episode.vtt', vtt(cues))
    w('episode.ass', ass(cues))
    w('episode.sbv', sbv(cues))
    w('episode.sub', microdvd(cues))
    w('late.srt', srt(moved(cues, d=4.25)))
    w('pal.srt', srt(moved(cues, k=25 / FPS_SUB, d=0.8)))
    fancy = [{**c, 'text': ['[Music]']} if c['text'] == ['♪ ♪'] else dict(c) for c in cues]   # no ♪ in Windows-1252
    for i, word in ((2, 'café'), (5, 'naïve'), (9, 'résumé – fine')):
        fancy[i] = {**fancy[i], 'text': fancy[i]['text'][:-1] + [fancy[i]['text'][-1] + f' ({word})']}
    w('early-cp1252.srt', srt(moved(fancy, d=-3.1), nl='\r\n'), 'cp1252')
    with open(os.path.join(OUT, 'utf16.srt'), 'wb') as f:
        f.write(b'\xff\xfe' + srt(moved(cues, d=1.5)).encode('utf-16-le'))
    fr = [{**c, 'text': [f'Réplique {i + 1} : la traduction'] if c['speech'] else c['text']} for i, c in enumerate(cues)]
    w('fr.srt', srt(fr))
    r3 = lambda v: round(v, 3)
    truth = {
        'note': 'times in seconds; "cues" are the true times of every cue of episode.srt in order (speech: a line of dialogue)',
        'duration': log['duration'], 'cutDuration': log_c['duration'], 'advert': log_c['advert'],
        'cut': {'shift': log_c['advertShift'], 'firstCueAfter': log_c['firstAfter'],
                'note': 'episode-cut.m4a: every cue from firstCueAfter on is shift s later than in episode.srt'},
        'cues': [{'start': r3(c['start']), 'end': r3(c['end']), 'speech': c['speech'], 'text': c['text']} for c in cues],
        'utterances': log['utterances'],
        'variants': {
            'late.srt': {'scale': 1, 'offset': 4.25}, 'pal.srt': {'scale': 25 / FPS_SUB, 'offset': 0.8},
            'early-cp1252.srt': {'scale': 1, 'offset': -3.1, 'encoding': 'windows-1252', 'eol': 'crlf'},
            'utf16.srt': {'scale': 1, 'offset': 1.5, 'encoding': 'utf-16le'}, 'fr.srt': {'scale': 1, 'offset': 0},
            'episode.sub': {'fps': FPS_SUB}, 'episode.ass': {'precision': 'centiseconds'},
        },
    }
    with open(os.path.join(OUT, 'truth.json'), 'w') as f:
        json.dump(truth, f, indent=1, ensure_ascii=False)
    assert [c['start'] for c in cues_c][:5] == [c['start'] for c in cues][:5]
    print(f"episode {log['duration']} s, {len(cues)} cues; cut version {log_c['duration']} s, advert at {log_c['advert']}")


if __name__ == '__main__':
    main()
