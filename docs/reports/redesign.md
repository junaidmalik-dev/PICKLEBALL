# Report: redesign as The Dink IQ

Date: 2026-12-28. Status: **built and tested in Chromium at phone sizes. Not yet used by players or on a real phone.**

## How the review was done

Every screen was walked through in a browser at iPhone size, upright and sideways, as someone setting up and scoring a doubles match. No players were watched or asked, so these findings are a design review, not user research.

## What was hard, and what changed

| Screen | Problem | Change |
|---|---|---|
| Home | Nothing said what the app was for, and every button had the same weight | Name, one-line promise, then one large "New match" (or "Resume"). Other pages are a plain list |
| Setup | Name boxes in a form did not show where people stand or who serves first | Names go on a drawing of the court. A ball marks the first server |
| Scoring | Only a strip at the bottom of each panel counted a rally. Most of the screen did nothing | The whole half of the court is the button |
| Scoring | Left and right were shown side by side, so the serve did not look diagonal | Players stand in their boxes on a court seen from above. The ball marks the server, a lighter box the receiver |
| Scoring | "2–5–1" beside panels reading 5 and 2 looked like a mistake | It is labelled "Call before the serve" |
| Scoring | "Voice" meant listening here and speaking under "More" | "Listen" and "Spoken score" |
| Scoring | "Replay" beside "Video" sounded like a video replay | "No point" |
| Scoring | Five equal buttons | Icons, and "Undo" stands out |
| More | Ten boxes of uneven size | Three short lists |
| Video, listening | The button to go on was below a long list | Shorter text. The button stays in view |
| Match over | No way to play again without setting up from the start | "Play again" keeps the players and rules |
| History | Scores were buried in the text | Scores line up on the right |

## The look

Court green, a clay kitchen, white lines and a yellow ball, taken from a painted court. Corners are square, like the lines. One typeface, Archivo (SIL Open Font License 1.1), in wide and narrow widths. The Q in the name is a ball with a tail, and is also the app icon. The colours are in `apps/web/src/styles.css`.

"One phone. Every call." always stands beside a sentence saying that players call the lines, because the camera makes no calls.

## Test results

| Check | Result |
|---|---|
| `pnpm typecheck`, `pnpm lint` | Pass |
| `pnpm test` | 172 passed, 0 failed |
| `pnpm test:e2e --project "chromium-*"` | 82 passed, 1 skipped (digit size, landscape only), 3 failed: a missing space in "Games won: 1" (twice), and buttons that ran off a 640 × 300 screen. Both were fixed and those tests then passed. The whole suite was not run again locally |
| Accessibility checks (axe) | Pass on every screen |
| WebKit | Runs in GitHub Actions |

New tests: a tap on the score digits counts, "Play again" keeps the players, and a match's setup can be copied.

## Still open

- Try it on JM's iPhone, on a court, in sunlight.
- A phone that already has the app on its home screen may keep the old name and icon until it is added again.
- The larger tap area could catch stray touches. "Undo" takes one tap, but watch for this in real matches.
- Rename the app in Google Cloud, and plan the move to thedinkiq.com ([ASSUMPTIONS_AND_RISKS.md](../ASSUMPTIONS_AND_RISKS.md)).
