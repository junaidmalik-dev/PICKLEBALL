# Architecture

Status: draft for review, 2026-12-25. Model choices are open and belong to [MODEL_EVALUATION.md](MODEL_EVALUATION.md).

## 1. Summary

One static web app with no server. Every match is an append-only list of events in the phone's own database, and the score is recomputed from that list. Camera models produce observations, a deterministic rule engine turns observations into calls, and only a match event (from a person, or from a validated rule) can end a rally.

```mermaid
flowchart LR
  subgraph worker["Worker (Phase 3+)"]
    CAM[Camera frames] --> CV[Vision providers]
    CV --> OBS[Observations]
  end
  OBS --> RULES[Rule engine]
  CAL[Calibration] --> RULES
  RULES --> CALL[Call: IN / OUT / FAULT / NO_CALL / REVIEW_REQUIRED / REPLAY]
  CALL --> POLICY{Mode and rule stage}
  POLICY -->|assist or review| PERSON[Person decides]
  POLICY -->|validated auto| LOG
  TAP[Tap] --> LOG[(Event log, IndexedDB)]
  PERSON --> LOG
  LOG --> FOLD[Match state + scoring reducer]
  FOLD --> UI[Screen and voice]
  LOG --> SYNC[Optional Sheets sync]
```

The manual path (tap, log, reducer, screen) never touches the camera path. If everything in the worker fails, scoring continues.

## 2. The finding that shapes the camera work

A low phone sees the far end of the court at a very shallow angle. These figures are calculated from a simple lens model with 1080p video; they have not been measured on real footage.

| Phone 4.6 m behind the baseline, main lens (68° wide) | Ball width | Depth per pixel, 1.5 m high | Depth per pixel, 2.5 m high |
|---|---|---|---|
| Near baseline | 23 px | 1.0 cm | 0.6 cm |
| Near kitchen line | 12 px | 3.9 cm | 2.4 cm |
| Far kitchen line | 8 px | 8.5 cm | 5.1 cm |
| Far baseline | 6 px | 15 cm | 9 cm |

A painted line is 5.08 cm (2 in) wide. At the far baseline, one pixel of error is two to three line widths. Position across the court is far better, at 0.3 to 1.3 cm per pixel, so sidelines are the stronger case at both ends.

Two further limits:

- **Room.** The main lens needs about 4.5 m behind the baseline to see both near corners. An ultra-wide lens (108°) needs about 2.2 m, but the ball falls to about 3 px at the far baseline.
- **Speed.** At 40 mph a ball travels about 60 cm between frames at 30 fps and 30 cm at 60 fps. The bounce usually falls between frames and must be estimated from the path on both sides of it.

Consequences for the design:

1. Accuracy is judged per line and per camera position, never as one figure for the app.
2. The far baseline starts as review-only.
3. Mount height and position are Phase 0 questions with as much weight as model choice.
4. Every bounce carries a spatial uncertainty, and the rule engine works with that rather than with a model's confidence score.

<details><summary>Method</summary>

Focal length in pixels f = (W/2) / tan(HFOV/2), with W = 1920. At ground distance z and camera height h: ball width = 0.074·f/z, across-court distance per pixel = z/f, depth per pixel = z²/(f·h). Lens distortion, stabilisation crop, motion blur and detector error are ignored, and all of them make the result worse.
</details>

## 3. Packages

The brief asks for twelve independent packages. All twelve boundaries stay, but a package is created only when it has working code, so the repository never contains empty shells.

| Package | Responsibility | May depend on | Created in |
|---|---|---|---|
| `types` | Event, observation, call and state contracts; runtime validation | nothing | 1 |
| `scoring-engine` | Pure reducer: rally result + score state → score state | types | 1 |
| `match-state` | Event log folding, commands, undo, duplicate rejection, call policy | types, scoring-engine | 1 |
| `storage` | Dexie database, migrations, export, import, deletion | types | 1 |
| `audio` | Voice choice, speech timing, mute, number wording | nothing | 1 |
| `apps/web` | Application interface | all | 1 |
| `listener` | Sound → called score, with a small speech model. Knows nothing about the match | nothing | 3 |
| `google` | Sign-in, workbook creation, copying finished matches. The database is passed in | types, match-state | 2 |
| `camera-engine` | Capture, settings, frame timing, metrics, movement detection | types | 3 |
| `vision-engine` | Provider interfaces, model loading, worker, court geometry | types | 3 |
| `replay` | Rolling clip buffer and playback | types, storage | 3 |
| `rule-engine` | Observations + context → call, with reasons | types | 4 |
| `ai-reasoning` | Optional review commentary; never required | types | Only if Phase 5 evaluation justifies it |

