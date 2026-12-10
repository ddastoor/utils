#!/usr/bin/env bash
# Builds src/wasm/bin/geo.wasm:
# - Charles Karney's geodesic.c 2.2 (GeographicLib's geodesic routines in C, MIT) + glue.c — the Coordinates tab's distances.
#   Source: the two files src/geodesic.c and src/geodesic.h of the PROJ 9.9.0 release (PROJ ships Karney's library
#   unmodified), from proj_9.9.0.orig.tar.gz in the Ubuntu archive; SHA-256 from Ubuntu's signed proj_9.9.0-1.dsc.
# - Google's Open Location Code in C (olc/, vendored, Apache-2.0 — olc/README.md) with our exact floor (olc_exact.h, put in
#   place of its two floorl() calls on a copy), and codes.c: DIGIPIN (India Post's, ported) and the Plus Codes' glue —
#   the DIGIPIN & Plus Codes tab.
#   ZIG=/path/to/zig wasm/geo/build.sh
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"; ROOT="$(cd "$HERE/../.." && pwd)"; ZIG="${ZIG:-zig}"
URL=http://archive.ubuntu.com/ubuntu/pool/universe/p/proj/proj_9.9.0.orig.tar.gz
SHA=791a0610547eeabb17006cfd49cdbd2034f3240f47ed5e88a1031811f4e2bcf3
WORK="${TMPDIR:-/tmp}/geo-build"; rm -rf "$WORK"; mkdir -p "$WORK"; cd "$WORK"
curl -fsSL --retry 4 -o src.tgz "$URL"
echo "$SHA  src.tgz" | sha256sum -c -
tar xzf src.tgz --wildcards '*/src/geodesic.c' '*/src/geodesic.h'
S="$WORK/proj-9.9.0/src"
grep -q 'GEODESIC_VERSION_MAJOR 2' "$S/geodesic.h" && grep -q 'GEODESIC_VERSION_MINOR 2' "$S/geodesic.h"
# Google's Open Location Code, as vendored (its hashes in olc/README.md), with the exact floor
( cd "$HERE/olc" && sha256sum -c - <<'SUMS'
9e877a42cf198a943d334298abf3e8f0938e958980d004cdf78ad2922ed57fef  olc.c
fee28f146ec4c588a8cf294558287d06bafde1573bfc0ffcce5166f3c6b9214a  olc.h
5a740823fd0597b70e1bde99a6db5120b0136b752c2f7dcfc1499efc4810dff3  olc_private.h
SUMS
)
cp "$HERE/olc/olc.c" "$WORK/olc.c"
sed -i -e 's/floorl(degrees->lat \* kGridLatPrecisionInverse)/olc_exact_floor(degrees->lat, kGridLatPrecisionInverse)/' \
       -e 's/floorl(degrees->lon \* kGridLonPrecisionInverse)/olc_exact_floor(degrees->lon, kGridLonPrecisionInverse)/' "$WORK/olc.c"
[ "$(grep -c 'olc_exact_floor(degrees->' "$WORK/olc.c")" = 2 ] && ! grep -q 'floorl' "$WORK/olc.c" || { echo "olc.c changed: the two floorl() calls were not found" >&2; exit 1; }
$ZIG cc --target=wasm32-wasi -O2 -ffp-contract=off -I"$HERE/olc" -include "$HERE/olc_exact.h" -c "$WORK/olc.c" -o "$WORK/olc.o"
OURS=("$HERE/glue.c" "$HERE/codes.c")
$ZIG cc --target=wasm32-wasi -mexec-model=reactor -O2 -ffp-contract=off -I"$S" -I"$HERE/olc" \
  "$S/geodesic.c" "${OURS[@]}" "$WORK/olc.o" \
  $(cat "${OURS[@]}" | grep -oE '^API [^(]*\b(g_[a-z0-9_]+)\(' | grep -oE 'g_[a-z0-9_]+' | sed 's/^/-Wl,--export=/' | tr '\n' ' ') \
  -Wl,--strip-all -Wl,-z,stack-size=65536 -o "$ROOT/src/wasm/bin/geo.wasm"
ls -l "$ROOT/src/wasm/bin/geo.wasm"
