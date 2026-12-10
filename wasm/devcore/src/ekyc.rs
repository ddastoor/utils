//! Aadhaar Paperless Offline e-KYC (#189): read the signed XML, pull out the fields,
//! and canonicalise (C14N) the SignedInfo and the enveloped document so the page can
//! check UIDAI's enveloped XMLDSig with WebCrypto (RSA) + SHA-256.
//!
//! The documents are namespace-simple: the data tree carries no namespace, and the only
//! namespace (xmldsig#) lives on the <Signature>, which the enveloped-signature transform
//! removes before the document is canonicalised. We implement C14N 1.0 (inclusive) and
//! exclusive C14N over roxmltree, and hold every byte to libxml2 in the tests.
use crate::R;
use roxmltree::{Document, Node};
use serde_json::{json, Map, Value};

const DSIG: &str = "http://www.w3.org/2000/09/xmldsig#";
const C14N_EXC: &str = "http://www.w3.org/2001/10/xml-exc-c14n#";
const XML_NS: &str = "http://www.w3.org/XML/1998/namespace";

// ---- C14N -------------------------------------------------------------------------------------

fn escape_attr(s: &str) -> String {
    let mut o = String::with_capacity(s.len());
    for c in s.chars() {
        match c {
            '&' => o.push_str("&amp;"),
            '<' => o.push_str("&lt;"),
            '"' => o.push_str("&quot;"),
            '\t' => o.push_str("&#x9;"),
            '\n' => o.push_str("&#xA;"),
            '\r' => o.push_str("&#xD;"),
            _ => o.push(c),
        }
    }
    o
}

fn escape_text(s: &str) -> String {
    let mut o = String::with_capacity(s.len());
    for c in s.chars() {
        match c {
            '&' => o.push_str("&amp;"),
            '<' => o.push_str("&lt;"),
            '>' => o.push_str("&gt;"),
            '\r' => o.push_str("&#xD;"),
            _ => o.push(c),
        }
    }
    o
}

/// The prefix the node binds a namespace URI to (None = default namespace), from the
/// in-scope declarations. UIDAI files bind one URI once, so this is unambiguous.
fn prefix_for<'a>(node: Node<'a, 'a>, uri: &str) -> Option<String> {
    node.namespaces()
        .find(|ns| ns.uri() == uri)
        .and_then(|ns| ns.name().map(|s| s.to_string()))
}

fn qname(prefix: &Option<String>, local: &str) -> String {
    match prefix {
        Some(p) => format!("{p}:{local}"),
        None => local.to_string(),
    }
}

// the rendered namespace context: (prefix, uri) pairs visible from the output so far
type Ctx = Vec<(Option<String>, String)>;
fn visible<'a>(ctx: &'a Ctx, prefix: &Option<String>) -> Option<&'a str> {
    ctx.iter().rev().find(|(p, _)| p == prefix).map(|(_, u)| u.as_str())
}

