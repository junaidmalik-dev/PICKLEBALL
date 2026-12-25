import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createMatch, decide, fold, nextGameDefaults } from "@pickleball/match-state";
import { StaleLogError } from "@pickleball/storage";
import type { MatchConfig, MatchEvent } from "@pickleball/types";
import { ANNOUNCE_DELAY_MS, createMatchStore, TAP_GUARD_MS } from "./matchStore";

const config: MatchConfig = {
  format: { play: "singles", scoring: "side_out", pointsToWin: 11, winBy: 2, bestOf: 1 },
  teams: { a: { name: "Ana", playerIds: ["A"] }, b: { name: "Ben", playerIds: ["B"] } },
  mode: "manual",
  rulebook: "usap-2027",
};

async function setup() {
  const created = createMatch("m1", config, { now: 1, newId: "e1" });
  const start = decide(
    [created],
    { type: "start_game", start: nextGameDefaults(fold([created]).state) },
    { now: 2, newId: "e2" },
  );
  if (!start.ok) throw new Error(start.reason);
  let log = [created, start.event];
  const append = vi.fn(async (event: MatchEvent): Promise<void> => {
    log = [...log, event];
  });
  const announce = vi.fn();
  const match = createMatchStore("m1", {
    storage: { loadLog: async () => log, listPlayers: async () => [], append },
    announce,
  });
  await match.load();
  const view = () => match.store.getState();
  const rally = (winner: "a" | "b") =>
    match.run({ type: "end_rally", rallyId: view().folded!.nextRallyId!, winner });
  return { match, view, rally, append, announce, points: () => view().folded!.state.score!.points };
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

it("shows a score only after it is stored", async () => {
  const { rally, append, points } = await setup();
  let finish = () => {};
  append.mockImplementationOnce(() => new Promise<void>((resolve) => (finish = resolve)));
  const saving = rally("a");
  expect(points()).toEqual({ a: 0, b: 0 });
  finish();
  await saving;
  expect(points()).toEqual({ a: 1, b: 0 });
});

it("keeps the old score and says so when saving fails", async () => {
  const { rally, append, points, view, announce } = await setup();
  append.mockRejectedValueOnce(new Error("disk full"));
  expect(await rally("a")).toBe(false);
  expect(points()).toEqual({ a: 0, b: 0 });
  expect(view().problem).toMatch(/Not saved/);
  expect(announce).not.toHaveBeenCalled();
  expect(await rally("a")).toBe(true);
  expect(view().problem).toBeNull();
});

it("ignores a second command while the first is being saved", async () => {
  const { rally, append, points } = await setup();
  await Promise.all([rally("a"), rally("a")]);
  expect(append).toHaveBeenCalledTimes(1);
  expect(points()).toEqual({ a: 1, b: 0 });
});

it("guards the rally buttons briefly after a result", async () => {
  const { rally, view } = await setup();
  await rally("a");
  expect(view().guarded).toBe(true);
  vi.advanceTimersByTime(TAP_GUARD_MS);
  expect(view().guarded).toBe(false);
});

it("reloads when another tab got there first", async () => {
  const { rally, append, view } = await setup();
  append.mockRejectedValueOnce(new StaleLogError());
  await rally("a");
  expect(view().problem).toMatch(/another tab/);
});

it("announces after a pause for a rally, and at once after undo", async () => {
  const { match, rally, announce } = await setup();
  await rally("a");
  expect(announce).toHaveBeenLastCalledWith("one, zero", ANNOUNCE_DELAY_MS);
  await match.run({ type: "undo" });
  expect(announce).toHaveBeenLastCalledWith("zero, zero", 0);
});

it("announces a change of ends once", async () => {
  const { rally, announce } = await setup();
  for (let i = 0; i < 7; i++) await rally("a");
  const said = announce.mock.calls.map(([text]) => text as string);
  expect(said.filter((text) => text.includes("Change ends"))).toEqual(["six, zero. Change ends"]);
});
