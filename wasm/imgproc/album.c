/* Old Photo Album Scanner (potentials #98):
   - a print photographed a few times from different angles: each shot straightened by its own corners, the shots lined up with the first by
     a homography refined on the pictures themselves (p_align_h: Lucas–Kanade, forward additive — eight parameters, and a gain and an offset of
     the brightness —, coarse to fine on a pyramid, Tukey's weights; glare and what lies outside left out), then sampled into one frame
     (p_album_map, p_warp_h) and joined (p_fuse): each shot's colours matched to the first's, at every pixel the darker values weighted most —
     glare only adds light —, so each spot comes from the shots in which it does not shine;
   - several prints on a scanner's glass, a table or an album's page: what differs from the background round the picture's edges (CIE Lab, with
     hysteresis), in parts, each part's sides fitted from the directions of its outline on its hull and its corners where they meet
     (p_find_prints);
   - faded colours stretched (p_auto_levels). */

/* ---------------------------------------------------------------- 3 × 3 */
static void al_mul(const double *A, const double *B, double *C) {
    double T[9];
    for (int r = 0; r < 3; r++) for (int c = 0; c < 3; c++) T[r * 3 + c] = A[r * 3] * B[c] + A[r * 3 + 1] * B[3 + c] + A[r * 3 + 2] * B[6 + c];
    memcpy(C, T, sizeof T);
}
static int al_inv(const double *M, double *R) {
    double a = M[0], b = M[1], c = M[2], d = M[3], e = M[4], f = M[5], g = M[6], h = M[7], i = M[8];
    double A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g, det = a * A + b * B + c * C;
    if (!(fabs(det) > 1e-300)) return 0;
    double T[9] = { A, -(b * i - c * h), b * f - c * e, B, a * i - c * g, -(a * f - c * d), C, -(a * h - b * g), a * e - b * d };
    for (int k = 0; k < 9; k++) R[k] = T[k] / det;
    return 1;
}
/* the homography from the rectangle 0..W × 0..H to the quad (TL, TR, BR, BL in a picture's pixels) */
static int al_rect_to(const float *quad, double W, double H, double *M) {
    double s[8], Mi[9];
    for (int k = 0; k < 8; k++) s[k] = quad[k];
    if (!ms_homog(s, W, H, Mi)) return 0;
    return al_inv(Mi, M);
}

/* ---------------------------------------------------------------- sampling */
/* bilinear RGB at (x, y) — pixel i's centre at i + ½ —; 0 outside the picture or where it is see-through */
static int al_rgb(const uint8_t *px, int w, int h, double x, double y, float *o) {
    x -= 0.5; y -= 0.5;
    if (!(x >= 0 && y >= 0 && x <= w - 1 && y <= h - 1)) return 0;
    int x0 = (int)x, y0 = (int)y, x1 = x0 + 1 < w ? x0 + 1 : x0, y1 = y0 + 1 < h ? y0 + 1 : y0;
    double fx = x - x0, fy = y - y0;
    const uint8_t *a = px + (y0 * w + x0) * 4, *b = px + (y0 * w + x1) * 4, *c = px + (y1 * w + x0) * 4, *d = px + (y1 * w + x1) * 4;
    if (a[3] < 128 || b[3] < 128 || c[3] < 128 || d[3] < 128) return 0;
    for (int k = 0; k < 3; k++) o[k] = (float)((a[k] * (1 - fx) + b[k] * fx) * (1 - fy) + (c[k] * (1 - fx) + d[k] * fx) * fy);
    return 1;
}
/* dst (dw × dh) sampled from src through H — dst's point (x, y) is src's H·(x, y) —; outside: see-through black */
API int p_warp_h(const uint8_t *src, int sw, int sh, const float *H, uint8_t *dst, int dw, int dh) {
    double M[9];
    for (int k = 0; k < 9; k++) M[k] = H[k];
    for (int y = 0; y < dh; y++) for (int x = 0; x < dw; x++) {
        double X = x + 0.5, Y = y + 0.5, wq = M[6] * X + M[7] * Y + M[8];
        uint8_t *o = dst + (y * dw + x) * 4;
        float c[3];
        if (wq > 1e-12 && al_rgb(src, sw, sh, (M[0] * X + M[1] * Y + M[2]) / wq, (M[3] * X + M[4] * Y + M[5]) / wq, c)) {
            o[0] = (uint8_t)(c[0] + 0.5f); o[1] = (uint8_t)(c[1] + 0.5f); o[2] = (uint8_t)(c[2] + 0.5f); o[3] = 255;
        } else { o[0] = o[1] = o[2] = 0; o[3] = 0; }
    }
    return 1;
}
/* The homography for p_warp_h that samples shot k into the output frame (Wo × Ho): the frame's point to the small frame (ws × hs) the shots were
   lined up in, through A (the first shot's small frame → shot k's), to shot k's pixels through its corners. A = NULL: the identity. */
API int p_album_map(const float *quad, double ws, double hs, const float *A, double Wo, double Ho, float *out) {
    double R[9], Am[9] = {1, 0, 0, 0, 1, 0, 0, 0, 1}, D[9] = {ws / Wo, 0, 0, 0, hs / Ho, 0, 0, 0, 1}, G[9];
    if (!al_rect_to(quad, ws, hs, R)) return 0;
    if (A) for (int k = 0; k < 9; k++) Am[k] = A[k];
    al_mul(R, Am, G); al_mul(G, D, G);
    for (int k = 0; k < 9; k++) out[k] = (float)(G[k] / G[8]);
    return 1;
}

