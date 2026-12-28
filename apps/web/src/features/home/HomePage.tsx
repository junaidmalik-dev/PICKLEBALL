import { teamLabel } from "@pickleball/match-state";
import { isAppleMobile, isInstalled, useInstall } from "../../lib/install";
import { link } from "../../lib/router";
import { listMatches, useSettings } from "../../lib/services";
import { scoresText } from "../../lib/text";
import { useLoaded } from "../../lib/useLoaded";
import { Button, buttonClass, Heading } from "../../ui/controls";

export function HomePage() {
  const { value: matches, failed } = useLoaded(listMatches);
  const unfinished = matches?.filter((match) => match.status === "in_progress") ?? [];
  const anyFinished = matches?.some((match) => match.status === "finished") ?? false;

  return (
    <div className="safe-area">
      <main className="mx-auto flex max-w-xl flex-col gap-5 px-2 py-6">
        <Heading className="font-score text-6xl leading-none font-bold">Pickleball AI</Heading>
        <p className="text-xl">Always know the score, who serves, and from which side.</p>

        {failed && (
          <p role="alert" className="font-semibold text-alarm">
            This browser is not letting the app save matches. Leave private browsing, or try another
            browser.
          </p>
        )}
        {unfinished.map((match) => (
          <a
            key={match.id}
            href={link({ page: "live", matchId: match.id })}
            className="flex items-center justify-between gap-4 rounded-xl bg-ball p-4"
          >
            <span className="min-w-0">
              <span className="block text-2xl font-bold">Resume</span>
              <span className="block break-words">
                {teamLabel(match.config, "a")} v {teamLabel(match.config, "b")}
              </span>
            </span>
            <span className="shrink-0 font-score text-4xl font-bold">{scoresText(match)}</span>
          </a>
        ))}
        <a href="#/new" className={`${buttonClass("primary")} min-h-20 text-2xl`}>
          New match
        </a>
        <nav aria-label="More pages" className="grid grid-cols-2 gap-3">
          <a href="#/history" className={buttonClass()}>
            Match history
          </a>
          <a href="#/settings" className={buttonClass()}>
            Settings and data
          </a>
          <a href="/about" className={`${buttonClass()} col-span-2`}>
            What this app does
          </a>
        </nav>
        {anyFinished && <InstallHint />}
      </main>
    </div>
  );
}

/** Installed apps are far less likely to have their matches cleared by the browser. */
function InstallHint() {
  const { installHintDismissed, save } = useSettings();
  const prompt = useInstall((state) => state.prompt);
  const apple = isAppleMobile();
  if (installHintDismissed || isInstalled() || (!prompt && !apple)) return null;
  return (
    <section aria-labelledby="install-title" className="space-y-3 rounded-lg border-2 border-line bg-white p-4">
      <h2 id="install-title" className="text-xl font-bold">
        Add this app to your home screen
      </h2>
      <p>It opens like any other app, and your phone is less likely to clear your matches.</p>
      {apple && <p>In Safari, tap Share, then “Add to Home Screen”.</p>}
      <div className="flex flex-wrap gap-3">
        {prompt && (
          <Button look="primary" onClick={() => void prompt.prompt()}>
            Add to home screen
          </Button>
        )}
        <Button onClick={() => void save("installHintDismissed", true)}>No thanks</Button>
      </div>
    </section>
  );
}
