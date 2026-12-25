import { useState, type ReactNode } from "react";
import { teamLabel, type Command, type FoldedMatch, type Names } from "@pickleball/match-state";
import { timeoutsPerGame } from "@pickleball/scoring-engine";
import { TEAM_IDS } from "@pickleball/types";
import { useSettings } from "../../lib/services";
import { Button, buttonClass, Dialog } from "../../ui/controls";
import { CorrectScore } from "./CorrectScore";
import type { MatchStore } from "./matchStore";

type View = "menu" | "correct" | "foul" | "end";

export function MoreDialog({
  match,
  folded,
  names,
  onClose,
}: {
  match: MatchStore;
  folded: FoldedMatch;
  names: Names;
  onClose: () => void;
}) {
  const [view, setView] = useState<View>("menu");
  const { sound, save } = useSettings();
  const { state } = folded;
  const { config } = state;
  const allowed = timeoutsPerGame(config.format);

  /** Closes either way: if it did not work, the match screen says why. */
  const run = (command: Command) => void match.run(command).then(onClose);

  if (view === "correct") {
    return (
      <Dialog title="Correct the score" onClose={onClose}>
        <CorrectScore state={state} names={names} onSave={(next) => run({ type: "set_score", state: next })} />
      </Dialog>
    );
  }
  if (view === "foul") {
    return (
      <Dialog title="Technical foul" onClose={onClose}>
        <p className="mb-4">
          Takes a point from the team at fault, or gives the other team one if they have none. The
          server stays the same. Enter this before the result of the rally that just ended.
        </p>
        <div className="grid gap-3">
          {TEAM_IDS.map((team) => (
            <Button key={team} onClick={() => run({ type: "penalty", offender: team })}>
              Foul by {teamLabel(config, team)}
            </Button>
          ))}
        </div>
      </Dialog>
    );
  }
  if (view === "end") {
    return (
      <Dialog title="End match early" onClose={onClose}>
        <p className="mb-4">The match is kept in your history. You can undo this.</p>
        <div className="grid gap-3">
          <Button onClick={() => run({ type: "close_match", retiredTeam: null })}>
            Stop without a result
          </Button>
          {TEAM_IDS.map((team) => (
            <Button key={team} onClick={() => run({ type: "close_match", retiredTeam: team })}>
              {teamLabel(config, team)} retired
            </Button>
          ))}
        </div>
      </Dialog>
    );
  }
  return (
    <Dialog title="More" onClose={onClose}>
      <Group title="Fix">
        <Button onClick={() => setView("correct")}>Correct the score</Button>
        {folded.redoTarget && (
          <Button onClick={() => run({ type: "redo" })}>Put back what was undone</Button>
        )}
      </Group>
      <Group title="Time-out">
        {TEAM_IDS.map((team) => {
          const left = allowed - state.timeoutsUsed[team];
          return (
            <Button
              key={team}
              aria-disabled={left === 0}
              className="aria-disabled:border-dashed aria-disabled:font-normal"
              onClick={() =>
                left > 0 && run({ type: "start_timeout", team, kind: "standard" })
              }
            >
              {teamLabel(config, team)} ({left} left)
            </Button>
          );
        })}
        <Button onClick={() => run({ type: "start_timeout", team: null, kind: "medical" })}>
          Medical
        </Button>
        <Button onClick={() => run({ type: "start_timeout", team: null, kind: "other" })}>
          Other break
        </Button>
      </Group>
      <Group title="Match">
        <Button onClick={() => void save("sound", !sound)}>
          Voice: {sound ? "on" : "off"}
        </Button>
        <Button onClick={() => run({ type: "answer_ends", changed: true })}>Ends changed</Button>
        <Button onClick={() => setView("foul")}>Technical foul</Button>
        <Button onClick={() => setView("end")}>End match early</Button>
        <a href="#/" className={buttonClass()}>
          Leave, finish later
        </a>
      </Group>
    </Dialog>
  );
}

const Group = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="mb-5">
    <h3 className="mb-2 text-lg font-semibold">{title}</h3>
    <div className="grid grid-cols-2 gap-2">{children}</div>
  </section>
);
