#!/usr/bin/env node
// The UIDAI keys the Aadhaar & e-Invoice QR Verifier checks the Secure QR with → src/lib/idqr-keys.json.
// Each certificate of scripts/data/idqr/ (see its README for where each came from and how it was checked) is read by
// node:crypto: its subject, issuer, validity, SHA-256 fingerprint and its public key as SubjectPublicKeyInfo (what
// WebCrypto imports). PINNED: certificates known by their fingerprint only — a copy added in the tab, or found in an
// e-Aadhaar PDF's signature, is trusted when its fingerprint is one of these.
// Run: node scripts/make-idqr-keys.mjs
import { X509Certificate } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dir = join(root, 'scripts', 'data', 'idqr');

/** [file, id, the name the page shows] */
const FILES = [
  ['uidai_prod_cdup.pem', 'uidai-2017', 'UIDAI’s key of 2017 – 2020'],
  ['uidai_offline_publickey_26022021.pem', 'uidai-2021', 'UIDAI’s key of 2021 – 2024'],
  ['uidai_offline_publickey_17022026.pem', 'uidai-2024', 'UIDAI’s key of 2024 – 2026'],
];
/** Known by fingerprint only (the file could not be fetched): see scripts/data/idqr/README.md. */
const PINNED = [
  {
    id: 'uidai-2026', name: 'UIDAI’s key of 2026 – 2029', cn: 'DS Unique Identification Authority of India 06', to: '2029-02-03',
    file: 'uidai_offline_publickey_2026.cer',
    sha256: 'E0:30:4B:9E:61:EE:36:40:EC:DD:AE:2D:B4:B6:17:F2:E2:67:8F:57:DB:C2:82:6C:2F:86:AC:5C:04:F2:77:DF',
  },
];

const cnOf = (dn) => (dn.split('\n').find((l) => l.startsWith('CN=')) || '').slice(3);
const day = (s) => new Date(s).toISOString().slice(0, 10);
const keys = FILES.map(([file, id, name]) => {
  const c = new X509Certificate(readFileSync(join(dir, file)));
  const spki = c.publicKey.export({ type: 'spki', format: 'der' });
  if (c.publicKey.asymmetricKeyType !== 'rsa') throw new Error(`${file}: not an RSA key`);
  return {
    id, name, cn: cnOf(c.subject), issuer: cnOf(c.issuer), from: day(c.validFrom), to: day(c.validTo),
    sha256: c.fingerprint256, bits: c.publicKey.asymmetricKeyDetails.modulusLength, file: file.replace(/\.pem$/, '.cer'),
    spki: spki.toString('base64'),
  };
});
for (const p of PINNED) if (keys.some((k) => k.sha256 === p.sha256)) throw new Error(`${p.id} is bundled already: take it out of PINNED`);
const out = join(root, 'src', 'lib', 'idqr-keys.json');
writeFileSync(out, JSON.stringify({ keys, pinned: PINNED }, null, 1) + '\n');
console.log(`${keys.length} keys and ${PINNED.length} pinned fingerprint(s) → ${out}`);
for (const k of keys) console.log(`  ${k.id}  ${k.cn}  ${k.from} – ${k.to}  ${k.sha256}`);
