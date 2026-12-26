export type CameraProblem = "unsupported" | "blocked" | "missing" | "busy" | "stopped";

export type CameraState =
  | { status: "off" | "starting" }
  /** `paused` is set while the phone withholds frames, for example during a phone call. */
  | { status: "on"; stream: MediaStream; paused: boolean }
  | { status: "failed"; problem: CameraProblem };

/**
 * All of these are wishes, so any camera will do. 60 frames a second is the most a web page is
 * expected to get (docs/DEVICE_COMPATIBILITY.md §3). Sound is never requested (docs/PRIVACY.md §2).
 */
const WANTED: MediaStreamConstraints = {
  audio: false,
  video: {
    facingMode: { ideal: "environment" },
    width: { ideal: 1920 },
    height: { ideal: 1080 },
    frameRate: { ideal: 60 },
  },
};

function problemFrom(error: unknown): CameraProblem {
  switch (error instanceof Error ? error.name : "") {
    case "NotAllowedError":
    case "SecurityError":
      return "blocked";
    case "NotFoundError":
    case "OverconstrainedError":
      return "missing";
    default:
      return "busy";
  }
}

const release = (stream: MediaStream) => stream.getTracks().forEach((track) => track.stop());

/** The phone's camera. It never throws: a failure is a state the screen can show. */
export class Camera {
  private state: CameraState = { status: "off" };
  private listeners = new Set<() => void>();
  /** Goes up on every start and stop, so that a late answer to an old request is ignored. */
  private attempt = 0;

  /** `devices` is missing in old browsers and on pages served without HTTPS. */
  constructor(private devices: Pick<MediaDevices, "getUserMedia"> | undefined) {}

  readonly getState = () => this.state;

  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };

  readonly start = async (): Promise<void> => {
    this.stop();
    const attempt = this.attempt;
    if (!this.devices) return this.set({ status: "failed", problem: "unsupported" });
    this.set({ status: "starting" });
    try {
      const stream = await this.devices.getUserMedia(WANTED);
      if (attempt !== this.attempt) return release(stream);
      this.watch(stream);
    } catch (error) {
      if (attempt === this.attempt) this.set({ status: "failed", problem: problemFrom(error) });
    }
  };

  readonly stop = (): void => {
    this.attempt += 1;
    const { state } = this;
    if (state.status === "off") return;
    this.set({ status: "off" });
    if (state.status === "on") release(state.stream);
  };

  private watch(stream: MediaStream) {
    const track = stream.getVideoTracks()[0]!;
    const current = () => this.state.status === "on" && this.state.stream === stream;
    const showPaused = () => {
      if (current()) this.set({ status: "on", stream, paused: track.muted });
    };
    track.addEventListener("mute", showPaused);
    track.addEventListener("unmute", showPaused);
    // Not fired by our own stop(), only when the phone or the user takes the camera away.
    track.addEventListener("ended", () => {
      if (current()) this.set({ status: "failed", problem: "stopped" });
    });
    this.set({ status: "on", stream, paused: track.muted });
  }

  private set(state: CameraState) {
    this.state = state;
    this.listeners.forEach((listener) => listener());
  }
}
