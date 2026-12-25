/**
 * Turns an event log into the current state of a match. State is never stored or
 * edited: it is always the result of folding the log.
 */
import {
  applyRally,
  endChangeAt,
  gamesToWin,
  gameWinner,
  hasMidGameEndChange,
  scoreProblem,
  startGame,
  timeoutsPerGame,
} from "@pickleball/scoring-engine";
import {
  otherTeam,
  TEAM_IDS,
  type GameResult,
  type MatchConfig,
  type MatchEvent,
  type MatchEventOf,
  type MatchSummary,
  type ScoreState,
  type TeamId,
} from "@pickleball/types";

export type Phase = "setup" | "ready" | "paused" | "game_over" | "match_over" | "closed";

export interface RallyRecord {
  rallyId: string;
  gameNumber: number;
  servingTeam: TeamId;
  serverId: string;
  winner: TeamId | null;
  score: ScoreState;
}

export interface MatchState {
  matchId: string;
  config: MatchConfig;
  phase: Phase;
  score: ScoreState | null;
  /** Finished games, including the one just finished. */
  games: GameResult[];
  winner: TeamId | null;
  gameStart: MatchEventOf<"game_started">["payload"] | null;
  nearTeam: TeamId | null;
  /** Mid-game change of ends. "answered" covers both "done" and "not changing". */
  endChange: "not_due" | "due" | "answered";
  timeout: { team: TeamId | null; kind: "standard" | "medical" | "other"; startedAt: number } | null;
  /** Standard time-outs used in this game. */
  timeoutsUsed: Record<TeamId, number>;
  rallies: RallyRecord[];
}

export interface TimelineEntry {
  event: MatchEvent;
  voided: boolean;
  /** Why the event had no effect, if it broke a rule of the state machine. */
  rejected: string | null;
  before: ScoreState | null;
  after: ScoreState | null;
}

export interface FoldedMatch {
  state: MatchState;
  timeline: TimelineEntry[];
  nextRallyId: string | null;
  /** The event that undo would void. */
  undoTarget: MatchEvent | null;
  /** The void that redo would void. */
  redoTarget: MatchEventOf<"event_voided"> | null;
}

export const gamesWon = (games: readonly GameResult[]): Record<TeamId, number> => ({
  a: games.filter((game) => game.winner === "a").length,
  b: games.filter((game) => game.winner === "b").length,
});

/** Newest to oldest: an event counts unless a counted void targets it. */
function findVoided(events: readonly MatchEvent[]): Set<string> {
  const voided = new Set<string>();
  const seqById = new Map(events.map((event) => [event.id, event.seq]));
  for (const event of [...events].reverse()) {
    if (event.type !== "event_voided" || voided.has(event.id)) continue;
    const targetSeq = seqById.get(event.payload.targetId);
    if (targetSeq !== undefined && targetSeq < event.seq) voided.add(event.payload.targetId);
  }
  return voided;
}

/** Derives game over, match over and the end-change prompt from the score. */
function settle(state: MatchState, score: ScoreState): MatchState {
  const { format } = state.config;
  const earlier = state.games.filter((game) => game.gameNumber !== score.gameNumber);
  const winner = gameWinner(format, score.points);
  const next: MatchState = { ...state, score, games: earlier, winner: null, phase: "ready" };

  if (winner) {
    next.games = [...earlier, { gameNumber: score.gameNumber, points: score.points, winner }];
    const matchWon = gamesWon(next.games)[winner] >= gamesToWin(format);
    next.phase = matchWon ? "match_over" : "game_over";
    next.winner = matchWon ? winner : null;
  }
  if (next.endChange !== "answered") {
    const reached = Math.max(score.points.a, score.points.b) >= endChangeAt(format);
    const due = !winner && reached && hasMidGameEndChange(format, score.gamesWon);
    next.endChange = due ? "due" : "not_due";
  }
  return next;
}

