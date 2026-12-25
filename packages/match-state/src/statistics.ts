import type { TeamId } from "@pickleball/types";
import type { MatchState } from "./fold";

/** Only what manual scoring can know: who served and which team won the rally. */
export interface TeamStatistics {
  served: number;
  wonServing: number;
  received: number;
  wonReceiving: number;
  /** Most rallies won in a row, not counting replays. */
  longestRun: number;
}

export function teamStatistics(state: MatchState): Record<TeamId, TeamStatistics> {
  const decided = state.rallies.filter((rally) => rally.winner !== null);
  const forTeam = (team: TeamId): TeamStatistics => {
    const serving = decided.filter((rally) => rally.servingTeam === team);
    const receiving = decided.filter((rally) => rally.servingTeam !== team);
    let run = 0;
    let longestRun = 0;
    for (const rally of decided) {
      run = rally.winner === team ? run + 1 : 0;
      longestRun = Math.max(longestRun, run);
    }
    return {
      served: serving.length,
      wonServing: serving.filter((rally) => rally.winner === team).length,
      received: receiving.length,
      wonReceiving: receiving.filter((rally) => rally.winner === team).length,
      longestRun,
    };
  };
  return { a: forTeam("a"), b: forTeam("b") };
}

export function serveStatistics(state: MatchState, playerId: string) {
  const served = state.rallies.filter((r) => r.serverId === playerId && r.winner !== null);
  return {
    served: served.length,
    won: served.filter((rally) => rally.winner === rally.servingTeam).length,
  };
}

