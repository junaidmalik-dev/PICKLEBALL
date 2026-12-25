import { useState } from "react";
import {
  gamesWon,
  nextGameDefaults,
  playerLabel,
  teamLabel,
  type MatchState,
  type Names,
} from "@pickleball/match-state";
import { TEAM_IDS } from "@pickleball/types";
import { speaker } from "../../lib/services";
import { outcomeText } from "../../lib/text";
import { Button, buttonClass, Choice } from "../../ui/controls";
import type { MatchStore } from "./matchStore";

function Result({ state }: { state: MatchState }) {
  return (
    <>
      <h2 className="text-3xl font-bold">{outcomeText(state)}</h2>
      <ul className="space-y-1 text-xl">
        {state.games.map(({ gameNumber, points }) => (
          <li key={gameNumber}>
            {state.config.format.bestOf > 1 && `Game ${gameNumber}: `}
            {teamLabel(state.config, "a")} {points.a}, {teamLabel(state.config, "b")} {points.b}
          </li>
        ))}
      </ul>
    </>
  );
}

const UndoButton = ({ match }: { match: MatchStore }) => (
  <Button className="min-h-16" onClick={() => void match.run({ type: "undo" })}>
    Undo
  </Button>
);

export function GameOver({ match, state }: { match: MatchStore; state: MatchState }) {
  const { phase } = state;
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-5 text-center">
      <Result state={state} />
      {phase === "closed" && state.score && (
        <p>
          Stopped at {state.score.points.a}–{state.score.points.b}
        </p>
      )}
      <div className="flex flex-wrap justify-center gap-3">
        <a href={`#/match/${state.matchId}`} className={`${buttonClass()} min-h-16 px-8`}>
          Match details
        </a>
        <UndoButton match={match} />
        <a href="#/" className={`${buttonClass()} min-h-16 px-8`}>
          Home
        </a>
      </div>
    </main>
  );
}

export function NextGame({
  match,
  state,
  names,
}: {
  match: MatchStore;
  state: MatchState;
  names: Names;
}) {
  const [start, setStart] = useState(() => nextGameDefaults(state));
  const { config } = state;
  const last = state.games.at(-1)!;
  const won = gamesWon(state.games);

  return (
    <main className="mx-auto w-full max-w-xl flex-1 space-y-4 rounded-xl bg-paper p-4 text-ink">
      <Result state={state} />
      <p className="text-lg">
        Games: {won.a}–{won.b}. Change ends before the next game.
      </p>
      <Choice
        legend="Who serves first?"
        value={start.servingTeam}
        options={TEAM_IDS.map((team) => ({ value: team, label: teamLabel(config, team) }))}
        onChange={(servingTeam) => setStart({ ...start, servingTeam })}
      />
      {config.format.play === "doubles" &&
        TEAM_IDS.map((team) => (
          <Choice
            key={team}
            legend={`${teamLabel(config, team)}: who starts on the right?`}
            value={start.evenRightPlayer[team]}
            options={config.teams[team].playerIds.map((id) => ({
              value: id,
              label: playerLabel(config, names, id),
            }))}
            onChange={(id) =>
              setStart({ ...start, evenRightPlayer: { ...start.evenRightPlayer, [team]: id } })
            }
          />
        ))}
      <div className="flex flex-wrap gap-3">
        <Button
          look="primary"
          className="min-h-16 flex-1"
          onClick={() => {
            speaker.unlock();
            void match.run({ type: "start_game", start });
          }}
        >
          Start game {last.gameNumber + 1}
        </Button>
        <UndoButton match={match} />
      </div>
      <a href="#/" className="inline-flex min-h-12 items-center underline">
        Leave and finish later
      </a>
    </main>
  );
}
