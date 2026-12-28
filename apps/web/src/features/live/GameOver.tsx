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
import type { MatchStore } from "./matchStore";

function Result({ state }: { state: MatchState }) {
  const { config, games } = state;
  return (
    <>
      <h2 className="display text-4xl break-words">{outcomeText(state)}</h2>
      {games.length > 0 && (
        <table className="w-full max-w-md text-left">
          {games.length > 1 && (
            <thead>
              <tr>
                <td />
                {games.map(({ gameNumber }) => (
                  <th key={gameNumber} scope="col" className="px-2 text-right text-sm font-semibold">
                    Game {gameNumber}
                  </th>
                ))}
              </tr>
            </thead>
          )}
          <tbody>
            {TEAM_IDS.map((team) => (
              <tr key={team} className="border-t-2 border-current">
                <th scope="row" className="py-1 pr-2 text-xl font-semibold break-words">
                  {teamLabel(config, team)}
                </th>
                {games.map(({ gameNumber, points, winner }) => (
                  <td
                    key={gameNumber}
                    className={`figures px-2 text-right text-5xl leading-none ${winner === team ? "" : "font-normal"}`}
                  >
                    {points[team]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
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
    <main className="-m-2 flex flex-1 flex-col justify-center gap-6 bg-ball p-6 text-ink landscape:flex-row landscape:items-center landscape:justify-around">
      <div className="min-w-0 flex-1 space-y-5 max-landscape:flex-none">
        <Result state={state} />
        {phase === "closed" && state.score && (
          <p className="text-lg">
            Stopped at {state.score.points.a}–{state.score.points.b}
          </p>
        )}
      </div>
      <div className="grid grid-cols-2 gap-3 landscape:w-72">
        <a
          href={link({ page: "new", matchId: state.matchId })}
          className="display col-span-2 flex min-h-20 items-center justify-center bg-ink px-4 text-center text-2xl text-white"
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
    <main className="mx-auto w-full max-w-xl flex-1 space-y-4 bg-paper p-4 text-ink">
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
