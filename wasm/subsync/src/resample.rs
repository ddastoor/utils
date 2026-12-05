//! A video's sound made mono and 48 kHz a piece at a time, for the voice detector (RNNoise reads 10-ms frames at 48 kHz). The
//! kernel is audio.wasm's (wasm/audio/audio.c, a_resample): a windowed sinc, Kaiser window β 8.6, 24 zero crossings each side,
//! a table of 512 phases a zero crossing with linear interpolation between them, the cut-off at 0.95 of the lower Nyquist
//! frequency. Fed piece by piece it gives what a_resample gives the whole sound at once — the same sums in the same order.
const RES: usize = 512;

fn bessel_i0(x: f64) -> f64 {
    let (mut s, mut t) = (1.0, 1.0);
    for k in 1..40 { let q = x / (2.0 * k as f64); t *= q * q; s += t; }
    s
}

pub struct Resampler {
    tab: Vec<f32>,
    /// zero crossings each side
    z: usize,
    ratio: f64,
    fc: f64,
    half: f64,
    /// the input kept: samples from `base` on
    buf: Vec<f32>,
    base: i64,
    /// the next output sample
    j: u64,
    /// all the input fed so far
    fed: i64,
    /// the output's gain (the voice detector reads 16-bit samples' scale: 32768)
    gain: f64,
    pub out: Vec<f32>,
}

impl Resampler {
    pub fn new(in_rate: f64, out_rate: f64, gain: f64) -> Resampler { Resampler::with_zeros(in_rate, out_rate, gain, 24, 8.6) }

    /// a shorter kernel (the voice detector: 8 zero crossings, β 6 — a third of the work, its stop band ~ −60 dB)
    pub fn with_zeros(in_rate: f64, out_rate: f64, gain: f64, z: usize, beta: f64) -> Resampler {
        let i0b = bessel_i0(beta);
        let mut tab = vec![0f32; z * RES + 2];
        for (i, v) in tab.iter_mut().enumerate() {
            let t = i as f64 / RES as f64;
            let r = t / z as f64;
            let w = if r >= 1.0 { 0.0 } else { bessel_i0(beta * (1.0 - r * r).sqrt()) / i0b };
            let s = if t == 0.0 { 1.0 } else { (std::f64::consts::PI * t).sin() / (std::f64::consts::PI * t) };
            *v = (s * w) as f32;
        }
        let ratio = out_rate / in_rate;
        let fc = (if ratio < 1.0 { ratio } else { 1.0 }) * 0.95;
        Resampler { tab, z, ratio, fc, half: z as f64 / fc, buf: Vec::new(), base: 0, j: 0, fed: 0, gain, out: Vec::new() }
    }

    #[inline]
    fn k(&self, t: f64) -> f32 {
        let t = t.abs() * RES as f64;
        let i = t as usize;
        if i >= self.z * RES { return 0.0; }
        let f = (t - i as f64) as f32;
        self.tab[i] + f * (self.tab[i + 1] - self.tab[i])
    }

    /// planar channels averaged to mono (frames × ch floats, channel after channel), then resampled; the new output is in `out`
    pub fn push(&mut self, x: &[f32], frames: usize, ch: usize, last: bool) {
        self.out.clear();
        if ch > 0 && frames > 0 {
            let g = 1.0 / ch as f32;
            for i in 0..frames {
                let mut s = 0f32;
                for c in 0..ch { s += x[c * frames + i]; }
                self.buf.push(s * g);
            }
            self.fed += frames as i64;
        }
        // every output whose kernel lies within what was fed (all of them at the end: the samples beyond are zero)
        loop {
            let t = self.j as f64 / self.ratio;
            let b = (t + self.half).floor() as i64;
            if !last && b > self.fed - 1 { break; }
            if last && (self.j as f64) >= (self.fed as f64 * self.ratio).round() { break; }
            let a = ((t - self.half).ceil() as i64).max(0);
            let b = b.min(self.fed - 1);
            let mut s = 0f64;
            let mut q = a;
            while q <= b {
                // as audio.c: the product in single precision, the sum in double
                s += (self.buf[(q - self.base) as usize] * self.k((t - q as f64) * self.fc)) as f64;
                q += 1;
            }
            self.out.push(if self.gain == 1.0 { (s * self.fc) as f32 } else { ((s * self.fc) as f32 as f64 * self.gain) as f32 });
            self.j += 1;
        }
        // what no later output reaches is let go
        let keep_from = ((self.j as f64 / self.ratio - self.half).ceil() as i64 - 1).max(0);
        if keep_from > self.base {
            let drop = ((keep_from - self.base) as usize).min(self.buf.len());
            self.buf.drain(..drop);
            self.base += drop as i64;
        }
    }
}
