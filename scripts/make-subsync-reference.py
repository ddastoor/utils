#!/usr/bin/env python3
"""The independent readings Subtitle Sync's unit suite is held to (tests/fixtures/subsync/), from the fixtures that
scripts/make-subsync-fixtures.py made:

  voice-episode.u8, voice-cut.u8   the voice detector's signal of episode.mp4 and episode-cut.m4a, one byte every 10 ms
                                   (probability × 255): the sound decoded at 16 kHz by FFmpeg, scored by Earshot 2.0.0 built
                                   for this machine (scripts/earshot-ref — its own SIMD path), the 16-ms scores put on
                                   ffsubsync's 10-ms grid as the tab does (each 10 ms the mean of the frames over it, the
                                   detector's delay of 32 ms taken off)
  clip16k.wav                      10 s of the episode at 16 kHz (music, a door, speech) for the detector held score by score
  reference.json                   pysubs2's reading of every subtitle file; Earshot's scores of clip16k.wav; ffsubsync's
                                   own aligners (FFTAligner over its frame-rate ratios, compute_split_offsets) on the
                                   signals above and its own reading of the subtitles; a reference-subtitles run

Run with a Python that has ffsubsync 0.5.1 (it brings pysubs2, srt and numpy) and with FFmpeg and Cargo on the PATH:
    python3 -m venv V && V/bin/pip install ffsubsync==0.5.1
    V/bin/python -I scripts/make-subsync-reference.py
"""
import json
import os
import subprocess
import sys
import tempfile
import wave

import numpy as np
import pysubs2

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
FX = os.path.join(ROOT, 'tests', 'fixtures', 'subsync')
REF = os.path.join(HERE, 'earshot-ref')

RATE = 100
FRAME = 256
SR = 16000
LAG = 0.032   # src/lib/subtitles.ts VOICE_LAG
MAX_OFFSET = 60.0

import ffsubsync  # noqa: E402
from ffsubsync.aligners import FFTAligner  # noqa: E402
from ffsubsync.constants import FRAMERATE_RATIOS  # noqa: E402
from ffsubsync.speech_transformers import make_subtitle_speech_pipeline  # noqa: E402
from ffsubsync.split_aligner import compute_split_offsets  # noqa: E402

assert ffsubsync.__version__.startswith('0.5.1'), ffsubsync.__version__
assert pysubs2.VERSION == '1.9.1', pysubs2.VERSION


def earshot_tool():
    subprocess.run(['cargo', 'build', '--release', '--locked', '--manifest-path', os.path.join(REF, 'Cargo.toml')], check=True)
    return os.path.join(REF, 'target', 'release', 'earshot-ref')


def decode16k(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'],
                         check=True, capture_output=True).stdout
    return np.frombuffer(raw, dtype='<f4').copy()


def scores(tool, x):
    with tempfile.NamedTemporaryFile(suffix='.f32', delete=False) as f:
        f.write(x.astype('<f4').tobytes())
        name = f.name
    try:
        out = subprocess.run([tool, name], check=True, capture_output=True, text=True).stdout
    finally:
        os.unlink(name)
    return [int(v) for v in out.split()]


def to_100hz(q15, n16):
    """the tab's at_100hz (wasm/subsync/src/vad.rs): each 10 ms the overlap-weighted mean of the 16-ms frames' scores"""
    s = np.array(q15, dtype=np.float64) / 32768.0
    dur = n16 / SR
    n = int(np.ceil(dur * 100.0))
    fd = FRAME / SR
    out = np.zeros(n)
    for i in range(n):
        a, b = i * 0.01 + LAG, (i + 1) * 0.01 + LAG
        k0, k1 = max(int(np.floor(a / fd)), 0), min(int(np.ceil(b / fd)), len(s))
        acc = w = 0.0
        for k in range(k0, k1):
            o = max(min(b, (k + 1) * fd) - max(a, k * fd), 0.0)
            acc += o * s[k]
            w += o
        out[i] = acc / w if w > 0 else 0.0
    return out


def pysubs2_reading(name, **kw):
    subs = pysubs2.load(os.path.join(FX, name), **kw)
    return [[e.start, e.end, bool(e.is_comment), e.plaintext] for e in subs.events]


def pipes(name, encoding):
    maker = make_subtitle_speech_pipeline(fmt='srt', encoding=encoding, scale_factor=None)
    ratios = [1.0] + list(FRAMERATE_RATIOS) + list(1.0 / np.array(FRAMERATE_RATIOS))
    out = []
    for r in ratios:
        p = maker(float(r))
        p.fit(os.path.join(FX, name))
        out.append((float(r), p))
    return out


def fft_runs(reference, pipes_, name):
    max_off = int(MAX_OFFSET * RATE)
    runs = []
    for r, p in pipes_:
        sub = p.transform(os.path.join(FX, name))
        score, off = FFTAligner(max_off).fit_transform(reference, sub, get_score=True)
        runs.append([r, int(off), float(score)])
    return runs


