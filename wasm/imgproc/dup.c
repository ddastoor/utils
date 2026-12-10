/* The Duplicate Photo Finder's check of a pair (own C). PDQ (pdq.c) says two pictures may be copies; this looks at their
 * pixels: picture B turned as the hashes say, then placed on picture A — scaled and shifted, as a copy cropped a little or
 * resized is — and compared block by block. Two different pages of handwriting, or two screenshots of one app, have hashes
 * as close as a copy's (their coarse layout is the same) but their blocks differ: the words are not the same.
 *
 * Both pictures arrive as n × n grey, n = 256 or 320 (the whole picture squeezed to a square, as PDQ squeezes it). */

/* t as PDQ's dihedral hashes count them (pdq.c): the picture B turned so that it looks like A when hash_A ≈ hash_B[t] —
   1 a quarter anticlockwise, 2 a half, 3 a quarter clockwise, 4 upside down (rows reversed), 5 mirrored (columns reversed),
   6 transposed, 7 anti-transposed */
static void dup_turn(const uint8_t *in, uint8_t *out, int n, int t) {
  for (int y = 0; y < n; y++)
    for (int x = 0; x < n; x++) {
      int sx, sy; /* the source pixel of out(x, y) */
      switch (t) {
        case 1: sx = n - 1 - y; sy = x; break;         /* np.rot90(b): out[y][x] = b[x][n-1-y] */
        case 2: sx = n - 1 - x; sy = n - 1 - y; break;
        case 3: sx = y; sy = n - 1 - x; break;         /* np.rot90(b, 3) */
        case 4: sx = x; sy = n - 1 - y; break;
        case 5: sx = n - 1 - x; sy = y; break;
        case 6: sx = y; sy = x; break;
        case 7: sx = n - 1 - y; sy = n - 1 - x; break;
        default: sx = x; sy = y;
      }
      out[y * n + x] = in[sy * n + sx];
    }
}

/* A level of the search: the picture made m × m (m = n / f) by f × f means, rounded */
static void dup_box(const uint8_t *in, int n, int f, uint8_t *out) {
  int m = n / f, ff = f * f;
  if (f == 1) { memcpy(out, in, (size_t)n * n); return; }
  for (int y = 0; y < m; y++)
    for (int x = 0; x < m; x++) {
      int s = 0;
      for (int j = 0; j < f; j++) {
        const uint8_t *row = in + (size_t)(f * y + j) * n + f * x;
        for (int i = 0; i < f; i++) s += row[i];
      }
      out[y * m + x] = (uint8_t)((s + ff / 2) / ff);
    }
}

/* integral images of a w × w picture (sums and sums of squares), (w + 1) × (w + 1) */
static void dup_integral(const uint8_t *in, int w, double *I, double *I2) {
  int W = w + 1;
  for (int x = 0; x < W; x++) { I[x] = 0; I2[x] = 0; }
  for (int y = 0; y < w; y++) {
    double r = 0, r2 = 0;
    I[(y + 1) * W] = 0; I2[(y + 1) * W] = 0;
    for (int x = 0; x < w; x++) {
      double v = in[y * w + x];
      r += v; r2 += v * v;
      I[(y + 1) * W + x + 1] = I[y * W + x + 1] + r;
      I2[(y + 1) * W + x + 1] = I2[y * W + x + 1] + r2;
    }
  }
}

static inline double dup_rect(const double *I, int W, int x0, int y0, int x1, int y1) {
  return I[y1 * W + x1] - I[y0 * W + x1] - I[y1 * W + x0] + I[y0 * W + x0];
}

static inline uint32_t dup_dot(const uint8_t *a, const uint8_t *b, int n) {
  uint32_t s = 0;
  for (int i = 0; i < n; i++) s += (uint32_t)a[i] * b[i];
  return s;
}

/* B (m × m) made s times as large, its centre on A's: where A's pixel x falls in B is (x + ½ − m/2) / s + m/2 − ½. Only the
   pixels of A that B covers whole are kept (x' from v0 to v0 + w − 1, the same down); B is sampled there once, bilinearly, and
   a shift (dx, dy) is then only an offset: A's pixel (x, y) meets Bs's (x − dx, y − dy). */
