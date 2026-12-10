#!/usr/bin/env python3
"""Fixtures for the Aadhaar Offline e-KYC Reader (#189).

Builds offline-paperless-e-KYC-shaped XML documents, signs them with an ENVELOPED
XMLDSig the way UIDAI's offline files are signed (RSA-SHA256, SHA-256 digest,
Reference URI="" with an enveloped-signature transform), packs them into
share-code-protected ZIPs (WinZip-AES and classic ZipCrypto), and records the
exact canonical bytes + expected fields as truth.json.

The canonicalisation reference is **libxml2** (through lxml): every byte the
devcore engine must reproduce is captured here from libxml2's own C14N.

The signing key is a SELF-GENERATED TEST key — never UIDAI's. Its certificate is
written to the fixtures so the tests can add it as a key and verify against it;
UIDAI's real public keys stay bundled in the tab for genuine files.

Needs: lxml, cryptography, pyzipper, Pillow, and the `zip` CLI (Info-ZIP) for ZipCrypto.
Run:  python3 scripts/make-idekyc-fixtures.py
"""
import base64
import hashlib
import json
import os
import subprocess
import tempfile

from lxml import etree
from cryptography import x509
from cryptography.x509.oid import NameOID
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import rsa, padding
import datetime as dt
import pyzipper

DS = "http://www.w3.org/2000/09/xmldsig#"
C14N_INC = "http://www.w3.org/TR/2001/REC-xml-c14n-20010315"
C14N_EXC = "http://www.w3.org/2001/10/xml-exc-c14n#"
ENVELOPED = "http://www.w3.org/2000/09/xmldsig#enveloped-signature"
RSA_SHA256 = "http://www.w3.org/2001/04/xmldsig-more#rsa-sha256"
RSA_SHA1 = "http://www.w3.org/2000/09/xmldsig#rsa-sha1"
SHA256 = "http://www.w3.org/2001/04/xmlenc#sha256"
SHA1 = "http://www.w3.org/2000/09/xmldsig#sha1"

OUT = os.path.join(os.path.dirname(__file__), "..", "tests", "fixtures", "idekyc")
def _test_jpeg():
    """A real, small, decodable JPEG (a made-up portrait-shaped gradient — not a real face)."""
    from PIL import Image
    import io
    w, h = 48, 60
    img = Image.new("RGB", (w, h))
    px = img.load()
    for y in range(h):
        for x in range(w):
            px[x, y] = ((x * 255) // w, (y * 255) // h, 128)
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=85)
    return buf.getvalue()


JPEG = _test_jpeg()


def gen_key_and_cert(cn):
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    name = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, cn)])
    now = dt.datetime(2026, 1, 1, tzinfo=dt.timezone.utc)
    cert = (
        x509.CertificateBuilder()
        .subject_name(name)
        .issuer_name(name)
        .public_key(key.public_key())
        .serial_number(x509.random_serial_number())
        .not_valid_before(now)
        .not_valid_after(now + dt.timedelta(days=3650))
        .sign(key, hashes.SHA256())
    )
    return key, cert


def iterate(value, last_digit):
    """UIDAI's offline hash: SHA-256 of value+shareCode, as hex, repeated N times
    where N = last digit of the Aadhaar (0 and 1 both mean once)."""
    n = max(1, int(last_digit))
    s = value
    for _ in range(n):
        s = hashlib.sha256(s.encode("utf-8")).hexdigest()
    return s


def build_data(fields, prefix_sig):
    """The signed data document, without its Signature yet.
    prefix_sig only affects how the Signature namespace is written later."""
    root = etree.Element("OfflinePaperlessKyc", referenceId=fields["referenceId"])
    uid = etree.SubElement(root, "UidData")
    etree.SubElement(uid, "Poi", name=fields["name"], dob=fields["dob"],
                     gender=fields["gender"], m=fields["m"], e=fields["e"])
    etree.SubElement(uid, "Poa", **fields["poa"])
    etree.SubElement(uid, "Pht").text = fields["photo"]
    return root


def doc_c14n(root, exclusive):
    """Enveloped transform (remove any Signature) then C14N the whole document."""
    r = etree.fromstring(etree.tostring(root))
    for s in r.findall("{%s}Signature" % DS):
        r.remove(s)
    return etree.tostring(r, method="c14n", exclusive=exclusive)


