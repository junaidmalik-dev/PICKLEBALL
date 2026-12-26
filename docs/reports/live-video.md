# Report: live video on the match screen

Date: 2026-12-26. Status: **live video is published and has been opened on one iPhone. Recording is tested only in a desktop browser with a simulated camera.** This is the first piece of Phase 3, not the end of a phase.

## What works

- A "Video" button on the match screen explains what the camera does, then asks for permission.
- The picture appears between the two scores in landscape and above them in portrait. Every scoring button stays on screen.
- A label says the camera is on and not recording, with the picture size and frame rate that really arrive.
- A blocked, missing, busy or interrupted camera shows a reason and "Try again". Scoring carries on.
- The camera turns off with "Stop video", when the match ends, and on leaving the match.

It analyses nothing and makes no calls.

**Added after the first release (not published until JM agrees):**

- "Record" on the video saves it on the phone while scoring goes on, about 60 MB a minute. Sound is a choice, off each time.
- Each second is saved as it arrives. If space runs out or the app closes, the part before that is kept.
- Videos are listed under the match, where they can be saved to the phone or deleted. Deleting a match deletes its videos.
- "Smoother" tries for 60 frames a second at 720p. If the browser refuses, the 1080p picture returns and the app says so.

## Phone results

| Phone | Result | Date |
|---|---|---|
| JM's iPhone 15 Pro | 1920×1080 at 30 fps, although the app asks for 60. Probably a Safari limit ([DEVICE_COMPATIBILITY.md](../DEVICE_COMPATIBILITY.md) §3) | 2026-12-25 |

## Test results

Run on 2026-12-26, on a cloud Linux machine.

| Check | Result |
|---|---|
| `pnpm typecheck`, `pnpm lint` | Pass |
| `pnpm test` | 108 passed, 0 failed |
| `pnpm test:e2e --project "chromium-*"` | 54 passed, 1 skipped (digit size, landscape only), 1 failed: the two-tab test tapped before the second tab had loaded. The test now waits, and then passed 24 times out of 24 |
| A 25-minute video (1.5 GB of made-up data) in Chromium | Stored, listed in 0.4 s and saved whole in 3 s |
| WebKit | Runs in GitHub Actions with a drawn picture and a stand-in recorder, so real Safari recording is not covered |

## Not tested

- Recording on any phone: the length it can reach, heat, battery, and whether the iPhone share menu accepts a file over 1 GB.
- Whether the iPhone changes the spoken score's volume while the microphone is on.
- Whether "Smoother" gets 60 fps on any iPhone.
- Turning the phone, a phone call or locking the screen during a recording.
- The installed iPhone app, where one developer reports repeated permission requests ([DEVICE_COMPATIBILITY.md](../DEVICE_COMPATIBILITY.md) §7).

## Known limits

- The phone picks the lens. There is no zoom or lens choice.
- After a reload, the camera is off and has to be turned on again.
- Recorded files carry no total length, so some players, such as Windows Media Player, cannot skip through them. VLC can play them.
- For test footage at 60 fps, use the phone's own Camera app.

## Next steps

1. Make a one-minute recording on an iPhone and save it to Photos, then a full game.
2. Repeat on an Android phone.
3. Court calibration.