typedef struct {
  int m, v0, w;     /* the level's size; the first pixel of A that B covers whole; how many it covers (each way) */
  float s;
  uint8_t *bs;      /* w × w */
  double *I, *I2;   /* its integral images, (w + 1)² */
} dup_scaled;

static void dup_resample(const uint8_t *B, int m, float s, dup_scaled *o, float *tmp, int *i0, float *wt) {
  float half = m * 0.5f, size = m * s;
  int v0 = (int)ceilf(half - size * 0.5f), v1 = (int)floorf(half + size * 0.5f) - 1;
  int w = v1 - v0 + 1;
  o->m = m; o->v0 = v0; o->w = w; o->s = s;
  for (int k = 0; k < w; k++) {
    float p = (v0 + k + 0.5f - half) / s + half - 0.5f;
    if (p < 0) p = 0;
    if (p > m - 1) p = (float)(m - 1);
    int ip = (int)p;
    if (ip > m - 2) ip = m - 2;
    i0[k] = ip; wt[k] = p - ip;
  }
  /* across: every row of B at the w places */
  for (int y = 0; y < m; y++) {
    const uint8_t *row = B + (size_t)y * m;
    float *t = tmp + (size_t)y * w;
    for (int k = 0; k < w; k++) { int ip = i0[k]; t[k] = row[ip] + (row[ip + 1] - row[ip]) * wt[k]; }
  }
  /* down */
  for (int k = 0; k < w; k++) {
    const float *r0 = tmp + (size_t)i0[k] * w, *r1 = r0 + w;
    float f = wt[k];
    uint8_t *out = o->bs + (size_t)k * w;
    for (int x = 0; x < w; x++) {
      float v = r0[x] + (r1[x] - r0[x]) * f + 0.5f;
      out[x] = (uint8_t)(v < 0 ? 0 : v > 255 ? 255 : v);
    }
  }
  dup_integral(o->bs, w, o->I, o->I2);
}

/* the overlap of A (m × m) and the scaled B at the shift (dx, dy): A's x0 … x1 − 1, y0 … y1 − 1 */
static int dup_overlap(const dup_scaled *b, int dx, int dy, int *x0, int *y0, int *x1, int *y1) {
  int m = b->m;
  *x0 = b->v0 + dx; if (*x0 < 0) *x0 = 0;
  *y0 = b->v0 + dy; if (*y0 < 0) *y0 = 0;
  *x1 = b->v0 + b->w + dx; if (*x1 > m) *x1 = m;
  *y1 = b->v0 + b->w + dy; if (*y1 > m) *y1 = m;
  return *x1 - *x0 >= 8 && *y1 - *y0 >= 8;
}

/* normalised cross-correlation of A and the scaled B shifted by (dx, dy), over their overlap; -2 when the overlap is less than
   minfrac of A */
static float dup_ncc(const uint8_t *A, const double *IA, const double *IA2, const dup_scaled *b, int dx, int dy,
                     float minfrac, double *frac) {
  int m = b->m, x0, y0, x1, y1;
  if (!dup_overlap(b, dx, dy, &x0, &y0, &x1, &y1)) return -2;
  int wx = x1 - x0, hy = y1 - y0;
  double cnt = (double)wx * hy;
  if (frac) *frac = cnt / ((double)m * m);
  if (cnt < minfrac * (double)m * m) return -2;
  int W = m + 1, bx0 = x0 - dx - b->v0, by0 = y0 - dy - b->v0, BW = b->w + 1;
  double sa = dup_rect(IA, W, x0, y0, x1, y1), saa = dup_rect(IA2, W, x0, y0, x1, y1);
  double sb = dup_rect(b->I, BW, bx0, by0, bx0 + wx, by0 + hy), sbb = dup_rect(b->I2, BW, bx0, by0, bx0 + wx, by0 + hy);
  double sab = 0;
  for (int y = 0; y < hy; y++)
    sab += dup_dot(A + (size_t)(y0 + y) * m + x0, b->bs + (size_t)(by0 + y) * b->w + bx0, wx);
  double va = saa - sa * sa / cnt, vb = sbb - sb * sb / cnt, cab = sab - sa * sb / cnt;
  if (va <= 1e-6 || vb <= 1e-6) return (va <= 1e-6 && vb <= 1e-6) ? 1.f : 0.f;
  return (float)(cab / sqrt(va * vb));
}

