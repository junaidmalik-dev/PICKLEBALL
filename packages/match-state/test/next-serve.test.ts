import { describe, expect, it } from "vitest";
import {
  applyRally,
  gameWinner,
  rallyResultsMatching,
  scoreCall,
  servingSide,
  startGame,
  type NextServe,
} from "@pickleball/scoring-engine";
import type { MatchConfig, MatchFormat, ScoreState, TeamId } from "@pickleball/types";
import { config, Match } from "./helpers";

type Clue = keyof NextServe;

/** Every score a game to 11 can reach, stopping at 13 points. */
function reachable(setup: MatchConfig): ScoreState[] {
  const first = startGame(setup, {
    gameNumber: 1,
    gamesWon: { a: 0, b: 0 },
    servingTeam: "a",
    evenRightPlayer: { a: setup.teams.a.playerIds[0]!, b: setup.teams.b.playerIds[0]! },
  });
  const seen = new Map([[JSON.stringify(first), first]]);
  for (const state of seen.values()) {
    for (const winner of ["a", "b"] as const) {
      const next = applyRally(setup, state, winner);
      if (gameWinner(setup.format, next.points) || Math.max(next.points.a, next.points.b) > 13) continue;
      seen.set(JSON.stringify(next), next);
    }
  }
  return [...seen.values()];
}

function clues(score: ScoreState, use: Clue[]): NextServe {
  const all = {
    team: score.servingTeam,
    side: servingSide(score),
    serverId: score.serverId,
    call: scoreCall(score),
  };
  return Object.fromEntries(use.map((clue) => [clue, all[clue]]));
}

/** Share of scores from which these clues always give one answer, and the right one. */
function settled(format: Partial<MatchFormat>, use: Clue[], replays: boolean): number {
  const setup = config(format);
  const states = reachable(setup);
  const results: (TeamId | null)[] = replays ? ["a", "b", null] : ["a", "b"];
  const good = states.filter((before) =>
    results.every((winner) => {
      const after = applyRally(setup, before, winner);
      if (gameWinner(setup.format, after.points)) return true;
      const found = rallyResultsMatching(setup, before, clues(after, use));
      expect(found).toContain(winner);
      const left = replays ? found : found.filter((result) => result !== null);
      return left.length === 1;
    }),
  );
  return Math.round((100 * good.length) / states.length);
}

const singles = { play: "singles" } as const;
const rally = { scoring: "rally" } as const;

describe("finding the rally winner from the next serve (SCO-NEXT-SERVE)", () => {
  /** [clues, % of scores settled if there are no replays, % if there are] */
  const table: [string, Partial<MatchFormat>, [Clue[], number, number][]][] = [
    ["singles", singles, [
      [["team"], 100, 10],
      [["team", "side"], 100, 100],
      [["call"], 100, 89],
    ]],
    ["doubles, rally scoring", rally, [
      [["team"], 100, 12],
      [["team", "side"], 100, 100],
      [["call"], 89, 89],
      [["call", "team"], 100, 100],
    ]],
    ["doubles, side-out scoring", {}, [
      [["team"], 55, 5],
      [["team", "side"], 55, 55],
      [["team", "side", "serverId"], 100, 100],
      [["call"], 100, 100],
    ]],
  ];
  for (const [name, setup, rows] of table) {
    it.each(rows)(`${name}: %j settles %i%% of scores, or %i%% with replays`, (use, plain, replays) => {
      expect(settled(setup, use, false)).toBe(plain);
      expect(settled(setup, use, true)).toBe(replays);
    });
  }

  it("cannot tell a first server's win from a loss by where the next serve comes from", () => {
    const match = new Match().rally("b").rally("b");
    expect(match.row).toEqual(["1-0-1", "B1", "left"]);
    const from = (seen: NextServe) => rallyResultsMatching(config(), match.score, seen);
    // B1 won and moved to the right, or lost and B2 serves from the right.
    expect(from({ team: "b", side: "right" })).toEqual(["b", "a"]);
    expect(from({ team: "b", side: "right", serverId: "B1" })).toEqual(["b"]);
    expect(from({ call: [1, 0, 2] })).toEqual(["a"]);
  });

  it("cannot settle a tied rally-scoring score from the call alone", () => {
    const match = new Match(rally).rally("a").rally("b");
    const from = (seen: NextServe) => rallyResultsMatching(config(rally), match.score, seen);
    expect(from({ call: [2, 1] })).toEqual(["b", "a"]);
    expect(from({ call: [2, 1], team: "a" })).toEqual(["a"]);
  });

  it("finds nothing when a rally was missed or a reading is wrong", () => {
    const { score } = new Match();
    expect(rallyResultsMatching(config(), score, { call: [2, 0, 2] })).toEqual([]);
    expect(rallyResultsMatching(config(), score, { call: [1, 0, 2], team: "b" })).toEqual([]);
  });

  it("rules out a result that would have ended the game", () => {
    const short = { ...singles, pointsToWin: 1, winBy: 1 } as const;
    const { score } = new Match(short);
    expect(rallyResultsMatching(config(short), score, { team: "a" })).toEqual([null]);
  });

  it("accepts the final score as called, with or without the server number", () => {
    const short = { pointsToWin: 1, winBy: 1 } as const;
    const { score } = new Match(short);
    const from = (seen: NextServe) => rallyResultsMatching(config(short), score, seen);
    expect(from({ call: [1, 0] })).toEqual(["a"]);
    expect(from({ call: [1, 0, 2] })).toEqual(["a"]);
    expect(from({ call: [1, 0], side: "left" })).toEqual([]);
    // Before the end of a game the server number is still needed.
    expect(rallyResultsMatching(config(), new Match().score, { call: [1, 0] })).toEqual([]);
  });

  it("cannot settle a tied last rally in rally scoring from the final score alone", () => {
    const short = { ...rally, pointsToWin: 1, winBy: 1 } as const;
    const { score } = new Match(short);
    expect(rallyResultsMatching(config(short), score, { call: [1, 0] })).toEqual(["a", "b"]);
    expect(rallyResultsMatching(config(short), score, { call: [1, 0], team: "b" })).toEqual(["b"]);
  });
});
