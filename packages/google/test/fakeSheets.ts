import type { CellData, SheetsRequest, TabProperties } from "../src/sheets";

type Row = (string | number | boolean | undefined)[];
interface FakeTab {
  properties: TabProperties;
  rows: Row[];
  hidden: number[];
}
type Trouble =
  | { status: number; body?: unknown }
  /** The answer is lost, before or after Google did the work. */
  | "lost_before"
  | "lost_after";

/** Behaves like the parts of Google Sheets that the sync uses, and can be told to misbehave. */
export class FakeSheets {
  workbooks = new Map<string, Map<number, FakeTab>>();
  calls: { method: string; url: string; body: unknown; token: string | null }[] = [];
  /** Taken one per write, in order. null lets that write through. */
  writeTrouble: (Trouble | null)[] = [];
  /** Taken one per request of any kind. */
  trouble: (Trouble | null)[] = [];

  get only() {
    return [...this.workbooks.values()][0]!;
  }
  tab(title: string) {
    return [...this.only.values()].find((tab) => tab.properties.title === title)!;
  }
  /** Rows under the heading, as objects. */
  records(title: string): Record<string, unknown>[] {
    const [, columns, ...rows] = this.tab(title).rows;
    return rows
      .filter((row) => row.some((cell) => cell !== undefined))
      .map((row) => Object.fromEntries(columns!.map((column, index) => [column, row[index]])));
  }

  fetch: typeof fetch = async (input, init) => {
    const url = new URL(String(input));
    const method = init?.method ?? "GET";
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    const token = new Headers(init?.headers).get("Authorization");
    this.calls.push({ method, url: url.pathname, body, token });
    const isWrite = url.pathname.endsWith(":batchUpdate");
    const trouble = this.trouble.shift() ?? (isWrite ? this.writeTrouble.shift() : null) ?? null;
    if (trouble === "lost_before") throw new TypeError("Failed to fetch");
    if (trouble && trouble !== "lost_after") {
      return Response.json(trouble.body ?? {}, { status: trouble.status });
    }
    const answer = this.answer(url, body);
    if (trouble === "lost_after") throw new TypeError("Failed to fetch");
    return answer;
  };

  private answer(url: URL, body: unknown): Response {
    const [, id, action] = /spreadsheets(?:\/([^/:]+))?(.*)$/.exec(url.pathname)!;
    if (!id) {
      const { sheets } = body as { sheets: { properties: TabProperties }[] };
      const made = `book${this.workbooks.size + 1}`;
      this.workbooks.set(
        made,
        new Map(sheets.map(({ properties }) => [properties.sheetId, { properties, rows: [], hidden: [] }])),
      );
      return Response.json({ spreadsheetId: made });
    }
    const book = this.workbooks.get(id);
    if (!book) return Response.json({ error: { message: "Requested entity was not found." } }, { status: 404 });
    if (action === ":batchUpdate") {
      // Applied to a copy first, because Google applies all of a batch or none.
      const copy = structuredClone(book);
      for (const request of (body as { requests: SheetsRequest[] }).requests) apply(copy, request);
      this.workbooks.set(id, copy);
      return Response.json({});
    }
    if (action === "/values:batchGet") {
      const valueRanges = url.searchParams.getAll("ranges").map((range) => {
        const title = /^'(.*)'!A:D$/.exec(range)![1]!.replaceAll("''", "'");
        const tab = [...book.values()].find((each) => each.properties.title === title);
        if (!tab) throw new Error(`No tab called ${title}`);
        // Google leaves out empty cells at the end of a row, and tabs with nothing in them.
        const values = tab.rows.map((row) => {
          const cells = Array.from({ length: 4 }, (_, index) => String(row[index] ?? ""));
          while (cells.at(-1) === "") cells.pop();
          return cells;
        });
        return values.length ? { values } : {};
      });
      return Response.json({ valueRanges });
    }
    return Response.json({ sheets: [...book.values()].map(({ properties }) => ({ properties })) });
  }
}

const plain = ({ userEnteredValue: value }: CellData) =>
  value && Object.values(value)[0] as string | number | boolean;

function apply(book: Map<number, FakeTab>, request: SheetsRequest) {
  if ("addSheet" in request) {
    const { properties } = request.addSheet;
    const titles = [...book.values()].map((tab) => tab.properties.title);
    if (titles.includes(properties.title)) throw new Error("A tab with that name exists");
    book.set(properties.sheetId, { properties, rows: [], hidden: [] });
  } else if ("updateCells" in request) {
    const { start, rows } = request.updateCells;
    const tab = book.get(start.sheetId)!;
    rows.forEach((row, offset) => {
      const index = start.rowIndex + offset;
      while (tab.rows.length <= index) tab.rows.push([]);
      row.values.forEach((cell, column) => (tab.rows[index]![column] = plain(cell)));
    });
  } else if ("appendCells" in request) {
    const tab = book.get(request.appendCells.sheetId)!;
    tab.rows.push(...request.appendCells.rows.map((row) => row.values.map(plain)));
  } else {
    const { range } = request.updateDimensionProperties;
    book.get(range.sheetId)!.hidden.push(range.startIndex);
  }
}
