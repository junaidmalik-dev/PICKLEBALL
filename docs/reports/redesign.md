# Report: redesign as DinkIQ

Date: 2026-12-28. Status: **built and tested at phone sizes in desktop browsers. Not yet used by players or on a real phone.**

## How the review was done

Every screen was walked through in a browser at iPhone size, upright and sideways, as someone setting up and scoring a doubles match. No players were watched or asked, so these findings are a design review, not user research.

JM turned down a first version, drawn in painted-court colours, and named [SwingVision](https://swing.vision) as the example to follow. The second version takes its general approach (black and graphite, one colour per team, score cards, mirrored statistics, video first) with DinkIQ's own name, icon, drawings and words. Nothing was copied from SwingVision. Its shot tracking, line calls and coaching are not shown here, because DinkIQ does not have them.

## What was hard, and what changed

| Screen | Problem | Change |
|---|---|---|
| Home | Nothing said what the app was for, and every button had the same weight | A one-line promise and one large "New match". Unfinished and recent matches show as score cards |
| Everywhere | The only way around was a "Home" link | Home, Matches and Settings stay at the bottom, or at the side in landscape |
| Setup | A form did not show where people stand or who serves first | Names go on a court plan. A ball marks the first server |
| Scoring | Only a strip at the bottom of each panel counted a rally | The whole panel is the button |
| Scoring | The serving side was hard to tell from the score | The serving panel fills with its team's colour, and a ball sits on the server |
| Scoring | "2–5–1" beside panels reading 5 and 2 looked like a mistake | It is labelled "Call before the serve" |
| Scoring | "Voice" meant listening here and speaking under "More" | "Listen" and "Spoken score" |
| Scoring | "Replay" beside "Video" sounded like a video replay | "No point" |
| Scoring | Five equal buttons | Icons, and "Undo" stands out |
| More | Ten boxes of uneven size | Three short lists |
| Video, listening | The button to go on was below a long list | Shorter text. The button stays in view |
| Match over | No way to play again without setting up from the start | "Play again" keeps the players and rules |
| Match details | Statistics were a plain table | Bars grow from the middle, one colour per team, with the figures beside them |

## The look

Colours are in `apps/web/src/styles.css`. Text uses the phone's own typeface; scores and the name use Archivo (SIL Open Font License 1.1). The Q in the name is a pickleball with a tail, and is also the app icon. The court on the home screen is a drawing, not camera output.

"One phone. Every call." always stands beside a sentence saying that players call the lines, because the camera makes no calls.

## Test results

| Check | Result |
|---|---|
| `pnpm typecheck`, `pnpm lint` | Pass |
| `pnpm test` | 172 passed, 0 failed |
| `pnpm test:e2e --project "chromium-*"` | 83 passed, 1 skipped (digit size, landscape only), 2 failed: one test, upright and sideways, looked for a figure that the new page shows twice. The test now names the one it means, and passes. The whole suite was not run again locally. GitHub Actions then found that a wider typeface squeezed the video on a 640 × 300 screen; the text beside it is now smaller there |
| Accessibility checks (axe) | Pass on every screen |
| WebKit | Runs in GitHub Actions |

New tests: a tap on the score digits counts, "Play again" keeps the players, and a match's setup can be copied.

## Still open

- Try it on JM's iPhone, on a court. Dark screens can be hard to read in strong sun, so check that first.
- A phone that already has the app on its home screen may keep the old name and icon until it is added again.
- The larger tap area could catch stray touches. "Undo" takes one tap, but watch for this in real matches.
- Rename the app in Google Cloud, and plan the move to thedinkiq.com ([ASSUMPTIONS_AND_RISKS.md](../ASSUMPTIONS_AND_RISKS.md)).