/* ---------------------------------------------------------------- lining two shots up */
typedef struct { float *v; int w, h; } AlImg;
static void al_free(AlImg *a) { free(a->v); a->v = NULL; }
/* luma, NaN where see-through */
static AlImg al_luma(const uint8_t *px, int w, int h) {
    AlImg a = { malloc(sizeof(float) * (size_t)w * h), w, h };
    if (!a.v) return a;
    for (int i = 0; i < w * h; i++) {
        const uint8_t *p = px + i * 4;
        a.v[i] = p[3] < 128 ? NAN : 0.2126f * p[0] + 0.7152f * p[1] + 0.0722f * p[2];
    }
    return a;
}
static AlImg al_half(AlImg a) {
    AlImg b = { NULL, a.w / 2, a.h / 2 };
    if (b.w < 1 || b.h < 1 || !a.v) return b;
    b.v = malloc(sizeof(float) * (size_t)b.w * b.h);
    if (!b.v) return b;
    for (int y = 0; y < b.h; y++) for (int x = 0; x < b.w; x++) {
        const float *p = a.v + (2 * y) * a.w + 2 * x;
        b.v[y * b.w + x] = (p[0] + p[1] + p[a.w] + p[a.w + 1]) / 4; /* NaN if any is */
    }
    return b;
}
static float al_bil(const AlImg *a, double x, double y) {
    x -= 0.5; y -= 0.5;
    if (!(x >= 0 && y >= 0 && x <= a->w - 1 && y <= a->h - 1)) return NAN;
    int x0 = (int)x, y0 = (int)y, x1 = x0 + 1 < a->w ? x0 + 1 : x0, y1 = y0 + 1 < a->h ? y0 + 1 : y0;
    double fx = x - x0, fy = y - y0;
    return (float)((a->v[y0 * a->w + x0] * (1 - fx) + a->v[y0 * a->w + x1] * fx) * (1 - fy) + (a->v[y1 * a->w + x0] * (1 - fx) + a->v[y1 * a->w + x1] * fx) * fy);
}
static int al_solve(double *A, double *b, int n) { /* A (n × n, row-major) x = b, in place; 0 when singular */
    for (int c = 0; c < n; c++) {
        int p = c;
        for (int r = c + 1; r < n; r++) if (fabs(A[r * n + c]) > fabs(A[p * n + c])) p = r;
        if (fabs(A[p * n + c]) < 1e-18) return 0;
        if (p != c) { for (int q = 0; q < n; q++) { double t = A[c * n + q]; A[c * n + q] = A[p * n + q]; A[p * n + q] = t; } double t = b[c]; b[c] = b[p]; b[p] = t; }
        for (int r = c + 1; r < n; r++) { double f = A[r * n + c] / A[c * n + c]; if (f == 0) continue; for (int q = c; q < n; q++) A[r * n + q] -= f * A[c * n + q]; b[r] -= f * b[c]; }
    }
    for (int r = n - 1; r >= 0; r--) { double s = b[r]; for (int q = r + 1; q < n; q++) s -= A[r * n + q] * b[q]; b[r] = s / A[r * n + r]; }
    return 1;
}
#define AL_LEVELS 4
#define AL_GLARE 242.0f
/* H (3 × 3) taking T's pixels to I's — T and I two straightened shots of one print, the same size —, from the identity; out = H (9), then
   info = [the residual's robust scale (levels), the share of T's pixels used at the finest level, 1 when it settled, iterations]. Returns 0
   when they cannot be lined up (too little left to compare, or a singular system). */
API int p_align_h(const uint8_t *T, const uint8_t *I, int w, int h, float *out, float *info) {
    AlImg tp[AL_LEVELS] = {{0}}, ip[AL_LEVELS] = {{0}};
    int nl = 0, ok = 0, its = 0, settled = 0;
    double p[10] = {0, 0, 0, 0, 0, 0, 0, 0, 1, 0}; /* the homography's eight (normalised coordinates), gain, offset */
    float sigma = 20, used = 0;
    float *res = NULL;
    tp[0] = al_luma(T, w, h); ip[0] = al_luma(I, w, h);
    if (!tp[0].v || !ip[0].v) goto done;
    for (nl = 1; nl < AL_LEVELS; nl++) {
        if (tp[nl - 1].w < 120 || tp[nl - 1].h < 120) break;
        tp[nl] = al_half(tp[nl - 1]); ip[nl] = al_half(ip[nl - 1]);
        if (!tp[nl].v || !ip[nl].v) goto done;
    }
    res = malloc(sizeof(float) * ((size_t)w * h / 3 + 16));
    if (!res) goto done;
    for (int lv = nl - 1; lv >= 0; lv--) {
        const AlImg *a = &tp[lv], *b = &ip[lv];
        double cx = a->w / 2.0, cy = a->h / 2.0, sc = (a->w > a->h ? a->w : a->h) / 2.0;
        int maxit = lv == nl - 1 ? 60 : lv == 0 ? 20 : 30;
        for (int it = 0; it < maxit; it++) {
            double A[100] = {0}, g[10] = {0};
            int nres = 0, n = 0, step = 1;
            if ((double)a->w * a->h > 300000) step = 2; /* the finest level: every other row is enough */
            for (int y = 0; y < a->h; y += step) for (int x = 0; x < a->w; x++) {
                float t = a->v[y * a->w + x];
                if (!(t == t) || t >= AL_GLARE) continue;
                double xn = (x + 0.5 - cx) / sc, yn = (y + 0.5 - cy) / sc;
                double D = p[6] * xn + p[7] * yn + 1;
                if (!(D > 1e-6)) continue;
                double X = ((1 + p[0]) * xn + p[1] * yn + p[2]) / D, Y = (p[3] * xn + (1 + p[4]) * yn + p[5]) / D;
                double px_ = X * sc + cx, py_ = Y * sc + cy;
                float iv = al_bil(b, px_, py_);
                if (!(iv == iv) || iv >= AL_GLARE) continue;
                float gx = (al_bil(b, px_ + 1, py_) - al_bil(b, px_ - 1, py_)) / 2, gy = (al_bil(b, px_, py_ + 1) - al_bil(b, px_, py_ - 1)) / 2;
                if (!(gx == gx) || !(gy == gy)) continue;
                double r = p[8] * iv + p[9] - t;
                if (nres < w * h / 3 && ((x + y) & 3) == 0) res[nres++] = (float)fabs(r);
                double c = 4.685 * sigma, u = r / c, wt = fabs(u) < 1 ? (1 - u * u) * (1 - u * u) : 0;
                if (wt <= 0) continue;
                double ax = p[8] * gx * sc, ay = p[8] * gy * sc, J[10];
                J[0] = ax * xn / D; J[1] = ax * yn / D; J[2] = ax / D;
                J[3] = ay * xn / D; J[4] = ay * yn / D; J[5] = ay / D;
                J[6] = -(ax * X + ay * Y) * xn / D; J[7] = -(ax * X + ay * Y) * yn / D;
                J[8] = iv; J[9] = 1;
                for (int i = 0; i < 10; i++) { g[i] -= wt * J[i] * r; for (int j = i; j < 10; j++) A[i * 10 + j] += wt * J[i] * J[j]; }
                n++;
            }
            if (n < 200) goto done;
            for (int i = 0; i < 10; i++) for (int j = 0; j < i; j++) A[i * 10 + j] = A[j * 10 + i];
            for (int i = 0; i < 10; i++) A[i * 10 + i] *= 1 + 1e-6;
            if (!al_solve(A, g, 10)) goto done;
            for (int i = 0; i < 10; i++) p[i] += g[i];
            if (nres > 50) { qsort(res, nres, sizeof(float), ms_cmpf); float s2 = 1.4826f * res[nres / 2]; sigma = s2 < 2 ? 2 : s2; }
            its++;
            used = (float)n * step / ((float)a->w * a->h);
            double move = 0;
            for (int i = 0; i < 8; i++) move += fabs(g[i]);
            if (move * sc < 0.003) { if (lv == 0) settled = 1; break; }
        }
    }
    {
        /* back to pixels at the finest level: H = N⁻¹ · Hn · N, N(x) = (x − c) / sc */
        double cx = w / 2.0, cy = h / 2.0, sc = (w > h ? w : h) / 2.0;
        double Hn[9] = {1 + p[0], p[1], p[2], p[3], 1 + p[4], p[5], p[6], p[7], 1};
        double N[9] = {1 / sc, 0, -cx / sc, 0, 1 / sc, -cy / sc, 0, 0, 1}, Ni[9] = {sc, 0, cx, 0, sc, cy, 0, 0, 1}, M[9];
        al_mul(Hn, N, M); al_mul(Ni, M, M);
        for (int k = 0; k < 9; k++) out[k] = (float)(M[k] / M[8]);
        ok = 1;
    }
done:
    info[0] = sigma; info[1] = used; info[2] = (float)settled; info[3] = (float)its;
    for (int lv = 0; lv < AL_LEVELS; lv++) { al_free(&tp[lv]); al_free(&ip[lv]); }
    free(res);
    return ok;
}

