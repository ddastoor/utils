/* Frames of a video (Best Shot from a Video, potentials #99; owner, 21 Nov 2026): how sharp a frame, or a part of it — a face — is.
   p_sharpness(px, w, h, x0, y0, x1, y1): the variance of the Laplacian of the luma (J. L. Pech-Pacheco et al., 2000: "Diatom
   autofocusing in brightfield microscopy" — the measure most autofocus comparisons rank first for speed and reliability), over the
   box [x0, x1) × [y0, y1) of the picture as it is given (the caller chooses the scale). A blurred or shaken frame has little of it;
   noise has some, about the same in every frame of one video — so the frames of a video are compared with each other, never with
   another video's. Returns 0 for a box under 3 × 3 pixels. */
API float p_sharpness(const uint8_t *px, int w, int h, int x0, int y0, int x1, int y1) {
    if (x0 < 1) x0 = 1; if (y0 < 1) y0 = 1; if (x1 > w - 1) x1 = w - 1; if (y1 > h - 1) y1 = h - 1;
    if (x1 - x0 < 1 || y1 - y0 < 1) return 0;
    int bw = x1 - x0 + 2, bh = y1 - y0 + 2;                       /* the box and a pixel round it */
    float *L = malloc(sizeof(float) * bw * bh);
    if (!L) return 0;
    for (int y = 0; y < bh; y++) {
        const uint8_t *p = px + ((size_t)(y0 - 1 + y) * w + (x0 - 1)) * 4;
        for (int x = 0; x < bw; x++, p += 4) L[y * bw + x] = 0.299f * p[0] + 0.587f * p[1] + 0.114f * p[2];
    }
    double s = 0, s2 = 0; long n = 0;
    for (int y = 1; y < bh - 1; y++) for (int x = 1; x < bw - 1; x++) {
        const float *c = L + y * bw + x;
        double v = c[-bw] + c[bw] + c[-1] + c[1] - 4.0 * c[0];
        s += v; s2 += v * v; n++;
    }
    free(L);
    if (!n) return 0;
    double m = s / n;
    return (float)(s2 / n - m * m);
}

/* A face covered for good in a video frame (Video Face Blur, potentials #17): the ellipse of centre (cx, cy) and radii (rx, ry) covered
   whole, and a rim outside it feathered over a fifth of its smaller radius (no hard edge) — by
     mode 0: blur — the ellipse's box blurred twice with a Gaussian of sigma = `amount` px (three box passes each: nothing of the face's
             detail is left to recover);
     mode 1: pixelate — blocks of `amount` px, the grid at a place chosen by `seed` and each block's colour moved a little (p_mosaic_rect:
             the Screenshot Annotator's safe mosaic, nothing to match candidates against);
     mode 2: solid — the colour rgba (0xAABBGGRR, as the canvas's bytes).
   Clipped to the frame; a box outside it changes nothing. */
API void p_face_cover(uint8_t *px, int w, int h, float cx, float cy, float rx, float ry, int mode, float amount, uint32_t rgba, uint32_t seed) {
    if (!(rx >= 1) || !(ry >= 1)) return;
    float rmin = rx < ry ? rx : ry, soft = 0.2f * rmin;
    if (soft < 2) soft = 2;
    int x0 = (int)floorf(cx - rx - soft), y0 = (int)floorf(cy - ry - soft), x1 = (int)ceilf(cx + rx + soft) + 1, y1 = (int)ceilf(cy + ry + soft) + 1;
    x0 = CLAMP(x0, 0, w); y0 = CLAMP(y0, 0, h); x1 = CLAMP(x1, 0, w); y1 = CLAMP(y1, 0, h);
    int bw = x1 - x0, bh = y1 - y0;
    if (bw <= 0 || bh <= 0) return;
    uint8_t *t = malloc((size_t)bw * bh * 4);
    if (!t) return;
    for (int y = 0; y < bh; y++) memcpy(t + (size_t)y * bw * 4, px + ((size_t)(y + y0) * w + x0) * 4, (size_t)bw * 4);
    if (mode == 1) {
        int block = (int)(amount + 0.5f); if (block < 2) block = 2;
        uint32_t s = seed ? seed : 0x9e3779b9u;
        s ^= s << 13; s ^= s >> 17; s ^= s << 5; int ox = (int)(s % (uint32_t)block);
        s ^= s << 13; s ^= s >> 17; s ^= s << 5; int oy = (int)(s % (uint32_t)block);
        p_mosaic_rect(t, bw, bh, 0, 0, bw, bh, block, ox, oy, 12, s);
    } else if (mode == 2) {
        for (size_t i = 0; i < (size_t)bw * bh; i++) memcpy(t + i * 4, &rgba, 4);
    } else {
        float sigma = amount < 1 ? 1 : amount;
        p_blur(t, bw, bh, sigma); p_blur(t, bw, bh, sigma);
    }
    for (int y = y0; y < y1; y++) for (int x = x0; x < x1; x++) {
        float dx = (x + 0.5f - cx) / rx, dy = (y + 0.5f - cy) / ry, r = sqrtf(dx * dx + dy * dy);
        float a = r <= 1 ? 1 : 1 - (r - 1) * rmin / soft;
        if (a <= 0) continue;
        uint8_t *p = px + ((size_t)y * w + x) * 4; const uint8_t *q = t + ((size_t)(y - y0) * bw + (x - x0)) * 4;
        if (a >= 1) { p[0] = q[0]; p[1] = q[1]; p[2] = q[2]; }
        else for (int c = 0; c < 3; c++) p[c] = (uint8_t)(p[c] + (q[c] - p[c]) * a + 0.5f);
    }
    free(t);
}

