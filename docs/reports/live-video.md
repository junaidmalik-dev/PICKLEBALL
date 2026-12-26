# Report: live video on the match screen

Date: 2026-12-26. Status: **built and tested in a desktop browser with a simulated camera. Not tried on a phone.** This is the first piece of Phase 3, not the end of a phase.

## What works

- A "Video" button on the match screen explains what the camera does, then asks for permission.
- The picture appears between the two scores in landscape and above them in portrait. Every scoring button stays on screen.
- A label says the camera is on and not recording, with the picture size and frame rate that really arrive.
- A blocked, missing, busy or interrupted camera shows a reason and "Try again". Scoring carries on.
- The camera turns off with "Stop video", when the match ends, and on leaving the match.

It records nothing, analyses nothing and makes no calls.

## Test results

Run on 2026-12-26, on a cloud Linux machine.

| Check | Result |
|---|---|
| `pnpm typecheck`, `pnpm lint` | Pass |
| `pnpm test` | 97 passed, 0 failed |
| `pnpm test:e2e --project "chromium-*"` | 47 passed, 0 failed, 1 skipped (digit size, which applies to landscape only) |
| WebKit | Runs in GitHub Actions with a drawn picture instead of a camera |

## Not tested

- Any real phone or camera, including turning the phone, phone calls, locking the screen, heat and battery use.
- The installed iPhone app, where one developer reports repeated permission requests ([DEVICE_COMPATIBILITY.md](../DEVICE_COMPATIBILITY.md) §7).

## Known limits

- The app asks for 1080p at 60 frames a second and accepts whatever the phone gives. If heat or battery use is a problem, ask for 30.
- The phone picks the lens. There is no zoom or lens choice.
- After a reload, the camera is off and has to be turned on again.

## Next steps

1. Try it on one iPhone and one Android phone, and add the size and frame rate to DEVICE_COMPATIBILITY §7.
2. Add recording to the phone, if JM wants it, with a choice to save or delete each video.
3. Court calibration.
