import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { numberWord, Speaker, spokenScore, type SpeechPort } from "../src";

const voice = (lang: string, localService: boolean, isDefault = false) =>
  ({ lang, localService, default: isDefault, name: lang }) as SpeechSynthesisVoice;

function setup(voices: SpeechSynthesisVoice[]) {
  const spoken: SpeechSynthesisUtterance[] = [];
  let changed = () => {};
  const port: SpeechPort = {
    synth: {
      speak: (utterance) => void spoken.push(utterance),
      cancel: vi.fn(),
      resume: vi.fn(),
      getVoices: () => voices,
      addEventListener: (_type: string, listener: unknown) => void (changed = listener as () => void),
    },
    createUtterance: (text) => ({ text }) as SpeechSynthesisUtterance,
  };
  const speaker = new Speaker(port);
  return { speaker, port, voices, change: () => changed(), texts: () => spoken.map((u) => u.text), spoken };
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

it("speaks scores as words (SCO-CALL)", () => {
  expect(spokenScore([0, 0, 2])).toBe("zero, zero, two");
  expect(spokenScore([10, 9])).toBe("ten, nine");
  expect([20, 21, 35, 100].map(numberWord)).toEqual(["twenty", "twenty-one", "thirty-five", "100"]);
});

describe("voice", () => {
  it("uses only voices that run on the phone", () => {
    const { speaker, spoken } = setup([voice("en-US", false, true), voice("en-GB", true)]);
    speaker.announce("one");
    vi.runAllTimers();
    expect(spoken[0]!.voice!.lang).toBe("en-GB");
  });
  it("reports when only remote voices exist, and stays silent", () => {
    const { speaker, texts } = setup([voice("en-US", false, true)]);
    expect(speaker.status).toBe("checking");
    speaker.announce("one");
    vi.runAllTimers();
    expect(speaker.status).toBe("unavailable");
    expect(texts()).toEqual([]);
  });
  it("picks up voices that load late", () => {
    const { speaker, voices, change } = setup([]);
    voices.push(voice("en-US", true));
    change();
    expect(speaker.status).toBe("ready");
  });
  it("copes with a browser that has no speech", () => {
    const speaker = new Speaker(null);
    speaker.unlock();
    speaker.announce("one");
    vi.runAllTimers();
    expect(speaker.status).toBe("unavailable");
  });
});

describe("announcing", () => {
  it("waits, so players can object first, and says only the latest", () => {
    const { speaker, texts } = setup([voice("en-US", true)]);
    speaker.announce("one, zero, two", 1500);
    vi.advanceTimersByTime(1000);
    speaker.announce("zero, zero, two", 1500);
    vi.advanceTimersByTime(1000);
    expect(texts()).toEqual([]);
    vi.advanceTimersByTime(500);
    expect(texts()).toEqual(["zero, zero, two"]);
  });
  it("is silent when turned off, including what was waiting", () => {
    const { speaker, texts } = setup([voice("en-US", true)]);
    speaker.announce("one", 1500);
    speaker.setEnabled(false);
    speaker.announce("two");
    vi.runAllTimers();
    expect(texts()).toEqual([]);
  });
});
