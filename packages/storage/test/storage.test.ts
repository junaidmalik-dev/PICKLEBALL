import "fake-indexeddb/auto";
import Dexie from "dexie";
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

describe("Google Sheets", () => {
  it("lists a match once it is over, until it is copied, and again when it changes", async () => {
    const log = await newMatch("m1");
    expect(await storage.listUnsynced()).toEqual([]);
    await storage.append(next(log, { type: "close_match", retiredTeam: null }));
    expect(await storage.listUnsynced()).toEqual(["m1"]);
    await storage.markSynced([{ id: "m1", seq: 3 }]);
    expect(await storage.listUnsynced()).toEqual([]);
    await storage.append(next(await storage.loadLog("m1"), { type: "undo" }));
    await storage.append(
      next(await storage.loadLog("m1"), { type: "close_match", retiredTeam: null }),
    );
    expect(await storage.listUnsynced()).toEqual(["m1"]);
  });
  it("forgets the sheet and what was copied, but not the matches", async () => {
    const log = await newMatch("m1");
    await storage.append(next(log, { type: "close_match", retiredTeam: null }));
    await storage.saveWorkbook("book");
    await storage.markSynced([{ id: "m1", seq: 3 }, { id: "deleted", seq: 9 }]);
    expect(await storage.loadWorkbook()).toBe("book");
    expect(await storage.loadSettings()).toEqual(DEFAULT_SETTINGS);
    await storage.forgetWorkbook();
    expect(await storage.loadWorkbook()).toBeNull();
    expect(await storage.listUnsynced()).toEqual(["m1"]);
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

describe("recordings", () => {
  const video = (id: string, matchId = "m1") => ({ id, matchId, startedAt: 5, type: "video/mp4" });
  const piece = (seq: number, text: string) => ({
    seq,
    data: new Blob([text]),
    durationMs: (seq + 1) * 1000,
  });

  it("puts the pieces back together in order", async () => {
    await newMatch("m1");
    for (let seq = 0; seq < 12; seq++) await storage.appendRecording(video("v1"), piece(seq, `${seq},`));
    const [saved, ...others] = await storage.listRecordings("m1");
    expect(others).toEqual([]);
    expect(saved).toMatchObject({ id: "v1", durationMs: 12_000, bytes: 26 });
    const file = await storage.loadRecording(saved!);
    expect(file.type).toBe("video/mp4");
    expect(await file.text()).toBe("0,1,2,3,4,5,6,7,8,9,10,11,");
  });

  it("deletes one video, or all videos of a deleted match", async () => {
    await newMatch("m1");
    await newMatch("m2");
    await storage.appendRecording(video("v1"), piece(0, "a"));
    await storage.appendRecording(video("v2"), piece(0, "b"));
    await storage.appendRecording(video("v3", "m2"), piece(0, "c"));
    await storage.deleteRecording("v1");
    expect(await storage.listRecordings("m1")).toMatchObject([{ id: "v2" }]);
    await storage.deleteMatch("m1");
    expect(await storage.listRecordings("m1")).toEqual([]);
    expect(await (await storage.loadRecording(video("v2"))).text()).toBe("");
    expect(await (await storage.loadRecording(video("v3"))).text()).toBe("c");
  });

  it("stops saving once the match or the video is deleted", async () => {
    await newMatch("m1");
    await storage.appendRecording(video("v1"), piece(0, "a"));
    await storage.deleteMatch("m1");
    await expect(storage.appendRecording(video("v1"), piece(1, "b"))).rejects.toThrow();
    await expect(storage.appendRecording(video("v2"), piece(0, "b"))).rejects.toThrow();
    expect(await storage.listRecordings("m1")).toEqual([]);
  });

  it("leaves videos out of an export", async () => {
    await newMatch("m1");
    const before = await exported();
    await storage.appendRecording(video("v1"), piece(0, "a"));
    expect(await exported()).toBe(before);
  });
});

describe("upgrades", () => {
  it("keeps matches saved by version 1, and can then store videos", async () => {
    await newMatch("m1");
    await play("m1", ["a", "b"]);
    const [log, matches] = [await storage.loadLog("m1"), await storage.listMatches()];
    const old = new Dexie(`${name}-v1`);
    old.version(1).stores({
      events: "id, &[matchId+seq], &[matchId+dedupeKey]",
      matches: "id, updatedAt, status",
      players: "id, name",
      settings: "key",
    });
    await old.table("events").bulkAdd(log);
    await old.table("matches").bulkAdd(matches);
    old.close();

    const upgraded = new Storage(summarize, `${name}-v1`);
    expect(await upgraded.loadLog("m1")).toEqual(log);
    expect(await upgraded.listMatches()).toEqual(matches);
    await play("m1", ["a"], upgraded);
    await upgraded.appendRecording(
      { id: "v1", matchId: "m1", startedAt: 5, type: "video/mp4" },
      { seq: 0, data: new Blob(["a"]), durationMs: 1000 },
    );
    expect(await upgraded.listRecordings("m1")).toHaveLength(1);
  });
});
