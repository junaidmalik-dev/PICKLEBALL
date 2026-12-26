# Data model and event contracts

Status: draft for review, 2026-12-25. These types are the contract between packages. In code they live in `packages/types`, with runtime validation at every boundary where data enters (database, import, worker messages, Sheets).

## 1. Two kinds of data

| | Match events | Observations |
|---|---|---|
| Examples | Rally won, score corrected, call made | Ball seen at pixel (812, 440), bounce estimate |
| Volume | A few per rally | Up to one per frame per model |
| Stored | Permanently, append-only | In memory; kept only around a call, as evidence |
| Can change the score | Yes, through the reducer | Never |

Keeping them apart means the permanent history stays small and readable.

## 2. Core types

```ts
export type Id = string;            // UUID
export type TeamId = "a" | "b";
export type EpochMs = number;

export interface Player { id: Id; name: string; createdAt: EpochMs }

export interface MatchFormat {
  play: "singles" | "doubles";
  scoring: "side_out" | "rally";    // rally scoring is provisional in the 2027 rulebook
  pointsToWin: number;              // 7, 11, 15 or 21 are offered; see RULES_MATRIX.md
  winBy: 1 | 2;
  bestOf: 1 | 3 | 5;
}

/** Added in Phase 4. Kept with the match, not on the player's saved profile. */
export interface PlayerRules {
  bouncesAllowed: 1 | 2;            // 2 for wheelchair and eligible adaptive players
  wheelchair: boolean;              // changes serve and kitchen rules too
}

export interface MatchConfig {
  format: MatchFormat;
  teams: Record<TeamId, { name: string; playerIds: Id[] }>;
  playerRules: Record<Id, PlayerRules>;          // Phase 4
  mode: "manual" | "assisted" | "automatic";     // Phase 1 accepts only "manual"
  cameraCallsAgreed: boolean;       // Phase 4: everyone accepted camera calls as a house rule
  rulebook: string;                 // "usap-2027"
}
```

## 3. Event envelope

Every event has the fields the brief requires: unique ID, timestamp, type, match ID, rally ID, source, confidence and evidence.

```ts
export type Source =
  | { kind: "person" }
  | { kind: "voice"; model: string }  // a player called the score, and this model heard it
  | { kind: "rule_engine"; ruleId: string; engineVersion: string }
  | { kind: "system" };

/** A person's tap has no probability, so it is not given a made-up one. */
export type Confidence =
  | { basis: "person" }
  | { basis: "deterministic" }
  | { basis: "heard"; match: number }  // how well the sound fitted, 0 is best; not a probability
  | { basis: "calibrated"; value: number; reportId: string };

export interface EvidenceRef {
  kind: "observation" | "clip" | "calibration";
  id: Id;
}

export interface Envelope<T extends string, P> {
  id: Id;
  schemaVersion: number;
  type: T;
  matchId: Id;
  gameNumber: number | null;
  rallyId: string | null;           // null for events outside a rally
  seq: number;                      // assigned on append, 1, 2, 3… within a match
  at: EpochMs;
  source: Source;
  confidence: Confidence;
  evidence: EvidenceRef[];
  causedBy: Id | null;              // e.g. the call that ended this rally
  dedupeKey: string;                // unique within a match
  payload: P;
}
```

Raw model scores appear only in observations, under the name `rawScore`, and as `match` on an event that came from a called score. An event can carry a probability only when it is calibrated and names the validation report behind it.

## 4. Match events

