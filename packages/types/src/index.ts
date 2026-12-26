/**
 * Contracts shared by every package, as described in docs/DATA_MODEL.md.
 * Each type is derived from its runtime schema, so the two cannot drift apart.
 *
 * Call events and camera observations are added in the phase that first produces them.
 */
import { z } from "zod";

export const SCHEMA_VERSION = 1;
export const RULEBOOK = "usap-2027";
export const MAX_NAME_LENGTH = 24;

const id = z.string().min(1).max(64);
const epochMs = z.number().int().nonnegative();
const points = z.number().int().min(0).max(999);

export const teamIdSchema = z.enum(["a", "b"]);
export type TeamId = z.infer<typeof teamIdSchema>;
export const TEAM_IDS = ["a", "b"] as const satisfies readonly TeamId[];

const perTeam = <T extends z.ZodType>(value: T) => z.strictObject({ a: value, b: value });

export const playerSchema = z.strictObject({
  id,
  /** Empty when the players skipped names. The interface shows a stand-in. */
  name: z.string().max(MAX_NAME_LENGTH),
  createdAt: epochMs,
});
export type Player = z.infer<typeof playerSchema>;

export const matchFormatSchema = z.strictObject({
  play: z.enum(["singles", "doubles"]),
  scoring: z.enum(["side_out", "rally"]),
  pointsToWin: z.number().int().min(1).max(99),
  winBy: z.union([z.literal(1), z.literal(2)]),
  bestOf: z.union([z.literal(1), z.literal(3), z.literal(5)]),
});
export type MatchFormat = z.infer<typeof matchFormatSchema>;

const teamSchema = z.strictObject({
  /** Empty when no name was given. */
  name: z.string().max(80),
  playerIds: z.array(id).min(1).max(2),
});

export const matchConfigSchema = z
  .strictObject({
    format: matchFormatSchema,
    teams: perTeam(teamSchema),
    mode: z.literal("manual"),
    rulebook: z.string().min(1).max(40),
  })
  .refine(
    ({ format, teams }) => {
      const size = format.play === "singles" ? 1 : 2;
      const ids = [...teams.a.playerIds, ...teams.b.playerIds];
      return (
        teams.a.playerIds.length === size &&
        teams.b.playerIds.length === size &&
        new Set(ids).size === ids.length
      );
    },
    { message: "Each team needs the right number of different players" },
  );
export type MatchConfig = z.infer<typeof matchConfigSchema>;

export const scoreStateSchema = z.strictObject({
  gameNumber: z.number().int().min(1).max(5),
  points: perTeam(points),
  /** Games finished before this one. The current game is never included. */
  gamesWon: perTeam(z.number().int().min(0).max(3)),
  servingTeam: teamIdSchema,
  serverId: id,
  /** null in singles and in rally scoring. */
  serverNumber: z.union([z.literal(1), z.literal(2), z.null()]),
  /** Player who stands on the right when their team's score is even. */
  evenRightPlayer: perTeam(id),
});
export type ScoreState = z.infer<typeof scoreStateSchema>;

export const sourceSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("person") }),
  /** A player called the score aloud, and this model heard it. */
  z.strictObject({ kind: z.literal("voice"), model: z.string().min(1).max(80) }),
  z.strictObject({
    kind: z.literal("rule_engine"),
    ruleId: z.string().min(1),
    engineVersion: z.string().min(1),
  }),
  z.strictObject({ kind: z.literal("system") }),
]);
export type Source = z.infer<typeof sourceSchema>;

/** A person's tap has no probability, so it is not given a made-up one. */
export const confidenceSchema = z.discriminatedUnion("basis", [
  z.strictObject({ basis: z.literal("person") }),
  z.strictObject({ basis: z.literal("deterministic") }),
  /** How well the sound matched the call: 0 is best. Not a probability. */
  z.strictObject({ basis: z.literal("heard"), match: z.number() }),
  z.strictObject({
    basis: z.literal("calibrated"),
    value: z.number().min(0).max(1),
    reportId: z.string().min(1),
  }),
]);
export type Confidence = z.infer<typeof confidenceSchema>;

export const evidenceRefSchema = z.strictObject({
  kind: z.enum(["observation", "clip", "calibration"]),
  id,
});

const envelope = <T extends string, P extends z.ZodType>(type: T, payload: P) =>
  z.strictObject({
    id,
    schemaVersion: z.literal(SCHEMA_VERSION),
    type: z.literal(type),
    matchId: id,
    gameNumber: z.number().int().min(1).max(5).nullable(),
    rallyId: z.string().max(40).nullable(),
    /** 1, 2, 3… within a match, assigned when the event is stored. */
    seq: z.number().int().min(1),
    at: epochMs,
    source: sourceSchema,
    confidence: confidenceSchema,
    evidence: z.array(evidenceRefSchema),
    causedBy: id.nullable(),
    /** Unique within a match, so one real action cannot be stored twice. */
    dedupeKey: z.string().min(1).max(200),
    payload,
  });

const reason = z.string().max(200).nullable();

export const matchEventSchema = z.discriminatedUnion("type", [
  envelope("match_created", z.strictObject({ config: matchConfigSchema })),
  envelope(
    "game_started",
    z.strictObject({
      servingTeam: teamIdSchema,
      evenRightPlayer: perTeam(id),
      nearTeam: teamIdSchema.nullable(),
    }),
  ),
  /** winner null means the rally is replayed. */
  envelope("rally_ended", z.strictObject({ winner: teamIdSchema.nullable(), reason })),
  envelope("score_set", z.strictObject({ state: scoreStateSchema, reason })),
  envelope("event_voided", z.strictObject({ targetId: id })),
  envelope(
    "timeout_started",
    z.strictObject({
      team: teamIdSchema.nullable(),
      kind: z.enum(["standard", "medical", "other"]),
    }),
  ),
  envelope("timeout_ended", z.strictObject({})),
  /** `changed: false` records that the players chose to stay where they were. */
  envelope(
    "ends_set",
    z.strictObject({ nearTeam: teamIdSchema.nullable(), changed: z.boolean() }),
  ),
  /** Only for a match that stops early. A finished match is derived from the score. */
  envelope(
    "match_closed",
    z.strictObject({
      reason: z.enum(["abandoned", "retired"]),
      winner: teamIdSchema.nullable(),
    }),
  ),
]);
export type MatchEvent = z.infer<typeof matchEventSchema>;
export type MatchEventType = MatchEvent["type"];
export type MatchEventOf<T extends MatchEventType> = Extract<MatchEvent, { type: T }>;

export interface GameResult {
  gameNumber: number;
  points: Record<TeamId, number>;
  winner: TeamId;
}

/** A list entry. It can always be rebuilt from the events. */
export interface MatchSummary {
  id: string;
  status: "in_progress" | "finished" | "ended_early";
  createdAt: number;
  updatedAt: number;
  config: MatchConfig;
  games: GameResult[];
  /** Score of the game being played, or the last one played. */
  points: Record<TeamId, number> | null;
  gamesWon: Record<TeamId, number>;
  winner: TeamId | null;
}

export const EXPORT_FORMAT = "pickleball-ai-export";
export const EXPORT_VERSION = 1;

export const exportFileSchema = z.strictObject({
  format: z.literal(EXPORT_FORMAT),
  version: z.literal(EXPORT_VERSION),
  exportedAt: epochMs,
  players: z.array(playerSchema),
  matches: z.array(z.strictObject({ id, events: z.array(matchEventSchema).min(1) })),
});
export type ExportFile = z.infer<typeof exportFileSchema>;

export const otherTeam = (team: TeamId): TeamId => (team === "a" ? "b" : "a");
