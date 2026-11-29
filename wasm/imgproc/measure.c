/* Measure from a Photo: lengths and areas on a flat surface, from a reference of known size lying on it in the same picture — an A4
   sheet, a bank card, a banknote, a tile.
   - The reference's corners q = TL, TR, BR, BL (image px) are the rectangle 0..W × 0..H (mm) of the surface; any point of the picture on
     that surface maps to it by the one homography that takes the quad to that rectangle (ms_homog; the image points normalised first,
     Hartley's way, the 8 × 8 system in double precision).
   - Which way round the reference lies: the rectangle's own shape (its first side TL→TR to its second side TL→BL) is found from the quad
     alone with the camera's focal length (Z. Zhang and L.-W. He, "Whiteboard scanning and image enhancement", 2007) — p_rect_shape.
   - A measurement's spread: the corners, the points and the reference's size jittered by their uncertainties, measured again a few
     hundred times (a fixed seed: the same photo gives the same answer) — p_measure. */

/* homography (row-major, M[8] = 1) taking the image points s = TL, TR, BR, BL to the rectangle 0..W × 0..Hh; 0 when degenerate */
static int ms_homog(const double *s, double W, double Hh, double *M) {
    const double d[4][2] = {{0, 0}, {W, 0}, {W, Hh}, {0, Hh}};
    double cx = 0, cy = 0, md = 0;
    for (int i = 0; i < 4; i++) { cx += s[2 * i] / 4; cy += s[2 * i + 1] / 4; }
    for (int i = 0; i < 4; i++) md += hypot(s[2 * i] - cx, s[2 * i + 1] - cy) / 4;
    if (!(md > 1e-9)) return 0;
    double k = 1.4142135623730951 / md, A[8][9];
    for (int i = 0; i < 4; i++) {
        double x = (s[2 * i] - cx) * k, y = (s[2 * i + 1] - cy) * k, u = d[i][0], v = d[i][1];
        double r0[9] = {x, y, 1, 0, 0, 0, -u * x, -u * y, u}, r1[9] = {0, 0, 0, x, y, 1, -v * x, -v * y, v};
        memcpy(A[i * 2], r0, sizeof r0); memcpy(A[i * 2 + 1], r1, sizeof r1);
    }
    for (int c = 0; c < 8; c++) {
        int p = c;
        for (int r = c + 1; r < 8; r++) if (fabs(A[r][c]) > fabs(A[p][c])) p = r;
        if (fabs(A[p][c]) < 1e-12) return 0;
        if (p != c) for (int q = 0; q < 9; q++) { double t = A[c][q]; A[c][q] = A[p][q]; A[p][q] = t; }
        for (int r = 0; r < 8; r++) if (r != c) { double f = A[r][c] / A[c][c]; for (int q = c; q < 9; q++) A[r][q] -= f * A[c][q]; }
    }
    double N[9];
    for (int i = 0; i < 8; i++) N[i] = A[i][8] / A[i][i];
    N[8] = 1;
    /* M = N · T, T = [[k, 0, −k·cx], [0, k, −k·cy], [0, 0, 1]] */
    for (int r = 0; r < 3; r++) {
        M[r * 3] = N[r * 3] * k; M[r * 3 + 1] = N[r * 3 + 1] * k;
        M[r * 3 + 2] = N[r * 3 + 2] - N[r * 3] * k * cx - N[r * 3 + 1] * k * cy;
    }
    double z = M[8]; if (fabs(z) < 1e-300) return 0;
    for (int i = 0; i < 9; i++) M[i] /= z;
    return 1;
}
/* a point of the picture on the surface (mm); 0 when it lies beyond the surface's horizon (on the other side of it from the reference) */
static int ms_map(const double *M, double sgn, double x, double y, double *X, double *Y) {
    double w = M[6] * x + M[7] * y + M[8];
    if (!(w * sgn > 1e-12)) return 0;
    *X = (M[0] * x + M[1] * y + M[2]) / w; *Y = (M[3] * x + M[4] * y + M[5]) / w;
    return 1;
}
/* the sign of the homography's denominator on the reference's side of the horizon */
static double ms_side(const double *M, const double *s) {
    double cx = (s[0] + s[2] + s[4] + s[6]) / 4, cy = (s[1] + s[3] + s[5] + s[7]) / 4;
    return M[6] * cx + M[7] * cy + M[8] > 0 ? 1 : -1;
}

/* Map n points of the picture onto the surface (mm, the reference's TL corner at 0, 0, x along its first side); a point beyond the
   horizon gives NaN. Returns 0 when the reference's corners make no rectangle. */
API int p_plane_map(const float *quad, float W, float H, const float *pts, int n, float *out) {
    double s[8], M[9];
    for (int i = 0; i < 8; i++) s[i] = quad[i];
    if (!ms_homog(s, W, H, M)) return 0;
    double sg = ms_side(M, s);
    for (int i = 0; i < n; i++) {
        double X, Y;
        if (ms_map(M, sg, pts[2 * i], pts[2 * i + 1], &X, &Y)) { out[2 * i] = (float)X; out[2 * i + 1] = (float)Y; }
        else out[2 * i] = out[2 * i + 1] = NAN;
    }
    return 1;
}

