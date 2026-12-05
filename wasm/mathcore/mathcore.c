/*
 * mathcore.wasm — numeric engine for SuperUtils calculators and Math & Science tools.
 * Own code (MIT-style, part of this repo). Built as a WASI reactor with zig cc; see build.sh.
 *
 * Sections: expression compiler/evaluator · root finding · polynomials · linear algebra · statistics ·
 *           integers (Miller–Rabin, Pollard rho) · exact fractions · bases & Roman numerals & words ·
 *           finance (EMI, SIP, FD/RD, PPF, EPF, NPS, prepayment, inflation) · health · geodesy.
 * All doubles/ints cross the boundary directly; strings are (ptr, len) UTF-8; results go to caller buffers.
 */
#include <math.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <strings.h>

#define API __attribute__((visibility("default")))

static char g_err[160];
static void set_err(const char *m) { strncpy(g_err, m, sizeof g_err - 1); g_err[sizeof g_err - 1] = 0; }
API const char *m_error(void) { return g_err; }
API void *m_malloc(uint32_t n) { return malloc(n ? n : 1); }
API void m_free(void *p) { free(p); }

/* ======================================================================== expressions */

enum { OP_NUM, OP_VAR, OP_ADD, OP_SUB, OP_MUL, OP_DIV, OP_POW, OP_NEG, OP_FACT, OP_PCT, OP_CALL, OP_ADDP, OP_SUBP };
typedef struct { uint8_t op, arg, nargs; double v; } Ins;
typedef struct { Ins *code; int n, cap; int deg; } Prog;

#define MAXPROG 64
static Prog *progs[MAXPROG];

/* variables: x y z t ans (index 0..4) */
static const char *VARS[] = {"x", "y", "z", "t", "ans"};
#define NVARS 5

static double factorial(double n);
static double gamma_fn(double z);
static double gcd_d(double a, double b) { a = fabs(round(a)); b = fabs(round(b)); while (b > 0.5) { double t = fmod(a, b); a = b; b = t; } return a; }

typedef struct { const char *name; int nargs; } FnDef; /* nargs -1 = variadic (1..2) */
static const FnDef FNS[] = {
    {"sin", 1}, {"cos", 1}, {"tan", 1}, {"asin", 1}, {"acos", 1}, {"atan", 1}, {"atan2", 2},
    {"sinh", 1}, {"cosh", 1}, {"tanh", 1}, {"asinh", 1}, {"acosh", 1}, {"atanh", 1},
    {"sec", 1}, {"csc", 1}, {"cot", 1}, {"ln", 1}, {"log", -1}, {"log10", 1}, {"log2", 1}, {"exp", 1},
    {"sqrt", 1}, {"cbrt", 1}, {"root", 2}, {"abs", 1}, {"floor", 1}, {"ceil", 1}, {"round", -1}, {"trunc", 1},
    {"sign", 1}, {"min", 2}, {"max", 2}, {"hypot", 2}, {"mod", 2}, {"fact", 1}, {"gamma", 1},
    {"nPr", 2}, {"nCr", 2}, {"gcd", 2}, {"lcm", 2},
};
#define NFNS (int)(sizeof FNS / sizeof FNS[0])
typedef struct { const char *name; double v; } ConstDef;
static const ConstDef CONSTS[] = {{"pi", M_PI}, {"e", M_E}, {"tau", 2 * M_PI}, {"phi", 1.6180339887498948}, {"inf", INFINITY}};
#define NCONSTS (int)(sizeof CONSTS / sizeof CONSTS[0])

/* Names are matched without regard to case: a phone's keyboard writes "Sin(30)", and the keypad's key says "Ans". */
static int same_name(const char *name, const char *s, int n) { return (int)strlen(name) == n && !strncasecmp(name, s, (size_t)n); }
static int find_fn(const char *s, int n) { for (int i = 0; i < NFNS; i++) if (same_name(FNS[i].name, s, n)) return i; return -1; }
static int find_const(const char *s, int n) { for (int i = 0; i < NCONSTS; i++) if (same_name(CONSTS[i].name, s, n)) return i; return -1; }
static int find_var(const char *s, int n) { for (int i = 0; i < NVARS; i++) if (same_name(VARS[i], s, n)) return i; return -1; }

/* ---- tokens */
enum { T_END, T_NUM, T_FN, T_CONST, T_VAR, T_OP };
typedef struct { int t; double v; int idx; char op; } Tok;
typedef struct { Tok *t; int n, cap; } Toks;
static void push_tok(Toks *ts, Tok k) { if (ts->n == ts->cap) { ts->cap = ts->cap ? ts->cap * 2 : 32; ts->t = realloc(ts->t, ts->cap * sizeof(Tok)); } ts->t[ts->n++] = k; }

/* Normalise UTF-8 symbols (× ÷ − √ π ² ³) into ASCII. Returns malloc'd string. */
static char *normalise(const char *s, int len) {
    char *o = malloc((size_t)len * 6 + 8);
    int j = 0;
    for (int i = 0; i < len;) {
        const unsigned char *u = (const unsigned char *)s + i;
        if (u[0] == 0xC3 && i + 1 < len && u[1] == 0x97) { o[j++] = '*'; i += 2; }
        else if (u[0] == 0xC3 && i + 1 < len && u[1] == 0xB7) { o[j++] = '/'; i += 2; }
        else if (u[0] == 0xE2 && i + 2 < len && u[1] == 0x88 && u[2] == 0x92) { o[j++] = '-'; i += 3; }
        else if (u[0] == 0xE2 && i + 2 < len && u[1] == 0x88 && u[2] == 0x9A) { memcpy(o + j, " sqrt ", 6); j += 6; i += 3; }
        else if (u[0] == 0xE2 && i + 2 < len && u[1] == 0x88 && u[2] == 0x9B) { memcpy(o + j, " cbrt ", 6); j += 6; i += 3; }   /* ∛ */
        else if (u[0] == 0xE2 && i + 2 < len && u[1] == 0x88 && u[2] == 0x9E) { memcpy(o + j, " inf ", 5); j += 5; i += 3; }    /* ∞ */
        else if (u[0] == 0xC2 && i + 1 < len && u[1] == 0xB7) { o[j++] = '*'; i += 2; }                                          /* · */
        else if (u[0] == 0xE2 && i + 2 < len && u[1] == 0x8B && u[2] == 0x85) { o[j++] = '*'; i += 3; }                          /* ⋅ */
        else if (u[0] == 0xCF && i + 1 < len && u[1] == 0x80) { memcpy(o + j, " pi ", 4); j += 4; i += 2; }
        else if (u[0] == 0xC2 && i + 1 < len && u[1] == 0xB2) { memcpy(o + j, "^2", 2); j += 2; i += 2; }
        else if (u[0] == 0xC2 && i + 1 < len && u[1] == 0xB3) { memcpy(o + j, "^3", 2); j += 2; i += 2; }
        else if (u[0] == '*' && i + 1 < len && u[1] == '*') { o[j++] = '^'; i += 2; }
        else o[j++] = s[i++];
    }
    o[j] = 0;
    return o;
}

/* Split an identifier into known names (implicit multiplication: "pix" → pi·x, "sinx" → sin x). */
static int lex_ident(Toks *ts, const char *s, int n) {
    int i = 0;
    while (i < n) {
        int best = 0, kind = 0, idx = -1;
        for (int l = n - i; l > 0; l--) {
            int f = find_fn(s + i, l), c = find_const(s + i, l), v = find_var(s + i, l);
            if (f >= 0) { best = l; kind = T_FN; idx = f; break; }
            if (c >= 0) { best = l; kind = T_CONST; idx = c; break; }
            if (v >= 0) { best = l; kind = T_VAR; idx = v; break; }
        }
        if (!best) { char m[160]; snprintf(m, sizeof m, "Unknown name: %.*s", n - i > 40 ? 40 : n - i, s + i); set_err(m); return 0; }
        Tok k = {kind, 0, idx, 0};
        push_tok(ts, k);
        i += best;
    }
    return 1;
}

