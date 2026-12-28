import { useCallback, useEffect, useState } from "react";
import {
  GoogleSignIn,
  SheetsApi,
  SheetsError,
  SignInError,
  syncMatches,
  workbookUrl,
  type SyncProgress,
} from "@pickleball/google";
import { summarize } from "@pickleball/match-state";
import { Storage } from "@pickleball/storage";
import { useLoaded } from "../lib/useLoaded";
import { Button, buttonClass, Dialog, Page } from "../ui/controls";
import { GOOGLE_CLIENT_ID } from "./config";

const storage = new Storage(summarize);
const signIn = new GoogleSignIn(GOOGLE_CLIENT_ID);

const matchCount = (count: number) => `${count} ${count === 1 ? "match" : "matches"}`;
const SAFE = "Your matches are safe on this phone.";

function problemText(error: unknown): string {
  if (error instanceof SignInError) {
    switch (error.problem) {
      case "script":
        return `Google could not be reached. Check your internet and try again. ${SAFE}`;
      case "blocked":
        return "The browser blocked Google's sign-in window. Allow pop-ups for this site, then try again.";
      case "closed":
        return "The Google window was closed before you finished, so nothing was copied.";
      case "denied":
        return "Google did not get your permission, so nothing was copied. If Google shows a tick box for this app, tick it.";
      case "failed":
        return "Google could not sign you in. Please try again.";
    }
  }
  if (error instanceof SheetsError) {
    switch (error.problem) {
      case "sign_in":
        return `Your Google sign-in ran out. Sign in again to copy the rest. ${SAFE}`;
      case "retry":
        return navigator.onLine
          ? `Google is not answering. Try again later. ${SAFE}`
          : `There is no internet. Try again when you are back online. ${SAFE}`;
      case "unavailable":
        return "This Google account cannot open your sheet. You may have used a different account before, or the sheet was deleted.";
      case "failed":
        return `Google refused the copy: ${error.message}`;
    }
  }
  return `Something went wrong on this phone, and the copy did not finish. ${SAFE}`;
}

function progressText({ done, total, waiting }: SyncProgress): string {
  if (waiting) return "Google is busy. Trying again shortly…";
  return `Copying ${matchCount(total)}… ${done} done.`;
}

