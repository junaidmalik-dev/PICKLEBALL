import { createMatch, decide, type Command } from "@pickleball/match-state";
import type { Storage } from "@pickleball/storage";
import {
  MAX_NAME_LENGTH,
  RULEBOOK,
  TEAM_IDS,
  type MatchConfig,
  type MatchFormat,
  type Player,
  type TeamId,
} from "@pickleball/types";
import { newId } from "../../lib/id";

export interface Setup {
  format: MatchFormat;
  /** Two per team. In singles only the first is used. The first starts on the right. */
  names: Record<TeamId, [string, string]>;
  servingTeam: TeamId;
}

export const DEFAULT_SETUP: Setup = {
  format: { play: "doubles", scoring: "side_out", pointsToWin: 11, winBy: 2, bestOf: 1 },
  names: { a: ["", ""], b: ["", ""] },
  servingTeam: "a",
};

/** The same players and rules again. Someone still unnamed stays unnamed. */
export function setupLike({ format, teams }: MatchConfig, players: readonly Player[]): Setup {
  const names = (team: TeamId): [string, string] => {
    const [first = "", second = ""] = teams[team].playerIds.map(
      (id) => players.find((player) => player.id === id)?.name ?? "",
    );
    return [first, second];
  };
  return { format, names: { a: names("a"), b: names("b") }, servingTeam: "a" };
}

const clean = (name: string) => name.trim().replace(/\s+/g, " ").slice(0, MAX_NAME_LENGTH);
const sameName = (x: string, y: string) => x.toLocaleLowerCase() === y.toLocaleLowerCase();

function playedNames({ format, names }: Setup): Record<TeamId, string[]> {
  const size = format.play === "singles" ? 1 : 2;
  return { a: names.a.slice(0, size).map(clean), b: names.b.slice(0, size).map(clean) };
}

export function setupProblem(setup: Setup): string | null {
  const names = playedNames(setup);
  const given = [...names.a, ...names.b].filter(Boolean);
  const repeated = given.find((name, i) => given.slice(0, i).some((other) => sameName(name, other)));
  return repeated
    ? `Two players are called ${repeated}. Add an initial so that calls are clear.`
    : null;
}

/** Someone who has played before keeps the same id, so their matches belong together. */
export function preparePlayers(
  setup: Setup,
  known: readonly Player[],
  now: number,
): { config: MatchConfig; players: Player[] } {
  const names = playedNames(setup);
  const players: Player[] = [];
  const team = (id: TeamId) => {
    const members = names[id].map(
      (name): Player =>
        (name ? known.find((player) => sameName(player.name, name)) : undefined) ?? {
          id: newId(),
          name,
          createdAt: now,
        },
    );
    players.push(...members);
    const allNamed = members.every((member) => member.name);
    return {
      name: allNamed ? members.map((member) => member.name).join(" & ") : "",
      playerIds: members.map((member) => member.id),
    };
  };
  const teams = { a: team("a"), b: team("b") };
  return { players, config: { format: setup.format, teams, mode: "manual", rulebook: RULEBOOK } };
}

/** Creates the match with its first game started, and returns its id. */
export async function startMatch(setup: Setup, storage: Storage): Promise<string> {
  const now = Date.now();
  const { config, players } = preparePlayers(setup, await storage.listPlayers(), now);
  const matchId = newId();
  const created = createMatch(matchId, config, { now, newId: newId() });
  const command: Command = {
    type: "start_game",
    start: {
      servingTeam: setup.servingTeam,
      evenRightPlayer: {
        a: config.teams.a.playerIds[0]!,
        b: config.teams.b.playerIds[0]!,
      },
      nearTeam: null,
    },
  };
  const start = decide([created], command, { now, newId: newId() });
  if (!start.ok) throw new Error(start.reason);
  await storage.createMatch(created, start.event, players);
  return matchId;
}

export const teamName = (setup: Setup, team: TeamId): string => {
  const names = playedNames(setup)[team];
  return names.every(Boolean) ? names.join(" & ") : `Team ${TEAM_IDS.indexOf(team) + 1}`;
};
