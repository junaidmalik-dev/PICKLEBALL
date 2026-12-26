/** The few Google Sheets calls the sync needs, with every failure sorted by what to do about it. */

const BASE = "https://sheets.googleapis.com/v4/spreadsheets";
const TIMEOUT_MS = 60_000;

export type SheetsProblem =
  /** The sign-in ran out. */
  | "sign_in"
  /** Google is busy or did not answer. The request may or may not have been carried out. */
  | "retry"
  /** The workbook was deleted, or belongs to another Google account. */
  | "unavailable"
  | "failed";

export class SheetsError extends Error {
  override name = "SheetsError";
  constructor(
    readonly problem: SheetsProblem,
    message: string,
  ) {
    super(message);
  }
}

export interface CellData {
  userEnteredValue?: { stringValue: string } | { numberValue: number } | { boolValue: boolean };
  userEnteredFormat?: {
    numberFormat?: { type: "DATE_TIME"; pattern: string };
    textFormat?: { bold: boolean };
  };
}
export interface TabProperties {
  sheetId: number;
  title: string;
  gridProperties?: { frozenRowCount: number };
}
/** Each entry is one Google "Request" object. */
export type SheetsRequest =
  | { addSheet: { properties: TabProperties } }
  | {
      updateCells: {
        start: { sheetId: number; rowIndex: number; columnIndex: number };
        rows: { values: CellData[] }[];
        fields: string;
      };
    }
  | { appendCells: { sheetId: number; rows: { values: CellData[] }[]; fields: string } }
  | {
      updateDimensionProperties: {
        range: { sheetId: number; dimension: "COLUMNS"; startIndex: number; endIndex: number };
        properties: { hiddenByUser: boolean };
        fields: "hiddenByUser";
      };
    };

function sortFailure(status: number, body: string): SheetsProblem {
  if (status === 401) return "sign_in";
  if (status === 429 || status >= 500 || status === 408) return "retry";
  if (status === 403 && /rate_?limit|quota/i.test(body)) return "retry";
  if (status === 403 && /SERVICE_DISABLED|accessNotConfigured/.test(body)) return "failed";
  if (status === 403 || status === 404) return "unavailable";
  return "failed";
}

export class SheetsApi {
  constructor(
    private token: string,
    private send: typeof fetch = (...args) => fetch(...args),
  ) {}

  private async call<T>(path: string, body?: unknown): Promise<T> {
    let response: Response;
    let text: string;
    try {
      response = await this.send(`${BASE}${path}`, {
        method: body === undefined ? "GET" : "POST",
        headers: {
          Authorization: `Bearer ${this.token}`,
          ...(body !== undefined && { "Content-Type": "application/json" }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      text = await response.text();
    } catch {
      throw new SheetsError("retry", "Google did not answer.");
    }
    if (!response.ok) {
      let message = `Google answered with error ${response.status}.`;
      try {
        message = (JSON.parse(text) as { error?: { message?: string } }).error?.message ?? message;
      } catch {
        // Not every error page is JSON.
      }
      throw new SheetsError(sortFailure(response.status, text), message);
    }
    return JSON.parse(text) as T;
  }

  async create(title: string, tabs: TabProperties[]): Promise<string> {
    const { spreadsheetId } = await this.call<{ spreadsheetId: string }>("?fields=spreadsheetId", {
      properties: { title },
      sheets: tabs.map((properties) => ({ properties })),
    });
    return spreadsheetId;
  }

  async tabs(id: string): Promise<TabProperties[]> {
    const fields = "sheets.properties(sheetId,title)";
    const { sheets } = await this.call<{ sheets: { properties: TabProperties }[] }>(
      `/${encodeURIComponent(id)}?fields=${encodeURIComponent(fields)}`,
    );
    return sheets.map(({ properties }) => ({ ...properties, sheetId: properties.sheetId ?? 0 }));
  }

  /** The first four columns of each tab, in the order asked. */
  async leadingColumns(id: string, titles: readonly string[]): Promise<string[][][]> {
    const query = new URLSearchParams({ majorDimension: "ROWS", fields: "valueRanges.values" });
    for (const title of titles) query.append("ranges", `'${title.replaceAll("'", "''")}'!A:D`);
    const { valueRanges } = await this.call<{ valueRanges?: { values?: string[][] }[] }>(
      `/${encodeURIComponent(id)}/values:batchGet?${query}`,
    );
    return titles.map((_, index) => valueRanges?.[index]?.values ?? []);
  }

  /** All of it or none of it: Google applies a batch as one change. */
  async change(id: string, requests: SheetsRequest[]): Promise<void> {
    await this.call(`/${encodeURIComponent(id)}:batchUpdate`, { requests });
  }
}
