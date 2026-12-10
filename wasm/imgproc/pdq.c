/* PDQ — Meta's perceptual hash of a picture (ThreatExchange; BSD, Meta Platforms), ported to C from the reference C++
 * (pdq/cpp/hashing/pdqhashing.cpp, downscaling/downscaling.cpp, hashing/torben.cpp as pdqhash 0.2.9 vendors them) line for
 * line: the same float arithmetic in the same order, so that a hash here is the reference's bit for bit (the unit suite holds
 * every hash to a native build of the reference, scripts/make-dupphotos-reference.py). The Duplicate Photo Finder's hash.
 *
 * A picture's luminance (0.299 R + 0.587 G + 0.114 B in float) is blurred by two passes of Jarosz's box filter and decimated
 * to 64 × 64; the 16 × 16 lowest frequencies of its DCT (skipping the constant one) are compared with their median: 256 bits.
 * The quality (0 – 100) counts the 64 × 64 picture's significant gradients: a flat picture's hash says little. The eight
 * "dihedral" hashes — the picture turned a quarter, a half, three quarters, mirrored — come from the same DCT by sign flips and
 * transposition (the reference's dct16OriginalTo*), so a turned copy is found by comparing one hash with eight.
 *
 * PDQ's licence (as Meta ships it with PDQ's C++ in its vpdq package, LICENSE.txt), which this port keeps:
 *
 *   Copyright (c) 2017- Meta Platforms, Inc. and affiliates.
 *
 *   All rights reserved.
 *
 *   Redistribution and use in source and binary forms, with or without
 *   modification, are permitted provided that the following conditions are met:
 *
 *   * Redistributions of source code must retain the above copyright notice, this
 *     list of conditions and the following disclaimer.
 *
 *   * Redistributions in binary form must reproduce the above copyright notice,
 *     this list of conditions and the following disclaimer in the documentation
 *     and/or other materials provided with the distribution.
 *
 *   This software is provided by the copyright holders and contributors "as is" and
 *   any express or implied warranties, including, but not limited to, the implied
 *   warranties of merchantability and fitness for a particular purpose are
 *   disclaimed. In no event shall the copyright holder or contributors be liable
 *   for any direct, indirect, incidental, special, exemplary, or consequential
 *   damages (including, but not limited to, procurement of substitute goods or
 *   services; loss of use, data, or profits; or business interruption) however
 *   caused and on any theory of liability, whether in contract, strict liability,
 *   or tort (including negligence or otherwise) arising in any way out of the use
 *   of this software, even if advised of the possibility of such damage.
 *
 * (The Duplicate Photo Finder shows the same notice — the binary's "documentation": src/tools/dupphotos.ts.) */

#define PDQ_PI 3.14159265358979323846

static float pdq_D[16 * 64];
static int pdq_D_ready = 0;

static void pdq_init(void) {
  if (pdq_D_ready) return;
  /* const float matrix_scale_factor = std::sqrt(2.0 / double{num_cols}); dct[i][j] = scale * std::cos(...) (in double) */
  const float scale = (float)sqrt(2.0 / 64.0);
  for (int i = 0; i < 16; i++)
    for (int j = 0; j < 64; j++)
      pdq_D[i * 64 + j] = (float)((double)scale * cos((PDQ_PI / 2.0 / 64.0) * (double)((i + 1) * (2 * j + 1))));
  pdq_D_ready = 1;
}

static int pdq_window(int old_dim, int new_dim) { return (old_dim + 2 * new_dim - 1) / (2 * new_dim); }

static void pdq_box1d(const float *in, float *out, int n, int stride, int full) {
  int half = (full + 2) / 2;
  int p1 = half - 1, p2 = full - half + 1, p3 = n - full, p4 = half - 1;
  int li = 0, ri = 0, oi = 0, cur = 0;
  float sum = 0.0f;
  for (int i = 0; i < p1; i++) { sum += in[ri]; cur++; ri += stride; }
  for (int i = 0; i < p2; i++) { sum += in[ri]; cur++; out[oi] = sum / cur; ri += stride; oi += stride; }
  for (int i = 0; i < p3; i++) { sum += in[ri]; sum -= in[li]; out[oi] = sum / cur; li += stride; ri += stride; oi += stride; }
  for (int i = 0; i < p4; i++) { sum -= in[li]; cur--; out[oi] = sum / cur; li += stride; oi += stride; }
}

static void pdq_jarosz(float *b1, float *b2, int rows, int cols, int wrows, int wcols, int reps) {
  for (int r = 0; r < reps; r++) {
    for (int i = 0; i < rows; i++) pdq_box1d(&b1[i * cols], &b2[i * cols], cols, 1, wrows);
    for (int j = 0; j < cols; j++) pdq_box1d(&b2[j], &b1[j], rows, cols, wcols);
  }
}