def split_runs(reference, pipes_, hard=True):
    ref = (reference >= 0.5).astype(float) if hard else reference
    runs = []
    for r, p in pipes_:
        offs, score = compute_split_offsets(ref, list(p.named_steps['scale'].subs_), sample_rate=RATE, start_seconds=0,
                                            split_penalty=5.0 * RATE, length_penalty=0.25, offset_step_samples=1.0,
                                            max_offset_samples=int(MAX_OFFSET * RATE), return_score=True, log_segments=False)
        runs.append([r, [float(o) for o in offs], float(score)])
    return runs


def main():
    tool = earshot_tool()
    ref = {'note': 'made by scripts/make-subsync-reference.py: pysubs2 ' + pysubs2.VERSION + ', ffsubsync ' + ffsubsync.__version__
           + ', Earshot 2.0.0 native (scripts/earshot-ref)', 'lag': LAG}

    # the voice signals
    signals = {}
    for name, out in [('episode.mp4', 'voice-episode.u8'), ('episode-cut.m4a', 'voice-cut.u8')]:
        x = decode16k(os.path.join(FX, name))
        q = scores(tool, x)
        sig = to_100hz(q, len(x))
        u8 = np.clip(np.round(sig * 255.0), 0, 255).astype(np.uint8)
        with open(os.path.join(FX, out), 'wb') as f:
            f.write(u8.tobytes())
        signals[out] = u8.astype(np.float64) / 255.0
        if name == 'episode.mp4':
            clip = x[6 * SR:16 * SR]
            pcm = np.clip(np.round(clip * 32768.0), -32768, 32767).astype('<i2')
            with wave.open(os.path.join(FX, 'clip16k.wav'), 'wb') as w:
                w.setnchannels(1)
                w.setsampwidth(2)
                w.setframerate(SR)
                w.writeframes(pcm.tobytes())
            # the detector held score by score on what the WAV holds (16-bit samples / 32768)
            ref['clipScores'] = scores(tool, pcm.astype(np.float32) / 32768.0)

    # pysubs2's reading
    ref['pysubs2'] = {
        'episode.srt': pysubs2_reading('episode.srt'),
        'episode.vtt': pysubs2_reading('episode.vtt'),
        'episode.ass': pysubs2_reading('episode.ass'),
        'episode.sub': pysubs2_reading('episode.sub'),   # its first line {1}{1}23.976 gives the rate (given one, pysubs2 reads that line as a cue)
        'late.srt': pysubs2_reading('late.srt'),
        'pal.srt': pysubs2_reading('pal.srt'),
        'early-cp1252.srt': pysubs2_reading('early-cp1252.srt', encoding='cp1252'),
        'utf16.srt': pysubs2_reading('utf16.srt', encoding='utf-16'),
        'fr.srt': pysubs2_reading('fr.srt'),
    }

    # ffsubsync's aligners on the same signals
    enc = {'early-cp1252.srt': 'cp1252', 'utf16.srt': 'utf-16'}
    ep = signals['voice-episode.u8']
    ref['fft'] = {name: fft_runs(ep, pipes(name, enc.get(name, 'utf-8')), name)
                  for name in ['episode.srt', 'late.srt', 'pal.srt', 'early-cp1252.srt', 'utf16.srt']}
    cut = signals['voice-cut.u8']
    cut_pipes = pipes('episode.srt', 'utf-8')
    ref['cutFft'] = fft_runs(cut, cut_pipes, 'episode.srt')
    ref['cutSplit'] = split_runs(cut, cut_pipes)

    # reference subtitles: fr.srt (in time) as the reference for late.srt and pal.srt
    fr = make_subtitle_speech_pipeline(fmt='srt', encoding='utf-8', scale_factor=1.0)
    fr.fit(os.path.join(FX, 'fr.srt'))
    fr_sig = fr.transform(os.path.join(FX, 'fr.srt'))
    ref['frSignal'] = [int(i) for i in np.flatnonzero(np.diff(np.concatenate([[0], (fr_sig > 0).astype(int), [0]])))]
    ref['subsRef'] = {}
    for name in ['late.srt', 'pal.srt']:
        ps = pipes(name, 'utf-8')
        inferred = float(fr.steps[-1][1].num_frames) / ps[0][1].steps[-1][1].num_frames
        maker = make_subtitle_speech_pipeline(fmt='srt', encoding='utf-8', scale_factor=None)
        p = maker(inferred)
        p.fit(os.path.join(FX, name))
        ref['subsRef'][name] = {'inferred': inferred, 'runs': fft_runs(fr_sig, ps + [(inferred, p)], name)}

    with open(os.path.join(FX, 'reference.json'), 'w') as f:
        json.dump(ref, f, indent=1)
    print('wrote', os.path.join(FX, 'reference.json'))


if __name__ == '__main__':
    sys.exit(main())
