# Report: Google Sheets sync

Date: 2026-12-26. Status: **live, and one real copy works.** The failure tests have passed only against a stand-in for Google, so the exit condition for Phase 2, passing them against a real workbook, is not met.

## What it does

- "Copy to Google Sheets" under "Settings and data" opens a separate page. One tap signs in and copies every finished match that is new or has changed.
- The app makes a workbook called "Pickleball matches" in the user's own Drive, with eight tabs: Players, Matches, Games, Rallies, Calls, Corrections, Statistics and Settings. Calls is empty and says why.
- A repeated or interrupted copy updates rows and adds none twice.
- Lost internet, a busy Google, an expired sign-in, a refused permission and a sheet that cannot be opened each show a reason. The matches stay waiting on the phone.
- "Disconnect Google" forgets the sheet and withdraws the permission.
- CSV and JSON export and deletion were already in Phase 1.

JM's client ID was added on 2026-12-26, which makes the button appear. The app hides all of this if the ID in `apps/web/src/sync/config.ts` is empty.

## Test results

Run on 2026-12-26, on a cloud Linux machine.

| Check | Result |
|---|---|
| `pnpm typecheck`, `pnpm lint` | Pass |
| `pnpm test` | 171 passed, 0 failed |
| `pnpm test:e2e --project "chromium-*"` | 79 passed, 0 failed, 1 skipped (digit size, landscape only) |
| Google's real sign-in script, with a made-up client ID, in desktop Chromium | Loads under the page's security policy. The pop-up opens, Google refuses the made-up ID as expected, and closing it is noticed |
| JM's client ID with Google's real sign-in page | Accepted for `https://pickleball.thejmmalik.workers.dev`, where Google shows its sign-in form. Refused for an address that is not registered. Nobody signed in |
| WebKit | Runs in GitHub Actions |

The stand-in applies the same requests as Google Sheets, but it was written from Google's documentation, so a wrong reading of that would not show up in these tests.

## Real use

2026-12-26: JM's first try was refused with "Error 403: access_denied", because the Google account was not listed as a test user. After that was corrected, JM reported that the copy works. The phone or browser, and whether the app was opened from the home screen, were not recorded.

## Not tested

- The pop-up in Safari and in the installed iPhone app, each on record. This is the largest open risk.
- Lost internet, an expired sign-in and a second copy against a real workbook.

## Known limits

- Google's sign-in lasts about an hour and is not kept, so a later copy asks again. Copying in the background is not possible without a server.
- Each phone, and each browser on it, makes its own workbook.
- If the answer is lost while the workbook is being made, an empty extra one may be left in Drive.
- Sorting the sheet at the very moment of a copy could put an update on the wrong row.
- Google's script tries to add a style that the page's security policy blocks. It leaves a message in the browser's console and had no visible effect.
- While the Google project is in "Testing", only the listed test users can sign in, and Google asks for permission again after seven days.

## Setting up the client ID

1. Create a Google Cloud project and enable the Google Sheets API.
2. Set up the Google Auth Platform with an External audience, and add test users.
3. Create a client of type "Web application". Its authorized JavaScript origin is the app's address, with no path.
4. Put the client ID in `apps/web/src/sync/config.ts`. The client secret is not used and must not be stored here.

Google deletes a client that has not been used for six months, after an email warning.

## Next steps

1. Confirm a copy on the iPhone, in Safari and in the installed app. If the pop-up fails there, sign in by redirect instead.
2. Repeat the lost-internet and expired sign-in checks against the real workbook.
3. Before opening it to everyone: a public privacy policy page, then publish the Google project.

## Sources

[Token model](https://developers.google.com/identity/oauth2/web/guides/use-token-model), [client library reference](https://developers.google.com/identity/oauth2/web/reference/js-reference), [Sheets limits](https://developers.google.com/sheets/api/limits), [app audience](https://support.google.com/cloud/answer/15549945), [OAuth clients](https://support.google.com/cloud/answer/15549257)
