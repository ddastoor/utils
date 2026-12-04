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