/* ---------------------------------------------------------------- joining the shots */
/* K pictures of w × h (one after another in stack — each shot sampled into the same frame, see-through where it has nothing) → out: each
   shot's colours matched to the first's (a gain a channel: the median of their ratios where neither shines nor is dark), then at every pixel
   the shots weighted by exp(−(L − L_min) / tau) of their brightness L above the darkest there — glare only adds light. info = [the share of
   the print whose colour came mostly from shots other than the first because the first shone there, the shots' gains (3 × K), each shot's
   share of the print where it shone — brighter than the darkest there by more than 2·tau — (K)]. */
API int p_fuse(const uint8_t *stack, int K, int w, int h, float tau, uint8_t *out, float *info) {
    size_t n = (size_t)w * h;
    float gain[3 * 32];
    if (K < 1 || K > 32) return 0;
    if (tau < 1) tau = 1;
    /* the gains: a sample of the pixels where shot k and the first both have the print, neither near white nor dark */
    float *ra = malloc(sizeof(float) * (n / 4 + 16));
    if (!ra) return 0;
    for (int k = 0; k < K; k++) for (int c = 0; c < 3; c++) {
        if (k == 0) { gain[c] = 1; continue; }
        int m = 0;
        const uint8_t *A = stack, *B = stack + (size_t)k * n * 4;
        for (size_t i = 0; i < n; i += 4) {
            const uint8_t *a = A + i * 4, *b = B + i * 4;
            if (a[3] < 128 || b[3] < 128) continue;
            float la = 0.2126f * a[0] + 0.7152f * a[1] + 0.0722f * a[2], lb = 0.2126f * b[0] + 0.7152f * b[1] + 0.0722f * b[2];
            if (la < 25 || lb < 25 || la > 220 || lb > 220 || a[c] < 8 || b[c] < 8) continue;
            ra[m++] = (float)a[c] / b[c];
        }
        if (m < 100) { gain[k * 3 + c] = 1; continue; }
        qsort(ra, m, sizeof(float), ms_cmpf);
        float g = ra[m / 2];
        gain[k * 3 + c] = g < 0.5f ? 0.5f : g > 2 ? 2 : g;
    }
    free(ra);
    size_t moved = 0, inprint = 0, shone[32] = {0};
    for (size_t i = 0; i < n; i++) {
        float v[32][3], L[32], lmin = 1e9f;
        int have[32], any = 0;
        for (int k = 0; k < K; k++) {
            const uint8_t *s = stack + ((size_t)k * n + i) * 4;
            have[k] = s[3] >= 128;
            if (!have[k]) continue;
            for (int c = 0; c < 3; c++) v[k][c] = s[c] * gain[k * 3 + c];
            L[k] = 0.2126f * v[k][0] + 0.7152f * v[k][1] + 0.0722f * v[k][2];
            if (L[k] < lmin) lmin = L[k];
            any = 1;
        }
        uint8_t *o = out + i * 4;
        if (!any) { o[0] = o[1] = o[2] = 0; o[3] = 0; continue; }
        float acc[3] = {0, 0, 0}, ws = 0, w0 = 0;
        for (int k = 0; k < K; k++) {
            if (!have[k]) continue;
            float wk = expf(-(L[k] - lmin) / tau);
            for (int c = 0; c < 3; c++) acc[c] += wk * v[k][c];
            ws += wk; if (k == 0) w0 = wk;
            if (L[k] - lmin > 2 * tau) shone[k]++;
        }
        for (int c = 0; c < 3; c++) { float x = acc[c] / ws; o[c] = (uint8_t)(x < 0 ? 0 : x > 255 ? 255 : x + 0.5f); }
        o[3] = 255;
        inprint++;
        if (have[0] && w0 / ws < 0.5f && L[0] - lmin > 2 * tau) moved++;
    }
    info[0] = inprint ? (float)moved / inprint : 0;
    for (int k = 0; k < K; k++) for (int c = 0; c < 3; c++) info[1 + k * 3 + c] = gain[k * 3 + c];
    for (int k = 0; k < K; k++) info[1 + 3 * K + k] = inprint ? (float)shone[k] / inprint : 0;
    return 1;
}

/* ---------------------------------------------------------------- several prints in one picture */
/* The prints on a scanner's glass, a table or an album's page: in a copy at most PR_MAX px long, the background's colour (the median of a band
   round the edges), how far each pixel is from it in CIE Lab (blurred), Otsu's threshold of that with hysteresis (at least `minDiff`), the
   parts that differ — closed and their holes filled —, and of each part covering 0.4 – 90 % of the picture the largest quadrilateral on its
   hull, where the part fills at least 85 % of it, its sides then fitted from the directions of the outline on the hull (pr_fit_dirs; else to
   the nearest side, pr_fit_sides). out: up to `max` quads (8 floats each, TL, TR, BR, BL in the picture's pixels, top to bottom, then left to
   right), fills: how well each part fills its quad. Returns how many. */
#define PR_MAX 1200
/* a line through weighted points: (a, b) its unit normal, c = a·x + b·y — the points' principal axis, reweighted 8 times with Tukey's
   weights on their distances from it (the points of a corner cut off, a notch, fall away); 0 when too few points carry weight */
