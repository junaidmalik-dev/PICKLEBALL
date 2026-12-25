import { useState } from "react";
import { playerLabel, teamLabel, type MatchState, type Names } from "@pickleball/match-state";
import { playerOn, scoreProblem } from "@pickleball/scoring-engine";
import { TEAM_IDS, type ScoreState, type TeamId } from "@pickleball/types";
import { Button, Choice } from "../../ui/controls";

/** Asks who stands on the right now, which people can see, not at an even score. */
export function CorrectScore({
  state,
  names,
  onSave,
}: {
  state: MatchState;
  names: Names;
  onSave: (next: ScoreState) => void;
}) {
  const { config } = state;
  const score = state.score!;
  const { format, teams } = config;
  const doubles = format.play === "doubles";
  const [points, setPoints] = useState(score.points);
  const [servingTeam, setServingTeam] = useState(score.servingTeam);
  const [serverId, setServerId] = useState(score.serverId);
  const [serverNumber, setServerNumber] = useState(score.serverNumber);
  const [onRight, setOnRight] = useState<Record<TeamId, string>>(() => ({
    a: playerOn(config, score, "a", "right") ?? teams.a.playerIds[0]!,
    b: playerOn(config, score, "b", "right") ?? teams.b.playerIds[0]!,
  }));

  const evenRight = (team: TeamId): string =>
    !doubles || points[team] % 2 === 0
      ? onRight[team]
      : teams[team].playerIds.find((id) => id !== onRight[team])!;
  const next: ScoreState = {
    ...score,
    points,
    servingTeam,
    serverId,
    serverNumber,
    evenRightPlayer: { a: evenRight("a"), b: evenRight("b") },
  };
  const problem = scoreProblem(config, next);
  const players = (team: TeamId) =>
    teams[team].playerIds.map((id) => ({ value: id, label: playerLabel(config, names, id) }));
  const change = (team: TeamId, by: number) =>
    setPoints({ ...points, [team]: Math.min(99, Math.max(0, points[team] + by)) });

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3">
        {TEAM_IDS.map((team) => {
          const label = teamLabel(config, team);
          return (
            <div key={team} role="group" aria-label={`Points, ${label}`}>
              <p className="mb-1 truncate text-lg font-semibold">{label}</p>
              <div className="flex items-center justify-between rounded-lg border-2 border-line bg-white">
                <button type="button" className="size-14 text-3xl" onClick={() => change(team, -1)}>
                  <span aria-hidden="true">−</span>
                  <span className="sr-only">One fewer for {label}</span>
                </button>
                <output className="font-score text-4xl font-bold">{points[team]}</output>
                <button type="button" className="size-14 text-3xl" onClick={() => change(team, 1)}>
                  <span aria-hidden="true">+</span>
                  <span className="sr-only">One more for {label}</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>
      <Choice
        legend="Serving team"
        value={servingTeam}
        options={TEAM_IDS.map((team) => ({ value: team, label: teamLabel(config, team) }))}
        onChange={(team) => {
          setServingTeam(team);
          setServerId(doubles ? onRight[team] : teams[team].playerIds[0]!);
        }}
      />
      {doubles && (
        <>
          <Choice legend="Server" value={serverId} options={players(servingTeam)} onChange={setServerId} />
          {serverNumber !== null && (
            <Choice
              legend="First or second server"
              value={serverNumber}
              options={[
                { value: 1, label: "First (1)" },
                { value: 2, label: "Second (2)" },
              ]}
              onChange={(value) => setServerNumber(value as 1 | 2)}
            />
          )}
          {TEAM_IDS.map((team) => (
            <Choice
              key={team}
              legend={`On the right now, ${teamLabel(config, team)}`}
              value={onRight[team]}
              options={players(team)}
              onChange={(id) => setOnRight({ ...onRight, [team]: id })}
            />
          ))}
        </>
      )}
      <p role="alert" className="font-semibold text-alarm">
        {problem}
      </p>
      <Button
        look="primary"
        className="min-h-16 w-full aria-disabled:opacity-60"
        aria-disabled={problem !== null}
        onClick={() => problem === null && onSave(next)}
      >
        Save correction
      </Button>
    </div>
  );
}