/* The shape of the rectangle the quad shows — its first side (TL→TR) to its second (TL→BL) — and the camera's focal length in px, with
   the principal point (u0, v0) and square pixels (Zhang and He). focal > 0: that focal length is used (a photo's EXIF); 0: it is found
   from the quad. out = [ratio, focal used, focal found (0: none — the quad seen square on, or corners that fit no camera)].
   Returns 0 when the quad is degenerate. */
API int p_rect_shape(const float *quad, float u0, float v0, float focal, float *out) {
    const double m1[3] = {quad[0], quad[1], 1}, m2[3] = {quad[2], quad[3], 1}, m4[3] = {quad[4], quad[5], 1}, m3[3] = {quad[6], quad[7], 1};
    #define CR(a, b, o) do { o[0] = a[1] * b[2] - a[2] * b[1]; o[1] = a[2] * b[0] - a[0] * b[2]; o[2] = a[0] * b[1] - a[1] * b[0]; } while (0)
    #define DOT(a, b) (a[0] * b[0] + a[1] * b[1] + a[2] * b[2])
    double c14[3], c24[3], c34[3];
    CR(m1, m4, c14); CR(m2, m4, c24); CR(m3, m4, c34);
    double d2 = DOT(c24, m3), d3 = DOT(c34, m2);
    if (fabs(d2) < 1e-12 || fabs(d3) < 1e-12) return 0;
    double k2 = DOT(c14, m3) / d2, k3 = DOT(c14, m2) / d3, n2[3], n3[3];
    for (int i = 0; i < 3; i++) { n2[i] = k2 * m2[i] - m1[i]; n3[i] = k3 * m3[i] - m1[i]; }
    #undef CR
    #undef DOT
    double found = 0, den = n2[2] * n3[2];
    if (fabs(den) > 1e-12) {
        double f2 = -((n2[0] * n3[0] - (n2[0] * n3[2] + n2[2] * n3[0]) * u0 + den * u0 * u0)
                    + (n2[1] * n3[1] - (n2[1] * n3[2] + n2[2] * n3[1]) * v0 + den * v0 * v0)) / den;
        if (f2 > 0) found = sqrt(f2);
    }
    double f = focal > 0 ? focal : found;
    double ratio;
    if (f > 0) {
        /* |A⁻¹ n| with A = [[f, 0, u0], [0, f, v0], [0, 0, 1]] */
        double a0 = (n2[0] - u0 * n2[2]) / f, a1 = (n2[1] - v0 * n2[2]) / f, b0 = (n3[0] - u0 * n3[2]) / f, b1 = (n3[1] - v0 * n3[2]) / f;
        double na = a0 * a0 + a1 * a1 + n2[2] * n2[2], nb = b0 * b0 + b1 * b1 + n3[2] * n3[2];
        if (!(nb > 0)) return 0;
        ratio = sqrt(na / nb);
    } else {
        /* seen square on (n2, n3 in the image plane): the quad's own sides */
        double na = hypot(n2[0], n2[1]), nb = hypot(n3[0], n3[1]);
        if (!(nb > 0)) return 0;
        ratio = na / nb;
    }
    out[0] = (float)ratio; out[1] = (float)f; out[2] = (float)found;
    return 1;
}

/* a xorshift and Box–Muller: the jitter of p_measure */
static uint32_t ms_seed;
static double ms_uni(void) { ms_seed ^= ms_seed << 13; ms_seed ^= ms_seed >> 17; ms_seed ^= ms_seed << 5; return (ms_seed + 0.5) / 4294967296.0; }
static double ms_gauss(void) { double u = ms_uni(), v = ms_uni(); return sqrt(-2 * log(u)) * cos(6.283185307179586 * v); }

/* one measurement on the surface: kind 0 — a line through the points (its length: the sum of its segments); 1 — a closed shape (its
   area and its perimeter); 2 — a rectangle by its corners in order (its width — the mean of its first and third sides —, its height —
   the mean of its second and fourth —, its diagonal — the mean of the two). v[0..2]; 0 when a point lies beyond the horizon */
static int ms_value(const double *M, double sg, const double *p, int n, int kind, double *v) {
    double P[2 * 64];
    if (n > 64) n = 64;
    for (int i = 0; i < n; i++) if (!ms_map(M, sg, p[2 * i], p[2 * i + 1], &P[2 * i], &P[2 * i + 1])) return 0;
    #define SEG(i, j) hypot(P[2 * (i)] - P[2 * (j)], P[2 * (i) + 1] - P[2 * (j) + 1])
    v[0] = v[1] = v[2] = 0;
    if (kind == 0) { for (int i = 1; i < n; i++) v[0] += SEG(i - 1, i); }
    else if (kind == 1) {
        double a = 0, per = 0;
        for (int i = 0; i < n; i++) { int j = (i + 1) % n; a += P[2 * i] * P[2 * j + 1] - P[2 * j] * P[2 * i + 1]; per += SEG(i, j); }
        v[0] = fabs(a) / 2; v[1] = per;
    } else {
        if (n < 4) return 0;
        v[0] = (SEG(0, 1) + SEG(2, 3)) / 2; v[1] = (SEG(1, 2) + SEG(3, 0)) / 2; v[2] = (SEG(0, 2) + SEG(1, 3)) / 2;
    }
    #undef SEG
    return 1;
}
/* A measurement and its spread: the corners of the reference jittered by sigC px, the points by sigP px, the reference's sides by their
   tolerances (tolW, tolH mm — ISO 216's ±2 mm for A4; taken as two standard deviations), `iters` times (at most 2,000) from a fixed seed.
   The spread is read from the jittered values' percentiles, not their mean square: a small reference far from what is measured makes a
   few jittered surfaces tip towards their horizon, and those would swamp it. out = [v0, v1, v2, lo0, lo1, lo2, hi0, hi1, hi2, sd0, sd1,
   sd2, lost]: the value, the 2.5 % and 97.5 % points (a 95 % range, uneven under perspective), half the 16 – 84 % range (one standard
   deviation for a normal spread), and the share of jitters that could not be measured (a point beyond the jittered horizon).
   Returns 0 when it cannot be measured at all (a point beyond the horizon, a degenerate reference). */
