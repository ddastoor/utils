/* Recursive XY-cut for PDF → EPUB reading order (own C, part of textcore.wasm).
 * boxes: n × [x0, y0, x1, y1] (points, y down). A region is split at its vertical whitespace gaps (≥ gx) when any
 * exist — columns first, so text flows down a whole column before the next — otherwise in two at its widest horizontal
 * gap (≥ gy), recursively. The first vertical split of a region outside any column that gives at least two real columns
 * numbers those as columns 1, 2, … — a part is a real column when it holds at least three boxes and is at least `minh`
 * high (a margin note, a stamp or a row of table cells is not; minh 0 = every part counts); deeper vertical splits
 * (tables, side-by-side figures inside a column) keep the column number.
 * Parts (the owner's rule for PDF → EPUB, 21 Nov 2026: what stands side by side is read one after another, each piece
 * marked "Page N, part K"): the first vertical split of a region outside any part that has at least two sides that
 * count — a real column, or a side holding a heavy box (`heavy[i]` ≠ 0: a figure or a table) — gives every side a part
 * number of its own, 1, 2, … in reading order; a side that does not count (a margin note) joins the part that follows
 * it (or, at the right end, the one before). What lies outside every part is 0 (the full-width flow above, between
 * and below). heavy may be NULL.
 * out_order: n box indices in reading order; out_col: column per output position (0 = full width); out_part: part per
 * output position (0 = outside the parts; out_part may be NULL). Returns n.
 * A head over the columns (hd > 0): where a region splits into two real columns or more and the boxes at the top of one
 * of them end at least `hd` above the top of every other column, with a gap of at least gy under them across the whole
 * region (an epigraph or a quotation set above the start of the right-hand column), the region is cut across that gap
 * first: the head is read before the columns — read inside the right-hand column it cut a sentence that runs on there
 * from the left-hand one (test_2, 21 Nov 2026).
 * A line across the gutter at the top or the foot of the columns (span ≠ 0): where a region has neither a gutter nor a gap of
 * gy, the fewest boxes at its top (or its foot) that lie wholly above (below) the others are cut off when the rest splits at a
 * gutter into two real columns or more — a line of keywords under an abstract, set right above the start of the right-hand
 * column, ran across the gutter and touched that column: no gutter, no gap, and the two columns were read across, a line of
 * each in turn (arXiv 2612.04070, p. 1). At most a quarter of the region's boxes; a gap of at least −0.5; columns of about one
 * width (the narrowest at least 0.6 of the widest — a table's are not: has_columns).
 * Two blocks of columns one above the other (span ≠ 0): columns that end together over a gap across the whole region of three
 * line heights and more, and start together under it, are cut across that gap before the gutter — a body's balanced columns,
 * then the bibliography's (band_cut; arXiv 2612.01509, p. 5). A block is read in rows, each left to right (put_rows).
 * Parts one under another (span ≠ 0): where a part of a vertical split lies wholly above or below all the others, the region
 * is no set of columns — it is cut across, top to bottom (stacked_part: "and" under a display, at the left margin). */
#include <stdint.h>
#include <stdlib.h>
#define API __attribute__((visibility("default")))

typedef struct { float x0, y0, x1, y1; } Box;
static const Box *B;
static int by_x(const void *a, const void *b) { float d = B[*(const int *)a].x0 - B[*(const int *)b].x0; return d < 0 ? -1 : d > 0; }
static int by_y(const void *a, const void *b) {
    const Box *p = &B[*(const int *)a], *q = &B[*(const int *)b];
    float d = p->y0 - q->y0; if (d < -0.5f || d > 0.5f) return d < 0 ? -1 : 1;
    return p->x0 < q->x0 ? -1 : p->x0 > q->x0;
}

static int *g_order, *g_col, *g_part, g_k, g_parts;
static const int32_t *g_heavy;
static float g_minh, g_hd;
static int g_span;
/* a part of a vertical split that reads as a column of its own */
static int real_column(const int *idx, int n) {
    if (g_minh <= 0) return 1;
    if (n < 3) return 0;
    float y0 = B[idx[0]].y0, y1 = B[idx[0]].y1;
    for (int i = 1; i < n; i++) { if (B[idx[i]].y0 < y0) y0 = B[idx[i]].y0; if (B[idx[i]].y1 > y1) y1 = B[idx[i]].y1; }
    return y1 - y0 >= g_minh;
}
/* a side of a vertical split that counts as a part: a real column, or one that holds a heavy box (a figure, a table) */
static int real_part(const int *idx, int n) {
    if (real_column(idx, n)) return 1;
    if (g_heavy) for (int i = 0; i < n; i++) if (g_heavy[idx[i]]) return 1;
    return 0;
}
/* whether boxes split at a vertical gap of at least gx into two real columns or more of about one width (idx stays as it was):
   text columns are set to one width — the columns of a table are not (its turns, its actions and its observations side by
   side, 69, 178 and 170 pt wide: read as three parts, a row's action and its observation stood pages apart — arXiv
   2612.04093, p. 56) */