typedef struct { float s, c; int dx, dy; } dup_cand;

/* one picture's levels and A's integral images, the buffers a search needs */
typedef struct {
  int n, nl, size[4];
  uint8_t *a[4], *b[4];
  double *IA[4], *IA2[4];
  dup_scaled sc;
  float *tmp, *wt;
  int *i0;
} dup_work;

/* the best placement at level l for the scales s − step, s, s + step (those inside lo … hi) and the shifts within R of (cx, cy) */
static dup_cand dup_search(dup_work *k, int l, float s, float step, float lo, float hi, int cx, int cy, int R) {
  dup_cand best = { s, -2.f, cx, cy };
  int m = k->size[l];
  for (int d = -1; d <= 1; d++) {
    float sc = s + d * step;
    if (sc < lo - 1e-4f || sc > hi + 1e-4f) continue;
    dup_resample(k->b[l], m, sc, &k->sc, k->tmp, k->i0, k->wt);
    float minfrac = 0.6f * (sc < 1 ? sc * sc : 1);
    for (int dy = cy - R; dy <= cy + R; dy++)
      for (int dx = cx - R; dx <= cx + R; dx++) {
        float c = dup_ncc(k->a[l], k->IA[l], k->IA2[l], &k->sc, dx, dy, minfrac, NULL);
        if (c > best.c) { best.c = c; best.s = sc; best.dx = dx; best.dy = dy; }
      }
  }
  return best;
}

/* The check: ga, gb n × n grey (n a multiple of 64, 128 … 512); turn as above; wide = 1 searches scales 0.88 – 1.14 and
 * shifts of an eighth (a copy cropped or framed a little otherwise), 0 only a little round the same place (a copy resized or
 * saved again). The search goes from coarse to fine: 32 × 32 (wide only: every scale, the three best places that differ),
 * 64 × 64, n / 2, n. stop: when the best correlation at 64 × 64 is below it, the check ends there (out[4] … out[8] 0).
 * out[0] the best correlation of the two at 64 × 64, out[1] its scale, out[2] / out[3] its shift (in n px), out[4] the
 * correlation at n, out[5] the share of the blocks (a 16 × 16 grid's) of the overlap that agree, out[6] the share of A the
 * overlap covers, out[7] the blocks compared, out[8] the share of the blocks with detail in both that agree. map (256 bytes, or
 * NULL): each block of A's 16 × 16 grid — 255 outside the overlap, 0 the two differ there, 1 both flat and alike, 2 both with
 * detail and alike. Returns 0, 1 when it stopped at 64 × 64, or -1 if n will not do or the memory could not be had. */
