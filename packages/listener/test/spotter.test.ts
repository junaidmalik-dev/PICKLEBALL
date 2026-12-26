import { expect, it } from "vitest";
import { Features, Resampler, spellings, Spotter, type Call, type Heard, type Scorer } from "../src";

/** Plays tokens as a perfectly sure model would: one, then a pause, then the next. */
async function speak(spotter: Spotter, tokens: readonly number[], confidence = 12) {
  const heard: Heard[] = [];
  const frames = [...tokens.flatMap((token) => [token, 0]), ...Array<number>(20).fill(0)];
  for (const frame of frames) {
    const row = new Float32Array(500).fill(-confidence);
    row[frame] = 0;
    const scorer: Scorer = async (contexts) => contexts.map(() => row);
    const found = await spotter.step(scorer);
    if (found) heard.push(found);
  }
  return heard.map(({ call }) => call.join("-"));
}
const say = (...call: number[]) => call.flatMap((number) => spellings(number)[0]!);
const CALLS: Call[] = Array.from({ length: 16 * 16 * 2 }, (_, i) => [i >> 5, (i >> 1) & 15, (i & 1) + 1]);

function listening(...expected: Call[]) {
  const spotter = new Spotter();
  spotter.listenFor(CALLS, expected);
  return spotter;
}

it("hears a call, alone or inside other speech", async () => {
  const other = [100, 101, 102];
  expect(await speak(listening(), say(4, 3, 2))).toEqual(["4-3-2"]);
  expect(await speak(listening(), [...other, ...say(10, 0, 1), ...other])).toEqual(["10-0-1"]);
});

it("hears nothing in other speech or in part of a call", async () => {
  expect(await speak(listening([4, 3, 2]), [100, 101, 102, 103, 104])).toEqual([]);
  expect(await speak(listening([4, 3, 2]), say(4, 3))).toEqual([]);
});

it("hears two calls in a row", async () => {
  const spotter = listening();
  expect(await speak(spotter, say(4, 3, 2))).toEqual(["4-3-2"]);
  expect(await speak(spotter, say(5, 3, 2))).toEqual(["5-3-2"]);
});

it("prefers the longer number and the longer call", async () => {
  const rally = new Spotter();
  rally.listenFor([[5, 4], [5, 14]], [[5, 4]]);
  expect(await speak(rally, say(5, 14))).toEqual(["5-14"]);
  expect(await speak(rally, say(5, 4))).toEqual(["5-4"]);
  const final = listening([11, 7, 2], [11, 7]);
  expect(await speak(final, say(11, 7, 2))).toEqual(["11-7-2"]);
  expect(await speak(final, say(11, 7))).toEqual(["11-7"]);
});

it("takes a poor match only for a call that can come next", async () => {
  // "Four" is heard as something else, which costs 5.
  const unsure = [100, ...say(3, 2)];
  expect(await speak(listening(), unsure, 5)).toEqual([]);
  expect(await speak(listening([4, 3, 2]), unsure, 5)).toEqual(["4-3-2"]);
});

it("gives the same features however the sound is cut up", () => {
  const sound = Float32Array.from({ length: 5000 }, (_, i) => Math.sin(i / 5) * 0.3);
  const whole = new Features().add(sound);
  const parts = new Features();
  const cut = [0, 700, 701, 3000, 5000];
  expect(cut.slice(1).flatMap((end, i) => parts.add(sound.slice(cut[i], end)))).toEqual(whole);
  expect(whole[0]).toHaveLength(80);
});

it("resamples a tone without changing it", () => {
  const rate = 48000;
  const resampler = new Resampler(rate);
  const tone = Float32Array.from({ length: rate }, (_, i) => Math.sin((2 * Math.PI * 440 * i) / rate));
  const out = [tone.slice(0, 10000), tone.slice(10000)].flatMap((part) => [...resampler.add(part)]);
  expect(Math.abs(out.length - 16000)).toBeLessThan(20);
  const middle = out.slice(1000, 15000);
  expect(Math.max(...middle)).toBeCloseTo(1, 1);
  const crossings = middle.filter((x, i) => i > 0 && x >= 0 && middle[i - 1]! < 0).length;
  expect(crossings / (middle.length / 16000)).toBeCloseTo(440, -1);
});
