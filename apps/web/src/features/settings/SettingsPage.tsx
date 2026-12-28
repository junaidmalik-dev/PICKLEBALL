import { useState, type ChangeEvent } from "react";
import { buildTables, TABLE_NAMES, toCsv, type TableName } from "@pickleball/match-state";
import { ImportError } from "@pickleball/storage";
import { download, fileDate } from "../../lib/files";
import { exportMatches, listMatches, speaker, storage, useSettings } from "../../lib/services";
import { useLoaded } from "../../lib/useLoaded";
import { GOOGLE_CLIENT_ID } from "../../sync/config";
import { Icon } from "../../ui/brand";
import { Button, buttonClass, Choice, Dialog, Page } from "../../ui/controls";

const VOICE_TEXT = {
  checking: "Looking for a voice on this phone…",
  ready: "",
  unavailable:
    "This phone has no English voice that works offline, so calls are shown on screen only.",
};

export function SettingsPage() {
  const { sound, voice, save } = useSettings();
  const { value: matches, reload } = useLoaded(listMatches);
  const [message, setMessage] = useState("");
  const [problem, setProblem] = useState("");
  const [confirming, setConfirming] = useState(false);
  const count = matches?.length ?? 0;

  /** Runs a task and reports a failure in words. */
  async function attempt(failure: string, task: () => Promise<string>) {
    setMessage("");
    setProblem("");
    try {
      setMessage(await task());
    } catch (error) {
      setProblem(error instanceof ImportError ? error.message : failure);
    }
  }
  const nothingSaved = "The file could not be made.";

  const saveAll = () =>
    attempt(nothingSaved, async () => {
      const file = await exportMatches();
      download(`pickleball-matches-${fileDate(file.exportedAt)}.json`, JSON.stringify(file), "application/json");
      return "File made. Check your downloads.";
    });
  const saveTable = (name: TableName) =>
    attempt(nothingSaved, async () => {
      const file = await exportMatches();
      const table = buildTables(file.matches.map((match) => match.events), file.players)[name];
      download(`pickleball-${name}-${fileDate(file.exportedAt)}.csv`, toCsv(table), "text/csv");
      return "File made. Check your downloads.";
    });
  const importFile = (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.target;
    const file = input.files?.[0];
    if (!file) return;
    void attempt("The file could not be imported. Nothing was changed.", async () => {
      const result = await storage.importFile(await file.text());
      await reload();
      const parts = [
        `${result.added} added`,
        result.extended && `${result.extended} brought up to date`,
        result.unchanged && `${result.unchanged} already here`,
        result.conflicting &&
          `${result.conflicting} skipped, because they differ from the copy on this phone`,
      ].filter(Boolean);
      return `Matches: ${parts.join(", ")}.`;
    }).finally(() => (input.value = ""));
  };

  return (
    <Page title="Settings" tab="#/settings">
      <section className="space-y-3 rounded-2xl bg-card p-4 [--choice:var(--color-black)]">
        <Choice
          legend="Spoken score"
          value={sound ? "on" : "off"}
          options={[
            { value: "on", label: "On" },
            { value: "off", label: "Off" },
          ]}
          onChange={(value) => void save("sound", value === "on")}
        />
        <p role="status">{VOICE_TEXT[voice]}</p>
        {sound && voice === "ready" && (
          <Button onClick={() => speaker.announce("zero, zero, two")}>Test the voice</Button>
        )}
      </section>

      <section className="space-y-3 rounded-2xl bg-card p-4 [--choice:var(--color-black)]">
        <h2 className="text-xl font-bold">Your matches</h2>
        <p>
          Matches are kept only on this phone ({count} saved). Browsers can clear a site's data, so
          save a copy of anything you want to keep.
        </p>
        <p role="status" className="font-semibold">
          {message}
        </p>
        <p role="alert" className="font-semibold text-alarm">
          {problem}
        </p>
        {count > 0 && (
          <>
            <Button look="primary" className="w-full" onClick={() => void saveAll()}>
              Save a copy of all matches
            </Button>
            <details className="group">
              <summary className="flex min-h-12 items-center justify-between text-lg font-semibold">
                Save as a spreadsheet (CSV)
                <Icon name="next" className="size-5 rotate-90 group-open:-rotate-90" />
              </summary>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {TABLE_NAMES.map((name) => (
                  <Button key={name} className="capitalize" onClick={() => void saveTable(name)}>
                    {name}
                  </Button>
                ))}
              </div>
            </details>
          </>
        )}
        {GOOGLE_CLIENT_ID && (
          <a href="/sync" className={`${buttonClass()} w-full`}>
            Copy to Google Sheets
          </a>
        )}
        <label className="block">
          <span className="text-lg font-semibold">Import a saved copy</span>
          <input
            type="file"
            accept="application/json,.json"
            onChange={importFile}
            className="mt-1 block min-h-12 w-full rounded-xl bg-raised p-2 file:mr-3 file:min-h-9 file:rounded-full file:border-0 file:bg-white file:px-4 file:font-semibold file:text-black"
          />
        </label>
        <Button look="danger" onClick={() => setConfirming(true)}>
          Delete everything
        </Button>
      </section>

      <section className="space-y-2 rounded-2xl bg-card p-4 [--choice:var(--color-black)]">
        <h2 className="text-xl font-bold">About</h2>
        <p>
          Free, with no account and no tracking. Nothing you enter leaves this phone unless you save a
          copy and share it{GOOGLE_CLIENT_ID && ", or copy your matches to Google Sheets"}.
        </p>
        <p>
          Scoring follows the 2027 USA Pickleball rulebook. This app is not made or approved by USA
          Pickleball.
        </p>
      </section>

      {confirming && (
        <Dialog title="Delete everything?" onClose={() => setConfirming(false)}>
          <p className="mb-4">
            All matches, videos, names and settings are removed from this phone. This cannot be undone.
          </p>
          <Button
            look="danger"
            className="w-full"
            onClick={() =>
              void attempt("Nothing was deleted. Please try again.", async () => {
                await storage.deleteEverything();
                await Promise.all([reload(), useSettings.getState().load()]);
                return "Everything was deleted.";
              }).finally(() => setConfirming(false))
            }
          >
            Delete everything
          </Button>
        </Dialog>
      )}
    </Page>
  );
}