#define MS_MAXIT 2000
static double ms_jv[3][MS_MAXIT];
static int ms_cmp(const void *a, const void *b) { double x = *(const double *)a, y = *(const double *)b; return x < y ? -1 : x > y; }
static double ms_pct(const double *v, int n, double q) {
    double at = q * (n - 1); int i = (int)at; if (i >= n - 1) return v[n - 1];
    return v[i] + (at - i) * (v[i + 1] - v[i]);
}
API int p_measure(const float *quad, float W, float H, float tolW, float tolH, const float *pts, int n, int kind, float sigC, float sigP, int iters, float *out) {
    if (n < 2 || n > 64 || (kind == 1 && n < 3) || (kind == 2 && n != 4)) return 0;
    if (iters > MS_MAXIT) iters = MS_MAXIT;
    double s[8], p[128], M[9], v[3];
    for (int i = 0; i < 8; i++) s[i] = quad[i];
    for (int i = 0; i < 2 * n; i++) p[i] = pts[i];
    if (!ms_homog(s, W, H, M)) return 0;
    double sg = ms_side(M, s);
    if (!ms_value(M, sg, p, n, kind, v)) return 0;
    int got = 0;
    ms_seed = 0x9E3779B9u;
    for (int it = 0; it < iters; it++) {
        double js[8], jp[128], JM[9], jv[3];
        for (int i = 0; i < 8; i++) js[i] = s[i] + sigC * ms_gauss();
        for (int i = 0; i < 2 * n; i++) jp[i] = p[i] + sigP * ms_gauss();
        double jW = W + tolW / 2 * ms_gauss(), jH = H + tolH / 2 * ms_gauss();
        if (!ms_homog(js, jW, jH, JM)) continue;
        if (!ms_value(JM, ms_side(JM, js), jp, n, kind, jv)) continue;
        for (int k = 0; k < 3; k++) ms_jv[k][got] = jv[k];
        got++;
    }
    for (int k = 0; k < 3; k++) {
        out[k] = (float)v[k];
        if (got >= 8) {
            qsort(ms_jv[k], got, sizeof(double), ms_cmp);
            out[3 + k] = (float)ms_pct(ms_jv[k], got, 0.025); out[6 + k] = (float)ms_pct(ms_jv[k], got, 0.975);
            out[9 + k] = (float)((ms_pct(ms_jv[k], got, 0.84135) - ms_pct(ms_jv[k], got, 0.15865)) / 2);
        } else { out[3 + k] = out[6 + k] = (float)v[k]; out[9 + k] = 0; }
    }
    out[12] = iters ? (float)(iters - got) / iters : 0;
    return 1;
}

/* The surface drawn straight: output pixel (x, y) is the surface's point (x0 + (x + ½)·mpp, y0 + (y + ½)·mpp) mm, read from the picture
   through the inverse homography (bilinear); outside the picture, or beyond the horizon, `fill` (0xAABBGGRR). Returns 0 when the
   reference's corners make no rectangle. */
API int p_plane_warp(const uint8_t *src, int sw, int sh, const float *quad, float W, float H, float x0, float y0, float mpp,
                     uint8_t *dst, int dw, int dh, uint32_t fill) {
    double s[8], M[9];
    for (int i = 0; i < 8; i++) s[i] = quad[i];
    if (!ms_homog(s, W, H, M)) return 0;
    /* the inverse of M (adjugate; its scale does not matter) */
    double I[9] = {
        M[4] * M[8] - M[5] * M[7], M[2] * M[7] - M[1] * M[8], M[1] * M[5] - M[2] * M[4],
        M[5] * M[6] - M[3] * M[8], M[0] * M[8] - M[2] * M[6], M[2] * M[3] - M[0] * M[5],
        M[3] * M[7] - M[4] * M[6], M[1] * M[6] - M[0] * M[7], M[0] * M[4] - M[1] * M[3]};
    double sg = ms_side(M, s);
    for (int y = 0; y < dh; y++) for (int x = 0; x < dw; x++) {
        double X = x0 + (x + 0.5) * mpp, Y = y0 + (y + 0.5) * mpp, z = I[6] * X + I[7] * Y + I[8];
        uint8_t *o = dst + ((size_t)y * dw + x) * 4;
        double u = (I[0] * X + I[1] * Y + I[2]) / z, v = (I[3] * X + I[4] * Y + I[5]) / z;
        /* a surface point maps back to a picture point on the reference's side of the horizon only */
        if (!(z != 0) || !((M[6] * u + M[7] * v + M[8]) * sg > 0)) { memcpy(o, &fill, 4); continue; }
        sample_bilinear(src, sw, sh, (float)(u - 0.5), (float)(v - 0.5), o, fill);
    }
    return 1;
}

