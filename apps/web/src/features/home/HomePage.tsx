import { teamLabel } from "@pickleball/match-state";
import { isAppleMobile, isInstalled, useInstall } from "../../lib/install";
import { link } from "../../lib/router";
import { listMatches, useSettings } from "../../lib/services";
import { scoresText } from "../../lib/text";
import { useLoaded } from "../../lib/useLoaded";
import { Icon, Wordmark } from "../../ui/brand";
import { Button, Heading } from "../../ui/controls";

const PAGES = [
  { href: "#/history", label: "Match history" },
  { href: "#/settings", label: "Settings" },
  { href: "/about", label: "How it works" },
];

export function HomePage() {
  const { value: matches, failed } = useLoaded(listMatches);
  const unfinished = matches?.filter((match) => match.status === "in_progress") ?? [];
  const anyFinished = matches?.some((match) => match.status === "finished") ?? false;

  return (
    <div className="flex min-h-dvh flex-col landscape:flex-row">
      <header className="on-dark flex flex-1 flex-col bg-court text-white landscape:min-h-dvh">
        <div className="relative isolate flex-1 overflow-hidden border-b-4 border-white px-5 pt-[max(1.5rem,env(safe-area-inset-top))] pb-6 landscape:pl-[max(1.25rem,env(safe-area-inset-left))]">
          <CourtLines />
          <Heading title="The Dink IQ" className="text-[min(19vw,13dvh)] landscape:text-[min(9vw,20dvh)]">
            <Wordmark />
          </Heading>
        </div>
        <div className="px-5 py-4 landscape:pl-[max(1.25rem,env(safe-area-inset-left))]">
          <p className="display text-2xl">One phone. Every call.</p>
          <p className="mt-1 text-lg leading-snug">
            It keeps the score, the server and the side. You call the lines.
          </p>
        </div>
      </header>

      <main className="safe-area flex flex-col landscape:min-h-dvh landscape:w-1/2 landscape:justify-center">
        <div className="space-y-3 px-3 pt-3">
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
              className="flex min-h-20 items-center justify-between gap-4 bg-ball px-4 py-3"
            >
              <span className="min-w-0">
                <span className="display block text-xl">Resume</span>
                <span className="block break-words">
                  {teamLabel(match.config, "a")} v {teamLabel(match.config, "b")}
                </span>
              </span>
              <span className="figures shrink-0 text-4xl">{scoresText(match)}</span>
            </a>
          ))}
          <a
            href="#/new"
            className="display flex min-h-20 items-center justify-between bg-ink px-4 text-2xl text-white"
          >
            New match
            <Icon name="next" className="size-7" />
          </a>
        </div>
        <nav aria-label="More pages" className="px-3 py-2">
          <ul className="divide-y divide-line/40">
            {PAGES.map(({ href, label }) => (
              <li key={href}>
                <a href={href} className="flex min-h-14 items-center justify-between px-4 text-lg font-semibold">
                  {label}
                  <Icon name="next" className="size-5" />
                </a>
              </li>
            ))}
          </ul>
        </nav>
        {anyFinished && <InstallHint />}
      </main>
    </div>
  );
}

/** A corner of a court, seen from above: the kitchen between its two lines. */
const CourtLines = () => (
  <svg
    viewBox="0 0 400 400"
    preserveAspectRatio="xMaxYMax slice"
    aria-hidden="true"
    className="absolute inset-0 -z-10 size-full"
  >
    <g transform="translate(48) rotate(-24 400 400)">
      <path d="M300-200h140v900H300z" fill="var(--color-kitchen)" />
      <path d="M300-200v900M440-200v900" stroke="#fff" strokeWidth="5" />
    </g>
  </svg>
);

/** Installed apps are far less likely to have their matches cleared by the browser. */
function InstallHint() {
  const { installHintDismissed, save } = useSettings();
  const prompt = useInstall((state) => state.prompt);
  const apple = isAppleMobile();
  if (installHintDismissed || isInstalled() || (!prompt && !apple)) return null;
  return (
    <section aria-labelledby="install-title" className="mx-3 mb-4 space-y-3 bg-wash p-4">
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
