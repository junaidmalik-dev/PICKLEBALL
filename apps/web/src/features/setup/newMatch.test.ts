import { expect, it } from "vitest";
import { matchConfigSchema } from "@pickleball/types";
import { DEFAULT_SETUP, preparePlayers, setupLike, setupProblem, teamName, type Setup } from "./newMatch";

const named: Setup = { ...DEFAULT_SETUP, names: { a: [" Ana ", "Ben"], b: ["Caz", ""] } };

it("works with no names at all", () => {
  const { config, players } = preparePlayers(DEFAULT_SETUP, [], 1);
  expect(matchConfigSchema.safeParse(config).success).toBe(true);
  expect(new Set(players.map((player) => player.id)).size).toBe(4);
  expect(config.teams.a.name).toBe("");
});

it("reuses a player who has played before, whatever the capitals", () => {
  const known = [{ id: "p1", name: "ana", createdAt: 0 }];
  expect(preparePlayers(named, known, 1).config.teams.a.playerIds[0]).toBe("p1");
});

it("names a team only when every player in it is named", () => {
  expect(teamName(named, "a")).toBe("Ana & Ben");
  expect(teamName(named, "b")).toBe("Team 2");
});

it("sets up another match with the same players and rules", () => {
  const setup: Setup = { ...named, format: { ...named.format, pointsToWin: 15 } };
  const { config, players } = preparePlayers(setup, [], 1);
  expect(setupLike(config, players)).toEqual({
    ...setup,
    names: { a: ["Ana", "Ben"], b: ["Caz", ""] },
  });
});

it("asks for a difference between two players with one name", () => {
  const twice: Setup = { ...DEFAULT_SETUP, names: { a: ["Ana", ""], b: ["ana ", ""] } };
  expect(setupProblem(twice)).toMatch(/Add an initial/);
  expect(setupProblem(named)).toBeNull();
  expect(setupProblem({ ...twice, names: { a: ["Ana", "Ana"], b: ["", ""] }, format: { ...twice.format, play: "singles" } })).toBeNull();
});
