import {
  playerOn,
  scoreCall,
  servingSide,
} from "@pickleball/scoring-engine";
import type { MatchConfig, MatchEvent, MatchFormat, TeamId } from "@pickleball/types";
import { createMatch, decide, fold, nextGameDefaults, type Command } from "../src";

export const format = (changes: Partial<MatchFormat> = {}): MatchFormat => ({
  play: "doubles",
  scoring: "side_out",
  pointsToWin: 11,
  winBy: 2,
  bestOf: 1,
  ...changes,
});

export function config(changes: Partial<MatchFormat> = {}): MatchConfig {
  const singles = changes.play === "singles";
  return {
    format: format(changes),
    teams: {
      a: { name: "A", playerIds: singles ? ["A"] : ["A1", "A2"] },
      b: { name: "B", playerIds: singles ? ["B"] : ["B1", "B2"] },
    },
    mode: "manual",
    rulebook: "usap-2027",
  };
}

/** A match driven only through commands, as the app does it. */
export class Match {
  events: MatchEvent[];
  private next = 1;

  constructor(changes: Partial<MatchFormat> = {}, start = true) {
    this.events = [createMatch("m1", config(changes), this.context())];
    if (start) this.startGame();
  }
  private context() {
    const n = this.next++;
    return { now: 1_000 * n, newId: `e${n}` };
  }
  get folded() {
    return fold(this.events);
  }
  get state() {
    return this.folded.state;
  }
  get score() {
    return this.state.score!;
  }
  try(command: Command): string | null {
    const decision = decide(this.events, command, this.context());
    if (!decision.ok) return decision.reason;
    this.events = [...this.events, decision.event];
    return null;
  }
  do(command: Command): this {
    const problem = this.try(command);
    if (problem) throw new Error(problem);
    return this;
  }
  startGame(changes: Partial<ReturnType<typeof nextGameDefaults>> = {}): this {
    return this.do({ type: "start_game", start: { ...nextGameDefaults(this.state), ...changes } });
  }
  rally(winner: TeamId | null): this {
    return this.do({ type: "end_rally", rallyId: this.folded.nextRallyId!, winner });
  }
  /** Gives the current score directly, to reach a situation quickly. */
  setPoints(a: number, b: number): this {
    return this.do({ type: "set_score", state: { ...this.score, points: { a, b } } });
  }
  /** Plays rallies until the team has won the current game. */
  winGame(team: TeamId): this {
    while (this.state.phase === "ready") this.rally(team);
    return this;
  }
  /** Call, server and side, in the form used by docs/TEST_PLAN.md §2. */
  get row() {
    return [scoreCall(this.score).join("-"), this.score.serverId, servingSide(this.score)];
  }
  onRight(team: TeamId) {
    return playerOn(this.state.config, this.score, team, "right");
  }
}
