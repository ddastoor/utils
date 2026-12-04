/* Handwriting Analysis (potentials #103; owner, 21 Nov 2026: "a new app … that scans a handwritten page by a human and then studies the
   handwriting"): a page of handwriting, straightened, measured — own C, no WebAssembly module measures handwriting:
   - the ink: each pixel's darkness against the paper's own level (the lighting divided out), the ink where it is darker than half the
     strokes' typical darkness and joined to clearly dark ink (hysteresis); a notebook's rules and its margin line taken out where no
     stroke crosses them;
   - the lines: the rows' ink repeats at the line pitch (its autocorrelation); the letters chained into lines, the largest first, each
     next one at the line's height where it stands;
   - each line's baseline — a robust line (Tukey's weights) through the lowest points of its letters: the descenders fall away —, its
     x-height (the most common height of the letters' tops above it — reported as the third quartile of those tops, the letters'
     highest points), its ascenders' tops and its descenders' depths;
   - the slant (A. Vinciarelli and J. Luettin, 2001: the shear at which most of the ink stands in unbroken columns), each line's and
     each word's, relative to the line's baseline;
   - in the frame of the slant, the gaps between the pieces of ink: between words and between letters (two kinds, split where the gaps'
     sizes, in x-heights, divide); how many of a word's letters are joined (its pieces against its letters, counted by the strokes that
     cross the middle of the letters' zone);
   - the loops (paper the ink encloses) above the mean line, between it and the baseline, below the baseline;
   - the strokes' width and darkness: across a stroke at points along its middle, the darkness's profile read at half its peak;
   - the margins, the line spacing, the baselines' slopes and the spread of each measure.
   p_hand_measure(page, w, h, feat, geo, geocap, ngeo, mask): feat — HW_FEAT numbers (their order below and in src/lib/handwriting.ts),
   geo — what is drawn on the page, records of HW_REC floats; mask (may be NULL) — each pixel: 0 paper, 1 a letter's ink, 2 a dot, comma
   or accent, 3 ink of no line, 4 a rule or margin line taken out. Returns the lines found (0: too little writing), −1 when the memory is
   short. */

#define HW_FEAT 64
#define HW_REC 10
/* the feature numbers (px unless said) */
enum {
    HF_LINES, HF_WORDS, HF_XH, HF_XHCV, HF_ASC, HF_DESC, HF_ASCN, HF_DESCN,
    HF_SLANT, HF_SLANTSD, HF_SLRIGHT, HF_SLUP, HF_SLLEFT,
    HF_WGAP, HF_WGAPCV, HF_LGAP, HF_LGAPN, HF_JOINED, HF_PIECES,
    HF_SPACING, HF_SPACINGCV, HF_BASE, HF_BASESD, HF_WAVE,
    HF_LEFT, HF_LEFTTREND, HF_LEFTSD, HF_RIGHT, HF_RIGHTSD, HF_TOP, HF_BOTTOM,
    HF_STROKE, HF_STROKECV, HF_DARK, HF_DARKCV,
    HF_LUP, HF_LUPW, HF_LUPH, HF_LLOW, HF_LLOWW, HF_LLOWH, HF_LMID, HF_DESCLOOP, HF_ASCLOOP,
    HF_TOUCH, HF_GAPCUT, HF_X0, HF_Y0, HF_X1, HF_Y1, HF_INK, HF_RULES, HF_MARGINLINE, HF_PITCH, HF_INKT, HF_INKD,
    HF_CPL, HF_LPP, HF_SLANTLINESD, HF_SAMPLES, HF_ASCTOPS, HF_DESCBOTS
};
/* the strokes that cross the middle of the letters' zone, a letter's worth (measured on the test pages' clean drawings: 1.5 – 1.9) */
#define HW_CPL 1.65f

static int hw_cmpf(const void *a, const void *b) { float x = *(const float *)a, y = *(const float *)b; return x < y ? -1 : x > y; }
/* the q-quantile of v (n values; v is reordered) */
static float hw_quant(float *v, int n, float q) {
    if (n <= 0) return 0;
    qsort(v, n, sizeof(float), hw_cmpf);
    float p = q * (n - 1); int i = (int)p; float f = p - i;
    return i + 1 < n ? v[i] * (1 - f) + v[i + 1] * f : v[n - 1];
}
static float hw_median(float *v, int n) { return hw_quant(v, n, 0.5f); }
/* a robust spread: 1.4826 × the median absolute deviation from m */
static float hw_mad(const float *v, int n, float m, float *tmp) {
    if (n <= 1) return 0;
    for (int i = 0; i < n; i++) tmp[i] = fabsf(v[i] - m);
    return 1.4826f * hw_median(tmp, n);
}
static float hw_cv(const float *v, int n, float *tmp) {
    if (n <= 1) return 0;
    for (int i = 0; i < n; i++) tmp[i] = v[i];
    float m = hw_median(tmp, n);
    return m > 1e-6f ? hw_mad(v, n, m, tmp) / m : 0;
}

/* ---------------------------------------------------------------- the distance to the paper */
/* Felzenszwalb and Huttenlocher's squared distance transform along one line */
static void hw_dt1(const float *f, float *d, int n, int *v, float *z) {
    int k = 0; v[0] = 0; z[0] = -1e30f; z[1] = 1e30f;
    for (int q = 1; q < n; q++) {
        float s;
        for (;;) {
            int r = v[k];
            s = ((f[q] + (float)q * q) - (f[r] + (float)r * r)) / (2.0f * (q - r));
            if (s <= z[k] && k > 0) { k--; continue; }
            if (s <= z[k]) { k--; break; }
            break;
        }
        k++; v[k] = q; z[k] = s; z[k + 1] = 1e30f;
    }
    k = 0;
    for (int q = 0; q < n; q++) { while (z[k + 1] < q) k++; float dq = (float)(q - v[k]); d[q] = dq * dq + f[v[k]]; }
}
/* each ink pixel's distance (px) to the nearest paper pixel (0 on paper) */
static float *hw_edt(const uint8_t *ink, int w, int h) {
    int n = w * h, m = w > h ? w : h;
    float *D = malloc(sizeof(float) * (size_t)n), *f = malloc(sizeof(float) * m), *d = malloc(sizeof(float) * m), *z = malloc(sizeof(float) * (m + 1));
    int *v = malloc(sizeof(int) * m);
    if (!D || !f || !d || !z || !v) { free(D); free(f); free(d); free(z); free(v); return NULL; }
    const float INF = 1e12f;
    for (int x = 0; x < w; x++) {
        for (int y = 0; y < h; y++) f[y] = ink[y * w + x] ? INF : 0;
        hw_dt1(f, d, h, v, z);
        for (int y = 0; y < h; y++) D[y * w + x] = d[y];
    }
    for (int y = 0; y < h; y++) {
        for (int x = 0; x < w; x++) f[x] = D[y * w + x];
        hw_dt1(f, d, w, v, z);
        for (int x = 0; x < w; x++) D[y * w + x] = sqrtf(d[x] > INF * 0.5f ? INF : d[x]);
    }
    free(f); free(d); free(z); free(v);
    return D;
}

/* ---------------------------------------------------------------- the slant */
/* Vinciarelli and Luettin's criterion: the pixels (x, y) — v their height off the baseline (px, down) — sheared by tan(α) about the
   baseline; each column whose ink is one unbroken run counts the square of its ink. The angle (deg, + forward) where that is largest,
   between lo and hi, refined to a quarter degree. buf: room for 3 × (span) ints, span = the pixels' x range + 2 × their v range + 4. */
static float hw_vl(const int *xs, const int *ys, const float *vs, int np, float lo, float hi, int *buf, int span, float *score) {
    if (np < 20) { if (score) *score = 0; return NAN; }
    int xmin = 1 << 30, xmax = -(1 << 30); float vmin = 1e30f, vmax = -1e30f;
    for (int i = 0; i < np; i++) { if (xs[i] < xmin) xmin = xs[i]; if (xs[i] > xmax) xmax = xs[i]; if (vs[i] < vmin) vmin = vs[i]; if (vs[i] > vmax) vmax = vs[i]; }
    float reach = fmaxf(fabsf(vmin), fabsf(vmax)) * 1.05f + 2;
    int c0 = xmin - (int)ceilf(reach) - 1, nc = xmax - xmin + 2 * (int)ceilf(reach) + 4;
    if (nc > span) nc = span;
    int *cnt = buf, *lo_y = buf + span, *hi_y = buf + 2 * span;
    float best = -1, ba = 0, sc[400]; int na = 0;
    float step = 1.0f;
    for (float a = lo; a <= hi + 1e-4f && na < 400; a += step, na++) {
        float t = tanf(a * (float)M_PI / 180);
        for (int c = 0; c < nc; c++) { cnt[c] = 0; lo_y[c] = 1 << 30; hi_y[c] = -(1 << 30); }
        for (int i = 0; i < np; i++) {
            int c = (int)lrintf(xs[i] + vs[i] * t) - c0;
            if (c < 0 || c >= nc) continue;
            cnt[c]++; if (ys[i] < lo_y[c]) lo_y[c] = ys[i]; if (ys[i] > hi_y[c]) hi_y[c] = ys[i];
        }
        double s = 0;
        for (int c = 0; c < nc; c++) { int k = cnt[c]; if (!k) continue; int gapy = hi_y[c] - lo_y[c] + 1 - k; if (gapy <= (k / 10 > 1 ? k / 10 : 1)) s += (double)k * k; }
        sc[na] = (float)s;
        if (s > best) { best = (float)s; ba = a; }
    }
    /* a quarter degree either side of the best whole degree */
    float fb = ba, bs = best;
    for (float a = ba - 0.75f; a <= ba + 0.751f; a += 0.25f) {
        if (fabsf(a - ba) < 1e-3f) continue;
        float t = tanf(a * (float)M_PI / 180);
        for (int c = 0; c < nc; c++) { cnt[c] = 0; lo_y[c] = 1 << 30; hi_y[c] = -(1 << 30); }
        for (int i = 0; i < np; i++) {
            int c = (int)lrintf(xs[i] + vs[i] * t) - c0;
            if (c < 0 || c >= nc) continue;
            cnt[c]++; if (ys[i] < lo_y[c]) lo_y[c] = ys[i]; if (ys[i] > hi_y[c]) hi_y[c] = ys[i];
        }
        double s = 0;
        for (int c = 0; c < nc; c++) { int k = cnt[c]; if (!k) continue; int gapy = hi_y[c] - lo_y[c] + 1 - k; if (gapy <= (k / 10 > 1 ? k / 10 : 1)) s += (double)k * k; }
        if (s > bs) { bs = (float)s; fb = a; }
    }
    if (score) *score = bs;
    (void)sc;
    return fb;
}