fn emit(node: Node, exclusive: bool, exclude: Option<Node>, out: &mut String, ctx: &Ctx) {
    let uri = node.tag_name().namespace();
    let eprefix: Option<String> = uri.and_then(|u| prefix_for(node, u));

    // namespaces to render at this element
    let mut render: Ctx = Vec::new();
    let mut local_ctx = ctx.clone();
    let want = |prefix: Option<String>, u: String, render: &mut Ctx, local: &mut Ctx| {
        if u == XML_NS {
            return;
        }
        if visible(local, &prefix) != Some(u.as_str()) {
            render.push((prefix.clone(), u.clone()));
            local.push((prefix, u));
        }
    };
    if exclusive {
        if let Some(u) = uri {
            want(eprefix.clone(), u.to_string(), &mut render, &mut local_ctx);
        }
        for a in node.attributes() {
            if let Some(au) = a.namespace() {
                want(prefix_for(node, au), au.to_string(), &mut render, &mut local_ctx);
            }
        }
    } else {
        for ns in node.namespaces() {
            want(ns.name().map(|s| s.to_string()), ns.uri().to_string(), &mut render, &mut local_ctx);
        }
    }
    render.sort_by(|a, b| match (&a.0, &b.0) {
        (None, None) => std::cmp::Ordering::Equal,
        (None, _) => std::cmp::Ordering::Less,
        (_, None) => std::cmp::Ordering::Greater,
        (Some(x), Some(y)) => x.cmp(y),
    });

    // attributes sorted by (namespace uri, local name)
    let mut attrs: Vec<(String, String, String, Option<String>)> = node
        .attributes()
        .map(|a| {
            (
                a.namespace().unwrap_or("").to_string(),
                a.name().to_string(),
                a.value().to_string(),
                a.namespace().and_then(|au| prefix_for(node, au)),
            )
        })
        .collect();
    attrs.sort_by(|a, b| a.0.cmp(&b.0).then(a.1.cmp(&b.1)));

    out.push('<');
    out.push_str(&qname(&eprefix, node.tag_name().name()));
    for (p, u) in &render {
        out.push(' ');
        match p {
            None => out.push_str("xmlns=\""),
            Some(pp) => {
                out.push_str("xmlns:");
                out.push_str(pp);
                out.push_str("=\"");
            }
        }
        out.push_str(&escape_attr(u));
        out.push('"');
    }
    for (_uri, local, val, aprefix) in &attrs {
        out.push(' ');
        out.push_str(&qname(aprefix, local));
        out.push_str("=\"");
        out.push_str(&escape_attr(val));
        out.push('"');
    }
    out.push('>');

    for c in node.children() {
        if let Some(ex) = exclude {
            if c == ex {
                continue;
            }
        }
        if c.is_element() {
            emit(c, exclusive, exclude, out, &local_ctx);
        } else if c.is_text() {
            out.push_str(&escape_text(c.text().unwrap_or("")));
        }
        // comments and PIs: omitted (C14N without comments; UIDAI files carry none)
    }

    out.push_str("</");
    out.push_str(&qname(&eprefix, node.tag_name().name()));
    out.push('>');
}

fn c14n(apex: Node, exclusive: bool, exclude: Option<Node>) -> String {
    let mut out = String::new();
    emit(apex, exclusive, exclude, &mut out, &Vec::new());
    out
}

// ---- reading ----------------------------------------------------------------------------------

fn child<'a>(node: Node<'a, 'a>, local: &str) -> Option<Node<'a, 'a>> {
    node.children()
        .find(|c| c.is_element() && c.tag_name().namespace() == Some(DSIG) && c.tag_name().name() == local)
}
/// a plain (no-namespace) child element by local name
fn kid<'a>(node: Node<'a, 'a>, local: &str) -> Option<Node<'a, 'a>> {
    node.children()
        .find(|c| c.is_element() && c.tag_name().namespace().is_none() && c.tag_name().name() == local)
}
fn text_of(node: Option<Node>) -> String {
    node.and_then(|n| n.text()).unwrap_or("").split_whitespace().collect::<Vec<_>>().join("")
}

fn attrs_obj(node: Node) -> Value {
    let mut m = Map::new();
    for a in node.attributes() {
        m.insert(a.name().to_string(), Value::String(a.value().to_string()));
    }
    Value::Object(m)
}

