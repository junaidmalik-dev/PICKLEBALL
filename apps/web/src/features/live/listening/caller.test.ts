import { expect, it, vi } from "vitest";
import { createMatch, decide, fold, nextGameDefaults } from "@pickleball/match-state";
import { scoreCall } from "@pickleball/scoring-engine";
import type { MatchConfig } from "@pickleball/types";
import { createMatchStore } from "../matchStore";
import { createCaller } from "./caller";

async function setup(play: "singles" | "doubles" = "doubles") {
  const teams = {
    a: { name: "", playerIds: ["A1", "A2"] },
    b: { name: "", playerIds: ["B1", "B2"] },
  };
  if (play === "singles") for (const team of [teams.a, teams.b]) team.playerIds.pop();
  const config: MatchConfig = {
    format: { play, scoring: "side_out", pointsToWin: 11, winBy: 2, bestOf: 1 },
    teams,
    mode: "manual",
    rulebook: "usap-2027",
  };
  const created = createMatch("m1", config, { now: 1, newId: "e1" });
  const start = decide([created], { type: "start_game", start: nextGameDefaults(fold([created]).state) }, { now: 2, newId: "e2" });
  if (!start.ok) throw new Error(start.reason);
  const announce = vi.fn();
  const append = vi.fn(async () => {});
  const match = createMatchStore("m1", {
    storage: { loadLog: async () => [created, start.event], listPlayers: async () => [], append },
    announce,
  });
  await match.load();
  const caller = createCaller(match);
  const hear = async (...call: number[]) => (await caller.hear({ call, match: -1 })).outcome;
  const score = () => scoreCall(match.store.getState().folded!.state.score!).join("-");
  return { match, hear, score, announce, append };
}

it("scores from calls, says nothing over the server, and marks the event", async () => {
  const { match, hear, score, announce } = await setup();
  expect(await hear(1, 0, 2)).toBe("scored");
  expect(await hear(1, 0, 2)).toBe("same");
  expect(await hear(0, 1, 1)).toBe("scored");
  expect(score()).toBe("0-1-1");
  expect(announce.mock.calls.every(([text]) => text === "")).toBe(true);
  expect(match.store.getState().events.at(-1)!.source.kind).toBe("voice");
});

it("takes calls that arrive together one at a time", async () => {
  const { hear, score } = await setup();
  expect(await Promise.all([hear(1, 0, 2), hear(2, 0, 2)])).toEqual(["scored", "scored"]);
  expect(score()).toBe("2-0-2");
});

it("catches up after a missed call when the call is repeated", async () => {
  const { hear, score, match } = await setup();
  expect(await hear(3, 0, 2)).toBe("waiting");
  expect(score()).toBe("0-0-2");
  expect(await hear(3, 0, 2)).toBe("scored");
  expect(score()).toBe("3-0-2");
  // No rally is invented for the ones that were missed.
  expect(match.store.getState().folded!.state.rallies).toHaveLength(0);
});

it("catches up when the next call agrees, even with a stray one between", async () => {
  const { hear, score } = await setup();
  expect(await hear(3, 0, 2)).toBe("waiting");
  expect(await hear(9, 8, 1)).toBe("unrelated");
  expect(await hear(4, 0, 2)).toBe("scored");
  expect(score()).toBe("4-0-2");
});

it("drops a waiting call once the score changes another way", async () => {
  const { hear, score, match } = await setup();
  await hear(3, 0, 2);
  await match.run({ type: "end_rally", rallyId: match.store.getState().folded!.nextRallyId!, winner: "a" });
  expect(await hear(3, 0, 2)).toBe("waiting");
  expect(score()).toBe("1-0-2");
});

it("reports a call that could not be saved, and leaves the score", async () => {
  const { hear, score, append } = await setup();
  append.mockRejectedValueOnce(new Error("full"));
  expect(await hear(1, 0, 2)).toBe("not_saved");
  expect(score()).toBe("0-0-2");
});

it("asks for a tap when a tie in singles is called again", async () => {
  const { hear, score } = await setup("singles");
  expect(await hear(0, 0)).toBe("same"); // The first serve of the game.
  expect(await hear(0, 0)).toBe("unclear"); // A side-out, or a repeat.
  expect(await hear(1, 0)).toBe("scored");
  expect(await hear(0, 1)).toBe("scored");
  expect(await hear(1, 1)).toBe("scored");
  expect(await hear(1, 1)).toBe("unclear");
  expect(score()).toBe("1-1");
});