Rules enforced by lint and by each package's own dependency list and TypeScript settings: `types`, `scoring-engine`, `match-state` and `rule-engine` import no browser API, React or model runtime. That keeps them testable in Node and portable to a native shell.

In Phase 1, scoring rules (serving order, side-outs, win conditions, end changes) live in `scoring-engine`. `rule-engine` is for judging observations, which do not exist until the camera work.

## 4. Repository structure

Proposed full shape. Only the entries marked ● exist.

```text
pickleball/
├── CLAUDE.md                 ●
├── README.md                 ●
├── package.json              ●
├── pnpm-workspace.yaml       ●
├── tsconfig.base.json        ●
├── .github/workflows/ci.yml  ●  typecheck, lint, unit, end-to-end
├── docs/                     ●  these planning files
├── apps/
│   └── web/                  ●  React, Vite, Tailwind, Zustand, service worker
│       ├── src/features/     ●  setup, live, history, settings
│       ├── src/sync/         ●  separate page for Google sign-in (§8), opened at /sync
│       ├── about.html        ●  public info page with no script, opened at /about
│       └── e2e/              ●  Playwright
├── packages/
│   ├── types/                ●
│   ├── scoring-engine/       ●
│   ├── match-state/          ●
│   ├── storage/              ●
│   ├── audio/                ●
│   ├── google/               ●
│   ├── camera-engine/        ●  live video, frame rate and recording so far; the rest is Phase 3
│   ├── vision-engine/        Phase 3
│   ├── replay/               Phase 3
│   ├── rule-engine/          Phase 4
│   └── ai-reasoning/         conditional
└── ml/                       Phase 0: Python evaluation, export, dataset manifests
    ├── eval/
    ├── export/
    └── manifests/            file hashes, licences, train/test split by match; no video
```

Match footage is never committed. It stays in private storage and is referred to by hash in `ml/manifests/`.

## 5. State and events

Contracts are in [DATA_MODEL.md](DATA_MODEL.md). The rules that matter:

1. **The log is the truth.** State = fold(events). Zustand holds the folded result for the screen and is never written to directly.
2. **Store before showing.** An event is committed to IndexedDB before the new score appears, so the screen never shows a score that a crash would lose.
3. **No deletions.** Undo appends an event that voids an earlier one. Correction appends a new score. Both stay visible in the history.
4. **One result per rally.** Each rally has an ID and accepts one effective result. If a person and a validated rule both end the same rally, the first is kept and the second is recorded as rejected.
5. **Derived facts are not events.** "Game over" and "change ends" are computed by the reducer, so undoing the last point reopens the game with no special handling.

### Rally lifecycle

```mermaid
stateDiagram-v2
  [*] --> Setup
  Setup --> Ready: match and game started
  Ready --> Ready: rally won or replayed
  Ready --> Paused: time-out
  Paused --> Ready: resume
  Ready --> GameOver: winning score reached
  GameOver --> Ready: undo, or next game
  GameOver --> MatchOver: enough games won
  MatchOver --> GameOver: undo
```

Phase 3 adds an "in play" sub-state between serve and rally end for camera use. Manual scoring does not need it.

## 6. From frame to call

| Step | Output | Runs on |
|---|---|---|
| Capture | Frame + capture time + actual resolution and rate | Camera API |
| Ball detection and tracking | Image position, size, raw score, visible or not | Worker, WebGPU, else WebAssembly |
| Court geometry | Homography and its measured error | Main thread, at calibration |
| Bounce detection | Bounce time interval and contact point estimate with covariance | Worker |
| Rule engine | One outcome with reasons | Plain TypeScript |
| Call policy | Announce, suggest, or log only | Plain TypeScript |