def sign(fields, key, *, si_exclusive, ref_c14n, prefix):
    """Produce (signed_root, info) for one variant.

    si_exclusive: SignedInfo CanonicalizationMethod — exclusive (True) / inclusive (False).
    ref_c14n:   the doc canonicalisation the Reference implies — 'inc' (enveloped only,
                default inclusive c14n), 'exc' (enveloped + exc-c14n transform),
                'inc_explicit' (enveloped + inclusive c14n transform).
    prefix:     'ds' → prefixed ds:Signature; '' → default-namespace Signature.
    """
    root = build_data(fields, prefix)
    exclusive_doc = ref_c14n == "exc"
    dc = doc_c14n(root, exclusive_doc)
    digest = base64.b64encode(hashlib.sha256(dc).digest()).decode()

    nsmap = {None: DS} if prefix == "" else {prefix: DS}
    sig = etree.SubElement(root, "{%s}Signature" % DS, nsmap=nsmap)
    si = etree.SubElement(sig, "{%s}SignedInfo" % DS)
    etree.SubElement(si, "{%s}CanonicalizationMethod" % DS,
                     Algorithm=C14N_EXC if si_exclusive else C14N_INC)
    etree.SubElement(si, "{%s}SignatureMethod" % DS, Algorithm=RSA_SHA256)
    ref = etree.SubElement(si, "{%s}Reference" % DS, URI="")
    trs = etree.SubElement(ref, "{%s}Transforms" % DS)
    etree.SubElement(trs, "{%s}Transform" % DS, Algorithm=ENVELOPED)
    if ref_c14n == "exc":
        etree.SubElement(trs, "{%s}Transform" % DS, Algorithm=C14N_EXC)
    elif ref_c14n == "inc_explicit":
        etree.SubElement(trs, "{%s}Transform" % DS, Algorithm=C14N_INC)
    etree.SubElement(ref, "{%s}DigestMethod" % DS, Algorithm=SHA256)
    etree.SubElement(ref, "{%s}DigestValue" % DS).text = digest

    si_c14n = etree.tostring(si, method="c14n", exclusive=si_exclusive)
    sigval = key.sign(si_c14n, padding.PKCS1v15(), hashes.SHA256())
    etree.SubElement(sig, "{%s}SignatureValue" % DS).text = base64.b64encode(sigval).decode()

    xml = b'<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' + etree.tostring(root)
    return xml, {
        # canonical XML is always UTF-8 text — stored raw so the Rust and Node suites compare directly
        "signedInfoC14n": si_c14n.decode("utf-8"),
        "docC14n": dc.decode("utf-8"),
        "digestValue": digest,
        "signatureValue": base64.b64encode(sigval).decode(),
        "siExclusive": si_exclusive,
        "refC14n": ref_c14n,
        "prefix": prefix,
    }


def make_fields(*, ref_id, name, dob, gender, mobile, email, share, poa):
    last = ref_id[3]
    return {
        "referenceId": ref_id, "name": name, "dob": dob, "gender": gender,
        "m": iterate(mobile + share, last), "e": iterate(email + share, last),
        "photo": base64.b64encode(JPEG).decode(),
        "poa": poa,
        "_mobile": mobile, "_email": email, "_share": share, "_lastDigit": last,
    }


def zip_aes(path, name, data, pw):
    with pyzipper.AESZipFile(path, "w", compression=pyzipper.ZIP_DEFLATED,
                             encryption=pyzipper.WZ_AES) as z:
        z.setpassword(pw.encode())
        z.writestr(name, data)


def zip_crypto(path, name, data, pw):
    """Classic PKWARE ZipCrypto via Info-ZIP's `zip -P` (stdlib zipfile cannot write it)."""
    with tempfile.TemporaryDirectory() as d:
        f = os.path.join(d, name)
        with open(f, "wb") as fh:
            fh.write(data)
        if os.path.exists(path):
            os.remove(path)
        subprocess.run(["zip", "-j", "-q", "-P", pw, path, f], check=True)


def zip_plain(path, names_datas):
    with pyzipper.AESZipFile(path, "w", compression=pyzipper.ZIP_DEFLATED) as z:
        for n, d in names_datas:
            z.writestr(n, d)