/** Returns the next state, or the reason the event is not allowed. */
function apply(state: MatchState, event: MatchEvent, nextRally: string): MatchState | string {
  const { config, phase, score } = state;
  const inGame = event.type !== "match_created" && event.type !== "event_voided";
  if (phase === "closed" && inGame) return "This match has ended.";
  if (inGame && event.type !== "game_started" && event.gameNumber !== (score?.gameNumber ?? null)) {
    return "That belongs to a different game.";
  }

  switch (event.type) {
    case "match_created":
      return "The match already exists.";

    case "event_voided":
      return state;

    case "game_started": {
      if (phase !== "setup" && phase !== "game_over") return "A game is already being played.";
      if (event.gameNumber !== state.games.length + 1) return "That is not the next game.";
      const { servingTeam, evenRightPlayer, nearTeam } = event.payload;
      for (const team of TEAM_IDS) {
        if (!config.teams[team].playerIds.includes(evenRightPlayer[team])) {
          return "The starting player must be on that team.";
        }
      }
      const started = startGame(config, {
        gameNumber: event.gameNumber,
        gamesWon: gamesWon(state.games),
        servingTeam,
        evenRightPlayer,
      });
      return settle(
        {
          ...state,
          gameStart: event.payload,
          nearTeam,
          endChange: "not_due",
          timeoutsUsed: { a: 0, b: 0 },
        },
        started,
      );
    }

    case "rally_ended": {
      if (phase !== "ready" || !score) return "No rally can end right now.";
      if (event.rallyId !== nextRally) return "That rally already has a result.";
      const { winner } = event.payload;
      const after = applyRally(config, score, winner);
      const rally: RallyRecord = {
        rallyId: event.rallyId,
        gameNumber: score.gameNumber,
        servingTeam: score.servingTeam,
        serverId: score.serverId,
        winner,
        score: after,
      };
      return settle({ ...state, rallies: [...state.rallies, rally] }, after);
    }

    case "score_set": {
      if (!score || phase === "paused") return "The score cannot be changed right now.";
      const next = event.payload.state;
      if (
        next.gameNumber !== score.gameNumber ||
        next.gamesWon.a !== score.gamesWon.a ||
        next.gamesWon.b !== score.gamesWon.b
      ) {
        return "Only the current game can be corrected.";
      }
      return scoreProblem(config, next) ?? settle(state, next);
    }

    case "timeout_started": {
      if (phase !== "ready") return "A time-out can only start between rallies.";
      const { team, kind } = event.payload;
      const timeoutsUsed = { ...state.timeoutsUsed };
      if (kind === "standard") {
        if (!team) return "Choose which team is taking the time-out.";
        if (timeoutsUsed[team] >= timeoutsPerGame(config.format)) {
          return "That team has no time-outs left in this game.";
        }
        timeoutsUsed[team] += 1;
      }
      return { ...state, phase: "paused", timeoutsUsed, timeout: { team, kind, startedAt: event.at } };
    }

    case "timeout_ended":
      if (phase !== "paused") return "There is no time-out to end.";
      return { ...state, phase: "ready", timeout: null };

    case "ends_set":
      if (!score || phase === "match_over") return "Ends cannot be changed right now.";
      return {
        ...state,
        nearTeam: event.payload.nearTeam,
        endChange: state.endChange === "due" ? "answered" : state.endChange,
      };

    case "match_closed":
      if (phase === "match_over") return "This match is already finished.";
      if ((event.payload.reason === "retired") !== (event.payload.winner !== null)) {
        return "A retirement needs a winner, and an unfinished match has none.";
      }
      return { ...state, phase: "closed", timeout: null, winner: event.payload.winner };
  }
}

const isStart = (event: MatchEvent) => event.type === "game_started" && event.gameNumber === 1;

