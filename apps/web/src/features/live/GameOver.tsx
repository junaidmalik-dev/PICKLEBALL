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
import { link } from "../../lib/router";
import { outcomeText } from "../../lib/text";
import { Button, buttonClass, Choice } from "../../ui/controls";
import { ScoreCard } from "../../ui/ScoreCard";
import type { MatchStore } from "./matchStore";

function Result({ state }: { state: MatchState }) {
  return (
    <div className="space-y-4">
      <h2 className="text-3xl leading-tight font-bold tracking-tight break-words">{outcomeText(state)}</h2>
      <div className="rounded-2xl bg-card px-4 py-1.5">
        <ScoreCard
          match={{ ...state, points: state.score?.points ?? null }}
        />
      </div>
    </div>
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
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center gap-6 px-2 landscape:max-w-4xl landscape:flex-row landscape:items-center">
      <div className="min-w-0 landscape:flex-1">
        <Result state={state} />
        {phase === "closed" && state.score && (
          <p className="mt-3 text-lg">
            Stopped at {state.score.points.a}–{state.score.points.b}
          </p>
        )}
      </div>
      <div className="grid grid-cols-2 gap-3 landscape:w-72">
        <a
          href={link({ page: "new", matchId: state.matchId })}
          className={`${buttonClass("primary")} col-span-2 min-h-16 text-xl`}
        >
          Play again
        </a>
        <a href={`#/match/${state.matchId}`} className={`${buttonClass()} min-h-16`}>
          Match details
        </a>
        <UndoButton match={match} />
        <a href="#/" className={`${buttonClass()} col-span-2 min-h-16`}>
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
    <main className="mx-auto w-full max-w-xl flex-1 space-y-5 p-2">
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
      <a href="#/" className="inline-flex min-h-12 items-center text-go">
        Leave and finish later
      </a>
    </main>
  );
}