/* ---------------------------------------------------------------- a robust line */
/* y = a + b·x through the points, Tukey's weights on the residuals (the points far from the line fall away); b0, a0 the start */
static void hw_fit(const float *x, const float *y, const float *wt, int n, float *a, float *b, int fixb, float *scale, float *tmp) {
    if (n <= 0) return;
    float A = *a, B = *b, s = 1;
    for (int it = 0; it < 10; it++) {
        /* the residuals' robust scale */
        for (int i = 0; i < n; i++) tmp[i] = fabsf(y[i] - (A + B * x[i]));
        s = 1.4826f * hw_median(tmp, n); if (s < 0.6f) s = 0.6f;
        float c = 4.685f * s;
        double sw = 0, sx = 0, sy = 0, sxx = 0, sxy = 0;
        for (int i = 0; i < n; i++) {
            float r = (y[i] - (A + B * x[i])) / c; if (fabsf(r) >= 1) continue;
            double q = (1 - r * r) * (1 - r * r) * (wt ? wt[i] : 1);
            sw += q; sx += q * x[i]; sy += q * y[i]; sxx += q * x[i] * x[i]; sxy += q * x[i] * y[i];
        }
        if (sw < 1e-9) break;
        if (fixb) { A = (float)((sy - B * sx) / sw); }
        else {
            double den = sw * sxx - sx * sx;
            if (fabs(den) < 1e-9) A = (float)(sy / sw);
            else { B = (float)((sw * sxy - sx * sy) / den); A = (float)((sy - B * sx) / sw); }
        }
    }
    *a = A; *b = B; if (scale) *scale = s;
}

/* ---------------------------------------------------------------- Otsu on a histogram */
static int hw_otsu(const double *hist, int nb) {
    double tot = 0, sum = 0; for (int i = 0; i < nb; i++) { tot += hist[i]; sum += i * hist[i]; }
    double wb = 0, sb = 0, best = -1; int t = nb / 2;
    for (int i = 0; i < nb; i++) {
        wb += hist[i]; if (wb <= 0) continue; double wf = tot - wb; if (wf <= 0) break;
        sb += i * hist[i]; double mb = sb / wb, mf = (sum - sb) / wf, v = wb * wf * (mb - mf) * (mb - mf);
        if (v > best) { best = v; t = i; }
    }
    return t;
}

typedef struct { float a, b; int x0, x1, y0, y1; float xh, xhTop, asc, desc, slant; double ink; int n; float cy; int ok; } hw_line;
typedef struct { int line, c0, c1, x0, y0, x1, y1, pieces, cross, np; float slant, xh, base, ink; } hw_word;

/* add a record of what to draw */
static void hw_rec(float *geo, int geocap, int *ng, float t, float a, float b, float c, float d, float e, float f, float g, float h, float i) {
    if (!geo || *ng >= geocap) return;
    float *r = geo + (size_t)(*ng) * HW_REC;
    r[0] = t; r[1] = a; r[2] = b; r[3] = c; r[4] = d; r[5] = e; r[6] = f; r[7] = g; r[8] = h; r[9] = i;
    (*ng)++;
}