static int lex(Toks *ts, const char *s) {
    for (int i = 0; s[i];) {
        char c = s[i];
        if (c == ' ' || c == '\t' || c == '\n' || c == '\r') { i++; continue; }
        if ((c >= '0' && c <= '9') || (c == '.' && s[i + 1] >= '0' && s[i + 1] <= '9')) {
            char *end;
            double v = strtod(s + i, &end);
            /* strtod accepts hex/inf; we only allow decimal forms */
            int j = i, dots = 0; while ((s[j] >= '0' && s[j] <= '9') || (s[j] == '.' && !dots++)) j++;   /* one decimal point: "1.2.3" is not 1.2 */
            if (s[j] == 'e' || s[j] == 'E') { int k = j + 1; if (s[k] == '+' || s[k] == '-') k++; if (s[k] >= '0' && s[k] <= '9') { while (s[k] >= '0' && s[k] <= '9') k++; j = k; } }
            if (end > s + j) end = (char *)s + j;
            v = strtod(s + i, NULL);
            { char buf[64]; int L = j - i < 63 ? j - i : 63; memcpy(buf, s + i, L); buf[L] = 0; v = strtod(buf, NULL); }
            Tok k = {T_NUM, v, 0, 0};
            push_tok(ts, k);
            i = j;
            continue;
        }
        if ((c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || c == '_') {
            int j = i; while ((s[j] >= 'a' && s[j] <= 'z') || (s[j] >= 'A' && s[j] <= 'Z') || (s[j] >= '0' && s[j] <= '9') || s[j] == '_') j++;
            /* whole identifier is a known name (atan2, log10, log2)? otherwise split letters from glued digits (x2) */
            if (find_fn(s + i, j - i) >= 0 || find_const(s + i, j - i) >= 0 || find_var(s + i, j - i) >= 0) {
                if (!lex_ident(ts, s + i, j - i)) return 0;
                i = j;
                continue;
            }
            int k = i; while (k < j && !((s[k] >= '0' && s[k] <= '9'))) k++;
            if (!lex_ident(ts, s + i, k - i)) return 0;
            i = k;
            continue;
        }
        if (strchr("+-*/^%!(),=", c)) { Tok k = {T_OP, 0, 0, c}; push_tok(ts, k); i++; continue; }
        set_err("Unexpected character in expression");
        return 0;
    }
    Tok e = {T_END, 0, 0, 0};
    push_tok(ts, e);
    return 1;
}

/* ---- parser → bytecode */
typedef struct { Toks *ts; int p; Prog *pr; int err; int depth; } P;
#define MAXDEPTH 100   /* brackets, signs and functions inside one another; the evaluation stack holds 256 values */
static int deeper(P *ps) { if (ps->err) return 0; if (++ps->depth > MAXDEPTH) { set_err("Nested too deeply: more than 100 brackets, signs or functions inside one another"); ps->err = 1; return 0; } return 1; }
static void emit(P *ps, Ins in) { Prog *pr = ps->pr; if (pr->n == pr->cap) { pr->cap = pr->cap ? pr->cap * 2 : 64; pr->code = realloc(pr->code, pr->cap * sizeof(Ins)); } pr->code[pr->n++] = in; }
static Tok *pk(P *ps) { return &ps->ts->t[ps->p]; }
static int is_op(P *ps, char c) { Tok *t = pk(ps); return t->t == T_OP && t->op == c; }
static int starts_factor(P *ps) { Tok *t = pk(ps); return t->t == T_NUM || t->t == T_FN || t->t == T_CONST || t->t == T_VAR || (t->t == T_OP && t->op == '('); }
static void expr(P *ps);
static void unary(P *ps);
static void power(P *ps);

static void primary(P *ps) {
    if (ps->err) return;
    Tok *t = pk(ps);
    if (t->t == T_NUM) { ps->p++; Ins in = {OP_NUM, 0, 0, t->v}; emit(ps, in); return; }
    if (t->t == T_CONST) { ps->p++; Ins in = {OP_NUM, 0, 0, CONSTS[t->idx].v}; emit(ps, in); return; }
    if (t->t == T_VAR) { ps->p++; Ins in = {OP_VAR, (uint8_t)t->idx, 0, 0}; emit(ps, in); return; }
    if (t->t == T_OP && t->op == '(') { ps->p++; expr(ps); if (ps->err) return; if (!is_op(ps, ')')) { set_err("Missing )"); ps->err = 1; return; } ps->p++; return; }
    if (t->t == T_FN) {
        int f = t->idx; ps->p++;
        int nargs = 0;
        if (is_op(ps, '(')) {
            ps->p++;
            if (!is_op(ps, ')')) { expr(ps); nargs++; while (!ps->err && is_op(ps, ',')) { ps->p++; expr(ps); nargs++; } }
            if (ps->err) return;
            if (!is_op(ps, ')')) { set_err("Missing )"); ps->err = 1; return; }
            ps->p++;
        } else { unary(ps); nargs = 1; }
        int want = FNS[f].nargs;
        if ((want > 0 && nargs != want) || (want < 0 && (nargs < 1 || nargs > 2))) { set_err("Wrong number of function arguments"); ps->err = 1; return; }
        Ins in = {OP_CALL, (uint8_t)f, (uint8_t)nargs, 0};
        emit(ps, in);
        return;
    }
    set_err(t->t == T_END ? "Incomplete expression" : "Unexpected symbol");
    ps->err = 1;
}
static void postfix(P *ps) {
    primary(ps);
    while (!ps->err) {
        if (is_op(ps, '!')) { ps->p++; Ins in = {OP_FACT, 0, 0, 0}; emit(ps, in); }
        else if (is_op(ps, '%')) { ps->p++; Ins in = {OP_PCT, 0, 0, 0}; emit(ps, in); }
        else break;
    }
}
static void power(P *ps) {
    postfix(ps);
    if (!ps->err && is_op(ps, '^')) { ps->p++; unary(ps); Ins in = {OP_POW, 0, 0, 0}; emit(ps, in); }
}
static void unary(P *ps) {
    if (!deeper(ps)) return;
    if (is_op(ps, '-')) { ps->p++; unary(ps); Ins in = {OP_NEG, 0, 0, 0}; emit(ps, in); }
    else if (is_op(ps, '+')) { ps->p++; unary(ps); }
    else power(ps);
    ps->depth--;
}
static void term(P *ps) {
    unary(ps);
    while (!ps->err) {
        if (is_op(ps, '*') || is_op(ps, '/')) { char op = pk(ps)->op; ps->p++; unary(ps); Ins in = {op == '*' ? OP_MUL : OP_DIV, 0, 0, 0}; emit(ps, in); }
        else if (starts_factor(ps)) {
            /* things written side by side are multiplied (2π, 3(4+1), 2 sin 30) — but not two numbers: "2 3", "1.2.3" */
            if (pk(ps)->t == T_NUM && ps->p > 0 && ps->ts->t[ps->p - 1].t == T_NUM) { set_err("A sign is missing between two numbers"); ps->err = 1; return; }
            power(ps); Ins in = {OP_MUL, 0, 0, 0}; emit(ps, in);
        }
        else break;
    }
}
static void expr(P *ps) {
    term(ps);
    /* "a + b%" / "a − b%" add or take off b percent of a (as phone, Google and Windows calculators: 200 + 10% = 220);
       b% anywhere else is b/100 (50% × 30 = 15). Only a term that ends in a bare % counts. */
    while (!ps->err && (is_op(ps, '+') || is_op(ps, '-'))) {
        char op = pk(ps)->op; ps->p++; term(ps);
        /* bare: the term is a value with a % behind it, with or without a sign in front (10%, -10%, 5!%) — its last
           sign on the line is the % itself. (10%) in brackets, 5×10% and sin 30% are ordinary values. */
        int pct = 0;
        if (!ps->err && ps->p > 0 && ps->ts->t[ps->p - 1].t == T_OP && ps->ts->t[ps->p - 1].op == '%') {
            int i = ps->pr->n - 1; while (i >= 0 && ps->pr->code[i].op == OP_NEG) i--;
            pct = i >= 0 && ps->pr->code[i].op == OP_PCT;
        }
        Ins in = {pct ? (op == '+' ? OP_ADDP : OP_SUBP) : (op == '+' ? OP_ADD : OP_SUB), 0, 0, 0}; emit(ps, in);
    }
}

/* Compile; returns handle 1..MAXPROG or 0 (see m_error). An "a = b" equation compiles to a - b. */
API int m_expr_compile(const char *src, int len, int deg) {
    char *s = normalise(src, len);
    Toks ts = {0};
    int h = 0;
    for (int i = 0; i < MAXPROG; i++) if (!progs[i]) { h = i + 1; break; }
    if (!h) { set_err("Too many expressions"); free(s); return 0; }
    if (!lex(&ts, s)) { free(ts.t); free(s); return 0; }
    Prog *pr = calloc(1, sizeof(Prog));
    pr->deg = deg;
    P ps = {&ts, 0, pr, 0};
    expr(&ps);
    if (!ps.err && is_op(&ps, '=')) { ps.p++; expr(&ps); Ins in = {OP_SUB, 0, 0, 0}; emit(&ps, in); }
    if (!ps.err && pk(&ps)->t != T_END) { set_err("Unexpected symbol after expression"); ps.err = 1; }
    free(ts.t); free(s);
    if (ps.err) { free(pr->code); free(pr); return 0; }
    progs[h - 1] = pr;
    return h;
}
API void m_expr_free(int h) { if (h >= 1 && h <= MAXPROG && progs[h - 1]) { free(progs[h - 1]->code); free(progs[h - 1]); progs[h - 1] = NULL; } }

/* ---- trigonometry that gives the values people expect at the round angles
   Degrees: the angle is reduced to 0…90 exactly (fmod is exact), so sin 180° and cos 90° are 0, not 1.2e-16.
   Radians: π is not a double; sin(M_PI) = 1.2e-16 is the sine of a number that is not quite π. A result that is
   smaller than the gap between x and the next double cannot be told from 0 — it is the echo of x's own rounding —
   and is given as 0 (sin(π), sin(100π), cos(π/2)); anything larger is left alone (sin(1e-20) stays 1e-20). */
static double sind(double a) {
    if (!isfinite(a)) return NAN;
    double r = fmod(a, 360.0), sg = 1;
    if (r < 0) { r = -r; sg = -1; }
    if (r >= 180) { r -= 180; sg = -sg; }
    if (r > 90) r = 180 - r;
    if (r == 0) return 0;
    if (r == 30) return sg * 0.5;
    if (r == 90) return sg;
    return sg * (r > 45 ? cos((90 - r) * (M_PI / 180.0)) : sin(r * (M_PI / 180.0)));
}
static double cosd(double a) {
    if (!isfinite(a)) return NAN;
    double r = fmod(fabs(a), 360.0), sg = 1;
    if (r > 180) r = 360 - r;
    if (r > 90) { r = 180 - r; sg = -1; }
    if (r == 90) return 0;
    if (r == 60) return sg * 0.5;
    if (r == 0) return sg;
    return sg * (r > 45 ? sin((90 - r) * (M_PI / 180.0)) : cos(r * (M_PI / 180.0)));
}
static double gap(double x) { x = fabs(x); return nextafter(x, INFINITY) - x; }
static double sinr(double x) { double v = sin(x); return fabs(v) <= gap(x) && fabs(x) > 1 ? 0 : v; }
static double cosr(double x) { double v = cos(x); return fabs(v) <= gap(x) && fabs(x) > 1 ? 0 : v; }
static double zdiv(double p, double q) { return q == 0 ? NAN : p / q; }   /* tan 90°, sec 90°, cot 0: not defined */

/* a^b. A negative number has a real power when the exponent is a fraction with an odd denominator:
   (-8)^(1/3) = -2, (-8)^(2/3) = 4 — as calculators that know fractions give it. pow() alone says NaN. */
static double power_fn(double a, double b) {
    if (a < 0 && isfinite(a) && isfinite(b) && b != floor(b)) {
        for (int q = 3; q <= 999; q += 2) {
            double p = b * q, pr = round(p);
            if (fabs(p - pr) <= 1e-12 * (fabs(p) > 1 ? fabs(p) : 1)) return (fmod(pr, 2) != 0 ? -1 : 1) * pow(-a, b);
        }
    }
    return pow(a, b);
}
/* choices of k from n, and arrangements: by multiplying, so that nCr(200, 2) is not ∞ / ∞.
   For whole numbers k > n gives 0; other arguments go through the gamma function. */
static double ncr(double n, double k) {
    if (n != floor(n) || k != floor(k) || n < 0) return gamma_fn(n + 1) / (gamma_fn(k + 1) * gamma_fn(n - k + 1));
    if (k < 0 || k > n) return 0;
    if (k > n - k) k = n - k;
    if (k > 1e7) return NAN;
    double r = 1;
    for (double i = 1; i <= k; i++) { r = r * (n - k + i) / i; if (!isfinite(r)) break; }
    return r < 9007199254740992.0 ? round(r) : r;
}
static double npr(double n, double k) {
    if (n != floor(n) || k != floor(k) || n < 0) return gamma_fn(n + 1) / gamma_fn(n - k + 1);
    if (k < 0 || k > n) return 0;
    if (k > 1e7) return INFINITY;
    double r = 1;
    for (double i = 0; i < k; i++) { r *= n - i; if (!isfinite(r)) break; }
    return r;
}

static double call_fn(int f, int n, double a, double b, int deg) {
    double ik = deg ? 180.0 / M_PI : 1.0;
    switch (f) {
    case 0: return deg ? sind(a) : sinr(a);
    case 1: return deg ? cosd(a) : cosr(a);
    case 2: {
        if (!deg) return zdiv(sinr(a), cosr(a));
        double r = fmod(a, 180.0); if (r < 0) r += 180;
        return r == 45 ? 1 : r == 135 ? -1 : zdiv(sind(a), cosd(a));
    }
    case 3: return asin(a) * ik;
    case 4: return acos(a) * ik;
    case 5: return atan(a) * ik;
    case 6: return atan2(a, b) * ik;
    case 7: return sinh(a); case 8: return cosh(a); case 9: return tanh(a);
    case 10: return asinh(a); case 11: return acosh(a); case 12: return fabs(a) == 1 ? NAN : atanh(a);
    case 13: return zdiv(1, deg ? cosd(a) : cosr(a));
    case 14: return zdiv(1, deg ? sind(a) : sinr(a));
    case 15: return deg ? zdiv(cosd(a), sind(a)) : zdiv(cosr(a), sinr(a));
    case 16: return a == 0 ? NAN : log(a);            /* the logarithm of 0 is not defined (not "−∞") */
    case 17: {
        if (a == 0) return NAN;
        if (n != 2) return log10(a);
        /* log(a, b): when a is a whole power of b the answer is that whole number (log(125, 5) = 3, not 3.0000000000000004) */
        double r = log(a) / log(b), k = round(r);
        return fabs(r - k) < 1e-9 && pow(b, k) == a ? k : r;
    }
    case 18: return a == 0 ? NAN : log10(a); case 19: return a == 0 ? NAN : log2(a); case 20: return exp(a);
    case 21: return sqrt(a); case 22: return cbrt(a);
    case 23: return b == 0 ? NAN : (a < 0 && fabs(fmod(b, 2)) == 1) ? -pow(-a, 1 / b) : pow(a, 1 / b);   /* root(a, b): the b-th root of a */
    case 24: return fabs(a); case 25: return floor(a); case 26: return ceil(a);
    case 27: {
        /* round(a, b decimals): the number as it is written with 15 digits is rounded, half away from zero —
           round(1.005, 2) = 1.01, though the double nearest 1.005 lies a hair below it */
        double f10 = n == 2 ? pow(10, round(b)) : 1, t = a * f10; char buf[40];
        if (!isfinite(t)) return t;
        snprintf(buf, sizeof buf, "%.15g", t);
        return round(strtod(buf, NULL)) / f10;
    }
    case 28: return trunc(a); case 29: return (a > 0) - (a < 0);
    case 30: return a < b ? a : b; case 31: return a > b ? a : b; case 32: return hypot(a, b);
    case 33: return fmod(fmod(a, b) + b, b);
    case 34: return factorial(a); case 35: return gamma_fn(a);
    case 36: return npr(a, b);
    case 37: return ncr(a, b);
    case 38: return gcd_d(a, b);
    case 39: { double g = gcd_d(a, b); return g ? fabs(a * b) / g : 0; }
    }
    return NAN;
}

/* Why the last m_expr_eval has no real result: 0 nothing to say, 1 a division by zero, 2 outside what a function is
   defined for (√ or log of a negative number, asin 2, tan 90°, (-8)^0.5 …). The first cause is kept. */
enum { WHY_NONE, WHY_DIV0, WHY_DOMAIN };
static int g_why;
API int m_expr_why(void) { return g_why; }
static double undefined(int why) { if (!g_why) g_why = why; return NAN; }

static double run(Prog *pr, const double *vars) {
    double st[256];
    int sp = 0;
    for (int i = 0; i < pr->n; i++) {
        Ins *in = &pr->code[i];
        switch (in->op) {
        case OP_NUM: st[sp++] = in->v; break;
        case OP_VAR: st[sp++] = vars[in->arg]; break;
        case OP_ADD: sp--; st[sp - 1] += st[sp]; break;
        case OP_SUB: sp--; st[sp - 1] -= st[sp]; break;
        case OP_MUL: sp--; st[sp - 1] *= st[sp]; break;
        /* a division by zero is not a number here (1 ÷ 0 is refused, as calculators do — and 5 ÷ (1 ÷ 0) is not 0) */
        case OP_DIV: sp--; st[sp - 1] = st[sp] == 0 && !isnan(st[sp - 1]) ? undefined(WHY_DIV0) : st[sp - 1] / st[sp]; break;
        case OP_POW: {
            sp--; double a = st[sp - 1], b = st[sp];
            if (a == 0 && b < 0) st[sp - 1] = undefined(WHY_DIV0);
            else { double r = power_fn(a, b); st[sp - 1] = isnan(r) && !isnan(a) && !isnan(b) ? undefined(WHY_DOMAIN) : r; }
            break;
        }
        case OP_NEG: st[sp - 1] = -st[sp - 1]; break;
        case OP_FACT: { double a = st[sp - 1], r = factorial(a); st[sp - 1] = isnan(r) && !isnan(a) ? undefined(WHY_DOMAIN) : r; break; }
        case OP_PCT: st[sp - 1] /= 100.0; break;
        case OP_ADDP: sp--; st[sp - 1] += st[sp - 1] * st[sp]; break;
        case OP_SUBP: sp--; st[sp - 1] -= st[sp - 1] * st[sp]; break;
        case OP_CALL:
            {
                double a, b = 0, r;
                if (in->nargs == 2) { sp--; b = st[sp]; }
                a = st[sp - 1];
                r = call_fn(in->arg, in->nargs == 2 ? 2 : 1, a, b, pr->deg);
                st[sp - 1] = isnan(r) && !isnan(a) && !isnan(b) ? undefined(in->arg == 33 && b == 0 ? WHY_DIV0 : WHY_DOMAIN) : r;
            }
            break;
        }
        if (sp >= 250) return NAN;
    }
    return sp ? st[sp - 1] : NAN;
}

/* vars: x, y, z, t, ans */
API double m_expr_eval(int h, double x, double y, double z, double t, double ans) {
    g_why = WHY_NONE;
    if (h < 1 || h > MAXPROG || !progs[h - 1]) return NAN;
    double v[NVARS] = {x, y, z, t, ans};
    return run(progs[h - 1], v);
}
/* y[i] = f(x0 + i*dx) for i < n — used for plotting */
API void m_expr_eval_range(int h, double x0, double dx, int n, double *out) {
    if (h < 1 || h > MAXPROG || !progs[h - 1]) return;
    double v[NVARS] = {0, 0, 0, 0, 0};
    for (int i = 0; i < n; i++) { v[0] = x0 + dx * i; out[i] = run(progs[h - 1], v); }
}
/* Samples for a plot: y[i] = f(x0 + i*dx), and join[i] = 1 when the curve runs unbroken from sample i-1 to sample i
   (join[0] = 0). Two finite neighbours further apart than `tol` (the caller's few pixels, in units of y) are looked at
   more closely: the stretch between them is halved again and again, each time following the half with the larger
   difference. A jump (floor), a pole (1/x, tan) or a hole keeps or grows that difference however short the stretch
   becomes; an unbroken curve, however steep (1000x), loses it. Before this the page judged by the size of the step
   alone: floor(x) got vertical connectors and 1000x was not drawn at all. */
API void m_expr_plot(int h, double x0, double dx, int n, double tol, double *y, unsigned char *join) {
    if (h < 1 || h > MAXPROG || !progs[h - 1] || n <= 0) return;
    Prog *pr = progs[h - 1];
    double v[NVARS] = {0, 0, 0, 0, 0};
    for (int i = 0; i < n; i++) { v[0] = x0 + dx * i; y[i] = run(pr, v); }
    join[0] = 0;
    for (int i = 1; i < n; i++) {
        double ya = y[i - 1], yb = y[i];
        if (!isfinite(ya) || !isfinite(yb)) { join[i] = 0; continue; }
        double d = fabs(yb - ya);
        if (d <= tol) { join[i] = 1; continue; }
        double a = x0 + dx * (i - 1), b = x0 + dx * i;
        int ok = 1;
        for (int k = 0; k < 1100 && d > tol; k++) {
            double m = a + (b - a) / 2;
            if (!(m > a && m < b)) {                    /* neighbouring numbers: nothing lies between them */
                /* still further apart than tol: so steep that one step of a double is visible (exp(x) at 10^15), or
                   a jump. A steep curve runs on in the same direction and at a like pace on both sides; a jump
                   (floor) is flat beside it, a pole (tan) turns round. */
                v[0] = nextafter(a, -INFINITY); double yl = run(pr, v);
                v[0] = nextafter(b, INFINITY); double yr = run(pr, v);
                double l = ya - yl, c = yb - ya, r = yr - yb, big = fabs(l) > fabs(r) ? fabs(l) : fabs(r);
                ok = isfinite(yl) && isfinite(yr) && ((l > 0 && c > 0 && r > 0) || (l < 0 && c < 0 && r < 0)) && d <= 8 * big;
                d = ok ? 0 : d;
                break;
            }
            v[0] = m; double ym = run(pr, v);
            if (!isfinite(ym)) { ok = 0; break; }       /* a pole or a hole */
            double da = fabs(ym - ya), db = fabs(yb - ym);
            if (da >= db) { b = m; yb = ym; d = da; } else { a = m; ya = ym; d = db; }
        }
        join[i] = ok && d <= tol;
    }
}
/* Does the expression reference variable idx? (lets the UI know if x is used) */
API int m_expr_uses(int h, int idx) {
    if (h < 1 || h > MAXPROG || !progs[h - 1]) return 0;
    for (int i = 0; i < progs[h - 1]->n; i++) if (progs[h - 1]->code[i].op == OP_VAR && progs[h - 1]->code[i].arg == idx) return 1;
    return 0;
}

static double gamma_fn(double z) {
    if (z <= 0 && z == floor(z)) return NAN;          /* the poles: Γ(0), Γ(-1), … */
    if (z < 0.5) return M_PI / (sin(M_PI * z) * gamma_fn(1 - z));
    z -= 1;
    static const double c[] = {0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059,
                               12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7};
    double x = c[0];
    for (int i = 1; i < 9; i++) x += c[i] / (z + i);
    double t = z + 7.5;
    double half = pow(t, (z + 0.5) / 2);              /* t^(z+½) in two halves: it alone overflows from Γ(171) on, the product does not */
    return sqrt(2 * M_PI) * half * exp(-t) * half * x;
}
static double factorial(double n) {
    if (n == floor(n)) { if (n < 0) return NAN; if (n > 170) return INFINITY; double r = 1; for (int i = 2; i <= (int)n; i++) r *= i; return r; }
    return gamma_fn(n + 1);   /* x! = Γ(x + 1), also for negative numbers that are not whole: (-0.5)! = √π */
}

/* ======================================================================== root finding */
/* Real roots of expression h (as function of x) in [a,b]: sign-change scan + bisection. Returns count. */
API int m_find_roots(int h, double a, double b, int samples, double *out, int maxroots) {
    if (h < 1 || h > MAXPROG || !progs[h - 1] || samples < 2) return 0;
    Prog *pr = progs[h - 1];
    double v[NVARS] = {0, 0, 0, 0, 0};
    int count = 0;
    v[0] = a; double px = a, pf = run(pr, v), ppx = NAN, ppf = NAN;
    for (int i = 1; i <= samples && count < maxroots; i++) {
        double x = a + (b - a) * i / samples;
        v[0] = x; double fx = run(pr, v);
        /* touching root (even multiplicity, e.g. (x − 1/3)² = 0): no sign change, but |f| has a local minimum near 0 at
           the middle sample. Minimise |f| on [ppx, x] by ternary search; keep it only if f is (numerically) zero there. */
        if (isfinite(ppf) && isfinite(pf) && isfinite(fx) && pf != 0 && fx != 0 && (ppf < 0) == (pf < 0) && (pf < 0) == (fx < 0)
            && fabs(pf) < fabs(ppf) && fabs(pf) <= fabs(fx)) {
            double u = ppx, w = x;
            for (int k = 0; k < 200; k++) {
                double m1 = u + (w - u) / 3, m2 = w - (w - u) / 3;
                v[0] = m1; double f1 = fabs(run(pr, v)); v[0] = m2; double f2 = fabs(run(pr, v));
                if (f1 < f2) w = m2; else u = m1;
            }
            double r = 0.5 * (u + w); v[0] = r; double fr = run(pr, v);
            if (fabs(fr) <= 1e-12 * (1 + fabs(ppf) + fabs(fx)) && (!count || fabs(out[count - 1] - r) > 1e-6)) out[count++] = r;
        }
        if (isfinite(pf) && isfinite(fx)) {
            if (pf == 0) { if (!count || fabs(out[count - 1] - px) > 1e-9) out[count++] = px; }
            else if ((pf < 0) != (fx < 0) && fx != 0) {
                double u = px, w = x, fu = pf;
                for (int k = 0; k < 200; k++) { double m = 0.5 * (u + w); v[0] = m; double fm = run(pr, v); if ((fu < 0) != (fm < 0) || fm == 0) w = m; else { u = m; fu = fm; } }
                double r = 0.5 * (u + w); v[0] = r; double fr = run(pr, v);
                /* reject poles: |f| must actually be small */
                double scale = fabs(pf) + fabs(fx);
                if (fabs(fr) < 1e-6 * (1 + scale) && (!count || fabs(out[count - 1] - r) > 1e-9)) out[count++] = r;
            }
        }
        ppx = px; ppf = pf; px = x; pf = fx;
    }
    if (count < maxroots) { v[0] = b; if (run(pr, v) == 0 && (!count || fabs(out[count - 1] - b) > 1e-9)) out[count++] = b; }
    return count;
}

/* ======================================================================== polynomials */
/* Quadratic and cubic after W. Kahan ("To Solve a Real Cubic Equation", 1986): no formula with cube roots of
   differences — those lose a double root of (x - 1)^2 (x - 10^6) into a complex pair — but one real root by Newton's
   iteration from a starting point that cannot overshoot, then the quadratic that is left. Coefficients are scaled by
   a power of two first, so that nothing overflows on the way (roots do not change). The Equation Solver tab reads the
   typed decimals exactly on top of this (src/lib/equations.ts); these are the plain double-precision answers. */
/* b*b - a*c; where the two products nearly cancel, what each product lost in rounding is put back (fma) */
static double qdisc(double a, double b, double c) {
    double p = b * b, q = a * c, d = p - q;
    if (3 * fabs(d) >= p + q) return d;
    return d + (fma(b, b, -p) - fma(a, c, -q));
}
/* A x^2 + B x + C = 0, A != 0: out = re0, im0, re1, im1 — the larger real root first, or the pair with +im first */
static void qdrtc(double A, double B, double C, double *out) {
    double b = -B / 2, q = qdisc(A, b, C);
    if (q < 0) { out[0] = out[2] = b / A; out[1] = fabs(sqrt(-q) / A); out[3] = -out[1]; return; }
    double r = b + copysign(sqrt(q), b), x1, x2;
    if (r == 0) { x1 = C / A; x2 = -x1; if (!(x1 == x1)) x1 = x2 = 0; if (x1 < 0 || x2 < 0) { x1 = sqrt(fabs(C / A)); x2 = -x1; } }
    else { x1 = C / r; x2 = r / A; }
    if (x1 < x2) { double t = x1; x1 = x2; x2 = t; }
    out[0] = x1; out[1] = 0; out[2] = x2; out[3] = 0;
}
/* the largest of the magnitudes as a power of two, to scale by */
static int top_exp(const double *v, int n) { int top = -100000; for (int i = 0; i < n; i++) if (v[i] != 0 && isfinite(v[i])) { int e; frexp(v[i], &e); if (e > top) top = e; } return top == -100000 ? 0 : top; }
/* out: re0,im0,re1,im1 */
API void m_quadratic(double a, double b, double c, double *out) {
    double v[3] = {a, b, c}; int k = top_exp(v, 3);
    qdrtc(ldexp(a, -k), ldexp(b, -k), ldexp(c, -k), out);
}
/* out: 3 complex roots (re,im)x3: a real root first, then the two of the quadratic that is left */
API void m_cubic(double a, double b, double c, double d, double *out) {
    double v[4] = {a, b, c, d}; int k = top_exp(v, 4);
    double A = ldexp(a, -k), B = ldexp(b, -k), C = ldexp(c, -k), D = ldexp(d, -k), X, b1, c2;
    if (D == 0) { X = 0; b1 = B; c2 = C; }
    else {
        double q0, Q, Qp, x0, t, r, s;
#define EVAL3(x) (q0 = A * (x), b1 = q0 + B, c2 = b1 * (x) + C, Qp = (q0 + b1) * (x) + c2, Q = c2 * (x) + D)
        X = -(B / A) / 3; EVAL3(X);
        t = Q / A; r = cbrt(fabs(t)); s = t < 0 ? -1 : 1;
        t = -Qp / A; if (t > 0) r = 1.324717957244746 * fmax(r, sqrt(t));
        x0 = X - s * r;
        if (x0 != X) {
            for (int it = 0; it < 200; it++) {
                X = x0; EVAL3(X);
                x0 = Qp == 0 ? X : X - (Q / Qp) / 1.000000000000001;
                if (s * x0 <= s * X) break;
            }
            if (fabs(A) * X * X > fabs(D / X)) { c2 = -D / X; b1 = (c2 - C) / X; }
        }
#undef EVAL3
    }
    out[0] = X; out[1] = 0;
    qdrtc(A, b1, c2, out + 2);
}

/* ======================================================================== linear algebra (row-major) */
API double m_det(const double *A, int n) {
    double *a = malloc(sizeof(double) * n * n); memcpy(a, A, sizeof(double) * n * n);
    double d = 1;
    for (int c = 0; c < n; c++) {
        int p = c; for (int r = c + 1; r < n; r++) if (fabs(a[r * n + c]) > fabs(a[p * n + c])) p = r;
        if (a[p * n + c] == 0) { free(a); return 0; }                 /* a column of zeros: the determinant is 0 (no fixed limit: a matrix of 1e-20s has its determinant too) */
        if (p != c) { for (int k = 0; k < n; k++) { double t = a[p * n + k]; a[p * n + k] = a[c * n + k]; a[c * n + k] = t; } d = -d; }
        d *= a[c * n + c];
        for (int r = c + 1; r < n; r++) { double f = a[r * n + c] / a[c * n + c]; for (int k = c; k < n; k++) a[r * n + k] -= f * a[c * n + k]; }
    }
    free(a);
    return d;
}
/* returns 0 if singular */
API int m_inverse(const double *A, int n, double *out) {
    int w = 2 * n;
    double *a = malloc(sizeof(double) * n * w);
    /* singular: a pivot no larger than rounding noise — measured against the largest entry, not against a fixed 1e-14 */
    double top = 0; for (int i = 0; i < n * n; i++) if (fabs(A[i]) > top) top = fabs(A[i]);
    double tiny = n * 2.220446049250313e-16 * top;
    for (int r = 0; r < n; r++) for (int c = 0; c < w; c++) a[r * w + c] = c < n ? A[r * n + c] : (c - n == r);
    for (int c = 0; c < n; c++) {
        int p = c; for (int r = c + 1; r < n; r++) if (fabs(a[r * w + c]) > fabs(a[p * w + c])) p = r;
        if (!(fabs(a[p * w + c]) > tiny)) { free(a); return 0; }
        for (int k = 0; k < w; k++) { double t = a[p * w + k]; a[p * w + k] = a[c * w + k]; a[c * w + k] = t; }
        double pv = a[c * w + c]; for (int k = 0; k < w; k++) a[c * w + k] /= pv;
        for (int r = 0; r < n; r++) if (r != c) { double f = a[r * w + c]; for (int k = 0; k < w; k++) a[r * w + k] -= f * a[c * w + k]; }
    }
    for (int r = 0; r < n; r++) for (int c = 0; c < n; c++) out[r * n + c] = a[r * w + n + c];
    free(a);
    return 1;
}
API void m_matmul(const double *A, int r1, int c1, const double *B, int c2, double *out) {
    for (int i = 0; i < r1; i++) for (int j = 0; j < c2; j++) { double s = 0; for (int k = 0; k < c1; k++) s += A[i * c1 + k] * B[k * c2 + j]; out[i * c2 + j] = s; }
}
API int m_rank(const double *A, int rows, int cols) {
    double *a = malloc(sizeof(double) * rows * cols); memcpy(a, A, sizeof(double) * rows * cols);
    int rk = 0;
    double top = 0; for (int i = 0; i < rows * cols; i++) if (fabs(A[i]) > top) top = fabs(A[i]);
    double tiny = (rows > cols ? rows : cols) * 2.220446049250313e-16 * top; /* relative, as NumPy's matrix_rank */
    for (int c = 0; c < cols && rk < rows; c++) {
        int p = rk; for (int r = rk + 1; r < rows; r++) if (fabs(a[r * cols + c]) > fabs(a[p * cols + c])) p = r;
        if (!(fabs(a[p * cols + c]) > tiny)) continue;
        for (int k = 0; k < cols; k++) { double t = a[p * cols + k]; a[p * cols + k] = a[rk * cols + k]; a[rk * cols + k] = t; }
        for (int r = rk + 1; r < rows; r++) { double f = a[r * cols + c] / a[rk * cols + c]; for (int k = c; k < cols; k++) a[r * cols + k] -= f * a[rk * cols + k]; }
        rk++;
    }
    free(a);
    return rk;
}
/* Solve A x = b; returns 0 if singular */
API int m_solve_linear(const double *A, const double *b, int n, double *x) {
    int w = n + 1;
    double *m = malloc(sizeof(double) * n * w);
    for (int r = 0; r < n; r++) { for (int c = 0; c < n; c++) m[r * w + c] = A[r * n + c]; m[r * w + n] = b[r]; }
    for (int c = 0; c < n; c++) {
        int p = c; for (int r = c + 1; r < n; r++) if (fabs(m[r * w + c]) > fabs(m[p * w + c])) p = r;
        if (fabs(m[p * w + c]) < 1e-12) { free(m); return 0; }
        for (int k = 0; k < w; k++) { double t = m[p * w + k]; m[p * w + k] = m[c * w + k]; m[c * w + k] = t; }
        for (int r = 0; r < n; r++) if (r != c) { double f = m[r * w + c] / m[c * w + c]; for (int k = c; k < w; k++) m[r * w + k] -= f * m[c * w + k]; }
    }
    for (int r = 0; r < n; r++) x[r] = m[r * w + n] / m[r * w + r];
    free(m);
    return 1;
}

/* ======================================================================== statistics */
static int cmpd(const void *a, const void *b) { double x = *(const double *)a, y = *(const double *)b; return (x > y) - (x < y); }
static double quantile(const double *s, int n, double q) { double pos = (n - 1) * q; int lo = (int)floor(pos), hi = (int)ceil(pos); return s[lo] + (s[hi] - s[lo]) * (pos - lo); }
/* The sum of doubles as if added with unlimited precision and rounded once (Shewchuk's algorithm, as Python's
   math.fsum): 1e16 + 1 - 1e16 is 1, not 0. `get(i)` = the i-th term. */
typedef double (*term_fn)(const double *v, double c, int i);
static double t_plain(const double *v, double c, int i) { (void)c; return v[i]; }
static double t_sq(const double *v, double c, int i) { (void)c; return v[i] * v[i]; }
static double t_cube(const double *v, double c, int i) { (void)c; return v[i] * v[i] * v[i]; }
static double t_log(const double *v, double c, int i) { (void)c; return log(v[i]); }
static double t_inv(const double *v, double c, int i) { (void)c; return 1 / v[i]; }
static double fsum(const double *v, int n, term_fn get, double c) {
    int cap = 32, m = 0; double *p = malloc(cap * sizeof(double)), special = 0;
    for (int i = 0; i < n; i++) {
        double x = get(v, c, i); int k = 0;
        if (!isfinite(x)) { special += x; continue; }
        for (int j = 0; j < m; j++) {
            double y = p[j], hi, lo;
            if (fabs(x) < fabs(y)) { double t = x; x = y; y = t; }
            hi = x + y; lo = y - (hi - x);
            if (lo != 0) p[k++] = lo;
            x = hi;
        }
        if (k >= cap) { cap *= 2; p = realloc(p, cap * sizeof(double)); }
        p[k] = x; m = k + 1;
    }
    double hi = 0;
    if (special != 0 || special != special) { free(p); return special; }
    if (m > 0) {
        int k = m - 1; double lo = 0; hi = p[k];
        while (k > 0) { double x = hi, y = p[--k]; hi = x + y; lo = y - (hi - x); if (lo != 0) break; }
        /* half-way cases: round to even needs the sign of what is left below */
        if (k > 0 && ((lo < 0 && p[k - 1] < 0) || (lo > 0 && p[k - 1] > 0))) { double y = lo * 2, x = hi + y; if (y == x - hi) hi = x; }
    }
    free(p);
    return hi;
}
/* v[i] - c for all i, divided by the power of two (2^*k) that brings the largest of them into [0.5, 1) */
static double *dev_scaled(const double *v, int n, double c, int *k) {
    double *d = malloc((n > 0 ? n : 1) * sizeof(double)), top = 0;
    for (int i = 0; i < n; i++) { d[i] = v[i] - c; if (fabs(d[i]) > top) top = fabs(d[i]); }
    *k = 0; if (top > 0 && isfinite(top)) frexp(top, k);
    for (int i = 0; i < n; i++) d[i] = ldexp(d[i], -*k);
    return d;
}
/* Sorts xs in place. out[17]: count sum mean median min max range q1 q3 iqr varP varS sdP sdS geomean harmmean skew.
   Sums are exact (fsum); the squares are taken about the rounded mean and corrected for its rounding
   (ss = sum d^2 - (sum d)^2 / n). Quartiles: linear interpolation between the sorted values at (n - 1)·q — Excel's
   QUARTILE.INC, NumPy's default. Skewness: of the population (m3 / m2^1.5). Geometric and harmonic mean: 0 when a
   value is 0, none (NaN) when one is negative — as Python's statistics module. */
API void m_stats(double *xs, int n, double *out) {
    for (int i = 0; i < 17; i++) out[i] = NAN;
    if (n <= 0) { out[0] = 0; return; }
    qsort(xs, n, sizeof(double), cmpd);
    double sum = fsum(xs, n, t_plain, 0), mean = sum / n;
    /* the distances from the mean, in units of a power of two that brings the largest near 1: their squares and
       cubes then neither overflow (data of 1e300) nor vanish (1e-300), and the skewness does not care for the unit */
    int k; double *d = dev_scaled(xs, n, mean, &k);
    /* the mean is a rounded number, so the distances are all off by the same little e = (sum d) / n: taken out of the
       squares (sum (d - e)^2 = sum d^2 - n e^2) and of the cubes (sum d^3 - 3e sum d^2 + 3e^2 sum d - n e^3) */
    double e1 = fsum(d, n, t_plain, 0), e = e1 / n, raw2 = fsum(d, n, t_sq, 0), ss = raw2 - e1 * e;
    if (ss < 0) ss = 0;
    double m2 = ss / n, s3 = (fsum(d, n, t_cube, 0) - 3 * e * raw2 + 3 * e * e * e1 - n * e * e * e) / n;
    free(d);
    double varp = ldexp(m2, 2 * k), sdp = ldexp(sqrt(m2), k);
    out[0] = n; out[1] = sum; out[2] = mean; out[3] = quantile(xs, n, 0.5); out[4] = xs[0]; out[5] = xs[n - 1]; out[6] = xs[n - 1] - xs[0];
    out[7] = quantile(xs, n, 0.25); out[8] = quantile(xs, n, 0.75); out[9] = out[8] - out[7];
    out[10] = varp; out[11] = n > 1 ? ldexp(ss / (n - 1), 2 * k) : NAN; out[12] = sdp; out[13] = n > 1 ? ldexp(sqrt(ss / (n - 1)), k) : NAN;
    if (xs[0] > 0) { out[14] = exp(fsum(xs, n, t_log, 0) / n); out[15] = n / fsum(xs, n, t_inv, 0); }
    else if (xs[0] == 0) { out[14] = 0; out[15] = 0; }
    out[16] = m2 > 0 ? s3 / (m2 * sqrt(m2)) : NAN;
}
/* sorted input → modes (values occurring most often, only if > 1 time). Returns count. */
API int m_modes(const double *s, int n, double *out, int maxout) {
    int best = 1, cnt = 0;
    for (int i = 0; i < n;) { int j = i; while (j < n && s[j] == s[i]) j++; if (j - i > best) best = j - i; i = j; }
    if (best < 2) return 0;
    for (int i = 0; i < n && cnt < maxout;) { int j = i; while (j < n && s[j] == s[i]) j++; if (j - i == best) out[cnt++] = s[i]; i = j; }
    return cnt;
}
/* Least-squares line y = slope·x + intercept and Pearson's r. out[3]: slope, intercept, r. NaN where there is none:
   the slope when all x are equal, r when all x or all y are equal. Sums exact (fsum) about the rounded means. */
API void m_regress(const double *x, const double *y, int n, double *out) {
    out[0] = out[1] = out[2] = NAN;
    if (n < 1) return;
    double mx = fsum(x, n, t_plain, 0) / n, my = fsum(y, n, t_plain, 0) / n;
    int kx, ky; double *dx = dev_scaled(x, n, mx, &kx), *dy = dev_scaled(y, n, my, &ky), *pr = malloc(n * sizeof(double));
    for (int i = 0; i < n; i++) pr[i] = dx[i] * dy[i];
    double ex = fsum(dx, n, t_plain, 0), ey = fsum(dy, n, t_plain, 0);
    double sxy = fsum(pr, n, t_plain, 0) - ex * ey / n, sxx = fsum(dx, n, t_sq, 0) - ex * ex / n, syy = fsum(dy, n, t_sq, 0) - ey * ey / n;
    free(pr); free(dx); free(dy);
    if (sxx > 0) { out[0] = ldexp(sxy / sxx, ky - kx); out[1] = my - out[0] * mx; }
    if (sxx > 0 && syy > 0) { double r = sxy / sqrt(sxx * syy); out[2] = r > 1 ? 1 : r < -1 ? -1 : r; }
}

/* ======================================================================== integers (u64) */
typedef unsigned __int128 u128;
static uint64_t mulmod(uint64_t a, uint64_t b, uint64_t m) { return (uint64_t)((u128)a * b % m); }
static uint64_t powmod(uint64_t b, uint64_t e, uint64_t m) { uint64_t r = 1; b %= m; while (e) { if (e & 1) r = mulmod(r, b, m); b = mulmod(b, b, m); e >>= 1; } return r; }
API uint64_t m_gcd(uint64_t a, uint64_t b) { while (b) { uint64_t t = a % b; a = b; b = t; } return a; }
/* 0 on overflow */
API uint64_t m_lcm(uint64_t a, uint64_t b) { if (!a || !b) return 0; uint64_t g = m_gcd(a, b); u128 r = (u128)(a / g) * b; return r >> 64 ? 0 : (uint64_t)r; }
/* Deterministic Miller–Rabin for all 64-bit n */
API int m_is_prime(uint64_t n) {
    if (n < 2) return 0;
    static const uint64_t small[] = {2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37};
    for (int i = 0; i < 12; i++) { if (n == small[i]) return 1; if (n % small[i] == 0) return 0; }
    uint64_t d = n - 1; int s = 0; while (!(d & 1)) { d >>= 1; s++; }
    for (int i = 0; i < 12; i++) {
        uint64_t x = powmod(small[i], d, n);
        if (x == 1 || x == n - 1) continue;
        int comp = 1;
        for (int r = 1; r < s; r++) { x = mulmod(x, x, n); if (x == n - 1) { comp = 0; break; } }
        if (comp) return 0;
    }
    return 1;
}
static uint64_t rho(uint64_t n) {
    if (n % 2 == 0) return 2;
    for (uint64_t c = 1;; c++) {
        uint64_t x = 2, y = 2, d = 1;
        while (d == 1) { x = (mulmod(x, x, n) + c) % n; y = (mulmod(y, y, n) + c) % n; y = (mulmod(y, y, n) + c) % n; d = m_gcd(x > y ? x - y : y - x, n); }
        if (d != n) return d;
    }
}
static int cmpu(const void *a, const void *b) { uint64_t x = *(const uint64_t *)a, y = *(const uint64_t *)b; return (x > y) - (x < y); }
/* prime factors with multiplicity, sorted; returns count */
API int m_factor(uint64_t n, uint64_t *out) {
    int k = 0;
    if (n < 2) return 0;
    static const uint64_t sp[] = {2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37};
    for (int i = 0; i < 12; i++) while (n % sp[i] == 0) { out[k++] = sp[i]; n /= sp[i]; }
    uint64_t stack[64]; int sp2 = 0;
    if (n > 1) stack[sp2++] = n;
    while (sp2) { uint64_t m = stack[--sp2]; if (m_is_prime(m)) out[k++] = m; else { uint64_t d = rho(m); stack[sp2++] = d; stack[sp2++] = m / d; } }
    qsort(out, k, sizeof(uint64_t), cmpu);
    return k;
}
/* 0 when the next prime is above 2^64 − 1 (n + 1 wraps to 0) */
API uint64_t m_next_prime(uint64_t n) { if (n < 2) return 2; uint64_t c = n + 1; while (c && !m_is_prime(c)) c++; return c; }

/* ======================================================================== exact fractions (128-bit whole numbers with overflow checks: 38 digits) */
typedef __int128 I128;
typedef struct { I128 n, d; } Q;
static int q_ovf; /* the first thing that went wrong: 1 a number beyond 128 bits, 2 a division by zero */
static I128 i64gcd(I128 a, I128 b) { if (a < 0) a = -a; if (b < 0) b = -b; while (b) { I128 t = a % b; a = b; b = t; } return a; }
/* (a product that overflowed can come out as 0: that is "too large", not a division by zero — (1/2)^100 said so) */
static Q qmake(I128 n, I128 d) { if (d == 0 || q_ovf) { if (!q_ovf) q_ovf = 2; Q z = {0, 1}; return z; } if (d < 0) { n = -n; d = -d; } I128 g = i64gcd(n, d); if (!g) g = 1; Q q = {n / g, d / g}; return q; }
static I128 mulc(I128 a, I128 b) { I128 r; if (__builtin_mul_overflow(a, b, &r)) { if (!q_ovf) q_ovf = 1; return 1; } return r; }
static I128 addc(I128 a, I128 b) { I128 r; if (__builtin_add_overflow(a, b, &r)) { if (!q_ovf) q_ovf = 1; return 1; } return r; }
static Q qadd(Q a, Q b) { return qmake(addc(mulc(a.n, b.d), mulc(b.n, a.d)), mulc(a.d, b.d)); }
static Q qsub(Q a, Q b) { Q nb = {-b.n, b.d}; return qadd(a, nb); }
static Q qmul(Q a, Q b) { I128 g1 = i64gcd(a.n, b.d), g2 = i64gcd(b.n, a.d); if (!g1) g1 = 1; if (!g2) g2 = 1; return qmake(mulc(a.n / g1, b.n / g2), mulc(a.d / g2, b.d / g1)); }
static Q qdiv(Q a, Q b) { Q inv = {b.d, b.n}; if (b.n == 0) { if (!q_ovf) q_ovf = 2; return a; } return qmul(a, qmake(inv.n, inv.d)); }

typedef struct { const char *s; int i; int err; /* 1 cannot read (at i), 2 a bracket is not closed, 3 a power that is no whole number */ } FP;
static void fws(FP *f) { while (f->s[f->i] == ' ') f->i++; }
static Q fexpr(FP *f);
static Q ffactor(FP *f);
static Q fnum(FP *f) {
    fws(f);
    Q z = {0, 1};
    if (f->s[f->i] == '(') { f->i++; Q v = fexpr(f); fws(f); if (f->s[f->i] != ')') { if (!f->err) f->err = f->s[f->i] ? 1 : 2; return z; } f->i++; return v; }
    if (f->s[f->i] == '-') { f->i++; Q v = ffactor(f); v.n = -v.n; return v; }
    if (f->s[f->i] == '+') { f->i++; return ffactor(f); }
    if (!((f->s[f->i] >= '0' && f->s[f->i] <= '9') || (f->s[f->i] == '.' && f->s[f->i + 1] >= '0' && f->s[f->i + 1] <= '9'))) { if (!f->err) f->err = 1; return z; }
    I128 ip = 0, fp = 0, fd = 1;
    while (f->s[f->i] >= '0' && f->s[f->i] <= '9') { ip = addc(mulc(ip, 10), f->s[f->i] - '0'); f->i++; }
    int dec = 0;
    if (f->s[f->i] == '.') { dec = 1; f->i++; while (f->s[f->i] >= '0' && f->s[f->i] <= '9') { fp = addc(mulc(fp, 10), f->s[f->i] - '0'); fd = mulc(fd, 10); f->i++; } }
    Q q = qmake(addc(mulc(ip, fd), fp), fd);
    /* a power of ten: 1e3, 1.5e-3 */
    if ((f->s[f->i] == 'e' || f->s[f->i] == 'E') && ((f->s[f->i + 1] >= '0' && f->s[f->i + 1] <= '9') || ((f->s[f->i + 1] == '-' || f->s[f->i + 1] == '+') && f->s[f->i + 2] >= '0' && f->s[f->i + 2] <= '9'))) {
        int neg = f->s[f->i + 1] == '-', e10 = 0; f->i += (f->s[f->i + 1] == '-' || f->s[f->i + 1] == '+') ? 2 : 1;
        while (f->s[f->i] >= '0' && f->s[f->i] <= '9') { if (e10 < 1000) e10 = e10 * 10 + (f->s[f->i] - '0'); f->i++; }
        Q ten = {10, 1}, pw = {1, 1}; for (int t = 0; t < e10 && !q_ovf; t++) pw = qmul(pw, ten);
        q = neg ? qdiv(q, pw) : qmul(q, pw); dec = 1;
    }
    /* "2/3" written without spaces is one fraction, binding tighter than × and ÷ (1/3 ÷ 2/3 = 1/2, as people mean it);
       not when a power follows ("2/3^2" stays 2 ÷ 3²) or the denominator is a decimal */
    if (!dec && f->s[f->i] == '/' && f->s[f->i + 1] >= '0' && f->s[f->i + 1] <= '9') {
        int k = f->i + 1; I128 den = 0;
        while (f->s[k] >= '0' && f->s[k] <= '9') { den = addc(mulc(den, 10), f->s[k] - '0'); k++; }
        int j = k; while (f->s[j] == ' ') j++;
        if (f->s[k] != '.' && f->s[j] != '^') { f->i = k; return qmake(ip, den); }
    }
    /* mixed number "1 1/2" */
    if (!dec) {
        int j = f->i; while (f->s[j] == ' ') j++;
        if (j > f->i && f->s[j] >= '0' && f->s[j] <= '9') {
            int k = j; I128 a = 0, b = 0; while (f->s[k] >= '0' && f->s[k] <= '9') { a = addc(mulc(a, 10), f->s[k] - '0'); k++; }
            if (f->s[k] == '/' && f->s[k + 1] >= '0' && f->s[k + 1] <= '9') { k++; while (f->s[k] >= '0' && f->s[k] <= '9') { b = addc(mulc(b, 10), f->s[k] - '0'); k++; } f->i = k; q = qadd(q, qmake(a, b)); }
        }
    }
    return q;
}
static Q ffactor(FP *f) {
    Q b = fnum(f); fws(f);
    if (f->s[f->i] == '^') {
        f->i++; Q e = ffactor(f);
        if (f->err) return b;
        if (e.d != 1 || e.n > 1000 || e.n < -1000) { f->err = 3; return b; }
        Q r = {1, 1}; Q base = e.n < 0 ? qdiv(r, b) : b; int k = (int)(e.n < 0 ? -e.n : e.n);
        for (int i = 0; i < k && !q_ovf; i++) r = qmul(r, base);
        return r;
    }
    return b;
}
static Q fterm(FP *f) { Q v = ffactor(f); for (;;) { if (f->err) return v; fws(f); char c = f->s[f->i]; if (c == '*') { f->i++; v = qmul(v, ffactor(f)); } else if (c == '/') { f->i++; v = qdiv(v, ffactor(f)); } else return v; } }
static Q fexpr(FP *f) { Q v = fterm(f); for (;;) { if (f->err) return v; fws(f); char c = f->s[f->i]; if (c == '+') { f->i++; v = qadd(v, fterm(f)); } else if (c == '-') { f->i++; v = qsub(v, fterm(f)); } else return v; } }
/* out[4] = numerator (low 64 bits, high 64 bits), denominator (low, high). Returns 1 ok, 0 error (m_error);
   *at = where in the normalised text the reading stopped (for the message). */
static char frac_rest[40];
API const char *m_frac_rest(void) { return frac_rest; }
API int m_frac_eval(const char *src, int len, int64_t *out) {
    char *s = normalise(src, len);
    q_ovf = 0;
    FP f = {s, 0, 0};
    Q v = fexpr(&f); fws(&f);
    if (!f.err && s[f.i]) f.err = s[f.i] == ')' ? 4 : 1;
    { int k = 0; const char *r = s + f.i; while (*r == ' ') r++; while (r[k] && k < 24) { frac_rest[k] = r[k]; k++; } frac_rest[k] = 0; }
    free(s);
    if (f.err == 3) { set_err("Only whole-number powers keep fractions exact"); return 0; }
    if (f.err == 2) { set_err("A bracket is not closed"); return 0; }
    if (f.err == 4) { set_err("A closing bracket has no opening one"); return 0; }
    if (f.err) { set_err("Could not read the expression"); return 0; }
    if (q_ovf == 2) { set_err("Division by zero"); return 0; }
    if (q_ovf) { set_err("Numbers too large for exact arithmetic"); return 0; }
    out[0] = (int64_t)(uint64_t)v.n; out[1] = (int64_t)(v.n >> 64); out[2] = (int64_t)(uint64_t)v.d; out[3] = (int64_t)(v.d >> 64);
    return 1;
}

/* ======================================================================== number bases (arbitrary length), Roman, words */
/* Converts digit string in base `from` to base `to` (2..36). Writes upper-case NUL-terminated result.
   Returns length, or -1 on an invalid digit, -2 when there is no digit at all.
   A leading '+' or '-' is read. A prefix 0x / 0o / 0b is read only in the base it stands for (16 / 8 / 2): in any
   other base those letters are digits — "0b1" in hexadecimal is 0xB1 = 177. Spaces, '_' and ',' between digits are
   skipped.
   The number is kept in limbs of 2^32; digits go in and come out in chunks — the largest power of the base below 2^32
   (10^9, 16^7, 36^6 …) — so a pass over the limbs handles up to 31 digits instead of one. */
static uint32_t chunk_of(int b, int *k) { uint64_t p = (uint64_t)b; int n = 1; while (p * b < 4294967296ULL) { p *= b; n++; } *k = n; return (uint32_t)p; }
API int m_base_convert(const char *src, int len, int from, int to, char *out, int outcap) {
    if (from < 2 || from > 36 || to < 2 || to > 36) return -1;
    int i = 0, neg = 0;
    while (i < len && (src[i] == ' ' || src[i] == '_')) i++;
    if (i < len && (src[i] == '-' || src[i] == '+')) { neg = src[i] == '-'; i++; }
    if (i + 1 < len && src[i] == '0') {
        char c = src[i + 1] | 32;
        if ((c == 'x' && from == 16) || (c == 'o' && from == 8) || (c == 'b' && from == 2)) i += 2;
    }
    /* limbs base 2^32, little-endian */
    uint32_t *L = calloc((size_t)len / 6 + 4, sizeof(uint32_t)); int nl = 1;   /* a digit is at most log2(36) = 5.17 bits */
    int digits = 0, kin, kout;
    chunk_of(from, &kin); uint32_t cout = chunk_of(to, &kout);
    uint32_t acc = 0, mulby = 1; int have = 0;
    for (;; i++) {
        int d = -1;
        if (i < len) {
            char c = src[i];
            if (c == '_' || c == ' ' || c == ',') continue;
            d = c >= '0' && c <= '9' ? c - '0' : c >= 'a' && c <= 'z' ? c - 'a' + 10 : c >= 'A' && c <= 'Z' ? c - 'A' + 10 : 99;
            if (d >= from) { free(L); return -1; }
            acc = acc * (uint32_t)from + (uint32_t)d; mulby *= (uint32_t)from; have++; digits++;
        }
        if (have == kin || (i >= len && have)) {             /* L = L * from^have + acc   (from^kin < 2^32, so mulby never wraps) */
            uint64_t m = mulby, carry = acc;
            for (int k = 0; k < nl; k++) { uint64_t v = (uint64_t)L[k] * m + carry; L[k] = (uint32_t)v; carry = v >> 32; }
            if (carry) L[nl++] = (uint32_t)carry;
            acc = 0; mulby = 1; have = 0;
        }
        if (i >= len) break;
    }
    if (!digits) { free(L); return -2; }
    char *tmp = malloc((size_t)nl * 32 + (size_t)kout + 2); int tn = 0;
    for (;;) {
        uint64_t rem = 0; int zero = 1;
        for (int k = nl - 1; k >= 0; k--) { uint64_t v = (rem << 32) | L[k]; L[k] = (uint32_t)(v / cout); rem = v % cout; if (L[k]) zero = 0; }
        while (nl > 1 && !L[nl - 1]) nl--;
        /* a chunk gives kout digits — the last (most significant) one only those it has */
        for (int k = 0; k < kout && (!zero || rem || !k); k++) { tmp[tn++] = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ"[rem % (uint32_t)to]; rem /= (uint32_t)to; }
        if (zero) break;
    }
    while (tn > 1 && tmp[tn - 1] == '0') tn--;
    int o = 0;
    if (neg && !(tn == 1 && tmp[0] == '0') && o < outcap - 1) out[o++] = '-';
    while (tn && o < outcap - 1) out[o++] = tmp[--tn];
    out[o] = 0;
    free(tmp); free(L);
    return o;
}

static const int RV[] = {1000, 900, 500, 400, 100, 90, 50, 40, 10, 9, 5, 4, 1};
static const char *RS[] = {"M", "CM", "D", "CD", "C", "XC", "L", "XL", "X", "IX", "V", "IV", "I"};
API int m_to_roman(int n, char *out) {
    if (n < 1 || n > 3999) return 0;
    int o = 0;
    for (int i = 0; i < 13; i++) while (n >= RV[i]) { int l = (int)strlen(RS[i]); memcpy(out + o, RS[i], l); o += l; n -= RV[i]; }
    out[o] = 0;
    return o;
}
/* The value of a numeral as it is found on clock faces and buildings as well: besides the standard form, I, X, C
 * and M may stand four times in a row (IIII, XXXX, CCCC, MMMM) and V, L, D once — each rank written additively or
 * with its standard subtractive pair, ranks in falling order. Returns the value (up to 4,999), or 0. */
API int m_from_roman_loose(const char *s, int len) {
    static const char ONE[] = "MCXI", FIVE[] = " DLV"; static const int VAL[] = {1000, 100, 10, 1};
    int n = 0, i = 0;
    if (len < 1 || len > 30) return 0;
    for (int r = 0; r < 4; r++) {
        char one = ONE[r], five = FIVE[r], ten = r ? ONE[r - 1] : 0;
        char a = i < len ? (s[i] & ~32) : 0, b = i + 1 < len ? (s[i + 1] & ~32) : 0;
        if (r && a == one && b == ten) { n += 9 * VAL[r]; i += 2; continue; }       /* CM XC IX */
        if (r && a == one && b == five) { n += 4 * VAL[r]; i += 2; continue; }      /* CD XL IV */
        if (r && a == five) { n += 5 * VAL[r]; i++; }
        int k = 0;
        while (i < len && (s[i] & ~32) == one && k < 4) { n += VAL[r]; i++; k++; }
    }
    return i == len ? n : 0;
}
/* returns value or 0 if invalid (strict canonical form) */
API int m_from_roman(const char *s, int len) {
    int n = 0, i = 0;
    char up[32]; if (len > 30) return 0;
    for (int k = 0; k < len; k++) up[k] = (s[k] >= 'a' && s[k] <= 'z') ? s[k] - 32 : s[k];
    up[len] = 0;
    for (int r = 0; r < 13; r++) { int l = (int)strlen(RS[r]); while (!strncmp(up + i, RS[r], l)) { n += RV[r]; i += l; } }
    if (i != len || !n) return 0;
    char back[32]; m_to_roman(n, back);
    return strcmp(back, up) ? 0 : n;
}

static const char *ONES[] = {"", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"};
static const char *TENS[] = {"", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"};
static void cat(char *o, int *k, int cap, const char *s) { int l = (int)strlen(s); if (*k + l + 1 >= cap) return; memcpy(o + *k, s, l); *k += l; o[*k] = 0; }
static void two(char *o, int *k, int cap, int n) {
    if (n < 20) { cat(o, k, cap, ONES[n]); return; }
    cat(o, k, cap, TENS[n / 10]);
    if (n % 10) { cat(o, k, cap, "-"); cat(o, k, cap, ONES[n % 10]); }
}
static void three(char *o, int *k, int cap, int n) {
    if (n >= 100) { cat(o, k, cap, ONES[n / 100]); cat(o, k, cap, " hundred"); if (n % 100) cat(o, k, cap, " and "); }
    if (n % 100) two(o, k, cap, n % 100);
}
static void sep(char *o, int *k, int cap) { if (*k) cat(o, k, cap, " "); }
/* the last group (below a thousand): after larger groups a part below a hundred is joined with "and" — "one lakh and
 * one", "one thousand and fifty" — as "five hundred and sixty-seven" is inside a group (British and Indian usage) */
static void last(char *o, int *k, int cap, int n) { if (*k && n < 100) cat(o, k, cap, " and "); else sep(o, k, cap); three(o, k, cap, n); }
/* Indian (lakh/crore) when indian=1, else international. Lower-case words. Returns length. */
API int m_words(uint64_t n, int indian, char *out, int cap) {
    int k = 0; out[0] = 0;
    if (!n) { cat(out, &k, cap, "zero"); return k; }
    if (indian) {
        uint64_t crore = n / 10000000ULL; n %= 10000000ULL;
        if (crore) {
            if (crore >= 100) { char sub[512]; m_words(crore, 1, sub, sizeof sub); cat(out, &k, cap, sub); }
            else two(out, &k, cap, (int)crore);
            cat(out, &k, cap, " crore");
        }
        int lakh = (int)(n / 100000); n %= 100000;
        if (lakh) { sep(out, &k, cap); two(out, &k, cap, lakh); cat(out, &k, cap, " lakh"); }
        int th = (int)(n / 1000); n %= 1000;
        if (th) { sep(out, &k, cap); two(out, &k, cap, th); cat(out, &k, cap, " thousand"); }
        if (n) last(out, &k, cap, (int)n);
    } else {
        static const char *NAMES[] = {"", " thousand", " million", " billion", " trillion", " quadrillion", " quintillion"};
        int groups[7], g = 0;
        while (n) { groups[g++] = (int)(n % 1000); n /= 1000; }
        for (int i = g - 1; i > 0; i--) if (groups[i]) { sep(out, &k, cap); three(out, &k, cap, groups[i]); cat(out, &k, cap, NAMES[i]); }
        if (groups[0]) last(out, &k, cap, groups[0]);
    }
    return k;
}

/* ======================================================================== finance */
/* Reducing-balance loan. The instalment is P·r / (1 − (1+r)^−n), written with expm1 / log1p so that it holds for a
 * rate of a millionth of a percent (where (1+r)^n − 1 loses every digit) and for 1,000 % over a century (where
 * (1+r)^n overflows): there it is simply P·r. */
API double m_emi(double P, double annual, int months) {
    double r = annual / 1200.0;
    if (months <= 0 || !(r > -1)) return NAN;
    return r == 0 ? P / months : P * r / -expm1(-months * log1p(r));
}
/* what is still owed after k instalments: P·(1 − (1+r)^(k−n)) / (1 − (1+r)^−n). The month-by-month recurrence
 * bal ← bal·(1+r) − emi multiplies its own rounding by (1+r) every month; the closed form does not. */
static double loan_balance(double P, double r, int n, int k) {
    if (k >= n) return 0;
    if (r == 0) return P * (double)(n - k) / n;
    double L = log1p(r);
    return P * expm1((k - n) * L) / expm1(-n * L);
}
/* principal repaid by the instalments k0+1 … k1 (the difference of two balances, without subtracting them) */
static double loan_principal(double P, double r, int n, int k0, int k1) {
    if (r == 0) return P * (double)(k1 - k0) / n;
    double L = log1p(r);
    return P * exp((k0 - n) * L) * expm1((k1 - k0) * L) / -expm1(-n * L);
}
/* yearly schedule: out[y*3+0]=principal paid, +1 interest paid, +2 closing balance. Returns number of years. */
API int m_amortize_yearly(double P, double annual, int months, double *out, int maxyears) {
    double e = m_emi(P, annual, months), r = annual / 1200.0;
    if (months <= 0 || e != e) return 0;
    int years = (months + 11) / 12; if (years > maxyears) years = maxyears;
    for (int y = 0; y < years; y++) {
        int k0 = y * 12, k1 = k0 + 12 < months ? k0 + 12 : months;
        double pp = loan_principal(P, r, months, k0, k1);
        out[y * 3] = pp; out[y * 3 + 1] = e * (k1 - k0) - pp; out[y * 3 + 2] = loan_balance(P, r, months, k1);
    }
    return years;
}
/* a period in years as whole months, 0 … 12,000 (a cast of something larger to int is undefined, and the loops below
 * run once per month) */
static int months_of(double years) { double m = round(years * 12); return !(m > 0) ? 0 : m > 12000 ? 12000 : (int)m; }
/* SIP (monthly, nominal r/12, optional annual step-up %) or lumpsum. out[2]: invested, value */
/* (1 + a/d)^e — growth at a/d per period over e periods, e.g. 9.5 / 1200 a month. Both the quotient and the sum are
 * rounded, and e periods multiply that rounding by e (1,200 monthly periods: 13 digits left of 16; at −99 % a year,
 * where 1 + a/d is small, fewer): what the division lost (fma gives it exactly) and what the addition lost are put
 * back. Where both are exact nothing changes — 2^10 stays 1024. */
static double growth(double a, double d, double e) {
    double x = a / d, xl = fma(-x, d, a) / d;                     /* a/d   = x + xl */
    double s = 1 + x, b = s - 1, sl = (1 - (s - b)) + (x - b);    /* 1 + x = s + sl */
    double lost = sl + xl, p = pow(s, e);
    return lost == 0 || !(s > 0) || !isfinite(p) ? p : p * (1 + e * lost / s);
}
API void m_sip(double amount, double annual, double years, double stepup, int lump, double *out) {
    if (lump) { out[0] = amount; out[1] = amount * growth(annual, 100, years); return; }
    double i = annual / 1200, v = 0, inv = 0, m = amount;
    int n = months_of(years);
    /* w + w·i, not w·(1 + i): the rounded 1 + i would be off by the same hair in every month */
    for (int k = 0; k < n; k++) { if (k && k % 12 == 0) m *= 1 + stepup / 100; double w = v + m; v = w + w * i; inv += m; }
    out[0] = inv; out[1] = v;
}
/* P after t years at `annual` percent, compounded n times a year (0 = simple interest) */
static double grow(double P, double annual, int n, double t) { return n == 0 ? P * (1 + annual * t / 100) : P * growth(annual, 100.0 * n, n * t); }
/* FD (rd=0) or RD (rd=1, monthly instalment). comp = compounding per year (0 = simple). out[2]: invested, value */
API void m_fd(double amount, double annual, double years, int comp, int rd, double *out) {
    if (!rd) { out[0] = amount; out[1] = grow(amount, annual, comp, years); return; }
    int months = months_of(years); double v = 0;
    for (int k = 0; k < months; k++) v += grow(amount, annual, comp, (double)(months - k) / 12);
    out[0] = amount * months; out[1] = v;
}
/* PPF: one deposit at the start of each year (before 5 April), interest compounded yearly */
API double m_ppf(double yearly, double annual, int years) { double b = 0; if (years > 200) years = 200; for (int y = 0; y < years; y++) b = (b + yearly) * (1 + annual / 100); return b; }
/* EPF, as the EPFO keeps the account: each month 12 % of basic + DA from the member and 12 % from the employer, of
 * which 8.33 % of pay up to Rs 15,000 goes to the pension scheme (EPS) and never reaches this account. Interest is
 * worked out every month on the balance the month opened with (a contribution earns from the month after it) and
 * is credited once, at the end of the year — it does not compound within the year. Pay rises once a year.
 * out[5]: corpus, the member's contributions, the employer's EPF share, the EPS share (not in the corpus), interest */
API void m_epf(double basic, int age, int retire, double balance, double inc, double annual, double *out) {
    double bal = balance, b = basic, own = 0, er_sum = 0, eps_sum = 0, interest = 0;
    int years = retire - age; if (years < 0) years = 0; if (years > 100) years = 100;
    for (int y = 0; y < years; y++) {
        double accrued = 0;
        for (int m = 0; m < 12; m++) {
            accrued += bal * annual / 1200;
            double emp = b * 0.12, eps = (b < 15000 ? b : 15000) * 0.0833, er = b * 0.12 - eps;
            bal += emp + er; own += emp; er_sum += er; eps_sum += eps;
        }
        bal += accrued; interest += accrued;
        b *= 1 + inc / 100;
    }
    out[0] = bal; out[1] = own; out[2] = er_sum; out[3] = eps_sum; out[4] = interest;
}
/* NPS to the age of 60: monthly contributions at the start of each month, monthly rate = annual / 12.
 * out[4]: corpus, monthly pension, lump sum, invested */
API void m_nps(double monthly, int age, double annual, double annuity_pct, double annuity_rate, double *out) {
    int months = (60 - age) * 12; if (months < 0) months = 0; if (months > 1200) months = 1200;
    double c = 0, i = annual / 1200;
    for (int k = 0; k < months; k++) { double w = c + monthly; c = w + w * i; }
    double a = c * annuity_pct / 100;
    out[0] = c; out[1] = a * annuity_rate / 1200; out[2] = c - a; out[3] = monthly * months;
}
/* A loan with a part-prepayment after `when` instalments (0 = before the next one), once or every 12 months from
 * then on. keep_tenure = 0: the instalment stays and the loan ends sooner (the last instalment is what is left);
 * 1: the loan runs its months and the instalment is worked out anew after each prepayment. A prepayment is never
 * more than what is owed. The loan is over when less than half a paisa is left.
 * out[7]: emi, interest without prepaying, interest with it, months taken, the instalment at the end, prepaid in all,
 *         1 when a prepayment (not an instalment) paid the loan off */
API void m_prepay(double P, double annual, int months, double pp, int when, int yearly, int keep_tenure, double *out) {
    double r = annual / 1200, emi = m_emi(P, annual, months), base = r == 0 ? 0 : emi * months - P;   /* no rate: exactly no interest */
    double bal = P, interest = 0, ne = emi, prepaid = 0; int m = 0, ended = 0;
    const double done = 0.005;
    if (emi != emi) { for (int k = 0; k < 7; k++) out[k] = NAN; return; }
    for (;;) {
        int due = yearly ? (m >= when && (m - when) % 12 == 0) : (m == when);
        if (due && bal > done) {
            double x = pp < bal ? pp : bal; bal -= x; prepaid += x;
            if (!(bal > done)) ended = 1;
            if (keep_tenure && months - m > 0 && bal > done) ne = m_emi(bal, annual, months - m);
        }
        if (!(bal > done) || m >= months) break;
        double i = bal * r; interest += i;
        double pr = ne - i; if (pr > bal) pr = bal; bal -= pr; m++;
    }
    out[0] = emi; out[1] = base; out[2] = interest; out[3] = m; out[4] = ne; out[5] = prepaid; out[6] = ended;
}

/* ======================================================================== health & geodesy */
API double m_bmi(double kg, double metres) { return kg / (metres * metres); }
API double m_bmr(int male, double kg, double cm, double age) { return 10 * kg + 6.25 * cm - 5 * age + (male ? 5 : -161); }
API double m_bodyfat(int male, double h, double neck, double waist, double hip) {
    return male ? 495 / (1.0324 - 0.19077 * log10(waist - neck) + 0.15456 * log10(h)) - 450
                : 495 / (1.29579 - 0.35004 * log10(waist + hip - neck) + 0.221 * log10(h)) - 450;
}
/* out[4]: Devine, Robinson, Miller, Hamwi (kg). The formulas count the inches above 5 feet: below it they say
   nothing (NaN) — a height of 140 cm used to get the weight of 152.4 cm. */
API void m_idealweight(int male, double cm, double *out) {
    double in = cm / 2.54 - 60;
    if (in < 0) { if (in > -1e-9) in = 0; else { out[0] = out[1] = out[2] = out[3] = NAN; return; } }
    out[0] = (male ? 50 : 45.5) + 2.3 * in;
    out[1] = (male ? 52 : 49) + (male ? 1.9 : 1.7) * in;
    out[2] = (male ? 56.2 : 53.1) + (male ? 1.41 : 1.36) * in;
    out[3] = (male ? 48 : 45.5) + (male ? 2.7 : 2.2) * in;
}
/* (the great circle and the geodesic of the Coordinates tab are in wasm/geo) */

/* ======================================================================== matrices (more) */
/* out = A + sign·B (same shape) */
API void m_matadd(const double *A, const double *B, int n, double sign, double *out) { for (int i = 0; i < n; i++) out[i] = A[i] + sign * B[i]; }
API void m_transpose(const double *A, int rows, int cols, double *out) { for (int r = 0; r < rows; r++) for (int c = 0; c < cols; c++) out[c * rows + r] = A[r * cols + c]; }
API double m_trace(const double *A, int n) { double s = 0; for (int i = 0; i < n; i++) s += A[i * n + i]; return s; }
/* A^p for square A (p ≥ 0) by repeated squaring. */
API void m_matpow(const double *A, int n, int p, double *out) {
    size_t sz = sizeof(double) * n * n;
    double *base = malloc(sz), *tmp = malloc(sz);
    memcpy(base, A, sz);
    for (int i = 0; i < n * n; i++) out[i] = (i / n == i % n) ? 1 : 0;
    while (p > 0) {
        if (p & 1) { m_matmul(out, n, n, base, n, tmp); memcpy(out, tmp, sz); }
        p >>= 1;
        if (p) { m_matmul(base, n, n, base, n, tmp); memcpy(base, tmp, sz); }
    }
    free(base); free(tmp);
}

/* ======================================================================== calendar */
/* Mon–Fri days in the inclusive day range [a, b] (days since 1970-01-01, which was a Thursday). Closed form. */
static int64_t wd_before(int64_t d) { /* weekdays in [0, d) relative to epoch, d may be negative */
    int64_t w = d >= 0 ? d / 7 : -((-d + 6) / 7), r = d - w * 7; /* 0 ≤ r < 7 */
    int64_t n = w * 5;
    for (int64_t k = 0; k < r; k++) { int dow = (int)((k + 4) % 7); if (dow != 0 && dow != 6) n++; }
    return n;
}
API double m_weekdays(double a, double b) {
    int64_t lo = (int64_t)a, hi = (int64_t)b;
    if (hi < lo) return 0;
    return (double)(wd_before(hi + 1) - wd_before(lo));
}

/* ======================================================================== colour */
static double lin(double c) { c /= 255; return c <= 0.04045 ? c / 12.92 : pow((c + 0.055) / 1.055, 2.4); }
static double delin(double c) { return 255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * pow(c, 1 / 2.4) - 0.055); }
API void m_color(int op, double x, double y, double z, double *out);
static double clip255(double v) { return v != v || v < 0 ? 0 : v > 255 ? 255 : v; }
static int gamut_ok(const double *rgb) { for (int i = 0; i < 3; i++) if (!(rgb[i] >= -1e-6 && rgb[i] <= 255 + 1e-6)) return 0; return 1; }
/* Distance in OKLab (deltaEOK) between an sRGB colour and the OKLCH colour (L in %, C, H°). */
static double delta_ok(const double *rgb, double L, double C, double H) {
    double p[3];
    m_color(2, rgb[0], rgb[1], rgb[2], p);
    double a1 = p[1] * cos(p[2] * M_PI / 180), b1 = p[1] * sin(p[2] * M_PI / 180), a2 = C * cos(H * M_PI / 180), b2 = C * sin(H * M_PI / 180), dl = (p[0] - L) / 100;
    return sqrt(dl * dl + (a1 - a2) * (a1 - a2) + (b1 - b2) * (b1 - b2));
}
/* op 0 RGB→HSL, 1 HSL→RGB, 2 RGB→OKLCH (L in %, C, H°), 3 OKLCH→RGB, 4 relative luminance (WCAG) → out[0],
   5 OKLCH→RGB fitted into sRGB (out needs 5 doubles). */
API void m_color(int op, double x, double y, double z, double *out) {
    if (op == 0) {
        double r = x / 255, g = y / 255, b = z / 255, mx = fmax(r, fmax(g, b)), mn = fmin(r, fmin(g, b)), l = (mx + mn) / 2, h = 0, s = 0;
        if (mx != mn) {
            double d = mx - mn;
            s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
            h = mx == r ? (g - b) / d + (g < b ? 6 : 0) : mx == g ? (b - r) / d + 2 : (r - g) / d + 4;
            h *= 60;
        }
        out[0] = h; out[1] = s * 100; out[2] = l * 100;
    } else if (op == 1) {
        double h = x, s = y / 100, l = z / 100, a = s * fmin(l, 1 - l);
        for (int i = 0; i < 3; i++) {
            int n = i == 0 ? 0 : i == 1 ? 8 : 4;
            double k = fmod(n + h / 30, 12);
            if (k < 0) k += 12;
            out[i] = (l - a * fmax(-1, fmin(fmin(k - 3, 9 - k), 1))) * 255;
        }
    } else if (op == 2) {
        double R = lin(x), G = lin(y), B = lin(z);
        double l = cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B), m = cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B),
               s = cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
        double L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
               bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
        out[0] = L * 100; out[1] = hypot(a, bb); out[2] = fmod(atan2(bb, a) * 180 / M_PI + 360, 360);
    } else if (op == 3) {
        double a = y * cos(z * M_PI / 180), b = y * sin(z * M_PI / 180), Lr = x / 100;
        double l = pow(Lr + 0.3963377774 * a + 0.2158037573 * b, 3), m = pow(Lr - 0.1055613458 * a - 0.0638541728 * b, 3), s = pow(Lr - 0.0894841775 * a - 1.291485548 * b, 3);
        out[0] = delin(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s);
        out[1] = delin(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s);
        out[2] = delin(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s);
    } else if (op == 4) {
        out[0] = 0.2126 * lin(x) + 0.7152 * lin(y) + 0.0722 * lin(z);
    } else if (op == 5) {
        /* OKLCH → sRGB for a colour that may lie outside sRGB: the gamut mapping of CSS Color 4 (section 13.2).
           Lightness and hue are kept and the chroma is reduced by bisection; at each step the colour is also tried
           clipped to sRGB, and the clipped colour is taken as soon as it is closer than a just-noticeable difference
           (0.02 in OKLab) — so a colour that is outside only by the rounding of its text is simply clipped.
           out[0..2] = RGB within 0..255, out[3] = 1 when the colour was outside sRGB, out[4] = the chroma of the result. */
        double L = x < 0 ? 0 : x > 100 ? 100 : x, C = y < 0 || y != y ? 0 : y, H = z, o[3], lab[3];
        const double JND = 0.02, EPS = 0.0001;
        out[3] = 0; out[4] = C;
        if (L >= 100) { out[0] = out[1] = out[2] = 255; out[3] = C > 0; out[4] = 0; return; }
        if (L <= 0) { out[0] = out[1] = out[2] = 0; out[3] = C > 0; out[4] = 0; return; }
        m_color(3, L, C, H, o);
        if (gamut_ok(o)) { for (int i = 0; i < 3; i++) out[i] = clip255(o[i]); return; }
        out[3] = 1;
        double clipped[3], lo = 0, hi = C; int lo_in = 1;
        for (int i = 0; i < 3; i++) clipped[i] = clip255(o[i]);
        if (delta_ok(clipped, L, C, H) >= JND) {
            while (hi - lo > EPS) {
                double chroma = (lo + hi) / 2;
                m_color(3, L, chroma, H, o);
                if (lo_in && gamut_ok(o)) { lo = chroma; continue; }
                for (int i = 0; i < 3; i++) clipped[i] = clip255(o[i]);
                double E = delta_ok(clipped, L, chroma, H);
                if (E < JND) { if (JND - E < EPS) break; lo_in = 0; lo = chroma; }
                else hi = chroma;
            }
        }
        for (int i = 0; i < 3; i++) out[i] = clipped[i];
        m_color(2, clipped[0], clipped[1], clipped[2], lab);
        out[4] = lab[1];
    }
}
/* WCAG 2 contrast ratio between two sRGB colours (1..21). */
API double m_contrast(double r1, double g1, double b1, double r2, double g2, double b2) {
    double a[1], b[1];
    m_color(4, r1, g1, b1, a); m_color(4, r2, g2, b2, b);
    double hi = fmax(a[0], b[0]), lo = fmin(a[0], b[0]);
    return (hi + 0.05) / (lo + 0.05);
}

/* ======================================================================== India: GST invoices */
/* Money is kept in integer paise; every rounding is half away from zero, per line (as invoices are printed). */
/* Rupees → paise: the amount as it is written with 15 digits is rounded, half away from zero. 1.005 is 101 paise,
 * though the double nearest 1.005 lies a hair below it (rupees * 100 + 0.5 gave 100) — the reading of round(x, 2). */
static int64_t paise(double rupees) {
    char buf[40]; snprintf(buf, sizeof buf, "%.15g", fabs(rupees) * 100.0);
    double p = floor(strtod(buf, NULL) + 0.5);
    if (!(p < 9.0e18)) p = 9.0e18;
    return rupees < 0 ? -(int64_t)p : (int64_t)p;
}
static int64_t rdiv(int64_t num, int64_t den) { return num >= 0 ? (num + den / 2) / den : -((-num + den / 2) / den); }

/* lines: n × [qty, rate (₹), discount %, gst %]. intra = 1: CGST + SGST/UTGST (half each), 0: IGST.
 * out_lines: n × [taxable, cgst, sgst, igst] in paise. out: [taxable, cgst, sgst, igst, total, roundoff, grand] paise.
 * GST % is taken in hundredths (0.25 % = 25) so rates like 0.1 / 0.25 / 1.5 / 7.5 are exact. */
API void m_invoice(const double *lines, int n, int intra, int roundoff, int64_t *out_lines, int64_t *out) {
    int64_t T = 0, C = 0, S = 0, I = 0;
    for (int i = 0; i < n; i++) {
        double qty = lines[i * 4], rate = lines[i * 4 + 1], disc = lines[i * 4 + 2], g = lines[i * 4 + 3];
        int64_t gross = paise(qty * rate), d = paise(qty * rate * disc / 100.0), taxable = gross - d;
        int64_t g100 = (int64_t)(g * 100.0 + 0.5); /* rate in hundredths of a percent */
        int64_t c = 0, s = 0, ig = 0;
        if (intra) { c = rdiv(taxable * g100, 20000); s = c; } else ig = rdiv(taxable * g100, 10000);
        out_lines[i * 4] = taxable; out_lines[i * 4 + 1] = c; out_lines[i * 4 + 2] = s; out_lines[i * 4 + 3] = ig;
        T += taxable; C += c; S += s; I += ig;
    }
    int64_t total = T + C + S + I, grand = roundoff ? rdiv(total, 100) * 100 : total;
    out[0] = T; out[1] = C; out[2] = S; out[3] = I; out[4] = total; out[5] = grand - total; out[6] = grand;
}

/* GST on one amount, in whole paise — the arithmetic of an invoice line, and the same backwards.
 * rate: percent, read in thousandths (0.125 % = 125). inclusive = 0: the amount is the value before tax.
 * inclusive = 1: the amount contains the tax; the tax is rounded and the base is what is left, so base + tax give the
 * amount back to the paisa. intra = 1: CGST and SGST, two equal amounts each rounded on its own (the tax is then an
 * even number of paise); 0: IGST. out[5] paise: base, cgst, sgst, igst, total. Returns 1, or 0 when out of range. */
static int64_t rdiv128(__int128 num, __int128 den) { return (int64_t)(num >= 0 ? (num + den / 2) / den : -((-num + den / 2) / den)); }
API int m_gst(double amount, double rate, int inclusive, int intra, int64_t *out) {
    if (!(fabs(amount) <= 1e13) || !(rate >= 0 && rate <= 100)) return 0;
    int64_t a = paise(amount), g = (int64_t)(rate * 1000.0 + 0.5), D = 100000, c = 0, ig = 0;
    __int128 num = (__int128)a * g, den = inclusive ? D + g : D;
    if (intra) c = rdiv128(num, 2 * den); else ig = rdiv128(num, den);
    int64_t tax = 2 * c + ig, base = inclusive ? a - tax : a;
    out[0] = base; out[1] = c; out[2] = c; out[3] = ig; out[4] = base + tax;
    return 1;
}

/* GSTIN: 2-digit state code + 10-char PAN + entity number + 'Z' + check character (mod-36 Luhn variant used by GSTN). */
API int m_gstin_valid(const char *g, int len) {
    static const char *cs = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    if (len != 15) return 0;
    int st = (g[0] - '0') * 10 + (g[1] - '0');
    if (g[0] < '0' || g[0] > '9' || g[1] < '0' || g[1] > '9' || st < 1 || st > 99) return 0;
    for (int i = 2; i < 7; i++) if (g[i] < 'A' || g[i] > 'Z') return 0;          /* PAN: 5 letters */
    for (int i = 7; i < 11; i++) if (g[i] < '0' || g[i] > '9') return 0;        /*      4 digits */
    if (g[11] < 'A' || g[11] > 'Z') return 0;                                   /*      1 letter */
    int sum = 0;
    for (int i = 0; i < 14; i++) {
        const char *p = strchr(cs, g[i]); if (!p || !g[i]) return 0;
        int v = (int)(p - cs) * (i % 2 ? 2 : 1);
        sum += v / 36 + v % 36;
    }
    return cs[(36 - sum % 36) % 36] == g[14];
}

/* ---------------------------------------------------------------------------------------------- a bill split (Bill Splitter)
   Every share in whole paise, as fair as whole paise can be. A person's exact share of the items is a fraction (an item shared by three
   is a third each); each extra — the service charge, a tax, a discount, the round-off, a tip — is shared in proportion to those exact
   shares, or equally among the people who had anything. The columns are rounded cumulatively: the items, the items and the first extra,
   … up to the whole bill — each cumulative column by the largest remainder (each figure the exact one rounded down, the paise left over
   one each to the largest remainders, ties to the earlier person), so that it adds up to its amount; a cell is the difference of two
   cumulative figures. So every person's items and total are within a paisa of the exact ones (rounding each item on its own gave the
   first person every leftover paisa), every cell within two, each row adds up to its total and each column to its amount. Exact in
   __int128 while the numbers fit (any real bill: forty people, a crore of rupees); beyond that, the same in double precision. */
typedef __int128 bs_i128;
static bs_i128 bs_gcd(bs_i128 a, bs_i128 b) { if (a < 0) a = -a; if (b < 0) b = -b; while (b) { bs_i128 t = a % b; a = b; b = t; } return a; }
/* floor(n / d) and its remainder in [0, d), d > 0 */
static bs_i128 bs_floor(bs_i128 n, bs_i128 d, bs_i128 *r) { bs_i128 q = n / d, m = n % d; if (m < 0) { q -= 1; m += d; } *r = m; return q; }
static int bs_mul(bs_i128 a, bs_i128 b, bs_i128 *o) { return !__builtin_mul_overflow(a, b, o); }
static int bs_add(bs_i128 a, bs_i128 b, bs_i128 *o) { return !__builtin_add_overflow(a, b, o); }

/* ni items of `items[i]` paise (none below zero); `parts[i*np + p]` the parts person p had of item i (0: none; 1 each for "shared
   equally"; units for "2 of the 4"); ne extras of `extra[k]` paise, each shared in proportion to what each person had of the items
   (`equal[k]` 0) or equally among the people who had anything (`equal[k]` 1; also when the items are worth nothing). out[np * (2 + ne)]:
   for each person the items, each extra, the total. Returns 0 (exact), 1 (worked out in double precision: numbers beyond __int128),
   -1 when an item has no one, -2 when no one had anything, -4 when an item is below zero. */
API int m_bill_split(int ni, int np, const int64_t *items, const int32_t *parts, int ne, const int64_t *extra, const int32_t *equal, int64_t *out) {
    if (ni < 0 || np <= 0 || ne < 0) return -2;
    const int W = 2 + ne;
    int rc = 0, ntook = 0;
    int *took = calloc((size_t)np, sizeof(int));
    for (int i = 0; i < ni && !rc; i++) {
        int64_t s = 0;
        for (int p = 0; p < np; p++) if (parts[i * np + p] > 0) { s += parts[i * np + p]; took[p] = 1; }
        if (!s) rc = -1;
    }
    for (int i = 0; i < ni && !rc; i++) if (items[i] < 0) rc = -4;
    for (int p = 0; p < np; p++) ntook += took[p];
    if (!rc && !ntook) { if (ne) rc = -2; else for (int k = 0; k < np * W; k++) out[k] = 0; }
    if (rc || !ntook) { free(took); return rc; }

    int64_t *R = malloc(sizeof(int64_t) * (size_t)np * (size_t)(ne + 1));   /* the cumulative figures, person by column */
    bs_i128 *rem = malloc(sizeof(bs_i128) * (size_t)np);
    double *remd = malloc(sizeof(double) * (size_t)np);
    unsigned char *got = malloc((size_t)np);
    int64_t It = 0;
    for (int i = 0; i < ni; i++) It += items[i];

    /* exact: L = the lcm of the items' part counts; a[p] = p's items × L; D = L × It × (people who had anything) */
    int ok = 1;
    bs_i128 L = 1, WI = 0, D = 1;
    bs_i128 *a = calloc((size_t)np, sizeof(bs_i128));
    for (int i = 0; i < ni && ok; i++) {
        int64_t s = 0;
        for (int p = 0; p < np; p++) if (parts[i * np + p] > 0) s += parts[i * np + p];
        bs_i128 g = bs_gcd(L, s);
        ok = bs_mul(L / g, s, &L) && L < ((bs_i128)1 << 100);
    }
    for (int i = 0; i < ni && ok; i++) {
        int64_t s = 0;
        for (int p = 0; p < np; p++) if (parts[i * np + p] > 0) s += parts[i * np + p];
        bs_i128 per = L / s, t;
        for (int p = 0; p < np && ok; p++) if (parts[i * np + p] > 0)
            ok = bs_mul((bs_i128)items[i] * parts[i * np + p], per, &t) && bs_add(a[p], t, &a[p]);
    }
    for (int p = 0; p < np && ok; p++) ok = bs_add(WI, a[p], &WI);
    if (ok) ok = It > 0 ? bs_mul(WI, ntook, &D) : (D = ntook, 1);
    bs_i128 P = 0, Q = 0;                 /* the extras so far: shared in proportion, shared equally */
    for (int j = 0; j <= ne && ok; j++) {
        if (j) { if (equal[j - 1] || It == 0) Q += extra[j - 1]; else P += extra[j - 1]; }
        bs_i128 sum = 0;
        for (int p = 0; p < np && ok; p++) {
            /* p's cumulative exact share × D: a_p × (It + P) × ntook + Q × took_p × WI (or Q × took_p when the items are worth nothing) */
            bs_i128 n = 0, t;
            if (It > 0) ok = bs_mul(a[p], (bs_i128)It + P, &n) && bs_mul(n, ntook, &n) && bs_mul(Q * took[p], WI, &t) && bs_add(n, t, &n);
            else n = Q * took[p];
            if (!ok) break;
            int64_t q = (int64_t)bs_floor(n, D, &rem[p]);
            R[p * (ne + 1) + j] = q; sum += q;
        }
        if (!ok) break;
        int64_t left = (int64_t)((bs_i128)It + P + Q - sum);
        for (int p = 0; p < np; p++) got[p] = 0;
        for (; left > 0; left--) {
            int b = -1;
            for (int p = 0; p < np; p++) if (!got[p] && (b < 0 || rem[p] > rem[b])) b = p;
            if (b < 0) break;
            R[b * (ne + 1) + j] += 1; got[b] = 1;
        }
    }
    if (!ok) {
        /* the same in double precision */
        rc = 1;
        double *I = calloc((size_t)np, sizeof(double));
        for (int i = 0; i < ni; i++) {
            int64_t s = 0;
            for (int p = 0; p < np; p++) if (parts[i * np + p] > 0) s += parts[i * np + p];
            for (int p = 0; p < np; p++) if (parts[i * np + p] > 0) I[p] += (double)items[i] * parts[i * np + p] / (double)s;
        }
        double Pd = 0, Qd = 0;
        for (int j = 0; j <= ne; j++) {
            if (j) { if (equal[j - 1] || It == 0) Qd += (double)extra[j - 1]; else Pd += (double)extra[j - 1]; }
            int64_t sum = 0;
            for (int p = 0; p < np; p++) {
                double k = (It > 0 ? I[p] + I[p] * Pd / (double)It : 0) + Qd * took[p] / ntook, f = floor(k);
                R[p * (ne + 1) + j] = (int64_t)f; remd[p] = k - f; sum += (int64_t)f;
            }
            int64_t left = It + (int64_t)Pd + (int64_t)Qd - sum;
            if (left > np) left = np;
            for (int p = 0; p < np; p++) got[p] = 0;
            for (; left > 0; left--) {
                int b = -1;
                for (int p = 0; p < np; p++) if (!got[p] && (b < 0 || remd[p] > remd[b])) b = p;
                if (b < 0) break;
                R[b * (ne + 1) + j] += 1; got[b] = 1;
            }
            for (; left < 0; left++) {         /* a floor one too high by rounding (a share a hair above a whole paisa): taken back */
                int b = -1;
                for (int p = 0; p < np; p++) if (!got[p] && (b < 0 || remd[p] < remd[b])) b = p;
                if (b < 0) break;
                R[b * (ne + 1) + j] -= 1; got[b] = 1;
            }
        }
        free(I);
    }
    for (int p = 0; p < np; p++) {
        const int64_t *r = R + p * (ne + 1);
        out[p * W] = r[0];
        for (int k = 0; k < ne; k++) out[p * W + 1 + k] = r[k + 1] - r[k];
        out[p * W + 1 + ne] = r[ne];
    }
    free(a); free(R); free(rem); free(remd); free(got); free(took);
    return rc;
}

/* ---------------------------------------------------------------------------------------------- a trip's expenses (Trip Settle-Up)
   Every share in whole paise, rounded as the Bill Splitter rounds them. ne expenses of amount[e] paise (a refund below zero), each
   shared among np people by the weights w[e * np + p] — equally (1 each for those who shared it), by shares (2 : 1 : 1), by
   percentages (in basis points) — or, where exact[e] is 1, by exact amounts (w each person's paise, adding up to the amount). The
   columns are rounded cumulatively: after each expense every person's exact share of the expenses so far is rounded down and the paise
   left over go one each to the largest remainders, ties to the earlier person; a cell is the difference of two cumulative figures. So
   each person's total is within a paisa of the exact one, every cell within two (an exact amount stays as it was given), and each
   expense adds up to its amount. out[ne * np + np]: the cells expense by expense, then each person's total. Returns 0 (exact in
   __int128), 1 (worked out in double precision: numbers beyond __int128), -1 an expense shared by no one, -3 exact amounts that do not
   add up to their expense, -4 a weight below zero. */
API int m_trip_split(int ne, int np, const int64_t *amount, const int64_t *w, const int32_t *exact, int64_t *out) {
    if (ne < 0 || np <= 0) return -1;
    for (int e = 0; e < ne; e++) {
        int64_t s = 0; int any = 0;
        for (int p = 0; p < np; p++) {
            int64_t x = w[(size_t)e * np + p];
            if (!exact[e] && x < 0) return -4;
            if (x) any = 1;
            s += x;
        }
        if (exact[e]) { if (s != amount[e]) return -3; }
        else if (!any) return -1;
    }
    int rc = 0, ok = 1;
    int64_t *C = calloc((size_t)np, sizeof(int64_t)), *prev = calloc((size_t)np, sizeof(int64_t));
    bs_i128 *a = calloc((size_t)np, sizeof(bs_i128)), *rem = calloc((size_t)np, sizeof(bs_i128));
    unsigned char *got = malloc((size_t)np);
    /* exact: L = the lcm of the weights' sums; a[p] = p's exact share of the expenses so far × L */
    bs_i128 L = 1;
    for (int e = 0; e < ne && ok; e++) if (!exact[e]) {
        int64_t s = 0;
        for (int p = 0; p < np; p++) s += w[(size_t)e * np + p];
        bs_i128 g = bs_gcd(L, s);
        ok = bs_mul(L / g, s, &L) && L < ((bs_i128)1 << 100);
    }
    int64_t T = 0;
    for (int e = 0; e < ne && ok; e++) {
        int64_t s = 0;
        if (!exact[e]) for (int p = 0; p < np; p++) s += w[(size_t)e * np + p];
        bs_i128 per = exact[e] ? L : L / s, t;
        for (int p = 0; p < np && ok; p++) {
            int64_t x = w[(size_t)e * np + p];
            if (!x) continue;
            ok = bs_mul(exact[e] ? (bs_i128)x : (bs_i128)amount[e] * x, per, &t) && bs_add(a[p], t, &a[p]);
        }
        if (!ok) break;
        T += amount[e];
        int64_t sum = 0;
        for (int p = 0; p < np; p++) { C[p] = (int64_t)bs_floor(a[p], L, &rem[p]); sum += C[p]; got[p] = 0; }
        for (int64_t left = T - sum; left > 0; left--) {
            int b = -1;
            for (int p = 0; p < np; p++) if (!got[p] && (b < 0 || rem[p] > rem[b])) b = p;
            if (b < 0) break;
            C[b] += 1; got[b] = 1;
        }
        for (int p = 0; p < np; p++) { out[(size_t)e * np + p] = C[p] - prev[p]; prev[p] = C[p]; }
    }
    if (!ok) {
        /* the same in double precision */
        rc = 1;
        double *A = calloc((size_t)np, sizeof(double)), *rd = malloc(sizeof(double) * (size_t)np);
        for (int p = 0; p < np; p++) prev[p] = 0;
        T = 0;
        for (int e = 0; e < ne; e++) {
            int64_t s = 0;
            if (!exact[e]) for (int p = 0; p < np; p++) s += w[(size_t)e * np + p];
            for (int p = 0; p < np; p++) {
                int64_t x = w[(size_t)e * np + p];
                A[p] += exact[e] ? (double)x : (double)amount[e] * (double)x / (double)s;
            }
            T += amount[e];
            int64_t sum = 0;
            for (int p = 0; p < np; p++) { double f = floor(A[p]); C[p] = (int64_t)f; rd[p] = A[p] - f; sum += C[p]; got[p] = 0; }
            int64_t left = T - sum;
            if (left > np) left = np;
            for (; left > 0; left--) {
                int b = -1;
                for (int p = 0; p < np; p++) if (!got[p] && (b < 0 || rd[p] > rd[b])) b = p;
                if (b < 0) break;
                C[b] += 1; got[b] = 1;
            }
            for (; left < 0; left++) {         /* a floor one too high by rounding: taken back */
                int b = -1;
                for (int p = 0; p < np; p++) if (!got[p] && (b < 0 || rd[p] < rd[b])) b = p;
                if (b < 0) break;
                C[b] -= 1; got[b] = 1;
            }
            for (int p = 0; p < np; p++) { out[(size_t)e * np + p] = C[p] - prev[p]; prev[p] = C[p]; }
        }
        free(A); free(rd);
    }
    for (int p = 0; p < np; p++) out[(size_t)ne * np + p] = prev[p];
    free(C); free(prev); free(a); free(rem); free(got);
    return rc;
}

/* ---------------------------------------------------------------------------------------------- who pays whom (Trip Settle-Up)
   The fewest payments that settle n balances (paise: above zero is owed money, below zero owes; they add up to zero). With k people
   not settled the fewest is k − g, g the most groups into which they can be cut whose balances each add up to zero (each group settles
   in one payment fewer than its people, and no fewer: a group with a part of it adding up to zero would make two groups). For k up to
   20 a search over every subset finds g — the most groups of a subset is the most of the subset without one of its people, one more
   when the subset itself adds up to zero —, and the groups are read back from it. Beyond 20 people: pairs whose balances cancel, then
   everyone else as one group — never more than k − 1 payments. In each group its largest debtor pays its largest creditor until all
   are settled (ties to the earlier person); every payment goes from one who owes to one who is owed, so the money moved is the least
   too. out[3 × (n − 1)]: payer, payee, paise; info[0] 1 when the number is proven the fewest, info[1] the groups. Returns the number of
   payments, -1 when the balances do not add up to zero, -2 when n is not 1 – 4096. */
API int m_settle(int n, const int64_t *bal, int64_t *out, int32_t *info) {
    if (n < 1 || n > 4096) return -2;
    bs_i128 total = 0;
    for (int i = 0; i < n; i++) total += bal[i];
    if (total != 0) return -1;
    int k = 0;
    int *idx = malloc(sizeof(int) * (size_t)n);
    for (int i = 0; i < n; i++) if (bal[i]) idx[k++] = i;
    info[0] = 1; info[1] = 0;
    if (!k) { free(idx); return 0; }
    int64_t *r = malloc(sizeof(int64_t) * (size_t)k);
    int *grp = malloc(sizeof(int) * (size_t)k);
    for (int i = 0; i < k; i++) r[i] = bal[idx[i]];
    int ng = 0;
    if (k <= 20) {
        size_t M = (size_t)1 << k;
        int64_t *S = malloc(sizeof(int64_t) * M);
        unsigned char *D = malloc(M);
        S[0] = 0; D[0] = 0;
        for (size_t m = 1; m < M; m++) {
            S[m] = S[m & (m - 1)] + r[__builtin_ctz((unsigned)m)];
            unsigned char best = 0;
            for (size_t q = m; q; q &= q - 1) { unsigned char v = D[m ^ (q & (~q + 1))]; if (v > best) best = v; }
            D[m] = (unsigned char)(best + (S[m] == 0));
        }
        /* the groups read back: down from everyone, a person at a time, keeping the most groups; a new group begins at each subset that
           adds up to zero */
        int g = 0;
        for (size_t m = M - 1; m; ) {
            if (S[m] == 0) g = ng++;
            unsigned char want = (unsigned char)(D[m] - (S[m] == 0));
            int pick = -1;
            for (size_t q = m; q; q &= q - 1) { size_t bit = q & (~q + 1); if (D[m ^ bit] == want) { pick = __builtin_ctz((unsigned)bit); break; } }
            if (pick < 0) break;                 /* (cannot happen) */
            grp[pick] = g;
            m ^= (size_t)1 << pick;
        }
        free(S); free(D);
    } else {
        info[0] = 0;
        for (int i = 0; i < k; i++) grp[i] = -1;
        for (int i = 0; i < k; i++) if (grp[i] < 0 && r[i] < 0)
            for (int j = 0; j < k; j++) if (grp[j] < 0 && r[j] == -r[i]) { grp[i] = grp[j] = ng++; break; }
        int rest = -1;
        for (int i = 0; i < k; i++) if (grp[i] < 0) { if (rest < 0) rest = ng++; grp[i] = rest; }
    }
    info[1] = ng;
    int count = 0;
    for (int G = 0; G < ng; G++) {
        for (;;) {
            int d = -1, c = -1;
            for (int i = 0; i < k; i++) if (grp[i] == G) {
                if (r[i] < 0 && (d < 0 || r[i] < r[d])) d = i;
                if (r[i] > 0 && (c < 0 || r[i] > r[c])) c = i;
            }
            if (d < 0 || c < 0) break;
            int64_t x = -r[d] < r[c] ? -r[d] : r[c];
            out[3 * count] = idx[d]; out[3 * count + 1] = idx[c]; out[3 * count + 2] = x; count++;
            r[d] += x; r[c] -= x;
        }
    }
    free(idx); free(r); free(grp);
    return count;
}

/* ---------------------------------------------------------------------------------------------- the sun (World Clock)
   Sunrise, sunset and solar noon by NOAA's solar formulas (Meeus), as astral 3.2 computes them: the event's time refined in two
   passes, the horizon at 90° + the sun's apparent radius (32′ ÷ 2) + astral's refraction at that zenith, latitudes beyond ±89.8°
   taken as ±89.8°. For the UTC date y-m-d at latitude lat, longitude lon (east positive): out[0] sunrise, out[1] sunset (NaN
   where there is none), out[2] solar noon — minutes after 0:00 UTC of that date (below 0 or above 1440 for an event on the day
   before or after). Returns 0; 1 when the sun stays above the horizon all day (no rise or set), -1 when it stays below. */
#define SUN_D2R (3.14159265358979323846 / 180.0)
static double sun_jday(int y, int m, int d) {           /* the Julian day at the start of the date (Gregorian) */
    if (m <= 2) { y -= 1; m += 12; }
    int a = y / 100, b = 2 - a + a / 4;
    return (double)(long)(365.25 * (y + 4716)) + (double)(long)(30.6001 * (m + 1)) + d + b - 1524.5;
}
static void sun_terms(double jc, double *decl, double *eqt) {
    double l0 = fmod(280.46646 + jc * (36000.76983 + 0.0003032 * jc), 360.0);
    double m = 357.52911 + jc * (35999.05029 - 0.0001537 * jc), mr = m * SUN_D2R;
    double e = 0.016708634 - jc * (0.000042037 + 0.0000001267 * jc);
    double c = sin(mr) * (1.914602 - jc * (0.004817 + 0.000014 * jc)) + sin(mr + mr) * (0.019993 - 0.000101 * jc) + sin(mr + mr + mr) * 0.000289;
    double omega = 125.04 - 1934.136 * jc;
    double lambda = l0 + c - 0.00569 - 0.00478 * sin(omega * SUN_D2R);
    double secs = 21.448 - jc * (46.815 + jc * (0.00059 - jc * 0.001813));
    double eps = 23.0 + (26.0 + secs / 60.0) / 60.0 + 0.00256 * cos(omega * SUN_D2R);
    *decl = asin(sin(eps * SUN_D2R) * sin(lambda * SUN_D2R)) / SUN_D2R;
    double y = tan(eps * SUN_D2R / 2.0); y *= y;
    double l2 = 2.0 * l0 * SUN_D2R;
    *eqt = 4.0 * (y * sin(l2) - 2.0 * e * sin(mr) + 4.0 * e * y * sin(mr) * cos(l2) - 0.5 * y * y * sin(2.0 * l2) - 1.25 * e * e * sin(mr + mr)) / SUN_D2R;
}
/* astral's refraction at a zenith angle (degrees) */
static double sun_refraction(double zenith) {
    double el = 90.0 - zenith, r = 0;
    if (el >= 85.0) return 0;
    double te = tan(el * SUN_D2R);
    if (el > 5.0) r = 58.1 / te - 0.07 / (te * te * te) + 0.000086 / (te * te * te * te * te);
    else if (el > -0.575) r = 1735.0 + el * (-518.2 + el * (103.4 + el * (-12.79 + el * 0.711)));
    else r = -20.774 / te;
    return r / 3600.0;
}
/* one event: 0 found (*t minutes), 1 the sun never goes down to the horizon, -1 it never comes up to it */
static int sun_event(double jd, double lat, double lon, int rising, double *t) {
    double zen = 90.0 + 32.0 / 120.0;
    zen += sun_refraction(zen);
    double adj = 0;
    for (int k = 0; k < 2; k++) {
        double decl, eqt;
        sun_terms((jd + adj - 2451545.0) / 36525.0, &decl, &eqt);
        double h = (cos(zen * SUN_D2R) - sin(lat * SUN_D2R) * sin(decl * SUN_D2R)) / (cos(lat * SUN_D2R) * cos(decl * SUN_D2R));
        if (h > 1.0) return -1;
        if (h < -1.0) return 1;
        double ha = acos(h) / SUN_D2R;
        double off = (-lon - (rising ? ha : -ha)) * 4.0 - eqt;
        if (off < -720.0) off += 1440.0;
        *t = 720.0 + off;
        adj = *t / 1440.0;
    }
    return 0;
}
API int m_sun(int y, int mo, int d, double lat, double lon, double *out) {
    if (lat > 89.8) lat = 89.8;
    if (lat < -89.8) lat = -89.8;
    double jd = sun_jday(y, mo, d), decl, eqt;
    sun_terms((jd - 2451545.0) / 36525.0, &decl, &eqt);
    out[2] = 720.0 - 4.0 * lon - eqt;
    int a = sun_event(jd, lat, lon, 1, &out[0]), b = sun_event(jd, lat, lon, 0, &out[1]);
    if (a) out[0] = NAN;
    if (b) out[1] = NAN;
    if (!a && !b) return 0;
    /* no rise or no set: up all day when the sun at noon stands above the horizon */
    return 90.0 - fabs(lat - decl) > -(32.0 / 120.0 + sun_refraction(90.0 + 32.0 / 120.0)) ? 1 : -1;
}
