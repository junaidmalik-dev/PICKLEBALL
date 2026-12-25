import { describe, expect, it } from "vitest";
import { matchEventSchema, type MatchEvent } from "@pickleball/types";
import { decide, fold, summarize } from "../src";
import { Match } from "./helpers";

describe("undo and redo", () => {
  it("goes back one step at a time to the start of the match, and forward again", () => {
    const match = new Match();
    const scores = [match.score];
    for (const winner of ["a", "b", null, "b"] as const) scores.push(match.rally(winner).score);
    for (const score of scores.slice(0, -1).reverse()) {
      expect(match.do({ type: "undo" }).score).toEqual(score);
    }
    expect(match.try({ type: "undo" })).toBe("There is nothing to undo.");
    for (const score of scores.slice(1)) expect(match.do({ type: "redo" }).score).toEqual(score);
    expect(match.try({ type: "redo" })).toBe("There is nothing to redo.");
  });
  it("can undo, redo and undo the same rally again", () => {
    const match = new Match().rally("a");
    match.do({ type: "undo" }).do({ type: "redo" }).do({ type: "undo" });
    expect(match.score.points).toEqual({ a: 0, b: 0 });
  });
  it("refuses redo once something new has happened", () => {
    const match = new Match().rally("a").do({ type: "undo" }).rally("b");
    expect(match.try({ type: "redo" })).toBeTruthy();
  });
  it("reopens a finished match", () => {
    const match = new Match().winGame("a").do({ type: "undo" });
    expect(match.state).toMatchObject({ phase: "ready", winner: null, games: [] });
    expect(match.score.points).toEqual({ a: 10, b: 0 });
  });
  it("steps back from game 2 into game 1", () => {
    const match = new Match({ bestOf: 3 }).winGame("a").startGame();
    expect(match.do({ type: "undo" }).state.phase).toBe("game_over");
    expect(match.do({ type: "undo" }).state).toMatchObject({ phase: "ready", games: [] });
    expect(match.winGame("a").startGame().score.gamesWon).toEqual({ a: 1, b: 0 });
  });
  it("undoes corrections, time-outs, end changes and early endings", () => {
    const match = new Match().setPoints(6, 0);
    match.do({ type: "answer_ends", changed: true }).do({ type: "undo" });
    expect(match.state.endChange).toBe("due");
    match.do({ type: "start_timeout", team: "a", kind: "standard" }).do({ type: "undo" });
    expect(match.state).toMatchObject({ phase: "ready", timeoutsUsed: { a: 0, b: 0 } });
    match.do({ type: "close_match", retiredTeam: null }).do({ type: "undo" });
    expect(match.state.phase).toBe("ready");
    expect(match.do({ type: "undo" }).score.points).toEqual({ a: 0, b: 0 });
  });
  it("keeps every event", () => {
    const match = new Match().rally("a").do({ type: "undo" });
    expect(match.events.map((event) => event.type)).toEqual([
      ...["match_created", "game_started", "rally_ended", "event_voided"],
    ]);
    expect(match.folded.timeline[2]!.voided).toBe(true);
  });
});

describe("one result per rally", () => {
  it("refuses a second report of the same rally", () => {
    const match = new Match();
    const rallyId = match.folded.nextRallyId!;
    match.do({ type: "end_rally", rallyId, winner: "a" });
    expect(match.try({ type: "end_rally", rallyId, winner: "b" })).toBe(
      "That was already recorded.",
    );
    expect(match.score.points).toEqual({ a: 1, b: 0 });
  });
  it("never reuses a rally id, even after undo", () => {
    const match = new Match().rally("a").do({ type: "undo" });
    expect(match.folded.nextRallyId).toBe("g1-r2");
  });
  it("keeps the first of two reports that both reached the log", () => {
    const match = new Match().rally("a");
    const second = { ...match.events.at(-1)!, id: "other", seq: 4, payload: { winner: "b", reason: null } };
    const { state, timeline } = fold([...match.events, second as MatchEvent]);
    expect(state.score!.points).toEqual({ a: 1, b: 0 });
    expect(timeline.at(-1)!.rejected).toBeTruthy();
  });
});

