/**
 * Sound to log-mel features, the way the speech model was trained (Kaldi "fbank":
 * 25 ms windows every 10 ms, 80 bands). Any difference here quietly ruins recognition.
 */
export const SAMPLE_RATE = 16000;
export const BANDS = 80;
const FRAME = 400;
const SHIFT = 160;
const FFT = 512;
const LOW_HZ = 20;
const HIGH_HZ = 7600;
const FLOOR = 1.1920929e-7;

const mel = (hz: number) => 1127 * Math.log(1 + hz / 700);

const WINDOW = Float64Array.from({ length: FRAME }, (_, n) =>
  Math.pow(0.5 - 0.5 * Math.cos((2 * Math.PI * n) / (FRAME - 1)), 0.85),
);

/** For each band, its first frequency bin and the weights from there. */
const FILTERS = Array.from({ length: BANDS }, (_, band) => {
  const low = mel(LOW_HZ);
  const step = (mel(HIGH_HZ) - low) / (BANDS + 1);
  const left = low + band * step;
  const weights: number[] = [];
  let first = -1;
  for (let bin = 0; bin < FFT / 2; bin++) {
    const at = (mel((bin * SAMPLE_RATE) / FFT) - left) / step;
    if (at <= 0 || at >= 2) continue;
    if (first < 0) first = bin;
    weights.push(at <= 1 ? at : 2 - at);
  }
  return { first, weights };
});

const COS = Float64Array.from({ length: FFT / 2 }, (_, i) => Math.cos((2 * Math.PI * i) / FFT));
const SIN = Float64Array.from({ length: FFT / 2 }, (_, i) => Math.sin((2 * Math.PI * i) / FFT));

function fft(re: Float64Array, im: Float64Array) {
  for (let i = 1, j = 0; i < FFT; i++) {
    let bit = FFT >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) [re[i], re[j]] = [re[j]!, re[i]!];
  }
  for (let size = 2; size <= FFT; size *= 2) {
    const half = size / 2;
    const stride = FFT / size;
    for (let start = 0; start < FFT; start += size) {
      for (let k = 0; k < half; k++) {
        const c = COS[k * stride]!;
        const s = SIN[k * stride]!;
        const a = start + k;
        const b = a + half;
        const x = re[b]! * c + im[b]! * s;
        const y = im[b]! * c - re[b]! * s;
        re[b] = re[a]! - x;
        im[b] = im[a]! - y;
        re[a]! += x;
        im[a]! += y;
      }
    }
  }
}

function logMel(frame: Float64Array): Float32Array {
  let mean = 0;
  for (const x of frame) mean += x / FRAME;
  const re = new Float64Array(FFT);
  const im = new Float64Array(FFT);
  for (let i = 0; i < FRAME; i++) {
    const before = frame[Math.max(0, i - 1)]! - mean;
    re[i] = (frame[i]! - mean - 0.97 * before) * WINDOW[i]!;
  }
  fft(re, im);
  return Float32Array.from(FILTERS, ({ first, weights }) => {
    let energy = 0;
    for (let i = 0; i < weights.length; i++) {
      const bin = first + i;
      energy += weights[i]! * (re[bin]! ** 2 + im[bin]! ** 2);
    }
    return Math.log(Math.max(energy, FLOOR));
  });
}

/** Turns a stream of 16 kHz samples into feature frames. */
export class Features {
  // The first frame is centred on 5 ms, so it starts 120 samples before the sound does.
  private held = new Float32Array(FRAME / 2 - SHIFT / 2);

  add(samples: Float32Array): Float32Array[] {
    const all = new Float32Array(this.held.length + samples.length);
    all.set(this.held);
    all.set(samples, this.held.length);
    const frames: Float32Array[] = [];
    let start = 0;
    for (; start + FRAME <= all.length; start += SHIFT) {
      frames.push(logMel(Float64Array.from(all.subarray(start, start + FRAME))));
    }
    this.held = all.slice(start);
    return frames;
  }
}

/** Changes a stream from the phone's sample rate to 16 kHz, removing what would alias. */
export class Resampler {
  private held: Float32Array;
  private at: number;
  private readonly step: number;
  private readonly reach: number;
  private readonly cutoff: number;

  constructor(rate: number) {
    this.step = rate / SAMPLE_RATE;
    this.cutoff = Math.min(1, 1 / this.step) * 0.94;
    this.reach = Math.ceil(12 / this.cutoff);
    this.held = new Float32Array(this.reach);
    this.at = this.reach;
  }

  add(samples: Float32Array): Float32Array {
    if (this.step === 1) return samples;
    const all = new Float32Array(this.held.length + samples.length);
    all.set(this.held);
    all.set(samples, this.held.length);
    const out: number[] = [];
    for (; this.at + this.reach < all.length; this.at += this.step) {
      const centre = Math.floor(this.at);
      let sum = 0;
      for (let i = centre - this.reach + 1; i <= centre + this.reach; i++) {
        const x = i - this.at;
        const angle = Math.PI * x * this.cutoff;
        const sinc = Math.abs(angle) < 1e-9 ? 1 : Math.sin(angle) / angle;
        sum += all[i]! * sinc * this.cutoff * (0.5 + 0.5 * Math.cos((Math.PI * x) / (this.reach + 1)));
      }
      out.push(sum);
    }
    const drop = Math.max(0, Math.floor(this.at) - this.reach);
    this.held = all.slice(drop);
    this.at -= drop;
    return Float32Array.from(out);
  }
}
