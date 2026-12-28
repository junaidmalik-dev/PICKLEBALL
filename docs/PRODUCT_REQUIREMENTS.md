# Product requirements

Status: draft for review, 2026-12-25. Owner: JM.

## 1. What we are building

A free web app that turns a phone on a tripod into a pickleball scorekeeper and, where the evidence supports it, a line judge. A recreational player with no technical knowledge should be able to start a match without help.

The app has to be worth using with the camera switched off. Manual scoring that always knows the score, the server and the correct side is the first release. Camera calls are added to it one rule at a time, each only after it has been measured.

## 2. Who it is for

| User | Need |
|---|---|
| Recreational player | Settle "what's the score, whose serve?" without thinking about it |
| Player acting as scorekeeper | Large buttons, one tap per rally, easy undo |
| Group organiser | Match history and export, optionally in Google Sheets |
| Player with low vision or hearing loss | Spoken calls and matching on-screen calls |

Not a target: sanctioned tournament officiating. The app must not suggest that its calls are official USA Pickleball rulings.

## 3. Fixed constraints

These come from the project brief and are not open for trade-off.

- Free, with no subscription, no account and no paid AI service.
- Works offline once loaded. No cloud processing during a match.
- An ordinary phone and tripod only. iPhone and Android where technically feasible.
- Google Sheets is optional. Video is never uploaded automatically.
- Unfinished or unvalidated detection is never shown as working.
- A model never changes a score. An uncertain call goes to a person.

## 4. Officiating modes

| Mode | What the camera does | Who ends the rally |
|---|---|---|
| Manual | Nothing, unless the user turns on live video, which only shows the picture | A person taps |
| AI-assisted | Suggests a call with its evidence | A person confirms or rejects |
| Validated automatic | Announces and applies calls for rules that passed validation; everything else behaves as assisted | The app for validated rules, a person for the rest |

A mode is offered only when at least one rule supports it on that device. Until then it is absent from setup, not shown greyed out as "coming soon".

**Observation** is a setting for test matches, not a mode for players: the app records what it would have called, stays silent, and compares it with the human call afterwards. Every rule must go through it.

## 5. Requirements

Phase numbers refer to [ROADMAP.md](ROADMAP.md).

### Match setup

| ID | Requirement | Phase |
|---|---|---|
| R1 | Open in a browser or as an installed app; the first screen offers "New match" and, if one is unfinished, "Resume" | 1 |
| R2 | Choose singles or doubles | 1 |
| R3 | Enter names, or skip and get "Team 1 / Team 2" | 1 |
| R4 | Choose side-out or rally scoring, points to win, win-by margin, number of games, and starting server. Defaults: doubles, side-out, one game to 11, win by 2 | 1 |
| R5 | A match with the defaults starts in three taps or fewer from the first screen | 1 |
| R44 | From a finished match, set up another with the same players and rules in one tap | 1 |
| R6 | Choose an officiating mode, limited to what the device and validation support | 3 |
| R39 | Before a camera mode starts, say in one sentence that camera calls are a house rule and ask that all players agree. In games without a referee, the rulebook lets players call only kitchen and service foot faults on opponents (9.B.3, 9.B.4) | 4 |
| R40 | Optional per-player setting for wheelchair play and a two-bounce allowance, so the app does not call false faults | 4 |

### Info page

| ID | Requirement | Phase |
|---|---|---|
| R43 | A public page at `/about` says in plain words what the app does, how to get it, and what it cannot do yet. Update it whenever a feature is added or its limits change | 1 |

### Live match

| ID | Requirement | Phase |
|---|---|---|
| R7 | Show both scores, serving team, server number where the format has one, server name, and which side to serve from | 1 |
| R8 | End a rally with one tap anywhere on the panel of the side that won it | 1 |
| R9 | Undo the last action with one tap, repeatedly | 1 |
| R10 | Set the score, server or positions directly when they are wrong; the correction stays in the history | 1 |
| R11 | Replay a rally with no point awarded | 1 |
| R12 | Announce the score in the official call order using the phone's voice; can be muted, and always has an on-screen equivalent | 1 |
| R13 | Prompt for end changes, time-outs, game end and match end | 1 |
| R14 | Keep the screen awake during a match where the browser allows it, and say so where it does not | 1 |
| R15 | Recover the exact match state after a crash, refresh, phone call or flat battery | 1 |

