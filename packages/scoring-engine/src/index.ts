/**
 * Pure scoring rules. Rule ids refer to docs/RULES_MATRIX.md, and rule numbers
 * to the 2027 USA Pickleball rulebook.
 */
import {
  otherTeam,
  type MatchConfig,
  type MatchFormat,
  type ScoreState,
  type TeamId,
} from "@pickleball/types";

export type CourtSide = "right" | "left";

export interface GameStart {
  gameNumber: number;
  gamesWon: Record<TeamId, number>;
  servingTeam: TeamId;
  evenRightPlayer: Record<TeamId, string>;
}

const usesServerNumber = (format: MatchFormat) =>
  format.play === "doubles" && format.scoring === "side_out";

function partnerOf(config: MatchConfig, team: TeamId, playerId: string): string {
  // In singles there is no partner, so the player is their own.
  return config.teams[team].playerIds.find((id) => id !== playerId) ?? playerId;
}

/** SEQ-DOUBLES-POS, SEQ-SINGLES: position follows the team's own score. */
export function sideOf(score: ScoreState, team: TeamId, playerId: string): CourtSide {
  const even = score.points[team] % 2 === 0;
  return even === (score.evenRightPlayer[team] === playerId) ? "right" : "left";
}

export function servingSide(score: ScoreState): CourtSide {
  // In singles, evenRightPlayer is the only player, so this is the parity of the score.
  return sideOf(score, score.servingTeam, score.serverId);
}

/** The player on the given side, or null if nobody has to stand there (singles). */
export function playerOn(
  config: MatchConfig,
  score: ScoreState,
  team: TeamId,
  side: CourtSide,
): string | null {
  return config.teams[team].playerIds.find((id) => sideOf(score, team, id) === side) ?? null;
}

/** SEQ-DOUBLES-SERVER: the team that starts a game gets one server, called as number 2. */
export function startGame(config: MatchConfig, start: GameStart): ScoreState {
  return {
    gameNumber: start.gameNumber,
    points: { a: 0, b: 0 },
    gamesWon: { ...start.gamesWon },
    servingTeam: start.servingTeam,
    serverId: start.evenRightPlayer[start.servingTeam],
    serverNumber: usesServerNumber(config.format) ? 2 : null,
    evenRightPlayer: { ...start.evenRightPlayer },
  };
}

function sideOut(config: MatchConfig, score: ScoreState): ScoreState {
  const team = otherTeam(score.servingTeam);
  const onRight = playerOn(config, score, team, "right");
  return {
    ...score,
    servingTeam: team,
    // Singles: when the score is odd the only player is on the left, and still serves.
    serverId: onRight ?? score.evenRightPlayer[team],
    serverNumber: usesServerNumber(config.format) ? 1 : null,
  };
}

const addPoint = (score: ScoreState, team: TeamId): ScoreState => ({
  ...score,
  points: { ...score.points, [team]: score.points[team] + 1 },
});

/** SCO-SIDEOUT-POINT, SCO-RALLY-POINT, SEQ-*. `winner` null is a replay. */
export function applyRally(
  config: MatchConfig,
  score: ScoreState,
  winner: TeamId | null,
): ScoreState {
  if (winner === null) return score;
  if (winner === score.servingTeam) return addPoint(score, winner);
  if (config.format.scoring === "rally") return sideOut(config, addPoint(score, winner));
  if (score.serverNumber === 1) {
    return {
      ...score,
      serverId: partnerOf(config, score.servingTeam, score.serverId),
      serverNumber: 2,
    };
  }
  return sideOut(config, score);
}

/** SCO-PENALTY (22.E): one point off the offender, or one to the opponent from zero. */
export function applyPenalty(score: ScoreState, offender: TeamId): ScoreState {
  if (score.points[offender] === 0) return addPoint(score, otherTeam(offender));
  return {
    ...score,
    points: { ...score.points, [offender]: score.points[offender] - 1 },
  };
}

/** SCO-WIN */
export function gameWinner(format: MatchFormat, points: Record<TeamId, number>): TeamId | null {
  const leader: TeamId = points.a >= points.b ? "a" : "b";
  const lead = points[leader] - points[otherTeam(leader)];
  return points[leader] >= format.pointsToWin && lead >= format.winBy ? leader : null;
}

