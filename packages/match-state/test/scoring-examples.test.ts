import { describe, expect, it } from "vitest";
import type { MatchFormat, TeamId } from "@pickleball/types";
import { Match } from "./helpers";

type Row = [TeamId | null, string, string, "right" | "left"];

function check(changes: Partial<MatchFormat>, start: string[], rows: Row[]) {
  const match = new Match(changes);
  expect(match.row).toEqual(start);
  for (const [winner, ...expected] of rows) expect(match.rally(winner).row).toEqual(expected);
}

describe("examples from TEST_PLAN.md §2", () => {
  it("doubles, side-out scoring (SCO-SIDEOUT-POINT, SEQ-DOUBLES-SERVER)", () => {
    check({}, ["0-0-2", "A1", "right"], [
      ["a", "1-0-2", "A1", "left"],
      ["a", "2-0-2", "A1", "right"],
      ["b", "0-2-1", "B1", "right"],
      ["b", "1-2-1", "B1", "left"],
      ["a", "1-2-2", "B2", "right"],
      ["a", "2-1-1", "A1", "right"],
      ["b", "2-1-2", "A2", "left"],
      [null, "2-1-2", "A2", "left"],
      ["b", "1-2-1", "B2", "right"],
    ]);
  });

  it("doubles, rally scoring (SCO-RALLY-POINT, SEQ-RALLY-DOUBLES)", () => {
    check({ scoring: "rally" }, ["0-0", "A1", "right"], [
      ["a", "1-0", "A1", "left"],
      ["b", "1-1", "B2", "right"],
      ["b", "2-1", "B2", "left"],
      ["a", "2-2", "A1", "right"],
    ]);
  });

  it("singles, side-out scoring (SEQ-SINGLES)", () => {
    check({ play: "singles" }, ["0-0", "A", "right"], [
      ["a", "1-0", "A", "left"],
      ["a", "2-0", "A", "right"],
      ["b", "0-2", "B", "right"],
      ["b", "1-2", "B", "left"],
    ]);
  });

  it("singles, rally scoring: a side out can put the new server on the left", () => {
    check({ play: "singles", scoring: "rally" }, ["0-0", "A", "right"], [
      ["b", "1-0", "B", "left"],
      ["a", "1-1", "A", "left"],
    ]);
  });
});

describe("winning a game (SCO-WIN)", () => {
  it.each([7, 11, 15, 21])("a game to %i ends with a two-point lead", (pointsToWin) => {
    const match = new Match({ pointsToWin }).setPoints(pointsToWin - 1, pointsToWin - 2).rally("a");
    expect(match.state.phase).toBe("match_over");
    expect(match.state.winner).toBe("a");
  });
  it("10-10 continues until someone leads by two", () => {
    const match = new Match().setPoints(10, 10).rally("a");
    expect(match.state.phase).toBe("ready");
    expect(match.rally("a").state.phase).toBe("match_over");
    expect(match.state.games).toEqual([{ gameNumber: 1, points: { a: 12, b: 10 }, winner: "a" }]);
  });
  it("win by one ends at 11-10", () => {
    expect(new Match({ winBy: 1 }).setPoints(10, 10).rally("a").state.phase).toBe("match_over");
  });
  it("the receiving team can win on its own point only in rally scoring", () => {
    expect(new Match({ scoring: "rally" }).setPoints(3, 10).rally("b").state.winner).toBe("b");
    expect(new Match().setPoints(3, 10).rally("b").state.phase).toBe("ready");
  });
  it("rejects a rally after the match is won", () => {
    const match = new Match().winGame("a");
    expect(match.try({ type: "end_rally", rallyId: match.folded.nextRallyId!, winner: "b" })).toBeTruthy();
  });
});

describe("longer matches (SCO-MATCH, SEQ-STARTING-SERVER)", () => {
  it("best of three ends at 2-0, and the other team serves first in game 2", () => {
    const match = new Match({ bestOf: 3 }).winGame("a");
    expect(match.state.phase).toBe("game_over");
    match.startGame();
    expect(match.row).toEqual(["0-0-2", "B1", "right"]);
    expect(match.score.gamesWon).toEqual({ a: 1, b: 0 });
    expect(match.winGame("a").state).toMatchObject({ phase: "match_over", winner: "a" });
  });
  it("best of five needs three games", () => {
    const match = new Match({ bestOf: 5 });
    for (const team of ["a", "b", "a", "b"] as const) match.winGame(team).startGame();
    expect(match.score.gameNumber).toBe(5);
    expect(match.winGame("b").state.winner).toBe("b");
  });
  it("lets a team change its starting server between games", () => {
    const match = new Match({ bestOf: 3 }).winGame("a");
    match.startGame({ evenRightPlayer: { a: "A1", b: "B2" } });
    expect(match.score.serverId).toBe("B2");
    expect(match.try({ type: "start_game", start: match.state.gameStart! })).toBeTruthy();
  });
});

describe("changing ends (SCO-END-CHANGE)", () => {
  it.each([
    [7, 4],
    [11, 6],
    [15, 8],
    [21, 11],
  ])("a game to %i prompts at %i", (pointsToWin, at) => {
    const match = new Match({ pointsToWin }).setPoints(at - 2, 0).rally("a");
    expect(match.state.endChange).toBe("not_due");
    expect(match.rally("a").state.endChange).toBe("due");
  });
  it("prompts once, and leaves server and score alone", () => {
    const match = new Match().setPoints(5, 0).rally("a").rally("a").rally("a");
    const before = match.score;
    match.do({ type: "answer_ends", changed: true });
    expect(match.score).toEqual(before);
    expect(match.rally("a").state.endChange).toBe("answered");
  });
  it("prompts only in the deciding game of a longer match", () => {
    const match = new Match({ bestOf: 3 }).setPoints(6, 0);
    expect(match.state.endChange).toBe("not_due");
    match.winGame("a").startGame().winGame("b").startGame().setPoints(6, 0);
    expect(match.state.endChange).toBe("due");
  });
});

describe("technical fouls (SCO-PENALTY)", () => {
  it("takes a point from the offender and moves positions, not the server", () => {
    const match = new Match().setPoints(5, 2);
    expect(match.row).toEqual(["5-2-2", "A1", "left"]);
    match.do({ type: "penalty", offender: "a" });
    expect(match.row).toEqual(["4-2-2", "A1", "right"]);
  });
  it("gives the opponent a point from zero, which can win while receiving", () => {
    const match = new Match().setPoints(0, 10).do({ type: "penalty", offender: "a" });
    expect(match.state).toMatchObject({ phase: "match_over", winner: "b" });
  });
  it("does not undo a change of ends", () => {
    const match = new Match().setPoints(6, 0).do({ type: "answer_ends", changed: true });
    match.do({ type: "penalty", offender: "a" }).rally("a");
    expect(match.state.endChange).toBe("answered");
  });
});

it("a kitchen fault called after the rally was recorded replaces the result", () => {
  const match = new Match().rally("a").do({ type: "undo" }).rally("b");
  expect(match.row).toEqual(["0-0-1", "B1", "right"]);
  expect(match.events.filter((event) => event.type === "rally_ended")).toHaveLength(2);
});