/* ---------------------------------------------------------------- slides in a video (Lecture Video → Slides, potentials #85)
   A frame's signature: the frame (RGBA, w × h) cut into cells of `cell` px; each cell's mean luma and its detail — the mean step of the
   luma between neighbouring pixels inside the cell, across and down (|dx| + |dy| over the cell's 2·cell·(cell − 1) steps, ×2), clamped
   to 255 — as bytes (gw × gh of each, row by row; a partial last row or column of cells is left out). A slide's text changes both; a video's noise moves them by a few levels. */
API void p_slide_sig(const uint8_t *px, int w, int h, int cell, uint8_t *luma, uint8_t *detail) {
    if (cell < 2 || w < cell || h < cell) return;
    int gw = w / cell, gh = h / cell;
    float *L = malloc(sizeof(float) * (size_t)w * h);
    if (!L) return;
    for (size_t i = 0; i < (size_t)w * h; i++) L[i] = 0.299f * px[i * 4] + 0.587f * px[i * 4 + 1] + 0.114f * px[i * 4 + 2];
    for (int gy = 0; gy < gh; gy++) for (int gx = 0; gx < gw; gx++) {
        double s = 0, d = 0;
        int ye = (gy + 1) * cell, xe = (gx + 1) * cell;
        for (int y = gy * cell; y < ye; y++) {
            const float *r = L + (size_t)y * w;
            for (int x = gx * cell; x < xe; x++) {
                s += r[x];
                /* steps inside the cell only: a neighbour's picture (a speaker beside the slide) must not move this cell's detail */
                if (x + 1 < xe) d += fabsf(r[x + 1] - r[x]);
                if (y + 1 < ye) d += fabsf(r[x + w] - r[x]);
            }
        }
        double n = (double)cell * cell, m = s / n, dd = d / (cell * (cell - 1));
        luma[gy * gw + gx] = (uint8_t)(m + 0.5);
        detail[gy * gw + gx] = (uint8_t)(dd > 255 ? 255 : dd + 0.5);
    }
    free(L);
}

/* A cell of two looks (luma la, detail da → lb, db) changed: its luma moved by more than tl or its detail by more than td. */
static inline int sl_changed(int la, int da, int lb, int db, int tl, int td) {
    int dl = lb - la, dd = db - da;
    return (dl < 0 ? -dl : dl) > tl || (dd < 0 ? -dd : dd) > td;
}

/* Two looks (signatures, or a slide's median look) compared cell by cell, the cells where skip[c] is set left out (skip may be 0):
   out[0] the cells that changed; out[1] of those, the ones that gained detail where a had next to none (≤ td → above 2 td: a build's
   new line on the slide's plain ground); out[2] the ones that lost it the same way; out[3] the cells compared. Returns out[0]. */
API int p_slide_cmp(const uint8_t *la, const uint8_t *da, const uint8_t *lb, const uint8_t *db, const uint8_t *skip, int n, int tl, int td,
                    int32_t *out) {
    int changed = 0, gained = 0, lost = 0, seen = 0;
    for (int c = 0; c < n; c++) {
        if (skip && skip[c]) continue;
        seen++;
        if (!sl_changed(la[c], da[c], lb[c], db[c], tl, td)) continue;
        changed++;
        if (da[c] <= td && db[c] > 2 * td) gained++;
        else if (db[c] <= td && da[c] > 2 * td) lost++;
    }
    if (out) { out[0] = changed; out[1] = gained; out[2] = lost; out[3] = seen; }
    return changed;
}

/* A video's samples one after another — k signatures, sample-major (L, D: k × n bytes): for each pair running (j − 1, j) the cells
   outside skip that changed, out[j] (out[0] = 0); and for every cell, skip or not, all[c] += the pairs it changed in and run[c] += the
   pairs it changed in right after changing in the pair before (a speaker's picture changes again and again; a slide's cell once, where
   the slide changes — twice running only in a fade). all and run may be 0. */
