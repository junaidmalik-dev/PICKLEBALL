/** Copies finished matches to the user's workbook. One way only: nothing is read back. */
import { buildTables, type Table } from "@pickleball/match-state";
import type { ExportFile } from "@pickleball/types";
import { TABS, tabRequests, type WorkbookTables } from "./layout";
import { SheetsError, type SheetsApi } from "./sheets";

const WORKBOOK_TITLE = "Pickleball matches";
/** Keeps a request well under the 2 MB Google suggests. */
const MATCHES_PER_REQUEST = 10;
/** Waits of about 1, 2, 4… seconds. Google's limits are per minute, so this outlasts one. */
const ATTEMPTS = 7;
const LONGEST_WAIT_MS = 64_000;

/** What the sync needs from the phone's database. */
export interface SyncStore {
  loadWorkbook: () => Promise<string | null>;
  saveWorkbook: (id: string) => Promise<void>;
  /** Matches that are over and have changed since they were last copied. */
  listUnsynced: () => Promise<string[]>;
  markSynced: (matches: readonly { id: string; seq: number }[]) => Promise<void>;
  exportFile: (now: number, matchIds: readonly string[]) => Promise<ExportFile>;
  loadSettings: () => Promise<{ sound: boolean }>;
}
export interface SyncProgress {
  done: number;
  total: number;
  /** Google is busy, and the sync is waiting to try again. */
  waiting: boolean;
}
export interface SyncResult {
  synced: number;
  /** Rows in the sheet that repeat a record. Only the first is kept up to date. */
  duplicates: number;
}

export const workbookUrl = (id: string) =>
  `https://docs.google.com/spreadsheets/d/${encodeURIComponent(id)}/edit`;

function workbookTables(file: ExportFile, sound: boolean): WorkbookTables {
  const now = new Date(file.exportedAt).toISOString();
  const common = ["record_id", "updated_at", "schema_version"];
  const calls: Table = {
    columns: [...common, "match_id", "rally", "rule", "outcome", "stage", "resolution"],
    rows: [],
  };
  const settings: Table = {
    columns: [...common, "key", "value"],
    rows: [["setting:spoken_score", now, 1, "spoken_score", sound ? "on" : "off"]],
  };
  const tables = buildTables(file.matches.map((match) => match.events), file.players);
  return { ...tables, calls, settings };
}

/** Reads what the sheet holds, then sends every difference as one change. */
async function writeOnce(api: SheetsApi, workbook: string, tables: WorkbookTables): Promise<number> {
  const present = new Map((await api.tabs(workbook)).map((tab) => [tab.sheetId, tab.title]));
  const kept = TABS.filter((tab) => present.has(tab.sheetId));
  const columns = kept.length
    ? await api.leadingColumns(workbook, kept.map((tab) => present.get(tab.sheetId)!))
    : [];
  const existing = new Map(kept.map((tab, index) => [tab.sheetId, columns[index]!]));
  const taken = new Set(present.values());

  let duplicates = 0;
  const requests = TABS.flatMap((tab) => {
    const { sheetId, title, gridProperties } = tab;
    const rows = existing.get(sheetId);
    const changes = tabRequests(tab, tables, rows ?? []);
    duplicates += changes.duplicates;
    if (rows) return changes.requests;
    // The user deleted this tab. Its name may since have been given to another.
    const free = taken.has(title) ? `${title} (Pickleball AI)` : title;
    return [{ addSheet: { properties: { sheetId, title: free, gridProperties } } }, ...changes.requests];
  });
  await api.change(workbook, requests);
  return duplicates;
}

export async function syncMatches({
  api,
  store,
  onProgress = () => {},
  online = () => true,
  wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  now = Date.now,
}: {
  api: SheetsApi;
  store: SyncStore;
  onProgress?: (progress: SyncProgress) => void;
  online?: () => boolean;
  wait?: (ms: number) => Promise<unknown>;
  now?: () => number;
}): Promise<SyncResult> {
  const pending = await store.listUnsynced();
  const result: SyncResult = { synced: 0, duplicates: 0 };
  if (pending.length === 0) return result;
  const report = (waiting: boolean) =>
    onProgress({ done: result.synced, total: pending.length, waiting });
  report(false);

  let workbook = await store.loadWorkbook();
  if (!workbook) {
    // Not repeated automatically: a lost answer may still have made a workbook.
    const tabs = TABS.map(({ sheetId, title, gridProperties }) => ({ sheetId, title, gridProperties }));
    workbook = await api.create(WORKBOOK_TITLE, tabs);
    await store.saveWorkbook(workbook);
  }

  const { sound } = await store.loadSettings();
  for (let start = 0; start < pending.length; start += MATCHES_PER_REQUEST) {
    const file = await store.exportFile(now(), pending.slice(start, start + MATCHES_PER_REQUEST));
    const matches = file.matches.filter((match) => match.events.length > 0);
    const tables = workbookTables({ ...file, matches }, sound);

    for (let attempt = 0; ; attempt++) {
      try {
        // After an unclear failure this reads the sheet again, so rows that did arrive are found
        // and not added twice.
        result.duplicates += await writeOnce(api, workbook, tables);
        break;
      } catch (error) {
        const retry = error instanceof SheetsError && error.problem === "retry";
        if (!retry || attempt + 1 >= ATTEMPTS || !online()) throw error;
        report(true);
        await wait(Math.min(2 ** attempt * 1000 + Math.random() * 1000, LONGEST_WAIT_MS));
      }
    }
    await store.markSynced(matches.map(({ id, events }) => ({ id, seq: events.at(-1)!.seq })));
    result.synced += matches.length;
    report(false);
  }
  return result;
}