export function fold(input: readonly MatchEvent[]): FoldedMatch {
  const events = [...input].sort((x, y) => x.seq - y.seq);
  const first = events[0];
  if (first?.type !== "match_created") throw new Error("A match log must begin with match_created");

  let state: MatchState = {
    matchId: first.matchId,
    config: first.payload.config,
    phase: "setup",
    score: null,
    games: [],
    winner: null,
    gameStart: null,
    nearTeam: null,
    endChange: "not_due",
    timeout: null,
    timeoutsUsed: { a: 0, b: 0 },
    rallies: [],
  };
  const voided = findVoided(events);
  const timeline: TimelineEntry[] = [
    { event: first, voided: false, rejected: null, before: null, after: null },
  ];
  const seenIds = new Set([first.id]);
  const seenKeys = new Set([first.dedupeKey]);
  // Voided rallies count too, so an id is never used twice.
  const ralliesInGame = new Map<number, number>();
  const rallyIdFor = (game: number) => `g${game}-r${(ralliesInGame.get(game) ?? 0) + 1}`;

  for (const event of events.slice(1)) {
    if (seenIds.has(event.id)) continue;
    seenIds.add(event.id);
    const before = state.score;
    let rejected: string | null = null;
    if (event.matchId !== state.matchId) {
      rejected = "That belongs to a different match.";
    } else if (seenKeys.has(event.dedupeKey)) {
      rejected = "That was already recorded.";
    } else if (!voided.has(event.id)) {
      const result = apply(state, event, rallyIdFor(event.gameNumber ?? 0));
      if (typeof result === "string") rejected = result;
      else state = result;
    }
    if (event.type === "rally_ended" && !seenKeys.has(event.dedupeKey) && event.gameNumber) {
      ralliesInGame.set(event.gameNumber, (ralliesInGame.get(event.gameNumber) ?? 0) + 1);
    }
    seenKeys.add(event.dedupeKey);
    timeline.push({ event, voided: voided.has(event.id), rejected, before, after: state.score });
  }

  const counted = timeline.filter((entry) => !entry.voided && !entry.rejected).map((e) => e.event);
  // The start of game 1 is the floor: before it there is nothing to score.
  const undoTarget =
    counted.findLast((e) => e.type !== "match_created" && e.type !== "event_voided" && !isStart(e)) ??
    null;
  const byId = new Map(events.map((event) => [event.id, event]));
  const lastUndo = counted.findLast(
    (event): event is MatchEventOf<"event_voided"> =>
      event.type === "event_voided" && byId.get(event.payload.targetId)?.type !== "event_voided",
  );
  // Anything done since the undo makes redo meaningless.
  const redoTarget = lastUndo && lastUndo.seq > (undoTarget?.seq ?? 0) ? lastUndo : null;

  return {
    state,
    timeline,
    nextRallyId: state.score ? rallyIdFor(state.score.gameNumber) : null,
    undoTarget,
    redoTarget,
  };
}

/** Teams swap who serves first in each new game (21.F.2). */
export function nextGameDefaults(state: MatchState): MatchEventOf<"game_started">["payload"] {
  const last = state.gameStart;
  const right = (team: TeamId) =>
    last?.evenRightPlayer[team] ?? state.config.teams[team].playerIds[0]!;
  return {
    servingTeam: last ? otherTeam(last.servingTeam) : "a",
    evenRightPlayer: { a: right("a"), b: right("b") },
    nearTeam: state.nearTeam ? otherTeam(state.nearTeam) : null,
  };
}

export function summarize(events: readonly MatchEvent[]): MatchSummary {
  const { state, timeline } = fold(events);
  const status =
    state.phase === "match_over"
      ? "finished"
      : state.phase === "closed"
        ? "ended_early"
        : "in_progress";
  return {
    id: state.matchId,
    status,
    createdAt: timeline[0]!.event.at,
    updatedAt: Math.max(...timeline.map((entry) => entry.event.at)),
    config: state.config,
    games: state.games,
    points: state.score?.points ?? null,
    gamesWon: gamesWon(state.games),
    winner: state.winner,
  };
}