static int has_columns(const int *idx, int n, float gx) {
    if (n < 6) return 0;
    int *s = malloc(sizeof(int) * n), real = 0, start = 0;
    float wmin = 1e30f, wmax = 0, lo = 0;
    for (int i = 0; i < n; i++) s[i] = idx[i];
    qsort(s, n, sizeof(int), by_x);
    float maxx = B[s[0]].x1; lo = B[s[0]].x0;
    for (int i = 1; i <= n; i++) {
        if (i == n || B[s[i]].x0 - maxx >= gx) {
            if (real_column(s + start, i - start)) { real++; float w = maxx - lo; if (w < wmin) wmin = w; if (w > wmax) wmax = w; }
            start = i; if (i < n) lo = B[s[i]].x0;
        }
        if (i < n && B[s[i]].x1 > maxx) maxx = B[s[i]].x1;
    }
    free(s);
    return real >= 2 && wmin >= 0.6f * wmax;
}
/* the real columns of boxes split at vertical gaps of at least gx: their lowest bottom − highest bottom (ends) or their lowest top −
   highest top (starts); -1 without two real columns */
static float column_spread(const int *idx, int n, float gx, int ends) {
    int *s = malloc(sizeof(int) * n), start = 0, real = 0;
    for (int i = 0; i < n; i++) s[i] = idx[i];
    qsort(s, n, sizeof(int), by_x);
    float maxx = B[s[0]].x1, lo = 1e30f, hi = -1e30f;
    for (int i = 1; i <= n; i++) {
        if (i == n || B[s[i]].x0 - maxx >= gx) {
            if (real_column(s + start, i - start)) {
                float e = ends ? -1e30f : 1e30f;
                for (int k = start; k < i; k++) { float v = ends ? B[s[k]].y1 : B[s[k]].y0; if (ends ? v > e : v < e) e = v; }
                real++; if (e < lo) lo = e; if (e > hi) hi = e;
            }
            start = i;
        }
        if (i < n && B[s[i]].x1 > maxx) maxx = B[s[i]].x1;
    }
    free(s);
    return real >= 2 ? hi - lo : -1;
}
/* two blocks of columns one above the other (span ≠ 0): columns that end together over a gap across the whole region of at least
   three line heights, and columns that start together under it — REVTeX balances the body's columns before the bibliography, set
   in two columns of its own: the body is read first, both its columns, then the references. Cut down the gutter first, the left
   column's body was followed by the left column's references, then the right column's body (arXiv 2612.01509, p. 5). In a
   column's flow two gaps that wide at one height, with every column ending above them and starting below them within a line,
   do not happen by chance. Returns the index in the y-sorted copy `s` where the lower block starts, or -1. */
static int band_cut(int *s, int n, float gx, float gy) {
    if (n < 12) return -1;
    qsort(s, n, sizeof(int), by_y);
    float *hs = malloc(sizeof(float) * n);
    for (int i = 0; i < n; i++) hs[i] = B[s[i]].y1 - B[s[i]].y0;
    for (int i = 1; i < n; i++) { float v = hs[i]; int k = i - 1; while (k >= 0 && hs[k] > v) { hs[k + 1] = hs[k]; k--; } hs[k + 1] = v; }
    float mh = hs[n / 2], maxy = B[s[0]].y1;
    free(hs);
    int at = -1;
    for (int i = 1; i < n; i++) {
        float g = B[s[i]].y0 - maxy;
        if (g >= gy && g >= 3 * mh && i >= 6 && n - i >= 6 && has_columns(s, i, gx) && has_columns(s + i, n - i, gx)) {
            float e = column_spread(s, i, gx, 1), b = column_spread(s + i, n - i, gx, 0);
            if (e >= 0 && e <= 1.5f * mh && b >= 0 && b <= 1.5f * mh) { at = i; break; }
        }
        if (B[s[i]].y1 > maxy) maxy = B[s[i]].y1;
    }
    return at;
}
static void put(int i, int col, int part) { g_order[g_k] = i; g_col[g_k] = col; if (g_part) g_part[g_k] = part; g_k++; }
/* a block top to bottom (idx sorted by by_y): in rows, each read left to right — a row is the boxes whose tops lie within 0.3 of
   the smaller of their height and its first box's below that box's top (at least 0.5 pt): the two halves of a sentence's line and the formula set
   between them stand on one baseline with tops 0.5 pt apart ("we obtain" and ". Hence, …" round a fraction — the formula came
   first, the sentence's start after it: arXiv 2612.03523, p. 8) */