describe("what each phase allows", () => {
  const rally = (match: Match) =>
    match.try({ type: "end_rally", rallyId: match.folded.nextRallyId ?? "g1-r1", winner: "a" });

  it("setup: only starting the game", () => {
    const match = new Match({}, false);
    expect(match.state.phase).toBe("setup");
    expect(rally(match)).toBeTruthy();
    expect(match.try({ type: "undo" })).toBeTruthy();
    expect(match.try({ type: "start_timeout", team: "a", kind: "standard" })).toBeTruthy();
    expect(match.startGame().state.phase).toBe("ready");
  });
  it("paused: no rally until play resumes", () => {
    const match = new Match().do({ type: "start_timeout", team: "a", kind: "standard" });
    expect(match.state.phase).toBe("paused");
    expect(rally(match)).toBeTruthy();
    expect(match.try({ type: "start_timeout", team: "b", kind: "standard" })).toBeTruthy();
    match.do({ type: "end_timeout" });
    expect(rally(match)).toBeNull();
    expect(match.try({ type: "end_timeout" })).toBeTruthy();
  });
  it("game over: no rally, but the final score can be corrected", () => {
    const match = new Match({ bestOf: 3 }).winGame("a");
    expect(rally(match)).toBeTruthy();
    expect(match.setPoints(10, 0).state).toMatchObject({ phase: "ready", games: [] });
  });
  it("closed: nothing but undo", () => {
    const match = new Match().rally("a").do({ type: "close_match", retiredTeam: "b" });
    expect(match.state).toMatchObject({ phase: "closed", winner: "a" });
    expect(rally(match)).toBeTruthy();
    expect(match.try({ type: "set_score", state: match.score })).toBeTruthy();
    expect(match.do({ type: "undo" }).state.phase).toBe("ready");
  });
  it("a finished match cannot also be ended early", () => {
    const match = new Match().winGame("a");
    expect(match.try({ type: "close_match", retiredTeam: null })).toBeTruthy();
  });
});

describe("time-outs (ADM-TIMEOUT)", () => {
  it.each([
    [11, 2],
    [15, 2],
    [21, 3],
  ])("a game to %i allows %i each", (pointsToWin, allowed) => {
    const match = new Match({ pointsToWin });
    const take = () => match.try({ type: "start_timeout", team: "a", kind: "standard" });
    for (let i = 0; i < allowed; i++) {
      expect(take()).toBeNull();
      match.do({ type: "end_timeout" });
    }
    expect(take()).toBe("That team has no time-outs left in this game.");
    expect(match.try({ type: "start_timeout", team: "b", kind: "standard" })).toBeNull();
    match.do({ type: "end_timeout" });
    expect(match.try({ type: "start_timeout", team: null, kind: "medical" })).toBeNull();
  });
  it("starts fresh in the next game", () => {
    const match = new Match({ bestOf: 3 });
    match.do({ type: "start_timeout", team: "a", kind: "standard" }).do({ type: "end_timeout" });
    expect(match.winGame("a").startGame().state.timeoutsUsed).toEqual({ a: 0, b: 0 });
  });
});

describe("corrections", () => {
  it("sets score, server and positions from now on", () => {
    const match = new Match().rally("a");
    match.do({
      type: "set_score",
      state: {
        ...match.score,
        points: { a: 3, b: 4 },
        servingTeam: "b",
        serverId: "B2",
        serverNumber: 1,
        evenRightPlayer: { a: "A2", b: "B2" },
      },
    });
    expect(match.row).toEqual(["4-3-1", "B2", "right"]);
    expect(match.onRight("a")).toBe("A1");
    expect(match.rally("a").score.serverId).toBe("B1");
  });
  it("refuses states that cannot happen", () => {
    const match = new Match();
    const set = (changes: object) =>
      match.try({ type: "set_score", state: { ...match.score, ...changes } });
    expect(set({ points: { a: 15, b: 3 } })).toMatch(/would have ended/);
    expect(set({ serverId: "B1" })).toBeTruthy();
    expect(set({ serverNumber: null })).toBeTruthy();
    expect(set({ gameNumber: 2 })).toBeTruthy();
    expect(set({ evenRightPlayer: { a: "B1", b: "B2" } })).toBeTruthy();
  });
});

describe("data at the boundary", () => {
  it("accepts every event the commands produce", () => {
    const match = new Match({ bestOf: 3 }).setPoints(6, 0).rally("a").do({ type: "undo" });
    match.do({ type: "start_timeout", team: null, kind: "other" }).do({ type: "end_timeout" });
    match.do({ type: "answer_ends", changed: false }).winGame("a").startGame();
    match.do({ type: "close_match", retiredTeam: null });
    for (const event of match.events) expect(matchEventSchema.parse(event)).toEqual(event);
  });
  it("does not accept a camera observation as a match event", () => {
    const observation = { kind: "ball", id: "o1", visible: true, center: { x: 1, y: 2 } };
    expect(matchEventSchema.safeParse(observation).success).toBe(false);
  });
  it("ignores an event from another match", () => {
    const match = new Match();
    const decision = decide(match.events, { type: "end_rally", rallyId: "g1-r1", winner: "a" }, { now: 9, newId: "x" });
    if (!decision.ok) throw new Error(decision.reason);
    const stray = { ...decision.event, matchId: "m2" };
    expect(fold([...match.events, stray]).state.score!.points.a).toBe(0);
  });
});

it("summarises a match for the list", () => {
  expect(summarize(new Match().rally("a").events)).toMatchObject({
    status: "in_progress",
    points: { a: 1, b: 0 },
  });
  expect(summarize(new Match().winGame("b").events)).toMatchObject({
    status: "finished",
    winner: "b",
  });
});
