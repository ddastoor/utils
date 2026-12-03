/* PDF → EPUB: a formula's picture (to-do #42l). A formula is drawn with room round it (a wide accent over its letter, a tall
 * bracket reach beyond MuPDF's boxes), and the ink in that room that is not the formula's — the lines above and below, the
 * words beside it — is whitened. Which ink is the formula's the page's text decides (src/lib/pdf2epub.ts); the pixel work is
 * here: the dark pixels' 8-connected components of the drawing (p_fpic_label), then the picture of the components kept,
 * with the soft edge round them (p_fpic_out). The labels stay between the two calls (one formula at a time).
 * Included at the end of imgproc.c. */

static int32_t *fp_lab = 0, *fp_stack = 0;
static size_t fp_cap = 0;
static int fp_w = 0, fp_h = 0;

static int fp_need(size_t n) {
    if (n <= fp_cap) return 1;
    free(fp_lab); free(fp_stack);
    fp_lab = malloc(n * sizeof(int32_t)); fp_stack = malloc(n * sizeof(int32_t));
    if (!fp_lab || !fp_stack) { free(fp_lab); free(fp_stack); fp_lab = fp_stack = 0; fp_cap = 0; return 0; }
    fp_cap = n;
    return 1;
}

/* px: w × h pixels of nc components (red, green, blue first), rows st bytes apart; a pixel is dark where r + g + b < thr.
 * Each component's box (x0, y0, x1, y1, inclusive) goes to boxes, four ints a component, in the order a scan row by row
 * meets them. Returns their count; -1 where there are more than max, or no memory. */
API int p_fpic_label(const uint8_t *px, int w, int h, int st, int nc, int thr, int32_t *boxes, int max) {
    if (w <= 0 || h <= 0 || nc < 3) return -1;
    size_t n = (size_t)w * h;
    if (!fp_need(n)) return -1;
    fp_w = w; fp_h = h;
    int32_t *lab = fp_lab, *stack = fp_stack;
    /* -1: light; -2: dark, not yet labelled; 0 …: the component */
    for (int y = 0; y < h; y++) {
        const uint8_t *p = px + (size_t)y * st;
        int32_t *L = lab + (size_t)y * w;
        for (int x = 0; x < w; x++, p += nc) L[x] = (int)p[0] + p[1] + p[2] < thr ? -2 : -1;
    }
    int k = 0;
    for (size_t i0 = 0; i0 < n; i0++) {
        if (lab[i0] != -2) continue;
        if (k >= max) return -1;
        int x0 = w, y0 = h, x1 = -1, y1 = -1;
        size_t sp = 0;
        lab[i0] = k; stack[sp++] = (int32_t)i0;
        while (sp) {
            int32_t i = stack[--sp];
            int y = i / w, x = i - y * w;
            if (x < x0) x0 = x;
            if (x > x1) x1 = x;
            if (y < y0) y0 = y;
            if (y > y1) y1 = y;
            int xa = x > 0 ? -1 : 0, xb = x < w - 1 ? 1 : 0, ya = y > 0 ? -1 : 0, yb = y < h - 1 ? 1 : 0;
            for (int dy = ya; dy <= yb; dy++) {
                int32_t j = i + dy * w + xa;
                for (int dx = xa; dx <= xb; dx++, j++) if (lab[j] == -2) { lab[j] = k; stack[sp++] = j; }
            }
        }
        boxes[4 * k] = x0; boxes[4 * k + 1] = y0; boxes[4 * k + 2] = x1; boxes[4 * k + 3] = y1;
        k++;
    }
    return k;
}

/* The picture of the components keep[k] marks (the labels of the last p_fpic_label, on the same pixels): inside the box
 * [qx0, qx1) × [qy0, qy1), which holds every kept pixel, a pixel is the drawing's own where it lies within 2 px (each way)
 * of a kept component's pixel and belongs to no component that is not kept — the soft edge of the formula's ink stays, the
 * faint edges of what is whitened go too; every other pixel white. out: RGBA, (qx1 − qx0) × (qy1 − qy0). Returns 0, or -1
 * without memory. */
API int p_fpic_out(const uint8_t *px, int st, int nc, const uint8_t *keep, int qx0, int qy0, int qx1, int qy1, uint8_t *out) {
    int w = fp_w, h = fp_h;
    if (qx0 < 0) qx0 = 0;
    if (qy0 < 0) qy0 = 0;
    if (qx1 > w) qx1 = w;
    if (qy1 > h) qy1 = h;
    int ow = qx1 - qx0, oh = qy1 - qy0;
    if (ow <= 0 || oh <= 0) return 0;
    const int32_t *lab = fp_lab;
    uint8_t *mine = calloc((size_t)ow * oh, 1);
    if (!mine) return -1;
    for (int y = qy0; y < qy1; y++) for (int x = qx0; x < qx1; x++) {
        int32_t lb = lab[(size_t)y * w + x];
        if (lb < 0 || !keep[lb]) continue;
        int ya = y - 2 < qy0 ? qy0 : y - 2, yb = y + 2 >= qy1 ? qy1 - 1 : y + 2, xa = x - 2 < qx0 ? qx0 : x - 2, xb = x + 2 >= qx1 ? qx1 - 1 : x + 2;
        for (int yy = ya; yy <= yb; yy++) {
            const int32_t *L = lab + (size_t)yy * w;
            uint8_t *M = mine + (size_t)(yy - qy0) * ow - qx0;
            for (int xx = xa; xx <= xb; xx++) { int32_t lj = L[xx]; if (lj < 0 || keep[lj]) M[xx] = 1; }
        }
    }
    for (int y = 0; y < oh; y++) {
        const uint8_t *p = px + (size_t)(y + qy0) * st + (size_t)qx0 * nc, *m = mine + (size_t)y * ow;
        uint8_t *o = out + (size_t)y * ow * 4;
        for (int x = 0; x < ow; x++, p += nc, o += 4) {
            if (m[x]) { o[0] = p[0]; o[1] = p[1]; o[2] = p[2]; } else o[0] = o[1] = o[2] = 255;
            o[3] = 255;
        }
    }
    free(mine);
    return 0;
}
