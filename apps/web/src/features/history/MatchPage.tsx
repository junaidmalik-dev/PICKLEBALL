import { useCallback, useState } from "react";
import {
  fold,
  playerLabel,
  serveStatistics,
  summarize,
  teamLabel,
  teamStatistics,
} from "@pickleball/match-state";
import { TEAM_IDS } from "@pickleball/types";
import { download, fileDate } from "../../lib/files";
import { go, link } from "../../lib/router";
import { exportMatches, storage } from "../../lib/services";
import { dateText, eventName, formatText, scoresText } from "../../lib/text";
import { useLoaded } from "../../lib/useLoaded";
import { Icon } from "../../ui/brand";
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
  const rows: [string, (team: "a" | "b") => string | number][] = [
    ["Rallies won serving", (team) => `${stats[team].wonServing} of ${stats[team].served}`],
    ["Rallies won receiving", (team) => `${stats[team].wonReceiving} of ${stats[team].received}`],
    ["Most rallies in a row", (team) => stats[team].longestRun],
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
    <Page title={`${a} v ${b}`}>
      <section aria-label="Result">
        <p className="figures text-7xl leading-none">{scoresText(summary)}</p>
        <p className="text-xl font-semibold">{statusText(summary)}</p>
        <p>{dateText(summary.createdAt)}</p>
        <p>{formatText(config.format)}</p>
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

      <section>
        <h2 className="mb-2 text-xl font-bold">Statistics</h2>
        <table className="w-full table-fixed border-collapse text-left">
          <thead>
            <tr className="border-b-2 border-ink align-bottom">
              <td className="py-2" />
              <th scope="col" className="p-2 break-words">{a}</th>
              <th scope="col" className="p-2 break-words">{b}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, cell]) => (
              <tr key={label} className="border-b border-line">
                <th scope="row" className="py-2 font-normal">{label}</th>
                <td className="p-2 font-semibold">{cell("a")}</td>
                <td className="p-2 font-semibold">{cell("b")}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {config.format.play === "doubles" && (
          <ul className="mt-3 space-y-1">
            {TEAM_IDS.flatMap((team) => config.teams[team].playerIds).map((id) => {
              const { served, won } = serveStatistics(state, id);
              return (
                <li key={id}>
                  {playerLabel(config, names, id)} served {served}, won {won}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <details className="group">
        <summary className="flex min-h-12 items-center justify-between text-xl font-bold">
          Everything recorded
          <Icon name="next" className="size-5 rotate-90 group-open:-rotate-90" />
        </summary>
        <ol className="mt-2 divide-y divide-line">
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