API void p_slide_pairs(const uint8_t *L, const uint8_t *D, int k, int n, const uint8_t *skip, int tl, int td, int32_t *out, int32_t *all,
                       int32_t *run) {
    if (out && k > 0) out[0] = 0;
    uint8_t *prev = calloc(n > 0 ? n : 1, 1);
    if (!prev) return;
    for (int j = 1; j < k; j++) {
        const uint8_t *la = L + (size_t)(j - 1) * n, *da = D + (size_t)(j - 1) * n, *lb = L + (size_t)j * n, *db = D + (size_t)j * n;
        int changed = 0;
        for (int c = 0; c < n; c++) {
            int ch = sl_changed(la[c], da[c], lb[c], db[c], tl, td);
            if (ch) {
                if (all) all[c]++;
                if (run && prev[c]) run[c]++;
                if (!(skip && skip[c])) changed++;
            }
            prev[c] = (uint8_t)ch;
        }
        if (out) out[j] = changed;
    }
    free(prev);
}

/* Each of k signatures (L, D: k × n bytes) against one look (rl, rd): the cells outside skip that differ, out[j]. */
API void p_slide_dist(const uint8_t *L, const uint8_t *D, int k, int n, const uint8_t *rl, const uint8_t *rd, const uint8_t *skip, int tl,
                      int td, int32_t *out) {
    for (int j = 0; j < k; j++) {
        const uint8_t *la = L + (size_t)j * n, *da = D + (size_t)j * n;
        int changed = 0;
        for (int c = 0; c < n; c++) if (!(skip && skip[c]) && sl_changed(la[c], da[c], rl[c], rd[c], tl, td)) changed++;
        out[j] = changed;
    }
}

/* The need-th smallest of k signatures' bytes, cell by cell (sigs: k × n bytes, sample-major; need 1 … k): need = (k + 1) / 2 is the
   median — a slide's look without what passed over it now and then (a pointer, a notification) —, need = k the largest. */
API void p_slide_rank(const uint8_t *sigs, int k, int n, int need, uint8_t *out) {
    if (k <= 0) return;
    if (need < 1) need = 1;
    if (need > k) need = k;
    int hist[256];
    for (int c = 0; c < n; c++) {
        memset(hist, 0, sizeof hist);
        for (int j = 0; j < k; j++) hist[sigs[(size_t)j * n + c]]++;
        int acc = 0, v = 0;
        for (; v < 255; v++) { acc += hist[v]; if (acc >= need) break; }
        out[c] = (uint8_t)v;
    }
}

/* The cells that change on their own all through a video — a speaker's picture, a camera, a video playing beside the slides — from
   p_slide_pairs's counts over P pairs (all, run): changed in more than half of them, or again right after changing in at least
   max(3, 5 % of them). out[c] = 1 for those; then 2 for the cells round them (one cell: what the picture's edge reaches into) and for the
   rest of the box of each piece of them that fills at least half of its box (a speaker's picture is a rectangle, and its plain wall
   changes little). Returns the cells marked. */
API int p_slide_moving(const int32_t *all, const int32_t *run, int gw, int gh, int P, uint8_t *out) {
    int n = gw * gh, marked = 0;
    memset(out, 0, (size_t)n);
    if (P < 2) return 0;
    int need = P / 20; if (need < 3) need = 3;
    for (int c = 0; c < n; c++) if (all[c] * 2 > P || run[c] >= need) out[c] = 1;
    /* the box of each piece (8-connected) of core cells: filled when the piece fills half of it */
    int *lab = calloc(n, sizeof(int)), *stack = malloc(sizeof(int) * (size_t)n);
    if (!lab || !stack) { free(lab); free(stack); goto ring; }
    int next = 0;
    for (int c0 = 0; c0 < n; c0++) {
        if (out[c0] != 1 || lab[c0]) continue;
        int sp = 0, cnt = 0, x0 = gw, y0 = gh, x1 = -1, y1 = -1;
        lab[c0] = ++next; stack[sp++] = c0;
        while (sp) {
            int c = stack[--sp], x = c % gw, y = c / gw;
            cnt++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
            for (int dy = -1; dy <= 1; dy++) for (int dx = -1; dx <= 1; dx++) {
                int nx = x + dx, ny = y + dy;
                if (nx < 0 || ny < 0 || nx >= gw || ny >= gh) continue;
                int q = ny * gw + nx;
                if (out[q] == 1 && !lab[q]) { lab[q] = next; stack[sp++] = q; }
            }
        }
        int box = (x1 - x0 + 1) * (y1 - y0 + 1);
        if (cnt >= 4 && cnt * 2 >= box)
            for (int y = y0; y <= y1; y++) for (int x = x0; x <= x1; x++) if (!out[y * gw + x]) out[y * gw + x] = 3;
    }
    free(lab); free(stack);
ring:
    for (int c = 0; c < n; c++) if (out[c] == 3) out[c] = 1;
    for (int y = 0; y < gh; y++) for (int x = 0; x < gw; x++) {
        if (out[y * gw + x]) continue;
        for (int dy = -1; dy <= 1 && !out[y * gw + x]; dy++) for (int dx = -1; dx <= 1; dx++) {
            int nx = x + dx, ny = y + dy;
            if (nx >= 0 && ny >= 0 && nx < gw && ny < gh && out[ny * gw + nx] == 1) { out[y * gw + x] = 2; break; }
        }
    }
    for (int c = 0; c < n; c++) if (out[c]) marked++;
    return marked;
}

