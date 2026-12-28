import { isAppleMobile, isInstalled, useInstall } from "../../lib/install";
import { link } from "../../lib/router";
import { listMatches, useSettings } from "../../lib/services";
import { useLoaded } from "../../lib/useLoaded";
import { Icon, Wordmark } from "../../ui/brand";
import { Button, buttonClass, Heading, TAB_PAGE, Tabs } from "../../ui/controls";
import { CourtView } from "../../ui/CourtView";
import { ScoreCard } from "../../ui/ScoreCard";
import { MatchList } from "../history/MatchList";

const RECENT = 3;

export function HomePage() {
  const { value: matches, failed } = useLoaded(listMatches);
  const unfinished = matches?.filter((match) => match.status === "in_progress") ?? [];
  const over = matches?.filter((match) => match.status !== "in_progress") ?? [];
  const anyFinished = over.some((match) => match.status === "finished");

  return (
    <div className={TAB_PAGE}>
      <main className="mx-auto w-full max-w-xl flex-1 space-y-6 px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-8 landscape:max-w-4xl">
        <Heading title="DinkIQ" className="text-3xl">
          <Wordmark />
        </Heading>

        <div className="space-y-6 landscape:grid landscape:grid-cols-2 landscape:items-start landscape:gap-6 landscape:space-y-0">
          <section className="relative isolate overflow-hidden rounded-2xl bg-black">
            <CourtView className="absolute inset-0 -z-10 size-full landscape:top-6" />
            <div
              className={`flex flex-col justify-between p-5 landscape:min-h-64 ${
                matches?.length ? "min-h-80" : "min-h-[max(20rem,58dvh)]"
              }`}
            >
              <div>
                <h2 className="text-3xl leading-tight font-bold tracking-tight landscape:text-2xl">
                  One phone. Every call.
                </h2>
                <p className="mt-1 max-w-72 leading-snug">
                  It keeps the score, the server and the side. You call the lines.
                </p>
              </div>
              <a href="#/new" className={`${buttonClass("primary")} min-h-15 text-xl shadow-lg shadow-black/40`}>
                New match
              </a>
            </div>
          </section>

          <div className="space-y-6">
            {failed && (
              <p role="alert" className="font-semibold text-alarm">
                This browser is not letting the app save matches. Leave private browsing, or try
                another browser.
              </p>
            )}
            {unfinished.map((match) => (
              <a
                key={match.id}
                href={link({ page: "live", matchId: match.id })}
                className="block rounded-2xl bg-card p-4 pt-3"
              >
                <span className="mb-1 flex items-center justify-between font-semibold text-go">
                  Resume match
                  <Icon name="next" className="size-5" />
                </span>
                <ScoreCard match={match} />
              </a>
            ))}
            {over.length > 0 && (
              <section aria-labelledby="recent">
                <div className="mb-1 flex items-center justify-between">
                  <h2 id="recent" className="text-xl font-bold tracking-tight">
                    Recent matches
                  </h2>
                  {over.length > RECENT && (
                    <a href="#/history" className="inline-flex min-h-12 items-center text-go">
                      See all
                    </a>
                  )}
                </div>
                <MatchList matches={over.slice(0, RECENT)} />
              </section>
            )}
            {anyFinished && <InstallHint />}
            <a href="/about" className="flex min-h-14 items-center justify-between rounded-2xl bg-card px-4 font-semibold">
              How it works
              <span className="text-muted">
                <Icon name="next" className="size-5" />
              </span>
            </a>
          </div>
        </div>
      </main>
      <Tabs current="#/" />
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
    <section aria-labelledby="install-title" className="space-y-3 rounded-2xl bg-card p-4">
      <h2 id="install-title" className="text-xl font-bold tracking-tight">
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