pub fn read(input: &[u8]) -> R {
    let text = std::str::from_utf8(input).map_err(|_| "The file is not valid UTF-8 text — it is not an offline e-KYC XML.".to_string())?;
    let doc = Document::parse(text).map_err(|e| format!("The XML could not be read: {e}"))?;
    let root = doc.root_element();
    if root.tag_name().name() != "OfflinePaperlessKyc" {
        return crate::js(json!({
            "ok": false,
            "error": format!("The root element is <{}>, not <OfflinePaperlessKyc>: this is not an Aadhaar offline e-KYC file.", root.tag_name().name())
        }));
    }
    let uiddata = kid(root, "UidData");
    let poi = uiddata.and_then(|u| kid(u, "Poi"));
    let poa = uiddata.and_then(|u| kid(u, "Poa"));
    let pht = uiddata.and_then(|u| kid(u, "Pht"));
    let photo = text_of(pht);

    let mut v = json!({
        "ok": true,
        "referenceId": root.attribute("referenceId").unwrap_or(""),
        "poi": poi.map(attrs_obj).unwrap_or(Value::Null),
        "poa": poa.map(attrs_obj).unwrap_or(Value::Null),
        "photo": photo,
        "signed": false,
    });

    if let Some(sig) = child(root, "Signature") {
        let si = child(sig, "SignedInfo");
        let cm = si.and_then(|s| child(s, "CanonicalizationMethod")).and_then(|n| n.attribute("Algorithm")).unwrap_or("");
        let sm = si.and_then(|s| child(s, "SignatureMethod")).and_then(|n| n.attribute("Algorithm")).unwrap_or("");
        let refer = si.and_then(|s| child(s, "Reference"));
        let ref_uri = refer.and_then(|r| r.attribute("URI")).unwrap_or("");
        let dm = refer.and_then(|r| child(r, "DigestMethod")).and_then(|n| n.attribute("Algorithm")).unwrap_or("");
        let dv = text_of(refer.and_then(|r| child(r, "DigestValue")));
        let mut transforms: Vec<String> = Vec::new();
        if let Some(trs) = refer.and_then(|r| child(r, "Transforms")) {
            for t in trs.children().filter(|c| c.is_element() && c.tag_name().name() == "Transform") {
                if let Some(a) = t.attribute("Algorithm") {
                    transforms.push(a.to_string());
                }
            }
        }
        let sv = text_of(child(sig, "SignatureValue"));
        // any X509 certificates carried in KeyInfo (UIDAI files usually carry none)
        let mut x509: Vec<String> = Vec::new();
        for n in root.descendants().filter(|c| c.is_element() && c.tag_name().name() == "X509Certificate") {
            let c = text_of(Some(n));
            if !c.is_empty() {
                x509.push(c);
            }
        }

        let si_exclusive = cm == C14N_EXC;
        let doc_exclusive = transforms.iter().any(|t| t == C14N_EXC);
        let signed_info_c14n = si.map(|s| c14n(s, si_exclusive, None)).unwrap_or_default();
        let doc_c14n = c14n(root, doc_exclusive, Some(sig));

        v["signed"] = Value::Bool(true);
        v["sig"] = json!({
            "canonicalMethod": cm,
            "signatureMethod": sm,
            "digestMethod": dm,
            "transforms": transforms,
            "referenceUri": ref_uri,
            "signatureValue": sv,
            "digestValue": dv,
            "signedInfoC14n": signed_info_c14n,
            "docC14n": doc_c14n,
            "x509": x509,
        });
    }
    crate::js(v)
}

// ---- tests: hold every canonical byte to libxml2 (tests/fixtures/idekyc/truth.json) -----------
#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::Value;
    use std::fs;
    use std::path::PathBuf;

    fn dir() -> PathBuf {
        PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../tests/fixtures/idekyc")
    }

    fn read_json(xml: &[u8]) -> Value {
        let bytes = read(xml).expect("read ok");
        serde_json::from_slice(&bytes).unwrap()
    }

    #[test]
    fn c14n_matches_libxml2_and_fields() {
        let truth: Value = serde_json::from_slice(&fs::read(dir().join("truth.json")).unwrap()).unwrap();
        let files = truth["files"].as_object().unwrap();
        for (name, t) in files {
            if t.get("basedOn").is_some() || t.get("signedInfoC14n").is_none() {
                continue; // tampered / non-signed meta entries
            }
            let xml = fs::read(dir().join(format!("{name}.xml"))).unwrap();
            let got = read_json(&xml);
            let sig = &got["sig"];
            assert_eq!(got["referenceId"], t["referenceId"], "{name} referenceId");
            assert_eq!(got["poi"]["name"], t["name"], "{name} name");
            assert_eq!(got["poi"]["dob"], t["dob"], "{name} dob");
            assert_eq!(got["poi"]["gender"], t["gender"], "{name} gender");
            assert_eq!(got["poi"]["m"], t["mobileHash"], "{name} mobileHash");
            assert_eq!(got["poi"]["e"], t["emailHash"], "{name} emailHash");
            assert_eq!(
                sig["signedInfoC14n"].as_str().unwrap(),
                t["signedInfoC14n"].as_str().unwrap(),
                "{name} SignedInfo C14N must equal libxml2"
            );
            assert_eq!(
                sig["docC14n"].as_str().unwrap(),
                t["docC14n"].as_str().unwrap(),
                "{name} enveloped doc C14N must equal libxml2"
            );
            assert_eq!(sig["digestValue"], t["digestValue"], "{name} DigestValue");
            assert_eq!(sig["signatureValue"], t["signatureValue"], "{name} SignatureValue");
        }
    }
}
