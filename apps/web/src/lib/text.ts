/** Wording shared by the screen, the voice and the match history. */
import { spokenScore } from "@pickleball/audio";
import {
  playerLabel,
  teamLabel,
  type FoldedMatch,
  type MatchState,
  type Names,
  type TimelineEntry,
} from "@pickleball/match-state";
import { scoreCall, servingSide } from "@pickleball/scoring-engine";
import { otherTeam, type MatchFormat, type MatchSummary, type TeamId } from "@pickleball/types";

export const callText = (state: MatchState) =>
  state.score ? scoreCall(state.score).join("–") : "";

export function serverText(state: MatchState, names: Names): string {
  if (!state.score) return "";
  const server = playerLabel(state.config, names, state.score.serverId);
  return `${server} serves from the ${servingSide(state.score)}`;
}

/** What the latest event did, in a few words. Always shown beside the score. */
export function resultText({ state, timeline }: FoldedMatch, names: Names): string {
  const last = timeline.at(-1)!;
  const { event, before, after } = last;
  const { config } = state;
  switch (event.type) {
    case "match_created":
      return "";
    case "game_started":
      return `Game ${event.gameNumber}`;
    case "rally_ended": {
      const { winner } = event.payload;
      if (!winner) return "Replay, no point";
      if (!before || !after) return "";
      const point = before.points[winner] !== after.points[winner];
      if (before.servingTeam !== after.servingTeam) {
        return point ? `Point and side out, ${teamLabel(config, winner)}` : "Side out";
      }
      return point ? `Point, ${teamLabel(config, winner)}` : "Second server";
    }
    case "event_voided": {
      const target = timeline.find((entry) => entry.event.id === event.payload.targetId);
      if (target?.event.type === "event_voided") return "Change put back";
      return target ? `Undone: ${eventName(target, state, names)}` : "Undone";
    }
    default:
      return eventName(last, state, names);
  }
}

/** One line for an entry in the match history. */
export function eventName(entry: TimelineEntry, state: MatchState, names: Names): string {
  const { event } = entry;
  const { config } = state;
  switch (event.type) {
    case "match_created":
      return "Match created";
    case "game_started":
      return `Game ${event.gameNumber} started, ${teamLabel(config, event.payload.servingTeam)} serving`;
    case "rally_ended": {
      const { winner } = event.payload;
      const server = entry.before && playerLabel(config, names, entry.before.serverId);
      const result = winner ? `Rally won by ${teamLabel(config, winner)}` : "Rally replayed";
      return server ? `${result} (${server} served)` : result;
    }
    case "score_set":
      if (event.payload.reason === "missed_calls") return "Caught up with the called score";
      return event.payload.reason === "technical_foul" ? "Technical foul" : "Score corrected";
    case "event_voided":
      return "Undo";
    case "timeout_started": {
      const { team, kind } = event.payload;
      if (kind === "medical") return "Medical time-out";
      return team ? `Time-out, ${teamLabel(config, team)}` : "Break";
    }
    case "timeout_ended":
      return "Play resumed";
    case "ends_set":
      return event.payload.changed ? "Ends changed" : "Stayed at the same ends";
    case "match_closed": {
      const { winner } = event.payload;
      return winner
        ? `${teamLabel(config, otherTeam(winner))} retired`
        : "Match stopped without a result";
    }
  }
}

/** Headline once a game or the match is over, or null during play. */
export function outcomeText({ phase, config, winner, games }: MatchState): string | null {
  if (phase === "game_over") {
    const { gameNumber, winner: team } = games.at(-1)!;
    return `${teamLabel(config, team)} won game ${gameNumber}`;
  }
  if (phase !== "match_over" && phase !== "closed") return null;
  return winner
    ? `${teamLabel(config, winner)} won the match`
    : "Match stopped without a result";
}

/** What the voice says after a change. */
export function announcement(folded: FoldedMatch, endsJustDue: boolean): string {
  const { state } = folded;
  const { score, phase, config } = state;
  if (!score) return "";
  const final = state.games.at(-1);
  const finalScore = final
    ? spokenScore([final.points[final.winner], final.points[otherTeam(final.winner)]])
    : "";
  if (phase === "match_over") return `Match, ${teamLabel(config, state.winner!)}. ${finalScore}`;
  if (phase === "game_over") return `Game, ${teamLabel(config, final!.winner)}. ${finalScore}`;
  if (phase === "closed") return "Match ended";
  if (phase === "paused") {
    const { team, kind } = state.timeout!;
    if (kind === "medical") return "Medical time-out";
    return team ? `Time-out, ${teamLabel(config, team)}` : "Break";
  }
  return spokenScore(scoreCall(score)) + (endsJustDue ? ". Change ends" : "");
}

export const formatText = (format: MatchFormat): string =>
  [
    format.play === "singles" ? "Singles" : "Doubles",
    format.scoring === "rally" ? "rally scoring" : "side-out scoring",
    `to ${format.pointsToWin}, win by ${format.winBy}`,
    format.bestOf === 1 ? "one game" : `best of ${format.bestOf}`,
  ].join(", ");

/** The score of each game, with the one being played last. */
export const gameScores = (
  match: Pick<MatchSummary, "games" | "points">,
): readonly Record<TeamId, number>[] => {
  const scores = match.games.map(({ points }) => points);
  const last = match.games.at(-1);
  const current = match.points;
  const alreadyListed =
    last && current && last.points.a === current.a && last.points.b === current.b;
  return current && !alreadyListed ? [...scores, current] : scores;
};

export const dateText = (at: number): string =>
  new Date(at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

export const clock = (ms: number) => {
  const seconds = Math.floor(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
};

export const sizeText = (bytes: number) =>
  bytes < 1e9 ? `${Math.ceil(bytes / 1e6)} MB` : `${(bytes / 1e9).toFixed(1)} GB`;
