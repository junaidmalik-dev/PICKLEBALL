/** The phone's own database. `events` is the source of truth; `matches` is a cache of it. */
import Dexie, { type EntityTable, type Table } from "dexie";
import {
  EXPORT_FORMAT,
  EXPORT_VERSION,
  exportFileSchema,
  matchEventSchema,
  type ExportFile,
  type MatchEvent,
  type MatchSummary,
  type Player,
} from "@pickleball/types";

export interface Settings {
  sound: boolean;
  installHintDismissed: boolean;
}
export const DEFAULT_SETTINGS: Settings = { sound: true, installHintDismissed: false };

export type Summarize = (events: readonly MatchEvent[]) => MatchSummary;

/** Another tab wrote to this match first, so the caller must reload before trying again. */
export class StaleLogError extends Error {
  override name = "StaleLogError";
}
/** The match or the video was deleted while it was being recorded. */
class DeletedError extends Error {
  override name = "DeletedError";
}
/** The chosen file is not something this app can import. The message is shown to the user. */
export class ImportError extends Error {
  override name = "ImportError";
}

export interface ImportResult {
  added: number;
  extended: number;
  unchanged: number;
  /** Matches that differ from the copy on this phone, which is kept. */
  conflicting: number;
}

/** A video of a match. It is not a match event, and it is never part of an export. */
export interface Recording {
  id: string;
  matchId: string;
  startedAt: number;
  type: string;
  durationMs: number;
  bytes: number;
}

/** Private browsing in Safari refuses a Blob but accepts its bytes. */
interface RecordingPiece {
  recordingId: string;
  seq: number;
  data: Blob | ArrayBuffer;
}

/** How much of a match has reached the user's Google Sheet: everything up to event number `seq`. */
interface SyncedMatch {
  id: string;
  seq: number;
}
/** Kept beside the preferences, so deleting everything also forgets the sheet. */
const WORKBOOK_KEY = "googleWorkbook";

class Database extends Dexie {
  events!: EntityTable<MatchEvent, "id">;
  matches!: EntityTable<MatchSummary, "id">;
  players!: EntityTable<Player, "id">;
  settings!: Table<{ key: string; value: unknown }, string>;
  recordings!: EntityTable<Recording, "id">;
  recordingPieces!: Table<RecordingPiece, [string, number]>;
  synced!: EntityTable<SyncedMatch, "id">;

  constructor(name: string) {
    super(name);
    this.version(1).stores({
      events: "id, &[matchId+seq], &[matchId+dedupeKey]",
      matches: "id, updatedAt, status",
      players: "id, name",
      settings: "key",
    });
    this.version(2).stores({
      recordings: "id, matchId",
      recordingPieces: "[recordingId+seq]",
    });
    this.version(3).stores({ synced: "id" });
  }
}

export class Storage {
  private db: Database;

  constructor(
    private summarize: Summarize,
    name = "pickleball-ai",
  ) {
    this.db = new Database(name);
  }

  close() {
    this.db.close();
  }

  // Matches

  async createMatch(event: MatchEvent, start: MatchEvent, players: readonly Player[]) {
    const { events, matches } = this.db;
    await this.db.transaction("rw", events, matches, this.db.players, async () => {
      await this.db.players.bulkPut([...players]);
      await events.bulkAdd([event, start]);
      await matches.put(this.summarize([event, start]));
    });
  }

  private rawLog(matchId: string) {
    return this.db.events
      .where("[matchId+seq]")
      .between([matchId, Dexie.minKey], [matchId, Dexie.maxKey])
      .toArray();
  }

  async loadLog(matchId: string): Promise<MatchEvent[]> {
    return matchEventSchema.array().parse(await this.rawLog(matchId));
  }

  /** Resolves only once the event is safely stored, so the screen can then show it. */
  async append(event: MatchEvent): Promise<void> {
    const { events, matches } = this.db;
    await this.db.transaction("rw", events, matches, async () => {
      const log = await this.rawLog(event.matchId);
      if (log.length === 0 || log.at(-1)!.seq + 1 !== event.seq) throw new StaleLogError();
      await events.add(event);
      await matches.put(this.summarize([...log, event]));
    });
  }

  listMatches(): Promise<MatchSummary[]> {
    return this.db.matches.orderBy("updatedAt").reverse().toArray();
  }