API int p_hand_measure(const uint8_t *px, int w, int h, float *feat, float *geo, int geocap, int32_t *ngeo, uint8_t *maskOut) {
    for (int k = 0; k < HW_FEAT; k++) feat[k] = 0;
    feat[HF_JOINED] = -1; feat[HF_DESCLOOP] = -1; feat[HF_ASCLOOP] = -1; feat[HF_MARGINLINE] = -1; feat[HF_CPL] = HW_CPL;
    int ng = 0; if (ngeo) *ngeo = 0;
    if (w < 64 || h < 64) return 0;
    size_t n = (size_t)w * h;
    int ret = -1;
    float *d = NULL, *bg = NULL, *dt = NULL, *small = NULL, *tmp = NULL;
    uint8_t *ink = NULL, *kind = NULL, *lab = NULL;
    int32_t *pix = NULL, *lineOf = NULL, *comp = NULL;
    cm_comp *cs = NULL;
    hw_line *L = NULL; hw_word *W = NULL;
    float *ex = NULL, *ey = NULL, *eh = NULL, *fa = NULL, *fb = NULL, *fc = NULL;
    int *ix = NULL, *iy = NULL, *ibuf = NULL; float *fv = NULL;
    int *cl = NULL, *ord = NULL; float *ccy = NULL;
    int ncap = 400000;

    /* ------------------------------------------------ 1. darkness against the paper's own level */
    d = malloc(sizeof(float) * n); bg = NULL;
    if (!d) goto out;
    for (size_t i = 0; i < n; i++) { const uint8_t *p = px + i * 4; d[i] = 0.299f * p[0] + 0.587f * p[1] + 0.114f * p[2]; }
    {
        int k = 8, sw = (w + k - 1) / k, sh = (h + k - 1) / k;
        float *a = malloc(sizeof(float) * sw * sh), *b = malloc(sizeof(float) * sw * sh);
        if (!a || !b) { free(a); free(b); goto out; }
        for (int y = 0; y < sh; y++) for (int x = 0; x < sw; x++) {
            double s = 0; int c = 0;
            for (int yy = y * k; yy < y * k + k && yy < h; yy++) for (int xx = x * k; xx < x * k + k && xx < w; xx++) { s += d[(size_t)yy * w + xx]; c++; }
            a[y * sw + x] = (float)(s / (c ? c : 1));
        }
        /* the lightest block within three blocks: paper, wherever the writing is dense */
        for (int y = 0; y < sh; y++) for (int x = 0; x < sw; x++) {
            float m = 0; for (int dy = -3; dy <= 3; dy++) for (int dx = -3; dx <= 3; dx++) { int xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= sw || yy >= sh) continue; if (a[yy * sw + xx] > m) m = a[yy * sw + xx]; }
            b[y * sw + x] = m;
        }
        gauss_f(b, sw, sh, 1, 2.0f);
        /* back to the page's size (bilinear), and each pixel's darkness */
        for (int y = 0; y < h; y++) {
            float fy = (y + 0.5f) / k - 0.5f; int y0 = (int)floorf(fy); float ty = fy - y0; int y1 = y0 + 1; if (y0 < 0) y0 = 0; if (y1 > sh - 1) y1 = sh - 1; if (y0 > sh - 1) y0 = sh - 1;
            for (int x = 0; x < w; x++) {
                float fx = (x + 0.5f) / k - 0.5f; int x0 = (int)floorf(fx); float tx = fx - x0; int x1 = x0 + 1; if (x0 < 0) x0 = 0; if (x1 > sw - 1) x1 = sw - 1; if (x0 > sw - 1) x0 = sw - 1;
                float p = (b[y0 * sw + x0] * (1 - tx) + b[y0 * sw + x1] * tx) * (1 - ty) + (b[y1 * sw + x0] * (1 - tx) + b[y1 * sw + x1] * tx) * ty;
                size_t i = (size_t)y * w + x;
                float v = 1 - d[i] / (p > 8 ? p : 8);
                d[i] = v < 0 ? 0 : v > 1 ? 1 : v;
            }
        }
        free(a); free(b);
    }

    /* ------------------------------------------------ 2. the ink: half the strokes' typical darkness */
    ink = calloc(n, 1); pix = malloc(sizeof(int32_t) * n); cs = malloc(sizeof(cm_comp) * ncap);
    if (!ink || !pix || !cs) goto out;
    if (maskOut) memset(maskOut, 0, n);
    int fx = w / 120 + 2, fy = h / 120 + 2; /* a frame left out: the paper's edge, a strip of the desk */
    float D, S;
    {
        double hist[256] = {0};
        for (int y = fy; y < h - fy; y++) for (int x = fx; x < w - fx; x++) hist[(int)(d[(size_t)y * w + x] * 255)]++;
        int t = hw_otsu(hist, 256);
        float T0 = t / 255.0f; if (T0 < 0.1f) T0 = 0.1f; if (T0 > 0.6f) T0 = 0.6f; t = (int)(T0 * 255);
        /* the paper's own noise (its darkness under half the first threshold) */
        double c = 0, s_ = 0, ss = 0;
        for (int i = 0; i < (int)(T0 * 0.5f * 255); i++) { c += hist[i]; s_ += hist[i] * (i / 255.0); ss += hist[i] * (i / 255.0) * (i / 255.0); }
        float sig = c > 0 ? (float)sqrt(fmax(0, ss / c - (s_ / c) * (s_ / c))) : 0.01f;
        /* the strokes' typical darkness: the 90th percentile of the darkness above the first threshold */
        double above = 0; for (int i = t; i < 256; i++) above += hist[i];
        double acc = 0; int p90 = 255;
        for (int i = 255; i >= t; i--) { acc += hist[i]; if (acc >= 0.1 * above) { p90 = i; break; } }
        D = p90 / 255.0f; if (D < T0) D = T0;
        float T = 0.5f * D; if (T < 4 * sig) T = 4 * sig; if (T < 0.06f) T = 0.06f;
        S = 0.68f * D; if (S < T + 0.04f) S = T + 0.04f;
        feat[HF_INKT] = T; feat[HF_INKD] = D;
        for (int y = fy; y < h - fy; y++) for (int x = fx; x < w - fx; x++) { size_t i = (size_t)y * w + x; if (d[i] >= T) ink[i] = 1; }
        /* then each stroke at half its own peak (the darkest within a stroke's width): a thin hairline that the photo's blur left faint
           keeps its whole width, two heavy strokes that its blur runs together stay apart — above a floor of 0.3 of the ink's darkness (a
           notebook's faint rules stay out) */
        float *e0 = hw_edt(ink, w, h);
        if (!e0) goto out;
        int m = 0; float *rv = malloc(sizeof(float) * 100000);
        if (!rv) { free(e0); goto out; }
        for (int y = 1; y < h - 1 && m < 100000; y += 3) for (int x = 1; x < w - 1 && m < 100000; x++) {
            size_t i = (size_t)y * w + x; float v = e0[i]; if (v < 1) continue;
            if (v >= e0[i - 1] && v >= e0[i + 1] && v >= e0[i - w] && v >= e0[i + w]) rv[m++] = v;
        }
        float swq = m ? 2 * hw_median(rv, m) - 1 : 2; if (swq < 1) swq = 1;
        free(rv); free(e0);
        int r = (int)ceilf(1.2f * swq); if (r < 2) r = 2; if (r > 12) r = 12;
        float *mx = malloc(sizeof(float) * n), *t1 = malloc(sizeof(float) * n);
        if (!mx || !t1) { free(mx); free(t1); goto out; }
        for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) { float q = 0; for (int k = -r; k <= r; k++) { int xx = x + k; if (xx < 0 || xx >= w) continue; float v = d[(size_t)y * w + xx]; if (v > q) q = v; } t1[(size_t)y * w + x] = q; }
        for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) { float q = 0; for (int k = -r; k <= r; k++) { int yy = y + k; if (yy < 0 || yy >= h) continue; float v = t1[(size_t)yy * w + x]; if (v > q) q = v; } mx[(size_t)y * w + x] = q; }
        free(t1);
        float floor_ = 0.3f * D; if (floor_ < 4 * sig) floor_ = 4 * sig; if (floor_ < 0.08f) floor_ = 0.08f;
        memset(ink, 0, n);
        for (int y = fy; y < h - fy; y++) for (int x = fx; x < w - fx; x++) { size_t i = (size_t)y * w + x; float th = 0.5f * mx[i]; if (th < floor_) th = floor_; if (d[i] >= th) ink[i] = 1; }
        free(mx);
    }

    /* ------------------------------------------------ 3. a notebook's rules and margin line, where no stroke crosses them */
    {
        int *rowc = calloc(h, sizeof(int)), *colc = calloc(w, sizeof(int));
        int bcap = 16 * (w > h ? w : h);
        float *bv = malloc(sizeof(float) * bcap);
        if (!rowc || !colc || !bv) { free(rowc); free(colc); free(bv); goto out; }
        for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) if (ink[(size_t)y * w + x]) { rowc[y]++; colc[x]++; }
        int rules = 0, iw = w - 2 * fx, ih = h - 2 * fy;
        for (int y = 1; y < h - 1; y++) {
            if (rowc[y] < 0.45f * iw) continue;
            /* the rule's band: this row and its neighbours that are mostly ink too */
            int ya = y, yb = y;
            while (ya > 0 && rowc[ya - 1] >= 0.2f * iw && y - ya < 6) ya--;
            while (yb < h - 1 && rowc[yb + 1] >= 0.2f * iw && yb - y < 6) yb++;
            if (ya > 0) ya--; if (yb < h - 1) yb++; /* its soft edges */
            /* the rule's own darkness (the median of its band's ink: a rule runs across the page, a letter's foot on it is short); what
               is clearly darker is ink lying on the rule — a cursive join along the line, a loop's foot — and stays (a pen's line is
               thinner than the band, so the test of the columns alone cut the joins off) */
            int m = 0;
            for (int yy = ya; yy <= yb; yy++) for (int x = fx; x < w - fx && m < bcap; x++) { size_t j = (size_t)yy * w + x; if (ink[j]) bv[m++] = d[j]; }
            float rd = hw_median(bv, m), keep = rd + fmaxf(0.1f, 0.5f * (D - rd));
            for (int x = 0; x < w; x++) {
                int above = 0, below = 0;
                for (int k = 1; k <= 2; k++) { if (ya - k >= 0 && ink[(size_t)(ya - k) * w + x]) above = 1; if (yb + k < h && ink[(size_t)(yb + k) * w + x]) below = 1; }
                if (above || below) continue; /* a stroke crosses the rule, or a letter sits on it */
                for (int yy = ya; yy <= yb; yy++) { size_t j = (size_t)yy * w + x; if (!ink[j] || d[j] >= keep) continue; if (maskOut) maskOut[j] = 4; ink[j] = 0; }
            }
            rules++; y = yb + 1;
        }
        feat[HF_RULES] = (float)rules;
        for (int x = 1; x < w - 1; x++) {
            if (colc[x] < 0.45f * ih) continue;
            int xa = x, xb = x;
            while (xa > 0 && colc[xa - 1] >= 0.2f * ih && x - xa < 6) xa--;
            while (xb < w - 1 && colc[xb + 1] >= 0.2f * ih && xb - x < 6) xb++;
            if (xa > 0) xa--; if (xb < w - 1) xb++;
            int m = 0;
            for (int y = fy; y < h - fy; y++) for (int xx = xa; xx <= xb && m < bcap; xx++) { size_t j = (size_t)y * w + xx; if (ink[j]) bv[m++] = d[j]; }
            float rd = hw_median(bv, m), keep = rd + fmaxf(0.1f, 0.5f * (D - rd));
            for (int y = 0; y < h; y++) {
                int lft = 0, rgt = 0;
                for (int k = 1; k <= 2; k++) { if (xa - k >= 0 && ink[(size_t)y * w + xa - k]) lft = 1; if (xb + k < w && ink[(size_t)y * w + xb + k]) rgt = 1; }
                if (lft || rgt) continue;
                for (int xx = xa; xx <= xb; xx++) { size_t j = (size_t)y * w + xx; if (!ink[j] || d[j] >= keep) continue; if (maskOut) maskOut[j] = 4; ink[j] = 0; }
            }
            feat[HF_MARGINLINE] = (xa + xb) * 0.5f; x = xb + 1;
        }
        free(rowc); free(colc); free(bv);
    }
    /* the ink kept: each piece that reaches clearly dark ink somewhere (hysteresis), but no strip along the frame (the desk) */
    {
        int nc0 = cm_label(ink, w, h, pix, cs, ncap);
        for (int k = 0; k < nc0; k++) {
            float mx = 0; for (int q = 0; q < cs[k].n; q++) { float v = d[pix[cs[k].off + q]]; if (v > mx) mx = v; }
            int bw = cs[k].x1 - cs[k].x0 + 1, bh = cs[k].y1 - cs[k].y0 + 1;
            int edge = (cs[k].x0 <= fx + 1 || cs[k].x1 >= w - fx - 2) && bh > h / 4;
            edge |= (cs[k].y0 <= fy + 1 || cs[k].y1 >= h - fy - 2) && bw > w / 4;
            uint8_t v = (mx >= S && !edge) ? 1 : 0;
            for (int q = 0; q < cs[k].n; q++) ink[pix[cs[k].off + q]] = v;
        }
    }

    /* ------------------------------------------------ 4. the strokes' rough width; components without specks */
    dt = hw_edt(ink, w, h);
    if (!dt) goto out;
    float sw0;
    {
        int m = 0; tmp = malloc(sizeof(float) * 200000); if (!tmp) goto out;
        for (int y = 1; y < h - 1 && m < 200000; y += 2) for (int x = 1; x < w - 1 && m < 200000; x++) {
            size_t i = (size_t)y * w + x; float v = dt[i]; if (v < 1) continue;
            if (v >= dt[i - 1] && v >= dt[i + 1] && v >= dt[i - w] && v >= dt[i + w]) tmp[m++] = v;
        }
        sw0 = m ? 2 * hw_median(tmp, m) - 1 : 2; if (sw0 < 1) sw0 = 1;
        free(tmp); tmp = NULL;
    }
    lab = malloc(n); comp = malloc(sizeof(int32_t) * n); kind = calloc(n, 1); lineOf = malloc(sizeof(int32_t) * n);
    if (!lab || !comp || !kind || !lineOf) goto out;
    for (size_t i = 0; i < n; i++) { lab[i] = ink[i] ? 1 : 0; comp[i] = -1; lineOf[i] = -1; }
    int nc = cm_label(lab, w, h, pix, cs, ncap);
    {
        float minA = 0.6f * sw0 * sw0; if (minA < 4) minA = 4;
        for (int k = 0; k < nc; k++) {
            if (cs[k].n < minA) { for (int q = 0; q < cs[k].n; q++) ink[pix[cs[k].off + q]] = 0; cs[k].n = -cs[k].n; continue; }
            for (int q = 0; q < cs[k].n; q++) comp[pix[cs[k].off + q]] = k;
        }
    }

    /* ------------------------------------------------ 5. the line pitch: the rows' ink, its autocorrelation */
    float pitch = 0;
    {
        double *P = calloc(h, sizeof(double)); if (!P) goto out;
        for (int y = 0; y < h; y++) { int c = 0; for (int x = 0; x < w; x++) c += ink[(size_t)y * w + x]; P[y] = c; }
        double mu = 0; for (int y = 0; y < h; y++) mu += P[y]; mu /= h;
        int tmax = h / 2; double *A = calloc(tmax + 1, sizeof(double)); if (!A) { free(P); goto out; }
        for (int t = 0; t <= tmax; t++) { double s = 0; for (int y = 0; y + t < h; y++) s += (P[y] - mu) * (P[y + t] - mu); A[t] = s / (h - t); }
        /* past the first trough, the highest peak (within six troughs' lag) */
        int t1 = 1; while (t1 < tmax && A[t1 + 1] < A[t1]) t1++;
        int best = -1; double bv = 0;
        for (int t = t1 + 1; t < tmax && t <= 6 * t1 + 6; t++) if (A[t] > A[t - 1] && A[t] >= A[t + 1] && A[t] > bv) { bv = A[t]; best = t; }
        if (best > 0 && bv > 0.15 * A[0]) pitch = (float)best;
        free(P); free(A);
    }
    /* the components' heights, for a pitch where the rows do not repeat (a line or two) */
    {
        tmp = malloc(sizeof(float) * (nc + 1)); if (!tmp) goto out;
        int m = 0; for (int k = 0; k < nc; k++) if (cs[k].n > 0 && cs[k].y1 - cs[k].y0 + 1 >= 3 * sw0) tmp[m++] = (float)(cs[k].y1 - cs[k].y0 + 1);
        float mh = m ? hw_median(tmp, m) : 20;
        free(tmp); tmp = NULL;
        if (pitch <= 0 || pitch < 1.2f * mh) pitch = pitch > 0 ? fmaxf(pitch, 1.2f * mh) : 2.6f * mh;
    }
    feat[HF_PITCH] = pitch;

    /* ------------------------------------------------ 6. the lines: the letters chained from the largest */
    ccy = malloc(sizeof(float) * (nc + 1)); cl = malloc(sizeof(int) * (nc + 1)); ord = malloc(sizeof(int) * (nc + 1));
    if (!ccy || !cl || !ord) goto out;
    int nbig = 0;
    {
        int hb = 0; int *hist = NULL;
        for (int k = 0; k < nc; k++) {
            cl[k] = -1;
            if (cs[k].n <= 0) { ccy[k] = 0; continue; }
            int bh = cs[k].y1 - cs[k].y0 + 1, bw = cs[k].x1 - cs[k].x0 + 1;
            if (bh + 1 > hb) { free(hist); hb = bh + 1; hist = calloc(hb, sizeof(int)); if (!hist) goto out; } else memset(hist, 0, sizeof(int) * hb);
            for (int q = 0; q < cs[k].n; q++) hist[pix[cs[k].off + q] / w - cs[k].y0]++;
            int half = cs[k].n / 2, acc = 0, r = 0; while (r < bh && (acc += hist[r]) <= half) r++;
            ccy[k] = (float)(cs[k].y0 + r);
            /* kinds: 1 a letter or a word, 2 a dot, a comma, an accent, a bar, 3 ink across two lines */
            uint8_t kd = 1;
            if (bh > 1.7f * pitch) kd = 3;
            else if ((bh <= 2.6f * sw0 && bw <= 3.2f * sw0) || bh < 0.08f * pitch) kd = 2;
            for (int q = 0; q < cs[k].n; q++) kind[pix[cs[k].off + q]] = kd;
            if (kd == 1) ord[nbig++] = k;
        }
        free(hist);
    }
    /* the largest first */
    for (int i = 1; i < nbig; i++) { int v = ord[i], j = i - 1; while (j >= 0 && cs[ord[j]].n < cs[v].n) { ord[j + 1] = ord[j]; j--; } ord[j + 1] = v; }
    int nl = 0, lcap = 512;
    L = calloc(lcap, sizeof(hw_line)); if (!L) goto out;
    int *mem = malloc(sizeof(int) * (nbig + 1)); if (!mem) goto out;
    for (int s = 0; s < nbig; s++) {
        int k0 = ord[s]; if (cl[k0] >= 0) continue;
        if (nl >= lcap) break;
        hw_line *li = &L[nl];
        int nm = 0; mem[nm++] = k0; cl[k0] = nl;
        float A = ccy[k0], B = 0; int e0 = cs[k0].x0, e1 = cs[k0].x1;
        for (;;) {
            int bk = -1; float bd = 1e30f;
            for (int t = 0; t < nbig; t++) {
                int k = ord[t]; if (cl[k] >= 0) continue;
                float cx = (cs[k].x0 + cs[k].x1) * 0.5f, fy = A + B * cx;
                if (fabsf(ccy[k] - fy) > 0.32f * pitch) continue;
                float hd = cs[k].x0 > e1 ? (float)(cs[k].x0 - e1) : cs[k].x1 < e0 ? (float)(e0 - cs[k].x1) : 0;
                if (hd > 0.5f * w) continue;
                float key = hd + 0.5f * fabsf(ccy[k] - fy);
                if (key < bd) { bd = key; bk = k; }
            }
            if (bk < 0) break;
            mem[nm++] = bk; cl[bk] = nl;
            if (cs[bk].x0 < e0) e0 = cs[bk].x0; if (cs[bk].x1 > e1) e1 = cs[bk].x1;
            /* the chain's line through the members' middles (weighted by their ink); level while it is short */
            double sw_ = 0, sx = 0, sy = 0, sxx = 0, sxy = 0;
            for (int j = 0; j < nm; j++) { int k = mem[j]; double wq = cs[k].n, x = (cs[k].x0 + cs[k].x1) * 0.5; sw_ += wq; sx += wq * x; sy += wq * ccy[k]; sxx += wq * x * x; sxy += wq * x * ccy[k]; }
            double den = sw_ * sxx - sx * sx;
            if (e1 - e0 > 6 * pitch && nm >= 4 && fabs(den) > 1e-9) { B = (float)((sw_ * sxy - sx * sy) / den); if (B > 0.07f) B = 0.07f; if (B < -0.07f) B = -0.07f; A = (float)((sy - B * sx) / sw_); }
            else { B = 0; A = (float)(sy / sw_); }
        }
        double inkn = 0; for (int j = 0; j < nm; j++) inkn += cs[mem[j]].n;
        li->a = A; li->b = B; li->x0 = e0; li->x1 = e1; li->ink = inkn; li->n = nm; li->ok = 1;
        nl++;
    }
    free(mem);
    /* a line found in pieces (a wavy hand, a big loop moved a word's middle): two chains side by side, their lines within a third of the
       pitch of each other across the gap between them and no other chain nearer there, made one */
    for (int pass = 0; pass < 3; pass++) {
        int merged = 0;
        for (int i = 0; i < nl; i++) {
            if (!L[i].ok) continue;
            int bj = -1; float bd = 1e30f;
            for (int j = 0; j < nl; j++) {
                if (j == i || !L[j].ok) continue;
                int ov = (L[i].x1 < L[j].x1 ? L[i].x1 : L[j].x1) - (L[i].x0 > L[j].x0 ? L[i].x0 : L[j].x0);
                if (ov > 0.5f * pitch) continue;
                float xm = L[i].x1 < L[j].x0 ? (L[i].x1 + L[j].x0) * 0.5f : (L[j].x1 + L[i].x0) * 0.5f;
                float dy = fabsf((L[i].a + L[i].b * xm) - (L[j].a + L[j].b * xm));
                if (dy < 0.33f * pitch && dy < bd) { bd = dy; bj = j; }
            }
            if (bj < 0) continue;
            /* no third chain between them there */
            float xm = L[i].x1 < L[bj].x0 ? (L[i].x1 + L[bj].x0) * 0.5f : (L[bj].x1 + L[i].x0) * 0.5f, yi = L[i].a + L[i].b * xm, yj = L[bj].a + L[bj].b * xm;
            int between = 0;
            for (int k = 0; k < nl; k++) { if (k == i || k == bj || !L[k].ok) continue; if (xm < L[k].x0 || xm > L[k].x1) continue; float yk = L[k].a + L[k].b * xm; if (fabsf(yk - yi) < bd && fabsf(yk - yj) < bd + 0.33f * pitch) between = 1; }
            if (between) continue;
            for (int k = 0; k < nc; k++) if (cl[k] == bj) cl[k] = i;
            /* the joined chain's line through all its members */
            double sw_ = 0, sx = 0, sy = 0, sxx = 0, sxy = 0; int nm = 0;
            for (int k = 0; k < nc; k++) if (cl[k] == i && cs[k].n > 0) { double wq = cs[k].n, x = (cs[k].x0 + cs[k].x1) * 0.5; sw_ += wq; sx += wq * x; sy += wq * ccy[k]; sxx += wq * x * x; sxy += wq * x * ccy[k]; nm++; }
            if (L[bj].x0 < L[i].x0) L[i].x0 = L[bj].x0; if (L[bj].x1 > L[i].x1) L[i].x1 = L[bj].x1;
            double den = sw_ * sxx - sx * sx;
            if (L[i].x1 - L[i].x0 > 6 * pitch && nm >= 4 && fabs(den) > 1e-9) { float B = (float)((sw_ * sxy - sx * sy) / den); if (B > 0.07f) B = 0.07f; if (B < -0.07f) B = -0.07f; L[i].b = B; L[i].a = (float)((sy - B * sx) / sw_); }
            else if (sw_ > 0) { L[i].b = 0; L[i].a = (float)(sy / sw_); }
            L[i].ink += L[bj].ink; L[i].n += L[bj].n; L[bj].ok = 0; L[bj].ink = 0; merged++;
        }
        if (!merged) break;
    }
    /* lines with little ink (a page number, a stray mark): left out */
    {
        float *v = malloc(sizeof(float) * (nl + 1)); int m = 0; for (int i = 0; i < nl; i++) if (L[i].ok) v[m++] = (float)L[i].ink;
        float med = m ? hw_median(v, m) : 0; free(v);
        for (int i = 0; i < nl; i++) if (L[i].ink < 0.08 * med) L[i].ok = 0;
    }
    /* in order down the page (the chain's height at the page's middle) */
    for (int i = 0; i < nl; i++) L[i].cy = L[i].a + L[i].b * w * 0.5f;
    int *lmap = malloc(sizeof(int) * (nl + 1)), *lord = malloc(sizeof(int) * (nl + 1)); if (!lmap || !lord) { free(lmap); free(lord); goto out; }
    int ngood = 0; for (int i = 0; i < nl; i++) if (L[i].ok) lord[ngood++] = i;
    for (int i = 1; i < ngood; i++) { int v = lord[i], j = i - 1; while (j >= 0 && L[lord[j]].cy > L[v].cy) { lord[j + 1] = lord[j]; j--; } lord[j + 1] = v; }
    for (int i = 0; i < nl; i++) lmap[i] = -1;
    for (int j = 0; j < ngood; j++) lmap[lord[j]] = j;
    {
        hw_line *L2 = calloc(ngood + 1, sizeof(hw_line));
        for (int j = 0; j < ngood; j++) L2[j] = L[lord[j]];
        for (int k = 0; k < nc; k++) if (cl[k] >= 0) cl[k] = lmap[cl[k]];
        free(L); L = L2; nl = ngood;
    }
    free(lmap); free(lord);
    if (nl == 0) { ret = 0; goto out; }
    int relines = 0;
