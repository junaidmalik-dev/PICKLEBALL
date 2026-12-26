/** The microphone and the speech model, as one thing that is on, off or has failed. */
import type { Call, Heard } from "@pickleball/listener";
import type { FromWorker, ToWorker } from "./messages";

export type ListeningProblem = "unsupported" | "blocked" | "missing" | "busy" | "stopped" | "model";

export type ListeningState =
  | { status: "off" }
  | { status: "starting"; done: number }
  /** `paused` is set while the phone withholds sound, for example during a phone call. */
  | { status: "on"; paused: boolean; slow: boolean }
  | { status: "failed"; problem: ListeningProblem };

/** Sound as it is. Phone-call processing is made for a mouth close to the phone. */
const SOUND: MediaTrackConstraints = {
  echoCancellation: false,
  noiseSuppression: false,
  autoGainControl: false,
};

function problemFrom(error: unknown): ListeningProblem {
  const name = error instanceof Error ? error.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") return "blocked";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "missing";
  return "busy";
}

interface Parts {
  context: AudioContext;
  worker: Worker;
  capture?: AudioWorkletNode;
  source?: MediaStreamAudioSourceNode;
  track?: MediaStreamTrack;
}

/** It never throws: a failure is a state the screen can show. */
export class Listening {
  private state: ListeningState = { status: "off" };
  private listeners = new Set<() => void>();
  private parts: Parts | null = null;
  private wanted: { calls: readonly Call[]; expected: readonly Call[] } = { calls: [], expected: [] };
  private report: (heard: Heard) => void = () => {};
  private meters = new Set<(level: number) => void>();

  readonly getState = () => this.state;
  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };

  /** Call this straight from a tap. `shared` is a microphone track that is already open. */
  readonly start = async (shared: MediaStreamTrack | null): Promise<void> => {
    this.stop();
    if (!navigator.mediaDevices || typeof AudioWorkletNode === "undefined") {
      return this.set({ status: "failed", problem: "unsupported" });
    }
    // Created before anything is awaited, because iPhones allow sound only from a tap.
    const parts: Parts = {
      context: new AudioContext(),
      worker: new Worker(new URL("./worker.ts", import.meta.url), { type: "module" }),
    };
    this.parts = parts;
    this.set({ status: "starting", done: 0 });
    parts.worker.onmessage = ({ data }: MessageEvent<FromWorker>) => {
      if (this.parts === parts) this.receive(data);
    };
    parts.worker.onerror = () => {
      if (this.parts === parts) this.fail("model");
    };
    this.send({ type: "listen_for", ...this.wanted });
    try {
      const track =
        shared?.clone() ??
        (await navigator.mediaDevices.getUserMedia({ audio: SOUND })).getAudioTracks()[0]!;
      if (this.parts !== parts) return track.stop();
      parts.track = track;
      await parts.context.audioWorklet.addModule("/listener/capture.js");
      if (this.parts !== parts) return;
      this.connect(parts, track);
      this.send({ type: "load" });
      document.addEventListener("visibilitychange", this.wake);
    } catch (error) {
      if (this.parts === parts) this.fail(problemFrom(error));
    }
  };

  readonly reportTo = (report: (heard: Heard) => void) => {
    this.report = report;
  };

  /** Loudness from 0 to 1, a few times a second. */
  readonly watchLevel = (meter: (level: number) => void) => {
    this.meters.add(meter);
    return () => void this.meters.delete(meter);
  };

  /** Moves to another open microphone, because opening one can silence the last one. */
  readonly share = (track: MediaStreamTrack) => {
    const { parts } = this;
    if (!parts?.capture) return;
    parts.track?.stop();
    this.connect(parts, track.clone());
  };

  readonly stop = () => {
    const { parts } = this;
    this.parts = null;
    document.removeEventListener("visibilitychange", this.wake);
    if (parts) {
      parts.worker.terminate();
      parts.track?.stop();
      void parts.context.close();
    }
    if (this.state.status !== "off") this.set({ status: "off" });
  };

  listenFor(calls: readonly Call[], expected: readonly Call[]) {
    this.wanted = { calls, expected };
    this.send({ type: "listen_for", calls, expected });
  }

  /** A short tone, so that players away from the screen know what happened. */
  tone(kind: "scored" | "unsure") {
    const context = this.parts?.context;
    if (!context) return;
    const notes = kind === "scored" ? [880] : [330, 330];
    notes.forEach((hertz, i) => {
      const at = context.currentTime + i * 0.2;
      const note = context.createOscillator();
      const volume = context.createGain();
      note.frequency.value = hertz;
      volume.gain.setValueAtTime(0.4, at);
      volume.gain.exponentialRampToValueAtTime(0.001, at + 0.16);
      note.connect(volume).connect(context.destination);
      note.start(at);
      note.stop(at + 0.17);
    });
  }

  private connect(parts: Parts, track: MediaStreamTrack) {
    const { context } = parts;
    parts.track = track;
    parts.source?.disconnect();
    parts.source = context.createMediaStreamSource(new MediaStream([track]));
    if (!parts.capture) {
      const capture = new AudioWorkletNode(context, "capture");
      const { port1, port2 } = new MessageChannel();
      capture.port.postMessage(port1, [port1]);
      parts.worker.postMessage(
        { type: "sound", port: port2, rate: context.sampleRate } satisfies ToWorker,
        [port2],
      );
      // Its output is silent. Browsers run it only while it leads to the speaker.
      capture.connect(context.destination);
      parts.capture = capture;
    }
    parts.source.connect(parts.capture);
    void context.resume();
    const isCurrent = () => this.parts === parts && parts.track === track;
    const update = () => {
      if (isCurrent() && this.state.status === "on") this.set({ ...this.state, paused: track.muted });
    };
    track.addEventListener("mute", update);
    track.addEventListener("unmute", update);
    track.addEventListener("ended", () => {
      if (isCurrent()) this.fail("stopped");
    });
    update();
  }

  /** Phones stop sound when the app is left, and may not start it again. */
  private readonly wake = () => {
    if (document.visibilityState === "visible") void this.parts?.context.resume();
  };

  private receive(message: FromWorker) {
    switch (message.type) {
      case "progress":
        return this.set({ status: "starting", done: message.done });
      case "ready":
        return this.set({ status: "on", paused: this.parts?.track?.muted ?? false, slow: false });
      case "failed":
        return this.fail("model");
      case "slow":
        if (this.state.status === "on") this.set({ ...this.state, slow: true });
        return;
      case "level":
        return this.meters.forEach((meter) => meter(message.level));
      case "heard":
        return this.report(message.heard);
    }
  }

  private fail(problem: ListeningProblem) {
    this.stop();
    this.set({ status: "failed", problem });
  }
  private send(message: ToWorker) {
    this.parts?.worker.postMessage(message);
  }
  private set(state: ListeningState) {
    this.state = state;
    this.listeners.forEach((listener) => listener());
  }
}
