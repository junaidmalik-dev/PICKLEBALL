# Phase 1 report: manual scoring

Date: 2026-12-25. Status: **built, exit conditions not yet met.** The roadmap also asks for ten real matches scored on a real iPhone and a real Android phone. No phone has been used yet.

## What works

- Match setup for singles and doubles, side-out and rally scoring, games to 7, 11, 15 or 21, win by 1 or 2, one game or best of 3 or 5. A default match starts in two taps.
- One tap per rally, replay, unlimited undo and redo, direct correction of score, server and positions.
- Score call, server, serving side and each player's side, on screen and by voice.
- Prompts for changing ends, time-outs with a timer, technical fouls, early endings, next games.
- Every event is saved before it is shown. Matches survive a reload, and the app opens offline after the first visit.
- History, basic statistics, JSON save and import, CSV, deletion of one match or everything.

Nothing uses the camera, and the app does not mention camera features.

## Test results

Run on 2026-12-25, on a cloud Linux machine.

| Check | Command | Result |
|---|---|---|
| Types | `pnpm typecheck` | Pass |
| Lint | `pnpm lint` | Pass |
| Unit, property, storage | `pnpm test` | 85 passed, 0 failed |
| Browser, Chromium, portrait and landscape | `pnpm test:e2e --project "chromium-*"` | 37 passed, 0 failed, 1 skipped |
| Browser, WebKit, portrait and landscape | GitHub Actions | 37 passed, 0 failed, 1 skipped |

The skipped test checks digit size in landscape, so it does not apply in portrait.

The property tests play 3,000 random rally sequences against the reducer and 300 random matches, including undo and redo, through the event log.

| Target | Proposed | Measured |
|---|---|---|
| Tap to updated score | Under 100 ms | Median 12 ms, longest 19 ms over 20 taps, in desktop Chromium slowed 4 times. Not a phone |
| First load | Under 1 MB | About 170 KB for the page. The offline copy then stores 538 KB, uncompressed |
| Offline start | Works | Passes in Chromium and WebKit, with the server stopped |

Automated accessibility checks (axe, WCAG 2.2 AA rules) pass on every screen in Chromium and WebKit. They find only part of what can go wrong.

## Not tested

- **Any real phone.** Speech, keeping the screen on, installing, file saving and storage clearing all behave differently there.
- VoiceOver and TalkBack.
- The scoring examples have not been checked by a person who knows the rules.
- Whether new players can use it without help.

## Known limits

- iPhones allow speech only after a tap. The app starts speech from the first tap, but this has not been confirmed on a phone.
- The voice needs an English voice stored on the phone. Without one, calls are on screen only, and the app says so.
- The medical time-out is a timer only. It does not check the limit of one per player, and it starts when the button is tapped, not when help arrives.
- Two players with the same name in one match are refused, with a request to add an initial.
- An update is offered on any screen except a live match, including when an unfinished match is waiting on the first screen. The match is already saved, so nothing is lost.
- The app is not hosted anywhere yet.

## Assumptions JM can change

- Win by two is the default. Win by one is a setting.
- Mini-singles is left out.
- `REPLAY` stays as a planned sixth call outcome. Manual scoring already records a replayed rally, so changing this affects only later phases.

## Next steps

1. Put the app on Cloudflare, which JM chose on 2026-12-25, so phones can install it. `wrangler.jsonc` holds the settings. A dry run of the deployment works; the first real one needs this change on `main`.
2. Run the real-device checks in [TEST_PLAN.md](../TEST_PLAN.md) §7 on one iPhone and one Android phone.
3. Score ten real matches and record every error.
4. Then start Phase 2, beginning with the Google sign-in trial in the installed iPhone app.