  async deleteMatch(matchId: string): Promise<void> {
    const { events, matches, players, recordings, recordingPieces, synced } = this.db;
    const tables = [events, matches, players, recordings, recordingPieces, synced];
    await this.db.transaction("rw", tables, async () => {
      await synced.delete(matchId);
      for (const { id } of await this.listRecordings(matchId)) await this.deleteRecording(id);
      await events.where("[matchId+seq]").between([matchId, Dexie.minKey], [matchId, Dexie.maxKey]).delete();
      await matches.delete(matchId);
      // A name nobody's match uses any more should not outlive the match.
      const used = new Set(
        (await matches.toArray()).flatMap(({ config }) => [
          ...config.teams.a.playerIds,
          ...config.teams.b.playerIds,
        ]),
      );
      await players.filter((player) => !used.has(player.id)).delete();
    });
  }

  async deleteEverything(): Promise<void> {
    await this.db.transaction("rw", this.db.tables, () =>
      Promise.all(this.db.tables.map((table) => table.clear())),
    );
  }

  // Recordings

  /** Adds the next piece of a video. The recording itself is created with its first piece. */
  async appendRecording(
    recording: Pick<Recording, "id" | "matchId" | "startedAt" | "type">,
    piece: { seq: number; data: Blob; durationMs: number },
  ): Promise<void> {
    const { matches, recordings, recordingPieces } = this.db;
    const { seq, data, durationMs } = piece;
    const write = (stored: Blob | ArrayBuffer) =>
      this.db.transaction("rw", matches, recordings, recordingPieces, async () => {
        const saved = await recordings.get(recording.id);
        // Either may have been deleted in another tab while the camera was recording.
        if (seq > 0 ? !saved : !(await matches.get(recording.matchId))) throw new DeletedError();
        await recordingPieces.add({ recordingId: recording.id, seq, data: stored });
        await recordings.put({ ...recording, durationMs, bytes: (saved?.bytes ?? 0) + data.size });
      });
    try {
      await write(data);
    } catch (error) {
      const name = error instanceof Error ? error.name : "";
      if (name === "DeletedError" || name === "QuotaExceededError") throw error;
      await write(await data.arrayBuffer());
    }
  }

  listRecordings(matchId: string): Promise<Recording[]> {
    return this.db.recordings.where("matchId").equals(matchId).sortBy("startedAt");
  }

  private pieces(id: string) {
    return this.db.recordingPieces
      .where("[recordingId+seq]")
      .between([id, Dexie.minKey], [id, Dexie.maxKey]);
  }

  /** The whole video. The pieces stay on disk where the browser allows it. */
  async loadRecording({ id, type }: Pick<Recording, "id" | "type">): Promise<Blob> {
    const parts: Blob[] = [];
    await this.pieces(id).each(({ data }) => parts.push(new Blob([data])));
    return new Blob(parts, { type });
  }

  async deleteRecording(id: string): Promise<void> {
    await this.db.transaction("rw", this.db.recordings, this.db.recordingPieces, async () => {
      await this.pieces(id).delete();
      await this.db.recordings.delete(id);
    });
  }

  // Players and settings

  listPlayers(): Promise<Player[]> {
    return this.db.players.toArray();
  }

  async loadSettings(): Promise<Settings> {
    const saved = Object.fromEntries((await this.db.settings.toArray()).map((s) => [s.key, s.value]));
    const flag = (key: keyof Settings) =>
      typeof saved[key] === "boolean" ? saved[key] : DEFAULT_SETTINGS[key];
    return { sound: flag("sound"), installHintDismissed: flag("installHintDismissed") };
  }

  async saveSetting<K extends keyof Settings>(key: K, value: Settings[K]): Promise<void> {
    await this.db.settings.put({ key, value });
  }

  // Google Sheets

  /**
   * Matches that are over and have changed since they were last copied. Worked out from the events
   * each time, so nothing has to be queued while a match is played, and nothing can be missed.
   */
  listUnsynced(): Promise<string[]> {
    const { events, matches, synced } = this.db;
    return this.db.transaction("r", events, matches, synced, async () => {
      const over = await matches.where("status").notEqual("in_progress").sortBy("createdAt");
      const waiting = await Promise.all(
        over.map(async ({ id }) => {
          const last = await events
            .where("[matchId+seq]")
            .between([id, Dexie.minKey], [id, Dexie.maxKey])
            .last();
          return last?.seq !== (await synced.get(id))?.seq;
        }),
      );
      return over.filter((_, index) => waiting[index]).map(({ id }) => id);
    });
  }

