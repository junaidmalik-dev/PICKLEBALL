import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { createMatch, decide, fold, nextGameDefaults, summarize, type Command } from "@pickleball/match-state";
import { Storage } from "@pickleball/storage";
import type { MatchConfig, Player } from "@pickleball/types";
import { SheetsApi, syncMatches, type SyncProgress } from "../src";
import { FakeSheets } from "./fakeSheets";

let storage: Storage;
let google: FakeSheets;
let count = 0;
const NOON = Date.parse("2026-12-26T12:00:00Z");
const context = () => ({ now: NOON + 1000 * count, newId: `e${++count}` });

const players: Player[] = ["=1+1", "Ben", "Caz", ""].map((name, index) => ({
  id: `p${index + 1}`,
  name,
  createdAt: NOON,
}));
const config: MatchConfig = {
  format: { play: "doubles", scoring: "side_out", pointsToWin: 11, winBy: 2, bestOf: 1 },
  teams: {
    a: { name: "=1+1 & Ben", playerIds: ["p1", "p2"] },
    b: { name: "Caz", playerIds: ["p3", "p4"] },
  },
  mode: "manual",
  rulebook: "usap-2027",
};

async function run(id: string, command: Command) {
  const decision = decide(await storage.loadLog(id), command, context());
  if (!decision.ok) throw new Error(decision.reason);
  await storage.append(decision.event);
}
async function rallies(id: string, times: number) {
  for (let i = 0; i < times; i++) {
    const { nextRallyId } = fold(await storage.loadLog(id));
    await run(id, { type: "end_rally", rallyId: nextRallyId!, winner: "a" });
  }
}
async function newMatch(id: string) {
  const created = createMatch(id, config, context());
  const start = decide(
    [created],
    { type: "start_game", start: nextGameDefaults(fold([created]).state) },
    context(),
  );
  if (!start.ok) throw new Error(start.reason);
  await storage.createMatch(created, start.event, players);
}
async function finishedMatch(id: string) {
  await newMatch(id);
  await rallies(id, 11);
}

const waits: number[] = [];
const progress: SyncProgress[] = [];
const sync = (options: { token?: string; online?: () => boolean } = {}) =>
  syncMatches({
    api: new SheetsApi(options.token ?? "token", google.fetch),
    store: storage,
    wait: async (ms) => waits.push(ms),
    online: options.online,
    onProgress: (step) => progress.push(step),
    now: () => NOON,
  });
const ids = (title: string) => google.records(title).map((row) => row.record_id);
function expectNoRepeats() {
  for (const { properties } of google.only.values()) {
    const found = ids(properties.title);
    expect(new Set(found).size, properties.title).toBe(found.length);
  }
}

beforeEach(() => {
  storage = new Storage(summarize, `sync-${++count}`);
  google = new FakeSheets();
  waits.length = 0;
  progress.length = 0;
});

describe("the first copy", () => {
  it("makes a workbook with all eight tabs, and fills it", async () => {
    await finishedMatch("m1");
    expect(await sync()).toEqual({ synced: 1, duplicates: 0 });
    expect(await storage.loadWorkbook()).toBe("book1");
    expect([...google.only.values()].map((tab) => [tab.properties.title, tab.rows.length - 2])).toEqual([
      ["Players", 3],
      ["Matches", 1],
      ["Games", 1],
      ["Rallies", 11],
      ["Calls", 0],
      ["Corrections", 0],
      ["Statistics", 4],
      ["Settings", 1],
    ]);
    expect(google.records("Matches")[0]).toMatchObject({ team_1: "=1+1 & Ben", status: "finished", games_won_1: 1 });
    expect(google.records("Games")[0]).toMatchObject({ points_1: 11, points_2: 0, match: "2026-12-26 =1+1 & Ben v Caz" });
    expect(google.tab("Games").hidden).toEqual([0, 2, 3]);
    expect(google.tab("Calls").rows[0]![1]).toContain("does not make camera calls");
  });

  it("sends names as plain text, never as something Sheets could run", async () => {
    await finishedMatch("m1");
    await sync();
    const sent = JSON.stringify(google.calls.map((call) => call.body));
    expect(sent).toContain('{"stringValue":"=1+1"}');
    expect(sent).not.toContain("formulaValue");
  });

  it("writes dates that Sheets understands, in local time", async () => {
    await finishedMatch("m1");
    await sync();
    const date = google.records("Matches")[0]!.date as number;
    const shown = new Date((date - 25_569) * 86_400_000);
    const local = new Date((await storage.listMatches())[0]!.createdAt);
    expect(Math.round(shown.getTime() / 1000) % 60).toBe(local.getSeconds());
    expect(shown.getUTCHours()).toBe(local.getHours());
    expect(shown.getUTCDate()).toBe(local.getDate());
  });

  it("leaves out matches still being played", async () => {
    await newMatch("m1");
    expect(await sync()).toEqual({ synced: 0, duplicates: 0 });
    expect(google.calls).toEqual([]);
  });

  it("does not make a second workbook on its own when the first answer is lost", async () => {
    await finishedMatch("m1");
    google.trouble = ["lost_after"];
    await expect(sync()).rejects.toMatchObject({ problem: "retry" });
    expect(google.workbooks.size).toBe(1);
  });
});