**When analysis runs.** The first design to try records the rally into a short frame buffer and analyses only the seconds around likely bounces, just after the rally ends. Tracking every frame live is tried only if real phones prove fast enough: one candidate tracker managed about 7 frames per second on WebAssembly on a cloud machine, and WebGPU speed on phones is untested ([MODEL_EVALUATION.md](MODEL_EVALUATION.md) §2). A person still taps the rally result, so a slow or missing analysis never holds up play, and a late call arrives while the result is still provisional ([DATA_MODEL.md](DATA_MODEL.md) §4). The consequence is that calls come after the rally, not during it. `run` in §7 works the same way in either design.

**Frame access.** Safari and Chrome need separate code to get camera frames into a worker. Both paths stay inside `camera-engine`.

**Airborne balls.** A homography maps only points on the ground. Projecting a ball in flight gives a wrong court position, so the contract has no field for the court position of an airborne ball. Only a bounce estimate has one.

**Line decision.** Let *d* be the signed distance from the estimated contact point to the outer edge of the line, and σ the combined uncertainty from calibration, tracking, bounce timing and blur, measured on validation footage.

- Probability that the ball was in is at or above the rule's threshold: IN.
- At or below one minus the threshold: OUT.
- Anything between: REVIEW_REQUIRED.
- Missing frames around the bounce, stale calibration, camera movement or low frame rate: REVIEW_REQUIRED, whatever the probability.
- No relevant event: NO_CALL.

A review that settles nothing means the ball was in, because the rulebook gives doubt to the opponent (8.E, 8.F).

The kitchen line is treated differently on a serve; [RULES_MATRIX.md](RULES_MATRIX.md) holds that logic.

**Stages.** Each rule has a flag, set per camera position and device class: `off` → `observe` → `assist` → `auto`. All start at `off`. Promotion needs the evidence in [TEST_PLAN.md](TEST_PLAN.md) §6, recorded in the repository with the model version. A new model version returns the rule to `observe`.

### Called scores

The server calls the score before each serve, so the call shows how the last rally ended. The path is separate from the camera:

1. An audio worklet passes sound to a worker, which runs the model in `listener`.
2. `match-state` works out what the call means for this match (`meaningOf`). A repeat does nothing. A call one rally ahead becomes an ordinary `rally_ended` event. A call further ahead waits until a second call agrees, then becomes a `score_set`.
3. The match store saves the event before the screen changes. Undo works as it does for a tap.

The model never sets a score. It can only choose between results the rules allow. This is input from a player, like a tap, so the rule stages in [TEST_PLAN.md](TEST_PLAN.md) §6 do not apply. It is off until the user turns it on, and is labelled a trial until it has been measured on a court.

## 7. Model providers

The app depends on interfaces, never on a named model. One interface per role in the brief: ball detection, ball tracking, player detection, pose, court calibration, bounce detection, contact detection, and optional reasoning. A provider may fill several roles, as TrackNet-style models do for detection and tracking.

```ts
interface ProviderInfo {
  id: string; version: string; license: string; sourceUrl: string;
  fileBytes: number; sha256: string; evaluationReport: string | null;
}
interface VisionProvider<Input, Output> {
  readonly info: ProviderInfo;
  load(signal: AbortSignal): Promise<{ backend: "webgpu" | "wasm"; warmupMs: number }>;
  run(input: Input): Promise<Output>;
  dispose(): void;
}
```

A provider without a licence that permits redistribution, or without an evaluation report, cannot ship. Some popular detectors use AGPL licences, whose effect depends on how this project itself is licensed, so the project licence should be settled before a model is chosen.

**Optional language models.** Gemma and Qwen are candidates for explaining a reviewed clip after a rally. Neither is needed for any requirement, both are large downloads for a phone, and neither may decide a call. They stay out until ball tracking works.

## 8. Hosting

Any static host works for Phase 1. Two constraints appear later:

| Constraint | Detail | Handling |
|---|---|---|
| File size | Cloudflare Pages limits each file to 25 MiB. The WebGPU runtime files in onnxruntime-web 1.31.1 are 27.4 and 28.2 MiB; the plain WebAssembly file is 14.2 MiB and the JSPI one 17.1 MiB | Decide in Phase 0, together with the runtime version: 1.31.1 is not settled, because of open iOS 26 bug reports ([DEVICE_COMPATIBILITY.md](DEVICE_COMPATIBILITY.md) §4). Options are another version, a smaller custom build, a different host, or the JSPI build if target browsers support it |
| Security headers | Multi-threaded WebAssembly needs cross-origin isolation (`COOP: same-origin` with `COEP`). Google's sign-in pop-up can break under that setting, because it needs to talk to the page that opened it | Put Google sync on its own page with different headers, and move between the two with a full page load |

