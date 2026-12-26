import { beforeEach, describe, expect, it, vi } from "vitest";
import { Recorder, type RecordingPiece, type RecordingStart } from "../src";

class FakeMedia extends EventTarget {
  static types = ["video/mp4"];
  static isTypeSupported = (type: string) => FakeMedia.types.includes(type);
  static last: FakeMedia;
  state = "inactive";
  mimeType = "video/mp4;codecs=avc1";
  start = vi.fn(() => void (this.state = "recording"));
  constructor(
    public stream: MediaStream,
    public options: MediaRecorderOptions,
  ) {
    super();
    FakeMedia.last = this;
  }
  piece(text: string) {
    this.dispatchEvent(Object.assign(new Event("dataavailable"), { data: new Blob([text]) }));
  }
  stop() {
    this.state = "inactive";
    this.piece("end");
    this.dispatchEvent(new Event("stop"));
  }
}
const Media = FakeMedia as unknown as typeof MediaRecorder;
const stream = { getAudioTracks: () => [] as unknown[] } as MediaStream;
const settled = () => new Promise((resolve) => setTimeout(resolve));

let time = 0;
let starts: RecordingStart[];
let pieces: RecordingPiece[];
let save: (piece: RecordingPiece) => Promise<void>;
const recorder = (media: typeof MediaRecorder | undefined = Media) =>
  new Recorder(
    (start) => {
      starts.push(start);
      return (piece) => save(piece);
    },
    media,
    () => time,
  );

beforeEach(() => {
  time = 1000;
  starts = [];
  pieces = [];
  save = async (piece) => void pieces.push(piece);
});

describe("Recorder", () => {
  it("saves each piece as it arrives, in order", async () => {
    const video = recorder();
    video.start(stream);
    expect(FakeMedia.last.start).toHaveBeenCalledWith(1000);
    time = 2000;
    FakeMedia.last.piece("one");
    await settled();
    expect(video.getState()).toEqual({ status: "recording", durationMs: 1000, bytes: 3 });
    time = 2500;
    video.stop();
    await settled();
    expect(video.getState()).toEqual({ status: "idle", result: "saved" });
    expect(starts).toEqual([{ startedAt: 1000, type: "video/mp4" }]);
    expect(pieces.map(({ seq, durationMs }) => [seq, durationMs])).toEqual([[0, 1000], [1, 1500]]);
  });

  it("stops when the phone cannot save, and leaves no gap", async () => {
    save = async (piece) => {
      if (piece.seq === 1) throw new DOMException("full", "QuotaExceededError");
      pieces.push(piece);
    };
    const video = recorder();
    video.start(stream);
    FakeMedia.last.piece("one");
    FakeMedia.last.piece("two");
    FakeMedia.last.piece("three");
    await settled();
    expect(FakeMedia.last.state).toBe("inactive");
    expect(video.getState()).toEqual({ status: "idle", result: "failed" });
    expect(pieces.map((piece) => piece.seq)).toEqual([0]);
  });

  it("ignores a second start, and can record again afterwards", async () => {
    const video = recorder();
    video.start(stream);
    const first = FakeMedia.last;
    video.start(stream);
    expect(FakeMedia.last).toBe(first);
    video.stop();
    await settled();
    video.start(stream);
    expect(FakeMedia.last).not.toBe(first);
    expect(video.getState()).toMatchObject({ status: "recording" });
  });

  it("is not offered when the browser cannot record", () => {
    class None extends FakeMedia {
      static override isTypeSupported = () => false;
    }
    expect(recorder().supported).toBe(true);
    expect(recorder(None as unknown as typeof MediaRecorder).supported).toBe(false);
  });
});
