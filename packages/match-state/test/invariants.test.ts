/** The invariants in docs/TEST_PLAN.md §3, on random matches. */
import * as fc from "fast-check";
import { expect, it } from "vitest";
import { applyRally, servingSide, startGame } from "@pickleball/scoring-engine";
import type { MatchFormat, TeamId } from "@pickleball/types";
import { fold } from "../src";
import { config, Match } from "./helpers";

const formats: fc.Arbitrary<Partial<MatchFormat>> = fc.record({
  play: fc.constantFrom("singles", "doubles"),
  scoring: fc.constantFrom("side_out", "rally"),
  pointsToWin: fc.constantFrom(7, 11, 15, 21),
  winBy: fc.constantFrom(1, 2),
  bestOf: fc.constantFrom(1, 3, 5),
});
const winners = fc.array(fc.constantFrom<(TeamId | null)[]>("a", "b", "a", "b", null), {
  maxLength: 80,
});
const steps = fc.array(
  fc.oneof(
    { weight: 8, arbitrary: fc.constantFrom("a", "b") },
    { weight: 1, arbitrary: fc.constantFrom("replay", "timeout", "penalty") },
    { weight: 2, arbitrary: fc.constantFrom("undo", "redo") },
  ),
  { maxLength: 50 },
);

/** Applies whatever is allowed, and starts the next game when one ends. */
function play(match: Match, step: string) {
  if (match.state.phase === "game_over" && step !== "undo") return match.startGame();
  if (match.state.phase === "paused") return match.do({ type: "end_timeout" });
  if (step === "undo" || step === "redo") match.try({ type: step });
  else if (step === "timeout") match.try({ type: "start_timeout", team: "a", kind: "standard" });
  else if (step === "penalty") match.try({ type: "penalty", offender: "b" });
  else if (match.state.phase === "ready") match.rally(step === "replay" ? null : (step as TeamId));
  return match;
}

it("1-5: points, server and sides stay consistent (3000 random matches)", () => {
  fc.assert(
    fc.property(formats, winners, (changes, sequence) => {
      const setup = config(changes);
      const right = { a: setup.teams.a.playerIds[0]!, b: setup.teams.b.playerIds[0]! };
      let score = startGame(setup, {
        gameNumber: 1,
        gamesWon: { a: 0, b: 0 },
        servingTeam: "a",
        evenRightPlayer: right,
      });
      for (const winner of sequence) {
        const next = applyRally(setup, score, winner);
        const gained = { a: next.points.a - score.points.a, b: next.points.b - score.points.b };
        const total = gained.a + gained.b;
        expect(Math.min(gained.a, gained.b)).toBe(0);
        expect(total).toBeLessThanOrEqual(1);
        if (setup.format.scoring === "rally") expect(total).toBe(winner ? 1 : 0);
        else expect(gained[score.servingTeam === "a" ? "b" : "a"]).toBe(0);
        expect(setup.teams[next.servingTeam].playerIds).toContain(next.serverId);
        const sideOut = next.servingTeam !== score.servingTeam;
        if (sideOut && setup.format.play === "doubles") expect(servingSide(next)).toBe("right");
        if (winner === score.servingTeam) {
          expect(next.serverId).toBe(score.serverId);
          expect(servingSide(next)).not.toBe(servingSide(score));
        }
        score = next;
      }
    }),
    { numRuns: 3000 },
  );
});

it("6-8: folding is repeatable, redo reverses undo, duplicates change nothing (300 random matches)", () => {
  fc.assert(
    fc.property(formats, steps, (changes, sequence) => {
      const match = new Match(changes);
      for (const step of sequence) play(match, step);
      const { state } = match.folded;
      expect(fold(match.events).state).toEqual(state);
      expect(fold([...match.events, ...match.events]).state).toEqual(state);
      expect(match.folded.timeline.every((entry) => entry.rejected === null)).toBe(true);
      if (match.try({ type: "undo" }) === null) {
        expect(match.do({ type: "redo" }).state).toEqual(state);
      }
    }),
    { numRuns: 300 },
  );
});
