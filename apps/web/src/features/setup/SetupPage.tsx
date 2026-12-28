import { useCallback, useEffect, useState } from "react";
import { fold } from "@pickleball/match-state";
import { TEAM_IDS, type MatchFormat, type TeamId } from "@pickleball/types";
import { go } from "../../lib/router";
import { speaker, storage } from "../../lib/services";
import { formatText } from "../../lib/text";
import { useLoaded } from "../../lib/useLoaded";
import { Icon } from "../../ui/brand";
import { Button, Choice, Page } from "../../ui/controls";
import { CourtNames } from "./CourtNames";
import { DEFAULT_SETUP, setupLike, setupProblem, startMatch, teamName, type Setup } from "./newMatch";

/** With a match id, starts from that match's players and rules. */
export function SetupPage({ matchId }: { matchId?: string }) {
  const load = useCallback(async () => {
    if (!matchId) return DEFAULT_SETUP;
    const [events, players] = await Promise.all([storage.loadLog(matchId), storage.listPlayers()]);
    return events.length ? setupLike(fold(events).state.config, players) : DEFAULT_SETUP;
  }, [matchId]);
  const { value, failed } = useLoaded(load);
  if (!value && !failed) return <p className="p-6 text-xl">Loading…</p>;
  return <SetupForm initial={value ?? DEFAULT_SETUP} />;
}

function SetupForm({ initial }: { initial: Setup }) {
  const [setup, setSetup] = useState(initial);
  const [knownNames, setKnownNames] = useState<string[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const { format } = setup;

  useEffect(() => {
    storage
      .listPlayers()
      .then((players) => setKnownNames(players.map((player) => player.name).filter(Boolean).sort()))
      .catch(() => {});
  }, []);

  const setFormat = (changes: Partial<MatchFormat>) =>
    setSetup({ ...setup, format: { ...format, ...changes } });
  const setName = (team: TeamId, index: 0 | 1, name: string) => {
    const pair: [string, string] = [...setup.names[team]];
    pair[index] = name;
    setSetup({ ...setup, names: { ...setup.names, [team]: pair } });
  };

  async function start() {
    speaker.unlock();
    const found = setupProblem(setup);
    setProblem(found);
    if (found || starting) return;
    setStarting(true);
    try {
      const matchId = await startMatch(setup, storage);
      // Asks the browser not to clear match history when space runs low.
      void navigator.storage?.persist?.().catch(() => false);
      go({ page: "live", matchId }, { replace: true });
    } catch {
      setStarting(false);
      setProblem(
        "The match could not be saved on this phone. Free some space, or leave private browsing, and try again.",
      );
    }
  }

  return (
    <Page title="New match">
      <Choice
        legend="Players"
        value={format.play}
        options={[
          { value: "doubles", label: "Doubles" },
          { value: "singles", label: "Singles" },
        ]}
        onChange={(play) => setFormat({ play })}
      />
      <Choice
        legend="Who serves first?"
        value={setup.servingTeam}
        options={TEAM_IDS.map((team) => ({ value: team, label: teamName(setup, team) }))}
        onChange={(servingTeam) => setSetup({ ...setup, servingTeam })}
      />

      <section aria-labelledby="names-title" className="space-y-2">
        <h2 id="names-title" className="font-semibold">
          Names (optional)
        </h2>
        <CourtNames setup={setup} knownNames={knownNames} onName={setName} />
        <p className="text-muted">The ball marks who serves first.</p>
      </section>

      <details className="group rounded-2xl bg-card px-4 py-2 [--choice:var(--color-black)]">
        <summary className="flex min-h-12 items-center justify-between gap-3 leading-snug">
          <span>
            <span className="font-semibold">Match rules: </span>
            {formatText(format)}
          </span>
          <Icon name="next" className="size-5 rotate-90 group-open:-rotate-90" />
        </summary>
        <div className="mt-3 space-y-5 pb-3">
          <Choice
            legend="Scoring"
            value={format.scoring}
            options={[
              { value: "side_out", label: "Side-out" },
              { value: "rally", label: "Rally" },
            ]}
            onChange={(scoring) => setFormat({ scoring })}
          />
          <p>
            {format.scoring === "side_out"
              ? "Only the serving team can score."
              : "Every rally scores a point. The rulebook lists this as provisional."}
          </p>
          <Choice
            legend="Points to win"
            value={format.pointsToWin}
            options={[7, 11, 15, 21].map((value) => ({ value, label: String(value) }))}
            onChange={(pointsToWin) => setFormat({ pointsToWin })}
          />
          <Choice
            legend="Win by"
            value={format.winBy}
            options={[
              { value: 1, label: "1 point" },
              { value: 2, label: "2 points" },
            ]}
            onChange={(winBy) => setFormat({ winBy: winBy as 1 | 2 })}
          />
          <Choice
            legend="Games"
            value={format.bestOf}
            options={[
              { value: 1, label: "One" },
              { value: 3, label: "Best of 3" },
              { value: 5, label: "Best of 5" },
            ]}
            onChange={(bestOf) => setFormat({ bestOf: bestOf as 1 | 3 | 5 })}
          />
        </div>
      </details>

      <div className="sticky bottom-0 space-y-2 bg-black py-3">
        <p role="alert" className="font-semibold text-alarm">
          {problem}
        </p>
        <Button look="primary" className="min-h-15 w-full text-xl" onClick={() => void start()}>
          Start match
        </Button>
      </div>
    </Page>
  );
}