  async markSynced(done: readonly SyncedMatch[]): Promise<void> {
    const { matches, synced } = this.db;
    await this.db.transaction("rw", matches, synced, async () => {
      for (const { id, seq } of done) if (await matches.get(id)) await synced.put({ id, seq });
    });
  }

  async loadWorkbook(): Promise<string | null> {
    const value = (await this.db.settings.get(WORKBOOK_KEY))?.value;
    return typeof value === "string" ? value : null;
  }

  async saveWorkbook(id: string): Promise<void> {
    await this.db.settings.put({ key: WORKBOOK_KEY, value: id });
  }

  /** Every match will count as not copied, so the next sync fills a new sheet. */
  async forgetWorkbook(): Promise<void> {
    await this.db.transaction("rw", this.db.settings, this.db.synced, async () => {
      await this.db.settings.delete(WORKBOOK_KEY);
      await this.db.synced.clear();
    });
  }

  // Export and import

  /** Every match, or only the given ones, with only the players who appear in them. */
  async exportFile(now: number, matchIds?: readonly string[]): Promise<ExportFile> {
    const { events, matches, players } = this.db;
    return this.db.transaction("r", events, matches, players, async () => {
      const ids = matchIds ?? (await this.listMatches()).map((match) => match.id);
      const logs = await Promise.all(
        ids.map(async (id) => ({ id, events: await this.rawLog(id) })),
      );
      const used = new Set(
        logs.flatMap(({ events: [first] }) =>
          first?.type === "match_created"
            ? [...first.payload.config.teams.a.playerIds, ...first.payload.config.teams.b.playerIds]
            : [],
        ),
      );
      return {
        format: EXPORT_FORMAT,
        version: EXPORT_VERSION,
        exportedAt: now,
        players: await players.filter((player) => used.has(player.id)).toArray(),
        matches: logs,
      };
    });
  }

  /** All or nothing: a file with any invalid event changes nothing. */
  async importFile(text: string): Promise<ImportResult> {
    const file = parseExport(text);
    const { events, matches, players } = this.db;
    const result: ImportResult = { added: 0, extended: 0, unchanged: 0, conflicting: 0 };

    await this.db.transaction("rw", events, matches, players, async () => {
      const usedPlayers = new Set<string>();
      for (const { id, events: incoming } of file.matches) {
        const existing = await this.rawLog(id);
        const shared = Math.min(existing.length, incoming.length);
        const same = incoming
          .slice(0, shared)
          .every((event, index) => event.id === existing[index]!.id);
        if (!same) {
          result.conflicting += 1;
          continue;
        }
        const extra = incoming.slice(shared);
        if (extra.length === 0) {
          result.unchanged += 1;
          continue;
        }
        await events.bulkAdd(extra);
        const summary = this.summarize([...existing, ...extra]);
        await matches.put(summary);
        for (const team of [summary.config.teams.a, summary.config.teams.b]) {
          team.playerIds.forEach((playerId) => usedPlayers.add(playerId));
        }
        if (existing.length) result.extended += 1;
        else result.added += 1;
      }
      for (const player of file.players) {
        if (usedPlayers.has(player.id) && !(await players.get(player.id))) await players.add(player);
      }
    }).catch((error: unknown) => {
      if (error instanceof Error && error.name === "BulkError") {
        throw new ImportError("This file clashes with matches already on this phone.");
      }
      throw error;
    });
    return result;
  }
}

function parseExport(text: string): ExportFile {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new ImportError("This is not a file saved by this app.");
  }
  const header = data as { format?: unknown; version?: unknown } | null;
  if (header?.format !== EXPORT_FORMAT) {
    throw new ImportError("This is not a file saved by this app.");
  }
  if (header.version !== EXPORT_VERSION) {
    throw new ImportError("This file comes from a different version of the app.");
  }
  const parsed = exportFileSchema.safeParse(data);
  if (!parsed.success) throw new ImportError("This file is damaged, so nothing was imported.");

  const matchIds = new Set<string>();
  for (const { id, events } of parsed.data.matches) {
    const wellFormed =
      !matchIds.has(id) &&
      events[0]!.type === "match_created" &&
      events.every((event, index) => event.matchId === id && event.seq === index + 1) &&
      new Set(events.map((event) => event.dedupeKey)).size === events.length &&
      new Set(events.map((event) => event.id)).size === events.length;
    if (!wellFormed) throw new ImportError("This file is damaged, so nothing was imported.");
    matchIds.add(id);
  }
  return parsed.data;
}
