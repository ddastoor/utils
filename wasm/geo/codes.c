/* codes.c — DIGIPIN and Plus Codes for the DIGIPIN & Plus Codes tab (part of geo.wasm).
 *
 * DIGIPIN: India Post's grid (github.com/INDIAPOST-gov/digipin, src/digipin.js, Apache-2.0 — "DIGIPIN Encoder and Decoder
 * Library, developed by India Post, Department of Posts"), ported line for line: the same box (2.5°–38.5° N, 63.5°–99.5° E),
 * the same 4 × 4 grid of characters, the same double arithmetic in the same order — so every code and every centre is
 * India Post's to the last bit (tests/unit/digipin.test.mjs runs the official JavaScript beside it). No fused multiply-add
 * (-ffp-contract=off; WebAssembly has none anyway).
 *
 * Plus Codes: Google's olc.c (olc/, Apache-2.0), with olc_exact.h's floor (olc/README.md). The strings go in and out through
 * g_str(), the numbers through g_box(). */
#include <math.h>
#include <string.h>
#include "olc/olc.h"
#define API __attribute__((visibility("default")))

static char str[96];
static double box[48];

API char *g_str(void) { return str; }
API double *g_box(void) { return box; }

/* ------------------------------------------------------------------------------------------------ DIGIPIN */
static const char GRID[4][4] = {
    {'F', 'C', '9', '8'},
    {'J', '3', '2', '7'},
    {'K', '4', '5', '6'},
    {'L', 'M', 'P', 'T'},
};
#define DP_MIN_LAT 2.5
#define DP_MAX_LAT 38.5
#define DP_MIN_LON 63.5
#define DP_MAX_LON 99.5

/* The DIGIPIN of a point, in str: 10, or 0 when the point is outside DIGIPIN's box (or not a number). */
API int g_dp_encode(double lat, double lon) {
    if (!(lat >= DP_MIN_LAT && lat <= DP_MAX_LAT) || !(lon >= DP_MIN_LON && lon <= DP_MAX_LON)) return 0;
    double minLat = DP_MIN_LAT, maxLat = DP_MAX_LAT, minLon = DP_MIN_LON, maxLon = DP_MAX_LON;
    for (int level = 0; level < 10; level++) {
        double latDiv = (maxLat - minLat) / 4;
        double lonDiv = (maxLon - minLon) / 4;
        /* "REVERSED row logic (to match original)" */
        double row = 3 - floor((lat - minLat) / latDiv);
        double col = floor((lon - minLon) / lonDiv);
        row = row < 0 ? 0 : row > 3 ? 3 : row;
        col = col < 0 ? 0 : col > 3 ? 3 : col;
        str[level] = GRID[(int)row][(int)col];
        /* "Update bounds (reverse logic for row)" — maxLat from the old minLat, then minLat; maxLon from the new minLon */
        maxLat = minLat + latDiv * (4 - row);
        minLat = minLat + latDiv * (3 - row);
        minLon = minLon + lonDiv * col;
        maxLon = minLon + lonDiv;
    }
    str[10] = 0;
    return 10;
}

/* The DIGIPIN in str (exactly 10 of its characters, either case) decoded as India Post decodes it: 1, and in box
 * [0..3] minLat, maxLat, minLon, maxLon of its cell, [4..5] its centre, then [6 + 4i ..] the cell after i + 1
 * characters (i = 0 … 9); 0 when it is not a DIGIPIN. */
API int g_dp_decode(void) {
    if (strlen(str) != 10) return 0;
    double minLat = DP_MIN_LAT, maxLat = DP_MAX_LAT, minLon = DP_MIN_LON, maxLon = DP_MAX_LON;
    for (int i = 0; i < 10; i++) {
        char c = str[i];
        if (c >= 'a' && c <= 'z') c -= 32;
        int ri = -1, ci = -1;
        for (int r = 0; r < 4 && ri < 0; r++)
            for (int k = 0; k < 4; k++)
                if (GRID[r][k] == c) { ri = r; ci = k; break; }
        if (ri < 0) return 0;
        double latDiv = (maxLat - minLat) / 4;
        double lonDiv = (maxLon - minLon) / 4;
        double lat1 = maxLat - latDiv * (ri + 1);
        double lat2 = maxLat - latDiv * ri;
        double lon1 = minLon + lonDiv * ci;
        double lon2 = minLon + lonDiv * (ci + 1);
        minLat = lat1; maxLat = lat2; minLon = lon1; maxLon = lon2;
        box[6 + 4 * i] = minLat; box[7 + 4 * i] = maxLat; box[8 + 4 * i] = minLon; box[9 + 4 * i] = maxLon;
    }
    box[0] = minLat; box[1] = maxLat; box[2] = minLon; box[3] = maxLon;
    box[4] = (minLat + maxLat) / 2;
    box[5] = (minLon + maxLon) / 2;
    return 1;
}

