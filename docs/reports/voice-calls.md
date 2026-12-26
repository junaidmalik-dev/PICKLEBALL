# Report: keeping score from called scores

Date: 2026-12-26. Status: **a trial. Works in desktop browsers with synthetic voices. Not tried on a phone or a court.**

## What works

- "Voice" on the match screen explains itself, asks for the microphone, and then listens until "Stop voice" or the end of the match.
- The server calls the score before serving. The app works out who won the last rally, saves it and changes the score, with no taps.
- A high beep means the score changed. A low double beep means look at the screen. The screen shows what was heard, and a bar that moves with the sound.
- A repeated call, a replay or the app's own voice changes nothing.
- After a missed call, the next one no longer fits by one rally. The app asks for it again, or accepts it when the following call agrees. It records a caught-up score and does not invent the missing rallies.
- "Zero, zero, two" starts the next game of a longer match, with the usual change of server.
- Everything runs on the phone. The first use downloads about 17 MB (less when compressed) and keeps it for offline use.
- Tapping, undo and corrections work the same whether it is on, off or broken.

## How well it hears

**These are not court results.** They come from recordings mixed with noise and other voices, on a cloud computer. Outdoor distance, wind, echo and real shouting are not covered.

| Test | Calls | Caught | Wrong changes |
|---|---|---|---|
| 28 simulated games, made-up voices, light noise | 154 | 147 | 0 |
| Same, heavier noise (12 dB) | 154 | 144 | 0 |
| Single calls, made-up voices: clean, 15 dB, 8 dB | 100 each | 99, 98, 81 | 0 |
| Single calls, real people, separate words joined: clean, 15 dB, 8 dB | 100 each | 79, 78, 59 | 0 |
| Calls that belong to an unrelated score, as from another court | 595 | – | 1 |
| Ordinary talk | 120 | – | 0 |

"Caught" for the games means the score was right by the time the next talk began. It includes catching up after a miss. The limits in `spotter.ts` were chosen using other recordings and 28 other games. The single calls were also looked at while fixing faults, so treat those rows as slightly hopeful. The simulated games stay below about 8 points. Joined single words are harder than natural speech.

Voices: LibriTTS-R through Piper, and Google Speech Commands (CC BY 4.0). No recordings of players were used.

## Test results

| Check | Result |
|---|---|
| `pnpm typecheck`, `pnpm lint` | Pass |
| `pnpm test` | 150 passed, 0 failed |
| `pnpm test:e2e --project "chromium-*"` | 63 passed, 0 failed, 1 skipped (digit size, which applies to landscape only) |
| WebKit | Runs in GitHub Actions |

One browser test plays a recorded synthetic voice into the real model, worker and screen, follows the score, and fails on a request to any other site.

## Known limits

- **Singles from a tie:** a side-out leaves the call the same, such as "three, three". The app cannot tell that from a repeat, so it asks for a tap.
- **Rally scoring from a tie:** "five, four" is the same whoever won, so it asks for a tap.
- **The last rally of a game:** nobody calls a score before a serve that does not happen. Say the final score, or tap.
- Calls must be complete and in order. "Side out", "second server", "point", "out" and "fault" do nothing.
- Another court with nearly the same score can still change yours. Undo fixes it.
- After several missed rallies, the score and serving team can be right while the named server is wrong.
- After a reload, "Voice" has to be tapped again.
- English only.

## Next steps

1. JM tries one game on the iPhone 15 Pro ([TEST_PLAN.md](../TEST_PLAN.md) §7).
2. With permission, record real calls at court distance, and set the limits on those.
3. Consider the camera's view of who serves next, which would settle the ties above.