/* The luma of the picture at a point (bilinear; pixel (i, j) covers [i, i + 1) × [j, j + 1), its centre at i + ½, j + ½). */
static float ms_luma(const uint8_t *px, int w, int h, float x, float y) {
    x -= 0.5f; y -= 0.5f;
    if (x < 0) x = 0; if (y < 0) y = 0;
    if (x > w - 1.001f) x = w - 1.001f; if (y > h - 1.001f) y = h - 1.001f;
    int x0 = (int)x, y0 = (int)y; float fx = x - x0, fy = y - y0;
    const uint8_t *a = px + ((size_t)y0 * w + x0) * 4, *b = a + 4, *c = a + (size_t)w * 4, *d = c + 4;
    #define LU(p) (0.299f * (p)[0] + 0.587f * (p)[1] + 0.114f * (p)[2])
    float top = LU(a) + (LU(b) - LU(a)) * fx, bot = LU(c) + (LU(d) - LU(c)) * fx;
    #undef LU
    return top + (bot - top) * fy;
}
/* the luma at a place on a sample's normal, averaged over five points along the edge (±1.2 px): noise moves a step less */
static float ms_prof(const uint8_t *px, int w, int h, double cx, double cy, double nx, double ny, float o) {
    float s = 0;
    for (int j = -2; j <= 2; j++) s += ms_luma(px, w, h, (float)(cx + o * nx + 0.6 * j * ny), (float)(cy + o * ny - 0.6 * j * nx));
    return s / 5;
}
static int ms_cmpf(const void *a, const void *b) { float x = *(const float *)a, y = *(const float *)b; return x < y ? -1 : x > y; }

/* A reference's corners snapped to its edges, whichever side is lighter (a white sheet on a dark table, a dark card on a white wall —
   imgproc's p_refine_quad looks for a light page only): along each edge, across it within ±search px, the strongest step of brightness
   (to a sub-pixel by a parabola), the side that most steps say is lighter kept, a line through them by least squares (twice, the
   points far from the first line left out); the corners where neighbouring lines meet. An edge with too few steps keeps its line through
   the corners given; a corner that would move more than twice `search`, or a result that is not convex, keeps the corners given.
   out: TL, TR, BR, BL, then how far the edges' points lie from their lines (RMS, px) and how many points an edge had (on average) —
   10 floats. Returns the number of edges fitted (0: the corners as they were). */
#define MS_SAMPLES 300
static int ms_snap(const uint8_t *px, int w, int h, const float *q, float search, int inside, float *out);
API int p_snap_quad(const uint8_t *px, int w, int h, const float *q, float search, float *out) { return ms_snap(px, w, h, q, search, 0, out); }
/* The same, for corners known to lie inside the reference (p_seed_quad's): along each sample's normal, from just inside its start
   outwards, the first place where the luma has moved half the way to the farthest it gets from the luma just inside (a tile's own edge,
   not the far side of the joint round it; the paper's edge, not the print beyond it). */