API int p_dup_check(const uint8_t *ga, const uint8_t *gb, int n, int turn, int wide, float stop, float *out, uint8_t *map) {
  for (int q = 0; q < 9; q++) out[q] = 0;
  if (map) memset(map, 255, 256);
  if (n % 64 || n < 128 || n > 512) return -1;
  dup_work k;
  memset(&k, 0, sizeof k);
  k.n = n; k.nl = 4;
  k.size[0] = 32; k.size[1] = 64; k.size[2] = n / 2; k.size[3] = n;
  int wmax = (int)(n * 1.17f) + 4, ok = 1;
  uint8_t *tb = (uint8_t *)malloc((size_t)n * n);
  k.tmp = (float *)malloc((size_t)n * wmax * sizeof(float));
  k.wt = (float *)malloc((size_t)wmax * sizeof(float));
  k.i0 = (int *)malloc((size_t)wmax * sizeof(int));
  k.sc.bs = (uint8_t *)malloc((size_t)wmax * wmax);
  k.sc.I = (double *)malloc((size_t)(wmax + 1) * (wmax + 1) * sizeof(double));
  k.sc.I2 = (double *)malloc((size_t)(wmax + 1) * (wmax + 1) * sizeof(double));
  if (!tb || !k.tmp || !k.wt || !k.i0 || !k.sc.bs || !k.sc.I || !k.sc.I2) ok = 0;
  for (int l = 0; l < 4 && ok; l++) {
    int m = k.size[l];
    k.a[l] = (uint8_t *)malloc((size_t)m * m); k.b[l] = (uint8_t *)malloc((size_t)m * m);
    k.IA[l] = (double *)malloc((size_t)(m + 1) * (m + 1) * sizeof(double));
    k.IA2[l] = (double *)malloc((size_t)(m + 1) * (m + 1) * sizeof(double));
    if (!k.a[l] || !k.b[l] || !k.IA[l] || !k.IA2[l]) ok = 0;
  }
  int ret = -1;
  if (!ok) goto done;
  dup_turn(gb, tb, n, turn);
  for (int l = 0; l < 4; l++) {
    int f = n / k.size[l];
    dup_box(ga, n, f, k.a[l]); dup_box(tb, n, f, k.b[l]);
    dup_integral(k.a[l], k.size[l], k.IA[l], k.IA2[l]);
  }
  /* 64 × 64: the place to start from */
  dup_cand c64;
  if (wide) {
    /* 32 × 32: every scale and shift; the best of each scale, then the three best that differ */
    dup_cand per[16];
    int np = 0;
    for (int q = 0; q <= 13; q++) {
      float s = 0.88f + q * 0.02f;
      dup_resample(k.b[0], 32, s, &k.sc, k.tmp, k.i0, k.wt);
      float minfrac = 0.6f * (s < 1 ? s * s : 1);
      dup_cand b = { s, -2.f, 0, 0 };
      for (int dy = -4; dy <= 4; dy++)
        for (int dx = -4; dx <= 4; dx++) {
          float c = dup_ncc(k.a[0], k.IA[0], k.IA2[0], &k.sc, dx, dy, minfrac, NULL);
          if (c > b.c) { b.c = c; b.dx = dx; b.dy = dy; }
        }
      per[np++] = b;
    }
    dup_cand top[3];
    int nt = 0;
    for (int pick = 0; pick < 3; pick++) {
      int bi = -1;
      for (int q = 0; q < np; q++) {
        if (per[q].c <= -2.f) continue;
        int far = 1;
        for (int t = 0; t < nt; t++)
          if (fabsf(per[q].s - top[t].s) < 0.035f && abs(per[q].dx - top[t].dx) <= 1 && abs(per[q].dy - top[t].dy) <= 1) far = 0;
        if (far && (bi < 0 || per[q].c > per[bi].c)) bi = q;
      }
      if (bi < 0) break;
      top[nt++] = per[bi];
      per[bi].c = -2.f;
    }
    c64.c = -2.f;
    for (int t = 0; t < nt; t++) {
      dup_cand b = dup_search(&k, 1, top[t].s, 0.02f, 0.86f, 1.16f, 2 * top[t].dx, 2 * top[t].dy, 2);
      if (b.c > c64.c) c64 = b;
    }
    if (c64.c <= -2.f) c64 = (dup_cand){ 1.f, -2.f, 0, 0 };
  } else {
    c64 = dup_search(&k, 1, 1.f, 0.02f, 0.98f, 1.02f, 0, 0, 2);
  }
  out[0] = c64.c; out[1] = c64.s; out[2] = c64.dx * (n / 64.f); out[3] = c64.dy * (n / 64.f);
  if (c64.c < stop || c64.c <= -2.f) { ret = 1; goto done; }
  /* n / 2, then n */
  float r2 = k.size[2] / 64.f;
  dup_cand c2 = dup_search(&k, 2, c64.s, 0.01f, 0.85f, 1.17f, (int)lrintf(c64.dx * r2), (int)lrintf(c64.dy * r2), 2);
  dup_cand c3 = dup_search(&k, 3, c2.s, 0.005f, 0.85f, 1.17f, 2 * c2.dx, 2 * c2.dy, 2);
  out[4] = c3.c; out[1] = c3.s; out[2] = (float)c3.dx; out[3] = (float)c3.dy;
  /* the blocks: B's brightness and contrast matched to A's over the overlap, then each bk × bk block of the overlap */
  dup_resample(k.b[3], n, c3.s, &k.sc, k.tmp, k.i0, k.wt);
  int x0, y0, x1, y1;
  if (!dup_overlap(&k.sc, c3.dx, c3.dy, &x0, &y0, &x1, &y1)) { ret = 0; goto done; }
  {
    int wx = x1 - x0, hy = y1 - y0, W = n + 1, BW = k.sc.w + 1, bx0 = x0 - c3.dx - k.sc.v0, by0 = y0 - c3.dy - k.sc.v0;
    double cnt = (double)wx * hy;
    double sa = dup_rect(k.IA[3], W, x0, y0, x1, y1), saa = dup_rect(k.IA2[3], W, x0, y0, x1, y1);
    double sb = dup_rect(k.sc.I, BW, bx0, by0, bx0 + wx, by0 + hy), sbb = dup_rect(k.sc.I2, BW, bx0, by0, bx0 + wx, by0 + hy);
    double ma = sa / cnt, mb = sb / cnt, da = sqrt(fmax(1e-6, saa / cnt - ma * ma)), db = sqrt(fmax(1e-6, sbb / cnt - mb * mb));
    double gain = da / db;
    int bk = n / 16, blocks = 0, agree = 0, detail = 0, dagree = 0;
    double nb = (double)bk * bk;
    /* the blocks of A's 16 × 16 grid that lie in the overlap whole */
    for (int gy = 0; gy < 16; gy++)
      for (int gx = 0; gx < 16; gx++) {
        int x = gx * bk, y = gy * bk;
        if (x < x0 || y < y0 || x + bk > x1 || y + bk > y1) continue;
        double a1 = 0, b1 = 0, a2 = 0, b2 = 0, ab = 0, ad = 0;
        for (int j = 0; j < bk; j++) {
          const uint8_t *ra = k.a[3] + (size_t)(y + j) * n + x;
          const uint8_t *rb = k.sc.bs + (size_t)(y + j - c3.dy - k.sc.v0) * k.sc.w + (x - c3.dx - k.sc.v0);
          for (int i = 0; i < bk; i++) {
            double a = ra[i], b = (rb[i] - mb) * gain + ma;
            a1 += a; b1 += b; a2 += a * a; b2 += b * b; ab += a * b; ad += fabs(a - b);
          }
        }
        double va = a2 / nb - (a1 / nb) * (a1 / nb), vb = b2 / nb - (b1 / nb) * (b1 / nb);
        double sda = sqrt(fmax(0, va)), sdb = sqrt(fmax(0, vb)), mad = ad / nb;
        int good;
        if (sda < 6 && sdb < 6) good = mad < 10; /* flat in both: the same brightness */
        else if (sda >= 6 && sdb >= 6) {
          double c = (ab / nb - (a1 / nb) * (b1 / nb)) / (sda * sdb);
          good = c >= 0.6 && mad < 25;
          detail++;
          if (good) dagree++;
        } else good = 0; /* detail in one, none in the other */
        blocks++;
        if (good) agree++;
        if (map) map[gy * 16 + gx] = (uint8_t)(!good ? 0 : (sda >= 6 && sdb >= 6) ? 2 : 1);
      }
    out[5] = blocks ? (float)agree / blocks : 0;
    out[6] = (float)(cnt / ((double)n * n));
    out[7] = (float)blocks;
    out[8] = detail ? (float)dagree / detail : 1;
  }
  ret = 0;
done:
  free(tb); free(k.tmp); free(k.wt); free(k.i0); free(k.sc.bs); free(k.sc.I); free(k.sc.I2);
  for (int l = 0; l < 4; l++) { free(k.a[l]); free(k.b[l]); free(k.IA[l]); free(k.IA2[l]); }
  return ret;
}
