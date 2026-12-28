# Privacy

Status: draft for review, 2026-12-25. This is the engineering specification. A plain-language policy for users will be written from it, and that text should get legal review before public launch.

## 1. Principles

1. Everything stays on the phone unless the user sends it somewhere.
2. No account, advertising, analytics or tracking.
3. Scoring never needs the camera. The app asks for it only after the user taps "Video" and then "Turn on camera".
4. Turning on Google Sheets sends match records. It never sends video.

## 2. What is stored

| Data | Where | Kept until |
|---|---|---|
| Names typed in | Phone | User deletes it |
| Matches, scores, calls, corrections | Phone; the user's Google Sheet if they opt in | User deletes it |
| Wheelchair and two-bounce settings, if used | Phone, inside that match only | Deleted with the match |
| Settings | Phone | User deletes it |
| Live camera frames | Memory only | Shown on screen, then dropped, unless the user records. Nothing analyses them yet |
| Videos the user records | Phone, inside the app | The user deletes the video, its match or everything. Never deleted by age |
| Sound while listening for calls | Memory only | A few seconds, then dropped. The numbers heard are kept only when they change the score |
| Replay clips (Phase 3) | Phone | Proposed: deleted after 7 days or when clips exceed 500 MB, unless the user saves one |
| Ball and player positions around a call (Phase 3) | Phone | Deleted with the match |
| Calibration (Phase 3) | Phone | User deletes it |
| Which Google Sheet the app made, and what was copied | Phone | User disconnects Google or deletes everything |
| Google access token | Memory only | Page closes or the token expires |

Wheelchair and two-bounce settings can reveal a disability. They are never sent to Google Sheets, never included in CSV, and appear in a JSON export only if the user chooses to include them.

The microphone is used only when the user turns on "Listen" or "Sound in recordings". Both are off each time, and a label shows when either is on. Listening looks for called scores on the phone itself. It keeps no sound and no other words, and it does not identify who spoke. Recorded sound goes only into videos the user records. There is no face recognition and no identification of players from video. Player tracking labels people "player 1" to "player 4" within a match only.

## 3. What leaves the phone

| Event | Sent to | Contains |
|---|---|---|
| Opening or updating the app, downloading a model | Hosting provider | Ordinary web request data such as IP address |
| Opening the Google Sheets page | Google | Ordinary web request data, because Google's sign-in script loads |
| Tapping "Copy to Google Sheets" | Google | Names, scores, corrections, statistics and whether the spoken score is on, for finished matches |
| Export or share, only when tapped | Wherever the user chooses | The file they exported |

The app does not use the browser's own speech recognition. Safari's [source code](https://github.com/WebKit/WebKit/blob/main/Source/WebCore/Modules/speech/cocoa/WebSpeechRecognizerTask.mm) requires recognition on the device only where the phone supports it for that language, and a page is not told which way it went.

Spoken calls use the phone's own voices. Some browsers offer voices that run on a remote server, so the app picks only voices the browser reports as local. If there is none, it shows the call on screen and says that sound is unavailable.

## 4. How this is enforced

- The content security policy on the match page blocks connections to any other site. A page's policy does not cover its workers, so the listening worker relies on the test below.
- Google's script loads only on the sync page. That page may connect only to Google's sign-in and Sheets addresses.
- Fonts, scripts and models come from the app's own site.
- An automated test plays a full match and fails on any request to another site. Another does the same while listening.

## 5. Browsers can delete stored data

Safari deletes a website's stored data after seven days of Safari use without the user interacting with that site. WebKit says apps added to the home screen keep their own count and it does not expect their data to be deleted. Browsers may also clear data when a phone runs out of space.

So the app:

- asks the browser for persistent storage
- suggests adding it to the home screen after the first finished match, and explains why
- offers export from the first release
- never describes local storage as a backup

## 6. People in view

A camera beside a court records opponents, neighbours and children.

- Each time before the camera is turned on, the app asks the user to tell everyone in view and to frame only their own court.
- A visible indicator shows when the camera is active, the microphone is on, and a video is being recorded.
- Clips are never shared automatically.
- Footage collected for model testing is separate from the app. It needs recorded consent from the people filmed, and a parent or guardian's consent for minors. It is stored privately, never in the repository.

## 7. User controls

- Delete a video, a match or everything
- Disconnect Google, which forgets the sheet and withdraws the permission. If the user has not signed in since opening the page, only Google can withdraw it, and the app says where. Sheets already created belong to the user and stay in their Drive
- Turn off the camera at any time and keep scoring
- Export all matches as JSON. Videos are saved one at a time, and are never part of an export

## 8. Google requirements

The app requests only `drive.file`, which Google classes as non-sensitive and which needs basic app verification. Public use needs a published privacy policy and compliance with Google's user data policy.

## 9. Open questions

- Whether 7 days and 500 MB are the right clip limits
- Which countries the app will launch in, as this affects the policy text
- Whether children are an intended audience, which can bring extra legal duties

## Sources

- [WebKit on the seven-day limit](https://webkit.org/?p=10218), [WebKit storage policy](https://webkit.org/?p=14403), [MDN on eviction](https://developer.mozilla.org/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria)
- [Google Drive scopes](https://developers.google.com/workspace/drive/api/guides/api-specific-auth)
