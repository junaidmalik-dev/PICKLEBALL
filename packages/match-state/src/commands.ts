/** Turns what a person asked for into the next event, or explains why it cannot happen. */
import { applyPenalty } from "@pickleball/scoring-engine";
import {
  SCHEMA_VERSION,
  type MatchConfig,
  type MatchEvent,
  type MatchEventOf,
  type MatchEventType,
  type ScoreState,
  type TeamId,
} from "@pickleball/types";
import { fold, type FoldedMatch } from "./fold";

export type Command =
  | { type: "start_game"; start: MatchEventOf<"game_started">["payload"] }
  /** `rallyId` is the rally the person was looking at, so a stale tap is refused. */
  | { type: "end_rally"; rallyId: string; winner: TeamId | null; reason?: string }
  | { type: "undo" }
  | { type: "redo" }
  | { type: "set_score"; state: ScoreState; reason?: string }
  | { type: "penalty"; offender: TeamId }
  | { type: "start_timeout"; team: TeamId | null; kind: "standard" | "medical" | "other" }
  | { type: "end_timeout" }
  | { type: "answer_ends"; changed: boolean }
  | { type: "close_match"; retiredTeam: TeamId | null };

/** A called score that led to a command, and how well it was heard. */
export interface HeardCall {
  model: string;
  match: number;
}

/** Clock and ids are passed in, which keeps this package pure. */
export interface Context {
  now: number;
  newId: string;
  /** Present when the command came from a called score instead of a tap. */
  heard?: HeardCall;
}

export type Decision = { ok: true; event: MatchEvent } | { ok: false; reason: string };

type Payload<T extends MatchEventType> = MatchEventOf<T>["payload"];

function build<T extends MatchEventType>(
  type: T,
  payload: Payload<T>,
  fields: Pick<MatchEvent, "matchId" | "gameNumber" | "rallyId" | "seq" | "dedupeKey">,
  context: Context,
): MatchEvent {
  return {
    ...fields,
    id: context.newId,
    schemaVersion: SCHEMA_VERSION,
    type,
    at: context.now,
    source: context.heard ? { kind: "voice", model: context.heard.model } : { kind: "person" },
    confidence: context.heard
      ? { basis: "heard", match: context.heard.match }
      : { basis: "person" },
    evidence: [],
    causedBy: null,
    payload,
  } as MatchEvent;
}

export function createMatch(matchId: string, config: MatchConfig, context: Context): MatchEvent {
  return build(
    "match_created",
    { config },
    { matchId, gameNumber: null, rallyId: null, seq: 1, dedupeKey: "match_created" },
    context,
  );
}

function toPayload(
  folded: FoldedMatch,
  command: Command,
): { [T in MatchEventType]: { type: T; payload: Payload<T> } }[MatchEventType] | string {
  const { state, undoTarget, redoTarget } = folded;
  switch (command.type) {
    case "start_game":
      return { type: "game_started", payload: command.start };
    case "end_rally":
      return {
        type: "rally_ended",
        payload: { winner: command.winner, reason: command.reason ?? null },
      };
    case "undo":
      if (!undoTarget) return "There is nothing to undo.";
      return { type: "event_voided", payload: { targetId: undoTarget.id } };
    case "redo":
      if (!redoTarget) return "There is nothing to redo.";
      return { type: "event_voided", payload: { targetId: redoTarget.id } };
    case "set_score":
      return {
        type: "score_set",
        payload: { state: command.state, reason: command.reason ?? null },
      };
    case "penalty":
      if (!state.score) return "There is no score yet.";
      return {
        type: "score_set",
        payload: { state: applyPenalty(state.score, command.offender), reason: "technical_foul" },
      };
    case "start_timeout":
      return { type: "timeout_started", payload: { team: command.team, kind: command.kind } };
    case "end_timeout":
      return { type: "timeout_ended", payload: {} };
    case "answer_ends": {
      const swapped = state.nearTeam === "a" ? "b" : state.nearTeam === "b" ? "a" : null;
      return {
        type: "ends_set",
        payload: {
          nearTeam: command.changed ? swapped : state.nearTeam,
          changed: command.changed,
        },
      };
    }
    case "close_match": {
      const { retiredTeam } = command;
      return {
        type: "match_closed",
        payload: retiredTeam
          ? { reason: "retired", winner: retiredTeam === "a" ? "b" : "a" }
          : { reason: "abandoned", winner: null },
      };
    }
  }
}

export function decide(
  events: readonly MatchEvent[],
  command: Command,
  context: Context,
): Decision {
  const folded = fold(events);
  const { state } = folded;
  const made = toPayload(folded, command);
  if (typeof made === "string") return { ok: false, reason: made };

  const { type, payload } = made;
  const gameNumber =
    type === "event_voided"
      ? null
      : type === "game_started"
        ? state.games.length + 1
        : (state.score?.gameNumber ?? null);
  const rallyId = command.type === "end_rally" ? command.rallyId : null;
  // A rally's key is its id, so two reports of one rally collide. Other events may
  // legitimately repeat, so their key counts how many came before.
  const repeats = events.filter((event) => event.type === type).length + 1;
  const event = build(
    type,
    payload,
    {
      matchId: state.matchId,
      gameNumber,
      rallyId,
      seq: Math.max(...events.map((e) => e.seq)) + 1,
      dedupeKey: rallyId ? `${type}:${rallyId}` : `${type}:${repeats}`,
    },
    context,
  );
  const rejected = fold([...events, event]).timeline.at(-1)!.rejected;
  return rejected ? { ok: false, reason: rejected } : { ok: true, event };
}
