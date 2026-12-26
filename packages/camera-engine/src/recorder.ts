/** What is known about a recording before its first piece arrives. */
export interface RecordingStart {
  startedAt: number;
  type: string;
}

export interface RecordingPiece {
  /** Counts up from 0 within a recording. */
  seq: number;
  data: Blob;
  /** Length of the recording up to the end of this piece. */
  durationMs: number;
}

export type RecorderState =
  /** `failed` means that saving or recording broke off. Pieces saved before that are kept. */
  | { status: "idle"; result: "none" | "saved" | "failed" }
  | { status: "recording"; durationMs: number; bytes: number };

/** MP4 first, because phones can keep it with their other videos. */
const typesFor = (sound: boolean) => [
  `video/mp4;codecs=avc1.64002A${sound ? ",mp4a.40.2" : ""}`,
  "video/mp4",
  "video/webm",
];

/**
 * One piece a second, saved as it arrives, so that a crash loses little and long videos do not
 * fill the memory. Safari can also freeze the picture when no interval is given
 * (https://bugs.webkit.org/show_bug.cgi?id=315091).
 */
const PIECE_MS = 1000;

/** About 60 MB a minute. */
const BITS_PER_SECOND = 8_000_000;

/** Records the camera, with sound if the stream has any, and hands over each piece to be saved. It never throws. */
export class Recorder {
  private state: RecorderState = { status: "idle", result: "none" };
  private listeners = new Set<() => void>();
  private current: MediaRecorder | null = null;

  constructor(
    private startSaving: (start: RecordingStart) => (piece: RecordingPiece) => Promise<void>,
    private Media: typeof MediaRecorder | undefined = globalThis.MediaRecorder,
    private now: () => number = Date.now,
  ) {}

  get supported(): boolean {
    return this.type(false) !== undefined;
  }

  readonly getState = () => this.state;

  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };

  readonly start = (stream: MediaStream): void => {
    const mimeType = this.type(stream.getAudioTracks().length > 0);
    if (this.current || !this.Media || !mimeType) return;
    const options = {
      mimeType,
      videoBitsPerSecond: BITS_PER_SECOND,
      // Chrome hands over MP4 only at a key frame, which it otherwise makes every few seconds.
      // TypeScript does not know this option yet.
      videoKeyFrameIntervalDuration: PIECE_MS,
    };
    let media: MediaRecorder;
    try {
      media = new this.Media(stream, options);
      media.start(PIECE_MS);
    } catch {
      return this.set({ status: "idle", result: "failed" });
    }
    this.current = media;

    const startedAt = this.now();
    const type = (media.mimeType || mimeType).split(";")[0]!;
    const save = this.startSaving({ startedAt, type });
    let saving = Promise.resolve();
    let failed = false;
    let seq = 0;
    let bytes = 0;

    media.addEventListener("dataavailable", ({ data }) => {
      if (failed || data.size === 0) return;
      const piece = { seq: seq++, data, durationMs: this.now() - startedAt };
      // One after another, so that a saved recording never has a gap.
      saving = saving
        .then(async () => {
          if (failed) return;
          await save(piece);
          bytes += data.size;
          if (this.current === media) {
            this.set({ status: "recording", durationMs: piece.durationMs, bytes });
          }
        })
        .catch(() => {
          failed = true;
          if (media.state !== "inactive") media.stop();
        });
    });
    media.addEventListener("error", () => {
      failed = true;
    });
    // Also fired when the camera is taken away.
    media.addEventListener("stop", () => {
      void saving.then(() => {
        if (this.current !== media) return;
        this.current = null;
        this.set({ status: "idle", result: failed || bytes === 0 ? "failed" : "saved" });
      });
    });
    this.set({ status: "recording", durationMs: 0, bytes: 0 });
  };

  readonly stop = (): void => {
    if (this.current && this.current.state !== "inactive") this.current.stop();
  };

  private type(sound: boolean) {
    return typesFor(sound).find((type) => this.Media?.isTypeSupported(type));
  }

  private set(state: RecorderState) {
    this.state = state;
    this.listeners.forEach((listener) => listener());
  }
}