API int p_snap_quad_in(const uint8_t *px, int w, int h, const float *q, float search, float *out) { return ms_snap(px, w, h, q, search, 1, out); }
static int ms_snap(const uint8_t *px, int w, int h, const float *q, float search, int inside, float *out) {
    double L[4][4]; /* each edge's line: a point (x, y) and a unit direction (dx, dy) */
    int fitted = 0, rn = 0;
    double rss = 0;
    if (search < 1) search = 1;
    for (int i = 0; i < 8; i++) out[i] = q[i];
    for (int e = 0; e < 4; e++) {
        double ax = q[2 * e], ay = q[2 * e + 1], bx = q[2 * ((e + 1) % 4)], by = q[2 * ((e + 1) % 4) + 1];
        double len = hypot(bx - ax, by - ay), dx = (bx - ax) / (len > 0 ? len : 1), dy = (by - ay) / (len > 0 ? len : 1);
        L[e][0] = ax; L[e][1] = ay; L[e][2] = dx; L[e][3] = dy;
        if (len < 8) continue;
        double nx = -dy, ny = dx;
        int N = (int)(len / 3); if (N < 12) N = 12; if (N > MS_SAMPLES) N = MS_SAMPLES;
        static float off[MS_SAMPLES], mag[MS_SAMPLES], sgn[MS_SAMPLES], tmp[MS_SAMPLES];
        double vote = 0;
        if (inside) {
            /* nx, ny point inwards: o > 0 inside, o < 0 outside; d(o) the step across o (inside minus outside), looked at from half the
               search inside the start (a found corner may overshoot its edge a little) outwards. Which way the reference's own edge steps:
               the side of the first strong step from inside, by a vote along the edge (a tile's own edge, not the far side of its joint;
               a sheet's edge, not a dark mark beyond it); then each sample's strongest step that way, to a fraction of a pixel — a
               symmetric blur leaves the strongest step in place */
            static float dv[MS_SAMPLES][4 * 45 + 4];
            static int dn[MS_SAMPLES];
            float inner = 0.5f * search;
            double near = 0;
            for (int k = 0; k < N; k++) {
                double t = 0.12 + 0.76 * (k + 0.5) / N, cx = ax + t * (bx - ax), cy = ay + t * (by - ay);
                int ns = 0; float gmax = 0;
                for (float o = inner; o >= -search - 1e-6f && ns < 4 * 45 + 4; o -= 0.5f) {
                    float d = ms_prof(px, w, h, cx, cy, nx, ny, o + 0.5f) - ms_prof(px, w, h, cx, cy, nx, ny, o - 0.5f);
                    dv[k][ns++] = d; if (fabsf(d) > gmax) gmax = fabsf(d);
                }
                dn[k] = ns;
                if (gmax < 6) continue;
                for (int i = 0; i < ns; i++) if (fabsf(dv[k][i]) >= 0.5f * gmax) { near += (dv[k][i] > 0 ? 1.0 : -1.0) * gmax; break; }
            }
            float want = near >= 0 ? 1.0f : -1.0f;
            for (int k = 0; k < N; k++) {
                double t = 0.12 + 0.76 * (k + 0.5) / N, cx = ax + t * (bx - ax), cy = ay + t * (by - ay);
                float best = 0; int bi = -1;
                for (int i = 0; i < dn[k]; i++) if (dv[k][i] * want > best) { best = dv[k][i] * want; bi = i; }
                off[k] = 0; mag[k] = 0; sgn[k] = 0;
                if (bi < 0 || best < 6) continue;
                float bo = inner - 0.5f * bi;
                float m0 = fabsf(ms_prof(px, w, h, cx, cy, nx, ny, bo) - ms_prof(px, w, h, cx, cy, nx, ny, bo - 1));
                float m2 = fabsf(ms_prof(px, w, h, cx, cy, nx, ny, bo + 1) - ms_prof(px, w, h, cx, cy, nx, ny, bo));
                float den = m0 - 2 * best + m2, sub = den < -1e-6f ? 0.25f * (m0 - m2) / den : 0;
                if (sub > 0.5f) sub = 0.5f; if (sub < -0.5f) sub = -0.5f;
                off[k] = bo + sub; mag[k] = best; sgn[k] = want;
                vote += want * best;
            }
        }
        for (int k = 0; k < N && !inside; k++) {
            double t = 0.12 + 0.76 * (k + 0.5) / N, cx = ax + t * (bx - ax), cy = ay + t * (by - ay);
            float best = 0, bo = 0, bs = 0;
            for (float o = -search; o <= search + 1e-6f; o += 0.5f) {
                float d = ms_prof(px, w, h, cx, cy, nx, ny, o + 0.5f) - ms_prof(px, w, h, cx, cy, nx, ny, o - 0.5f);
                if (fabsf(d) > best) { best = fabsf(d); bo = o; bs = d > 0 ? 1.0f : -1.0f; }
            }
            /* a parabola through the strength at bo − ½, bo, bo + ½ */
            float m0 = fabsf(ms_prof(px, w, h, cx, cy, nx, ny, bo) - ms_prof(px, w, h, cx, cy, nx, ny, bo - 1));
            float m2 = fabsf(ms_prof(px, w, h, cx, cy, nx, ny, bo + 1) - ms_prof(px, w, h, cx, cy, nx, ny, bo));
            float den = m0 - 2 * best + m2, sub = den < -1e-6f ? 0.25f * (m0 - m2) / den : 0;
            if (sub > 0.5f) sub = 0.5f; if (sub < -0.5f) sub = -0.5f;
            off[k] = bo + sub; mag[k] = best; sgn[k] = bs;
            vote += bs * best;
        }
        float pol = vote >= 0 ? 1.0f : -1.0f;
        int m = 0;
        for (int k = 0; k < N; k++) if (sgn[k] == pol) tmp[m++] = mag[k];
        if (m < 6) continue;
        qsort(tmp, m, sizeof(float), ms_cmpf);
        float floor_ = tmp[m / 2] * 0.35f; if (floor_ < 6) floor_ = 6;
        /* the steps kept: on the side most of them agree on, strong enough */
        static double ex[MS_SAMPLES], ey[MS_SAMPLES];
        int ne = 0;
        for (int k = 0; k < N; k++) {
            if (sgn[k] != pol || mag[k] < floor_) continue;
            double t = 0.12 + 0.76 * (k + 0.5) / N;
            ex[ne] = ax + t * (bx - ax) + off[k] * nx; ey[ne] = ay + t * (by - ay) + off[k] * ny; ne++;
        }
        if (ne < 6 || ne < N * 0.3) continue;
        /* a line by least squares (the principal direction), then again without the points far from it */
        double lx = 0, ly = 0, ldx = dx, ldy = dy;
        for (int pass = 0; pass < 2; pass++) {
            double sx = 0, sy = 0; int c = 0;
            static double dist[MS_SAMPLES];
            double lim = 1e30;
            if (pass) {
                for (int k = 0; k < ne; k++) dist[k] = fabs((ex[k] - lx) * -ldy + (ey[k] - ly) * ldx);
                static float dd[MS_SAMPLES];
                for (int k = 0; k < ne; k++) dd[k] = (float)dist[k];
                qsort(dd, ne, sizeof(float), ms_cmpf);
                lim = 2.5 * dd[ne / 2]; if (lim < 1.0) lim = 1.0;
            }
            for (int k = 0; k < ne; k++) if (!pass || dist[k] <= lim) { sx += ex[k]; sy += ey[k]; c++; }
            if (c < 6) break;
            double mx = sx / c, my = sy / c, sxx = 0, syy = 0, sxy = 0;
            for (int k = 0; k < ne; k++) if (!pass || dist[k] <= lim) { double u = ex[k] - mx, v = ey[k] - my; sxx += u * u; syy += v * v; sxy += u * v; }
            double th = 0.5 * atan2(2 * sxy, sxx - syy);
            lx = mx; ly = my; ldx = cos(th); ldy = sin(th);
            if (ldx * dx + ldy * dy < 0) { ldx = -ldx; ldy = -ldy; }
        }
        L[e][0] = lx; L[e][1] = ly; L[e][2] = ldx; L[e][3] = ldy;
        fitted++;
        /* how far the edge's points lie from its line (those kept: within 2.5 × their median, at least a pixel) */
        {
            static float dd[MS_SAMPLES];
            for (int k = 0; k < ne; k++) dd[k] = (float)fabs((ex[k] - lx) * -ldy + (ey[k] - ly) * ldx);
            static float sorted[MS_SAMPLES];
            memcpy(sorted, dd, sizeof(float) * (size_t)ne);
            qsort(sorted, ne, sizeof(float), ms_cmpf);
            float lim = 2.5f * sorted[ne / 2]; if (lim < 1.0f) lim = 1.0f;
            for (int k = 0; k < ne; k++) if (dd[k] <= lim) { rss += (double)dd[k] * dd[k]; rn++; }
        }
    }
    out[8] = 0; out[9] = 0;
    if (!fitted) return 0;
    out[8] = (float)sqrt(rss / (rn > 2 * fitted ? rn - 2 * fitted : 1)); out[9] = (float)rn / fitted;
    float nq[8];
    for (int c = 0; c < 4; c++) {
        const double *A = L[(c + 3) % 4], *B = L[c];
        double det = A[2] * B[3] - A[3] * B[2];
        if (fabs(det) < 1e-9) return 0;
        double s = ((B[0] - A[0]) * B[3] - (B[1] - A[1]) * B[2]) / det;
        nq[2 * c] = (float)(A[0] + s * A[2]); nq[2 * c + 1] = (float)(A[1] + s * A[3]);
        if (hypot(nq[2 * c] - q[2 * c], nq[2 * c + 1] - q[2 * c + 1]) > 2 * search) { nq[2 * c] = q[2 * c]; nq[2 * c + 1] = q[2 * c + 1]; }
    }
    for (int i = 0; i < 4; i++) {
        float ax = nq[2 * i], ay = nq[2 * i + 1], bx = nq[2 * ((i + 1) % 4)], by = nq[2 * ((i + 1) % 4) + 1], cx = nq[2 * ((i + 2) % 4)], cy = nq[2 * ((i + 2) % 4) + 1];
        if ((bx - ax) * (cy - by) - (by - ay) * (cx - bx) <= 0) return 0;
    }
    for (int i = 0; i < 8; i++) out[i] = nq[i];
    return fitted;
}

