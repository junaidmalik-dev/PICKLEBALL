import { describe, expect, it, vi } from "vitest";
import { Camera, FrameMeter } from "../src";

class FakeTrack extends EventTarget {
  muted = false;
  stop = vi.fn();
  fire(type: "mute" | "unmute" | "ended") {
    if (type !== "ended") this.muted = type === "mute";
    this.dispatchEvent(new Event(type));
  }
}
function fakeStream() {
  const track = new FakeTrack();
  const stream = { getTracks: () => [track], getVideoTracks: () => [track] };
  return { track, stream: stream as unknown as MediaStream };
}
const failing = (name: string) =>
  new Camera({ getUserMedia: () => Promise.reject(Object.assign(new Error(name), { name })) });

describe("Camera", () => {
  it("asks for the rear camera and never for sound", async () => {
    const getUserMedia = vi.fn<MediaDevices["getUserMedia"]>(async () => fakeStream().stream);
    const camera = new Camera({ getUserMedia });
    await camera.start();
    expect(camera.getState()).toMatchObject({ status: "on", paused: false });
    expect(getUserMedia.mock.calls[0]![0]).toMatchObject({
      audio: false,
      video: { facingMode: { ideal: "environment" } },
    });
  });

  it.each([
    ["NotAllowedError", "blocked"],
    ["NotFoundError", "missing"],
    ["OverconstrainedError", "missing"],
    ["NotReadableError", "busy"],
  ])("turns %s into the state %s", async (name, problem) => {
    const camera = failing(name);
    await camera.start();
    expect(camera.getState()).toEqual({ status: "failed", problem });
  });

  it("says so when the browser offers no camera", async () => {
    const camera = new Camera(undefined);
    await camera.start();
    expect(camera.getState()).toEqual({ status: "failed", problem: "unsupported" });
  });

  it("releases the camera when stopped", async () => {
    const { stream, track } = fakeStream();
    const camera = new Camera({ getUserMedia: async () => stream });
    await camera.start();
    camera.stop();
    expect(track.stop).toHaveBeenCalledOnce();
    expect(camera.getState()).toEqual({ status: "off" });
  });

  it("releases a camera that is granted after the user has given up", async () => {
    const { stream, track } = fakeStream();
    let grant!: (stream: MediaStream) => void;
    const camera = new Camera({ getUserMedia: () => new Promise((resolve) => (grant = resolve)) });
    const started = camera.start();
    camera.stop();
    grant(stream);
    await started;
    expect(track.stop).toHaveBeenCalledOnce();
    expect(camera.getState()).toEqual({ status: "off" });
  });

  it("follows the phone pausing, resuming and taking the camera", async () => {
    const { stream, track } = fakeStream();
    const camera = new Camera({ getUserMedia: async () => stream });
    await camera.start();
    track.fire("mute");
    expect(camera.getState()).toMatchObject({ paused: true });
    track.fire("unmute");
    expect(camera.getState()).toMatchObject({ paused: false });
    track.fire("ended");
    expect(camera.getState()).toEqual({ status: "failed", problem: "stopped" });
  });
});

describe("FrameMeter", () => {
  it("reports the frames that arrived, whatever was asked for", () => {
    const meter = new FrameMeter();
    const rates = Array.from({ length: 61 }, (_, i) => meter.add(i * 40, i)).filter(Boolean);
    expect(rates).toEqual([25]);
  });

  it("counts frames that were skipped between two callbacks", () => {
    const meter = new FrameMeter();
    meter.add(0, 10);
    expect(meter.add(2000, 130)).toBe(60);
  });

  it("starts again when the count goes back", () => {
    const meter = new FrameMeter();
    meter.add(0, 500);
    expect(meter.add(3000, 1)).toBeNull();
    expect(meter.add(5000, 61)).toBe(30);
  });
});