```ts
export type Outcome = "IN" | "OUT" | "FAULT" | "NO_CALL" | "REVIEW_REQUIRED" | "REPLAY";

export interface ScoreState {
  gameNumber: number;
  points: Record<TeamId, number>;
  gamesWon: Record<TeamId, number>; // games finished before this one
  servingTeam: TeamId;
  serverId: Id;
  serverNumber: 1 | 2 | null;       // null in singles and in rally scoring
  /** Player who stands on the right when their team's score is even. */
  evenRightPlayer: Record<TeamId, Id>;
}

export interface Call {
  outcome: Outcome;
  ruleId: string | null;            // stable id from RULES_MATRIX.md
  faultingTeam: TeamId | null;
  reasons: string[];                // e.g. "bounce_gap_too_long"
  stage: "observe" | "assist" | "auto";
}

export type MatchEvent =
  | Envelope<"match_created", { config: MatchConfig }>
  | Envelope<"game_started", {
      servingTeam: TeamId;
      evenRightPlayer: Record<TeamId, Id>;
      nearTeam: TeamId | null;      // which team is at the camera end
    }>
  | Envelope<"rally_ended", {
      winner: TeamId | null;        // null = replay, no point
      reason: string | null;
    }>
  | Envelope<"call_made", Call>
  | Envelope<"call_resolved", {
      callId: Id;
      decision: "accepted" | "overturned" | "dismissed";
    }>
  | Envelope<"score_set", { state: ScoreState; reason: string | null }>
  | Envelope<"event_voided", { targetId: Id }>
  | Envelope<"timeout_started", { team: TeamId | null; kind: "standard" | "medical" | "other" }>
  | Envelope<"timeout_ended", Record<string, never>>
  | Envelope<"ends_set", { nearTeam: TeamId | null; changed: boolean }>
  | Envelope<"match_closed", { reason: "abandoned" | "retired"; winner: TeamId | null }>;
```

`REPLAY` is an addition to the five outcomes in the brief. The rulebook has a result with no point and no change of server, and `NO_CALL` cannot express it because it means play carries on. Almost every replay is decided by a person, so no camera rule is planned to produce it at first.

Game over, match over and "change ends" are not events. The reducer derives them. So `match_closed` is only for a match that stops early, and `ends_set` records the players' answer to the prompt: `changed` is false when they chose not to swap.

Phase 1 leaves out `call_made` and `call_resolved`, because nothing produces them yet. The code rejects unknown event types. Adding them in Phase 4 is a schema change, and needs a new `schemaVersion` and export version.

### Reducer rules

| Situation | Result |
|---|---|
| Side-out scoring, serving team wins | Serving team +1, same server |
| Side-out doubles, server 1 loses | No point, partner becomes server 2 |
| Side-out doubles, server 2 loses | No point, side out: opponents' right-hand player becomes server 1 |
| Side-out doubles, first service turn of a game | Starts at server 2, called "zero, zero, two" |
| Side-out singles, server loses | No point, side out |
| Rally scoring, serving team wins | +1, same server |
| Rally scoring, receiving team wins | Receiving team +1 and side out; one server per turn |
| Replay | Nothing changes |
| Score at or past `pointsToWin` with a lead of at least `winBy` | Game over; further rallies are rejected. Checked on every state, including after `score_set`, because a technical-foul point can win a game whoever was serving |

Where players stand follows the score. When a team's score is even, `evenRightPlayer` is on the right, otherwise their partner is. A server serves from whichever side they are standing on. In singles, the server's own score decides the side.

These follow Sections 4, 5 and 14 of the 2027 rulebook. [RULES_MATRIX.md](RULES_MATRIX.md) is the authority if the two differ.

### When a result becomes final

A rally result is provisional until the next score call starts. Until then players may still call certain faults, and a kitchen momentum fault counts even after the ball is dead (8.J, 9.B, 11.A.2).

- A late call voids the last `rally_ended` and appends a new one.
- The app cannot hear the server's score call, so it treats the start of the next rally's result as the latest possible limit. After that, only `score_set` applies.
- The app's voice is an aid and not the official score call. It waits briefly after a rally so that players can object first.
- When several faults are found in one rally, the earliest decides it. If their order is unclear, the outcome is REVIEW_REQUIRED.

### Duplicates

