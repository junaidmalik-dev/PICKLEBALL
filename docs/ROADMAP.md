# Roadmap

Status: draft for review, 2026-12-25. Phases end when their exit conditions are met. No dates are given, because Phase 0 decides how large the camera work is.

## Order of work

```mermaid
flowchart LR
  P0[0 Feasibility] --> P3[3 Camera]
  P1[1 Manual scoring app] --> P2[2 Google Sheets]
  P1 --> P3
  P3 --> P4[4 Line calls] --> P5[5 Advanced rules] --> P6[6 Production]
  P2 --> P6
  P1 -. early public release .-> U[Players]
```

Phases 0 and 1 can run side by side. Phase 1 has no dependence on any model, so a weak Phase 0 result delays nothing in it. Phase 1 can also be released to players on its own.

## Phase 0: Technical feasibility

**Needs from JM:** phone footage of real matches (see the filming list at the end of this section).

- Test ball detection and tracking candidates on that footage.
- Compare mount positions and heights, starting with behind the baseline against beside the net.
- Measure what target phones deliver in the browser: resolution, frame rate, model speed over 30 minutes.
- Confirm licences.
- Try analysis just after the rally before live tracking.
- Choose a model runtime version that is stable on iOS 26, and settle its 25 MiB file question in [ARCHITECTURE.md](ARCHITECTURE.md) §8.

**Exit:** a feasibility report with a decision for each line: worth automating, review only, or not possible from one phone. If no line is worth automating, Phases 4 and 5 are reconsidered with JM before any more camera work.

**Filming list:** see [MODEL_EVALUATION.md](MODEL_EVALUATION.md) §8. The first look needs about 40 minutes of filming, including balls dropped at measured spots near each line. It is enough to compare options, not to validate a rule.

## Phase 1: Application foundation

**Status, 2026-12-25:** all five slices are built and pass their automated tests. The real-phone and real-match conditions are still open. See the [report](reports/phase-1.md).

Built in slices, each usable:

1. Repository, checks in GitHub Actions, scoring reducer with the examples in [TEST_PLAN.md](TEST_PLAN.md) §2
2. Side-out doubles from setup to game over, with undo and saved state
3. Singles, rally scoring, longer matches, corrections, end changes, time-outs
4. Voice, accessibility, install, offline
5. History, export, import, deletion

**Exit:** all Phase 1 requirements met; tests pass; ten real matches scored on a real iPhone and Android phone with no error caused by the app.

## Phase 2: Google Sheets

**Status, 2026-12-26:** live. JM copied a match to a real Google Sheet and reports that it works. The duplicate, offline and expired sign-in tests have passed only against a stand-in for Google, so the exit condition is not met yet. See the [report](reports/google-sheets.md).

**Needs from JM:** a Google Cloud project for the sign-in client, and a published privacy policy page.

- Try Google sign-in inside the installed iPhone app first. If the pop-up does not work there, use a redirect instead ([ARCHITECTURE.md](ARCHITECTURE.md) §10). The rest was built first, because the trial needs JM's client ID.
- Workbook creation, queue, matching by record ID, expired sign-in, statistics.

**Exit:** the duplicate, offline and expired sign-in tests pass against a real workbook.

## Phase 3: Camera intelligence

**Status, 2026-12-26:** started early, at JM's request, with live video and recording on the match screen. Nothing else in this phase is built. See the [report](reports/live-video.md).

**2026-12-26:** scoring from called scores was added at JM's request, as a trial. See the [report](reports/voice-calls.md).

- Capture, frame timing, device check and metrics
- Manual calibration first, then assisted
- Movement detection and recalibration
- The ball tracker chosen in Phase 0, bounce estimates, clip buffer

**Exit:** calibration error and tracking coverage measured on real devices; manual scoring unaffected when the camera fails. No calls are shown to players yet.

## Phase 4: AI line calls

- Rule engine for the lines Phase 0 found workable, and service landing
- Observation runs, then assisted calls, then automatic calls, by the gates in [TEST_PLAN.md](TEST_PLAN.md) §6

**Exit:** at least one rule at `assist` or above with a published evaluation report.

## Phase 5: Advanced officiating

Player tracking, kitchen faults, service foot faults, two-bounce rule and double bounce, in an order set by [RULES_MATRIX.md](RULES_MATRIX.md). Each passes the same gates or stays with people. Optional language-model review is evaluated here.

**Exit:** every rule in the matrix is validated, assisted or marked as human review.

## Phase 6: Production readiness

Device matrix, outside accessibility check, privacy and security review, performance work, Google app verification, public launch.

**Exit:** no open high-severity issue; published limits for each rule and device.

## End of every phase

Run the tests, publish the real results, list unresolved issues, update the documents, and write down the next steps.
