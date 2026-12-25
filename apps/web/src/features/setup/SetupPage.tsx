import { useEffect, useId, useState } from "react";
import { MAX_NAME_LENGTH, TEAM_IDS, type MatchFormat, type TeamId } from "@pickleball/types";
import { go } from "../../lib/router";
import { speaker, storage } from "../../lib/services";
import { formatText } from "../../lib/text";
import { Button, Choice, Page } from "../../ui/controls";
import { DEFAULT_SETUP, setupProblem, startMatch, teamName } from "./newMatch";

export function SetupPage() {
  const [setup, setSetup] = useState(DEFAULT_SETUP);
  const [knownNames, setKnownNames] = useState<string[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const listId = useId();
  const { format } = setup;
  const doubles = format.play === "doubles";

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

      <section aria-labelledby="names-title" className="space-y-3">
        <div>
          <h2 id="names-title" className="text-xl font-bold">
            Names (optional)
          </h2>
          {doubles && <p>The first player in each team starts on the right, and serves first.</p>}
        </div>
        {TEAM_IDS.map((team, teamIndex) => (
          <fieldset key={team} className="rounded-lg border-2 border-line p-3">
            <legend className="px-1 font-semibold">Team {teamIndex + 1}</legend>
            <div className={doubles ? "grid gap-3 sm:grid-cols-2" : ""}>
              {(doubles ? ([0, 1] as const) : ([0] as const)).map((index) => (
                <label key={index} className="block">
                  <span>{doubles ? (index === 0 ? "Starts on the right" : "Starts on the left") : "Player"}</span>
                  <input
                    className="mt-1 block min-h-12 w-full rounded-lg border-2 border-line bg-white px-3 text-lg"
                    value={setup.names[team][index]}
                    maxLength={MAX_NAME_LENGTH}
                    list={listId}
                    autoComplete="off"
                    autoCapitalize="words"
                    spellCheck={false}
                    onChange={(event) => setName(team, index, event.target.value)}
                  />
                </label>
              ))}
            </div>
          </fieldset>
        ))}
        <datalist id={listId}>
          {knownNames.map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>
      </section>

      <details className="rounded-lg border-2 border-line bg-white p-3">
        <summary className="min-h-12 content-center text-lg">
          <span className="font-semibold">Match rules: </span>
          {formatText(format)}
        </summary>
        <div className="mt-3 space-y-5">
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

      <div className="sticky bottom-0 space-y-2 bg-paper py-3">
        <p role="alert" className="font-semibold text-alarm">
          {problem}
        </p>
        <Button look="primary" className="min-h-16 w-full text-xl" onClick={() => void start()}>
          Start match
        </Button>
      </div>
    </Page>
  );
}