export function SyncPage() {
  const load = useCallback(async () => {
    const [pending, matches, workbook] = await Promise.all([
      storage.listUnsynced(),
      storage.listMatches(),
      storage.loadWorkbook(),
    ]);
    const over = matches.filter((match) => match.status !== "in_progress").length;
    return { pending: pending.length, over, workbook };
  }, []);
  const { value, failed, reload } = useLoaded(load);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [problem, setProblem] = useState("");
  const [lostSheet, setLostSheet] = useState(false);
  const [confirming, setConfirming] = useState<"disconnect" | "new" | null>(null);

  const loadGoogle = useCallback(
    () =>
      signIn.load().then(
        () => {
          setReady(true);
          setProblem("");
        },
        (error: unknown) => setProblem(problemText(error)),
      ),
    [],
  );
  useEffect(() => {
    if (!GOOGLE_CLIENT_ID) return;
    void loadGoogle();
    const retry = () => void loadGoogle();
    addEventListener("online", retry);
    return () => removeEventListener("online", retry);
  }, [loadGoogle]);

  async function sync() {
    setProblem("");
    setMessage("");
    setLostSheet(false);
    setBusy(true);
    try {
      // First, while the tap still counts, so that the browser allows the pop-up.
      const token = signIn.token ?? (await signIn.request());
      const run = async () =>
        syncMatches({
          api: new SheetsApi(token),
          store: storage,
          online: () => navigator.onLine,
          onProgress: (progress) => setMessage(progressText(progress)),
        });
      // One tab at a time, or two could add the same rows.
      const { synced, duplicates } = await (navigator.locks
        ? navigator.locks.request("google-sync", run)
        : run());
      setMessage(
        `Done. ${matchCount(synced)} copied.` +
          (duplicates
            ? ` Your sheet repeats ${duplicates} of these rows. Only the first of each is kept up to date.`
            : ""),
      );
    } catch (error) {
      setMessage("");
      setProblem(problemText(error));
      if (error instanceof SheetsError && error.problem === "sign_in") signIn.forget();
      if (error instanceof SheetsError && error.problem === "unavailable") {
        signIn.forget();
        setLostSheet(true);
      }
    } finally {
      setBusy(false);
      await reload();
    }
  }

  async function disconnect() {
    setConfirming(null);
    setProblem("");
    try {
      await storage.forgetWorkbook();
      const withdrawn = await signIn.revoke();
      setLostSheet(false);
      setMessage(
        withdrawn
          ? "Disconnected. The app can no longer reach your Google account."
          : "This phone has forgotten your sheet. To also withdraw the app's permission, remove DinkIQ in your Google Account (it may still be listed as Pickleball AI), under third-party connections.",
      );
    } catch {
      setProblem("This phone could not forget the sheet. Please try again.");
    }
    await reload();
  }

  async function startNewSheet() {
    setConfirming(null);
    try {
      await storage.forgetWorkbook();
      setLostSheet(false);
      setProblem("");
      setMessage("The next copy makes a new sheet with all your finished matches.");
    } catch {
      setProblem("This phone could not forget the old sheet. Please try again.");
    }
    await reload();
  }

  if (!GOOGLE_CLIENT_ID) {
    return (
      <Page title="Google Sheets" back={{ href: "/", label: "Home" }}>
        <p>Copying to Google Sheets is not available in this version of the app.</p>
      </Page>
    );
  }

  const pending = value?.pending ?? 0;
  const workbook = value?.workbook ?? null;
  return (
    <Page title="Google Sheets" back={{ href: "/", label: "Home" }}>
      <section className="space-y-3">
        <p>
          Copy your finished matches to a spreadsheet in your own Google Drive. This is optional, and
          scoring works without it.
        </p>
        <p>
          The copy holds player names, scores, corrections and statistics. Videos are never sent. The
          app can open only the sheet it makes, not your other files.
        </p>
      </section>

      <section className="space-y-3" aria-label="Copy">
        <p className="text-xl font-semibold">
          {failed && "Your matches could not be read, so nothing can be copied."}
          {value &&
            (value.over === 0
              ? "Finish a match first. There is nothing to copy yet."
              : pending === 0
                ? "All your finished matches are in your sheet."
                : `${matchCount(pending)} to copy.`)}
        </p>
        <p role="status" className="font-semibold">
          {message}
        </p>
        <p role="alert" className="font-semibold text-alarm">
          {problem}
        </p>
        {pending > 0 &&
          (ready ? (
            <Button look="primary" className="w-full" disabled={busy} onClick={() => void sync()}>
              {busy ? "Copying…" : "Copy to Google Sheets"}
            </Button>
          ) : (
            problem && (
              <Button look="primary" className="w-full" onClick={() => void loadGoogle()}>
                Try again
              </Button>
            )
          ))}
        {lostSheet && (
          <Button className="w-full" disabled={busy} onClick={() => setConfirming("new")}>
            Start a new sheet
          </Button>
        )}
        {workbook && (
          <a
            href={workbookUrl(workbook)}
            target="_blank"
            rel="noreferrer"
            className={`${buttonClass()} w-full`}
          >
            Open your sheet
          </a>
        )}
      </section>

      {workbook && (
        <section className="space-y-3">
          <h2 className="text-xl font-bold">Good to know</h2>
          <p>
            The app never reads changes back from the sheet. Deleting a match on this phone does not
            remove it from the sheet.
          </p>
          <Button look="danger" disabled={busy} onClick={() => setConfirming("disconnect")}>
            Disconnect Google
          </Button>
        </section>
      )}

      {confirming === "disconnect" && (
        <Dialog title="Disconnect Google?" onClose={() => setConfirming(null)}>
          <p className="mb-4">
            Your sheet stays in your Google Drive, and your matches stay on this phone. If you connect
            again, the app makes a new sheet.
          </p>
          <Button look="danger" className="w-full" onClick={() => void disconnect()}>
            Disconnect
          </Button>
        </Dialog>
      )}
      {confirming === "new" && (
        <Dialog title="Start a new sheet?" onClose={() => setConfirming(null)}>
          <p className="mb-4">
            The app stops using the old sheet and copies every finished match to a new one. If you only
            picked the wrong Google account, close this and copy again with the right one.
          </p>
          <Button look="primary" className="w-full" onClick={() => void startNewSheet()}>
            Start a new sheet
          </Button>
        </Dialog>
      )}
    </Page>
  );
}
