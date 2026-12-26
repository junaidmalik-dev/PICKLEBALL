/** Runs the speech model on sound and passes the result to the spotter. */
import type { InferenceSession, Tensor, TypedTensor } from "onnxruntime-web/wasm";
import { BANDS, Features } from "./features";
import { Spotter, type Call, type Context, type Heard } from "./spotter";

/** Feature frames the encoder reads at once, and how far it then moves on. */
const READ = 45;
const MOVE = 32;

export interface Runtime {
  Tensor: typeof Tensor;
}
export interface Sessions {
  encoder: InferenceSession;
  decoder: InferenceSession;
  joiner: InferenceSession;
}

type States = Record<string, Tensor>;

/** The encoder's memory of earlier sound, empty at the start. */
function emptyStates({ Tensor }: Runtime): States {
  // Six blocks: frames of context, attention heads and convolution width of each.
  const left = [64, 32, 16, 8, 16, 32];
  const heads = [4, 4, 4, 8, 4, 4];
  const kernel = [31, 31, 15, 15, 15, 31];
  const zeros = (dims: number[]) =>
    new Tensor("float32", new Float32Array(dims.reduce((a, b) => a * b)), dims);
  const states: States = {
    embed_states: zeros([1, 128, 3, 19]),
    processed_lens: new Tensor("int64", new BigInt64Array(1), [1]),
  };
  for (let i = 0; i < 6; i++) {
    states[`cached_key_${i}`] = zeros([left[i]!, 1, heads[i]! * 32]);
    states[`cached_nonlin_attn_${i}`] = zeros([1, 1, left[i]!, 96]);
    states[`cached_val1_${i}`] = zeros([left[i]!, 1, heads[i]! * 12]);
    states[`cached_val2_${i}`] = zeros([left[i]!, 1, heads[i]! * 12]);
    states[`cached_conv1_${i}`] = zeros([1, 128, Math.floor(kernel[i]! / 2)]);
    states[`cached_conv2_${i}`] = zeros([1, 128, Math.floor(kernel[i]! / 2)]);
  }
  return states;
}

export class Recognizer {
  private features = new Features();
  private frames: Float32Array[] = [];
  private states: States;
  private contexts = new Map<string, Float32Array>();
  private spotter = new Spotter();

  constructor(
    private runtime: Runtime,
    private sessions: Sessions,
  ) {
    this.states = emptyStates(runtime);
  }

  /** See Spotter.listenFor. Anything half heard is dropped, because the score has changed. */
  listenFor(calls: readonly Call[], expected: readonly Call[]) {
    this.spotter.listenFor(calls, expected);
  }

  /** Forgets everything heard so far. */
  reset() {
    this.features = new Features();
    this.frames = [];
    this.states = emptyStates(this.runtime);
    this.spotter.reset();
  }

  /** Takes 16 kHz sound of any length and returns the calls that were completed in it. */
  async add(samples: Float32Array): Promise<Heard[]> {
    this.frames.push(...this.features.add(samples));
    const heard: Heard[] = [];
    while (this.frames.length >= READ) {
      const encoded = await this.encode();
      const size = encoded.dims[2]!;
      for (let at = 0; at < encoded.data.length; at += size) {
        const sound = encoded.data.subarray(at, at + size);
        const found = await this.spotter.step((contexts) => this.score(sound, contexts));
        if (found) heard.push(found);
      }
    }
    return heard;
  }

  private async encode(): Promise<TypedTensor<"float32">> {
    const { Tensor } = this.runtime;
    const input = new Float32Array(READ * BANDS);
    for (let i = 0; i < READ; i++) input.set(this.frames[i]!, i * BANDS);
    this.frames.splice(0, MOVE);
    const output = await this.sessions.encoder.run({
      x: new Tensor("float32", input, [1, READ, BANDS]),
      ...this.states,
    });
    for (const name of Object.keys(this.states)) {
      this.states[name] = output[name === "processed_lens" ? "new_processed_lens" : `new_${name}`]!;
    }
    return output["encoder_out"] as TypedTensor<"float32">;
  }

  private async score(sound: Float32Array, contexts: readonly Context[]): Promise<Float32Array[]> {
    const { Tensor } = this.runtime;
    const missing = contexts.filter((context) => !this.contexts.has(context.join()));
    if (missing.length > 0) {
      const tokens = BigInt64Array.from(missing.flat(), BigInt);
      const output = await this.sessions.decoder.run({
        y: new Tensor("int64", tokens, [missing.length, 2]),
      });
      const { data, dims } = output["decoder_out"] as TypedTensor<"float32">;
      const size = dims[1]!;
      missing.forEach((context, i) =>
        this.contexts.set(context.join(), data.slice(i * size, (i + 1) * size)),
      );
    }
    const size = sound.length;
    const sounds = new Float32Array(contexts.length * size);
    const texts = new Float32Array(contexts.length * size);
    contexts.forEach((context, i) => {
      sounds.set(sound, i * size);
      texts.set(this.contexts.get(context.join())!, i * size);
    });
    const dims = [contexts.length, size];
    const output = await this.sessions.joiner.run({
      encoder_out: new Tensor("float32", sounds, dims),
      decoder_out: new Tensor("float32", texts, dims),
    });
    const logit = output["logit"] as TypedTensor<"float32">;
    const count = logit.dims[1]!;
    return contexts.map((_, i) => logSoftmax(logit.data.subarray(i * count, (i + 1) * count)));
  }
}

function logSoftmax(logits: Float32Array): Float32Array {
  const max = logits.reduce((a, b) => Math.max(a, b), -Infinity);
  let sum = 0;
  for (const x of logits) sum += Math.exp(x - max);
  const total = max + Math.log(sum);
  return logits.map((x) => x - total);
}
