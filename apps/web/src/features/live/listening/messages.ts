import type { Call, Heard } from "@pickleball/listener";

export type ToWorker =
  | { type: "load" }
  /** Sound arrives on `port` in blocks of samples at `rate`. */
  | { type: "sound"; port: MessagePort; rate: number }
  | { type: "listen_for"; calls: readonly Call[]; expected: readonly Call[] };

export type FromWorker =
  | { type: "progress"; done: number }
  | { type: "ready" }
  | { type: "failed" }
  | { type: "heard"; heard: Heard }
  /** Loudness from 0 to 1, a few times a second. */
  | { type: "level"; level: number }
  /** The phone could not keep up, so some sound was skipped. */
  | { type: "slow" };