- `rallyId` is `g{game}-r{n}`, where *n* counts every rally ended so far, including voided ones, so an ID is never reused.
- Other events may repeat, so their key ends in a count, such as `event_voided:2`.
- A `rally_ended` event uses the key `rally_ended:{rallyId}`. A person and a rule reporting the same rally produce the same key, and the database accepts only the first.
- A result for any rally other than the current one is rejected as stale.
- These rules cannot catch a fast double tap, because the second tap truthfully refers to the next rally. The buttons therefore ignore taps briefly after each result, and undo is always on screen.

### Undo and correction

- **Undo** appends `event_voided` for the latest event still in effect. Going from the newest event to the oldest, an event counts unless a counted void targets it. That makes redo a void of the void.
- Undo targets only the latest change. Removing an older rally would change who should have served every rally since, which is not what happened on court.
- **Older mistakes** use `score_set`, which gives the full correct state from now on.
- Penalty points from technical fouls also use `score_set`, with a reason.

## 5. Observations and calibration

```ts
export interface Provenance { providerId: string; modelVersion: string; rawScore: number }

export interface FrameInfo { index: number; captureMs: number; width: number; height: number }

/** Image position only. There is deliberately no court position here. */
export interface BallObservation {
  kind: "ball"; id: Id; frame: FrameInfo; provenance: Provenance;
  visible: boolean;
  center: { x: number; y: number } | null;
  radiusPx: number | null;
}

/** The only ball observation that has a court position. */
export interface BounceEstimate {
  kind: "bounce"; id: Id; provenance: Provenance;
  timeMs: { earliest: number; latest: number };
  contact: { xM: number; yM: number };              // metres, court coordinates
  covarianceM2: [number, number, number];           // xx, xy, yy
  framesUsed: number; framesMissing: number;
  calibrationId: Id;
}

export interface PlayerObservation {
  kind: "player"; id: Id; frame: FrameInfo; provenance: Provenance;
  playerTrack: number;
  box: { x: number; y: number; w: number; h: number };
  keypoints: { name: string; x: number; y: number; rawScore: number }[] | null;
}

export interface ContactObservation {
  kind: "contact"; id: Id; provenance: Provenance;
  timeMs: { earliest: number; latest: number };
  surface: "paddle" | "net" | "body" | "unknown";
  playerTrack: number | null;
}

export type Observation =
  BallObservation | BounceEstimate | PlayerObservation | ContactObservation;

export interface Calibration {
  id: Id; createdAt: EpochMs;
  method: "manual" | "assisted";
  frameSize: { width: number; height: number };
  imagePoints: { landmark: string; x: number; y: number }[];
  homography: number[];                             // 9 values, image to ground
  errorCm: { median: number; max: number };         // on points held out of the fit
  invalidatedAt: EpochMs | null;                    // set when the camera moves
}

export interface RuleFlag {
  ruleId: string; cameraPosition: string; deviceClass: string;
  stage: "off" | "observe" | "assist" | "auto";
  modelVersion: string | null; reportId: string | null;
}
```

**Court coordinates.** Origin at the centre of the court under the net. *x* runs across the court, *y* runs along it, positive away from the camera, in metres. Lines are stored by their painted edges, not their centres: the court is 6.10 × 13.41 m measured to the outside of the lines, and each line is 5.08 cm wide.

**Time.** Frame times use the camera's capture time where the browser supplies it, otherwise the time of delivery, with a flag in the session metrics saying which. Frames are never assumed to be evenly spaced.

## 6. Local database

IndexedDB through Dexie. One database, `pickleball-ai`.

| Table | Key | Indexes | Holds |
|---|---|---|---|
| `events` | `id` | unique `[matchId+seq]`, unique `[matchId+dedupeKey]` | The source of truth |
| `matches` | `id` | `updatedAt`, `status` | Summary for lists; can be rebuilt from events |
| `players` | `id` | `name` | Names |
| `settings` | `key` | | Preferences |
| `synced` | `id` | | How many events of each match have reached the Google Sheet (database version 3) |
| `calibrations` | `id` | `createdAt` | Phase 3 |
| `recordings` | `id` | `matchId` | Length, size and type of each video the user records (database version 2) |
| `recordingPieces` | `[recordingId+seq]` | | The video, in pieces of about one second, so a crash loses little (database version 2) |
| `clips` | `id` | `matchId`, `createdAt` | Phase 3; video, deleted by age and size |
| `evidence` | `id` | `callId` | Phase 3; observations around a call |
| `deviceMetrics` | `id` | `matchId` | Phase 3; frame rates, latency, dropped frames |