/* ---------------------------------------------------------------- the reference from one tap inside it */
/* A tap inside the reference (a sheet, a card, a note, a tile): in a copy of the photo at most SQ_MAX px long, the region round the
   tap of the tapped colour that keeps inside the edges round it (no pixel of it on a step steeper than the level's), grown at a few
   levels; its holes (print on a sheet, a card's design) filled. Each region that keeps clear of the photo's edges gives the largest
   quadrilateral with corners on its convex hull; the region that fills its quadrilateral best (and is the largest such) gives the
   corners — to be placed exactly by p_snap_quad at the photo's size. out: TL, TR, BR, BL in the photo's pixels. Returns how well the
   region fills its quadrilateral, 1 – 100; 0 when no region is a quadrilateral (a tap on a wall that runs off the photo, on a
   pattern). */
#define SQ_MAX 1024
#define SQ_LEVELS 5
static int sq_cmp(const void *a, const void *b) {
    const float *p = (const float *)a, *q = (const float *)b;
    return p[0] < q[0] ? -1 : p[0] > q[0] ? 1 : p[1] < q[1] ? -1 : p[1] > q[1];
}
static double sq_cross(const float *o, const float *a, const float *b) { return ((double)a[0] - o[0]) * ((double)b[1] - o[1]) - ((double)a[1] - o[1]) * ((double)b[0] - o[0]); }
static double sq_tri(const float *P, int n, int a, int b, int c) { return fabs(sq_cross(P + 2 * (a % n), P + 2 * (b % n), P + 2 * (c % n))) / 2; }
API int p_seed_quad(const uint8_t *px, int w, int h, float sx, float sy, float *out) {
    if (w < 8 || h < 8 || !(sx >= 0 && sy >= 0 && sx < w && sy < h)) return 0;
    float s = (w > h ? w : h) > SQ_MAX ? (float)SQ_MAX / (w > h ? w : h) : 1.0f;
    int sw = (int)lroundf(w * s), sh = (int)lroundf(h * s);
    if (sw < 8) sw = 8; if (sh < 8) sh = 8;
    float kx = (float)sw / w, ky = (float)sh / h;
    int n = sw * sh;
    uint8_t *sm = malloc((size_t)n * 4);
    float *G = malloc(sizeof(float) * (size_t)n);
    int32_t *mark = calloc((size_t)n, sizeof(int32_t)), *stack = malloc(sizeof(int32_t) * (size_t)n);
    uint8_t *fill = NULL;
    float *pts = NULL, *hull = NULL;
    int ret = 0;
    if (!sm || !G || !mark || !stack) goto done;
    p_resize(px, w, h, sm, sw, sh);
    p_blur(sm, sw, sh, 1.0f);
    /* each pixel's step: the steepest of its three colours (central differences, levels a pixel) */
    for (int y = 0; y < sh; y++) for (int x = 0; x < sw; x++) {
        int xl = x > 0 ? x - 1 : x, xr = x < sw - 1 ? x + 1 : x, yu = y > 0 ? y - 1 : y, yd = y < sh - 1 ? y + 1 : y;
        float best = 0;
        for (int c = 0; c < 3; c++) {
            float gx = (sm[(y * sw + xr) * 4 + c] - sm[(y * sw + xl) * 4 + c]) / (float)(xr - xl > 0 ? xr - xl : 1);
            float gy = (sm[(yd * sw + x) * 4 + c] - sm[(yu * sw + x) * 4 + c]) / (float)(yd - yu > 0 ? yd - yu : 1);
            float g = sqrtf(gx * gx + gy * gy); if (g > best) best = g;
        }
        G[y * sw + x] = best;
    }
    /* the tapped colour: the median of a 7 × 7 patch round the tap (a letter under the finger is not the paper); the growth starts at
       the patch's pixel nearest that colour */
    int cx = (int)(sx * kx), cy = (int)(sy * ky); if (cx >= sw) cx = sw - 1; if (cy >= sh) cy = sh - 1;
    float med[3]; int start = cy * sw + cx;
    {
        float v[3][49]; int m = 0;
        for (int dy = -3; dy <= 3; dy++) for (int dx = -3; dx <= 3; dx++) {
            int x = cx + dx, y = cy + dy; if (x < 0 || y < 0 || x >= sw || y >= sh) continue;
            for (int c = 0; c < 3; c++) v[c][m] = sm[(y * sw + x) * 4 + c];
            m++;
        }
        for (int c = 0; c < 3; c++) { qsort(v[c], m, sizeof(float), ms_cmpf); med[c] = v[c][m / 2]; }
        float bd = 1e30f;
        for (int dy = -3; dy <= 3; dy++) for (int dx = -3; dx <= 3; dx++) {
            int x = cx + dx, y = cy + dy; if (x < 0 || y < 0 || x >= sw || y >= sh) continue;
            const uint8_t *p = sm + (y * sw + x) * 4;
            float d = (p[0] - med[0]) * (p[0] - med[0]) + (p[1] - med[1]) * (p[1] - med[1]) + (p[2] - med[2]) * (p[2] - med[2]) + G[y * sw + x] * G[y * sw + x];
            if (d < bd) { bd = d; start = y * sw + x; }
        }
    }
    static const float TG[SQ_LEVELS] = {2.5f, 4, 6, 9, 13}, TC[SQ_LEVELS] = {28, 40, 54, 70, 88};
    float bestScore = 0, bestQ[8] = {0}; int bestFill = 0;
    for (int lv = 0; lv < SQ_LEVELS; lv++) {
        int id = lv + 1, sp = 0, area = 0, border = 0, x0 = sw, x1 = -1, y0 = sh, y1 = -1;
        if (G[start] >= TG[lv]) continue;
        mark[start] = id; stack[sp++] = start;
        while (sp) {
            int p = stack[--sp], x = p % sw, y = p / sw; area++;
            if (x == 0 || y == 0 || x == sw - 1 || y == sh - 1) border++;
            if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
            int nb[4] = {p - 1, p + 1, p - sw, p + sw}, ok[4] = {x > 0, x < sw - 1, y > 0, y < sh - 1};
            for (int k = 0; k < 4; k++) {
                if (!ok[k] || mark[nb[k]] == id) continue;
                const uint8_t *q = sm + nb[k] * 4;
                float d = sqrtf((q[0] - med[0]) * (q[0] - med[0]) + (q[1] - med[1]) * (q[1] - med[1]) + (q[2] - med[2]) * (q[2] - med[2]));
                if (G[nb[k]] < TG[lv] && d < TC[lv]) { mark[nb[k]] = id; stack[sp++] = nb[k]; }
            }
        }
        if (border || area < 120) continue; /* it runs off the photo (a wall, a table): no reference; or a speck */
        /* its holes filled: the pixels of its box (one pixel wider) not reached from the box's frame round the region */
        int bw = x1 - x0 + 3, bh = y1 - y0 + 3, bn = bw * bh;
        free(fill); fill = malloc((size_t)bn);
        if (!fill) goto done;
        for (int y = 0; y < bh; y++) for (int x = 0; x < bw; x++) {
            int X = x0 - 1 + x, Y = y0 - 1 + y;
            fill[y * bw + x] = (X >= 0 && Y >= 0 && X < sw && Y < sh && mark[Y * sw + X] == id) ? 1 : 0;
        }
        sp = 0;
        for (int y = 0; y < bh; y++) for (int x = 0; x < bw; x++) if ((y == 0 || x == 0 || y == bh - 1 || x == bw - 1) && !fill[y * bw + x]) { fill[y * bw + x] = 2; stack[sp++] = y * bw + x; }
        while (sp) {
            int p = stack[--sp], x = p % bw, y = p / bw;
            int nb[4] = {p - 1, p + 1, p - bw, p + bw}, ok[4] = {x > 0, x < bw - 1, y > 0, y < bh - 1};
            for (int k = 0; k < 4; k++) if (ok[k] && !fill[nb[k]]) { fill[nb[k]] = 2; stack[sp++] = nb[k]; }
        }
        int filled = 0;
        for (int i = 0; i < bn; i++) if (fill[i] != 2) filled++;
        if ((float)filled > 0.7f * n) continue;
        /* the outline's convex hull: of each row, the outer corners of its first and last pixel (the region with its holes) */
        free(pts); pts = malloc(sizeof(float) * (size_t)bh * 8);
        free(hull); hull = malloc(sizeof(float) * ((size_t)bh * 8 + 4));
        if (!pts || !hull) goto done;
        int np = 0;
        for (int y = 1; y < bh - 1; y++) {
            int l = -1, r = -1;
            for (int x = 1; x < bw - 1; x++) if (fill[y * bw + x] != 2) { if (l < 0) l = x; r = x; }
            if (l < 0) continue;
            float X0 = (float)(x0 - 1 + l), X1 = (float)(x0 - 1 + r + 1), Y = (float)(y0 - 1 + y);
            float q4[8] = {X0, Y, X0, Y + 1, X1, Y, X1, Y + 1};
            memcpy(pts + 2 * np, q4, sizeof q4); np += 4;
        }
        qsort(pts, np, 2 * sizeof(float), sq_cmp);
        int hn = 0; /* Andrew's monotone chain */
        for (int i = 0; i < np; i++) { while (hn >= 2 && sq_cross(hull + 2 * (hn - 2), hull + 2 * (hn - 1), pts + 2 * i) <= 0) hn--; hull[2 * hn] = pts[2 * i]; hull[2 * hn + 1] = pts[2 * i + 1]; hn++; }
        for (int i = np - 2, lo = hn + 1; i >= 0; i--) { while (hn >= lo && sq_cross(hull + 2 * (hn - 2), hull + 2 * (hn - 1), pts + 2 * i) <= 0) hn--; hull[2 * hn] = pts[2 * i]; hull[2 * hn + 1] = pts[2 * i + 1]; hn++; }
        hn--; /* the last point is the first */
        if (hn < 4) continue;
        /* the largest quadrilateral with its corners on the hull: for each first corner i and opposite corner k, the farthest hull points
           on either side (each moves only forwards as k does) */
        double bestA = 0; int bi = 0, bj = 1, bk = 2, bl = 3;
        for (int i = 0; i < hn; i++) {
            int j = i + 1, l = i + 3;
            for (int k = i + 2; k < i + hn - 1; k++) {
                while (j + 1 < k && sq_tri(hull, hn, i, j + 1, k) >= sq_tri(hull, hn, i, j, k)) j++;
                if (l <= k) l = k + 1;
                while (l + 1 < i + hn && sq_tri(hull, hn, k, l + 1, i) >= sq_tri(hull, hn, k, l, i)) l++;
                double a = sq_tri(hull, hn, i, j, k) + sq_tri(hull, hn, k, l, i);
                if (a > bestA) { bestA = a; bi = i; bj = j; bk = k; bl = l; }
            }
        }
        if (!(bestA > 0)) continue;
        float fr = (float)(filled / bestA); if (fr > 1) fr = 1;
        float score = filled * fr * fr * fr * fr * fr * fr;
        if (fr < 0.88f || score <= bestScore) continue;
        bestScore = score; bestFill = (int)lroundf(fr * 100);
        int ix[4] = {bi % hn, bj % hn, bk % hn, bl % hn};
        for (int c = 0; c < 4; c++) { bestQ[2 * c] = hull[2 * ix[c]] / kx; bestQ[2 * c + 1] = hull[2 * ix[c] + 1] / ky; }
    }
    if (bestFill) {
        /* clockwise on the screen (y down) from the corner nearest the top left */
        float mx = 0, my = 0, ang[4]; int ord[4] = {0, 1, 2, 3};
        for (int c = 0; c < 4; c++) { mx += bestQ[2 * c] / 4; my += bestQ[2 * c + 1] / 4; }
        for (int c = 0; c < 4; c++) ang[c] = atan2f(bestQ[2 * c + 1] - my, bestQ[2 * c] - mx);
        for (int a = 0; a < 4; a++) for (int b = a + 1; b < 4; b++) if (ang[ord[b]] < ang[ord[a]]) { int t = ord[a]; ord[a] = ord[b]; ord[b] = t; }
        int first = 0;
        for (int c = 1; c < 4; c++) if (bestQ[2 * ord[c]] + bestQ[2 * ord[c] + 1] < bestQ[2 * ord[first]] + bestQ[2 * ord[first] + 1]) first = c;
        for (int c = 0; c < 4; c++) { int o = ord[(first + c) % 4]; out[2 * c] = bestQ[2 * o]; out[2 * c + 1] = bestQ[2 * o + 1]; }
        ret = bestFill < 1 ? 1 : bestFill;
    }
done:
    free(sm); free(G); free(mark); free(stack); free(fill); free(pts); free(hull);
    return ret;
}
