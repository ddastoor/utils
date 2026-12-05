//! A few lines of JSON writing (no serde: the module stays small).
pub struct Json { s: String, first: bool }

pub fn esc(v: &str) -> String {
    let mut o = String::with_capacity(v.len() + 2);
    o.push('"');
    for c in v.chars() {
        match c {
            '"' => o.push_str("\\\""), '\\' => o.push_str("\\\\"), '\n' => o.push_str("\\n"), '\r' => o.push_str("\\r"), '\t' => o.push_str("\\t"),
            c if (c as u32) < 0x20 => o.push_str(&format!("\\u{:04x}", c as u32)),
            c => o.push(c),
        }
    }
    o.push('"');
    o
}

/// a number as the page reads it back exactly (Rust writes the shortest decimal that gives the same double: a ratio such as
/// 25 / 23.976 compared with the page's own)
pub fn num(v: f64) -> String {
    if !v.is_finite() { return "null".into(); }
    if v == v.trunc() && v.abs() < 1e15 { return format!("{}", v as i64); }
    format!("{}", v)
}

impl Json {
    pub fn obj() -> Json { Json { s: String::from("{"), first: true } }
    fn key(&mut self, k: &str) { if !self.first { self.s.push(','); } self.first = false; self.s.push_str(&esc(k)); self.s.push(':'); }
    pub fn str(&mut self, k: &str, v: &str) { self.key(k); self.s.push_str(&esc(v)); }
    pub fn num(&mut self, k: &str, v: f64) { self.key(k); self.s.push_str(&num(v)); }
    pub fn bool(&mut self, k: &str, v: bool) { self.key(k); self.s.push_str(if v { "true" } else { "false" }); }
    pub fn raw(&mut self, k: &str, v: &str) { self.key(k); self.s.push_str(v); }
    pub fn strs(&mut self, k: &str, v: &[String]) {
        self.key(k);
        self.s.push('[');
        for (i, x) in v.iter().enumerate() { if i > 0 { self.s.push(','); } self.s.push_str(&esc(x)); }
        self.s.push(']');
    }
    pub fn end(mut self) -> String { self.s.push('}'); self.s }
}