Decision (JM, 2026-12-25): **Cloudflare**. The dashboard set the project up as a Worker with static files, which `wrangler.jsonc` configures and which Cloudflare rebuilds when `main` changes. The table above gives limits for Cloudflare Pages; check the Workers limits before Phase 3. Cloudflare was recommended because it lets us set headers and GitHub Pages does not document a way to. GitHub Pages also has a 100 GB per month soft bandwidth limit. Nothing in the code depends on the host, and Phase 1 needs neither header.

## 9. Offline and updates

- The service worker precaches the app shell. Models are separate, versioned downloads, fetched only when the user turns on camera features.
- A new version waits until no match is in progress, then asks to reload.
- Database migrations are forward-only, tested against saved copies of every earlier version.
- The app requests persistent storage and encourages installation to the home screen after the first finished match.

## 10. Google Sheets

- Browser-only sign-in with short-lived access tokens. There is no refresh token without a server, so users sometimes need to tap "Sync" and approve again. Background sync cannot be promised.
- Permission requested: `drive.file` only, which Google classes as non-sensitive. The app can see only files it created or that the user explicitly opened with it.
- The app creates the workbook. Choosing an existing one would need Google's file picker and is deferred.
- The token stays in memory and is never saved.
- Google's own sign-in library opens a pop-up. Google discourages the alternative, a redirect without its library, so that is used only if the pop-up fails in the installed iPhone app. Opening the sync in Safari instead would not help, because Safari and an installed app do not share saved matches.
- While the client ID in `apps/web/src/sync/config.ts` is empty, the app does not offer the sync.
- Row writes are matched on record ID, so a retry updates a row rather than adding a second. Details are in [DATA_MODEL.md](DATA_MODEL.md) §7.

## 11. Simplifications from the brief

| Brief | Decision | Why |
|---|---|---|
| OpenCV.js or lightweight geometry | Own small geometry module | The OpenCV.js file is about 13 MB; a homography from marked points needs a few dozen lines. Revisit if automatic court detection needs more |
| MediaPipe | Phase 5 only | Needed for player pose, not for scoring or line calls |
| Twelve packages | Created when first needed | Avoids placeholders |
| Gemma 4 and Qwen | Evaluated, not planned in | No requirement depends on them |
| Capacitor | Kept as a fallback with a written trigger (below) | A second platform doubles testing |
| Python and PyTorch | `ml/` folder only | Never part of the app |

**Trigger for going native:** Phase 0 or 3 shows that browsers on target phones cannot deliver the frame rate, exposure control or sustained speed that a validated rule needs, and a native test on the same phone can. Because the engines import no browser API, a native shell replaces only `camera-engine` and the providers.

## 12. Security

- Strict content security policy. The match page may connect only to its own origin; only the sync page may contact Google. This makes "video is not uploaded" a technical restriction as well as a promise.
- No secrets in the code. An OAuth client ID is public by design and is restricted by origin in Google's console.
- Model files are checked against a known hash before use.
- Player names are treated as untrusted text, including in CSV and Sheets, where a leading `=`, `+`, `-` or `@` could run as a formula.
- Dependencies are pinned by lockfile and checked in CI.

## Sources

- [2027 USA Pickleball rulebook](https://usapickleball.org/wp-content/uploads/usa-pickleball-official-rulebook-2027.pdf) (line width 3.A.4.e, court size 3.A.1)
- [Cloudflare Pages limits](https://developers.cloudflare.com/pages/platform/limits), [GitHub Pages limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits)
- [Google token model](https://developers.google.com/identity/oauth2/web/guides/use-token-model), [Drive scopes](https://developers.google.com/workspace/drive/api/guides/api-specific-auth), [Google sign-in setup and pop-up headers](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid?hl=en)
- Runtime and OpenCV.js sizes read from the npm packages onnxruntime-web 1.31.1 and @techstark/opencv-js 5.0.0-release.1