/* ------------------------------------------------------------------------------------------------ Plus Codes */
/* The integers a point is encoded from. olc.c takes the remainder of a longitude below −180° and adds 360°: a longitude of
 * exactly −540°, −900° … (a remainder of 0) comes out as 360°, one past the last column — the first longitude digit then
 * reads "W", which no code has. It is the same place as −180°, whose integer is 0 (Google's Python gives that). */
#define OLC_LON_TURN (360LL * 8192000LL)
static void olc_ints(double lat, double lon, OLC_LatLonIntegers *n) {
    OLC_LatLon l = {lat, lon};
    OLC_LocationToIntegers(&l, n);
    if (n->lon >= OLC_LON_TURN) n->lon -= OLC_LON_TURN;
}

/* The Plus Code of a point with `len` digits (2, 4, 6, 8, 10 … 15), in str; its length in characters. */
API int g_olc_encode(double lat, double lon, int len) {
    OLC_LatLonIntegers n;
    olc_ints(lat, lon, &n);
    OLC_EncodeIntegers(&n, (size_t)(len < 2 ? 2 : len), str, (int)sizeof str);
    return (int)strlen(str);
}

/* The code in str decoded: its digits, and in box [0..5] the cell's south, west, north, east and its centre; 0 when it is
 * not a valid code (a short code decodes as if its digits were the first). */
API int g_olc_decode(void) {
    OLC_CodeArea a;
    if (OLC_Decode(str, 0, &a) <= 0) return 0;
    OLC_LatLon c;
    OLC_GetCenter(&a, &c);
    box[0] = a.lo.lat; box[1] = a.lo.lon; box[2] = a.hi.lat; box[3] = a.hi.lon; box[4] = c.lat; box[5] = c.lon;
    return (int)a.len;
}

/* What the code in str is: 1 valid, 2 short, 4 full (or'ed); 0 not a code. */
API int g_olc_kind(void) {
    return (OLC_IsValid(str, 0) ? 1 : 0) | (OLC_IsShort(str, 0) ? 2 : 0) | (OLC_IsFull(str, 0) ? 4 : 0);
}

/* The full code in str made as short as a reference point allows (Google's rule: the reference within 0.3 of the cell the
 * removed digits would name); its length, 0 when the code cannot be shortened (not full, or padded). */
API int g_olc_shorten(double refLat, double refLon) {
    char code[96];
    strcpy(code, str);
    OLC_LatLon r = {refLat, refLon};
    int n = OLC_Shorten(code, 0, &r, str, (int)sizeof str);
    if (n <= 0) return 0;
    /* olc.c reads at most 15 characters of a code (analyse() caps its size at the 15 digits and forgets the "+"), so a
     * 15-digit code — 16 characters — lost its last digit. It removed min(length, 15) − n characters from the front:
     * the rest is taken from the code itself. */
    size_t len = strlen(code), cap = len < 15 ? len : 15;
    memmove(str, code + (cap - (size_t)n), len - (cap - (size_t)n) + 1);
    return (int)strlen(str);
}

/* The short code in str made full again from a reference point (the nearest cell that fits); its length, 0 if not a code. */
API int g_olc_recover(double refLat, double refLon) {
    char code[96];
    strcpy(code, str);
    OLC_LatLon r = {refLat, refLon};
    return OLC_RecoverNearest(code, 0, &r, str, (int)sizeof str) > 0 ? (int)strlen(str) : 0;
}

/* For the tests: the integers a point is encoded from (box[0], box[1]). */
API void g_olc_integers(double lat, double lon) {
    OLC_LatLonIntegers n;
    olc_ints(lat, lon, &n);
    box[0] = (double)n.lat;
    box[1] = (double)n.lon;
}
