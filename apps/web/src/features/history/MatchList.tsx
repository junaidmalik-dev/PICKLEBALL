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
    <ul className="divide-y divide-line/40 border-y border-line/40">
      {matches.map((match) => (
        <li key={match.id}>
          <a
            href={link({ page: "match", matchId: match.id })}
            className="flex items-center justify-between gap-4 py-3"
          >
            <span className="min-w-0">
              <span className="block text-lg leading-snug font-bold break-words">
                {teamLabel(match.config, "a")} v {teamLabel(match.config, "b")}
              </span>
              <span className="block">{statusText(match)}</span>
              <span className="block text-sm text-line">{dateText(match.createdAt)}</span>
            </span>
            <span className="figures max-w-2/5 shrink-0 text-right text-4xl leading-none">
              {scoresText(match)}
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}
