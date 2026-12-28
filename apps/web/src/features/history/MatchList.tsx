import { teamLabel } from "@pickleball/match-state";
import type { MatchSummary } from "@pickleball/types";
import { link } from "../../lib/router";
import { dateText } from "../../lib/text";
import { ScoreCard } from "../../ui/ScoreCard";

export const statusText = (match: MatchSummary): string => {
  if (match.status === "in_progress") return "Not finished";
  if (match.winner) return `Won by ${teamLabel(match.config, match.winner)}`;
  return "Stopped without a result";
};

export function MatchList({ matches }: { matches: readonly MatchSummary[] }) {
  return (
    <ul className="space-y-3">
      {matches.map((match) => (
        <li key={match.id}>
          <a
            href={link({ page: "match", matchId: match.id })}
            className="block rounded-2xl bg-card px-4 pt-3 pb-1.5"
          >
            <span className="flex flex-wrap justify-between gap-x-3 text-sm text-muted">
              <span>{dateText(match.createdAt)}</span>
              <span>{statusText(match)}</span>
            </span>
            <ScoreCard match={match} />
          </a>
        </li>
      ))}
    </ul>
  );
}