def main():
    os.makedirs(OUT, exist_ok=True)
    signer_key, signer_cert = gen_key_and_cert("DS TEST SIGNER (SuperUtils test, not UIDAI)")
    other_key, other_cert = gen_key_and_cert("DS SOME OTHER SIGNER (SuperUtils test)")

    def der_b64(cert):
        return base64.b64encode(cert.public_bytes(serialization.Encoding.DER)).decode()

    def pem(cert):
        return cert.public_bytes(serialization.Encoding.PEM).decode()

    def spki_b64(cert):
        return base64.b64encode(cert.public_key().public_bytes(
            serialization.Encoding.DER, serialization.PublicFormat.SubjectPublicKeyInfo)).decode()

    poa1 = dict(careof="S/O Rahul Iyer", house="12-3", street="MG Road",
                landmark="Near the park", loc="Indiranagar", vtc="Bengaluru",
                po="Indiranagar", subdist="Bengaluru South", dist="Bengaluru",
                state="Karnataka", pc="560038", country="India")
    poa2 = dict(careof="D/O Meera", house="7", street="Park Street",
                landmark="Opp. museum", loc="Ballygunge", vtc="Kolkata",
                po="Ballygunge", subdist="Kolkata", dist="Kolkata",
                state="West Bengal", pc="700019", country="India")

    truth = {"signerCertPem": pem(signer_cert), "signerCertDer": der_b64(signer_cert),
             "signerSpki": spki_b64(signer_cert), "otherCertPem": pem(other_cert),
             "otherSpki": spki_b64(other_cert), "files": {}, "zips": {}}

    # --- the main variants: inclusive & exclusive, prefixed & default ns, last digit 5 & 1 ---
    variants = [
        ("kavya-inc-prefixed", make_fields(ref_id="179520231201120000123", name="Kavya Iyer",
            dob="15-08-1990", gender="F", mobile="9876543210", email="kavya@example.com",
            share="1234", poa=poa1), dict(si_exclusive=False, ref_c14n="inc", prefix="ds")),
        ("arjun-exc-default", make_fields(ref_id="123020231130090000500", name="Arjun Rao",
            dob="02-03-1985", gender="M", mobile="9123456780", email="arjun@example.org",
            share="4321", poa=poa2), dict(si_exclusive=True, ref_c14n="exc", prefix="")),
        ("zoe-inc-explicit", make_fields(ref_id="455520260115103000777", name="Zoë D'Souza & Co",
            dob="29-02-1988", gender="T", mobile="9000000005", email="zoe@example.com",
            share="2468", poa=poa1), dict(si_exclusive=False, ref_c14n="inc_explicit", prefix="ds")),
    ]
    for base, fields, opts in variants:
        xml, info = sign(fields, signer_key, **opts)
        with open(os.path.join(OUT, base + ".xml"), "wb") as f:
            f.write(xml)
        truth["files"][base] = {
            "referenceId": fields["referenceId"], "name": fields["name"], "dob": fields["dob"],
            "gender": fields["gender"], "mobileHash": fields["m"], "emailHash": fields["e"],
            "poa": fields["poa"], "photoSha256": hashlib.sha256(JPEG).hexdigest(),
            "mobile": fields["_mobile"], "email": fields["_email"], "share": fields["_share"],
            "lastDigit": fields["_lastDigit"], "genuine": True, "signerIsTest": True, **info,
        }

    # --- tampered after signing: change dob in the first variant ---
    good = open(os.path.join(OUT, "kavya-inc-prefixed.xml"), "rb").read()
    tampered = good.replace(b'dob="15-08-1990"', b'dob="15-08-1980"')
    assert tampered != good
    with open(os.path.join(OUT, "tampered.xml"), "wb") as f:
        f.write(tampered)
    truth["files"]["tampered"] = {"basedOn": "kavya-inc-prefixed", "genuine": False,
                                  "reason": "dob changed after signing — digest and signature must fail"}

    # --- signed with a different key (not the added/UIDAI key) ---
    xml_other, _ = sign(variants[0][1], other_key, **variants[0][2])
    with open(os.path.join(OUT, "other-signer.xml"), "wb") as f:
        f.write(xml_other)
    truth["files"]["other-signer"] = {"genuine": True, "signerIsTest": False,
        "reason": "unchanged, but signed by a key that is neither UIDAI's nor the added test key"}

    # --- the ZIPs (the e2e opens these with 7-Zip) ---
    main_xml = good
    zip_aes(os.path.join(OUT, "kavya-aes.zip"), "offlineaadhaar.xml", main_xml, "1234")
    truth["zips"]["kavya-aes"] = {"file": "kavya-aes.zip", "share": "1234", "xml": "kavya-inc-prefixed",
                                  "encryption": "aes"}
    try:
        zip_crypto(os.path.join(OUT, "kavya-zipcrypto.zip"), "offlineaadhaar.xml", main_xml, "1234")
        truth["zips"]["kavya-zipcrypto"] = {"file": "kavya-zipcrypto.zip", "share": "1234",
                                            "xml": "kavya-inc-prefixed", "encryption": "zipcrypto"}
    except Exception as e:
        truth["zips"]["_zipcrypto_error"] = str(e)
    zip_plain(os.path.join(OUT, "no-xml.zip"), [("readme.txt", b"no xml here")])
    truth["zips"]["no-xml"] = {"file": "no-xml.zip", "reason": "no .xml entry"}
    zip_plain(os.path.join(OUT, "two-xml.zip"),
              [("a.xml", main_xml), ("b.xml", xml_other)])
    truth["zips"]["two-xml"] = {"file": "two-xml.zip", "reason": "more than one .xml entry"}
    # one AES share-code ZIP per XML variant, so the e2e can open each through the tab (shares as made)
    for base, xmlfile, share in [
        ("arjun-exc-default", "arjun-exc-default.xml", "4321"),
        ("zoe-inc-explicit", "zoe-inc-explicit.xml", "2468"),
        ("tampered", "tampered.xml", "1234"),
        ("other-signer", "other-signer.xml", "1234"),
    ]:
        data = open(os.path.join(OUT, xmlfile), "rb").read()
        zf = base + ".zip"
        zip_aes(os.path.join(OUT, zf), "offlineaadhaar.xml", data, share)
        truth["zips"][base] = {"file": zf, "share": share, "xml": base, "encryption": "aes"}

    with open(os.path.join(OUT, "truth.json"), "w") as f:
        json.dump(truth, f, indent=1, ensure_ascii=False)
    print("wrote", len(truth["files"]), "XML files and", len([k for k in truth["zips"] if not k.startswith("_")]), "zips to", os.path.normpath(OUT))
    for k in truth["files"]:
        print("  ", k)


if __name__ == "__main__":
    main()
