# UIDAI's certificates for the Aadhaar Secure QR (the Aadhaar & e-Invoice QR Verifier)

UIDAI signs the Secure QR printed on Aadhaar cards and letters and in e-Aadhaar PDFs (SHA-256 with RSA). These are the
public certificates of its signing keys, as UIDAI publishes them on its "Data and Downloads" page
(uidai.gov.in → Ecosystem → Data and Downloads → "Public key certificate details for validating the digital signature of
Aadhaar Paperless Offline e-KYC and Secure QR Code"). That host cannot be reached from where this was made, so the files
were taken from open-source projects that carry them, and checked as below.

| File | Subject (CN) | Valid | SHA-256 fingerprint | Where it came from | How it was checked |
|---|---|---|---|---|---|
| `uidai_prod_cdup.pem` | DS UNIQUE IDENTIFICATION AUTHORITY OF INDIA 4 (e-Mudhra) | 8 Jun 2017 – 7 Jun 2020 | `FC:F3:1A:3F:89:21:16:15:EB:D5:D4:49:AC:33:D8:D3:81:F6:54:D2:E2:D1:50:37:D5:CC:8D:4A:EB:72:F8:36` | UIDAI's `uidai_prod_cdup.cer`, as the Anon Aadhaar project carries it (npm `aa-circuits` 0.0.1, `assets/`, MIT) | it verifies the signature of UIDAI's own published test QR (Sumit Kumar, `tests/fixtures/idqr/uidai-sample.txt`) |
| `uidai_offline_publickey_26022021.pem` | DS UNIQUE IDENTIFICATION AUTHORITY OF INDIA 05 ((n)Code Solutions CA 2014) | 26 Feb 2021 – 27 Feb 2024 | `E0:F0:F8:69:D3:2E:FC:7E:80:FA:E2:22:37:17:A5:6D:CF:8B:61:6F:82:0B:54:2A:49:E5:BD:5A:BF:1C:0F:7D` | `@anon-aadhaar/react` 2.4.3 (`src/publicKeys.ts`, MIT) | the same fingerprint is listed by `itxshakil/aadhaar-offline` (docs/installation.md, MIT), "as checked on UIDAI's page on 2026-10-10" |
| `uidai_offline_publickey_17022026.pem` | DS Unique Identification Authority of India 05 ((n)Code Solutions Sub-CA for DSC 2022) | 21 Feb 2024 – 16 Feb 2026 | `00:57:3C:69:2C:F0:4F:BE:E1:13:AE:5F:D5:2F:2A:65:4D:36:1B:F8:EE:4D:06:C4:60:08:90:6B:36:DF:81:69` | `@anon-aadhaar/react` 2.4.3 | listed by `itxshakil/aadhaar-offline` the same way |

**UIDAI's 2026 certificate** (`uidai_offline_publickey_2026.cer`, "DS Unique Identification Authority of India 06", valid
to 3 Feb 2029, SHA-256 `E0:30:4B:9E:61:EE:36:40:EC:DD:AE:2D:B4:B6:17:F2:E2:67:8F:57:DB:C2:82:6C:2F:86:AC:5C:04:F2:77:DF`
as `itxshakil/aadhaar-offline` lists it) could not be fetched: only its fingerprint is pinned
(`scripts/make-idqr-keys.mjs`). A copy of it added in the tab — or found in an e-Aadhaar PDF's own signature — is used
only when its fingerprint is that one. To bundle it: put the file here as `uidai_offline_publickey_2026.pem` (PEM), move
its line in the script from `PINNED` to `FILES`, run `node scripts/make-idqr-keys.mjs`, both suites.

Public certificates are public data; they are kept here so the build can check them, and `src/lib/idqr-keys.json` (made by
the script) is what the site carries.
