import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { createMatch, decide, fold, nextGameDefaults, summarize, type Command } from "@pickleball/match-state";
import type { MatchConfig, MatchEvent, Player } from "@pickleball/types";
import { DEFAULT_SETTINGS, ImportError, StaleLogError, Storage } from "../src";

let name: string;
let storage: Storage;
let count = 0;
const context = () => ({ now: 1000 + count, newId: `e${++count}` });

const players: Player[] = ["Ana", "Ben", "Caz", "Dee"].map((n) => ({ id: n, name: n, createdAt: 1 }));
const config: MatchConfig = {
  format: { play: "doubles", scoring: "side_out", pointsToWin: 11, winBy: 2, bestOf: 1 },
  teams: {
    a: { name: "Ana & Ben", playerIds: ["Ana", "Ben"] },
    b: { name: "Caz & Dee", playerIds: ["Caz", "Dee"] },
  },
  mode: "manual",
  rulebook: "usap-2027",
};

function next(log: MatchEvent[], command: Command): MatchEvent {
  const decision = decide(log, command, context());
  if (!decision.ok) throw new Error(decision.reason);
  return decision.event;
}
const rally = (log: MatchEvent[], winner: "a" | "b") =>
  next(log, { type: "end_rally", rallyId: fold(log).nextRallyId!, winner });

async function newMatch(id: string, target = storage) {
  const created = createMatch(id, config, context());
  const start = next([created], { type: "start_game", start: nextGameDefaults(fold([created]).state) });
  await target.createMatch(created, start, players);
  return [created, start];
}
async function play(id: string, winners: ("a" | "b")[], target = storage) {
  for (const winner of winners) await target.append(rally(await target.loadLog(id), winner));
}
const exported = async (source = storage) => JSON.stringify(await source.exportFile(5));

beforeEach(() => {
  name = `test-${++count}`;
  storage = new Storage(summarize, name);
});

describe("recovery", () => {
  it("restores the exact state after the app is closed", async () => {
    await newMatch("m1");
    await play("m1", ["a", "b", "b"]);
    const before = fold(await storage.loadLog("m1"));
    storage.close();
    const reopened = new Storage(summarize, name);
    expect(fold(await reopened.loadLog("m1"))).toEqual(before);
    expect(await reopened.listMatches()).toMatchObject([
      { id: "m1", status: "in_progress", points: { a: 1, b: 1 } },
    ]);
  });
});

describe("one log, two tabs", () => {
  it("refuses the second of two events written from the same position", async () => {
    const log = await newMatch("m1");
    const other = new Storage(summarize, name);
    const results = await Promise.allSettled([
      storage.append(rally(log, "a")),
      other.append(rally(log, "b")),
    ]);
    expect(results.map((result) => result.status).sort()).toEqual(["fulfilled", "rejected"]);
    const failure = results.find((r) => r.status === "rejected") as PromiseRejectedResult;
    expect(failure.reason).toBeInstanceOf(StaleLogError);
    expect(await storage.loadLog("m1")).toHaveLength(3);
  });
  it("refuses an event for a match that was deleted", async () => {
    const log = await newMatch("m1");
    await storage.deleteMatch("m1");
    await expect(storage.append(rally(log, "a"))).rejects.toBeInstanceOf(StaleLogError);
  });
  it("stores a rally result once even if its position is forged", async () => {
    const log = await newMatch("m1");
    const event = rally(log, "a");
    await storage.append(event);
    await expect(storage.append({ ...event, id: "again", seq: 4 })).rejects.toThrow();
    expect(await storage.loadLog("m1")).toHaveLength(3);
  });
});

describe("deleting", () => {
  it("removes a match and the names only it used", async () => {
    await newMatch("m1");
    await newMatch("m2");
    await storage.deleteMatch("m1");
    expect(await storage.loadLog("m1")).toEqual([]);
    expect(await storage.listPlayers()).toHaveLength(4);
    await storage.deleteMatch("m2");
    expect(await storage.listPlayers()).toEqual([]);
  });
  it("removes everything", async () => {
    await newMatch("m1");
    await storage.saveSetting("sound", false);
    await storage.deleteEverything();
    expect(await storage.listMatches()).toEqual([]);
    expect(await storage.listPlayers()).toEqual([]);
    expect(await storage.loadSettings()).toEqual(DEFAULT_SETTINGS);
  });
});

describe("export and import", () => {
  const fresh = () => new Storage(summarize, `test-${++count}`);

  it("moves a match to another phone unchanged", async () => {
    await newMatch("m1");
    await play("m1", ["a", "b"]);
    const other = fresh();
    expect(await other.importFile(await exported())).toMatchObject({ added: 1 });
    expect(await other.loadLog("m1")).toEqual(await storage.loadLog("m1"));
    expect(await other.listMatches()).toEqual(await storage.listMatches());
    expect(await other.listPlayers()).toEqual(await storage.listPlayers());
  });
  it("skips what is already there and adds what is new", async () => {
    await newMatch("m1");
    const early = await exported();
    const other = fresh();
    await other.importFile(early);
    await play("m1", ["a"]);
    expect(await other.importFile(await exported())).toMatchObject({ extended: 1 });
    expect(await other.importFile(await exported())).toMatchObject({ unchanged: 1 });
    expect(await other.importFile(early)).toMatchObject({ unchanged: 1 });
    expect(await other.loadLog("m1")).toHaveLength(3);
  });
  it("keeps the phone's copy when the two disagree", async () => {
    await newMatch("m1");
    const other = fresh();
    await other.importFile(await exported());
    await play("m1", ["a"]);
    await play("m1", ["b"], other);
    const kept = await other.loadLog("m1");
    expect(await other.importFile(await exported())).toMatchObject({ conflicting: 1 });
    expect(await other.loadLog("m1")).toEqual(kept);
  });
  it("exports one match with only its own players", async () => {
    await newMatch("m1");
    await newMatch("m2");
    const file = await storage.exportFile(5, ["m2"]);
    expect(file.matches.map((match) => match.id)).toEqual(["m2"]);
  });
  it("rejects bad files and changes nothing", async () => {
    await newMatch("m1");
    const good = JSON.parse(await exported());
    const bad = [
      "not json",
      "null",
      "{}",
      JSON.stringify({ ...good, version: 99 }),
      JSON.stringify({ ...good, matches: [{ id: "m1", events: [good.matches[0].events[1]] }] }),
      JSON.stringify({ ...good, matches: [{ ...good.matches[0], id: "m9" }] }),
      JSON.stringify(good).replace('"doubles"', '"triples"'),
    ];
    const other = fresh();
    for (const text of bad) await expect(other.importFile(text)).rejects.toBeInstanceOf(ImportError);
    expect(await other.listMatches()).toEqual([]);
  });
});
