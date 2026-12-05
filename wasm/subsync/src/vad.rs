//! The voice detector for the alignment: Earshot 2.0 (pykeio, MIT OR Apache-2.0) — a small neural network (19 KB of weights)
//! on 16-ms frames of 16-kHz sound, its features in fixed point, WebAssembly SIMD — fed a video's sound made mono and 16 kHz by
//! the resampler (a shorter kernel than the one for listening: a voice detector needs no more). Its scores, one a 16-ms frame,
//! become ffsubsync's signal: one value every 10 ms.
use crate::resample::Resampler;

const FRAME: usize = earshot::FRAME_SIZE;

pub struct Vad {
    rs: Resampler,
    det: Box<earshot::Detector>,
    pending: Vec<f32>,
    /// one score (a probability) a 16-ms frame, from the sound's start
    pub scores: Vec<f32>,
    /// samples of 16 kHz fed to the detector
    pub fed16: u64,
}

impl Vad {
    pub fn new(in_rate: f64) -> Vad {
        Vad {
            rs: Resampler::with_zeros(in_rate, earshot::SAMPLE_RATE as f64, 1.0, 8, 6.0),
            det: earshot::Detector::default_boxed(),
            pending: Vec::with_capacity(4 * FRAME),
            scores: Vec::new(),
            fed16: 0,
        }
    }

    /// planar channels (frames × ch floats, channel after channel); `last`: the sound ends here
    pub fn push(&mut self, x: &[f32], frames: usize, ch: usize, last: bool) {
        self.rs.push(x, frames, ch, last);
        self.pending.extend_from_slice(&self.rs.out);
        self.fed16 += self.rs.out.len() as u64;
        let mut i = 0;
        while i + FRAME <= self.pending.len() {
            let s = self.det.predict(&self.pending[i..i + FRAME]);
            self.scores.push(s.as_f32());
            i += FRAME;
        }
        self.pending.drain(..i);
        if last && !self.pending.is_empty() {
            self.pending.resize(FRAME, 0.0);
            let s = self.det.predict(&self.pending[..]);
            self.scores.push(s.as_f32());
            self.pending.clear();
        }
    }

    /// One value every 10 ms (ffsubsync's 100 Hz): the 10 ms from t to t + 10 ms take the mean of the frames' scores over it,
    /// each frame weighted by how much of it lies there; a frame's score is placed `lag` s earlier (the network's delay).
    pub fn at_100hz(&self, lag: f64) -> Vec<f32> {
        let n_frames = self.scores.len();
        let dur = self.fed16 as f64 / earshot::SAMPLE_RATE as f64;
        let n = (dur * 100.0).ceil() as usize;
        let fd = FRAME as f64 / earshot::SAMPLE_RATE as f64; // 0.016 s
        let mut out = vec![0f32; n];
        for (i, v) in out.iter_mut().enumerate() {
            let (a, b) = (i as f64 * 0.01 + lag, (i + 1) as f64 * 0.01 + lag);
            let (k0, k1) = ((a / fd).floor().max(0.0) as usize, ((b / fd).ceil() as usize).min(n_frames));
            let (mut s, mut w) = (0f64, 0f64);
            for k in k0..k1 {
                let (fa, fb) = (k as f64 * fd, (k + 1) as f64 * fd);
                let o = (b.min(fb) - a.max(fa)).max(0.0);
                s += o * self.scores[k] as f64;
                w += o;
            }
            *v = if w > 0.0 { (s / w) as f32 } else { 0.0 };
        }
        out
    }
}