static int pr_line(const float *pt, const unsigned char *grp, int np, int g, double *L) {
    double a = 0, b = 0, c = 0, sc = 1e9;
    float *r = malloc(sizeof(float) * (np + 1));
    if (!r) return 0;
    for (int it = 0; it < 9; it++) {
        double sw_ = 0, mx = 0, my = 0, sxx = 0, sxy = 0, syy = 0, tk = 4.685 * sc;
        #define PR_W(i) (it == 0 ? 1.0 : (fabs((a * pt[2 * (i)] + b * pt[2 * (i) + 1] - c) / tk) < 1 ? \
            (1 - pow((a * pt[2 * (i)] + b * pt[2 * (i) + 1] - c) / tk, 2)) * (1 - pow((a * pt[2 * (i)] + b * pt[2 * (i) + 1] - c) / tk, 2)) : 0))
        for (int i = 0; i < np; i++) { if (grp[i] != g) continue; double w = PR_W(i); sw_ += w; mx += w * pt[2 * i]; my += w * pt[2 * i + 1]; }
        if (sw_ < 6) { free(r); return 0; }
        mx /= sw_; my /= sw_;
        for (int i = 0; i < np; i++) {
            if (grp[i] != g) continue;
            double w = PR_W(i), ex = pt[2 * i] - mx, ey = pt[2 * i + 1] - my;
            sxx += w * ex * ex; sxy += w * ex * ey; syy += w * ey * ey;
        }
        #undef PR_W
        double th = 0.5 * atan2(2 * sxy, sxx - syy);
        a = -sin(th); b = cos(th); c = a * mx + b * my;
        int m = 0;
        for (int i = 0; i < np; i++) if (grp[i] == g) r[m++] = (float)fabs(a * pt[2 * i] + b * pt[2 * i + 1] - c);
        qsort(r, m, sizeof(float), ms_cmpf);
        sc = 1.4826 * r[m / 2]; if (sc < 0.6) sc = 0.6;
    }
    free(r);
    L[0] = a; L[1] = b; L[2] = c;
    return 1;
}
/* A part's quad from the directions of its outline: the outline's normals (from the part's mask blurred) gathered by direction — a print's
   sides come in two pairs of near-parallel lines; a corner cut by a photo corner, a notch's walls, go another way and are left out —, each
   pair split by which side of the middle a point lies, a line through each side, the corners where the lines meet. */
/* how far a point lies from a convex polygon's outline (its hull, hn points) */
static float pr_hull_dist(const float *hull, int hn, float x, float y) {
    float best = 1e30f;
    for (int k = 0; k < hn; k++) {
        const float *a = hull + 2 * k, *b = hull + 2 * ((k + 1) % hn);
        float dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy, t = l2 > 0 ? ((x - a[0]) * dx + (y - a[1]) * dy) / l2 : 0;
        if (t < 0) t = 0; if (t > 1) t = 1;
        float ex = a[0] + t * dx - x, ey = a[1] + t * dy - y, d = ex * ex + ey * ey;
        if (d < best) best = d;
    }
    return sqrtf(best);
}
static int pr_fit_dirs(const uint8_t *mask, int sw, int sh, int id, int x0, int y0, int x1, int y1, const float *hull, int hn, const float *q0, float *q) {
    int bx0 = x0 - 3 < 0 ? 0 : x0 - 3, by0 = y0 - 3 < 0 ? 0 : y0 - 3, bx1 = x1 + 3 >= sw ? sw - 1 : x1 + 3, by1 = y1 + 3 >= sh ? sh - 1 : y1 + 3;
    int bw = bx1 - bx0 + 1, bh = by1 - by0 + 1, cap = 4 * (bw + bh) * 3 + 64, np = 0, ok = 0;
    float *f = malloc(sizeof(float) * (size_t)bw * bh), *g = malloc(sizeof(float) * (size_t)bw * bh), *pt = malloc(sizeof(float) * 2 * cap), *th = malloc(sizeof(float) * cap), *wt = malloc(sizeof(float) * cap);
    unsigned char *grp = malloc(cap);
    if (!f || !g || !pt || !th || !wt || !grp) goto out;
    for (int y = 0; y < bh; y++) for (int x = 0; x < bw; x++) f[y * bw + x] = mask[(by0 + y) * sw + bx0 + x] == id ? 1.0f : 0.0f;
    for (int pass = 0; pass < 2; pass++) { /* a binomial blur twice each way */
        for (int y = 0; y < bh; y++) for (int x = 0; x < bw; x++) { float l = f[y * bw + (x > 0 ? x - 1 : x)], r = f[y * bw + (x < bw - 1 ? x + 1 : x)]; g[y * bw + x] = 0.25f * l + 0.5f * f[y * bw + x] + 0.25f * r; }
        for (int y = 0; y < bh; y++) for (int x = 0; x < bw; x++) { float u = g[(y > 0 ? y - 1 : y) * bw + x], d = g[(y < bh - 1 ? y + 1 : y) * bw + x]; f[y * bw + x] = 0.25f * u + 0.5f * g[y * bw + x] + 0.25f * d; }
    }
    double hist[36] = {0};
    for (int y = 1; y < bh - 1; y++) for (int x = 1; x < bw - 1; x++) {
        int X = bx0 + x, Y = by0 + y;
        if (mask[Y * sw + X] != id) continue;
        int edge = (X == 0 || mask[Y * sw + X - 1] != id) || (X == sw - 1 || mask[Y * sw + X + 1] != id) || (Y == 0 || mask[(Y - 1) * sw + X] != id) || (Y == sh - 1 || mask[(Y + 1) * sw + X] != id);
        if (!edge || np >= cap) continue;
        float gx = f[y * bw + x + 1] - f[y * bw + x - 1], gy = f[(y + 1) * bw + x] - f[(y - 1) * bw + x], m = sqrtf(gx * gx + gy * gy);
        if (m < 1e-3f) continue;
        float t = atan2f(gy, gx); /* inwards */
        pt[2 * np] = X + 0.5f - 0.5f * gx / m; pt[2 * np + 1] = Y + 0.5f - 0.5f * gy / m;
        /* only the outline on the part's hull: a print's own edges — a notch where the print is the background's colour lies inside it */
        if (pr_hull_dist(hull, hn, pt[2 * np], pt[2 * np + 1]) > 1.8f) continue;
        th[np] = t; wt[np] = m;
        float tm = t < 0 ? t + 3.14159265f : t; if (tm >= 3.14159265f) tm -= 3.14159265f;
        hist[(int)(tm / 3.14159265f * 36) % 36] += m;
        np++;
    }
    if (np < 40) goto out;
    double sm[36];
    for (int i = 0; i < 36; i++) sm[i] = hist[(i + 35) % 36] + 2 * hist[i] + hist[(i + 1) % 36];
    int p1 = 0, p2 = -1;
    for (int i = 1; i < 36; i++) if (sm[i] > sm[p1]) p1 = i;
    for (int i = 0; i < 36; i++) { int dd = abs(i - p1); if (dd > 18) dd = 36 - dd; if (dd >= 8 && (p2 < 0 || sm[i] > sm[p2])) p2 = i; }
    if (p2 < 0 || sm[p2] < 0.15 * sm[p1]) goto out;
    double phi[2];
    for (int k = 0; k < 2; k++) { /* the pair's direction: the mean of 2θ near its peak */
        int pk = k ? p2 : p1; double cx = 0, cy = 0, mid = (pk + 0.5) * 3.14159265 / 36;
        for (int i = 0; i < np; i++) {
            double dt = fmod(th[i] - mid + 10 * 3.14159265, 3.14159265); if (dt > 3.14159265 / 2) dt -= 3.14159265;
            if (fabs(dt) > 0.2) continue;
            cx += wt[i] * cos(2 * th[i]); cy += wt[i] * sin(2 * th[i]);
        }
        phi[k] = 0.5 * atan2(cy, cx);
    }
    double mx = 0, my = 0;
    for (int i = 0; i < np; i++) { mx += pt[2 * i]; my += pt[2 * i + 1]; }
    mx /= np; my /= np;
    for (int i = 0; i < np; i++) {
        grp[i] = 255;
        for (int k = 0; k < 2; k++) {
            double dt = fmod(th[i] - phi[k] + 10 * 3.14159265, 3.14159265); if (dt > 3.14159265 / 2) dt -= 3.14159265;
            if (fabs(dt) > 0.39) continue; /* 22.5° */
            double side = (pt[2 * i] - mx) * cos(phi[k]) + (pt[2 * i + 1] - my) * sin(phi[k]);
            grp[i] = (unsigned char)(2 * k + (side > 0));
        }
    }
    double Ls[4][3];
    for (int k = 0; k < 4; k++) if (!pr_line(pt, grp, np, k, Ls[k])) goto out;
    float c4[8];
    int nc = 0;
    for (int a = 0; a < 2; a++) for (int b = 2; b < 4; b++) {
        const double *P = Ls[a], *Q = Ls[b];
        double det = P[0] * Q[1] - P[1] * Q[0];
        if (fabs(det) < 1e-6) goto out;
        c4[2 * nc] = (float)((P[2] * Q[1] - P[1] * Q[2]) / det); c4[2 * nc + 1] = (float)((P[0] * Q[2] - P[2] * Q[0]) / det); nc++;
    }
    { /* TL, TR, BR, BL: round the middle, the one nearest the top left first */
        float cx = 0, cy = 0, ang[4]; int ord[4] = {0, 1, 2, 3};
        for (int k = 0; k < 4; k++) { cx += c4[2 * k] / 4; cy += c4[2 * k + 1] / 4; }
        for (int k = 0; k < 4; k++) ang[k] = atan2f(c4[2 * k + 1] - cy, c4[2 * k] - cx);
        for (int a = 0; a < 4; a++) for (int b = a + 1; b < 4; b++) if (ang[ord[b]] < ang[ord[a]]) { int t = ord[a]; ord[a] = ord[b]; ord[b] = t; }
        int first = 0;
        for (int k = 1; k < 4; k++) if (c4[2 * ord[k]] + c4[2 * ord[k] + 1] < c4[2 * ord[first]] + c4[2 * ord[first] + 1]) first = k;
        float nq[8];
        for (int k = 0; k < 4; k++) { int o = ord[(first + k) % 4]; nq[2 * k] = c4[2 * o]; nq[2 * k + 1] = c4[2 * o + 1]; }
        double area0 = 0, area1 = 0;
        for (int k = 0; k < 4; k++) {
            int j = (k + 1) & 3;
            area0 += (double)q0[2 * k] * q0[2 * j + 1] - (double)q0[2 * j] * q0[2 * k + 1];
            area1 += (double)nq[2 * k] * nq[2 * j + 1] - (double)nq[2 * j] * nq[2 * k + 1];
            if (!(sq_cross(nq + 2 * k, nq + 2 * j, nq + 2 * ((k + 2) & 3)) > 0)) goto out;
        }
        if (!(fabs(area1) > 0.85 * fabs(area0) && fabs(area1) < 1.5 * fabs(area0))) goto out;
        for (int k = 0; k < 4; k++) if (nq[2 * k] < -0.02f * sw || nq[2 * k] > 1.02f * sw || nq[2 * k + 1] < -0.02f * sh || nq[2 * k + 1] > 1.02f * sh) goto out;
        memcpy(q, nq, sizeof nq);
        ok = 1;
    }
out:
    free(f); free(g); free(pt); free(th); free(wt); free(grp);
    return ok;
}
/* The fallback when the outline's directions do not give two pairs of sides: each point of the part's outline (the edges between its pixels
   and the others') to the nearest side of the quad q (TL, TR, BR, BL; small px) where it lies along that side, each side's line by least
   squares reweighted with Tukey's weights (the points of a corner hidden under a photo corner or a thumb, a notch where the print is the
   background's colour, fall away), the corners where neighbouring lines meet. q is replaced when the four lines give a convex quad near it;
   returns 1 then. */
