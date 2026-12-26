/** Turns the app's tables into the rows of the workbook, as described in docs/DATA_MODEL.md §7. */
import type { Table, TableName } from "@pickleball/match-state";
import type { CellData, SheetsRequest, TabProperties } from "./sheets";

type Cell = Table["rows"][number][number];
export interface Tab extends TabProperties {
  /** The tab's columns and rows, record id first. */
  read: (tables: WorkbookTables) => Table;
  /** Rows of one match carry its id in the fourth column. */
  perMatch: boolean;
}
export type WorkbookTables = Record<TableName | "calls" | "settings", Table>;

const NOTICE =
  "Filled in by Pickleball AI. Changes you make to these columns are overwritten the next time that match is synced.";
const NO_CALLS = "Empty for now: the app does not make camera calls yet.";
const CELL_FIELDS = "userEnteredValue,userEnteredFormat.numberFormat";

const tab = (sheetId: number, title: string, name: keyof WorkbookTables, perMatch: boolean): Tab => ({
  sheetId,
  title,
  gridProperties: { frozenRowCount: 2 },
  perMatch,
  read: (tables) => (perMatch ? withMatchName(tables[name], tables.matches) : tables[name]),
});

/** Fixed sheet ids, so a tab is still found after someone renames it. */
export const TABS: readonly Tab[] = [
  tab(1, "Players", "players", false),
  tab(2, "Matches", "matches", false),
  tab(3, "Games", "games", true),
  tab(4, "Rallies", "rallies", true),
  tab(5, "Calls", "calls", true),
  tab(6, "Corrections", "corrections", true),
  tab(7, "Statistics", "statistics", true),
  tab(8, "Settings", "settings", false),
];

const day = (at: Cell) => new Date(String(at)).toLocaleDateString("en-CA");

/** Adds a readable match name after the id, which means nothing to a person. */
function withMatchName(table: Table, matches: Table): Table {
  const [date, a, b] = ["date", "team_1", "team_2"].map((name) => matches.columns.indexOf(name));
  const names = new Map(
    matches.rows.map((row) => [row[0], `${day(row[date!]!)} ${row[a!]} v ${row[b!]}`]),
  );
  return {
    columns: table.columns.toSpliced(4, 0, "match"),
    rows: table.rows.map((row) => row.toSpliced(4, 0, names.get(row[3]!) ?? null)),
  };
}

/** Sheets counts days since 1899-12-30, in the reader's own time. */
function sheetsDate(iso: string): number {
  const at = new Date(iso);
  return (at.getTime() - at.getTimezoneOffset() * 60_000) / 86_400_000 + 25_569;
}

function cellData(cell: Cell, column: string): CellData {
  if (cell === null) return {};
  if (typeof cell === "number") return { userEnteredValue: { numberValue: cell } };
  if (typeof cell === "boolean") return { userEnteredValue: { boolValue: cell } };
  if (column === "updated_at" || column === "date") {
    return {
      userEnteredValue: { numberValue: sheetsDate(cell) },
      userEnteredFormat: { numberFormat: { type: "DATE_TIME", pattern: "yyyy-mm-dd h:mm am/pm" } },
    };
  }
  // stringValue is taken as plain text, so a name such as "=1+1" does not run as a formula.
  return { userEnteredValue: { stringValue: cell } };
}

/** The two rows at the top of an empty tab. Ids and version numbers are hidden from view. */
function headerRequests({ sheetId, title, perMatch }: Tab, columns: string[]): SheetsRequest[] {
  const hidden = [0, 2, ...(perMatch ? [3] : [])];
  const notice = title === "Calls" ? NO_CALLS : NOTICE;
  return [
    {
      updateCells: {
        start: { sheetId, rowIndex: 0, columnIndex: 0 },
        rows: [
          // In the first column that shows.
          { values: [{}, { userEnteredValue: { stringValue: notice } }] },
          {
            values: columns.map((column) => ({
              userEnteredValue: { stringValue: column },
              userEnteredFormat: { textFormat: { bold: true } },
            })),
          },
        ],
        fields: "userEnteredValue,userEnteredFormat.textFormat.bold",
      },
    },
    ...hidden.map(
      (index): SheetsRequest => ({
        updateDimensionProperties: {
          range: { sheetId, dimension: "COLUMNS", startIndex: index, endIndex: index + 1 },
          properties: { hiddenByUser: true },
          fields: "hiddenByUser",
        },
      }),
    ),
  ];
}

/**
 * What to change in one tab, given its first four columns as they are now. A record already in the
 * sheet is written over, a new one is added, and a row for something since undone is blanked.
 */
export function tabRequests(
  tab: Tab,
  tables: WorkbookTables,
  existing: readonly string[][],
): { requests: SheetsRequest[]; duplicates: number } {
  const { columns, rows } = tab.read(tables);
  const { sheetId } = tab;
  const requests = existing.length === 0 ? headerRequests(tab, columns) : [];

  const rowOf = new Map<string, number>();
  const wanted = new Set(rows.map((row) => String(row[0])));
  const matches = new Set(tables.matches.rows.map((row) => row[0]));
  let duplicates = 0;
  const write = (rowIndex: number, values: CellData[]) =>
    requests.push({
      updateCells: { start: { sheetId, rowIndex, columnIndex: 0 }, rows: [{ values }], fields: CELL_FIELDS },
    });

  existing.forEach(([recordId, , , matchId], index) => {
    if (!recordId) return;
    if (!wanted.has(recordId)) {
      if (tab.perMatch && matches.has(matchId!)) write(index, columns.map(() => ({})));
    } else if (rowOf.has(recordId)) duplicates += 1;
    else rowOf.set(recordId, index);
  });

  const added: { values: CellData[] }[] = [];
  for (const row of rows) {
    const values = row.map((cell, index) => cellData(cell, columns[index]!));
    const rowIndex = rowOf.get(String(row[0]));
    if (rowIndex === undefined) added.push({ values });
    else write(rowIndex, values);
  }
  if (added.length) requests.push({ appendCells: { sheetId, rows: added, fields: CELL_FIELDS } });
  return { requests, duplicates };
}
