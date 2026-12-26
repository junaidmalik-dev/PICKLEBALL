# Rules matrix

How each pickleball rule maps to what a phone on a tripod could observe, and who makes the call when it can't.

- **Source:** 2027 USA Pickleball Official Rulebook ([PDF](https://usapickleball.org/wp-content/uploads/usa-pickleball-official-rulebook-2027.pdf)) and its [change document](https://usapickleball.org/docs/rules/USAP-Rulebook-Change-Document.pdf), both linked from the [official rules page](https://usapickleball.org/rules/), which says the 2027 version was published on 12/22/2026. Read on 2026-12-25.
- **In force:** [The Dink reports](https://www.thedinkpickleball.com/usa-pickleball-2027-rulebook/) a start date of January 1, 2027. The rulebook itself does not print one. Until then the 2026 edition applies.
- **Status:** 14 scoring, position and time-out rows work in manual scoring, two of them partly. No camera rule is built and no detection accuracy has been measured. Every stage and threshold below is a plan.
- **Wording:** paraphrased. The rulebook forbids copying without written consent, so cite numbers and do not paste its text into the repository. The rulebook wins wherever a paraphrase differs.

## Summary

There are 77 rows. The highest stage planned for each is:

| Stage | Rows | Meaning |
|---|---|---|
| auto | 27 | The app may apply it. 16 of these are scoring and game logic with no camera involved. The other 11 use the camera or voice and must first pass validation. |
| assist | 18 | The app suggests, a person confirms. |
| observe | 6 | Logged silently and compared with human calls. Not shown as a call. |
| manual only | 26 | A person decides. The app records it and applies the consequence. |

A feature flag's current stage can be `off`, `observe`, `assist`, `auto` or `manual only`. Everything starts at `off`. The planned stage is a ceiling, not a promise.

The camera rules worth attempting first are clear in/out calls (LIN-RALLY-OUT), serve landing (SRV-IN, SRV-OUT, SRV-NVZ) and double bounces (RAL-DOUBLE-BOUNCE).

## Four things the rulebook forces on the design

### 1. What authority the app has

The rulebook gives software no role. In games without a referee, players may call only kitchen faults and service foot faults on opponents. For any other fault, the player accused has the final say (9.B.3, 9.B.4). An app that announces faults is therefore a house rule that the players agree to.

**Assumption:** match setup says this in one sentence, and AI-assisted and automatic modes need the players' agreement. The app must not claim to be approved for sanctioned play.

### 2. A replay outcome is missing

The brief lists IN, OUT, FAULT, NO_CALL and REVIEW_REQUIRED. The rulebook has a separate result, the replay: no point and no change of server. It applies to hinders, some score and position errors, net failures, and team disagreements over kitchen or foot faults. NO_CALL cannot stand in for it, because NO_CALL means play carries on.

[DATA_MODEL.md](DATA_MODEL.md) can already record a replay, as a rally with no winner. What is missing is a way for the rule engine to call for one.

**Decision (2026-12-25):** `REPLAY` is a sixth outcome in the data model. JM can still reverse this. It adds to the five in the brief and removes none. A `FAULT` names the side at fault, which the data model already does.

### 3. A rally is not final when the ball is dead

A kitchen momentum fault counts after the ball is dead (11.A.2). Fault calls and requests for an opponent's opinion stay open until the next score call starts (8.J, 9.B.2, 9.B.3.a). The rally result should stay provisional until then. Later changes are corrections.

A committed fault makes the ball dead (9.B), so the **earliest** fault decides the rally. If two possible faults are too close in time to order, the outcome is REVIEW_REQUIRED.

### 4. Doubt favors the opponent

A ball that cannot be promptly called out is in (8.E), and an out call needs a visible gap between line and ball (8.F). REVIEW_REQUIRED is an app state, not a rulebook result. If review settles nothing, the ball is in.

## How a line call is decided

Figure 8-1 in the rulebook settles the geometry: only the part of the ball touching the ground counts. A ball that overhangs the line but touches the ground beyond it is out.

1. Detect a bounce. No confirmed bounce means no line call.
2. Estimate the contact time between frames, from the path before and after the bounce.
3. Project the **ground contact patch**, never the center of an airborne ball, onto the calibrated court.
4. Combine calibration, tracking, timing and blur into one position uncertainty.
5. Compare the patch with the **outer** edge of the line. For serves, also compare it with the edge of the kitchen line **farthest from the net**, which is a fault to touch.
6. Call OUT only if the whole uncertainty range is beyond the line. Call IN if the whole range is in. Otherwise REVIEW_REQUIRED. [ARCHITECTURE.md](ARCHITECTURE.md) expresses this as a probability threshold.

Timing matters. A ball moving at 40 mph travels about 12 inches between frames at 60 frames per second, and about 23 inches at 30, against a 2-inch line.

## Court measurements for calibration

| Item | Value | Rule |
|---|---|---|
| Court | 20 ft x 44 ft, measured to the outside of the lines | 3.A.1, 3.A.2 |
| Kitchen | 7 ft from the net on each side, full width, line included | 3.A.2, 3.A.4.c |
| Lines | Should be 2 in wide, all one color | 3.A.4.e |
| Service courts | Include their baseline, sideline and centerline. Exclude the kitchen line. | 3.A.4.f |
| Serving areas | Behind the baseline, between and including the extensions of the sideline and centerline | 3.A.4.g |
| Net height | 36 in at the sidelines, 34 in at the center, each ±0.25 in | 3.B.6, 3.B.7 |
| Net posts | 22 ft apart (inside to inside), ±1 in | 3.B.2 |

Many recreational courts are out of tolerance or share lines with tennis, so measure calibration error on each court and do not assume these values.

## Confidence levels

A model's own confidence score is never enough. These are proposed gates, to be replaced by measured ones.

| Level | Used for | Requirement |
|---|---|---|
| C0 | Logic | No model. Correct when its inputs are confirmed. |
| C1 | Measured events | Unbroken tracking through the event, calibration within its limit, and the decision outside the uncertainty range described above. |
| C2 | Weaker visual evidence | C1 where measurable, plus a person's confirmation. Never applied automatically. |
| Human only | Judgement, or not visible | A person's input. |

**Proposed gate from observe to assist:** results reported on matches the model never saw, including misses and the share of cases sent to review.

**Proposed gate from assist to auto:** at least 99% of the app's calls correct at 95% confidence, for that rule, on that class of device and camera position. With zero errors this takes about 300 independent calls. With any errors it takes more. The reference must be better than the phone, such as a second high-speed camera at the line.


## Overview

Implemented in manual scoring: SCO-SIDEOUT-POINT, SCO-RALLY-POINT, SCO-WIN, SCO-MATCH, SCO-END-CHANGE, SCO-CALL, SCO-PENALTY, SEQ-SINGLES, SEQ-DOUBLES-SERVER, SEQ-DOUBLES-POS, SEQ-RALLY-DOUBLES, SEQ-STARTING-SERVER, ADM-TIMEOUT, ADM-MEDICAL. The two ADM rows are partial. Every other row is **not implemented** today.


**Scoring**

| Id | Rule | 2027 reference | Highest stage planned |
|---|---|---|---|
| [SCO-SIDEOUT-POINT](#sco-sideout-point) | Side-out scoring | 4.A | auto |
| [SCO-NEXT-SERVE](#sco-next-serve) | Rally winner from the next serve | From 4.A, 5.A, 5.B, 14.A | auto |
| [SCO-RALLY-POINT](#sco-rally-point) | Rally scoring | 14.A.1, 14.A.2 | auto |
| [SCO-WIN](#sco-win) | Winning a game | 4.B, 15.C, 15.C.1 and more | auto |
| [SCO-MATCH](#sco-match) | Match format and changing ends between games | 4.C, 15.C.1, 15.C.2 and more | auto |
| [SCO-END-CHANGE](#sco-end-change) | Changing ends during a game | 21.B, 21.B.1, 21.B.2 and more | auto |
| [SCO-CALL](#sco-call) | Announcing the score | 6.B, 6.B.1, 6.B.2 and more | auto |
| [SCO-CALL-DISPUTE](#sco-call-dispute) | Wrong score or no score called | 6.F, 6.F.1, 6.F.2 and more | manual only |
| [SCO-PENALTY](#sco-penalty) | Points from technical fouls | 22.E, 22.E.1, 22.E.2 and more | manual only |

**Serving order and positions**

| Id | Rule | 2027 reference | Highest stage planned |
|---|---|---|---|
| [SEQ-SINGLES](#seq-singles) | Singles serving side | 5.A.1, 5.A.2, 5.A.3 | auto |
| [SEQ-DOUBLES-SERVER](#seq-doubles-server) | First and second server | 5.B, 5.B.2, 5.B.5 and more | auto |
| [SEQ-DOUBLES-POS](#seq-doubles-pos) | Correct doubles positions | 5.B.1, 5.B.3, 5.B.4 | auto |
| [SEQ-RALLY-DOUBLES](#seq-rally-doubles) | Doubles order in rally scoring | 14.A.3, 14.A.4, 14.A.5 | auto |
| [SEQ-MINI](#seq-mini) | Mini-singles sides | 14.B.1.a, 14.B.2 | auto |
| [SEQ-POSITION-CLAIM](#seq-position-claim) | Wrong server, receiver or position | 5.C, 5.C.1, 5.C.1.a and more | assist |
| [SEQ-WRONG-RECEIVER](#seq-wrong-receiver) | Wrong player returns the serve | 5.C.1.c | assist |
| [SEQ-STARTING-SERVER](#seq-starting-server) | Changing the starting server between games | 21.F.3, 24.A | auto |

**Serve**

| Id | Rule | 2027 reference | Highest stage planned |
|---|---|---|---|
| [SRV-FOOT-COURT](#srv-foot-court) | Server steps on the court or baseline | 7.A.2, 7.A.2.a, 9.B.3 | assist |
| [SRV-FOOT-AREA](#srv-foot-area) | Server outside the serving area | 7.A.3, 7.A.3.a, 3.A.4.g | assist |
| [SRV-FOOT-AIR](#srv-foot-air) | Server has no foot on the ground | 7.A.1, 7.A.1.a | observe |
| [SRV-EARLY](#srv-early) | Serve hit before the score call ends | 6.C, 6.C.1 | assist |
| [SRV-10S](#srv-10s) | Ten seconds to serve | 6.D, 6.D.1, 6.D.2 and more | assist |
| [SRV-RELEASE](#srv-release) | Illegal release or added spin | 7.B.1, 7.B.2, 7.B.2.a and more | manual only |
| [SRV-VISIBLE](#srv-visible) | Release hidden from the receiver | 7.B.3, 7.B.3.a, 20.E.2.a | manual only |
| [SRV-VOLLEY-MOTION](#srv-volley-motion) | Volley serve motion | 7.C.1, 7.C.2, 7.C.3 and more | observe |
| [SRV-DROP](#srv-drop) | Drop serve release | 7.D.1, 7.D.2, 7.D.3 and more | observe |
| [SRV-IN](#srv-in) | Serve lands in | 7.E, 8.C, 3.A.4.f | auto |
| [SRV-OUT](#srv-out) | Serve lands out or in the wrong court | 7.E.1, 8.D, 14.B.3 | auto |
| [SRV-NVZ](#srv-nvz) | Serve lands in the kitchen or on its line | 7.E.2, 8.D, 3.A.4.c | auto |
| [SRV-OBJECT](#srv-object) | Serve hits a fixed object or net post | 7.E.3, 13.B.1 | assist |
| [SRV-HIT-PLAYER](#srv-hit-player) | Serve hits a player | 7.E.4, 7.E.5 | assist |

**Line calls**

| Id | Rule | 2027 reference | Highest stage planned |
|---|---|---|---|
| [LIN-RALLY-OUT](#lin-rally-out) | Rally ball in or out | 8.B, 8.E, 8.F and more | auto |
| [LIN-MINI](#lin-mini) | Mini-singles boundaries | 14.B.1.b, 14.B.1.c, 14.B.3 | auto |
| [LIN-PLAYER-CALL](#lin-player-call) | Players making and changing line calls | 8.A, 8.G, 8.G.1 and more | manual only |
| [LIN-APPEAL](#lin-appeal) | Referee and line judge calls | 19.A.1, 19.B, 19.D and more | manual only |

**Rally**

| Id | Rule | 2027 reference | Highest stage planned |
|---|---|---|---|
| [RAL-TWO-BOUNCE-REC](#ral-two-bounce-rec) | Receiver volleys the serve | 10.A, 10.A.1 | auto |
| [RAL-TWO-BOUNCE-SRV](#ral-two-bounce-srv) | Serving side volleys the return | 10.A, 10.A.2 | auto |
| [RAL-DOUBLE-BOUNCE](#ral-double-bounce) | Ball bounces twice | 10.B, 10.B.1 | auto |
| [RAL-OWN-SIDE](#ral-own-side) | Shot does not cross the net | 10.C, 10.C.2 | auto |
| [RAL-BODY](#ral-body) | Ball hits a player | 10.C.3 | assist |
| [RAL-OBJECT-BEFORE](#ral-object-before) | Ball hits a fixed object before bouncing | 10.C.4 | assist |
| [RAL-OBJECT-AFTER](#ral-object-after) | Ball bounces in, then hits a fixed object | 10.C.5, 13.B.2 | assist |
| [RAL-ALTER-FLIGHT](#ral-alter-flight) | Blowing or waving at the ball | 10.C, 10.C.6 | manual only |
| [RAL-DOUBLE-HIT](#ral-double-hit) | Ball hit twice by one player | 10.D, 10.D.1 | manual only |
| [RAL-TWO-PLAYERS](#ral-two-players) | Both partners hit the ball | 10.D.2 | assist |
| [RAL-STOP](#ral-stop) | Player stops a live rally | 9.A, 9.A.1 | manual only |
| [RAL-HINDER](#ral-hinder) | Hinder | 9.C, 9.C.1, 9.C.2 and more | manual only |
| [RAL-DISTRACTION](#ral-distraction) | Distracting an opponent | 10.F, 20.I, 20.I.1 | manual only |
| [RAL-BALL-DAMAGE](#ral-ball-damage) | Broken, cracked or soft ball | 10.G, 10.G.1, 10.G.2 and more | manual only |
| [RAL-CONTINUE](#ral-continue) | Things that do not stop play | 10.E, 10.H, 10.I and more | auto |
| [RAL-FAULT-CALL](#ral-fault-call) | Who may call faults, and when | 9.B, 9.B.1, 9.B.2 and more | auto |

**Kitchen (non-volley zone)**

| Id | Rule | 2027 reference | Highest stage planned |
|---|---|---|---|
| [NVZ-CONTACT](#nvz-contact) | Touching the kitchen during a volley | 11.A, 11.A.1, 3.A.4.c | assist |
| [NVZ-MOMENTUM](#nvz-momentum) | Carried into the kitchen after a volley | 11.A.2, 9.B.1 | assist |
| [NVZ-REENTRY](#nvz-reentry) | Volleying before leaving the kitchen | 11.A.3 | assist |

**Paddle**

| Id | Rule | 2027 reference | Highest stage planned |
|---|---|---|---|
| [PAD-ONE](#pad-one) | More than one paddle, or changing paddles | 12.A, 12.A.1 | manual only |
| [PAD-POSSESSION](#pad-possession) | Hitting without holding the paddle | 12.B, 12.B.1 | manual only |
| [PAD-CARRY](#pad-carry) | Catching or carrying the ball | 12.C, 12.C.1 | manual only |

**Net**

| Id | Rule | 2027 reference | Highest stage planned |
|---|---|---|---|
| [NET-IN-PLAY](#net-in-play) | Net touches and shots around the post | 13.A, 13.C | auto |
| [NET-REPLAY](#net-replay) | Net problems that cause a replay | 13.A.1, 13.B.2, 13.J | manual only |
| [NET-SUPPORT](#net-support) | Ball hits net support before crossing | 13.B, 13.B.1 | assist |
| [NET-THROUGH](#net-through) | Ball goes under the net or between net and post | 13.D, 13.D.1, 13.E and more | assist |
| [NET-EARLY-HIT](#net-early-hit) | Hitting the ball before it crosses | 13.F, 13.F.1 | observe |
| [NET-TOUCH](#net-touch) | Player touches the net | 13.G, 13.G.1 | observe |
| [NET-CONTACT-OPPONENT](#net-contact-opponent) | Touching or impeding an opponent | 13.H, 13.H.1, 13.H.2 and more | manual only |
| [NET-CROSS](#net-cross) | Reaching across the net | 13.I, 13.I.1, 13.I.1.a and more | observe |
| [NET-SPIN-BACK](#net-spin-back) | Ball bounces and spins back over the net | 13.I.2, 13.I.2.a, 13.I.2.b | assist |

**Time-outs, conduct and equipment**

| Id | Rule | 2027 reference | Highest stage planned |
|---|---|---|---|
| [ADM-TIMEOUT](#adm-timeout) | Standard time-outs | 21.A, 21.A.1, 21.A.2 and more | auto |
| [ADM-MEDICAL](#adm-medical) | Medical, blood and referee time-outs | 21.C, 21.C.3, 21.C.6 and more | manual only |
| [ADM-CONDUCT](#adm-conduct) | Warnings, technical fouls and forfeits | 22.B, 22.B.10, 22.D and more | manual only |
| [ADM-COACHING](#adm-coaching) | Coaching | 20.G, 20.G.1, 22.B.7 | manual only |
| [ADM-EXTRA-BALL](#adm-extra-ball) | Spare ball seen or dropped | 24.B, 24.B.1 | manual only |
| [ADM-EQUIPMENT](#adm-equipment) | Approved ball, paddle, net and court | 3.B.6, 3.B.7, 3.C and more | manual only |

**Wheelchair and adaptive play**

| Id | Rule | 2027 reference | Highest stage planned |
|---|---|---|---|
| [INC-BOUNCE](#inc-bounce) | Two-bounce allowance | 25.A.9, 25.A.9.a, 25.B.3 and more | auto |
| [INC-WHEEL-SERVE](#inc-wheel-serve) | Wheelchair serve position | 25.A.8, 25.A.8.a, 25.A.8.b and more | manual only |
| [INC-WHEEL-NVZ](#inc-wheel-nvz) | Wheelchair kitchen rules | 25.A.10, 25.A.10.a, 25.A.10.b and more | manual only |
| [INC-SEAT](#inc-seat) | Seat, foot and wheel contact | 25.A.5, 25.A.5.a, 25.A.6 and more | manual only |
| [INC-ASSISTIVE](#inc-assistive) | Crutches, braces and prosthetics | 25.B.2, 25.B.2.a, 25.B.2.b and more | manual only |

## The matrix in full


## Scoring

Pure logic. These rows need a confirmed rally result, never a camera.


### SCO-SIDEOUT-POINT

**Side-out scoring**

| | |
|---|---|
| Official rule reference | 4.A |
| Interpretation | Only the serving side can score, by winning the rally. |
| Required observations | Confirmed rally winner; who was serving |
| Detection method | State reducer |
| Match formats | Singles, doubles, mini-singles |
| Confidence required | C0 |
| Test cases | Server wins: +1. Receiver wins: no score change, serve moves on. Same rally event delivered twice: one change only. |
| Implementation status | Implemented in manual scoring, Phase 1. No camera is involved, so there is no stage flag. Tests: `packages/match-state/test/scoring-examples.test.ts`. Highest stage planned: auto |
| Known limitations | Only as good as the confirmed rally winner. |
| Human review | A person can correct any result; the correction is a new event. |

### SCO-NEXT-SERVE

**Working out who won a rally from the serve that follows**

| | |
|---|---|
| Official rule reference | Follows from 4.A, 5.A, 5.B and 14.A. It is not a rule of its own. |
| Interpretation | The rules fix who serves next, from which side, and what score is called. Read backwards, the next serve shows who won the last rally. |
| Required observations | Singles and rally-scoring doubles: which end serves, and from which side. Side-out doubles: also which partner serves, or the called score. |
| Detection method | `rallyResultsMatching` in `packages/scoring-engine`. It takes readings from the camera or the voice. It does not make them. |
| Match formats | Singles, doubles |
| Confidence required | The logic is exact. The readings need validation by the gates in [TEST_PLAN.md](TEST_PLAN.md) §6. |
| Test cases | First server wins or loses: the next serve comes from the same place, so the partner or the call has to settle it. Tied rally score: the call alone cannot settle it. |
| Implementation status | Logic implemented and tested: `packages/match-state/test/next-serve.test.ts`. **No camera or voice reading feeds it yet, so it does not affect any score.** Stage: off. Highest stage planned: auto |
| Known limitations | The result arrives only at the next serve. The last rally of a game has no next serve, so only a called final score can settle it. A wrong or missed reading carries forward until corrected. It assumes players serve in the correct order. |
| Human review | Needed when no result or more than one result fits, and for the last rally of a game. |

### SCO-RALLY-POINT

**Rally scoring**

| | |
|---|---|
| Official rule reference | 14.A.1, 14.A.2 |
| Interpretation | Optional variation. Whoever wins the rally scores, serving or not. The rulebook calls it provisionally approved. |
| Required observations | Confirmed rally winner; format chosen at setup |
| Detection method | State reducer |
| Match formats | Singles, doubles |
| Confidence required | C0 |
| Test cases | Receiver wins: +1 and side out. Either side can score the winning point. |
| Implementation status | Implemented in manual scoring, Phase 1. No camera is involved, so there is no stage flag. Tests: `packages/match-state/test/scoring-examples.test.ts`. Highest stage planned: auto |
| Known limitations | Section 14 sets no "freeze" on the winning point, so do not add one. |
| Human review | As above. |

### SCO-WIN

**Winning a game**

| | |
|---|---|
| Official rule reference | 4.B, 15.C, 15.C.1, 15.C.2, 15.C.2.d |
| Interpretation | First to the target wins. Section 4 gives no margin. The two-point margin comes from Section 1 (which says "typically") and 15.C. Tournament targets are 11, 15 or 21, with 7 allowed for bad weather. Team play may use win by one. |
| Required observations | Score; target; margin |
| Detection method | State reducer |
| Match formats | All |
| Confidence required | C0 |
| Test cases | 11-9 ends; 11-10 continues; 12-10 ends; win-by-one setting ends at 11-10. |
| Implementation status | Implemented in manual scoring, Phase 1. No camera is involved, so there is no stage flag. Tests: `packages/match-state/test/scoring-examples.test.ts`. Highest stage planned: auto |
| Known limitations | Recreational players use other targets, so target and margin must be settings. |
| Human review | None beyond score correction. |

### SCO-MATCH

**Match format and changing ends between games**

| | |
|---|---|
| Official rule reference | 4.C, 15.C.1, 15.C.2, 21.F.2 (2027: 4.C clarified) |
| Interpretation | Single game, best of 3 or best of 5. The match ends on the match-winning point. Teams swap ends and swap who serves first for each new game. |
| Required observations | Games won; format; first server of last game |
| Detection method | State reducer |
| Match formats | All |
| Confidence required | C0 |
| Test cases | 2-0 in best of 3 ends the match. Game 2 starts with the other team serving. After a match-winning point, further rally events are rejected. |
| Implementation status | Implemented in manual scoring, Phase 1. No camera is involved, so there is no stage flag. Tests: `packages/match-state/test/scoring-examples.test.ts`. Highest stage planned: auto |
| Known limitations | Court ends must flip in the camera mapping too, or every later call is assigned to the wrong team. |
| Human review | Prompt players to confirm ends at each game start. |

### SCO-END-CHANGE

**Changing ends during a game**

| | |
|---|---|
| Official rule reference | 21.B, 21.B.1, 21.B.2, 21.B.3, 21.B.4, 21.B.7, 15.C.2.d |
| Interpretation | Tournament rule for single-game matches and deciding games. Ends change when the leader reaches 6 (to 11), 8 (to 15), 11 (to 21) or 4 (to 7). The same player keeps serving. A missed change is made when noticed and the score stands. |
| Required observations | Score; target; whether this is a single or deciding game |
| Detection method | State reducer prompts |
| Match formats | All (tournament; optional otherwise) |
| Confidence required | C0 |
| Test cases | Leader reaches 6 in a game to 11: one prompt only. Server unchanged. Missed change applied at 8: score unchanged. |
| Implementation status | Implemented in manual scoring, Phase 1. The app prompts; players answer "Changed" or "Not changing". No camera is involved, so there is no stage flag. Tests: `packages/match-state/test/scoring-examples.test.ts`. Highest stage planned: auto |
| Known limitations | Whether the players really swapped ends needs a tap or a player-position check. |
| Human review | Player confirms the swap. |

### SCO-CALL

**Announcing the score**

| | |
|---|---|
| Official rule reference | 6.B, 6.B.1, 6.B.2, 6.C, 14.A.3 |
| Interpretation | Singles: server score, receiver score. Doubles: the same plus server number, starting 0-0-2. Rally scoring uses two numbers in doubles as well. The full call must finish before the serve. |
| Required observations | Score state; players ready |
| Detection method | State reducer drives text-to-speech |
| Match formats | All |
| Confidence required | C0 |
| Test cases | Doubles start announces "zero, zero, two". Rally-scoring doubles announces two numbers. |
| Implementation status | Implemented in manual scoring, Phase 1. Speech has not been tried on a real phone. No camera is involved, so there is no stage flag. Tests: `packages/audio/test/audio.test.ts` and `packages/match-state/test/scoring-examples.test.ts`. Highest stage planned: auto |
| Known limitations | A late or slow voice could itself cause an early-serve fault, so measure speech latency on real phones. If the app calls the score, turn off SRV-EARLY for calls the players did not hear. |
| Human review | Players may call the score themselves and mute the app. |

### SCO-CALL-DISPUTE

**Wrong score or no score called**

| | |
|---|---|
| Official rule reference | 6.F, 6.F.1, 6.F.2, 6.F.3, 6.F.4, 6.G, 6.G.1, 6.G.2, 6.G.3, 6.E.1 (2027: 6.G is new) |
| Interpretation | Stopping play before the return is hit: replay if the score was wrong or not called, fault if it was right. Stopping after the return is hit: fault either way. If the rally finishes, the result stands and the score is corrected. |
| Required observations | Who stopped play; whether the return had been hit; score as called; true score |
| Detection method | Player taps "score question"; the app compares with its own score |
| Match formats | All |
| Confidence required | C0 for the outcome, human for the facts |
| Test cases (none written yet) | Wrong score, stopped before return: replay. Right score, stopped: fault on stopper. No score, stopped after return: fault on stopper. No score, rally finished: result stands. |
| Implementation status | Not implemented (stage: off). Highest stage planned: manual only |
| Known limitations | The app cannot reliably hear what score was called. |
| Human review | A person states who stopped play and when. |

### SCO-PENALTY

**Points from technical fouls**

| | |
|---|---|
| Official rule reference | 22.E, 22.E.1, 22.E.2, 22.E.3, 21.B.6 (2027: 22.E.3 new) |
| Interpretation | Take one point from the offender, or give one to the opponent if the offender has zero. The server does not change. Apply it before recording the rally that just ended. Players move to match the new score, and a point given this way can win the game whoever was serving. |
| Required observations | A person's decision that a technical foul occurred |
| Detection method | Manual score adjustment event |
| Match formats | All (tournament) |
| Confidence required | C0 for the arithmetic |
| Test cases | Offender on 5: becomes 4. Offender on 0: opponent +1. End change already made is not undone. Opponent on 10-0 to 11 gains the point: game over. Serving side recalculated from the new score. |
| Implementation status | Implemented in manual scoring, Phase 1. A person enters it. No camera is involved, so there is no stage flag. Tests: `packages/match-state/test/scoring-examples.test.ts`. Highest stage planned: manual only |
| Known limitations | Conduct cannot be judged by camera. |
| Human review | Always a person. |

## Serving order and positions


### SEQ-SINGLES

**Singles serving side**

| | |
|---|---|
| Official rule reference | 5.A.1, 5.A.2, 5.A.3 |
| Interpretation | Server's score even: serve from the right. Odd: from the left. The server continues until losing a rally. |
| Required observations | Server's score |
| Detection method | State reducer |
| Match formats | Singles |
| Confidence required | C0 |
| Test cases | Server on 0, 1, 2: right, left, right. Side out: side comes from the new server's own score. |
| Implementation status | Implemented in manual scoring, Phase 1. No camera is involved, so there is no stage flag. Tests: `packages/match-state/test/scoring-examples.test.ts`. Highest stage planned: auto |
| Known limitations | None for the logic. |
| Human review | None. |

### SEQ-DOUBLES-SERVER

**First and second server**

| | |
|---|---|
| Official rule reference | 5.B, 5.B.2, 5.B.5, 5.B.6 |
| Interpretation | Both partners serve before a side out, except that the team starting the game gets one server. After a side out, whoever is correctly on the right serves first. |
| Required observations | Score; server number; rally winner |
| Detection method | State reducer |
| Match formats | Doubles (side-out) |
| Confidence required | C0 |
| Test cases | Start 0-0-2, serving team loses: side out. Later, first server loses: second server. Second server loses: side out. |
| Implementation status | Implemented in manual scoring, Phase 1. No camera is involved, so there is no stage flag. Tests: `packages/match-state/test/scoring-examples.test.ts`. Highest stage planned: auto |
| Known limitations | None for the logic. |
| Human review | None. |

### SEQ-DOUBLES-POS

**Correct doubles positions**

| | |
|---|---|
| Official rule reference | 5.B.1, 5.B.3, 5.B.4 (2027: 5.B.3 clarified) |
| Interpretation | Starting server is on the right when the team score is even, left when odd. The partner is the opposite. After the serve and return, partners may stand anywhere on their side. |
| Required observations | Team score; starting server per team |
| Detection method | State reducer shows who should stand where |
| Match formats | Doubles |
| Confidence required | C0 |
| Test cases | Team score 3: starting server on the left. Positions are never flagged once the return is hit. |
| Implementation status | Implemented in manual scoring, Phase 1. Display only. No camera is involved, so there is no stage flag. Tests: `packages/match-state/test/scoring-examples.test.ts`. Highest stage planned: auto |
| Known limitations | Checking that real players match needs player identity, which breaks when partners look alike or cross. |
| Human review | Display only at first; players fix themselves. |

### SEQ-RALLY-DOUBLES

**Doubles order in rally scoring**

| | |
|---|---|
| Official rule reference | 14.A.3, 14.A.4, 14.A.5 |
| Interpretation | One server per team per turn. After a side out, the player correctly on the right for the team's score serves. The server switches sides after each point won. |
| Required observations | Score; format |
| Detection method | State reducer |
| Match formats | Doubles (rally scoring) |
| Confidence required | C0 |
| Test cases | Serving team loses one rally: side out at once. There is no second server and no third number. |
| Implementation status | Implemented in manual scoring, Phase 1. No camera is involved, so there is no stage flag. Tests: `packages/match-state/test/scoring-examples.test.ts`. Highest stage planned: auto |
| Known limitations | The first server for each game is still the designated starting server. |
| Human review | None. |

### SEQ-MINI

**Mini-singles sides**

| | |
|---|---|
| Official rule reference | 14.B.1.a, 14.B.2 |
| Interpretation | Each player's own score sets their side, so the serve may go straight or diagonal. Only that half of each end is in play. |
| Required observations | Both players' scores |
| Detection method | State reducer |
| Match formats | Mini-singles |
| Confidence required | C0 |
| Test cases (none written yet) | 0-0: right to right. 1-0: server left, receiver right. |
| Implementation status | Not implemented (stage: off). Highest stage planned: auto |
| Known limitations | Not in JM's brief. Low priority. |
| Human review | None. |

### SEQ-POSITION-CLAIM

**Wrong server, receiver or position**

| | |
|---|---|
| Official rule reference | 5.C, 5.C.1, 5.C.1.a, 5.C.1.b, 5.C.1.d, 5.C.2 (2027: 5.C.1 changed, 5.C.1.d new) |
| Interpretation | Stopping before the return is hit: replay if the claim is right, fault if it is wrong. Stopping after the return is a fault on the player who stopped. If the rally finishes, the result stands. |
| Required observations | Expected positions; actual server and receiver; who stopped play; whether the return had been hit |
| Detection method | Engine knows the expected positions. Player tracking may warn before the serve. |
| Match formats | Singles, doubles |
| Confidence required | C0 for expected positions; C2 for a pre-serve warning |
| Test cases (none written yet) | Correct claim before return: replay. Wrong claim: fault. Claim after return: fault. Error noticed after rally: result stands. |
| Implementation status | Not implemented (stage: off). Highest stage planned: assist |
| Known limitations | Needs reliable player identity for doubles. A false warning mid-rally would itself disrupt play, so warn only before the score call. |
| Human review | A person confirms the claim. |

### SEQ-WRONG-RECEIVER

**Wrong player returns the serve**

| | |
|---|---|
| Official rule reference | 5.C.1.c (2027: deadline changed) |
| Interpretation | If everyone was correctly placed when the score was called and the receiver's partner returns the serve, the partner commits a fault. It can be called until the next score call starts. |
| Required observations | Player identities at score call; who hit the return |
| Detection method | Player tracking plus contact event |
| Match formats | Doubles |
| Confidence required | C2 |
| Test cases (none written yet) | Partner returns, called after rally: fault. Called after next score call begins: too late. Players were misplaced at score call: rule does not apply. |
| Implementation status | Not implemented (stage: off). Highest stage planned: assist |
| Known limitations | Partner identity swaps are the main failure. |
| Human review | A person confirms. |

### SEQ-STARTING-SERVER

**Changing the starting server between games**

| | |
|---|---|
| Official rule reference | 21.F.3, 24.A (2027: changed) |
| Interpretation | Allowed only if announced before the next game's first score call. If not announced, the change is not allowed; a stopped rally is replayed and a finished rally stands. |
| Required observations | Setup choice for the next game |
| Detection method | Prompt between games |
| Match formats | Doubles (tournament) |
| Confidence required | C0 |
| Test cases | Change entered before the first call: accepted. After it: rejected. |
| Implementation status | Implemented in manual scoring, Phase 1. No camera is involved, so there is no stage flag. Tests: `packages/match-state/test/scoring-examples.test.ts`. Highest stage planned: auto |
| Known limitations | None. |
| Human review | Players enter it. |

## Serve


### SRV-FOOT-COURT

**Server steps on the court or baseline**

| | |
|---|---|
| Official rule reference | 7.A.2, 7.A.2.a, 9.B.3 |
| Interpretation | At the instant of contact, neither foot may touch the court. The baseline is part of the court, so touching it is a fault. |
| Required observations | Serve contact time; both feet positions and ground contact; baseline outer edge |
| Detection method | Pose or foot keypoints, contact timing and calibrated baseline |
| Match formats | All |
| Confidence required | C2, then C1 if it proves accurate |
| Test cases (none written yet) | Toe on baseline at contact: fault. Toe over the line but in the air: no fault. Foot crosses after contact: no fault. |
| Implementation status | Not implemented (stage: off). Highest stage planned: assist |
| Known limitations | Shoe tips are not standard pose keypoints. Height above ground is hard to judge from one camera. The far server is small. |
| Human review | Flag with a clip. Opponents may call this fault under 9.B.3; if teams disagree, replay (9.B.3.b). |

### SRV-FOOT-AREA

**Server outside the serving area**

| | |
|---|---|
| Official rule reference | 7.A.3, 7.A.3.a, 3.A.4.g |
| Interpretation | Neither foot may touch the ground beyond the imaginary extensions of the sideline and centerline for the correct side. The extensions themselves count as inside. |
| Required observations | As SRV-FOOT-COURT, plus the correct serving side |
| Detection method | Foot position against projected extension lines |
| Match formats | All |
| Confidence required | C2 |
| Test cases (none written yet) | Foot on the sideline extension: legal. Foot wholly beyond it: fault. Served from the wrong side: see SEQ-POSITION-CLAIM. |
| Implementation status | Not implemented (stage: off). Highest stage planned: assist |
| Known limitations | The extension is not painted, so calibration error matters more. |
| Human review | Flag with a clip. |

### SRV-FOOT-AIR

**Server has no foot on the ground**

| | |
|---|---|
| Official rule reference | 7.A.1, 7.A.1.a |
| Interpretation | At least one foot must touch the correct serving area at contact. |
| Required observations | Ground contact of both feet at serve contact |
| Detection method | Pose sequence |
| Match formats | All |
| Confidence required | C2 |
| Test cases (none written yet) | Jump serve: fault. One heel raised, toes down: legal. |
| Implementation status | Not implemented (stage: off). Highest stage planned: observe |
| Known limitations | Small foot-to-ground gaps are not visible at phone resolution. |
| Human review | Review only. |

### SRV-EARLY

**Serve hit before the score call ends**

| | |
|---|---|
| Official rule reference | 6.C, 6.C.1 |
| Interpretation | Fault on the server if the serve is hit while the score is being called. |
| Required observations | Serve contact time; end time of the score call |
| Detection method | Compare serve contact with the app's own speech end time |
| Match formats | All |
| Confidence required | C1 on timing |
| Test cases (none written yet) | Contact clearly before speech ends: fault candidate. Contact after: legal. Within timing error: no call. |
| Implementation status | Not implemented (stage: off). Highest stage planned: assist |
| Known limitations | Works only when the app calls the score. Speaker delay is device dependent. |
| Human review | Flag only. |

### SRV-10S

**Ten seconds to serve**

| | |
|---|---|
| Official rule reference | 6.D, 6.D.1, 6.D.2, 22.B.10 (2027: 6.D.1 and 22.B.10 changed) |
| Interpretation | Serve within 10 seconds of the end of the score call. Section 6 gives no fault for exceeding it. In officiated play the referee stops play: a verbal warning and a new score call the first time, a technical warning after that. Repositioning, or interference that stops the server retrieving a mishandled ball, restarts the clock. |
| Required observations | End of score call; serve contact |
| Detection method | Timer |
| Match formats | All |
| Confidence required | C0 for the timer, C1 for serve contact |
| Test cases (none written yet) | 9.5 s: nothing. 10.5 s: reminder, never a fault. Side changed after call: clock restarts. |
| Implementation status | Not implemented (stage: off). Highest stage planned: assist |
| Known limitations | Easy to misreport as a fault. It is not one. |
| Human review | Show a timer. Warnings are given by a person. |

### SRV-RELEASE

**Illegal release or added spin**

| | |
|---|---|
| Official rule reference | 7.B.1, 7.B.2, 7.B.2.a, 20.E.1.d, 20.E.1.e, 20.E.2.b, 20.E.2.c (2027: deadline clarified) |
| Interpretation | Release with one hand or off the paddle, without adding spin. In player-run play, the receiver may call a replay for added spin before returning. A referee may call a fault. |
| Required observations | Hand and ball detail during release |
| Detection method | None proposed |
| Match formats | All |
| Confidence required | Human only |
| Test cases (none written yet) | Receiver calls it before the return: replay. After: play stands. |
| Implementation status | Not implemented (stage: off). Highest stage planned: manual only |
| Known limitations | Finger action and spin are not visible at normal phone distance and frame rate. |
| Human review | Receiver or referee decides. |

### SRV-VISIBLE

**Release hidden from the receiver**

| | |
|---|---|
| Official rule reference | 7.B.3, 7.B.3.a, 20.E.2.a (2027: clarified) |
| Interpretation | If the server or their partner blocks the view, the receiver may ask for a re-serve before returning. The receiver's own partner blocking does not count. |
| Required observations | The receiver's line of sight |
| Detection method | None proposed |
| Match formats | All |
| Confidence required | Human only |
| Test cases (none written yet) | Claim before return: replay. Blocked by receiver's partner: no replay. |
| Implementation status | Not implemented (stage: off). Highest stage planned: manual only |
| Known limitations | The camera does not see what the receiver sees. |
| Human review | Receiver decides. |

### SRV-VOLLEY-MOTION

**Volley serve motion**

| | |
|---|---|
| Official rule reference | 7.C.1, 7.C.2, 7.C.3, 7.C.5, 20.E.1.a, 20.E.1.b, 20.E.1.c (2027: 20.E.1.a reworded) |
| Interpretation | At contact the paddle must clearly be moving upward, the paddle head must clearly not be above the wrist joint, and the ball must clearly be no higher than the waist. Any breach is a fault. |
| Required observations | Paddle path; wrist, waist, paddle-head and ball height at contact |
| Detection method | Pose plus paddle tracking around contact |
| Match formats | All |
| Confidence required | C2 |
| Test cases (none written yet) | Clear sidearm serve above waist: flagged. Borderline: no call. Drop serve with the same motion: legal. |
| Implementation status | Not implemented (stage: off). Highest stage planned: observe |
| Known limitations | Paddle is blurred at contact. "Waist" is not a measured point. Three separate checks, each weak from one view. |
| Human review | Observation data only until proven. Opponents have no power to enforce this fault in player-run games (9.B.4). |

### SRV-DROP

**Drop serve release**

| | |
|---|---|
| Official rule reference | 7.D.1, 7.D.2, 7.D.3, 7.D.4, 7.D.6, 20.E.1.f, 20.E.1.g |
| Interpretation | Ball must be dropped from an unaided height without being pushed in any direction. Any number of bounces, anywhere on the playing surface. The motion limits of 7.C do not apply. |
| Required observations | Ball path from hand to first bounce; height of release |
| Detection method | Ball tracking close to the server |
| Match formats | All |
| Confidence required | C2 |
| Test cases (none written yet) | Dropped, bounces twice, then hit: legal. Thrown down: flagged. |
| Implementation status | Not implemented (stage: off). Highest stage planned: observe |
| Known limitations | Small pushes look like drops. First tell a drop serve from a volley serve, or SRV-VOLLEY-MOTION gives false flags. |
| Human review | Observation only. |

### SRV-IN

**Serve lands in**

| | |
|---|---|
| Official rule reference | 7.E, 8.C, 3.A.4.f (2027: 8.C renumbered) |
| Interpretation | The serve must clear the kitchen and land in the correct service court. Its baseline, sideline and centerline count as in. Touching the net on the way is fine, and there is no let. |
| Required observations | Serve event; first bounce point; correct target court; line edges |
| Detection method | Bounce localisation on the calibrated court |
| Match formats | All |
| Confidence required | C1 |
| Test cases (none written yet) | On the centerline: in. On the baseline: in. Clips the net and lands in: in, play on. |
| Implementation status | Not implemented (stage: off). Highest stage planned: auto |
| Known limitations | See LIN-RALLY-OUT. |
| Human review | Review when the bounce is within the uncertainty band. |

### SRV-OUT

**Serve lands out or in the wrong court**

| | |
|---|---|
| Official rule reference | 7.E.1, 8.D, 14.B.3 (2027: 8.D renumbered) |
| Interpretation | Landing outside the correct service court is a fault on the server. |
| Required observations | As SRV-IN |
| Detection method | As SRV-IN |
| Match formats | All |
| Confidence required | C1 |
| Test cases (none written yet) | Wrong side of the centerline by a clear gap: fault. Long by a clear gap: fault. Touching the outside edge of a line: in. |
| Implementation status | Not implemented (stage: off). Highest stage planned: auto |
| Known limitations | Near the centerline and far baseline, depth error is largest when the camera is behind a baseline. |
| Human review | As SRV-IN. |

### SRV-NVZ

**Serve lands in the kitchen or on its line**

| | |
|---|---|
| Official rule reference | 7.E.2, 8.D, 3.A.4.c (2027: 8.D renumbered) |
| Interpretation | The kitchen line belongs to the kitchen, so a serve touching it is a fault. This is the one line that counts against the hitter. |
| Required observations | As SRV-IN |
| Detection method | As SRV-IN, using the kitchen line edge farthest from the net |
| Match formats | All |
| Confidence required | C1 |
| Test cases (none written yet) | Touches the kitchen line: fault. Lands just beyond the line with no contact: in. A rally ball landing in the kitchen: in. |
| Implementation status | Not implemented (stage: off). Highest stage planned: auto |
| Known limitations | Benefit of the doubt goes to the server, so a call needs clear contact with the line. That is harder to show than a clear gap. |
| Human review | Review when uncertain. |

### SRV-OBJECT

**Serve hits a fixed object or net post**

| | |
|---|---|
| Official rule reference | 7.E.3, 13.B.1 |
| Interpretation | Fault on the server if the serve touches a permanent object before landing, or any net support on either side. |
| Required observations | Ball deflection; object locations |
| Detection method | Sudden path change near a known object |
| Match formats | All |
| Confidence required | C2 |
| Test cases (none written yet) | Hits post: fault. Hits net tape and lands in: legal. |
| Implementation status | Not implemented (stage: off). Highest stage planned: assist |
| Known limitations | Tape and post touches look alike. Wheels and bars on portable nets are support, not net. |
| Human review | A person confirms. |

### SRV-HIT-PLAYER

**Serve hits a player**

| | |
|---|---|
| Official rule reference | 7.E.4, 7.E.5 |
| Interpretation | Hits the server's side: fault on the server. Hits the receiver or partner before landing: fault on the receiving side, even if the ball was going out. |
| Required observations | Ball deflection at a player; which team; no earlier bounce |
| Detection method | Ball path plus player outline |
| Match formats | All |
| Confidence required | C2 |
| Test cases (none written yet) | Hits receiver's partner in the air: fault on receivers. Bounces first, then hits receiver: not this rule, see RAL-BODY. |
| Implementation status | Not implemented (stage: off). Highest stage planned: assist |
| Known limitations | A ball passing in front of a player looks like contact. |
| Human review | A person confirms. |

## Line calls

See "How a line call is decided" above.


### LIN-RALLY-OUT

**Rally ball in or out**

| | |
|---|---|
| Official rule reference | 8.B, 8.E, 8.F, 10.C.1 (2027: 8.B to 8.F renumbered and reworded) |
| Interpretation | A ball touching any part of a boundary line is in. Only the part touching the ground counts: a ball resting beyond the line is out even if it overhangs the line. Out needs a clearly visible gap. |
| Required observations | Bounce time; ground contact point and its uncertainty; outer edge of the line; who hit last |
| Detection method | Track fit before and after the bounce, estimate contact time between frames, project the contact patch, compare with line edge |
| Match formats | Singles, doubles |
| Confidence required | C1 |
| Test cases (none written yet) | Overhangs line, touches outside: out. Edge of contact patch on line: in. Bounce lost behind a player: review. Ball caught in the air beyond the baseline: not out by landing, see RAL-BODY and RAL-DOUBLE-HIT. |
| Implementation status | Not implemented (stage: off). Highest stage planned: auto |
| Known limitations | Airborne ball projected to the ground gives a wrong spot. Bounce usually falls between frames. One camera sees some lines much better than others. |
| Human review | If uncertain, REVIEW_REQUIRED. If nobody can settle it, the ball is in (8.E). |

### LIN-MINI

**Mini-singles boundaries**

| | |
|---|---|
| Official rule reference | 14.B.1.b, 14.B.1.c, 14.B.3 |
| Interpretation | Only one half of each end is in play. The centerline becomes a boundary for every shot, extended through the kitchen. |
| Required observations | As LIN-RALLY-OUT, plus which half is live |
| Detection method | As LIN-RALLY-OUT with a different court shape |
| Match formats | Mini-singles |
| Confidence required | C1 |
| Test cases (none written yet) | Rally ball on the centerline: in. Clear of it on the wrong half: out. |
| Implementation status | Not implemented (stage: off). Highest stage planned: auto |
| Known limitations | The centerline extension may not be painted. Low priority. |
| Human review | As LIN-RALLY-OUT. |

### LIN-PLAYER-CALL

**Players making and changing line calls**

| | |
|---|---|
| Official rule reference | 8.A, 8.G, 8.G.1, 8.G.2, 8.G.3, 8.G.4, 8.H, 8.I, 8.J (2027: 8.J deadline changed) |
| Interpretation | Players call their own end. An out call after landing stops play. Partners who disagree: in. A player may overrule themselves only to their own cost. A player may ask the opponent up to the next score call, and a clear answer stands. |
| Required observations | Which side; each person's call; time of next score call |
| Detection method | Call buttons and rule logic |
| Match formats | Singles, doubles |
| Confidence required | C0 for the outcome, human for the facts |
| Test cases (none written yet) | Partners split: in. Opponent asked, gives clear "in": in. Asked, opponent unsure, no player call: in. "Out!" shouted while the ball is still in the air: not a line call. |
| Implementation status | Not implemented (stage: off). Highest stage planned: manual only |
| Known limitations | Shouts are not reliably heard or attributed. |
| Human review | This is the review flow for REVIEW_REQUIRED. |

### LIN-APPEAL

**Referee and line judge calls**

| | |
|---|---|
| Official rule reference | 19.A.1, 19.B, 19.D, 19.D.1, 19.E, 19.F, 19.F.1, 19.F.2, 19.G, 19.I (2027: 19.D and 19.F changed) |
| Interpretation | Any player may appeal the shot that ended the rally, before the next score call. The referee rules only if they clearly saw it; otherwise the original call stands. Overruling a player's out call is a fault on that team. |
| Required observations | Original call; referee decision |
| Detection method | Officiated-match workflow |
| Match formats | Tournament with a referee |
| Confidence required | C0 for the outcome, human for the facts |
| Test cases (none written yet) | Referee overrules player's out: fault on that team. Referee did not see it: player's call stands. |
| Implementation status | Not implemented (stage: off). Highest stage planned: manual only |
| Known limitations | The rulebook gives software no role here. |
| Human review | Referee decides. |

## Rally


### RAL-TWO-BOUNCE-REC

**Receiver volleys the serve**

| | |
|---|---|
| Official rule reference | 10.A, 10.A.1 |
| Interpretation | The serve must bounce before it is hit back. Otherwise the receiver faults. |
| Required observations | Serve; bounce or no bounce; receiver contact |
| Detection method | Order of events: serve, then contact with no bounce between |
| Match formats | All |
| Confidence required | C1 on both events, full frame coverage from serve to contact |
| Test cases (none written yet) | Serve, hit in air: fault. Serve, bounce, hit: legal. Track lost between serve and contact: review, never fault. |
| Implementation status | Not implemented (stage: off). Highest stage planned: auto |
| Known limitations | A missed bounce looks exactly like a volley. This fault rests on proving something did not happen. |
| Human review | Review unless the track is unbroken. |

### RAL-TWO-BOUNCE-SRV

**Serving side volleys the return**

| | |
|---|---|
| Official rule reference | 10.A, 10.A.2 |
| Interpretation | The return must bounce before the serving side hits it. Otherwise the serving side faults. |
| Required observations | Return contact; bounce or no bounce; next contact and team |
| Detection method | As above, one shot later |
| Match formats | All |
| Confidence required | C1 on every event, full frame coverage |
| Test cases (none written yet) | Third shot taken in the air: fault. Fourth shot in the air: legal. Miscounted shots: review. |
| Implementation status | Not implemented (stage: off). Highest stage planned: auto |
| Known limitations | Depends on counting shots correctly from the serve. |
| Human review | As above. |

### RAL-DOUBLE-BOUNCE

**Ball bounces twice**

| | |
|---|---|
| Official rule reference | 10.B, 10.B.1 |
| Interpretation | The ball must be hit before its second bounce. Wheelchair and eligible adaptive players get two bounces, see INC-BOUNCE. |
| Required observations | Two bounces on one end with no hit between |
| Detection method | Bounce counter per side |
| Match formats | Singles, doubles |
| Confidence required | C1 on both bounces, no possible contact between them |
| Test cases (none written yet) | Two clear bounces: fault. Low scoop near the second bounce: review. Wheelchair player, two bounces: legal. |
| Implementation status | Not implemented (stage: off). Highest stage planned: auto |
| Known limitations | Low pickups (half-volleys and digs) are the hard case: bounce and hit fall within a frame or two. |
| Human review | Review on near-simultaneous events. |

### RAL-OWN-SIDE

**Shot does not cross the net**

| | |
|---|---|
| Official rule reference | 10.C, 10.C.2 (2027: clarified) |
| Interpretation | If the hit lands on the hitter's own side, the hitter faults. The ball dies on that bounce. |
| Required observations | Last hitter; bounce side; no net crossing |
| Detection method | Bounce localisation relative to the net |
| Match formats | All |
| Confidence required | C1 |
| Test cases (none written yet) | Hits net, drops back: fault on hitter. Hits net tape and drops over: play on. |
| Implementation status | Not implemented (stage: off). Highest stage planned: auto |
| Known limitations | A ball dropping close to the net is often hidden by it. |
| Human review | Review if the side is unclear. |

### RAL-BODY

**Ball hits a player**

| | |
|---|---|
| Official rule reference | 10.C.3 |
| Interpretation | After the serve, a ball touching a player or anything worn or carried is a fault on that player. The paddle, and the hand below the wrist while on the paddle, are exempt. It does not matter that the ball was going out. |
| Required observations | Deflection at a player; body part; no earlier fault |
| Detection method | Path change near player outline |
| Match formats | All |
| Confidence required | C2 |
| Test cases (none written yet) | Hits shoulder while standing out of court: fault on that player. Hits paddle hand: legal. |
| Implementation status | Not implemented (stage: off). Highest stage planned: assist |
| Known limitations | Hand versus wrist is not resolvable at distance. Grazes barely change the path. |
| Human review | A person confirms. |

### RAL-OBJECT-BEFORE

**Ball hits a fixed object before bouncing**

| | |
|---|---|
| Official rule reference | 10.C.4 |
| Interpretation | Fault on the player who hit it. |
| Required observations | Last hitter; contact with object; no bounce on court first |
| Detection method | Path change near a known object |
| Match formats | All |
| Confidence required | C2 |
| Test cases (none written yet) | Fence on the fly: fault on hitter. Ball from another court touching the ball: hinder, not this. |
| Implementation status | Not implemented (stage: off). Highest stage planned: assist |
| Known limitations | Objects around each court differ and would have to be marked. |
| Human review | A person confirms. |

### RAL-OBJECT-AFTER

**Ball bounces in, then hits a fixed object**

| | |
|---|---|
| Official rule reference | 10.C.5, 13.B.2 (2027: clarified) |
| Interpretation | If the opponent does not return it first, the opponent faults. Net-support contact inside the court is a replay instead. |
| Required observations | Good bounce; then object contact; no hit |
| Detection method | Event order |
| Match formats | All |
| Confidence required | C2 |
| Test cases (none written yet) | In, then fence: hitter wins. In, then net crossbar: replay. |
| Implementation status | Not implemented (stage: off). Highest stage planned: assist |
| Known limitations | Usually the rally is plainly over. Only the winner matters. |
| Human review | A person confirms. |

### RAL-ALTER-FLIGHT

**Blowing or waving at the ball**

| | |
|---|---|
| Official rule reference | 10.C, 10.C.6 (2027: 10.C.6 is new) |
| Interpretation | A player in the kitchen, or its extension past the sidelines, faults by altering or trying to alter the ball's flight without the paddle striking it. An attempt is enough. |
| Required observations | Intent; gesture |
| Detection method | None proposed |
| Match formats | All |
| Confidence required | Human only |
| Test cases (none written yet) | Waves hat at ball in the kitchen: fault when a person records it. Ordinary missed swing: legal (10.E). |
| Implementation status | Not implemented (stage: off). Highest stage planned: manual only |
| Known limitations | A missed swing and a wave can look the same. |
| Human review | A person decides. |

### RAL-DOUBLE-HIT

**Ball hit twice by one player**

| | |
|---|---|
| Official rule reference | 10.D, 10.D.1 |
| Interpretation | Legal if it is one continuous stroke in one direction. Otherwise a fault. |
| Required observations | Two contacts; stroke direction |
| Detection method | None proposed |
| Match formats | All |
| Confidence required | Human only |
| Test cases (none written yet) | Continuous scoop: legal. Pop up and hit again: fault. |
| Implementation status | Not implemented (stage: off). Highest stage planned: manual only |
| Known limitations | Contacts are milliseconds apart. |
| Human review | The player who hit it says so. |

### RAL-TWO-PLAYERS

**Both partners hit the ball**

| | |
|---|---|
| Official rule reference | 10.D.2 |
| Interpretation | Fault on that team if both strike the ball in returning it. |
| Required observations | Two contacts by different partners, no net crossing between |
| Detection method | Contact order and player identity |
| Match formats | Doubles |
| Confidence required | C2 |
| Test cases (none written yet) | Partner tips it, other partner hits: fault. Paddles clash but one touches the ball: legal. |
| Implementation status | Not implemented (stage: off). Highest stage planned: assist |
| Known limitations | Partners overlap in view exactly when this happens. |
| Human review | A person confirms. |

### RAL-STOP

**Player stops a live rally**

| | |
|---|---|
| Official rule reference | 9.A, 9.A.1 (2027: cross-reference added) |
| Interpretation | Fault on that player, unless for a hinder, a correct position claim, or a permitted score question. |
| Required observations | Who stopped and why |
| Detection method | Reason picker |
| Match formats | All |
| Confidence required | C0 for the outcome, human for the facts |
| Test cases (none written yet) | Stops for stray ball: replay. Stops for no valid reason: fault. |
| Implementation status | Not implemented (stage: off). Highest stage planned: manual only |
| Known limitations | Play stopping looks like a missed ball. |
| Human review | A person states the reason. |

### RAL-HINDER

**Hinder**

| | |
|---|---|
| Official rule reference | 9.C, 9.C.1, 9.C.2, 20.H, 20.H.1, 20.H.2 (2027: deadline and definition changed) |
| Interpretation | Any player may call one before the ball is dead, and the rally is replayed. With a referee, an invalid claim is a fault. Fixed objects are never hinders. |
| Required observations | Player's call; ball still live |
| Detection method | One-tap "replay rally". A second ball on court could be flagged later. |
| Match formats | All |
| Confidence required | C0 for the outcome, human for the facts |
| Test cases (none written yet) | Stray ball called during rally: replay. Called after ball is dead: no replay. |
| Implementation status | Not implemented (stage: off). Highest stage planned: manual only |
| Known limitations | Whether it affected play is a judgement. |
| Human review | Any player. |

### RAL-DISTRACTION

**Distracting an opponent**

| | |
|---|---|
| Official rule reference | 10.F, 20.I, 20.I.1 |
| Interpretation | Not allowed when the opponent is about to hit. Only the refereed rules state a fault for it. |
| Required observations | Intent and effect |
| Detection method | None |
| Match formats | All |
| Confidence required | Human only |
| Test cases (none written yet) | Referee records distraction: fault. In player-run play: note only. |
| Implementation status | Not implemented (stage: off). Highest stage planned: manual only |
| Known limitations | Subjective. |
| Human review | Referee, or players agree. |

### RAL-BALL-DAMAGE

**Broken, cracked or soft ball**

| | |
|---|---|
| Official rule reference | 10.G, 10.G.1, 10.G.2, 20.F, 20.F.1 |
| Interpretation | Play to the end of the rally. Replay only if all players agree a broken or cracked ball affected it, or the referee decides so. Soft or worn: no replay. |
| Required observations | Players' agreement |
| Detection method | None |
| Match formats | All |
| Confidence required | Human only |
| Test cases (none written yet) | All agree cracked ball mattered: replay. One disagrees: result stands. |
| Implementation status | Not implemented (stage: off). Highest stage planned: manual only |
| Known limitations | Not visible. |
| Human review | Players or referee. |

### RAL-CONTINUE

**Things that do not stop play**

| | |
|---|---|
| Official rule reference | 10.E, 10.H, 10.I, 10.J |
| Interpretation | A complete miss, an injury, broken equipment, or a dropped item on the player's own side does not end the rally. Exception: an item dropped into the kitchen because of a volley. |
| Required observations | Ball still live |
| Detection method | Guard: the engine must not end a rally on these |
| Match formats | All |
| Confidence required | C0 |
| Test cases (none written yet) | Swing and miss, partner returns it: play on. Hat falls outside kitchen: play on. |
| Implementation status | Not implemented (stage: off). Highest stage planned: auto |
| Known limitations | Safety note: the app must never urge an injured player to carry on. |
| Human review | None. |

### RAL-FAULT-CALL

**Who may call faults, and when**

| | |
|---|---|
| Official rule reference | 9.B, 9.B.1, 9.B.2, 9.B.3, 9.B.3.a, 9.B.3.b, 9.B.3.c, 9.B.4, 17.D.8 (2027: deadlines changed) |
| Interpretation | Players must call their own faults. Against opponents they may call only kitchen and service foot faults. Teams disagree on such a call: replay. Partners disagree: opponents benefit. All of it closes when the next score call starts. |
| Required observations | Who called; which fault; time of next score call |
| Detection method | Rule logic around every flagged fault |
| Match formats | All |
| Confidence required | C0 |
| Test cases (none written yet) | Kitchen fault disputed between teams: replay. Double bounce claimed against opponent: opponent decides. Any call after next score call: rejected. |
| Implementation status | Not implemented (stage: off). Highest stage planned: auto |
| Known limitations | See "What authority the app has". |
| Human review | Built into every review. |

## Kitchen (non-volley zone)


### NVZ-CONTACT

**Touching the kitchen during a volley**

| | |
|---|---|
| Official rule reference | 11.A, 11.A.1, 3.A.4.c (2027: clarified) |
| Interpretation | Fault if the volleying player, or anything that touched them during the volley (paddle, hat, partner), touches the kitchen or its lines. The zone is flat, so leaning over it is legal. |
| Required observations | Volley proven (no bounce); foot, paddle and item ground contact; kitchen line edge farthest from the net; time window |
| Detection method | Volley detection plus foot position against the line |
| Match formats | All |
| Confidence required | C2, then C1 for clear foot-on-line cases |
| Test cases (none written yet) | Toe on line at contact: fault. Paddle over the kitchen: legal. Ball bounced first: legal. Foot in kitchen, no volley: legal. |
| Implementation status | Not implemented (stage: off). Highest stage planned: assist |
| Known limitations | Needs two uncertain facts at once: that it was a volley, and that the shoe touched the line. Feet at the kitchen line are often hidden by players or the net. |
| Human review | Flag with a clip. Opponents may call it; if teams disagree, replay. |

### NVZ-MOMENTUM

**Carried into the kitchen after a volley**

| | |
|---|---|
| Official rule reference | 11.A.2, 9.B.1 |
| Interpretation | Fault if the volley's momentum takes the player into the kitchen, or into anything touching it, even after the ball is dead. It ends when the player regains balance or stops moving toward it. |
| Required observations | As NVZ-CONTACT, tracked until balance is regained |
| Detection method | Foot tracking after the volley |
| Match formats | All |
| Confidence required | C2 |
| Test cases (none written yet) | Winner hit, then steps in off balance: fault, point reversed. Stops, balanced, then walks in: legal. |
| Implementation status | Not implemented (stage: off). Highest stage planned: assist |
| Known limitations | The end of momentum is a judgement. The engine must keep the rally open for this after the ball is dead. |
| Human review | A person confirms. |

### NVZ-REENTRY

**Volleying before leaving the kitchen**

| | |
|---|---|
| Official rule reference | 11.A.3 |
| Interpretation | After touching the kitchen, both feet must land fully outside before a volley. |
| Required observations | Last ground contact of each foot; volley |
| Detection method | Foot contact history |
| Match formats | All |
| Confidence required | C2 |
| Test cases (none written yet) | One foot out, one still in the air: fault. Jumps from inside, volleys, lands outside: fault. Both feet down outside, then volley: legal. |
| Implementation status | Not implemented (stage: off). Highest stage planned: assist |
| Known limitations | Foot-down moments are hard to time from one phone. |
| Human review | A person confirms. |

## Paddle


### PAD-ONE

**More than one paddle, or changing paddles**

| | |
|---|---|
| Official rule reference | 12.A, 12.A.1 (2027: changed) |
| Interpretation | One paddle per player per rally. Returning a partner's dropped paddle is allowed, but hitting while holding two is a fault. |
| Required observations | Paddles held |
| Detection method | None proposed |
| Match formats | All |
| Confidence required | Human only |
| Test cases (none written yet) | Partner hands paddle back: legal. Hits with two in hand: fault. |
| Implementation status | Not implemented (stage: off). Highest stage planned: manual only |
| Known limitations | Rare. Not worth a model. |
| Human review | A person decides. |

### PAD-POSSESSION

**Hitting without holding the paddle**

| | |
|---|---|
| Official rule reference | 12.B, 12.B.1 |
| Interpretation | A thrown or dropped paddle striking the ball is a fault. Switching hands is fine. |
| Required observations | Hand on paddle at contact |
| Detection method | None proposed |
| Match formats | All |
| Confidence required | Human only |
| Test cases (none written yet) | Thrown paddle hits ball: fault. Switches hands mid-rally: legal. |
| Implementation status | Not implemented (stage: off). Highest stage planned: manual only |
| Known limitations | Rare; blurred. |
| Human review | A person decides. |

### PAD-CARRY

**Catching or carrying the ball**

| | |
|---|---|
| Official rule reference | 12.C, 12.C.1 |
| Interpretation | Fault if the ball is carried along the paddle face. |
| Required observations | Contact duration |
| Detection method | None proposed |
| Match formats | All |
| Confidence required | Human only |
| Test cases (none written yet) | Ball trapped on paddle: fault when recorded. |
| Implementation status | Not implemented (stage: off). Highest stage planned: manual only |
| Known limitations | A few milliseconds separates this from a normal hit. |
| Human review | The player who hit it says so. |

## Net


### NET-IN-PLAY

**Net touches and shots around the post**

| | |
|---|---|
| Official rule reference | 13.A, 13.C |
| Interpretation | A rally ball may touch the net and carry on. A ball may be hit around the outside of a post, at any height. |
| Required observations | Ball path |
| Detection method | Guard: the engine must not fault these |
| Match formats | All |
| Confidence required | C0 |
| Test cases (none written yet) | Tape touch, lands in: play on. Around the post below net height, lands in: legal. |
| Implementation status | Not implemented (stage: off). Highest stage planned: auto |
| Known limitations | An around-the-post shot leaves the usual camera view. |
| Human review | None. |

### NET-REPLAY

**Net problems that cause a replay**

| | |
|---|---|
| Official rule reference | 13.A.1, 13.B.2, 13.J |
| Interpretation | Replay if a rally ball that has crossed is caught in the net, touches a drooping net, or hits a crossbar or support inside the court, or if the net system fails. 13.J is missing from the Appendix A list but is in the rules. |
| Required observations | Ball and net state |
| Detection method | One-tap replay |
| Match formats | All |
| Confidence required | Human only |
| Test cases (none written yet) | Portable net sags mid-rally: replay. Rally ball crosses, then hits crossbar: replay. |
| Implementation status | Not implemented (stage: off). Highest stage planned: manual only |
| Known limitations | Mostly affects portable nets. |
| Human review | A person records it. |

### NET-SUPPORT

**Ball hits net support before crossing**

| | |
|---|---|
| Official rule reference | 13.B, 13.B.1 |
| Interpretation | Fault on the hitter. For a serve, either side of the net counts. |
| Required observations | Ball deflection at the post or base |
| Detection method | Path change near the post |
| Match formats | All |
| Confidence required | C2 |
| Test cases (none written yet) | Rally ball hits post on own side: fault. Serve hits far-side post: fault. |
| Implementation status | Not implemented (stage: off). Highest stage planned: assist |
| Known limitations | Post and net edge are close together. |
| Human review | A person confirms. |

### NET-THROUGH

**Ball goes under the net or between net and post**

| | |
|---|---|
| Official rule reference | 13.D, 13.D.1, 13.E, 13.E.1 |
| Interpretation | Fault on the hitter. |
| Required observations | Ball path relative to the net |
| Detection method | Trajectory at the net plane |
| Match formats | All |
| Confidence required | C2 |
| Test cases (none written yet) | Through the gap: fault. Under the net: fault. |
| Implementation status | Not implemented (stage: off). Highest stage planned: assist |
| Known limitations | One camera cannot easily tell under or through from over. |
| Human review | A person confirms. |

### NET-EARLY-HIT

**Hitting the ball before it crosses**

| | |
|---|---|
| Official rule reference | 13.F, 13.F.1 |
| Interpretation | The whole ball must be past the net plane before it is hit. |
| Required observations | Ball position at contact relative to the net plane |
| Detection method | None proposed at first |
| Match formats | All |
| Confidence required | C2 |
| Test cases (none written yet) | Reaches over and hits early: fault. Hits on own side and follows through: legal. |
| Implementation status | Not implemented (stage: off). Highest stage planned: observe |
| Known limitations | Needs a view along the net. A camera behind the baseline cannot judge it. |
| Human review | A person decides. |

### NET-TOUCH

**Player touches the net**

| | |
|---|---|
| Official rule reference | 13.G, 13.G.1 |
| Interpretation | Fault if the player, clothing or paddle touches the net or its supports while the ball is live. |
| Required observations | Contact; ball still live |
| Detection method | Net movement near a player |
| Match formats | All |
| Confidence required | C2 |
| Test cases (none written yet) | Paddle brushes net in follow-through, ball live: fault. After ball is dead: legal. |
| Implementation status | Not implemented (stage: off). Highest stage planned: observe |
| Known limitations | Wind and the ball also move the net. |
| Human review | A person confirms. |

### NET-CONTACT-OPPONENT

**Touching or impeding an opponent**

| | |
|---|---|
| Official rule reference | 13.H, 13.H.1, 13.H.2, 13.H.2.a (2027: 13.H.2 is new) |
| Interpretation | Touching the opponent or their court while the ball is live is a fault. When a player crosses legally, whoever impedes the other faults. |
| Required observations | Contact; whether crossing was legal; who impeded |
| Detection method | None proposed |
| Match formats | All |
| Confidence required | Human only |
| Test cases (none written yet) | Steps under net onto opponent's court, ball live: fault. Both reach for a spin-back ball: a person decides. |
| Implementation status | Not implemented (stage: off). Highest stage planned: manual only |
| Known limitations | Who impeded whom is a judgement. |
| Human review | A person decides. |

### NET-CROSS

**Reaching across the net**

| | |
|---|---|
| Official rule reference | 13.I, 13.I.1, 13.I.1.a, 13.I.1.b |
| Interpretation | Allowed only as follow-through after hitting the ball. Crossing before the hit, or without hitting, is a fault. |
| Required observations | Paddle position relative to the net plane; contact time |
| Detection method | None proposed at first |
| Match formats | All |
| Confidence required | C2 |
| Test cases (none written yet) | Follow-through crosses: legal. Crosses, swings and misses: fault. |
| Implementation status | Not implemented (stage: off). Highest stage planned: observe |
| Known limitations | As NET-EARLY-HIT. |
| Human review | A person decides. |

### NET-SPIN-BACK

**Ball bounces and spins back over the net**

| | |
|---|---|
| Official rule reference | 13.I.2, 13.I.2.a, 13.I.2.b (2027: 13.I.2.b changed) |
| Interpretation | The receiver may go over, under or around to hit it, but only once it has fully crossed back. If they never touch it before it bounces or hits a fixed object, they fault. If it first hits a crossbar or support, replay. |
| Required observations | Bounce; return crossing; contact |
| Detection method | Event order. Mainly a guard against scoring this wrongly. |
| Match formats | All |
| Confidence required | C2 |
| Test cases (none written yet) | Spins back untouched and lands: fault on receiver, not on hitter. Hits crossbar first: replay. |
| Implementation status | Not implemented (stage: off). Highest stage planned: assist |
| Known limitations | Rare. A naive "bounced on hitter's side" rule would give the point to the wrong team. |
| Human review | A person confirms. |

## Time-outs, conduct and equipment


### ADM-TIMEOUT

**Standard time-outs**

| | |
|---|---|
| Official rule reference | 21.A, 21.A.1, 21.A.2, 21.A.2.a, 21.A.3, 21.A.5, 24.E |
| Interpretation | Two per side in games to 11 or 15, three to 21, one minute each. Called between rallies. Calling one after the serve is hit is a fault. |
| Required observations | Button press; whether serve has been hit |
| Detection method | Counter and timer |
| Match formats | All (tournament; optional otherwise) |
| Confidence required | C0 |
| Test cases | Third request in a game to 11: refused. Request during a live rally: fault on requester, after confirmation. |
| Implementation status | Implemented in manual scoring, Phase 1. Partly: counting and the timer work. A time-out called during a rally is not offered, so no fault is applied. No camera is involved, so there is no stage flag. Tests: `packages/match-state/test/state-machine.test.ts`. Highest stage planned: auto |
| Known limitations | A mis-tap during a rally must not cause a fault. |
| Human review | Confirm before applying the fault. |

### ADM-MEDICAL

**Medical, blood and referee time-outs**

| | |
|---|---|
| Official rule reference | 21.C, 21.C.3, 21.C.6, 21.D, 21.D.1, 21.D.2, 21.E (2027: 21.D.2 changed) |
| Interpretation | One medical time-out per player per match, 15 minutes. Play stops at once if blood or fluids reach the court, equipment or another person. |
| Required observations | A person's request |
| Detection method | Timer |
| Match formats | All (tournament) |
| Confidence required | Human only |
| Test cases | 15-minute timer starts on arrival of medical help. Second request by same player: refused, with an override. |
| Implementation status | Implemented in manual scoring, Phase 1. Partly: a timer only. The one-per-player limit is not checked, and the clock starts when the button is tapped. No camera is involved, so there is no stage flag. Tests: `packages/match-state/test/state-machine.test.ts`. Highest stage planned: manual only |
| Known limitations | The app gives no medical judgement. |
| Human review | Always a person. |

### ADM-CONDUCT

**Warnings, technical fouls and forfeits**

| | |
|---|---|
| Official rule reference | 22.B, 22.B.10, 22.D, 22.F, 22.I (2027: changed) |
| Interpretation | Referee judgement. Two technical warnings make a technical foul. A warning plus a foul, or three warnings, forfeits the game. |
| Required observations | A referee's decision |
| Detection method | Log and tally only |
| Match formats | Tournament with a referee |
| Confidence required | Human only |
| Test cases (none written yet) | Second technical warning: foul, one point applied through SCO-PENALTY. |
| Implementation status | Not implemented (stage: off). Highest stage planned: manual only |
| Known limitations | Subjective. |
| Human review | Referee only. |

### ADM-COACHING

**Coaching**

| | |
|---|---|
| Official rule reference | 20.G, 20.G.1, 22.B.7 (2027: changed) |
| Interpretation | During a rally only a partner may coach. Between rallies anyone may, if play is not delayed. The app's own announcements must not advise players mid-rally. |
| Required observations | None |
| Detection method | None |
| Match formats | Tournament |
| Confidence required | Human only |
| Test cases (none written yet) | No tactical speech is emitted during a live ball. |
| Implementation status | Not implemented (stage: off). Highest stage planned: manual only |
| Known limitations | Not monitored. The app does not listen for coaching. |
| Human review | Referee only. |

### ADM-EXTRA-BALL

**Spare ball seen or dropped**

| | |
|---|---|
| Official rule reference | 24.B, 24.B.1 |
| Interpretation | In tournament matches without a referee, a spare ball that is visible to the opponent or falls while play is live is a fault. |
| Required observations | Second ball |
| Detection method | None proposed |
| Match formats | Tournament without a referee |
| Confidence required | Human only |
| Test cases (none written yet) | Spare ball falls from pocket: fault when recorded. |
| Implementation status | Not implemented (stage: off). Highest stage planned: manual only |
| Known limitations | A second ball also confuses ball tracking, so tracking should drop to review. |
| Human review | A person decides. |

### ADM-EQUIPMENT

**Approved ball, paddle, net and court**

| | |
|---|---|
| Official rule reference | 3.B.6, 3.B.7, 3.C, 3.D, 18.A, 24.D (2027: 3.C, 3.D, 18.A changed) |
| Interpretation | Equipment must meet the standards manual. Net is 36 in at the sidelines and 34 in at the center. |
| Required observations | None |
| Detection method | Setup checklist only |
| Match formats | All |
| Confidence required | Human only |
| Test cases (none written yet) | None beyond checklist display. |
| Implementation status | Not implemented (stage: off). Highest stage planned: manual only |
| Known limitations | A phone cannot certify equipment. |
| Human review | Players. |

## Wheelchair and adaptive play

Set per player at match setup. Without that setting the app would call false faults on these players.


### INC-BOUNCE

**Two-bounce allowance**

| | |
|---|---|
| Official rule reference | 25.A.9, 25.A.9.a, 25.B.3, 25.B.3.a, 25.B.3.b, 25.B.3.c, 25.B.3.d |
| Interpretation | Wheelchair players may let the ball bounce twice; the third is the fault. The second bounce may land anywhere on the playing surface. Eligible adaptive standing players may use it in adaptive or hybrid events if declared before the match. |
| Required observations | Player setting; bounce count |
| Detection method | Changes the limit in RAL-DOUBLE-BOUNCE per player |
| Match formats | Any event with a wheelchair or eligible adaptive player |
| Confidence required | C1 |
| Test cases (none written yet) | Two bounces, second out of court, wheelchair player: play on. Three: fault. Standing partner on the same team, two bounces: fault. |
| Implementation status | Not implemented (stage: off). Highest stage planned: auto |
| Known limitations | In mixed teams the limit depends on who hits the ball, so it cannot be judged until they do. |
| Human review | As RAL-DOUBLE-BOUNCE. |

### INC-WHEEL-SERVE

**Wheelchair serve position**

| | |
|---|---|
| Official rule reference | 25.A.8, 25.A.8.a, 25.A.8.b, 25.A.8.c |
| Interpretation | Both large rear wheels must be on the ground in the correct area. Front wheels may be over the line. |
| Required observations | Rear wheel ground contact |
| Detection method | None proposed. Standard foot checks must be off for these players. |
| Match formats | Wheelchair |
| Confidence required | C2 |
| Test cases (none written yet) | Front wheels on court: legal. Rear wheel on baseline: fault. |
| Implementation status | Not implemented (stage: off). Highest stage planned: manual only |
| Known limitations | Pose models do not locate wheels. |
| Human review | A person decides. |

### INC-WHEEL-NVZ

**Wheelchair kitchen rules**

| | |
|---|---|
| Official rule reference | 25.A.10, 25.A.10.a, 25.A.10.b, 25.A.10.c |
| Interpretation | Only the large rear wheels count. Front and stabilising wheels may touch the kitchen at any time. |
| Required observations | Rear wheel position |
| Detection method | None proposed. Standard kitchen checks must be off for these players. |
| Match formats | Wheelchair |
| Confidence required | C2 |
| Test cases (none written yet) | Front wheels in kitchen on a volley: legal. |
| Implementation status | Not implemented (stage: off). Highest stage planned: manual only |
| Known limitations | As above. |
| Human review | A person decides. |

### INC-SEAT

**Seat, foot and wheel contact**

| | |
|---|---|
| Official rule reference | 25.A.5, 25.A.5.a, 25.A.6, 25.A.6.a, 25.A.6.b, 25.A.7, 25.A.7.a (2027: 25.A.6 changed) |
| Interpretation | Must be seated when hitting, and must not use the legs to brace, steer or push, with a stated exception for players who propel by foot. |
| Required observations | Body and chair detail |
| Detection method | None |
| Match formats | Wheelchair |
| Confidence required | Human only |
| Test cases (none written yet) | None beyond manual recording. |
| Implementation status | Not implemented (stage: off). Highest stage planned: manual only |
| Known limitations | Disability-related judgement. Automating it would be wrong as well as unreliable. |
| Human review | A person decides. |

### INC-ASSISTIVE

**Crutches, braces and prosthetics**

| | |
|---|---|
| Official rule reference | 25.B.2, 25.B.2.a, 25.B.2.b, 25.B.2.c, 25.B.2.d, 25.B.2.e, 25.B.2.f |
| Interpretation | Devices count as part of the body for kitchen and serving-area rules and must not be used to strike the ball. |
| Required observations | Device position |
| Detection method | None proposed |
| Match formats | Adaptive standing |
| Confidence required | Human only |
| Test cases (none written yet) | Crutch touches kitchen on a volley: fault when recorded. |
| Implementation status | Not implemented (stage: off). Highest stage planned: manual only |
| Known limitations | Not covered by general pose models. |
| Human review | A person decides. |

## Not mapped

| Sections | Why |
|---|---|
| 1, 2 | Introduction and definitions. Used in the interpretations above. |
| 15.A, 15.B, 15.D to 15.G, 16 | Running tournaments: events, brackets and director duties. |
| 17.A to 17.D, except 17.D.8 | Referee procedure. The scoring rows cover its results. |
| 18.B to 18.G | Clothing, identification and reporting times. |
| 20.A to 20.D, 20.J to 20.L | Referee queries and appeals to officials. |
| 21.G, 21.H, 23 | Time between matches, suspended games, retirements and withdrawals. The app needs a simple "end match early" button. |
| 24.C, 24.F, 25.A.1 to 25.A.4, 25.A.11 to 25.A.13, 25.B.1, 25.B.4, 25.B.5, 25.C | Officials, eligibility, venue size and event entry. |

## What changed for 2027 that affects the engine

- Deadlines for fault calls and for asking an opponent's opinion moved from the next serve to the start of the next score call (5.C.1.c, 8.J, 9.B.2, 9.B.3.a). The line-call appeal deadline moved too (19.D.1).
- Position claims must come before the return is hit. Late claims are now a fault (5.C.1.d).
- Serving with no score call has its own rule (6.G).
- Blowing or waving at the ball is a named fault (10.C.6).
- Returning a partner's dropped paddle is allowed (12.A).
- Impeding a player who legally crosses the net is a fault (13.H.2.a).
- The spin-back rule adds fixed objects and a replay for net supports (13.I.2.b).
- Line-call rules 8.C to 8.F were renumbered, so 2026 references to them are wrong.
- Ball specifications moved out of the rulebook into the Equipment Standards Manual (3.C).

## Keeping this current

- Ids never change or get reused. Rule numbers can.
- The engine should store the rulebook edition with each match.
- Each year, read the change document, update references, then re-run the affected tests.
- USA Pickleball can revise an edition mid-year. Recheck the official page before each release.

## Open questions

1. Should the winning margin default to two points? This document assumes yes, with a setting.
2. Is mini-singles in scope? It is mapped here but not in the brief, and is assumed to be out of the first version.
3. Which camera position is standard? No single position sees every line and the net plane well, so this decides which rows are realistic.