static int pr_fit_sides(const uint8_t *mask, int sw, int sh, int id, int x0, int y0, int x1, int y1, float *q) {
    int cap = 4 * ((x1 - x0 + 3) + (y1 - y0 + 3)) * 4 + 64, np = 0;
    float *pt = malloc(sizeof(float) * 2 * cap);
    if (!pt) return 0;
    for (int y = y0; y <= y1; y++) for (int x = x0; x <= x1; x++) {
        if (mask[y * sw + x] != id) continue;
        int nb[4][2] = {{-1, 0}, {1, 0}, {0, -1}, {0, 1}};
        for (int k = 0; k < 4; k++) {
            int u = x + nb[k][0], v = y + nb[k][1];
            if (u >= 0 && v >= 0 && u < sw && v < sh && mask[v * sw + u] == id) continue;
            if (np >= cap) continue;
            pt[2 * np] = x + 0.5f + 0.5f * nb[k][0]; pt[2 * np + 1] = y + 0.5f + 0.5f * nb[k][1]; np++;
        }
    }
    double L[4][3]; /* a, b, c: a·x + b·y = c, (a, b) a unit normal */
    int ok = 1;
    float *r = malloc(sizeof(float) * (np + 1));
    unsigned char *side = malloc(np + 1);
    if (!r || !side) { free(pt); free(r); free(side); return 0; }
    for (int i = 0; i < np; i++) {
        double best = 1e30; int bs = -1;
        for (int k = 0; k < 4; k++) {
            const float *A = q + 2 * k, *B = q + 2 * ((k + 1) & 3);
            double dx = B[0] - A[0], dy = B[1] - A[1], len = sqrt(dx * dx + dy * dy);
            if (len < 4) continue;
            double t = ((pt[2 * i] - A[0]) * dx + (pt[2 * i + 1] - A[1]) * dy) / (len * len);
            if (t < -0.25 || t > 1.25) continue;
            double d = fabs((pt[2 * i] - A[0]) * dy - (pt[2 * i + 1] - A[1]) * dx) / len;
            double lim = 0.18 * len; if (lim < 6) lim = 6;
            if (d < best && d < lim) { best = d; bs = k; }
        }
        side[i] = (unsigned char)(bs < 0 ? 255 : bs);
    }
    for (int k = 0; k < 4 && ok; k++) {
        const float *A = q + 2 * k, *B = q + 2 * ((k + 1) & 3);
        double dx = B[0] - A[0], dy = B[1] - A[1], len = sqrt(dx * dx + dy * dy);
        if (len < 4) { ok = 0; break; }
        double a = dy / len, b = -dx / len, c = a * A[0] + b * A[1], sc = 3;
        for (int it = 0; it < 8; it++) {
            int m = 0;
            for (int i = 0; i < np; i++) if (side[i] == k) r[m++] = (float)fabs(a * pt[2 * i] + b * pt[2 * i + 1] - c);
            if (m < 8) { ok = 0; break; }
            qsort(r, m, sizeof(float), ms_cmpf);
            sc = 1.4826 * r[m / 2]; if (sc < 0.6) sc = 0.6;
            double tk = 4.685 * sc, sw_ = 0, mx = 0, my = 0;
            for (int i = 0; i < np; i++) {
                if (side[i] != k) continue;
                double u = (a * pt[2 * i] + b * pt[2 * i + 1] - c) / tk, w = fabs(u) < 1 ? (1 - u * u) * (1 - u * u) : 0;
                sw_ += w; mx += w * pt[2 * i]; my += w * pt[2 * i + 1];
            }
            if (sw_ < 4) { ok = 0; break; }
            mx /= sw_; my /= sw_;
            double sxx = 0, sxy = 0, syy = 0;
            for (int i = 0; i < np; i++) {
                if (side[i] != k) continue;
                double u = (a * pt[2 * i] + b * pt[2 * i + 1] - c) / tk, w = fabs(u) < 1 ? (1 - u * u) * (1 - u * u) : 0;
                double ex = pt[2 * i] - mx, ey = pt[2 * i + 1] - my;
                sxx += w * ex * ex; sxy += w * ex * ey; syy += w * ey * ey;
            }
            /* the line's direction: the principal axis; its normal kept on the side it had */
            double th = 0.5 * atan2(2 * sxy, sxx - syy), na = -sin(th), nb = cos(th);
            if (na * a + nb * b < 0) { na = -na; nb = -nb; }
            a = na; b = nb; c = a * mx + b * my;
        }
        L[k][0] = a; L[k][1] = b; L[k][2] = c;
    }
    free(pt); free(r); free(side);
    if (!ok) return 0;
    float nq[8];
    for (int k = 0; k < 4; k++) { /* corner k = side (k + 3) % 4 ∩ side k */
        const double *P = L[(k + 3) & 3], *Q = L[k];
        double det = P[0] * Q[1] - P[1] * Q[0];
        if (fabs(det) < 1e-6) return 0;
        nq[2 * k] = (float)((P[2] * Q[1] - P[1] * Q[2]) / det); nq[2 * k + 1] = (float)((P[0] * Q[2] - P[2] * Q[0]) / det);
    }
    double area0 = 0, area1 = 0, minside = 1e30;
    for (int k = 0; k < 4; k++) {
        int j = (k + 1) & 3;
        area0 += (double)q[2 * k] * q[2 * j + 1] - (double)q[2 * j] * q[2 * k + 1];
        area1 += (double)nq[2 * k] * nq[2 * j + 1] - (double)nq[2 * j] * nq[2 * k + 1];
        double sl = hypot(q[2 * j] - q[2 * k], q[2 * j + 1] - q[2 * k + 1]); if (sl < minside) minside = sl;
        double cr = sq_cross(nq + 2 * k, nq + 2 * j, nq + 2 * ((k + 2) & 3));
        if (!(cr > 0)) return 0; /* convex, turning the same way as the quad (clockwise on the screen) */
    }
    for (int k = 0; k < 4; k++) if (hypot(nq[2 * k] - q[2 * k], nq[2 * k + 1] - q[2 * k + 1]) > 0.3 * minside) return 0;
    if (!(fabs(area1) > 0.9 * fabs(area0) && fabs(area1) < 1.4 * fabs(area0))) return 0;
    memcpy(q, nq, sizeof nq);
    return 1;
}
static int pr_cmp(const void *a, const void *b) {
    const float *p = (const float *)a, *q = (const float *)b;
    float ya = (p[1] + p[3] + p[5] + p[7]) / 4, yb = (q[1] + q[3] + q[5] + q[7]) / 4, xa = (p[0] + p[2] + p[4] + p[6]) / 4, xb = (q[0] + q[2] + q[4] + q[6]) / 4;
    float ha = fabsf(p[7] - p[1]) / 2; /* rows of prints: the same row when their middles are within half a print's height */
    if (fabsf(ya - yb) > ha) return ya < yb ? -1 : 1;
    return xa < xb ? -1 : xa > xb;
}
API int p_find_prints(const uint8_t *px, int w, int h, float minDiff, float *out, float *fills, int max) {
    if (w < 16 || h < 16 || max < 1) return 0;
    float s = (w > h ? w : h) > PR_MAX ? (float)PR_MAX / (w > h ? w : h) : 1.0f;
    int sw = (int)lroundf(w * s), sh = (int)lroundf(h * s), n = sw * sh, found = 0;
    float kx = (float)sw / w, ky = (float)sh / h;
    uint8_t *sm = malloc((size_t)n * 4), *mask = malloc((size_t)n), *tmp = malloc((size_t)n);
    float *d = malloc(sizeof(float) * (size_t)n), *pts = malloc(sizeof(float) * ((size_t)sh * 8 + 8)), *hull = malloc(sizeof(float) * ((size_t)sh * 8 + 8));
    int32_t *stack = malloc(sizeof(int32_t) * (size_t)n);
    float *qs = malloc(sizeof(float) * 8 * 64), fl[64];
    if (!sm || !mask || !tmp || !d || !pts || !hull || !stack || !qs) goto done;
    p_resize(px, w, h, sm, sw, sh);
    p_blur(sm, sw, sh, 1.2f);
    /* how far each pixel's colour lies from the background's (ΔE in CIE Lab): the background's colour the median of a band round the
       edges (3 % deep), its own spread the 95th percentile of ΔE in that band; pixels clearly apart (Otsu's threshold of ΔE, at least twice
       the low one and minDiff) and the pixels joined to them that are apart at all (2.5 × the spread, at least 5: hysteresis — a print's dark
       sky on a dark table stays with the print it is part of) */
    {
        float *L = malloc(sizeof(float) * (size_t)n * 3);
        int band = (sw < sh ? sw : sh) * 3 / 100 + 1, m = 0;
        float *bv = malloc(sizeof(float) * (size_t)n);
        if (!L || !bv) { free(L); free(bv); goto done; }
        static float lin[256]; static int linit = 0;
        if (!linit) { for (int v = 0; v < 256; v++) { float c = v / 255.0f; lin[v] = c <= 0.04045f ? c / 12.92f : powf((c + 0.055f) / 1.055f, 2.4f); } linit = 1; }
        for (int i = 0; i < n; i++) {
            const uint8_t *p = sm + i * 4;
            float r = lin[p[0]], g = lin[p[1]], b = lin[p[2]];
            float X = (0.4124f * r + 0.3576f * g + 0.1805f * b) / 0.95047f, Y = 0.2126f * r + 0.7152f * g + 0.0722f * b, Z = (0.0193f * r + 0.1192f * g + 0.9505f * b) / 1.08883f;
            #define LABF(t) ((t) > 0.008856f ? cbrtf(t) : 7.787f * (t) + 16.0f / 116)
            float fx = LABF(X), fy = LABF(Y), fz = LABF(Z);
            #undef LABF
            L[3 * i] = 116 * fy - 16; L[3 * i + 1] = 500 * (fx - fy); L[3 * i + 2] = 200 * (fy - fz);
        }
        float bg[3];
        for (int c = 0; c < 3; c++) {
            m = 0;
            for (int y = 0; y < sh; y++) for (int x = 0; x < sw; x++) if (x < band || y < band || x >= sw - band || y >= sh - band) bv[m++] = L[3 * (y * sw + x) + c];
            qsort(bv, m, sizeof(float), ms_cmpf);
            bg[c] = bv[m / 2];
        }
        for (int i = 0; i < n; i++) {
            float dl = L[3 * i] - bg[0], da = L[3 * i + 1] - bg[1], db = L[3 * i + 2] - bg[2];
            d[i] = sqrtf(dl * dl + da * da + db * db);
        }
        m = 0;
        for (int y = 0; y < sh; y++) for (int x = 0; x < sw; x++) if (x < band || y < band || x >= sw - band || y >= sh - band) bv[m++] = d[y * sw + x];
        qsort(bv, m, sizeof(float), ms_cmpf);
        float spread = bv[(int)(0.95f * (m - 1))];
        free(L); free(bv);
        for (int i = 0; i < n; i++) { float v = 2.5f * d[i]; tmp[i] = (uint8_t)(v > 255 ? 255 : v); }
        float lo = 2.5f * spread, hi;
        if (lo < 5) lo = 5;
        hi = otsu(tmp, n) / 2.5f;
        if (hi < 2 * lo) hi = 2 * lo;
        if (hi < minDiff) hi = minDiff;
        /* hysteresis: from every clearly different pixel through the ones apart at all (4-connected) */
        int sp = 0;
        for (int i = 0; i < n; i++) { mask[i] = 0; if (d[i] > hi) { mask[i] = 1; stack[sp++] = i; } }
        while (sp) {
            int p = stack[--sp], x = p % sw, y = p / sw;
            int nb[4] = {p - 1, p + 1, p - sw, p + sw}, okk[4] = {x > 0, x < sw - 1, y > 0, y < sh - 1};
            for (int k = 0; k < 4; k++) if (okk[k] && !mask[nb[k]] && d[nb[k]] > lo) { mask[nb[k]] = 1; stack[sp++] = nb[k]; }
        }
    }
    /* closed (dilated, then eroded, twice — a radius of two): the print's own pale parts against the background joined */
    for (int pass = 0; pass < 2; pass++) {
        for (int i = 0; i < n; i++) { int x = i % sw, y = i / sw; uint8_t v = mask[i]; if (!v) { if (x > 0 && mask[i - 1]) v = 1; else if (x < sw - 1 && mask[i + 1]) v = 1; else if (y > 0 && mask[i - sw]) v = 1; else if (y < sh - 1 && mask[i + sw]) v = 1; } tmp[i] = v; }
        memcpy(mask, tmp, (size_t)n);
    }
    for (int pass = 0; pass < 2; pass++) {
        for (int i = 0; i < n; i++) { int x = i % sw, y = i / sw; uint8_t v = mask[i]; if (v) { if (x > 0 && !mask[i - 1]) v = 0; else if (x < sw - 1 && !mask[i + 1]) v = 0; else if (y > 0 && !mask[i - sw]) v = 0; else if (y < sh - 1 && !mask[i + sw]) v = 0; } tmp[i] = v; }
        memcpy(mask, tmp, (size_t)n);
    }
    /* holes filled: what is not reached from the picture's edges through the background is part of what surrounds it (a cup's dark
       inside, a print's sky inside its white border) */
    {
        int sp = 0;
        for (int i = 0; i < n; i++) tmp[i] = 0;
        for (int x = 0; x < sw; x++) { int a = x, b = (sh - 1) * sw + x; if (!mask[a] && !tmp[a]) { tmp[a] = 1; stack[sp++] = a; } if (!mask[b] && !tmp[b]) { tmp[b] = 1; stack[sp++] = b; } }
        for (int y = 0; y < sh; y++) { int a = y * sw, b = y * sw + sw - 1; if (!mask[a] && !tmp[a]) { tmp[a] = 1; stack[sp++] = a; } if (!mask[b] && !tmp[b]) { tmp[b] = 1; stack[sp++] = b; } }
        while (sp) {
            int p = stack[--sp], x = p % sw, y = p / sw;
            int nb[4] = {p - 1, p + 1, p - sw, p + sw}, okk[4] = {x > 0, x < sw - 1, y > 0, y < sh - 1};
            for (int k = 0; k < 4; k++) if (okk[k] && !mask[nb[k]] && !tmp[nb[k]]) { tmp[nb[k]] = 1; stack[sp++] = nb[k]; }
        }
        for (int i = 0; i < n; i++) if (!mask[i] && !tmp[i]) mask[i] = 1;
    }
    /* the parts (4-connected); mask: 0 background, 1 part not yet seen, 2+ a part's number */
    int part = 2;
    for (int s0 = 0; s0 < n && found < 64; s0++) {
        if (mask[s0] != 1) continue;
        if (part > 250) break;
        int sp = 0, area = 0, x0 = sw, x1 = -1, y0 = sh, y1 = -1, id = part++;
        mask[s0] = (uint8_t)id; stack[sp++] = s0;
        while (sp) {
            int p = stack[--sp], x = p % sw, y = p / sw; area++;
            if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
            int nb[4] = {p - 1, p + 1, p - sw, p + sw}, okk[4] = {x > 0, x < sw - 1, y > 0, y < sh - 1};
            for (int k = 0; k < 4; k++) if (okk[k] && mask[nb[k]] == 1) { mask[nb[k]] = (uint8_t)id; stack[sp++] = nb[k]; }
        }
        if (area < n * 0.004f || (x1 - x0 + 1) * (y1 - y0 + 1) > n * 0.9f) continue;
        /* its outline's hull (each row's outer corners), its holes counted in */
        int np = 0, filled = 0;
        for (int y = y0; y <= y1; y++) {
            int l = -1, r = -1;
            for (int x = x0; x <= x1; x++) if (mask[y * sw + x] == id) { if (l < 0) l = x; r = x; }
            if (l < 0) continue;
            filled += r - l + 1;
            float q4[8] = {(float)l, (float)y, (float)l, (float)y + 1, (float)r + 1, (float)y, (float)r + 1, (float)y + 1};
            memcpy(pts + 2 * np, q4, sizeof q4); np += 4;
        }
        qsort(pts, np, 2 * sizeof(float), sq_cmp);
        int hn = 0;
        for (int i = 0; i < np; i++) { while (hn >= 2 && sq_cross(hull + 2 * (hn - 2), hull + 2 * (hn - 1), pts + 2 * i) <= 0) hn--; hull[2 * hn] = pts[2 * i]; hull[2 * hn + 1] = pts[2 * i + 1]; hn++; }
        for (int i = np - 2, lo = hn + 1; i >= 0; i--) { while (hn >= lo && sq_cross(hull + 2 * (hn - 2), hull + 2 * (hn - 1), pts + 2 * i) <= 0) hn--; hull[2 * hn] = pts[2 * i]; hull[2 * hn + 1] = pts[2 * i + 1]; hn++; }
        hn--;
        if (hn < 4) continue;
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
        float fr = (float)(filled / bestA);
        if (fr < 0.85f) continue;
        int ix[4] = {bi % hn, bj % hn, bk % hn, bl % hn};
        float q[8], oq[8], mx = 0, my = 0, ang[4]; int ord[4] = {0, 1, 2, 3};
        for (int c = 0; c < 4; c++) { q[2 * c] = hull[2 * ix[c]]; q[2 * c + 1] = hull[2 * ix[c] + 1]; mx += q[2 * c] / 4; my += q[2 * c + 1] / 4; }
        for (int c = 0; c < 4; c++) ang[c] = atan2f(q[2 * c + 1] - my, q[2 * c] - mx);
        for (int a = 0; a < 4; a++) for (int b = a + 1; b < 4; b++) if (ang[ord[b]] < ang[ord[a]]) { int t = ord[a]; ord[a] = ord[b]; ord[b] = t; }
        int first = 0;
        for (int c = 1; c < 4; c++) if (q[2 * ord[c]] + q[2 * ord[c] + 1] < q[2 * ord[first]] + q[2 * ord[first] + 1]) first = c;
        for (int c = 0; c < 4; c++) { int o = ord[(first + c) % 4]; oq[2 * c] = q[2 * o]; oq[2 * c + 1] = q[2 * o + 1]; }
        {
            float q0[8];
            memcpy(q0, oq, sizeof q0);
            if (!pr_fit_dirs(mask, sw, sh, id, x0, y0, x1, y1, hull, hn, q0, oq)) pr_fit_sides(mask, sw, sh, id, x0, y0, x1, y1, oq);
        }
        for (int c = 0; c < 4; c++) { qs[found * 8 + 2 * c] = oq[2 * c] / kx; qs[found * 8 + 2 * c + 1] = oq[2 * c + 1] / ky; }
        fl[found] = fr > 1 ? 1 : fr;
        found++;
    }
    /* top to bottom, then left to right (the fills carried with their quads) */
    {
        float both[64 * 9];
        for (int i = 0; i < found; i++) { memcpy(both + i * 9, qs + i * 8, 8 * sizeof(float)); both[i * 9 + 8] = fl[i]; }
        qsort(both, found, 9 * sizeof(float), pr_cmp);
        if (found > max) found = max;
        for (int i = 0; i < found; i++) { memcpy(out + i * 8, both + i * 9, 8 * sizeof(float)); fills[i] = both[i * 9 + 8]; }
    }
done:
    free(sm); free(mask); free(tmp); free(d); free(pts); free(hull); free(stack); free(qs);
    return found;
}

