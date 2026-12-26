/**
 * What a called score means for this match. The server calls the score before serving
 * (SCO-CALL), so the call shows how the rally before it ended.
 */
import {
  applyRally,
  gameWinner,
  rallyResultsMatching,
  scoreCall,
  startGame,
} from "@pickleball/scoring-engine";
import {
  otherTeam,
  type MatchConfig,
  type MatchEventOf,
  type ScoreState,
  type TeamId,
} from "@pickleball/types";
import { gamesWon, nextGameDefaults, type FoldedMatch, type MatchState } from "./fold";

type Call = readonly number[];

export type Meaning =
  /** The score already shown: a repeat, a replay, or the app's own voice. */
  | { kind: "same" }
  | { kind: "rally"; winner: TeamId }
  | { kind: "next_game"; start: MatchEventOf<"game_started">["payload"] }
  /**
   * The call fits more than one result. From a tie in rally scoring, it is the same
   * whoever won. From a tie in singles, a side-out leaves the call unchanged, so it may
   * also be a repeat (`mayRepeat`).
   */
  | { kind: "unclear"; mayRepeat: boolean }
  /** Fits only if at least one call was missed, so it needs a second sign. */
  | { kind: "later"; state: ScoreState }
  | { kind: "unrelated" };

/** How many rallies in a row may have gone unheard. */
const MAX_MISSED = 6;

const sameCall = (a: Call, b: Call) => a.length === b.length && a.every((n, i) => n === b[i]);
const winners = (score: ScoreState) => [score.servingTeam, otherTeam(score.servingTeam)];

/** The nearest score this call could stand for, or null if there is none or more than one. */
function laterScore(config: MatchConfig, from: ScoreState, call: Call): ScoreState | null {
  let level = [from];
  for (let rallies = 1; rallies <= MAX_MISSED + 1; rallies++) {
    const next = new Map<string, ScoreState>();
    for (const score of level) {
      for (const winner of winners(score)) {
        const after = applyRally(config, score, winner);
        if (gameWinner(config.format, after.points)) continue;
        const { points, servingTeam, serverId, serverNumber } = after;
        next.set([points.a, points.b, servingTeam, serverId, serverNumber].join(), after);
      }
    }
    level = [...next.values()];
    const fits = level.filter((score) => sameCall(scoreCall(score), call));
    if (fits.length > 0) return fits.length === 1 ? fits[0]! : null;
  }
  return null;
}

/** The first call of the next game, if the last one has just ended. */
function nextGame(state: MatchState) {
  const start = nextGameDefaults(state);
  const score = startGame(state.config, {
    gameNumber: state.games.length + 1,
    gamesWon: gamesWon(state.games),
    servingTeam: start.servingTeam,
    evenRightPlayer: start.evenRightPlayer,
  });
  return { start, call: scoreCall(score) };
}

export function meaningOf({ state }: Pick<FoldedMatch, "state">, call: Call): Meaning {
  const { config, phase, score } = state;
  if (phase === "game_over") {
    const next = nextGame(state);
    return sameCall(call, next.call) ? { kind: "next_game", start: next.start } : { kind: "unrelated" };
  }
  if (phase !== "ready" || !score) return { kind: "unrelated" };
  const results = rallyResultsMatching(config, score, { call });
  if (results.length > 1) return { kind: "unclear", mayRepeat: results.includes(null) };
  if (results[0] === null) return { kind: "same" };
  if (results.length === 1) return { kind: "rally", winner: results[0]! };
  const later = laterScore(config, score, call);
  return later ? { kind: "later", state: later } : { kind: "unrelated" };
}

/** The calls that can come next: the score as it is, and after either team wins the rally. */
export function expectedCalls({ state }: Pick<FoldedMatch, "state">): Call[] {
  const { config, phase, score } = state;
  if (phase === "game_over") return [nextGame(state).call];
  if (phase !== "ready" || !score) return [];
  const calls: Call[] = [scoreCall(score)];
  for (const winner of winners(score)) {
    const after = applyRally(config, score, winner);
    const call = scoreCall(after);
    calls.push(call);
    // The final score is often called without the server number.
    if (gameWinner(config.format, after.points) && call.length > 2) calls.push(call.slice(0, 2));
  }
  return calls;
}

/** Every call that this format allows, up to a little past the winning score. */
export function possibleCalls({ format }: MatchConfig): Call[] {
  const top = format.pointsToWin + 3;
  const servers = format.play === "doubles" && format.scoring === "side_out" ? [[1], [2]] : [[]];
  const numbers = Array.from({ length: top + 1 }, (_, n) => n);
  return numbers.flatMap((a) => numbers.flatMap((b) => servers.map((server) => [a, b, ...server])));
}