Rules:

- `seq` is assigned inside the same transaction that writes the event. Two open tabs cannot both write the same number, and the second is told to reload.
- `matches` is a cache. If it disagrees with `events`, `events` wins.
- Tables marked Phase 2 or 3 are added by a migration in that phase, not created empty in Phase 1.

**Session metrics (Phase 3)** cover the brief's list: actual resolution, capture and processed frame rate, dropped frames, inference latency (median and 95th percentile), memory where the browser reports it, sustained performance over time, tracking coverage and spatial uncertainty.

## 7. Google Sheets layout (Phase 2)

One workbook with eight tabs. Every row starts with `record_id`, `updated_at` and `schema_version`. Tabs with one match's records then have `match_id` and `match`, a readable name. The ids and versions are hidden columns. Dates are real Sheets dates in the phone's time zone. Calls stays empty, and says why, until camera calls exist.

| Tab | One row per | Main columns |
|---|---|---|
| Players | Player | name |
| Matches | Match | date, format, teams, status, winner, games won |
| Games | Game | match, number, score, winner |
| Rallies | Rally | game, number, server, winner, score after, voided |
| Calls | Call | rally, rule, outcome, stage, resolution |
| Corrections | Void or score change | what changed, before, after, reason |
| Statistics | Player per match | points won on serve, points won on return, longest run |
| Settings | Setting | key, value |

Statistics cover only what manual scoring can know: who served and which team won. Shot-level statistics would need validated tracking and are not promised.

**Avoiding duplicates.** Adding rows to a sheet is not repeatable: if the connection drops after Google saves the rows but before the app hears back, a plain retry adds them twice. So each sync:

1. Reads the `record_id` column of the tab.
2. Updates rows whose ID exists and adds the rest, in one batch that Google applies whole or not at all. A row for something since undone, such as a withdrawn correction, is blanked.
3. After an unclear failure, starts again from step 1 instead of resending.
4. If an ID appears twice, updates the first and reports the other; it does not delete rows a user may have edited.
5. Runs in one browser tab at a time, using a lock.

Tabs are found by a fixed number, so renaming one is safe, and a deleted tab is made again. The one step that can repeat is making the workbook: if that answer is lost, an empty extra workbook may be left in Drive.

**Direction.** Sync is one way, phone to sheet. Edits made in the sheet are overwritten for rows the app owns, and the first row of each tab says so. Deleting a match on the phone leaves it in the sheet. Each phone fills its own workbook.

**Limits.** Google allows 60 writes per minute per user and 300 per project. One finished match takes a handful of batched requests. On a rate-limit reply the app waits about 2ⁿ seconds plus a random delay, up to 64 seconds. The project limit is shared by all users, so only finished matches are copied, when the user taps the button.

**Queue.** There is no stored queue. A match is waiting if it is over and its last event number differs from the one in `synced`. This cannot miss a match or fall out of step after a crash. Because sign-in needs a tap, nothing could be sent in the background anyway. A sync stops with a reason when sign-in is needed, the sheet cannot be opened, or Google keeps failing, and the matches stay waiting.

## 8. Export

- **JSON:** config, players and the full event list for one match or all of them, with a format version. Import checks every event, rejects unknown versions, and skips events already present. If a match differs from the copy on the phone, the phone's copy is kept and the user is told.
- **CSV:** one file per Sheets tab with the same columns, except Calls and Settings, which have nothing to hold in Phase 1.
- A player's name cannot run as a formula. In CSV, text starting with `=`, `+`, `-` or `@` is escaped. In Sheets, names are sent as plain text values, which Google never reads as formulas.
