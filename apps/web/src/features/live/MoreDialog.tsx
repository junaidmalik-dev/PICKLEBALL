import { useState, type ReactNode } from "react";
import { teamLabel, type Command, type FoldedMatch, type Names } from "@pickleball/match-state";
import { timeoutsPerGame } from "@pickleball/scoring-engine";
import { TEAM_IDS } from "@pickleball/types";
import { useSettings } from "../../lib/services";
import { Button, Dialog } from "../../ui/controls";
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
      <Group title="Fix a mistake">
        <Row onClick={() => setView("correct")}>Correct the score</Row>
        {folded.redoTarget && <Row onClick={() => run({ type: "redo" })}>Put back what was undone</Row>}
        <Row onClick={() => setView("foul")}>Technical foul</Row>
      </Group>
      <Group title="Time-out">
        {TEAM_IDS.map((team) => {
          const left = allowed - state.timeoutsUsed[team];
          return (
            <Row
              key={team}
              disabled={left === 0}
              onClick={() => run({ type: "start_timeout", team, kind: "standard" })}
            >
              {teamLabel(config, team)} ({left} left)
            </Row>
          );
        })}
        <Row onClick={() => run({ type: "start_timeout", team: null, kind: "medical" })}>Medical</Row>
        <Row onClick={() => run({ type: "start_timeout", team: null, kind: "other" })}>Other break</Row>
      </Group>
      <Group title="Match">
        <Row onClick={() => void save("sound", !sound)}>Spoken score: {sound ? "on" : "off"}</Row>
        <Row onClick={() => run({ type: "answer_ends", changed: true })}>Ends changed</Row>
        <li>
          <a href="#/" className={ROW}>
            Leave, finish later
          </a>
        </li>
        <Row onClick={() => setView("end")}>End match early</Row>
      </Group>
    </Dialog>
  );
}

const ROW = "flex min-h-13 w-full items-center px-3 text-left text-lg font-semibold";

const Row = ({
  disabled = false,
  onClick,
  children,
}: {
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) => (
  <li>
    <button
      type="button"
      aria-disabled={disabled}
      className={`${ROW} aria-disabled:font-normal aria-disabled:text-line`}
      onClick={() => {
        if (!disabled) onClick();
      }}
    >
      {children}
    </button>
  </li>
);

const Group = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="mb-5">
    <h3 className="mb-1.5 text-base text-line">{title}</h3>
    <ul className="divide-y divide-line/30 bg-wash">{children}</ul>
  </section>
);
