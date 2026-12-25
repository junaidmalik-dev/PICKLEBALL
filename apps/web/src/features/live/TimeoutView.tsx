import { useEffect, useRef, useState } from "react";
import { teamLabel, type MatchState } from "@pickleball/match-state";
import { timeoutsPerGame } from "@pickleball/scoring-engine";
import { speaker } from "../../lib/services";
import { Button } from "../../ui/controls";
import type { MatchStore } from "./matchStore";

const STANDARD_SECONDS = 60;

const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

export function TimeoutView({ match, state }: { match: MatchStore; state: MatchState }) {
  const { team, kind, startedAt } = state.timeout!;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, []);

  const elapsed = Math.max(0, Math.floor((now - startedAt) / 1000));
  const standard = kind === "standard";
  const over = standard && elapsed >= STANDARD_SECONDS;
  // Only a time-out that runs out on this screen is spoken, not one found after a reload.
  const openedOver = useRef(over);
  useEffect(() => {
    if (over && !openedOver.current) speaker.announce("Time");
  }, [over]);

  const title =
    kind === "medical" ? "Medical time-out" : team ? `Time-out, ${teamLabel(state.config, team)}` : "Break";
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
      <h2 className="text-3xl font-bold">{title}</h2>
      <p className="score-digits" role="timer">
        {clock(standard ? Math.max(0, STANDARD_SECONDS - elapsed) : elapsed)}
      </p>
      <p role="status" className="min-h-7 text-xl">
        {over && "Time is up"}
      </p>
      {team && standard && (
        <p>
          {timeoutsPerGame(state.config.format) - state.timeoutsUsed[team]} left for this team in this
          game
        </p>
      )}
      {kind === "medical" && <p>The rulebook allows up to 15 minutes, counted from when help arrives.</p>}
      <div className="flex flex-wrap justify-center gap-3">
        <Button className="min-h-16 px-8" onClick={() => void match.run({ type: "end_timeout" })}>
          Resume play
        </Button>
        <Button className="min-h-16" onClick={() => void match.run({ type: "undo" })}>
          Undo time-out
        </Button>
      </div>
    </main>
  );
}
