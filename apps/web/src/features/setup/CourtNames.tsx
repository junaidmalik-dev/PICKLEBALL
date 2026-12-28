import { useId } from "react";
import { MAX_NAME_LENGTH, TEAM_IDS, type TeamId } from "@pickleball/types";
import { Ball } from "../../ui/brand";
import type { Setup } from "./newMatch";

/**
 * The court from above, with a name box where each player starts. The teams face each other, so
 * one team's right-hand box is diagonally opposite the other's, as it is for a serve.
 */
export function CourtNames({
  setup,
  knownNames,
  onName,
}: {
  setup: Setup;
  knownNames: readonly string[];
  onName: (team: TeamId, index: 0 | 1, name: string) => void;
}) {
  const listId = useId();
  const doubles = setup.format.play === "doubles";
  return (
    <div className="grid grid-cols-2 rounded-2xl bg-card p-3">
      {TEAM_IDS.map((team, teamIndex) => {
        const boxes = !doubles ? ([0] as const) : team === "a" ? ([1, 0] as const) : ([0, 1] as const);
        return (
          <fieldset
            key={team}
            className={`min-w-0 border-y-2 border-white/60 ${
              team === "a" ? "border-r border-l-2" : "border-r-2 border-l"
            }`}
          >
            <legend className="sr-only">Team {teamIndex + 1}</legend>
            <p aria-hidden="true" className={`border-b-2 border-white/60 px-3 py-1.5 font-semibold ${team === "a" ? "text-bar-a" : "text-bar-b"}`}>
              Team {teamIndex + 1}
            </p>
            <div className="divide-y-2 divide-white/60">
              {boxes.map((index) => (
                <div key={index} className="px-3 pt-1.5 pb-3">
                  <label className="block">
                    <span className="flex items-center gap-1.5 text-sm text-muted">
                      {!doubles ? "Player" : index === 0 ? "Right side" : "Left side"}
                      {index === 0 && setup.servingTeam === team && <Ball className="size-5" />}
                    </span>
                    <input
                      className="mt-1 block min-h-12 w-full rounded-lg bg-raised px-3 text-lg placeholder:text-muted"
                      placeholder="Name"
                      value={setup.names[team][index]}
                      maxLength={MAX_NAME_LENGTH}
                      list={listId}
                      autoComplete="off"
                      autoCapitalize="words"
                      spellCheck={false}
                      onChange={(event) => onName(team, index, event.target.value)}
                    />
                  </label>
                </div>
              ))}
            </div>
          </fieldset>
        );
      })}
      <datalist id={listId}>
        {knownNames.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>
    </div>
  );
}
