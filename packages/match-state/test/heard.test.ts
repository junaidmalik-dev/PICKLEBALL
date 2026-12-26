import { describe, expect, it } from "vitest";
import { scoreCall } from "@pickleball/scoring-engine";
import type { MatchFormat, TeamId } from "@pickleball/types";
import { decide, expectedCalls, meaningOf, possibleCalls } from "../src";
import { config, Match } from "./helpers";

const kind = (match: Match, ...call: number[]) => meaningOf(match.folded, call).kind;

describe("what a called score means", () => {
  it("shows who won the rally", () => {
    const match = new Match();
    expect(meaningOf(match.folded, [1, 0, 2])).toEqual({ kind: "rally", winner: "a" });
    expect(meaningOf(match.folded, [0, 0, 1])).toEqual({ kind: "rally", winner: "b" });
  });

  it("does nothing when the score is repeated", () => {
    expect(kind(new Match(), 0, 0, 2)).toBe("same");
    expect(kind(new Match().rally("a"), 1, 0, 2)).toBe("same");
  });

  it("refuses to guess in rally scoring from a tie", () => {
    const match = new Match({ scoring: "rally" }).setPoints(4, 4);
    expect(kind(match, 5, 4)).toBe("unclear");
  });

  it("refuses to guess in singles from a tie, where a side-out does not change the call", () => {
    const match = new Match({ play: "singles" }).setPoints(3, 3);
    expect(meaningOf(match.folded, [3, 3])).toEqual({ kind: "unclear", mayRepeat: true });
    expect(meaningOf(match.folded, [4, 3])).toEqual({ kind: "rally", winner: "a" });
  });

  it("ends the game from the final score, with or without the server number", () => {
    const match = new Match().setPoints(10, 4);
    expect(meaningOf(match.folded, [11, 4, 2])).toEqual({ kind: "rally", winner: "a" });
    expect(meaningOf(match.folded, [11, 4])).toEqual({ kind: "rally", winner: "a" });
  });

  it("finds the score after missed calls, but only as something to confirm", () => {
    const heard = meaningOf(new Match().folded, [3, 0, 2]);
    expect(heard).toMatchObject({ kind: "later", state: { points: { a: 3, b: 0 }, servingTeam: "a" } });
  });

  it("ignores another court's score", () => {
    const match = new Match().setPoints(6, 5);
    expect(kind(match, 2, 1, 1)).toBe("unrelated");
    expect(kind(match, 14, 13, 2)).toBe("unrelated");
  });

  it("starts the next game from its first call", () => {
    const match = new Match({ bestOf: 3 }).winGame("a");
    expect(kind(match, 5, 3, 1)).toBe("unrelated");
    const heard = meaningOf(match.folded, [0, 0, 2]);
    expect(heard).toMatchObject({ kind: "next_game", start: { servingTeam: "b" } });
  });

  it("ignores calls during a time-out and after the match", () => {
    const paused = new Match().do({ type: "start_timeout", team: "a", kind: "standard" });
    expect(kind(paused, 1, 0, 2)).toBe("unrelated");
    expect(expectedCalls(paused.folded)).toEqual([]);
    expect(kind(new Match().winGame("a"), 0, 0, 2)).toBe("unrelated");
  });
});

it("follows whole games from the calls, except ties in singles", () => {
  let seed = 1;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const changes of [{}, { play: "singles" }, { pointsToWin: 21 }] as Partial<MatchFormat>[]) {
    for (let game = 0; game < 30; game++) {
      const played = new Match(changes);
      const heard = new Match(changes);
      const possible = new Set(possibleCalls(config(changes)).map(String));
      while (played.state.phase === "ready") {
        const winner: TeamId = random() < 0.5 ? "a" : "b";
        played.rally(winner);
        const call = scoreCall(played.score);
        expect(expectedCalls(heard.folded).map(String)).toContain(String(call));
        if (played.score.points.a <= 14 && played.score.points.b <= 14) {
          expect(possible).toContain(String(call));
        }
        const meaning = meaningOf(heard.folded, call);
        const { a, b } = heard.score.points;
        const hidden = changes.play === "singles" && a === b && winner !== heard.score.servingTeam;
        expect(meaning).toEqual(
          hidden ? { kind: "unclear", mayRepeat: true } : { kind: "rally", winner },
        );
        heard.rally(winner);
      }
      expect(heard.state.score).toEqual(played.state.score);
    }
  }
});

it("records that a result came from a call", () => {
  const match = new Match();
  const decision = decide(
    match.events,
    { type: "end_rally", rallyId: match.folded.nextRallyId!, winner: "a" },
    { now: 5, newId: "v1", heard: { model: "m", match: -1.5 } },
  );
  expect(decision).toMatchObject({
    ok: true,
    event: { source: { kind: "voice", model: "m" }, confidence: { basis: "heard", match: -1.5 } },
  });
});
