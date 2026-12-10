// The native reference of the Duplicate Photo Finder's hash: Meta's own PDQ (ThreatExchange's C++, as the pdqhash 0.2.9
// package carries it) run on pictures given on stdin — each u32 width, u32 height (little-endian), then width × height × 3
// RGB bytes. For each it prints a line of JSON: the quality and the eight dihedral hashes as hex, the 16 words of 16 bits of
// each hash written low byte first (the layout p_pdq of wasm/imgproc/pdq.c writes). Built by scripts/make-dupphotos-reference.py.
#include <pdq/cpp/hashing/pdqhashing.h>
#include <cstdint>
#include <cstdio>
#include <vector>

using namespace facebook::pdq::hashing;

static bool readAll(void *p, size_t n) { return fread(p, 1, n, stdin) == n; }

static void put(const Hash256 &h) {
  printf("\"");
  for (int k = 0; k < 16; k++) printf("%02x%02x", h.w[k] & 0xff, (h.w[k] >> 8) & 0xff);
  printf("\"");
}

int main() {
  uint32_t dims[2];
  while (readAll(dims, 8)) {
    int w = (int)dims[0], h = (int)dims[1];
    std::vector<uint8_t> rgb((size_t)w * h * 3);
    if (!readAll(rgb.data(), rgb.size())) return 1;
    std::vector<float> b1((size_t)w * h + 1), b2((size_t)w * h + 1);
    if (w > 0 && h > 0)
      fillFloatLumaFromRGB(rgb.data(), rgb.data() + 1, rgb.data() + 2, h, w, w * 3, 3, b1.data());
    static float a64[64][64], t16[16][64], o16[16][16], x16[16][16];
    Hash256 hs[8];
    int quality = 0;
    pdqDihedralHash256esFromFloatLuma(b1.data(), b2.data(), h, w, a64, t16, o16, x16, &hs[0], &hs[1], &hs[2], &hs[3],
                                      &hs[4], &hs[5], &hs[6], &hs[7], quality);
    printf("{\"q\":%d,\"h\":[", quality);
    for (int t = 0; t < 8; t++) { if (t) printf(","); put(hs[t]); }
    printf("]}\n");
    fflush(stdout);
  }
  return 0;
}
