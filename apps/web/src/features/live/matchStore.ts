import { createStore } from "zustand/vanilla";
import {
  decide,
  fold,
  type Command,
  type FoldedMatch,
  type HeardCall,
  type Names,
} from "@pickleball/match-state";
import { StaleLogError, type Storage } from "@pickleball/storage";
import type { MatchEvent } from "@pickleball/types";
import { newId } from "../../lib/id";
import { announcement } from "../../lib/text";

/** Players get this long to object before the voice calls the score. */
export const ANNOUNCE_DELAY_MS = 1500;
/** A second tap this soon is taken as part of the same tap. */
export const TAP_GUARD_MS = 600;

export interface MatchView {
  status: "loading" | "ready" | "missing" | "unreadable";
  events: MatchEvent[];
  folded: FoldedMatch | null;
  names: Names;
  /** True briefly after a result, while the rally buttons ignore taps. */
  guarded: boolean;
  problem: string | null;
}

interface Services {
  storage: Pick<Storage, "loadLog" | "append" | "listPlayers">;
  announce: (text: string, delayMs?: number) => void;
}

/** Holds one match for the screen. The only way to change it is to store an event. */
export function createMatchStore(matchId: string, { storage, announce }: Services) {
  const store = createStore<MatchView>()(() => ({
    status: "loading",
    events: [],
    folded: null,
    names: {},
    guarded: false,
    problem: null,
  }));
  let busy = false;
  let guardTimer: ReturnType<typeof setTimeout> | undefined;

  async function load() {
    try {
      const [events, players] = await Promise.all([storage.loadLog(matchId), storage.listPlayers()]);
      if (events.length === 0) return store.setState({ status: "missing" });
      const names = Object.fromEntries(players.map((player) => [player.id, player.name]));
      store.setState({ status: "ready", events, folded: fold(events), names });
    } catch {
      store.setState({ status: "unreadable" });
    }
  }

  /** Stores the event first, then shows it. Returns whether it happened. */
  async function run(command: Command, heard?: HeardCall): Promise<boolean> {
    const { events, folded } = store.getState();
    if (busy || !folded) return false;
    busy = true;
    try {
      const decision = decide(events, command, { now: Date.now(), newId: newId(), heard });
      if (!decision.ok) {
        store.setState({ problem: decision.reason });
        return false;
      }
      await storage.append(decision.event);
      const next = [...events, decision.event];
      const after = fold(next);
      const endsJustDue =
        after.state.endChange === "due" && folded.state.endChange !== "due";
      const isRally = command.type === "end_rally";
      store.setState({
        events: next,
        folded: after,
        problem: null,
        guarded: isRally || command.type === "undo",
      });
      clearTimeout(guardTimer);
      guardTimer = setTimeout(() => store.setState({ guarded: false }), TAP_GUARD_MS);
      if (heard && after.state.phase === "ready" && !endsJustDue) {
        // The server has just said it, and is about to serve.
        announce("");
      } else if (command.type !== "answer_ends") {
        announce(announcement(after, endsJustDue), isRally ? ANNOUNCE_DELAY_MS : 0);
      }
      return true;
    } catch (error) {
      if (error instanceof StaleLogError) {
        await load();
        store.setState({
          problem: "This match was changed in another tab. This is the latest score.",
        });
      } else {
        store.setState({ problem: "Not saved, so the score has not changed. Please try again." });
      }
      return false;
    } finally {
      busy = false;
    }
  }

  return { store, load, run, dismissProblem: () => store.setState({ problem: null }) };
}
export type MatchStore = ReturnType<typeof createMatchStore>;
