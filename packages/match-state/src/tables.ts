/** One flat table per tab in docs/DATA_MODEL.md §7, used for CSV export. */
import { TEAM_IDS, type MatchEvent, type Player, type ScoreState } from "@pickleball/types";
import { fold, summarize } from "./fold";
import { playerLabel, teamLabel, type Names } from "./names";
import { serveStatistics, teamStatistics } from "./statistics";

type Cell = string | number | boolean | null;
export interface Table {
  columns: string[];
  rows: Cell[][];
}
export const TABLE_NAMES = [
  "players",
  "matches",
  "games",
  "rallies",
  "corrections",
  "statistics",
] as const;
export type TableName = (typeof TABLE_NAMES)[number];

const COMMON = ["record_id", "updated_at", "schema_version"];
const iso = (at: number) => new Date(at).toISOString();
const scoreText = (score: ScoreState | null) =>
  score ? `${score.points.a}-${score.points.b}` : null;

export function buildTables(
  logs: readonly (readonly MatchEvent[])[],
  players: readonly Player[],
): Record<TableName, Table> {
  const table = (...columns: string[]): Table => ({ columns: [...COMMON, ...columns], rows: [] });
  const tables: Record<TableName, Table> = {
    players: table("name"),
    matches: table(
      ...["date", "play", "scoring", "points_to_win", "win_by", "best_of", "team_1", "team_2"],
      ...["status", "winner", "games_won_1", "games_won_2"],
    ),
    games: table("match_id", "game", "points_1", "points_2", "winner"),
    rallies: table("match_id", "game", "rally", "server", "winner", "score_after", "voided"),
    corrections: table("match_id", "change", "before", "after", "reason"),
    statistics: table(
      ...["match_id", "player", "team", "own_serves", "own_serves_won"],
      ...["team_won_serving", "team_won_receiving", "team_longest_run"],
    ),
  };
  const names: Names = Object.fromEntries(players.map((player) => [player.id, player.name]));

  for (const player of players) {
    if (player.name) tables.players.rows.push([player.id, iso(player.createdAt), 1, player.name]);
  }
  for (const events of logs) {
    const { state, timeline } = fold(events);
    const { config } = state;
    const summary = summarize(events);
    const updated = iso(summary.updatedAt);
    const id = state.matchId;
    const { format } = config;
    const label = (team: "a" | "b" | null) => (team ? teamLabel(config, team) : null);

    tables.matches.rows.push([
      ...[id, updated, 1, iso(summary.createdAt), format.play, format.scoring],
      ...[format.pointsToWin, format.winBy, format.bestOf, label("a"), label("b")],
      ...[summary.status, label(summary.winner), summary.gamesWon.a, summary.gamesWon.b],
    ]);
    for (const game of state.games) {
      tables.games.rows.push([
        ...[`${id}:g${game.gameNumber}`, updated, 1, id, game.gameNumber],
        ...[game.points.a, game.points.b, label(game.winner)],
      ]);
    }
    const byId = new Map(timeline.map((entry) => [entry.event.id, entry]));
    for (const { event, voided, rejected, before, after } of timeline) {
      if (rejected) continue;
      if (event.type === "rally_ended") {
        const winner = event.payload.winner;
        tables.rallies.rows.push([
          ...[`${id}:${event.rallyId}`, iso(event.at), 1, id, event.gameNumber, event.rallyId],
          before && playerLabel(config, names, before.serverId),
          winner ? label(winner) : "replay",
          voided ? null : scoreText(after),
          voided,
        ]);
      } else if (event.type === "score_set" && !voided) {
        tables.corrections.rows.push([
          ...[event.id, iso(event.at), 1, id, "score_set"],
          ...[scoreText(before), scoreText(after), event.payload.reason],
        ]);
      } else if (event.type === "event_voided") {
        const target = byId.get(event.payload.targetId)?.event.type ?? "unknown";
        tables.corrections.rows.push([
          ...[event.id, iso(event.at), 1, id, target === "event_voided" ? "redo" : "undo"],
          ...[null, null, target === "event_voided" ? null : target],
        ]);
      }
    }
    const teams = teamStatistics(state);
    for (const team of TEAM_IDS) {
      for (const playerId of config.teams[team].playerIds) {
        const own = serveStatistics(state, playerId);
        const { wonServing, wonReceiving, longestRun } = teams[team];
        tables.statistics.rows.push([
          ...[`${id}:${playerId}`, updated, 1, id, playerLabel(config, names, playerId)],
          ...[label(team), own.served, own.won, wonServing, wonReceiving, longestRun],
        ]);
      }
    }
  }
  return tables;
}

function csvCell(cell: Cell): string {
  if (cell === null) return "";
  if (typeof cell !== "string") return String(cell);
  // A leading = + - @ (or tab, return) could run as a formula in a spreadsheet.
  const safe = /^[=+\-@\t\r]/.test(cell) ? `'${cell}` : cell;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

export const toCsv = ({ columns, rows }: Table): string =>
  [columns, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