/* how alike two pictures of w × h are: the correlation of their luma (−1 – 1) over the pixels both have; 2 when fewer than 64 */
API float p_ncc(const uint8_t *a, const uint8_t *b, int w, int h) {
    double sa = 0, sb = 0, saa = 0, sbb = 0, sab = 0; size_t m = 0;
    for (size_t i = 0; i < (size_t)w * h; i++) {
        const uint8_t *p = a + i * 4, *q = b + i * 4;
        if (p[3] < 128 || q[3] < 128) continue;
        double x = 0.2126 * p[0] + 0.7152 * p[1] + 0.0722 * p[2], y = 0.2126 * q[0] + 0.7152 * q[1] + 0.0722 * q[2];
        sa += x; sb += y; saa += x * x; sbb += y * y; sab += x * y; m++;
    }
    if (m < 64) return 2;
    double va = saa - sa * sa / m, vb = sbb - sb * sb / m;
    if (!(va > 1e-9 && vb > 1e-9)) return 0;
    return (float)((sab - sa * sb / m) / sqrt(va * vb));
}

/* ---------------------------------------------------------------- faded colours */
/* each channel stretched from its 0.5 % to its 99.5 % point (a faded print's cast taken out with it), mixed with the picture by `strength`
   (0 – 1); the points read inside a `margin` (a share of the width and height off each side — a print's white border, which would set the
   bright end, left out), the stretch applied to all of it; see-through pixels left alone */
