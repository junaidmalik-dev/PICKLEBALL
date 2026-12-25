import { teamLabel } from "@pickleball/match-state";
import type { MatchSummary } from "@pickleball/types";
import { link } from "../../lib/router";
import { dateText, scoresText } from "../../lib/text";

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
            className="block rounded-lg border-2 border-line bg-white p-3"
          >
            <span className="block text-lg font-semibold break-words">
              {teamLabel(match.config, "a")} v {teamLabel(match.config, "b")}
            </span>
            <span className="block font-score text-3xl font-bold">{scoresText(match)}</span>
            <span className="block">{statusText(match)}</span>
            <span className="block text-sm">{dateText(match.createdAt)}</span>
          </a>
        </li>
      ))}
    </ul>
  );
}
