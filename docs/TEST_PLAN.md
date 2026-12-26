# Test plan

Status: draft for review, 2026-12-25. Tests are written in the same phase as the code they cover.

## 1. Layers

| Layer | Tool | Covers | From phase |
|---|---|---|---|
| Unit | Vitest | Scoring, rules, geometry, phrasing, row mapping | 1 |
| Property | Vitest + fast-check | Random match sequences never break the invariants in §3 | 1 |
| State machine | Vitest | Every allowed and forbidden transition, undo and correction | 1 |
| Integration | Vitest + in-memory IndexedDB | Log, folding, recovery, migrations, sync queue | 1 |
| End-to-end | Playwright (Chromium and WebKit, phone-sized) | Setup to finished match, offline, reload | 1 |
| Accessibility | axe in Playwright, plus manual VoiceOver and TalkBack | WCAG 2.2 AA | 1 |
| Recorded video | Fixed clips with labelled events | Vision and rule regressions | 3 |
| Model evaluation | Python in `ml/` | Accuracy on held-out matches | 0 |
| Real device | Checklist on physical phones | Camera, heat, battery, interruptions | 1 |

Playwright's WebKit is not iPhone Safari. Camera behaviour, storage deletion, speech, installation and Google sign-in need real phones.

## 2. Scoring examples

These become the first tests. Team A is A1 and A2, Team B is B1 and B2; A1 and B1 start on the right, and A serves first. The expected values were produced by a small trial version of the reducer in [DATA_MODEL.md](DATA_MODEL.md) §4. Each row was then checked separately against Sections 4, 5 and 14 of the 2027 rulebook, also by Claude. A person who knows the rules has not checked them yet.

**Doubles, side-out scoring**

| Rally won by | Call | Server | Serves from |
|---|---|---|---|
| (start) | 0-0-2 | A1 | right |
| A | 1-0-2 | A1 | left |
| A | 2-0-2 | A1 | right |
| B | 0-2-1 | B1 | right |
| B | 1-2-1 | B1 | left |
| A | 1-2-2 | B2 | right |
| A | 2-1-1 | A1 | right |
| B | 2-1-2 | A2 | left |
| replay | 2-1-2 | A2 | left |
| B | 1-2-1 | B2 | right |

**Doubles, rally scoring**

| Rally won by | Call | Server | Serves from |
|---|---|---|---|
| (start) | 0-0 | A1 | right |
| A | 1-0 | A1 | left |
| B | 1-1 | B2 | right |
| B | 2-1 | B2 | left |
| A | 2-2 | A1 | right |

**Singles, side-out scoring**

| Rally won by | Call | Server | Serves from |
|---|---|---|---|
| (start) | 0-0 | A | right |
| A | 1-0 | A | left |
| A | 2-0 | A | right |
| B | 0-2 | B | right |
| B | 1-2 | B | left |

Also covered: 10-10 continuing to a two-point lead; win-by-1; games to 7, 11, 15 and 21; end changes at 4, 6, 8 and 11; best of three and five; a different starting server between games; a technical-foul point that wins the game; a kitchen fault called after the rally was recorded.

## 3. Invariants

Checked on thousands of random rally sequences.

1. A rally changes the total score by 0 or 1; in rally scoring by exactly 1, unless replayed.
2. In side-out scoring only the serving team's score can rise.
3. The server always belongs to the serving team.
4. In doubles, every service turn after a side out starts from the right.
5. A server who wins a point changes sides.
6. Folding the same log twice gives the same state.
7. Undo followed by redo gives the original state.
8. Adding the same event twice changes nothing.
9. No observation, on its own, changes a score.

## 4. Conditions named in the brief

| Condition | Test | Expected result |
|---|---|---|
| Poor lighting | Clips recorded at dusk and indoors | More reviews, no rise in wrong calls |
| Frame loss | Remove frames from clips, including around the bounce | REVIEW_REQUIRED when the bounce is not covered |
| Obstructed players or ball | Labelled clips with blocking | REVIEW_REQUIRED or NO_CALL |
| Camera movement | Shift and rotate a clip midway; nudge a real tripod | Camera calls pause, scoring continues |
| Internet loss | Offline from match start, and dropped mid-sync | Match unaffected; sync resumes without duplicates |
| Browser interruption | Reload, close, incoming call, lock screen, low battery | Exact state restored |
| Model fails to load | Block or corrupt the file, refuse WebGPU | Clear message, manual mode works |
| Low-powered device | Oldest supported phone; CPU slowdown | Camera features withheld, manual mode smooth |
| Expired authorization | Expired token at the start and middle of a sync | Prompt to sign in; queue kept |
| Duplicate sync | Drop the reply after Google saves; two tabs; retry | One row per record ID |
| Disputed call | Overturn an automatic call, before and after the next rally | Score corrected, both decisions in the history |

## 5. Video data

- Split by whole match. Clips from one match never appear in both training and test sets. Where possible, also hold out whole venues and phone models.
- Each clip records venue, lighting, phone, lens, resolution, frame rate, mount height and position, ball colour, court colour, and consent from the people filmed.
- Bounce position needs a reference better than the phone being tested: a second camera close to the line, labelled by two people working separately. Bounces they disagree on are marked disputed and reported separately.
- The final test set is used once per release candidate. Tuning uses a separate validation set.

## 6. When a rule can make automatic calls

A model's own confidence is not evidence of accuracy. A rule moves up one stage at a time.

| Move | Evidence needed (proposed) |
|---|---|
| off → observe | Unit tests and recorded-video tests pass; model licence confirmed |
| observe → assist | At least 5 independent matches; the reasons for wrong calls are understood and documented |
| assist → auto | At least 10 independent matches never used for tuning, and the lower 95% confidence bound on precision is at least 98% |

What 98% costs: with no wrong calls at all, it takes about 149 calls in a row to support it. For 99% it takes about 299. One mistake raises both. Clear calls and close calls are reported separately, because a high average can hide poor results on close ones.

Every report includes:

- precision for IN, OUT and FAULT, with confidence intervals adjusted for calls grouped by match
- coverage (the share of real events that got a call) and the review rate
- calibration: whether calls given 95% probability are right about 95% of the time
- results by line, camera position, phone, frame rate and lighting

A new model version, a changed threshold or a new camera position starts again at `observe`.

## 7. Real devices

Phase 1 needs at least one iPhone and one Android phone, each tested in the browser and installed to the home screen. The model list and minimum versions belong to [DEVICE_COMPATIBILITY.md](DEVICE_COMPATIBILITY.md). For camera phases, each device runs a full 30-minute session outdoors, recording frame rate, latency, temperature warnings and battery use.

### Called scores

On each phone, on a real court: turn on "Voice", play one game with the server calling the score, and count calls made, calls caught, wrong changes and calls that needed a tap. Repeat with the app installed, with video on, with another court in play, and with the phone at both ends. Note how long the first start takes and whether the phone gets hot.

## 8. Reporting

Each phase ends with a short report in `docs/reports/`: commands run, tests passed and failed, devices used, unresolved issues and next steps. Skipped or failing tests are listed, never left out.
