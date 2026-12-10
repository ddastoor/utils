# Open Location Code (Plus Codes) — Google's C implementation, vendored

`olc.c`, `olc.h` and `olc_private.h` are Google's C implementation of Open Location Code ("Plus Codes"), version 1.0.0, from
the `c/src/` folder of github.com/google/open-location-code (branch `main`, fetched 5 Dec 2026 from
raw.githubusercontent.com — github.com itself cannot be reached from where the site is built). `LICENSE` is that repository's
licence: Apache-2.0. The files are kept here exactly as fetched:

| File | SHA-256 |
|---|---|
| `olc.c` | `9e877a42cf198a943d334298abf3e8f0938e958980d004cdf78ad2922ed57fef` |
| `olc.h` | `fee28f146ec4c588a8cf294558287d06bafde1573bfc0ffcce5166f3c6b9214a` |
| `olc_private.h` | `5a740823fd0597b70e1bde99a6db5120b0136b752c2f7dcfc1499efc4810dff3` |
| `LICENSE` | `cfc7749b96f63bd31c3c42b5c471bf756814053e847c10f3eb003417bc523d30` |

**Our one change, made by `../build.sh` on a copy as it builds** (Apache-2.0 §4(b): the built module carries a changed
`olc.c`, and this says so): `OLC_LocationToIntegers` turns degrees into the integers the code is made from with
`floorl(degrees × precision)`. A coordinate typed as a decimal is stored a hair off it — 40.6 is 40.59999999999999716… — and
`floorl(40.6 × 2.5e7)` gives 1014999999 where the decimal gives 1015000000: the code lands one cell to the south. Google's own
test data (`test_data/encoding.csv`, its integer columns) asks for the decimal's value, and 13 of its 302 encodings fail with
`floorl`. The build replaces the two `floorl(…)` calls with `olc_exact_floor(…)` (`../olc_exact.h`): the product of the
number and the precision is worked out exactly (the double's 53-bit significand times the precision, in 128-bit integers)
and floored — except when the next whole number above it lies within half of the number's last place times the precision,
that is, when that cell edge, written as a decimal, is stored as this very double: then the number is taken as the edge
(the decimal typed was the edge itself). All 302 pass with it, and every integer of the 1,414 points of
`tests/fixtures/plus/reference.json` is the typed decimal's, worked out exactly in Python's `decimal`
(`tests/unit/digipin.test.mjs`).

**Two faults of `olc.c` that `../codes.c` works around** (not changed in the file; both worth reporting upstream):
- a longitude of exactly −540°, −900° … : `OLC_LocationToIntegers` takes the remainder of a longitude below −180° and adds
  360°, so a remainder of 0 comes out as 360° — one column past the last (the first longitude digit reads "W", which no code
  has). `codes.c` takes 360° off it: the same place as −180°, as Google's Python encodes it.
- a 15-digit code shortened lost its last digit: `analyse()` caps a code's size at 15 characters, forgetting the "+", and
  `OLC_Shorten` copies the code up to that size. `codes.c` takes the shortened code's tail from the code itself.

**To update:** fetch the three files (and the test data in `tests/fixtures/plus/`) again from the repository, put their
SHA-256 here and in `../build.sh`, check that the two `floorl` lines the build replaces are still there, build, run
`node tests/unit.mjs digipin`.
