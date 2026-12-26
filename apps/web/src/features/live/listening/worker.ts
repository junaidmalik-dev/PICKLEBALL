/** Runs the speech model away from the screen, so that scoring stays quick. */
import * as ort from "onnxruntime-web/wasm";
import { Recognizer, Resampler, SAMPLE_RATE, type Sessions } from "@pickleball/listener";
import loaderUrl from "../../../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.mjs?url";
import runtimeUrl from "../../../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm?url";
import type { FromWorker, ToWorker } from "./messages";

const MODEL = "/listener/gigaspeech-3.3m";
const CACHE = "listener";
/** With this much sound waiting, a call would come out too late to be useful. */
const MAX_WAITING_SECONDS = 4;

const post = (message: FromWorker) => self.postMessage(message);

/** Kept on the phone after the first download, so listening works offline. */
async function fetchAll(urls: readonly string[]): Promise<Uint8Array[]> {
  const cache = await caches.open(CACHE).catch(() => null);
  let done = 0;
  const files = await Promise.all(
    urls.map(async (url) => {
      let response = await cache?.match(url);
      if (!response) {
        response = await fetch(url);
        if (!response.ok) throw new Error(`${url}: ${response.status}`);
        await cache?.put(url, response.clone()).catch(() => {});
      }
      const bytes = new Uint8Array(await response.arrayBuffer());
      post({ type: "progress", done: ++done / urls.length });
      return bytes;
    }),
  );
  const keep = new Set(urls.map((url) => new URL(url, self.location.origin).href));
  for (const { url } of (await cache?.keys()) ?? []) if (!keep.has(url)) await cache?.delete(url);
  return files;
}

async function load(): Promise<Recognizer> {
  const [runtime, encoder, decoder, joiner] = (await fetchAll([
    runtimeUrl,
    `${MODEL}/encoder.onnx`,
    `${MODEL}/decoder.onnx`,
    `${MODEL}/joiner.onnx`,
  ])) as [Uint8Array, Uint8Array, Uint8Array, Uint8Array];
  // Several threads would need special hosting headers (docs/ARCHITECTURE.md §8).
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.wasmPaths = { mjs: new URL(loaderUrl, self.location.origin).href };
  ort.env.wasm.wasmBinary = runtime;
  const sessions: Sessions = {
    encoder: await ort.InferenceSession.create(encoder),
    decoder: await ort.InferenceSession.create(decoder),
    joiner: await ort.InferenceSession.create(joiner),
  };
  return new Recognizer(ort, sessions);
}

let recognizer: Recognizer | null = null;
let wanted: Extract<ToWorker, { type: "listen_for" }> | null = null;
let changed = false;
let resampler: Resampler | null = null;
let port: MessagePort | null = null;
let waiting: Float32Array[] = [];
let waitingSamples = 0;
let running = false;
let loudest = 0;
let blocks = 0;

function measure(samples: Float32Array) {
  let sum = 0;
  for (const x of samples) sum += x * x;
  loudest = Math.max(loudest, Math.sqrt(sum / samples.length));
  if (++blocks % 3 > 0) return;
  // -60 dB and below is silence, -10 dB and above is full.
  post({ type: "level", level: Math.min(1, Math.max(0, (20 * Math.log10(loudest + 1e-6) + 60) / 50)) });
  loudest = 0;
}

async function run() {
  if (running || !recognizer) return;
  running = true;
  try {
    for (let block = waiting.shift(); block; block = waiting.shift()) {
      waitingSamples -= block.length;
      if (changed && wanted) {
        changed = false;
        recognizer.listenFor(wanted.calls, wanted.expected);
      }
      for (const heard of await recognizer.add(block)) post({ type: "heard", heard });
    }
  } catch {
    recognizer = null;
    post({ type: "failed" });
  } finally {
    running = false;
  }
}

function hear(samples: Float32Array) {
  measure(samples);
  if (!recognizer || !resampler) return;
  const block = resampler.add(samples);
  waiting.push(block);
  waitingSamples += block.length;
  if (waitingSamples > MAX_WAITING_SECONDS * SAMPLE_RATE) {
    waiting = [];
    waitingSamples = 0;
    post({ type: "slow" });
  }
  void run();
}

self.onmessage = ({ data }: MessageEvent<ToWorker>) => {
  switch (data.type) {
    case "load":
      load().then(
        (loaded) => {
          recognizer = loaded;
          changed = true;
          post({ type: "ready" });
        },
        () => post({ type: "failed" }),
      );
      return;
    case "sound":
      port?.close();
      port = data.port;
      resampler = new Resampler(data.rate);
      port.onmessage = (event: MessageEvent<Float32Array>) => hear(event.data);
      return;
    case "listen_for":
      wanted = data;
      changed = true;
  }
};
