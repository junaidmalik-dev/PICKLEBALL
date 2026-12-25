import { describe, expect, it } from "vitest";
import type { Player } from "@pickleball/types";
import { buildTables, teamStatistics, toCsv } from "../src";
import { Match } from "./helpers";

const players: Player[] = ["A1", "A2", "B1", "B2"].map((id) => ({
  id,
  name: id === "A1" ? '=HYPERLINK("x")' : id === "A2" ? "" : id,
  createdAt: 0,
}));

it("counts what manual scoring can know", () => {
  const match = new Match().rally("a").rally("a").rally(null).rally("b").rally("b").rally("a");
  expect(teamStatistics(match.state)).toEqual({
    a: { served: 3, wonServing: 2, received: 2, wonReceiving: 1, longestRun: 2 },
    b: { served: 2, wonServing: 1, received: 3, wonReceiving: 1, longestRun: 2 },
  });
});

describe("tables", () => {
  const match = new Match().rally("a").rally("b").do({ type: "undo" }).setPoints(10, 0).rally("a");
  const tables = buildTables([match.events], players);

  it("has one row per record, with unique ids", () => {
    expect(tables.matches.rows).toHaveLength(1);
    expect(tables.games.rows).toHaveLength(1);
    expect(tables.rallies.rows.map((row) => row.at(-1))).toEqual([false, true, false]);
    expect(tables.corrections.rows.map((row) => row[4])).toEqual(["undo", "score_set"]);
    expect(tables.statistics.rows).toHaveLength(4);
    for (const { columns, rows } of Object.values(tables)) {
      expect(new Set(rows.map((row) => row[0])).size).toBe(rows.length);
      for (const row of rows) expect(row).toHaveLength(columns.length);
    }
  });
  it("leaves out players without names", () => {
    expect(tables.players.rows.map((row) => row[0])).toEqual(["A1", "B1", "B2"]);
  });
  it("never writes a name that a spreadsheet would run as a formula", () => {
    const csv = toCsv(tables.players);
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`);
    const cell = (text: string) => toCsv({ columns: [text], rows: [] }).trim();
    expect(["+1", "-1", "@x", "a,b", "Ana"].map(cell)).toEqual(["'+1", "'-1", "'@x", '"a,b"', "Ana"]);
  });
});
