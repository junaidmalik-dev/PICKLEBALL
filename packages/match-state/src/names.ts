import type { MatchConfig, TeamId } from "@pickleball/types";

/** Player names by id. Names live outside the match so that they can be deleted. */
export type Names = Readonly<Record<string, string>>;

export const teamLabel = (config: MatchConfig, team: TeamId): string =>
  config.teams[team].name || (team === "a" ? "Team 1" : "Team 2");

export function playerLabel(config: MatchConfig, names: Names, playerId: string): string {
  const known = names[playerId];
  if (known) return known;
  const team: TeamId = config.teams.a.playerIds.includes(playerId) ? "a" : "b";
  if (config.format.play === "singles") return teamLabel(config, team);
  const index = config.teams[team].playerIds.indexOf(playerId);
  return `Player ${(team === "a" ? 1 : 3) + index}`;
}