static void pdq_decimate(const float *in, int rows, int cols, float *out) {
  for (int oi = 0; oi < 64; oi++) {
    int ii = (int)(((oi + 0.5) * rows) / 64);
    for (int oj = 0; oj < 64; oj++) {
      int ij = (int)(((oj + 0.5) * cols) / 64);
      out[oi * 64 + oj] = in[ii * cols + ij];
    }
  }
}

static int pdq_quality(const float *b) {
  int sum = 0;
  for (int i = 0; i < 63; i++)
    for (int j = 0; j < 64; j++) {
      float u = b[i * 64 + j], v = b[(i + 1) * 64 + j];
      int d = (int)(((u - v) * 100) / 255);
      sum += d < 0 ? -d : d;
    }
  for (int i = 0; i < 64; i++)
    for (int j = 0; j < 63; j++) {
      float u = b[i * 64 + j], v = b[i * 64 + j + 1];
      int d = (int)(((u - v) * 100) / 255);
      sum += d < 0 ? -d : d;
    }
  int q = sum / 90;
  return q > 100 ? 100 : q;
}

static void pdq_dct(const float *A, float *T, float *B) {
  const float *D = pdq_D;
  for (int i = 0; i < 16; i++)
    for (int j = 0; j < 64; j++) {
      const float *pd = &D[i * 64];
      float s = 0.0f;
      for (int k = 0; k < 64; k++) s += pd[k] * A[k * 64 + j];
      T[i * 64 + j] = s;
    }
  for (int i = 0; i < 16; i++)
    for (int j = 0; j < 16; j++) {
      const float *pd = &D[j * 64];
      const float *pt = &T[i * 64];
      float s = 0.0f;
      for (int k = 0; k < 64; k++) s += pt[k] * pd[k];
      B[i * 16 + j] = s;
    }
}

static float pdq_torben(const float *m, int n) {
  int i, less, greater, equal;
  float mn, mx, guess, maxlt, mingt;
  mn = mx = m[0];
  for (i = 1; i < n; i++) { if (m[i] < mn) mn = m[i]; if (m[i] > mx) mx = m[i]; }
  for (;;) {
    guess = (mn + mx) / 2;
    less = greater = equal = 0;
    maxlt = mn; mingt = mx;
    for (i = 0; i < n; i++) {
      if (m[i] < guess) { less++; if (m[i] > maxlt) maxlt = m[i]; }
      else if (m[i] > guess) { greater++; if (m[i] < mingt) mingt = m[i]; }
      else equal++;
    }
    if (less <= (n + 1) / 2 && greater <= (n + 1) / 2) break;
    else if (less > greater) mx = maxlt;
    else mn = mingt;
  }
  if (less >= (n + 1) / 2) return maxlt;
  else if (less + equal >= (n + 1) / 2) return guess;
  return mingt;
}

/* the 16 words of PDQ's Hash256 (bit k in word k >> 4, bit k & 15), as 32 bytes little-endian */
static void pdq_bits(const float *B, uint8_t *out) {
  float med = pdq_torben(B, 256);
  uint16_t w[16] = {0};
  for (int i = 0; i < 16; i++)
    for (int j = 0; j < 16; j++)
      if (B[i * 16 + j] > med) { int k = i * 16 + j; w[(k & 255) >> 4] |= (uint16_t)(1 << (k & 15)); }
  for (int k = 0; k < 16; k++) { out[2 * k] = (uint8_t)(w[k] & 255); out[2 * k + 1] = (uint8_t)(w[k] >> 8); }
}

/* the reference's dct16OriginalTo*: t = 1 rot90, 2 rot180, 3 rot270, 4 flipX, 5 flipY, 6 flipPlus1, 7 flipMinus1 */
static void pdq_turn(const float *A, float *B, int t) {
  for (int i = 0; i < 16; i++)
    for (int j = 0; j < 16; j++) {
      float a = A[i * 16 + j];
      switch (t) {
        case 1: B[j * 16 + i] = (j & 1) ? a : -a; break;
        case 2: B[i * 16 + j] = ((i + j) & 1) ? -a : a; break;
        case 3: B[j * 16 + i] = (i & 1) ? a : -a; break;
        case 4: B[i * 16 + j] = (i & 1) ? a : -a; break;
        case 5: B[i * 16 + j] = (j & 1) ? a : -a; break;
        case 6: B[j * 16 + i] = a; break;
        case 7: B[j * 16 + i] = ((i + j) & 1) ? -a : a; break;
        default: B[i * 16 + j] = a;
      }
    }
}

/* the luminance as the reference's fillFloatLumaFromRGB makes it (float coefficients, float sums left to right) */
static void pdq_luma(const uint8_t *rgba, int n, float *luma) {
  const float cr = 0.299f, cg = 0.587f, cb = 0.114f;
  for (int i = 0; i < n; i++) luma[i] = cr * rgba[4 * i] + cg * rgba[4 * i + 1] + cb * rgba[4 * i + 2];
}