/* Where the slides are, in cells (out: x0, y0, x1, y1 — x1, y1 exclusive): the frame without the rows and columns at its edges that are
   dark and flat in every sample (black bars: maxL ≤ 24, maxD ≤ 6 — the samples' largest luma and detail) and without a band of moving
   cells along a side (a speaker beside the slides: an edge row or column, within what is left, at least 80 % of whose cells are moving —
   moving[c] = 1, not the ring round them). Returns 0 when nothing is left. */
API int p_slide_area(const uint8_t *maxL, const uint8_t *maxD, const uint8_t *moving, int gw, int gh, int32_t *out) {
    int x0 = 0, y0 = 0, x1 = gw, y1 = gh;
    for (int changed = 1; changed && x0 < x1 && y0 < y1;) {
        changed = 0;
        /* the four edges, as long as each is dark or moving */
        for (int side = 0; side < 4 && x0 < x1 && y0 < y1; side++) {
            for (;;) {
                if (x0 >= x1 || y0 >= y1) break;
                int dark = 1, mv = 0, len = 0;
                if (side < 2) {                            /* a row: the top (0) or the bottom (1) */
                    int y = side == 0 ? y0 : y1 - 1;
                    for (int x = x0; x < x1; x++) { int c = y * gw + x; len++; if (maxL[c] > 24 || maxD[c] > 6) dark = 0; if (moving[c] == 1) mv++; }
                } else {                                   /* a column: the left (2) or the right (3) */
                    int x = side == 2 ? x0 : x1 - 1;
                    for (int y = y0; y < y1; y++) { int c = y * gw + x; len++; if (maxL[c] > 24 || maxD[c] > 6) dark = 0; if (moving[c] == 1) mv++; }
                }
                if (!dark && mv * 5 < len * 4) break;
                if (side == 0) y0++; else if (side == 1) y1--; else if (side == 2) x0++; else x1--;
                changed = 1;
            }
        }
    }
    out[0] = x0; out[1] = y0; out[2] = x1; out[3] = y1;
    return x0 < x1 && y0 < y1;
}

/* A rectangle of a picture (RGBA, w × h) shrunk past the dark rows and columns at its edges, each edge by at most `limit` px — what is
   left of black bars inside a cell of the grid, read at full size: a row (column) is dark when no pixel of it, within the rectangle, has
   a channel above th. out: x0, y0, x1, y1. */
API void p_trim_dark(const uint8_t *px, int w, int h, int x0, int y0, int x1, int y1, int limit, int th, int32_t *out) {
    x0 = CLAMP(x0, 0, w); x1 = CLAMP(x1, 0, w); y0 = CLAMP(y0, 0, h); y1 = CLAMP(y1, 0, h);
#define DARKPX(x, y) (px[((size_t)(y) * w + (x)) * 4] <= th && px[((size_t)(y) * w + (x)) * 4 + 1] <= th && px[((size_t)(y) * w + (x)) * 4 + 2] <= th)
    for (int k = 0; k < limit && y1 - y0 > 2; k++) { int d = 1; for (int x = x0; x < x1 && d; x++) d = DARKPX(x, y0); if (!d) break; y0++; }
    for (int k = 0; k < limit && y1 - y0 > 2; k++) { int d = 1; for (int x = x0; x < x1 && d; x++) d = DARKPX(x, y1 - 1); if (!d) break; y1--; }
    for (int k = 0; k < limit && x1 - x0 > 2; k++) { int d = 1; for (int y = y0; y < y1 && d; y++) d = DARKPX(x0, y); if (!d) break; x0++; }
    for (int k = 0; k < limit && x1 - x0 > 2; k++) { int d = 1; for (int y = y0; y < y1 && d; y++) d = DARKPX(x1 - 1, y); if (!d) break; x1--; }
#undef DARKPX
    out[0] = x0; out[1] = y0; out[2] = x1; out[3] = y1;
}