relines_again:
    /* every pixel of a letter to its line; dots and commas to the line whose band holds them; ink across two lines pixel by pixel */
    for (int k = 0; k < nc; k++) {
        if (cs[k].n <= 0) continue;
        int kd = kind[pix[cs[k].off]];
        if (kd == 1) { if (cl[k] < 0) continue; for (int q = 0; q < cs[k].n; q++) lineOf[pix[cs[k].off + q]] = cl[k]; continue; }
        if (kd == 2) {
            float cx = (cs[k].x0 + cs[k].x1) * 0.5f; int bl = -1; float bd = 1e30f;
            for (int i = 0; i < nl; i++) { float f = L[i].a + L[i].b * cx, dd = fabsf(ccy[k] - (f - 0.15f * pitch)); if (dd < bd) { bd = dd; bl = i; } }
            if (bl >= 0 && bd < 0.75f * pitch) { cl[k] = bl; for (int q = 0; q < cs[k].n; q++) lineOf[pix[cs[k].off + q]] = bl; }
            continue;
        }
        /* across lines: each pixel to the nearest line */
        feat[HF_TOUCH]++;
        for (int q = 0; q < cs[k].n; q++) {
            int i_ = pix[cs[k].off + q], x = i_ % w, y = i_ / w, bl = -1; float bd = 1e30f;
            for (int i = 0; i < nl; i++) { float dd = fabsf(y - (L[i].a + L[i].b * x)); if (dd < bd) { bd = dd; bl = i; } }
            lineOf[i_] = bl;
        }
    }
    /* each line's extent */
    for (int i = 0; i < nl; i++) { L[i].x0 = w; L[i].x1 = -1; L[i].y0 = h; L[i].y1 = -1; L[i].ink = 0; }
    for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) {
        size_t i_ = (size_t)y * w + x; int l = lineOf[i_]; if (l < 0 || !ink[i_]) continue;
        hw_line *li = &L[l]; if (x < li->x0) li->x0 = x; if (x > li->x1) li->x1 = x; if (y < li->y0) li->y0 = y; if (y > li->y1) li->y1 = y; li->ink++;
    }

    /* ------------------------------------------------ 7. baselines, x-heights, ascenders and descenders */
    int ecap = 400000; ex = malloc(sizeof(float) * ecap); ey = malloc(sizeof(float) * ecap); eh = malloc(sizeof(float) * ecap);
    fa = malloc(sizeof(float) * ecap); fb = malloc(sizeof(float) * ecap); fc = malloc(sizeof(float) * ecap);
    int *etype = malloc(sizeof(int) * ecap), *eline = malloc(sizeof(int) * ecap);
    if (!ex || !ey || !eh || !fa || !fb || !fc || !etype || !eline) { free(etype); free(eline); goto out; }
    int ne = 0;
    {
        int *top = malloc(sizeof(int) * w), *bot = malloc(sizeof(int) * w);
        if (!top || !bot) { free(top); free(bot); free(etype); free(eline); goto out; }
        for (int l = 0; l < nl; l++) {
            hw_line *li = &L[l];
            int e_start = ne;
            for (int it = 0; it < 2 && li->ok; it++) {
                ne = e_start;
                for (int x = li->x0; x <= li->x1; x++) { top[x] = -1; bot[x] = -1; }
                for (int y = li->y0; y <= li->y1; y++) for (int x = li->x0; x <= li->x1; x++) {
                    size_t i_ = (size_t)y * w + x; if (lineOf[i_] != l || kind[i_] == 2 || !ink[i_]) continue;
                    if (top[x] < 0) top[x] = y; bot[x] = y;
                }
                int r = (int)lrintf(0.1f * pitch); if (r < 2) r = 2;
                /* the lowest and the highest points of the line's outline (one point at the middle of a flat stretch) */
                for (int pass = 0; pass < 2; pass++) {
                    int *c_ = pass ? top : bot;
                    for (int x = li->x0; x <= li->x1 && ne < ecap - 2; x++) {
                        if (c_[x] < 0) continue;
                        int ext = 1;
                        for (int k = -r; k <= r && ext; k++) { int xx = x + k; if (k == 0 || xx < li->x0 || xx > li->x1 || c_[xx] < 0) continue; if (pass ? c_[xx] < c_[x] : c_[xx] > c_[x]) ext = 0; }
                        if (!ext) continue;
                        int e = x; while (e + 1 <= li->x1 && c_[e + 1] == c_[x]) e++;
                        ex[ne] = (x + e) * 0.5f; ey[ne] = (float)c_[x]; etype[ne] = pass ? 1 : -1; eline[ne] = l; ne++;
                        x = e;
                    }
                }
                /* the baseline: Tukey's line through the lowest points, from their 40th percentile at the chain's slope */
                int m = 0; for (int e = e_start; e < ne; e++) if (etype[e] < 0) { fa[m] = ex[e]; fb[m] = ey[e]; m++; }
                if (m < 3) { li->ok = 0; break; }
                for (int j = 0; j < m; j++) fc[j] = fb[j] - li->b * fa[j];
                float A = hw_quant(fc, m, 0.4f), B = li->b, s;
                hw_fit(fa, fb, NULL, m, &A, &B, 0, &s, fc);
                if (B > 0.17f) B = 0.17f; if (B < -0.17f) B = -0.17f;
                li->a = A; li->b = B;
                /* the x-height: the most common height of the tops above the baseline (the middle zone's letters outnumber the tall ones) */
                int mt = 0;
                for (int e = e_start; e < ne; e++) if (etype[e] > 0) { float hh = (A + B * ex[e]) - ey[e]; eh[e] = hh; if (hh > 0.08f * pitch && hh < 0.95f * pitch) fc[mt++] = hh; } else eh[e] = ey[e] - (A + B * ex[e]);
                if (mt < 3) { li->ok = 0; break; }
                int nb = (int)ceilf(pitch) + 2; double *hg = calloc(nb, sizeof(double)), *hs = calloc(nb, sizeof(double));
                if (!hg || !hs) { free(hg); free(hs); li->ok = 0; break; }
                for (int j = 0; j < mt; j++) { int b_ = (int)fc[j]; if (b_ >= 0 && b_ < nb) hg[b_]++; }
                float sg = 0.045f * pitch; if (sg < 1) sg = 1; int rr = (int)ceilf(3 * sg);
                for (int b_ = 0; b_ < nb; b_++) { double s_ = 0; for (int k = -rr; k <= rr; k++) { int bb = b_ + k; if (bb < 0 || bb >= nb) continue; s_ += hg[bb] * exp(-0.5 * k * k / (sg * sg)); } hs[b_] = s_; }
                int lo_b = (int)(0.1f * pitch), hi_b = (int)(0.6f * pitch); if (hi_b > nb - 1) hi_b = nb - 1;
                int pk = -1; double pv = 0;
                for (int b_ = lo_b; b_ <= hi_b; b_++) if (hs[b_] > pv) { pv = hs[b_]; pk = b_; }
                /* a peak much higher than another one 0.4 – 0.75 of its height (with 40 % of its mass): that lower one is the middle zone */
                if (pk > 0) {
                    int lower = -1; double lv = 0;
                    for (int b_ = (int)(0.38f * pk); b_ <= (int)(0.75f * pk); b_++) if (b_ > 0 && b_ < nb - 1 && hs[b_] >= hs[b_ - 1] && hs[b_] >= hs[b_ + 1] && hs[b_] > lv) { lv = hs[b_]; lower = b_; }
                    if (lower > 0 && lv >= 0.4 * pv) pk = lower;
                }
                free(hg); free(hs);
                if (pk <= 0) { li->ok = 0; break; }
                int mm = 0; for (int j = 0; j < mt; j++) if (fc[j] > 0.75f * pk && fc[j] < 1.25f * pk) fb[mm++] = fc[j];
                li->xh = mm ? hw_median(fb, mm) : (float)pk;
                /* the letters' height as reported (and drawn): the third quartile of those tops — the outline's tops include the lower
                   humps of m, n, w and a letter's joins, so a letter's highest point lies in their upper part (measured on the test
                   pages against each small letter's highest point: the median read 2 – 20 % low, 9 % on average; the third quartile
                   4 % either way). The median stays the measure the zones and gaps are judged by. */
                li->xhTop = mm ? hw_quant(fb, mm, 0.75f) : li->xh;
                /* ascenders: tops clearly above the middle zone; descenders: bottoms clearly below the baseline */
                int ma = 0, md = 0;
                for (int e = e_start; e < ne; e++) {
                    if (etype[e] > 0 && eh[e] > 1.45f * li->xh && eh[e] < 4 * li->xh) fa[ma++] = eh[e];
                    if (etype[e] < 0 && eh[e] > 0.45f * li->xh && eh[e] < 4 * li->xh) fb[md++] = eh[e];
                }
                li->asc = ma ? hw_median(fa, ma) : NAN; li->desc = md ? hw_median(fb, md) : NAN;

                /* once the zones are known: a mark that is small against the x-height and stands above the mean line (an accent, a
                   quotation mark) or at the baseline (a comma, a full stop), or a short bar in the middle (a hyphen), is no letter */
                if (it == 0) {
                    int changed = 0;
                    for (int k = 0; k < nc; k++) {
                        if (cl[k] != l || cs[k].n <= 0 || kind[pix[cs[k].off]] != 1) continue;
                        int bh = cs[k].y1 - cs[k].y0 + 1, bw = cs[k].x1 - cs[k].x0 + 1;
                        float cx = (cs[k].x0 + cs[k].x1) * 0.5f, v = ccy[k] - (li->a + li->b * cx), xh_ = li->xh;
                        int mark = (bh < 0.6f * xh_ && bw < 0.9f * xh_ && (v < -1.05f * xh_ || v > -0.3f * xh_)) || (bh < 0.3f * xh_ && v > -0.9f * xh_ && v < -0.1f * xh_);
                        if (mark) { for (int q = 0; q < cs[k].n; q++) kind[pix[cs[k].off + q]] = 2; changed++; }
                    }
                    if (!changed) break;
                }
            }
        }
        free(top); free(bot);
    }

    /* the lines once their baselines are known (each line's own, robust): a line found in two pieces — a wavy hand, a word written
       larger or higher, whose middle stood too far from the chain's (the test page "homemade": "epoch of" apart from "incredulity, it
       was …"; "some one or other of their" apart from "daughters. My dear Mr.") — made one where the two baselines meet within a third
       of the line spacing (at the middle of where both run, else at the ends that face each other) with no line between them; and a
       "line" of stray strokes (descenders' tails chained across a gap: x-height under 0.45 of the writing's, no ascender and no
       descender) is no line — its pieces are marks. Then the lines are worked out again (at most twice). */
    if (relines < 2) {
        int changed = 0, m = 0;
        for (int l = 0; l < nl; l++) if (L[l].ok) fa[m++] = L[l].xh;
        float medxh = m ? hw_median(fa, m) : 0;
        for (int l = 0; l < nl; l++) {
            if (!L[l].ok || !(medxh > 0) || !(L[l].xh < 0.45f * medxh) || !isnan(L[l].asc) || !isnan(L[l].desc)) continue;
            for (int k = 0; k < nc; k++) if (cl[k] == l && cs[k].n > 0 && kind[pix[cs[k].off]] == 1) { for (int q = 0; q < cs[k].n; q++) kind[pix[cs[k].off + q]] = 2; cl[k] = -1; }
            L[l].ok = 0; changed++;
        }
        for (int i = 0; i < nl; i++) {
            if (!L[i].ok) continue;
            for (int j = 0; j < nl; j++) {
                if (j == i || !L[j].ok || !L[i].ok) continue;
                int ov = (L[i].x1 < L[j].x1 ? L[i].x1 : L[j].x1) - (L[i].x0 > L[j].x0 ? L[i].x0 : L[j].x0);
                float xm, yi, yj;
                if (ov > 0) { xm = ((L[i].x0 > L[j].x0 ? L[i].x0 : L[j].x0) + (L[i].x1 < L[j].x1 ? L[i].x1 : L[j].x1)) * 0.5f; yi = L[i].a + L[i].b * xm; yj = L[j].a + L[j].b * xm; }
                else if (L[i].x1 < L[j].x0) { xm = (L[i].x1 + L[j].x0) * 0.5f; yi = L[i].a + L[i].b * L[i].x1; yj = L[j].a + L[j].b * L[j].x0; }
                else { xm = (L[j].x1 + L[i].x0) * 0.5f; yi = L[i].a + L[i].b * L[i].x0; yj = L[j].a + L[j].b * L[j].x1; }
                float dy = fabsf(yi - yj);
                if (!(dy < 0.33f * pitch)) continue;
                int between = 0;
                for (int k = 0; k < nl && !between; k++) {
                    if (k == i || k == j || !L[k].ok || xm < L[k].x0 || xm > L[k].x1) continue;
                    float yk = L[k].a + L[k].b * xm;
                    if ((yk - yi) * (yk - yj) <= 0) between = 1;
                }
                if (between) continue;
                for (int k = 0; k < nc; k++) if (cl[k] == j) cl[k] = i;
                /* the longer piece's baseline stands for the line until it is fitted again */
                if (L[j].x1 - L[j].x0 > L[i].x1 - L[i].x0) { L[i].a = L[j].a; L[i].b = L[j].b; L[i].xh = L[j].xh; }
                if (L[j].x0 < L[i].x0) L[i].x0 = L[j].x0; if (L[j].x1 > L[i].x1) L[i].x1 = L[j].x1;
                L[j].ok = 0; changed++;
            }
        }
        if (changed) {
            /* the lines in order down the page again; the chain's line (through the letters' middles) for each, as the assignment
               of marks and of ink across lines below expects it: the baseline raised by half the x-height */
            int ng2 = 0; int *lmap2 = malloc(sizeof(int) * (nl + 1)), *lord2 = malloc(sizeof(int) * (nl + 1));
            hw_line *L3 = calloc(nl + 1, sizeof(hw_line));
            if (!lmap2 || !lord2 || !L3) { free(lmap2); free(lord2); free(L3); free(etype); free(eline); goto out; }
            for (int i = 0; i < nl; i++) { L[i].a -= 0.5f * L[i].xh; L[i].cy = L[i].a + L[i].b * w * 0.5f; if (L[i].ok) lord2[ng2++] = i; }
            for (int i = 1; i < ng2; i++) { int v = lord2[i], j = i - 1; while (j >= 0 && L[lord2[j]].cy > L[v].cy) { lord2[j + 1] = lord2[j]; j--; } lord2[j + 1] = v; }
            for (int i = 0; i < nl; i++) lmap2[i] = -1;
            for (int j = 0; j < ng2; j++) { lmap2[lord2[j]] = j; L3[j] = L[lord2[j]]; L3[j].ok = 1; }
            for (int k = 0; k < nc; k++) if (cl[k] >= 0) cl[k] = lmap2[cl[k]];
            free(L); L = L3; nl = ng2; free(lmap2); free(lord2);
            for (size_t i = 0; i < n; i++) lineOf[i] = -1;
            feat[HF_TOUCH] = 0;
            free(ex); free(ey); free(eh); free(fa); free(fb); free(fc); ex = ey = eh = fa = fb = fc = NULL; free(etype); free(eline);
            relines++;
            if (nl == 0) { ret = 0; goto out; }
            goto relines_again;
        }
    }

    /* ------------------------------------------------ 8. slant, words and gaps, line by line */
    int wcap = 20000, nw = 0; W = calloc(wcap, sizeof(hw_word)); if (!W) { free(etype); free(eline); goto out; }
    int pcap = 2000000; ix = malloc(sizeof(int) * pcap); iy = malloc(sizeof(int) * pcap); fv = malloc(sizeof(float) * pcap);
    int span = w + 4 * h + 16; ibuf = malloc(sizeof(int) * 3 * span);
    float *gaps = malloc(sizeof(float) * 200000), *gapx = malloc(sizeof(float) * 200000); int *gapl = malloc(sizeof(int) * 200000), *gapa = malloc(sizeof(int) * 200000), *gapb = malloc(sizeof(int) * 200000);
    int ngap = 0;
    uint8_t *occA = malloc(w + 2 * h + 16), *occB = malloc(w + 2 * h + 16), *occM = malloc(w + 2 * h + 16);
    if (!ix || !iy || !fv || !ibuf || !gaps || !gapx || !gapl || !gapa || !gapb || !occA || !occB || !occM) {
        free(gaps); free(gapx); free(gapl); free(gapa); free(gapb); free(occA); free(occB); free(occM); free(etype); free(eline); goto out;
    }
    float *lslant = malloc(sizeof(float) * (nl + 1));
    for (int l = 0; l < nl; l++) {
        hw_line *li = &L[l]; lslant[l] = NAN;
        if (!li->ok) continue;
        /* the line's letters (not its dots) in its baseline's frame */
        int np = 0;
        for (int y = li->y0; y <= li->y1 && np < pcap; y++) for (int x = li->x0; x <= li->x1 && np < pcap; x++) {
            size_t i_ = (size_t)y * w + x; if (lineOf[i_] != l || !ink[i_] || kind[i_] == 2) continue;
            ix[np] = x; iy[np] = y; fv[np] = y - (li->a + li->b * x); np++;
        }
        float sc;
        li->slant = hw_vl(ix, iy, fv, np, -45, 45, ibuf, span, &sc);
        /* in the frame of the baseline: a stroke square to a sloping baseline leans by the baseline's angle in the shear's frame */
        lslant[l] = li->slant - atanf(li->b) * 180 / (float)M_PI;
        if (isnan(li->slant)) li->slant = 0;
        float t = tanf(li->slant * (float)M_PI / 180);
        /* the line's ink sheared upright: which columns hold ink — all of it (dots and commas belong to their words), the letters alone,
           and the letters across the middle of their zone */
        int c0 = li->x0 - (int)ceilf(fabsf(t) * (li->y1 - li->y0 + 2 * pitch)) - 2, ncol = (li->x1 - li->x0) + 2 * (li->x0 - c0) + 2;
        if (ncol > w + 2 * h + 16) ncol = w + 2 * h + 16;
        memset(occA, 0, ncol); memset(occB, 0, ncol); memset(occM, 0, ncol);
        float vm = -0.5f * li->xh;
        for (int y = li->y0; y <= li->y1; y++) for (int x = li->x0; x <= li->x1; x++) {
            size_t i_ = (size_t)y * w + x; if (lineOf[i_] != l || !ink[i_]) continue;
            float v = y - (li->a + li->b * x);
            int c = (int)floorf(x + v * t) - c0; if (c < 0 || c + 1 >= ncol) continue;
            occA[c] = occA[c + 1] = 1;
            if (kind[i_] != 2) { occB[c] = occB[c + 1] = 1; if (fabsf(v - vm) <= 1.01f) occM[c] = occM[c + 1] = 1; }
        }
        /* the gaps between pieces (all ink) */
        int first = -1, last = -1; for (int c = 0; c < ncol; c++) if (occA[c]) { if (first < 0) first = c; last = c; }
        if (first < 0) continue;
        for (int c = first; c <= last && ngap < 200000; ) {
            if (occA[c]) { c++; continue; }
            int e = c; while (e <= last && !occA[e]) e++;
            gaps[ngap] = (float)(e - c + 1); gapx[ngap] = (float)(c + c0); gapl[ngap] = l; gapa[ngap] = c + c0; gapb[ngap] = e - 1 + c0; ngap++;
            c = e;
        }
    }

    /* the cut between letter gaps and word gaps: two groups of the gaps' sizes in x-heights (log), split where they divide best */
    float cut = 0.55f;
    {
        int m = 0; for (int g = 0; g < ngap; g++) { float xh_ = L[gapl[g]].xh; if (xh_ <= 0) continue; float r = gaps[g] / xh_; if (r > 0.02f && r < 8) fc[m++] = logf(r); }
        if (m >= 8) {
            float lo_ = logf(0.02f), hi2 = logf(8.0f); double hist[200] = {0};
            for (int j = 0; j < m; j++) { int b_ = (int)((fc[j] - lo_) / (hi2 - lo_) * 199); if (b_ < 0) b_ = 0; if (b_ > 199) b_ = 199; hist[b_]++; }
            int t = hw_otsu(hist, 200);
            cut = expf(lo_ + (t + 0.5f) / 199 * (hi2 - lo_));
        }
        if (cut < 0.25f) cut = 0.25f; if (cut > 0.9f) cut = 0.9f;
    }

    /* words: the pieces between word gaps; for each, its pieces, its strokes across the middle, its slant, x-height and baseline */
    float *wslant = malloc(sizeof(float) * wcap), *wxh = malloc(sizeof(float) * wcap), *wbase = malloc(sizeof(float) * wcap), *wink = malloc(sizeof(float) * wcap);
    float *wjoin = malloc(sizeof(float) * wcap), *wlpp = malloc(sizeof(float) * wcap), *wpieces = malloc(sizeof(float) * wcap);
    float *wgap = malloc(sizeof(float) * 200000), *lgap = malloc(sizeof(float) * 200000);
    int nws = 0, nwx = 0, nwb = 0, nj = 0, nwg = 0, nlg = 0;
    if (!wslant || !wxh || !wbase || !wink || !wjoin || !wlpp || !wpieces || !wgap || !lgap) goto out2;
    for (int l = 0; l < nl; l++) {
        hw_line *li = &L[l]; if (!li->ok) continue;
        float t = tanf(li->slant * (float)M_PI / 180);
        int c0 = li->x0 - (int)ceilf(fabsf(t) * (li->y1 - li->y0 + 2 * pitch)) - 2, ncol = (li->x1 - li->x0) + 2 * (li->x0 - c0) + 2;
        if (ncol > w + 2 * h + 16) ncol = w + 2 * h + 16;
        memset(occA, 0, ncol); memset(occB, 0, ncol); memset(occM, 0, ncol);
        float vm = -0.5f * li->xh;
        for (int y = li->y0; y <= li->y1; y++) for (int x = li->x0; x <= li->x1; x++) {
            size_t i_ = (size_t)y * w + x; if (lineOf[i_] != l || !ink[i_]) continue;
            float v = y - (li->a + li->b * x);
            int c = (int)floorf(x + v * t) - c0; if (c < 0 || c + 1 >= ncol) continue;
            occA[c] = occA[c + 1] = 1;
            if (kind[i_] != 2) { occB[c] = occB[c + 1] = 1; if (fabsf(v - vm) <= 1.01f) occM[c] = occM[c + 1] = 1; }
        }
        int first = -1, last = -1; for (int c = 0; c < ncol; c++) if (occA[c]) { if (first < 0) first = c; last = c; }
        if (first < 0) continue;
        float cutpx = cut * li->xh;
        int ws = first;
        for (int c = first; c <= last + 1; c++) {
            int endw = 0, e = c;
            if (c > last) endw = 1;
            else if (!occA[c]) { while (e <= last && !occA[e]) e++; if (e - c + 1 >= cutpx) endw = 1; }
            if (!endw) { if (!occA[c]) c = e - 1; continue; }
            /* the word [ws, c − 1] */
            if (nw < wcap) {
                hw_word *wd = &W[nw]; memset(wd, 0, sizeof *wd);
                wd->line = l; wd->c0 = ws + c0; wd->c1 = c - 1 + c0;
                int cross = 0, inm = 0;
                for (int k = ws; k < c; k++) { if (occM[k] && !inm) cross++; inm = occM[k]; }
                wd->cross = cross;
                for (int k = ws; k < c; k++) if (!occA[k]) {
                    int e2 = k; while (e2 < c && !occA[e2]) e2++;
                    if (nlg < 200000) lgap[nlg++] = (float)(e2 - k + 1);
                    hw_rec(geo, geocap, &ng, 3, (float)l, (float)(k + c0), (float)(e2 - 1 + c0), li->slant, 0, (float)(e2 - k + 1), 0, 0, 0);
                    k = e2 - 1;
                }
                nw++;
            }
            if (c > last) break;
            if (nwg < 200000) wgap[nwg++] = (float)(e - c + 1);
            hw_rec(geo, geocap, &ng, 3, (float)l, (float)(c + c0), (float)(e - 1 + c0), li->slant, 1, (float)(e - c + 1), 0, 0, 0);
            ws = e; c = e - 1;
        }
    }
    /* each word's pixels: its box, slant, x-height, baseline */
    for (int i = 0; i < nw; i++) { W[i].x0 = w; W[i].y0 = h; W[i].x1 = -1; W[i].y1 = -1; }
    {
        /* the words of each line in order of their columns: a pixel's word by its sheared column */
        int *wl0 = malloc(sizeof(int) * (nl + 1)), *wl1 = malloc(sizeof(int) * (nl + 1)), *seen = malloc(sizeof(int) * (nc + 1));
        for (int k = 0; k <= nc; k++) seen[k] = -1;
        for (int l = 0; l < nl; l++) { wl0[l] = -1; wl1[l] = -1; }
        for (int i = 0; i < nw; i++) { if (wl0[W[i].line] < 0) wl0[W[i].line] = i; wl1[W[i].line] = i; }
        for (int l = 0; l < nl; l++) {
            hw_line *li = &L[l]; if (!li->ok || wl0[l] < 0) continue;
            float t = tanf(li->slant * (float)M_PI / 180);
            for (int wi = wl0[l]; wi <= wl1[l]; wi++) {
                hw_word *wd = &W[wi]; int np = 0;
                for (int y = li->y0; y <= li->y1; y++) for (int x = li->x0; x <= li->x1; x++) {
                    size_t i_ = (size_t)y * w + x; if (lineOf[i_] != l || !ink[i_]) continue;
                    float v = y - (li->a + li->b * x); int c = (int)floorf(x + v * t);
                    if (c < wd->c0 || c > wd->c1) continue;
                    if (x < wd->x0) wd->x0 = x; if (x > wd->x1) wd->x1 = x; if (y < wd->y0) wd->y0 = y; if (y > wd->y1) wd->y1 = y;
                    if (kind[i_] != 2) {
                        if (np < pcap) { ix[np] = x; iy[np] = y; fv[np] = v; np++; }
                        int k = comp[i_];
                        if (k >= 0 && seen[k] != wi) { seen[k] = wi; wd->pieces++; hw_rec(geo, geocap, &ng, 6, (float)l, (float)cs[k].x0, (float)cs[k].y0, (float)cs[k].x1, (float)cs[k].y1, (float)wi, 0, 0, 0); }
                    }
                }
                wd->np = np; wd->ink = (float)np;
                wd->slant = np >= 40 && (wd->c1 - wd->c0) >= 0.5f * li->xh ? hw_vl(ix, iy, fv, np, -45, 45, ibuf, span, NULL) - atanf(li->b) * 180 / (float)M_PI : NAN;
                /* the word's x-height and baseline: its outline's points within its columns */
                int mx_ = 0, mb_ = 0;
                for (int e = 0; e < ne; e++) {
                    if (eline[e] != l) continue;
                    float v = ey[e] - (li->a + li->b * ex[e]); int c = (int)lrintf(ex[e] + v * t);
                    if (c < wd->c0 || c > wd->c1) continue;
                    if (etype[e] > 0 && eh[e] > 0.6f * li->xh && eh[e] < 1.4f * li->xh) fa[mx_++] = eh[e];
                    if (etype[e] < 0 && fabsf(v) < 0.4f * li->xh) fb[mb_++] = v;
                }
                wd->xh = mx_ ? hw_median(fa, mx_) : NAN; wd->base = mb_ ? hw_median(fb, mb_) : NAN;
            }
        }
        free(wl0); free(wl1); free(seen);
    }

    /* ------------------------------------------------ 9. the page's measures */
    {
        float *v = fa, *t2 = fc; int m;
        feat[HF_LINES] = 0; for (int l = 0; l < nl; l++) if (L[l].ok) feat[HF_LINES]++;
        feat[HF_WORDS] = (float)nw;
        m = 0; for (int l = 0; l < nl; l++) if (L[l].ok) v[m++] = L[l].xhTop; feat[HF_XH] = m ? hw_median(v, m) : 0;
        for (int i = 0; i < nw; i++) if (!isnan(W[i].xh)) wxh[nwx++] = W[i].xh;
        feat[HF_XHCV] = hw_cv(wxh, nwx, t2);
        m = 0; for (int l = 0; l < nl; l++) if (L[l].ok && !isnan(L[l].asc)) v[m++] = L[l].asc; feat[HF_ASC] = m ? hw_median(v, m) : NAN; feat[HF_ASCN] = (float)m;
        m = 0; for (int l = 0; l < nl; l++) if (L[l].ok && !isnan(L[l].desc)) v[m++] = L[l].desc; feat[HF_DESC] = m ? hw_median(v, m) : NAN; feat[HF_DESCN] = (float)m;
        /* the slant: the words' median (each word weighted by its ink: a word's slant counted once per 50 pixels) */
        int nwsl = 0; float *ws_ = malloc(sizeof(float) * (nw * 4 + 16)); m = 0;
        for (int i = 0; i < nw; i++) if (!isnan(W[i].slant)) {
            wslant[nws++] = W[i].slant;
            int rep = 1 + (int)(W[i].ink / 400); if (rep > 4) rep = 4;
            for (int r = 0; r < rep; r++) ws_[nwsl++] = W[i].slant;
        }
        if (nwsl) { for (int i = 0; i < nwsl; i++) v[i] = ws_[i]; feat[HF_SLANT] = hw_median(v, nwsl); }
        free(ws_);
        feat[HF_SLANTSD] = hw_mad(wslant, nws, feat[HF_SLANT], t2);
        int r_ = 0, u_ = 0, l_ = 0; for (int i = 0; i < nws; i++) { if (wslant[i] > 5) r_++; else if (wslant[i] < -5) l_++; else u_++; }
        if (nws) { feat[HF_SLRIGHT] = (float)r_ / nws; feat[HF_SLUP] = (float)u_ / nws; feat[HF_SLLEFT] = (float)l_ / nws; }
        m = 0; for (int l = 0; l < nl; l++) if (!isnan(lslant[l]) && L[l].ok) v[m++] = lslant[l];
        { float md = m ? hw_median(v, m) : 0; feat[HF_SLANTLINESD] = hw_mad(v, m, md, t2); }
        /* gaps */
        if (nwg) { for (int i = 0; i < nwg; i++) v[i] = wgap[i]; feat[HF_WGAP] = hw_median(v, nwg); feat[HF_WGAPCV] = hw_cv(wgap, nwg, t2); }
        if (nlg) { for (int i = 0; i < nlg; i++) v[i] = lgap[i]; feat[HF_LGAP] = hw_median(v, nlg); }
        feat[HF_LGAPN] = (float)nlg;
        feat[HF_GAPCUT] = cut;
        /* joins: a word's letters from its strokes across the middle of the letters' zone, against its pieces */
        for (int i = 0; i < nw; i++) {
            float letters = W[i].cross / HW_CPL; int p = W[i].pieces; if (p < 1) continue;
            wpieces[i] = (float)p;
            if (letters >= 2.5f) {
                float jn = 1 - (p - 1) / (letters - 1); if (jn < 0) jn = 0; if (jn > 1) jn = 1;
                wjoin[nj] = jn; wlpp[nj] = letters / p; nj++;
            }
        }
        if (nj) { for (int i = 0; i < nj; i++) v[i] = wjoin[i]; feat[HF_JOINED] = hw_median(v, nj); for (int i = 0; i < nj; i++) v[i] = wlpp[i]; feat[HF_LPP] = hw_median(v, nj); }
        m = 0; for (int i = 0; i < nw; i++) if (W[i].pieces > 0) v[m++] = (float)W[i].pieces; feat[HF_PIECES] = m ? hw_median(v, m) : 0;
        /* line spacing: between neighbouring baselines over the stretch both lines cover */
        int prev = -1; m = 0;
        for (int l = 0; l < nl; l++) {
            if (!L[l].ok) continue;
            if (prev >= 0) {
                int xa = L[prev].x0 > L[l].x0 ? L[prev].x0 : L[l].x0, xb = L[prev].x1 < L[l].x1 ? L[prev].x1 : L[l].x1;
                if (xb <= xa) { xa = (L[prev].x0 + L[prev].x1) / 2; xb = xa; }
                float xm = (xa + xb) * 0.5f;
                v[m++] = (L[l].a + L[l].b * xm) - (L[prev].a + L[prev].b * xm);
            }
            prev = l;
        }
        if (m) { for (int i = 0; i < m; i++) fb[i] = v[i]; feat[HF_SPACING] = hw_median(fb, m); feat[HF_SPACINGCV] = hw_cv(v, m, t2); }
        /* the baselines' slopes (+ rising: y falls to the right) */
        m = 0; for (int l = 0; l < nl; l++) if (L[l].ok && L[l].x1 - L[l].x0 > 3 * pitch) v[m++] = -atanf(L[l].b) * 180 / (float)M_PI;
        if (m) { for (int i = 0; i < m; i++) fb[i] = v[i]; feat[HF_BASE] = hw_median(fb, m); feat[HF_BASESD] = hw_mad(v, m, feat[HF_BASE], t2); }
        /* the words off their line's baseline */
        double ss = 0; int sn = 0; for (int i = 0; i < nw; i++) if (!isnan(W[i].base)) { ss += W[i].base * W[i].base; sn++; wbase[nwb++] = W[i].base; }
        feat[HF_WAVE] = sn ? (float)sqrt(ss / sn) : 0;
        /* margins */
        m = 0; int idx = 0; double sx = 0, sy = 0, sxx = 0, sxy = 0;
        for (int l = 0; l < nl; l++) if (L[l].ok) { v[m] = (float)L[l].x0; sx += idx; sy += L[l].x0; sxx += (double)idx * idx; sxy += (double)idx * L[l].x0; idx++; m++; }
        if (m) {
            for (int i = 0; i < m; i++) fb[i] = v[i]; feat[HF_LEFT] = hw_median(fb, m);
            double den = m * sxx - sx * sx; float slope = m >= 3 && den > 0 ? (float)((m * sxy - sx * sy) / den) : 0, icpt = (float)((sy - slope * sx) / m);
            feat[HF_LEFTTREND] = slope;
            double rs = 0; for (int i = 0; i < m; i++) { float r = v[i] - (icpt + slope * i); rs += r * r; } feat[HF_LEFTSD] = m > 2 ? (float)sqrt(rs / (m - 2)) : 0;
        }
        m = 0; int lastl = -1; for (int l = 0; l < nl; l++) if (L[l].ok) lastl = l;
        for (int l = 0; l < nl; l++) if (L[l].ok && (l != lastl || feat[HF_LINES] < 2)) v[m++] = (float)(w - 1 - L[l].x1);
        if (m) { for (int i = 0; i < m; i++) fb[i] = v[i]; feat[HF_RIGHT] = hw_median(fb, m); feat[HF_RIGHTSD] = hw_mad(v, m, feat[HF_RIGHT], t2); }
        int y0_ = h, y1_ = -1, x0_ = w, x1_ = -1; double inkn = 0;
        for (int l = 0; l < nl; l++) if (L[l].ok) { if (L[l].y0 < y0_) y0_ = L[l].y0; if (L[l].y1 > y1_) y1_ = L[l].y1; if (L[l].x0 < x0_) x0_ = L[l].x0; if (L[l].x1 > x1_) x1_ = L[l].x1; inkn += L[l].ink; }
        feat[HF_TOP] = (float)y0_; feat[HF_BOTTOM] = (float)(h - 1 - y1_);
        feat[HF_X0] = (float)x0_; feat[HF_Y0] = (float)y0_; feat[HF_X1] = (float)x1_; feat[HF_Y1] = (float)y1_; feat[HF_INK] = (float)inkn;
    }

    /* ------------------------------------------------ 10. loops: the paper the ink encloses */
    {
        uint8_t *out_ = calloc(n, 1); int32_t *q = malloc(sizeof(int32_t) * n);
        if (!out_ || !q) { free(out_); free(q); goto out2; }
        int top = 0, rd = 0;
        for (int x = 0; x < w; x++) { size_t a = x, b = (size_t)(h - 1) * w + x; if (!ink[a] && !out_[a]) { out_[a] = 1; q[top++] = (int32_t)a; } if (!ink[b] && !out_[b]) { out_[b] = 1; q[top++] = (int32_t)b; } }
        for (int y = 0; y < h; y++) { size_t a = (size_t)y * w, b = (size_t)y * w + w - 1; if (!ink[a] && !out_[a]) { out_[a] = 1; q[top++] = (int32_t)a; } if (!ink[b] && !out_[b]) { out_[b] = 1; q[top++] = (int32_t)b; } }
        while (rd < top) {
            int i_ = q[rd++], x = i_ % w, y = i_ / w; const int dd[4][2] = {{1,0},{-1,0},{0,1},{0,-1}};
            for (int e = 0; e < 4; e++) { int xx = x + dd[e][0], yy = y + dd[e][1]; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue; size_t j = (size_t)yy * w + xx; if (!ink[j] && !out_[j]) { out_[j] = 1; q[top++] = (int32_t)j; } }
        }
        int nup = 0, nlow = 0, nmid = 0, mu = 0, ml = 0;
        float *uw = fa, *uh = fb, *lw = fc, *lh = ex; /* reused as scratch: the outline's points are no longer needed beyond eline/etype */
        float minA = 0.5f * sw0 * sw0; if (minA < 3) minA = 3;
        for (size_t s = 0; s < n; s++) {
            if (ink[s] || out_[s]) continue;
            top = 0; rd = 0; q[top++] = (int32_t)s; out_[s] = 2;
            int bx0 = w, by0 = h, bx1 = -1, by1 = -1; double sxp = 0, syp = 0;
            while (rd < top) {
                int i_ = q[rd++], x = i_ % w, y = i_ / w; const int dd[4][2] = {{1,0},{-1,0},{0,1},{0,-1}};
                if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y < by0) by0 = y; if (y > by1) by1 = y; sxp += x; syp += y;
                for (int e = 0; e < 4; e++) { int xx = x + dd[e][0], yy = y + dd[e][1]; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue; size_t j = (size_t)yy * w + xx; if (!ink[j] && !out_[j]) { out_[j] = 2; q[top++] = (int32_t)j; } }
            }
            if (top < minA || top > 4 * pitch * pitch) continue;
            float cx = (float)(sxp / top), cy = (float)(syp / top);
            /* its line: the nearest baseline above which (or a little below) it lies */
            int bl = -1; float bd = 1e30f;
            for (int l = 0; l < nl; l++) { if (!L[l].ok) continue; float b_ = L[l].a + L[l].b * cx, dd2 = cy > b_ ? (cy - b_) * 1.6f : (b_ - cy) - 0.5f * L[l].xh; dd2 = fabsf(dd2); if (dd2 < bd) { bd = dd2; bl = l; } }
            if (bl < 0 || bd > 1.2f * pitch) continue;
            float v = cy - (L[bl].a + L[bl].b * cx), xh_ = L[bl].xh;
            int zone = v < -(xh_ + 0.15f * xh_) ? 1 : v > 0.15f * xh_ ? -1 : 0;
            if (zone == 1) { nup++; if (mu < 100000) { uw[mu] = (float)(bx1 - bx0 + 1); uh[mu] = (float)(by1 - by0 + 1); mu++; } }
            else if (zone == -1) { nlow++; if (ml < 100000) { lw[ml] = (float)(bx1 - bx0 + 1); lh[ml] = (float)(by1 - by0 + 1); ml++; } }
            else nmid++;
            hw_rec(geo, geocap, &ng, 4, (float)bl, cx, cy, (float)(bx1 - bx0 + 1), (float)(by1 - by0 + 1), (float)zone, (float)bx0, (float)by0, 0);
        }
        feat[HF_LUP] = (float)nup; feat[HF_LLOW] = (float)nlow; feat[HF_LMID] = (float)nmid;
        if (mu) { feat[HF_LUPW] = hw_median(uw, mu); feat[HF_LUPH] = hw_median(uh, mu); }
        if (ml) { feat[HF_LLOWW] = hw_median(lw, ml); feat[HF_LLOWH] = hw_median(lh, ml); }
        float an = 0, dn = 0;
        /* how many ascenders and descenders: the outline's points beyond the middle zone (ey/eh hold them still) */
        for (int e = 0; e < ne; e++) {
            int l = eline[e]; if (!L[l].ok) continue;
            if (etype[e] > 0 && eh[e] > 1.45f * L[l].xh && eh[e] < 4 * L[l].xh) an++;
            if (etype[e] < 0 && eh[e] > 0.45f * L[l].xh && eh[e] < 4 * L[l].xh) dn++;
        }
        /* (and which way up the page is: English has far more ascenders — t h d l f b k and the capitals — than descenders — g y p j
           q —, so a page read upside down shows more "descenders"; the tab turns such a page over) */
        feat[HF_ASCTOPS] = an; feat[HF_DESCBOTS] = dn;
        if (dn >= 3) { float s_ = nlow / dn; feat[HF_DESCLOOP] = s_ > 1 ? 1 : s_; }
        if (an >= 3) { float s_ = nup / an; feat[HF_ASCLOOP] = s_ > 1 ? 1 : s_; }
        free(out_); free(q);
    }

    /* ------------------------------------------------ 11. the strokes: width and darkness across them, at points along their middle */
    {
        free(dt); dt = hw_edt(ink, w, h); if (!dt) goto out2;
        int ms = 0, cap = 6000; float *sw = fa, *sd = fb;
        /* every k-th point of the strokes' middle, so that about `cap` are read */
        long ridge = 0;
        for (int y = 1; y < h - 1; y++) for (int x = 1; x < w - 1; x++) { size_t i_ = (size_t)y * w + x; float v = dt[i_]; if (v < 1 || lineOf[i_] < 0) continue; if (v >= dt[i_ - 1] && v >= dt[i_ + 1] && v >= dt[i_ - w] && v >= dt[i_ + w]) ridge++; }
        long every = ridge / cap + 1, seen = 0;
        int drawn = 0;
        for (int y = 2; y < h - 2 && ms < cap; y++) for (int x = 2; x < w - 2 && ms < cap; x++) {
            size_t i_ = (size_t)y * w + x; float v = dt[i_]; if (v < 1 || lineOf[i_] < 0) continue;
            if (!(v >= dt[i_ - 1] && v >= dt[i_ + 1] && v >= dt[i_ - w] && v >= dt[i_ + w])) continue;
            if (seen++ % every) continue;
            /* the stroke's direction: the ink's second moments round the point (radius twice the distance to the paper) */
            int r = (int)ceilf(2.5f * v) + 1; double sxx = 0, syy = 0, sxy = 0, cnt = 0;
            for (int dy = -r; dy <= r; dy++) for (int dx = -r; dx <= r; dx++) {
                int xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue; if (dx * dx + dy * dy > r * r) continue;
                if (!ink[(size_t)yy * w + xx]) continue; sxx += dx * dx; syy += dy * dy; sxy += dx * dy; cnt++;
            }
            if (cnt < 4) continue;
            double tr = sxx + syy, det = sxx * syy - sxy * sxy, disc = sqrt(fmax(0, tr * tr / 4 - det)), l1 = tr / 2 + disc, l2 = tr / 2 - disc;
            if (l1 < 1.5 * l2) continue; /* no clear direction (a junction, a dot) */
            /* the major axis (along the stroke); across it is the profile's direction */
            double axx = sxy, axy = l1 - sxx; if (fabs(axx) + fabs(axy) < 1e-9) { axx = 1; axy = 0; }
            double nn = sqrt(axx * axx + axy * axy); axx /= nn; axy /= nn;
            float nx = (float)-axy, ny = (float)axx;
            /* the darkness along the normal, a quarter pixel apart */
            float R = 3 * v + 3, best = 0; int nsamp = (int)(2 * R / 0.25f) + 1; float prof[512];
            if (nsamp > 512) continue;
            for (int k = 0; k < nsamp; k++) {
                float t = -R + k * 0.25f, sx_ = x + nx * t, sy_ = y + ny * t;
                int x0 = (int)floorf(sx_), y0 = (int)floorf(sy_); float tx = sx_ - x0, ty = sy_ - y0;
                if (x0 < 0 || y0 < 0 || x0 + 1 >= w || y0 + 1 >= h) { prof[k] = 0; continue; }
                prof[k] = (d[(size_t)y0 * w + x0] * (1 - tx) + d[(size_t)y0 * w + x0 + 1] * tx) * (1 - ty) + (d[(size_t)(y0 + 1) * w + x0] * (1 - tx) + d[(size_t)(y0 + 1) * w + x0 + 1] * tx) * ty;
            }
            int mid = nsamp / 2, kp = mid;
            for (int k = mid - (int)(v * 4); k <= mid + (int)(v * 4); k++) if (k >= 0 && k < nsamp && prof[k] > best) { best = prof[k]; kp = k; }
            if (best <= 0.05f) continue;
            float half = 0.5f * best; int kl = kp, kr = kp;
            while (kl > 0 && prof[kl] > half) kl--;
            while (kr < nsamp - 1 && prof[kr] > half) kr++;
            if (prof[kl] > half || prof[kr] > half) continue; /* another stroke runs into it */
            /* the profile's integral out to a tenth of its peak on either side (where it does not rise again) */
            int ka = kl, kb = kr;
            while (ka > 0 && prof[ka - 1] > 0.1f * best && prof[ka - 1] <= prof[ka] + 0.02f) ka--;
            while (kb < nsamp - 1 && prof[kb + 1] > 0.1f * best && prof[kb + 1] <= prof[kb] + 0.02f) kb++;
            double area = 0; for (int k = ka; k <= kb; k++) area += prof[k] * 0.25;
            if (area <= 0) continue;
            sw[ms] = (float)area; sd[ms] = best; ms++;
            if (drawn < 400 && (ms % 7) == 0) { hw_rec(geo, geocap, &ng, 5, (float)lineOf[i_], (float)x, (float)y, (float)area, best, nx, ny, 0, 0); drawn++; }
        }
        feat[HF_SAMPLES] = (float)ms;
        if (ms) {
            /* the ink's own darkness: the strokes' peaks at their 92nd percentile (a thin stroke's peak is lowered by the blur of the photo) */
            for (int i = 0; i < ms; i++) fc[i] = sd[i];
            float Dk = hw_quant(fc, ms, 0.92f); if (Dk < 0.05f) Dk = 0.05f;
            feat[HF_DARK] = Dk;
            for (int i = 0; i < ms; i++) fc[i] = sd[i]; feat[HF_DARKCV] = hw_cv(sd, ms, fc);
            for (int i = 0; i < ms; i++) sw[i] /= Dk;
            for (int i = 0; i < ms; i++) fc[i] = sw[i]; feat[HF_STROKE] = hw_median(fc, ms); feat[HF_STROKECV] = hw_cv(sw, ms, fc);
            for (int r = 0; r < ng; r++) if (geo[(size_t)r * HW_REC] == 5) geo[(size_t)r * HW_REC + 4] /= Dk;
        }
    }

    /* ------------------------------------------------ 12. what is drawn: lines, words */
    for (int l = 0; l < nl; l++) if (L[l].ok) hw_rec(geo, geocap, &ng, 1, (float)l, (float)L[l].x0, (float)L[l].x1, L[l].a + L[l].b * L[l].x0, L[l].a + L[l].b * L[l].x1, L[l].xhTop, isnan(L[l].asc) ? 0 : L[l].asc, isnan(L[l].desc) ? 0 : L[l].desc, isnan(lslant[l]) ? 0 : lslant[l]);
    for (int i = 0; i < nw; i++) if (W[i].x1 >= 0) hw_rec(geo, geocap, &ng, 2, (float)W[i].line, (float)W[i].x0, (float)W[i].y0, (float)W[i].x1, (float)W[i].y1, isnan(W[i].slant) ? 999 : W[i].slant, W[i].cross / HW_CPL, (float)W[i].pieces, isnan(W[i].xh) ? 0 : W[i].xh);
    if (ngeo) *ngeo = ng;
    if (maskOut) for (size_t i = 0; i < n; i++) if (ink[i]) maskOut[i] = lineOf[i] < 0 || !L[lineOf[i]].ok ? 3 : kind[i] == 2 ? 2 : 1;
    ret = (int)feat[HF_LINES];
out2:
    free(gaps); free(gapx); free(gapl); free(gapa); free(gapb); free(occA); free(occB); free(occM); free(etype); free(eline);
    free(wslant); free(wxh); free(wbase); free(wink); free(wjoin); free(wlpp); free(wpieces); free(wgap); free(lgap); free(lslant);
out:
    free(d); free(bg); free(dt); free(small); free(tmp); free(ink); free(kind); free(lab); free(pix); free(lineOf); free(comp); free(cs);
    free(L); free(W); free(ex); free(ey); free(eh); free(fa); free(fb); free(fc); free(ix); free(iy); free(ibuf); free(fv); free(cl); free(ord); free(ccy);
    return ret;
}
