/** Turns heard calls into match events. A call changes the score only through the match store. */
import { MODEL_ID, type Heard } from "@pickleball/listener";
import { meaningOf } from "@pickleball/match-state";
import type { ScoreState } from "@pickleball/types";
import type { MatchStore } from "../matchStore";

export type Outcome =
  | "scored"
  | "same"
  | "unclear"
  /** Fits only if a call was missed. Used once a second call agrees. */
  | "waiting"
  | "unrelated"
  | "not_saved";

export interface Feedback {
  call: readonly number[];
  outcome: Outcome;
}

export function createCaller(match: MatchStore) {
  /** A score that fits only if a call was missed, and the event it was heard after. */
  let pending: { state: ScoreState; call: string; after: number } | null = null;

  /** The number of events when the score was last called without changing. */
  let repeatedAt = 0;

  async function act({ call, match: fit }: Heard): Promise<Outcome> {
    const { folded, events } = match.store.getState();
    if (!folded) return "unrelated";
    const heard = { model: MODEL_ID, match: fit };
    const waiting = pending?.after === events.length ? pending : null;
    pending = null;
    const run = async (command: Parameters<MatchStore["run"]>[0]) =>
      (await match.run(command, heard)) ? "scored" : "not_saved";
    const endRally = (winner: "a" | "b") =>
      run({
        type: "end_rally",
        rallyId: match.store.getState().folded!.nextRallyId!,
        winner,
      });

    const meaning = meaningOf(folded, call);
    switch (meaning.kind) {
      case "same":
        return "same";
      case "unclear": {
        // After a tap, or at the start, the first call only repeats the score.
        const first = repeatedAt !== events.length && events.at(-1)!.source.kind !== "voice";
        repeatedAt = events.length;
        return meaning.mayRepeat && first ? "same" : "unclear";
      }
      case "rally":
        return endRally(meaning.winner);
      case "next_game":
        return run({ type: "start_game", start: meaning.start });
    }

    if (waiting) {
      const catchUp = () =>
        run({ type: "set_score", state: waiting.state, reason: "missed_calls" });
      if (waiting.call === call.join()) return catchUp();
      const next = meaningOf({ state: { ...folded.state, score: waiting.state } }, call);
      if (next.kind === "rally") {
        const caughtUp = await catchUp();
        return caughtUp === "scored" ? endRally(next.winner) : caughtUp;
      }
    }
    if (meaning.kind === "later") {
      pending = { state: meaning.state, call: call.join(), after: events.length };
      return "waiting";
    }
    // One stray call from another court should not lose a good one.
    pending = waiting;
    return "unrelated";
  }

  // One at a time, so that a call is judged against the score left by the one before it.
  let last: Promise<unknown> = Promise.resolve();
  return {
    hear(heard: Heard): Promise<Feedback> {
      const result = last.then(async () => ({ call: heard.call, outcome: await act(heard) }));
      last = result.catch(() => {});
      return result;
    },
  };
}
