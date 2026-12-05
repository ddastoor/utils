#!/usr/bin/env bash
# Builds src/wasm/bin/subsync.wasm from wasm/subsync (Rust): subtitle files read and their times rewritten in place (SRT, WebVTT,
# ASS / SSA, SBV, MicroDVD), Firefox's encoding detector (chardetng) for files that are not UTF-8, ffsubsync's alignment ported
# (realfft / rustfft for the cross-correlation), a streaming resampler (audio.wasm's kernel) and the voice detector Earshot 2.0
# (pykeio; a small neural network in pure Rust). crates.io sources verified by Cargo.lock.
#   wasm/subsync/build.sh        (needs: rustup target add wasm32-wasip1)
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"; ROOT="$(cd "$HERE/../.." && pwd)"
cd "$HERE"
# built for size: the FFT library is generic over every algorithm, and a third of the module is the encoding detector's tables;
# with WebAssembly SIMD (the voice detector's fast path, as imgproc's -msimd128)
RUSTFLAGS="-C target-feature=+simd128" cargo build --release --locked --target wasm32-wasip1 --config 'profile.release.opt-level="s"'
cp target/wasm32-wasip1/release/subsync.wasm "$ROOT/src/wasm/bin/subsync.wasm"
ls -l "$ROOT/src/wasm/bin/subsync.wasm"