API void p_auto_levels(uint8_t *px, int w, int h, float strength, float margin) {
    size_t n = (size_t)w * h, m = 0;
    int hist[3][256] = {{0}};
    if (!(margin >= 0) || margin > 0.4f) margin = 0;
    int x0 = (int)(margin * w), x1 = w - x0, y0 = (int)(margin * h), y1 = h - y0;
    for (int y = y0; y < y1; y++) for (int x = x0; x < x1; x++) { const uint8_t *p = px + ((size_t)y * w + x) * 4; if (p[3] < 128) continue; hist[0][p[0]]++; hist[1][p[1]]++; hist[2][p[2]]++; m++; }
    if (!m) return;
    uint8_t lut[3][256];
    for (int c = 0; c < 3; c++) {
        size_t acc = 0; int lo = 0, hi = 255;
        for (int v = 0; v < 256; v++) { acc += hist[c][v]; if (acc * 200 >= m) { lo = v; break; } }
        acc = 0;
        for (int v = 255; v >= 0; v--) { acc += hist[c][v]; if (acc * 200 >= m) { hi = v; break; } }
        if (hi - lo < 16) { for (int v = 0; v < 256; v++) lut[c][v] = (uint8_t)v; continue; }
        for (int v = 0; v < 256; v++) {
            float t = (float)(v - lo) * 255.0f / (hi - lo), x = v + strength * (t - v);
            lut[c][v] = (uint8_t)(x < 0 ? 0 : x > 255 ? 255 : x + 0.5f);
        }
    }
    for (size_t i = 0; i < n; i++) { uint8_t *p = px + i * 4; if (p[3] < 128) continue; p[0] = lut[0][p[0]]; p[1] = lut[1][p[1]]; p[2] = lut[2][p[2]]; }
}
