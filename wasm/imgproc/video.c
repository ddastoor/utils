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