/** SCO-MATCH */
export const gamesToWin = (format: MatchFormat): number => (format.bestOf + 1) / 2;

/** SCO-END-CHANGE applies to single-game matches and to the deciding game. */
export function hasMidGameEndChange(
  format: MatchFormat,
  gamesWon: Record<TeamId, number>,
): boolean {
  const oneShort = gamesToWin(format) - 1;
  return gamesWon.a === oneShort && gamesWon.b === oneShort;
}

/** 4, 6, 8 and 11 for games to 7, 11, 15 and 21: the first score past halfway. */
export const endChangeAt = (format: MatchFormat): number => Math.ceil(format.pointsToWin / 2);

/** ADM-TIMEOUT: three each in a game to 21, otherwise two. */
export const timeoutsPerGame = (format: MatchFormat): number => (format.pointsToWin >= 21 ? 3 : 2);

/** SCO-CALL: server's score, receiver's score, and the server number where there is one. */
export function scoreCall(score: ScoreState): number[] {
  const call = [score.points[score.servingTeam], score.points[otherTeam(score.servingTeam)]];
  return score.serverNumber === null ? call : [...call, score.serverNumber];
}

/** Why a hand-entered score cannot be right, or null if it can. */
export function scoreProblem(config: MatchConfig, score: ScoreState): string | null {
  const { format, teams } = config;
  if (!teams[score.servingTeam].playerIds.includes(score.serverId)) {
    return "The server must be on the serving team.";
  }
  for (const team of ["a", "b"] as const) {
    if (!teams[team].playerIds.includes(score.evenRightPlayer[team])) {
      return "The player on the right must be on that team.";
    }
  }
  if (usesServerNumber(format) !== (score.serverNumber !== null)) {
    return "This format does not match the server number.";
  }
  const high = Math.max(score.points.a, score.points.b);
  const lead = Math.abs(score.points.a - score.points.b);
  if (high > format.pointsToWin && lead > format.winBy) {
    return `A game to ${format.pointsToWin} would have ended before ${score.points.a}–${score.points.b}.`;
  }
  if (high > format.pointsToWin && format.winBy === 1) {
    return `A game to ${format.pointsToWin}, win by 1, cannot go past ${format.pointsToWin}.`;
  }
  return null;
}

/**
 * What was seen or heard as the next serve was made, or the final score as called
 * after the last rally. Leave out anything not known.
 */
export interface NextServe {
  team?: TeamId;
  side?: CourtSide;
  serverId?: string;
  /** The score as called, in the order of `scoreCall`. */
  call?: readonly number[];
}

const sameCall = (heard: readonly number[], call: readonly number[]) =>
  heard.length === call.length && heard.every((n, i) => n === call[i]);

/**
 * SCO-NEXT-SERVE: the rally results that fit the serve that followed. One result
 * means the winner is known. None means a rally was missed or a reading is wrong.
 * More than one means there is not enough to decide. null is a replay.
 *
 * This only narrows down the result. It does not change a score.
 */
export function rallyResultsMatching(
  config: MatchConfig,
  before: ScoreState,
  seen: NextServe,
): (TeamId | null)[] {
  return ([before.servingTeam, otherTeam(before.servingTeam), null] as const).filter((winner) => {
    const after = applyRally(config, before, winner);
    const call = scoreCall(after);
    if (gameWinner(config.format, after.points) !== null) {
      // No serve follows the last rally of a game, but its final score may be called,
      // often without the server number.
      const { call: heard, side, serverId, team } = seen;
      if (!heard || side !== undefined || serverId !== undefined) return false;
      return (team ?? winner) === winner && (sameCall(heard, call) || sameCall(heard, call.slice(0, 2)));
    }
    return (
      (seen.team === undefined || seen.team === after.servingTeam) &&
      (seen.side === undefined || seen.side === servingSide(after)) &&
      (seen.serverId === undefined || seen.serverId === after.serverId) &&
      (seen.call === undefined || sameCall(seen.call, call))
    );
  });
}