/* PDQ hashes of an RGBA picture: out = 8 hashes of 32 bytes (the picture, turned 90°, 180°, 270°, flipped top to bottom,
 * flipped left to right, transposed, anti-transposed — the reference's order), returns the quality (0 – 100); -1 if the
 * memory could not be had. A picture smaller than 5 × 5 gives zero hashes and quality 0, as the reference does. */
API int p_pdq(const uint8_t *rgba, int w, int h, uint8_t *out) {
  pdq_init();
  memset(out, 0, 8 * 32);
  if (w < 5 || h < 5) return 0;
  size_t n = (size_t)w * h;
  float *b1 = (float *)malloc(n * sizeof(float)), *b2 = (float *)malloc(n * sizeof(float));
  if (!b1 || !b2) { free(b1); free(b2); return -1; }
  pdq_luma(rgba, (int)n, b1);
  float A[64 * 64], T[16 * 64], B[256], X[256];
  /* the reference's pdqDihedralHash256esFromFloatLuma: two passes of the box filters, then decimation (both the identity for
     a 64 × 64 picture) */
  pdq_jarosz(b1, b2, h, w, pdq_window(w, 64), pdq_window(h, 64), 2);
  pdq_decimate(b1, h, w, A);
  free(b1); free(b2);
  int q = pdq_quality(A);
  pdq_dct(A, T, B);
  pdq_bits(B, out);
  for (int t = 1; t < 8; t++) { pdq_turn(B, X, t); pdq_bits(X, out + 32 * t); }
  return q;
}

static inline int pdq_dist(const uint8_t *a, const uint8_t *b, int stop) {
  int d = 0;
  for (int k = 0; k < 32; k += 8) {
    uint64_t x, y;
    memcpy(&x, a + k, 8); memcpy(&y, b + k, 8);
    d += __builtin_popcountll(x ^ y);
    if (d > stop) return d;
  }
  return d;
}

/* Hamming distance of two hashes of 32 bytes */
API int p_pdq_dist(const uint8_t *a, const uint8_t *b) { return pdq_dist(a, b, 256); }

/* The nearest pictures of pictures i0 … i1 − 1: hashes = n × 8 × 32 bytes (p_pdq's output for each picture); the picture i's
 * own hash against every turn of every other picture j (turns = 1: the pictures as they are only; 8: every turn) — for each
 * i, the k nearest within maxd bits (nearest first; on a tie the lower j). out = (i1 − i0) × k × (j, distance, turn) ints, j −1
 * where there are fewer. Picture j turned by `turn` looks like picture i (pdq.c's turns). Pictures whose quality is below minq
 * are left out on both sides (a picture that could not be read gets −1). Returns the number found. */
API int p_pdq_near(const uint8_t *hashes, const int32_t *quality, int n, int i0, int i1, int maxd, int turns, int minq, int k,
                   int32_t *out) {
  int found = 0;
  if (turns < 1) turns = 1;
  if (turns > 8) turns = 8;
  if (k < 1) return 0;
  if (i0 < 0) i0 = 0;
  if (i1 > n) i1 = n;
  for (int i = i0; i < i1; i++) {
    int32_t *o = out + (size_t)(i - i0) * k * 3;
    for (int r = 0; r < k; r++) { o[3 * r] = -1; o[3 * r + 1] = 999; o[3 * r + 2] = 0; }
    if (quality && quality[i] < minq) continue;
    const uint8_t *hi = hashes + (size_t)i * 256;
    int have = 0, limit = maxd;
    for (int j = 0; j < n; j++) {
      if (j == i || (quality && quality[j] < minq)) continue;
      const uint8_t *hj = hashes + (size_t)j * 256;
      int best = limit + 1, bt = 0;
      for (int t = 0; t < turns; t++) {
        int d = pdq_dist(hi, hj + 32 * t, best - 1);
        if (d < best) { best = d; bt = t; }
      }
      if (best > limit) continue;
      /* into the list, nearest first (j rises, so an equal distance goes after those already there) */
      int r = have < k ? have : k - 1;
      if (have == k && best >= o[3 * r + 1]) continue;
      while (r > 0 && o[3 * (r - 1) + 1] > best) {
        o[3 * r] = o[3 * (r - 1)]; o[3 * r + 1] = o[3 * (r - 1) + 1]; o[3 * r + 2] = o[3 * (r - 1) + 2];
        r--;
      }
      o[3 * r] = j; o[3 * r + 1] = best; o[3 * r + 2] = bt;
      if (have < k) have++;
      if (have == k) limit = o[3 * (k - 1) + 1];
    }
    found += have;
  }
  return found;
}
