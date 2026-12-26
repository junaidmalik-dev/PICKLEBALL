export type CameraProblem = "unsupported" | "blocked" | "missing" | "busy" | "stopped";

export type CameraState =
  | { status: "off" | "starting" }
  /**
   * `paused` is set while the phone withholds frames, for example during a phone call.
   * `smoothRefused` is set when 60 frames a second was chosen and the browser did not allow it.
   */
  | { status: "on"; stream: MediaStream; sound: boolean; paused: boolean; smoothRefused: boolean }
  | { status: "failed"; problem: CameraProblem };

/** Safari may allow 60 frames a second only at some sizes (docs/DEVICE_COMPATIBILITY.md §3). */
export type Picture = "sharp" | "smooth";

/** All of these are wishes, so any camera will do. Both ask for the highest rate a page may get. */
const wanted = (width: number, height: number): MediaTrackConstraints => ({
  facingMode: { ideal: "environment" },
  width: { ideal: width },
  height: { ideal: height },
  frameRate: { ideal: 60 },
});
const WANTED: Record<Picture, MediaTrackConstraints> = {
  sharp: wanted(1920, 1080),
  smooth: wanted(1280, 720),
};
/** Calls and the hit of the ball should be kept as they are, not treated as noise on a phone call. */
const SOUND: MediaTrackConstraints = {
  echoCancellation: false,
  noiseSuppression: false,
  autoGainControl: false,
};
/** The lowest rate that counts as smooth. */
const SMOOTH_FPS = 50;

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

/** A smaller picture is worth it only for the higher rate, so without that, go back to sharp. */
async function keepIfSmooth(stream: MediaStream): Promise<boolean> {
  const track = stream.getVideoTracks()[0]!;
  if ((track.getSettings().frameRate ?? 0) >= SMOOTH_FPS) return true;
  await track.applyConstraints(WANTED.sharp).catch(() => {});
  return false;
}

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

  /** The microphone is opened only when `sound` is chosen (docs/PRIVACY.md §2). */
  readonly start = async ({
    picture = "sharp",
    sound = false,
  }: { picture?: Picture; sound?: boolean } = {}): Promise<void> => {
    this.stop();
    const attempt = this.attempt;
    if (!this.devices) return this.set({ status: "failed", problem: "unsupported" });
    this.set({ status: "starting" });
    try {
      const stream = await this.devices.getUserMedia({
        audio: sound && SOUND,
        video: WANTED[picture],
      });
      const smoothRefused = picture === "smooth" && !(await keepIfSmooth(stream));
      if (attempt !== this.attempt) return release(stream);
      this.watch(stream, sound, smoothRefused);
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

  private watch(stream: MediaStream, sound: boolean, smoothRefused: boolean) {
    const track = stream.getVideoTracks()[0]!;
    const current = () => this.state.status === "on" && this.state.stream === stream;
    const show = () => this.set({ status: "on", stream, sound, paused: track.muted, smoothRefused });
    const showPaused = () => {
      if (current()) show();
    };
    track.addEventListener("mute", showPaused);
    track.addEventListener("unmute", showPaused);
    // Not fired by our own stop(), only when the phone or the user takes the camera away.
    track.addEventListener("ended", () => {
      if (current()) this.set({ status: "failed", problem: "stopped" });
    });
    show();
  }

  private set(state: CameraState) {
    this.state = state;
    this.listeners.forEach((listener) => listener());
  }
}
