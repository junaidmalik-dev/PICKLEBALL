import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { CameraState } from "@pickleball/camera-engine";
import { expectedCalls, possibleCalls, type FoldedMatch } from "@pickleball/match-state";
import { useSettings } from "../../../lib/services";
import { Button, Dialog } from "../../../ui/controls";
import type { MatchStore } from "../matchStore";
import { createCaller, type Feedback } from "./caller";
import { Listening, type ListeningProblem, type ListeningState } from "./listening";

const PROBLEMS: Record<ListeningProblem, string> = {
  unsupported: "This browser cannot listen for calls.",
  blocked: "The microphone is blocked. Allow it for this site in your browser or phone settings.",
  missing: "No microphone was found.",
  busy: "The microphone did not start. Close other apps that use it.",
  stopped: "The microphone stopped.",
  model: "Listening could not start. The first time, it needs an internet connection.",
};

/** Short, because it has to be read from the court. */
function feedbackText({ call, outcome }: Feedback): string {
  const heard = `Heard ${call.join("–")}`;
  switch (outcome) {
    case "scored":
    case "same":
      return heard;
    case "unclear":
      return `${heard}. Tap who won`;
    case "waiting":
      return `${heard}? Call it again`;
    case "unrelated":
      return `${heard}, not used`;
    case "not_saved":
      return `${heard}, not saved. Tap who won`;
  }
}

export interface Voice {
  state: ListeningState;
  text: string;
  watchLevel: Listening["watchLevel"];
  start: () => void;
  stop: () => void;
}

/** Keeps score from called scores while it is on. */
export function useVoice(match: MatchStore, folded: FoldedMatch, camera: CameraState): Voice {
  const [listening] = useState(() => new Listening());
  const state = useSyncExternalStore(listening.subscribe, listening.getState);
  const caller = useMemo(() => createCaller(match), [match]);
  const [message, setMessage] = useState<{ text: string; after: number } | null>(null);
  const { sound } = useSettings();
  const { phase, config } = folded.state;
  const over = phase === "match_over" || phase === "closed";
  const track = camera.status === "on" && camera.sound ? camera.stream.getAudioTracks()[0]! : null;

  useEffect(() => {
    listening.reportTo(async (heard) => {
      const feedback = await caller.hear(heard);
      const { outcome } = feedback;
      setMessage({ text: feedbackText(feedback), after: match.store.getState().events.length });
      if (!sound) return;
      if (outcome === "scored") listening.tone("scored");
      else if (outcome !== "same" && outcome !== "unrelated") listening.tone("unsure");
    });
  }, [listening, caller, match, sound]);
  useEffect(() => {
    listening.listenFor(possibleCalls(config), expectedCalls(folded));
  }, [listening, config, folded]);
  useEffect(() => {
    if (track) listening.share(track);
  }, [listening, track]);
  useEffect(() => {
    if (over) listening.stop();
    return listening.stop;
  }, [listening, over]);

  const text = () => {
    if (state.status === "starting") return `Getting ready… ${Math.round(state.done * 100)}%`;
    if (state.status !== "on") return "";
    if (state.paused) return "Microphone paused by the phone";
    // A tap or an undo since then makes the message out of date.
    if (message?.after === folded.timeline.length) return message.text;
    return state.slow ? "Listening, but slowly" : "Listening";
  };
  return {
    state,
    text: text(),
    watchLevel: listening.watchLevel,
    start: () => {
      setMessage(null);
      void listening.start(track);
    },
    stop: listening.stop,
  };
}

/** What was heard, with a bar that moves with the sound. Read out by VoiceStatus instead. */
export function VoiceLine({ voice }: { voice: Voice }) {
  const { watchLevel } = voice;
  const meter = useRef<HTMLSpanElement>(null);
  useEffect(
    () =>
      watchLevel((level) => {
        if (meter.current) meter.current.style.width = `${level * 100}%`;
      }),
    [watchLevel],
  );
  if (!voice.text) return null;
  return (
    <div className="w-full max-w-64">
      <p className="text-base leading-tight font-semibold">{voice.text}</p>
      <div className="mt-0.5 h-1.5 overflow-hidden rounded-full bg-raised">
        <span ref={meter} data-testid="loudness" className="block h-full w-0 rounded-full bg-go" />
      </div>
    </div>
  );
}

export function VoiceStatus({ voice }: { voice: Voice }) {
  const { state } = voice;
  return (
    <>
      <p className="sr-only" role="status" data-testid="voice">
        {voice.text}
      </p>
      <div role="alert">
        {state.status === "failed" && (
          <div className="mb-2 flex items-center justify-between gap-2 rounded-xl bg-white p-2 pl-3 text-black">
            <p className="text-lg font-semibold">{PROBLEMS[state.problem]} Tapping still works.</p>
            <Button onClick={voice.stop}>OK</Button>
          </div>
        )}
      </div>
    </>
  );
}

export function VoiceDialog({
  serverNumber,
  onStart,
  onClose,
}: {
  serverNumber: boolean;
  onStart: () => void;
  onClose: () => void;
}) {
  return (
    <Dialog
      title="Keep score by voice"
      onClose={onClose}
      action={
        <Button look="primary" className="min-h-16 w-full" onClick={onStart}>
          Turn on microphone
        </Button>
      }
    >
      <p className="text-lg">Before each serve, the server calls the whole score:</p>
      <p className="my-3 rounded-xl bg-black p-4 text-2xl font-bold">
        {serverNumber ? "“Four, three, two”" : "“Four, three”"}
      </p>
      <ul className="list-disc space-y-2 pl-5 text-lg">
        <li>A high beep means the score changed. A low double beep means look at the screen.</li>
        <li>
          This is a trial. It has not been tested on a court and will miss some calls. Tap or undo
          when the score is wrong.
        </li>
        <li>
          The microphone hears people nearby. Sound is used on this phone only, and is not kept or
          sent.
        </li>
        <li>The first time, it downloads about 17 MB.</li>
      </ul>
    </Dialog>
  );
}