### Camera

| ID | Requirement | Phase |
|---|---|---|
| R16 | Explain why the camera is needed before asking for permission; a refusal returns the user to manual scoring | 3 |
| R17 | Check the device and state plainly what it can and cannot support | 3 |
| R18 | Guide phone placement with a picture and live feedback | 3 |
| R19 | Calibrate the court by dragging markers onto line intersections, with automatic suggestions where they are reliable | 3 |
| R20 | Report calibration error in centimetres and refuse camera calls when it is too large | 3 |
| R21 | Detect that the phone moved, pause camera calls, and offer recalibration while manual scoring continues | 3 |
| R41 | Show live video beside the score during a match when the user asks for it, with the measured size and frame rate. It makes no calls | 3 |
| R42 | Record that video on the phone only when the user taps Record, with sound only if chosen, and let them save or delete it. What was recorded before a failure is kept | 3 |
| R22 | Save short replay clips locally around calls and show them for review | 3 |

### Calls

| ID | Requirement | Phase |
|---|---|---|
| R23 | Every camera call ends as IN, OUT, FAULT, NO_CALL, REVIEW_REQUIRED or REPLAY | 4 |
| R24 | REVIEW_REQUIRED never stops play and never changes the score; the players decide, and a ball nobody can call out is in | 4 |
| R25 | Any call can be overturned, and the overturn is recorded | 4 |
| R26 | Each call shows the rule, the reason and the evidence behind it | 4 |

Which rules can be detected, and how, is defined in [RULES_MATRIX.md](RULES_MATRIX.md).

### Data

| ID | Requirement | Phase |
|---|---|---|
| R27 | Save matches on the device automatically | 1 |
| R28 | Browse past matches and basic statistics | 1 |
| R29 | Export JSON (complete, can be imported again) and CSV | 1 |
| R30 | Delete one match, or everything, from the device | 1 |
| R31 | Sync to a Google Sheets workbook the app creates in the user's own Drive, only after they opt in | 2 |
| R32 | Sync survives lost internet, expired sign-in and repeated attempts without duplicate rows | 2 |

JSON and CSV export moved from Phase 2 to Phase 1. iPhone browsers can delete a website's stored data after a period without use (see [PRIVACY.md](PRIVACY.md)), so users need a way to keep a copy from the first release.

### Accessibility

| ID | Requirement | Phase |
|---|---|---|
| R33 | WCAG 2.2 AA for all screens | 1 |
| R34 | Main score digits at least 25% of screen height in landscape | 1 |
| R35 | Live-play buttons at least 64 × 64 CSS pixels | 1 |
| R36 | Score changes and calls reach screen readers through live regions | 1 |
| R37 | No information carried by colour or sound alone; reduced-motion respected | 1 |
| R38 | Usable in landscape and portrait, from 360 px wide | 1 |

## 6. Quality targets

The numbers below are proposals for JM to accept or change. None has been measured.

| Target | Proposed value |
|---|---|
| Tap to updated score on a mid-range phone | Under 100 ms |
| Loss of confirmed rallies after a forced close | None |
| First load on 4G, manual scoring only | Under 1 MB transferred |
| Offline start after the first visit | Works in airplane mode |
| Promotion of a rule to automatic | Validation gate in [TEST_PLAN.md](TEST_PLAN.md) §6 |

## 7. Out of scope

- Player accounts, social features, rankings, tournament brackets
- Live streaming or remote viewing
- Two or more cameras working together (may be reconsidered after Phase 0)
- Automatic calls that depend on intent or judgment, such as distraction or hindrance
- Native apps, unless browser testing shows a documented requirement cannot be met

## 8. Success measures

With no analytics, success is measured through testing sessions rather than tracking.

- Five players who have never seen the app each start and finish a scored game without help.
- Ten complete real matches are scored with no wrong score, server or side that the app caused.
- For each camera rule: precision, coverage and review rate on matches never used for training or tuning.
