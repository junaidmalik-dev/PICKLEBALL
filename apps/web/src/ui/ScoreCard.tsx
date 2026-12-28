import { teamLabel } from "@pickleball/match-state";
import { TEAM_IDS, type MatchSummary } from "@pickleball/types";
import { gameScores } from "../lib/text";
import { Icon } from "./brand";

/** Both teams with their score in each game. The winner has a tick and brighter figures. */
export function ScoreCard({ match }: { match: Pick<MatchSummary, "config" | "games" | "points" | "winner"> }) {
  const scores = gameScores(match);
  return (
    <span className="block divide-y divide-raised">
      {TEAM_IDS.map((team) => {
        const other = team === "a" ? "b" : "a";
        return (
          <span key={team} className="flex min-h-13 items-center gap-3 py-1.5">
            <span
              aria-hidden="true"
              className={`h-8 w-1 shrink-0 rounded-full ${team === "a" ? "bg-bar-a" : "bg-bar-b"}`}
            />
            <span className="min-w-0 flex-1 text-lg leading-tight font-semibold break-words">
              {teamLabel(match.config, team)}
            </span>
            {match.winner === team && (
              <span className="text-go">
                <Icon name="check" className="size-5" />
              </span>
            )}
            {scores.map((points, index) => (
              <span
                key={index}
                className={`figures min-w-8 shrink-0 text-right text-3xl leading-none ${
                  match.winner && points[team] < points[other] ? "text-muted" : ""
                }`}
              >
                {points[team]}{" "}
              </span>
            ))}
          </span>
        );
      })}
    </span>
  );
}
