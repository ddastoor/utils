/* olc_exact.h — floor(x × p) for Google's olc.c, with a coordinate on a cell's edge counted on that edge
 * (see olc/README.md).
 *
 * A typed decimal is stored as the double nearest to it: 40.6 is 40.59999999999999716…, and floor(40.6 × 2.5e7) gives
 * 1014999999 where the decimal gives 1015000000 — the code would land a cell to the south. Here x × p is worked out
 * exactly (x = m × 2^e, m < 2^53: the product m × p × 2^e in 128-bit integers), and where the next whole number above it
 * is within half of x's spacing (its ulp) × p, that whole number is taken: the edge's decimal is then the shortest
 * decimal that names x, the one a person types and a browser prints. Every other x is floored as it is. The Open
 * Location Code test data (its integer columns) asks for exactly this. Force-included (-include) when olc.c is
 * compiled; the build puts it in place of olc.c's two floorl() calls. */
#ifndef OLC_EXACT_H
#define OLC_EXACT_H
#include <math.h>

static long long olc_exact_floor(double x, long long p) {
    if (x != x || x == 0) return 0;                           /* NaN: as 0 (the page never sends one) */
    if (fabs(x) > 1e9) return (long long)floor(x * (double)p); /* far outside the Earth: as olc.c did */
    int E;
    double f = frexp(fabs(x), &E);                            /* |x| = f × 2^E, 0.5 ≤ f < 1 */
    unsigned __int128 m = (unsigned __int128)ldexp(f, 53);    /* |x| = m × 2^(E − 53), m < 2^53 exactly */
    int s = 53 - E;                                           /* |x| × p = m × p / 2^s; s ≥ 23 here */
    if (s > 120) return x < 0 ? -1 : 0;                       /* below 2^-67: the product is far below 1 */
    unsigned __int128 P = m * (unsigned __int128)p;           /* < 2^78 */
    unsigned __int128 one = (unsigned __int128)1 << s;
    unsigned __int128 q = P >> s, r = P & (one - 1);
    if (x > 0) {
        /* the next whole number above lies (one − r) / 2^s away; half an ulp of x, times p, is p / 2 in those units */
        if (r != 0 && 2 * (one - r) <= (unsigned __int128)p) q += 1;
        return (long long)q;
    }
    /* x < 0: the product is −q − r / 2^s; its floor −q − 1 when r ≠ 0, and the next whole number above, −q, lies r / 2^s away */
    if (r == 0) return -(long long)q;
    if (2 * r <= (unsigned __int128)p) return -(long long)q;
    return -(long long)q - 1;
}
#endif