static void put_rows(int *idx, int n, int col, int part) {
    for (int i = 0; i < n;) {
        /* a box joins the row when its top is within 0.3 of the smaller of its height and the row's first box's: a tall box
           first (a figure 49 pt high beside a paragraph) made a tolerance of 15 pt, and two lines of text 12 pt apart became one
           row, read left to right — the second line, set further left, first (arXiv 2611.41829, p. 2) */
        float y0 = B[idx[i]].y0, h0 = B[idx[i]].y1 - y0;
        int j = i + 1;
        for (; j < n; j++) {
            float h = B[idx[j]].y1 - B[idx[j]].y0, tol = 0.3f * (h < h0 ? h : h0);
            if (tol < 0.5f) tol = 0.5f;
            if (B[idx[j]].y0 - y0 > tol) break;
        }
        if (j - i > 1) qsort(idx + i, j - i, sizeof(int), by_x);
        for (int k = i; k < j; k++) put(idx[k], col, part);
        i = j;
    }
}
/* a part of a vertical split (idx[at[p]] … idx[at[p + 1] − 1]) whose boxes lie wholly above or wholly below every box of the
   other parts: the parts stand one under another, not side by side */
static int stacked_part(const int *idx, int n, const int *at, int np) {
    for (int p = 0; p < np; p++) {
        float py0 = 1e30f, py1 = -1e30f, oy0 = 1e30f, oy1 = -1e30f;
        for (int i = 0; i < n; i++) {
            const Box *b = &B[idx[i]];
            if (i >= at[p] && i < at[p + 1]) { if (b->y0 < py0) py0 = b->y0; if (b->y1 > py1) py1 = b->y1; }
            else { if (b->y0 < oy0) oy0 = b->y0; if (b->y1 > oy1) oy1 = b->y1; }
        }
        if (oy1 >= oy0 && (py0 >= oy1 - 0.5f || py1 <= oy0 + 0.5f)) return 1;
    }
    return 0;
}
static void cut(int *idx, int n, float gx, float gy, int col, int part, int depth) {
    if (n <= 0) return;
    if (n == 1 || depth > 4000) { qsort(idx, n, sizeof(int), by_y); put_rows(idx, n, col, part); return; }
    /* vertical gaps: sweep in x */
    qsort(idx, n, sizeof(int), by_x);
    float maxx = B[idx[0]].x1; int nv = 0;
    for (int i = 1; i < n; i++) { if (B[idx[i]].x0 - maxx >= gx) nv++; if (B[idx[i]].x1 > maxx) maxx = B[idx[i]].x1; }
    if (nv && g_span && !col && !part) {
        /* two blocks of columns one above the other (see band_cut) */
        int *s = malloc(sizeof(int) * n);
        for (int i = 0; i < n; i++) s[i] = idx[i];
        int at = band_cut(s, n, gx, gy);
        if (at > 0) {
            cut(s, at, gx, gy, col, part, depth + 1);
            cut(s + at, n - at, gx, gy, col, part, depth + 1);
            free(s);
            return;
        }
        free(s);
    }
    if (nv) {
        /* the parts, left to right: [start, end) of idx */
        int *at = malloc(sizeof(int) * (nv + 2)), np = 0; at[np++] = 0; maxx = B[idx[0]].x1;
        for (int i = 1; i < n; i++) { if (B[idx[i]].x0 - maxx >= gx) at[np++] = i; if (B[idx[i]].x1 > maxx) maxx = B[idx[i]].x1; }
        at[np] = n;
        /* a part wholly above or below all the others is no column beside them (span ≠ 0: PDF → EPUB): an "and" under a display
           — TeX's \\intertext at the left margin, the display's rows starting further in — was read before the display it
           follows (the NLS paper, p. 20, once the integrals' lower limits ℝ had a text line's depth and the room under them was
           2 pt). Such a region is cut across, top to bottom (see stacked_part) */
        if (g_span && stacked_part(idx, n, at, np)) { free(at); goto across; }
        /* a head over the columns (see the top): only between real columns — a margin note's side is no column */
        if (g_hd > 0) {
            int nreal = 0; float top_hi = -1e30f;
            for (int p = 0; p < np; p++) {
                if (!real_column(idx + at[p], at[p + 1] - at[p])) continue;
                nreal++; float t = 1e30f;
                for (int i = at[p]; i < at[p + 1]; i++) if (B[idx[i]].y0 < t) t = B[idx[i]].y0;
                if (t > top_hi) top_hi = t;
            }
            int nh = 0; float hb = -1e30f, rt = 1e30f;
            if (nreal >= 2) for (int i = 0; i < n; i++) { const Box *b = &B[idx[i]]; if (b->y1 <= top_hi - g_hd) { nh++; if (b->y1 > hb) hb = b->y1; } else if (b->y0 < rt) rt = b->y0; }
            if (nh > 0 && nh < n && nh <= n / 4 + 1 && rt - hb >= gy) {
                int *head = malloc(sizeof(int) * nh), *rest = malloc(sizeof(int) * (n - nh)), a = 0, r = 0;
                for (int i = 0; i < n; i++) { if (B[idx[i]].y1 <= top_hi - g_hd) head[a++] = idx[i]; else rest[r++] = idx[i]; }
                free(at);
                cut(head, nh, gx, gy, col, part, depth + 1);
                cut(rest, n - nh, gx, gy, col, part, depth + 1);
                free(head); free(rest);
                return;
            }
        }
        /* outside any column: number the real columns 1, 2, … when there are at least two of them; the other parts
           (a margin note beside the columns) and a split without two real columns stay outside (0), and a split
           further down may still find the columns */
        int real = 0, *num = calloc(np, sizeof(int)), *prt = calloc(np, sizeof(int));
        if (!col) { for (int p = 0; p < np; p++) if (real_column(idx + at[p], at[p + 1] - at[p])) num[p] = ++real; if (real < 2) for (int p = 0; p < np; p++) num[p] = 0; }
        /* outside any part: every side that counts gets a part of its own when two sides count; the others join the
           part after them (the last ones the part before) */
        if (!part) {
            int count = 0;
            for (int p = 0; p < np; p++) if (real_part(idx + at[p], at[p + 1] - at[p])) { prt[p] = -1; count++; }
            if (count >= 2) {
                for (int p = 0; p < np; p++) if (prt[p] == -1) prt[p] = ++g_parts;
                for (int p = np - 1, next = 0; p >= 0; p--) { if (prt[p] > 0) next = prt[p]; else prt[p] = next; }
                for (int p = 0, prev = 0; p < np; p++) { if (prt[p] > 0) prev = prt[p]; else prt[p] = prev; }
            } else for (int p = 0; p < np; p++) prt[p] = 0;
        }
        for (int p = 0; p < np; p++) cut(idx + at[p], at[p + 1] - at[p], gx, gy, col ? col : num[p], part ? part : prt[p], depth + 1);
        free(num); free(prt); free(at);
        return;
    }
    /* no column gutter: split once at the WIDEST horizontal gap (title | body | footnote), then recurse — splitting at
       every line gap would cut a two-column body into rows and interleave its columns */
across:
    qsort(idx, n, sizeof(int), by_y);
    float maxy = B[idx[0]].y1, best = gy; int at = -1;
    for (int i = 1; i < n; i++) { float g = B[idx[i]].y0 - maxy; if (g >= best) { best = g; at = i; } if (B[idx[i]].y1 > maxy) maxy = B[idx[i]].y1; }
    /* a line across the gutter at the top or the foot of the columns (see the top) */
    if (at < 0 && g_span && n >= 7) {
        float my = B[idx[0]].y1;
        for (int i = 1; i <= n / 4 + 1 && i <= n - 6; i++) {
            if (B[idx[i]].y0 - my >= -0.5f && has_columns(idx + i, n - i, gx)) { at = i; break; }
            if (B[idx[i]].y1 > my) my = B[idx[i]].y1;
        }
        if (at < 0) {
            float *pm = malloc(sizeof(float) * n);
            pm[0] = B[idx[0]].y1;
            for (int i = 1; i < n; i++) pm[i] = B[idx[i]].y1 > pm[i - 1] ? B[idx[i]].y1 : pm[i - 1];
            for (int j = n - 1; j >= n - n / 4 - 1 && j >= 6; j--)
                if (B[idx[j]].y0 - pm[j - 1] >= -0.5f && has_columns(idx, j, gx)) { at = j; break; }
            free(pm);
        }
    }
    if (at < 0) { put_rows(idx, n, col, part); return; } /* one block: top-to-bottom, row by row */
    int *rest = malloc(sizeof(int) * (n - at));
    for (int i = at; i < n; i++) rest[i - at] = idx[i];   /* the first part's recursion re-sorts idx[0..at) in place */
    cut(idx, at, gx, gy, col, part, depth + 1);
    cut(rest, n - at, gx, gy, col, part, depth + 1);
    free(rest);
}

API int t_xycut(const float *boxes, const int32_t *heavy, int n, float gx, float gy, float minh, float hd, int32_t span, int32_t *out_order, int32_t *out_col, int32_t *out_part) {
    if (n <= 0) return 0;
    B = (const Box *)boxes; g_heavy = heavy; g_order = out_order; g_col = out_col; g_part = out_part; g_k = 0; g_parts = 0; g_minh = minh; g_hd = hd; g_span = span;
    int *idx = malloc(sizeof(int) * n);
    for (int i = 0; i < n; i++) idx[i] = i;
    cut(idx, n, gx, gy, 0, 0, 0);
    free(idx);
    return g_k;
}
