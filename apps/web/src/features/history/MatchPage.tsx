import { useCallback, useState } from "react";
import {
  fold,
  playerLabel,
  serveStatistics,
  summarize,
  teamLabel,
  teamStatistics,
} from "@pickleball/match-state";
import { TEAM_IDS, type TeamId } from "@pickleball/types";
import { download, fileDate } from "../../lib/files";
import { go, link } from "../../lib/router";
import { exportMatches, storage } from "../../lib/services";
import { dateText, eventName, formatText } from "../../lib/text";
import { useLoaded } from "../../lib/useLoaded";
import { Icon } from "../../ui/brand";
import { ScoreCard } from "../../ui/ScoreCard";
import { Button, buttonClass, Dialog, Page } from "../../ui/controls";
import { statusText } from "./MatchList";
import { Recordings } from "./Recordings";

export function MatchPage({ matchId }: { matchId: string }) {
  const [confirming, setConfirming] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const load = useCallback(async () => {
    const [events, players] = await Promise.all([storage.loadLog(matchId), storage.listPlayers()]);
    return { events, names: Object.fromEntries(players.map((p) => [p.id, p.name])) };
  }, [matchId]);
  const { value, failed } = useLoaded(load);

  if (failed || value?.events.length === 0) {
    return (
      <Page title="Match not available">
        <p>
          {failed
            ? "This match could not be read. Nothing has been changed or deleted."
            : "This match is not on this phone. It may have been deleted."}
        </p>
      </Page>
    );
  }
  if (!value) return <p className="p-6 text-xl">Loading…</p>;

  const { events, names } = value;
  const { state, timeline } = fold(events);
  const summary = summarize(events);
  const { config } = state;
  const stats = teamStatistics(state);
  const [a, b] = [teamLabel(config, "a"), teamLabel(config, "b")];
  type Side = { text: string; size: number };
  const share = (won: number, of: number): Side => ({ text: `${won} of ${of}`, size: of && won / of });
  const longest = Math.max(1, stats.a.longestRun, stats.b.longestRun);
  const rows: [string, (team: TeamId) => Side][] = [
    ["Rallies won serving", (team) => share(stats[team].wonServing, stats[team].served)],
    ["Rallies won receiving", (team) => share(stats[team].wonReceiving, stats[team].received)],
    [
      "Most rallies in a row",
      (team) => ({ text: String(stats[team].longestRun), size: stats[team].longestRun / longest }),
    ],
  ];

  async function save() {
    try {
      const file = await exportMatches([matchId]);
      const name = `pickleball-match-${fileDate(summary.createdAt)}.json`;
      download(name, JSON.stringify(file, null, 1), "application/json");
    } catch {
      setProblem("The match could not be saved to a file.");
    }
  }
  async function remove() {
    try {
      await storage.deleteMatch(matchId);
      go({ page: "history" }, { replace: true });
    } catch {
      setConfirming(false);
      setProblem("The match could not be deleted.");
    }
  }

  return (
    <Page title="Match" back={{ href: "#/history", label: "Matches" }}>
      <section aria-label="Result" className="rounded-2xl bg-card px-4 pt-3 pb-1.5">
        <p className="font-semibold">{statusText(summary)}</p>
        <p className="mb-1 text-sm text-muted">
          {dateText(summary.createdAt)} · {formatText(config.format)}
        </p>
        <ScoreCard match={summary} />
      </section>

      <p role="alert" className="font-semibold text-alarm">
        {problem}
      </p>
      <div className="flex flex-wrap gap-3">
        {summary.status !== "in_progress" && (
          <a href={link({ page: "new", matchId })} className={buttonClass("primary")}>
            Play again
          </a>
        )}
        <a href={link({ page: "live", matchId })} className={buttonClass(summary.status === "in_progress" ? "primary" : "plain")}>
          {summary.status === "in_progress" ? "Resume match" : "Open to correct"}
        </a>
        <Button onClick={() => void save()}>Save a copy</Button>
        <Button look="danger" onClick={() => setConfirming(true)}>
          Delete
        </Button>
      </div>

      <Recordings matchId={matchId} />

      <section className="rounded-2xl bg-card p-4">
        <h2 className="mb-3 text-xl font-bold tracking-tight">Overall</h2>
        <table className="w-full table-fixed border-separate border-spacing-y-1.5 text-center">
          <thead>
            <tr className="text-sm">
              <th scope="col" className="text-left font-semibold break-words text-bar-a">{a}</th>
              <td className="w-2/5" />
              <th scope="col" className="text-right font-semibold break-words text-bar-b">{b}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, cell]) => (
              <tr key={label}>
                <StatCell side="a" {...cell("a")} />
                <th scope="row" className="px-1 pb-1 text-sm leading-tight font-normal">{label}</th>
                <StatCell side="b" {...cell("b")} />
              </tr>
            ))}
          </tbody>
        </table>
        {config.format.play === "doubles" && (
          <>
            <h3 className="mt-4 mb-1 font-semibold">Rallies won on own serve</h3>
            <ul className="divide-y divide-raised">
              {TEAM_IDS.flatMap((team) => config.teams[team].playerIds).map((id) => {
                const { served, won } = serveStatistics(state, id);
                return (
                  <li key={id} className="flex justify-between gap-3 py-2">
                    <span className="min-w-0 break-words">{playerLabel(config, names, id)}</span>
                    <span className="figures shrink-0 text-lg">
                      {won} of {served}
                    </span>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </section>

      <details className="group rounded-2xl bg-card px-4 py-2">
        <summary className="flex min-h-12 items-center justify-between text-xl font-bold">
          Everything recorded
          <Icon name="next" className="size-5 rotate-90 group-open:-rotate-90" />
        </summary>
        <ol className="mt-2 divide-y divide-raised">
          {timeline.map((entry) => {
            const { event, voided, after } = entry;
            const target =
              event.type === "event_voided" &&
              timeline.find((other) => other.event.id === event.payload.targetId);
            const text =
              target && target.event.type === "event_voided"
                ? "Put back what was undone"
                : target
                  ? `Undo: ${eventName(target, state, names)}`
                  : eventName(entry, state, names);
            return (
              <li key={event.id} className="flex justify-between gap-3 py-2">
                <span className="min-w-0 break-words">
                  <span className={voided ? "line-through" : ""}>{text}</span>
                  {voided && " (undone)"}
                </span>
                <span className="shrink-0 font-semibold">
                  {!voided && after && `${after.points.a}–${after.points.b}`}
                </span>
              </li>
            );
          })}
        </ol>
      </details>

      {confirming && (
        <Dialog title="Delete this match?" onClose={() => setConfirming(false)}>
          <p className="mb-4">The match and its videos are removed from this phone and cannot be brought back.</p>
          <Button look="danger" className="w-full" onClick={() => void remove()}>
            Delete match
          </Button>
        </Dialog>
      )}
    </Page>
  );
}

/** A figure, with a bar that grows away from the middle. The bar repeats the figure. */
function StatCell({ side, text, size }: { side: TeamId; text: string; size: number }) {
  return (
    <td className={side === "a" ? "text-left" : "text-right"}>
      <span className="figures text-lg">{text}</span>
      <span aria-hidden="true" className="block h-2 overflow-hidden rounded-full bg-raised">
        <span
          className={`block h-full rounded-full ${side === "a" ? "ml-auto bg-bar-a" : "bg-bar-b"}`}
          style={{ width: `${size * 100}%` }}
        />
      </span>
    </td>
  );
}
