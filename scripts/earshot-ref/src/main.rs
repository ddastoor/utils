//! earshot-ref FILE — FILE: 16-kHz mono sound as 32-bit floats (little-endian, −1 … 1). Prints Earshot's score of every
//! 256-sample frame as an integer (Q15: 0 … 32768), one a line — what subsync.wasm's ss_vad_frames gives as score × 32768.
use std::io::Write;

fn main() {
    let path = std::env::args().nth(1).expect("usage: earshot-ref FILE.f32");
    let bytes = std::fs::read(&path).expect("cannot read the file");
    let x: Vec<f32> = bytes.chunks_exact(4).map(|b| f32::from_le_bytes([b[0], b[1], b[2], b[3]])).collect();
    let mut det = earshot::Detector::default_boxed();
    let out = std::io::stdout();
    let mut out = out.lock();
    for f in x.chunks_exact(earshot::FRAME_SIZE) {
        writeln!(out, "{}", det.predict(f).as_q15()).unwrap();
    }
}