describe("later copies", () => {
  it("sends only what changed, and updates rows in place", async () => {
    await finishedMatch("m1");
    await sync();
    const before = google.calls.length;
    expect(await sync()).toEqual({ synced: 0, duplicates: 0 });
    expect(google.calls).toHaveLength(before);

    await finishedMatch("m2");
    await sync();
    expect(ids("Matches")).toEqual(["m1", "m2"]);
    // The last rally is undone and won again, so it now appears once undone and once counted.
    await run("m1", { type: "undo" });
    expect(await storage.listUnsynced()).toEqual([]);
    await rallies("m1", 1);
    expect(await sync()).toMatchObject({ synced: 1 });
    expect(ids("Matches")).toEqual(["m1", "m2"]);
    expect(ids("Corrections")).toHaveLength(1);
    expect(google.records("Rallies").filter((row) => row.voided)).toHaveLength(1);
    expectNoRepeats();
  });

  it("blanks a row whose correction was undone, and leaves other matches alone", async () => {
    await finishedMatch("m2");
    await newMatch("m1");
    const { score } = fold(await storage.loadLog("m1")).state;
    await run("m1", { type: "set_score", state: { ...score!, points: { a: 10, b: 0 } } });
    await run("m1", { type: "close_match", retiredTeam: null });
    await sync();
    expect(google.records("Corrections").map((row) => row.change)).toEqual(["score_set"]);
    await run("m1", { type: "undo" });
    await run("m1", { type: "undo" });
    await run("m1", { type: "close_match", retiredTeam: null });
    await sync();
    expect(google.records("Corrections").map((row) => row.change)).toEqual(["undo", "undo"]);
    expect(google.records("Rallies")).toHaveLength(11);
  });

  it("finds its rows after the user sorts, renames or deletes tabs", async () => {
    await finishedMatch("m1");
    await finishedMatch("m2");
    await sync();
    const matches = google.tab("Matches");
    matches.rows.push(matches.rows.splice(2, 1)[0]!);
    matches.properties.title = "Mom's games";
    google.only.delete(3);
    await run("m1", { type: "undo" });
    await rallies("m1", 1);
    await sync();
    expect(ids("Mom's games")).toEqual(["m2", "m1"]);
    expect(ids("Games")).toEqual(["m1:g1"]);
    expect(google.tab("Games").rows[1]![0]).toBe("record_id");
  });

  it("updates the first of two repeated rows, and reports the other", async () => {
    await finishedMatch("m1");
    await sync();
    const { rows } = google.tab("Matches");
    rows.push([...rows[2]!]);
    await run("m1", { type: "undo" });
    await rallies("m1", 1);
    expect(await sync()).toEqual({ synced: 1, duplicates: 1 });
    expect(rows).toHaveLength(4);
  });
});

describe("when things go wrong", () => {
  it("adds nothing twice when Google saves the rows but the answer is lost", async () => {
    await finishedMatch("m1");
    google.writeTrouble = ["lost_after"];
    expect(await sync()).toEqual({ synced: 1, duplicates: 0 });
    expect(google.records("Rallies")).toHaveLength(11);
    expectNoRepeats();
  });

  it("waits longer each time while Google is busy", async () => {
    await finishedMatch("m1");
    google.writeTrouble = [{ status: 429 }, { status: 503 }, "lost_before"];
    await sync();
    expect(waits.map((ms) => Math.floor(ms / 1000))).toEqual([1, 2, 4]);
    expect(progress.some((step) => step.waiting)).toBe(true);
    expect(await storage.listUnsynced()).toEqual([]);
  });

  it("gives up after a few minutes at most, and keeps the match waiting", async () => {
    await finishedMatch("m1");
    google.writeTrouble = Array(20).fill({ status: 500 });
    await expect(sync()).rejects.toMatchObject({ problem: "retry" });
    expect(waits.reduce((sum, ms) => sum + ms, 0)).toBeLessThan(180_000);
    expect(await storage.listUnsynced()).toEqual(["m1"]);
  });

  it("stops at once without internet, and carries on later in the same workbook", async () => {
    await finishedMatch("m1");
    google.writeTrouble = ["lost_before"];
    await expect(sync({ online: () => false })).rejects.toMatchObject({ problem: "retry" });
    expect(waits).toEqual([]);
    expect(await sync()).toMatchObject({ synced: 1 });
    expect(google.workbooks.size).toBe(1);
  });

  it("keeps what was copied when the sign-in runs out halfway", async () => {
    for (let i = 1; i <= 12; i++) await finishedMatch(`m${i}`);
    google.writeTrouble = [null, { status: 401 }];
    await expect(sync()).rejects.toMatchObject({ problem: "sign_in" });
    expect(await storage.listUnsynced()).toEqual(["m11", "m12"]);
    expect(await sync({ token: "new" })).toMatchObject({ synced: 2 });
    expect(google.calls.at(-1)!.token).toBe("Bearer new");
    expect(ids("Matches")).toHaveLength(12);
    expectNoRepeats();
  });

  it("does not replace a sheet it cannot open, until told to", async () => {
    await finishedMatch("m1");
    await sync();
    google.workbooks.clear();
    await finishedMatch("m2");
    await expect(sync()).rejects.toMatchObject({ problem: "unavailable" });
    expect(google.workbooks.size).toBe(0);
    await storage.forgetWorkbook();
    expect(await sync()).toMatchObject({ synced: 2 });
  });

  it.each([
    [{ status: 403, body: { error: { status: "RATE_LIMIT_EXCEEDED" } } }, "retry"],
    [{ status: 403, body: { error: { message: "No permission" } } }, "unavailable"],
    [{ status: 403, body: { error: { details: [{ reason: "SERVICE_DISABLED" }] } } }, "failed"],
    [{ status: 400, body: { error: { message: "Bad" } } }, "failed"],
  ])("sorts Google's refusals: %j", async (trouble, problem) => {
    google.trouble = [trouble];
    await expect(new SheetsApi("t", google.fetch).tabs("x")).rejects.toMatchObject({ problem });
  });
});
