# Device compatibility

Status: Phase 0, desk study, 2026-12-25. **One phone has been tried so far (§7), for the camera only.** Findings come from browser documentation, browser source code and public bug reports, each linked. Browser behaviour changes, so check again before relying on it.

## 1. Conclusions

1. **Manual scoring needs none of this.** It works without a camera, WebGPU or a fast phone.
2. **Plan for at most 60 fps in the browser, and accept 30.** 120 or 240 fps slow-motion capture appears to be out of reach for a web page on both iPhone and Android.
3. **WebGPU exists on current iPhones and most recent Android phones, but iPhone is the main stability risk.** Open bugs describe crashes and runaway memory with our planned model runtime.
4. **Build the web app first.** Move the camera to a native plugin only if one of the triggers in section 6 is met.

## 2. Browser capabilities

| Capability | iPhone (Safari; other browsers there generally use the same engine) | Android (Chrome) |
|---|---|---|
| Camera in a web page | Yes; in installed web apps [since iOS 13](https://firt.dev/notes/pwa-ios/) | Yes |
| Highest frame rate seen | 60, when [a developer asked for 240](https://github.com/nephlonor/Test2/pull/5). One device, one report | Not found. Depends on the phone |
| Shutter speed control | [Not supported](https://github.com/w3c/mediacapture-image/blob/main/implementation-status.md) | Supported by Chrome; depends on the phone |
| WebGPU | [On by default from iOS 26](https://github.com/gpuweb/gpuweb/wiki/Implementation-Status) | On by default from Android 12 with Qualcomm, ARM or Intel graphics; Android 16 with Imagination. Samsung Xclipse is listed as undecided |
| Frame timing callback (`requestVideoFrameCallback`) | [iOS 15.4+](https://caniuse.com/mdn-api_htmlvideoelement_requestvideoframecallback) | Yes |
| Camera frames in a worker (`MediaStreamTrackProcessor`) | [iOS 18+](https://caniuse.com/mdn-api_mediastreamtrackprocessor), inside a worker only | Yes, listed as partial support. The two need separate code paths |
| Keep the screen on | iOS 16.4+; [18.4+ when installed](https://firt.dev/notes/pwa-ios/) | Yes, to be confirmed on test phones |
| Text-to-speech | Yes | Yes, to be confirmed on test phones |
| Lock to landscape | Not through the app manifest; partial support otherwise | To be confirmed on test phones |

Safari's lack of shutter control matters. In dim light the phone may choose a slow shutter and smear the ball, and the web app can only warn the player.

## 3. Why high frame rates are unlikely

**iPhone.** Safari's [camera code](https://github.com/WebKit/WebKit/blob/main/Source/WebCore/platform/mediastream/cocoa/AVVideoCaptureSource.mm) has no fixed 60 fps limit that we found. It does keep only the first camera format it meets for each picture size, and skips later ones of the same size. iPhones generally list slow-motion modes as separate formats, so this probably explains the 60 fps report. That is our reading, not a statement from Apple.

JM's iPhone 15 Pro fits it. The app asked for 1080p at 60 fps and got 30. In [WebKit's size choice](https://github.com/WebKit/WebKit/blob/main/Source/WebCore/platform/mediastream/RealtimeVideoCaptureSource.cpp), when no listed format of at least the wanted size has the wanted rate, the rate is dropped. A [format list from an older iPhone](https://developer.apple.com/forums/thread/26945) has 30 fps first at 720p, 1080p and 4K, so 60 may be out of reach at every useful size. The "Smoother" choice tests 720p at 60 fps and returns to 1080p if it is refused. The iPhone's own Camera app is not limited in this way.

**Android.** Chrome's [camera code](https://github.com/chromium/chromium/blob/main/media/capture/video/android/java/src/org/chromium/media/VideoCaptureCamera2.java) picks the closest rate from the phone's ordinary list and does not use Android's separate high-speed mode. Phones that list only 30 fps there will give a web page 30.

**Native apps can go further, with a catch.** Android's [CameraX high-speed mode](https://developer.android.com/blog/posts/high-speed-capture-and-slow-motion-video-with-camera-x-1-5) records at 120 or 240 fps on supported phones, but it is set up for recording and preview; live frame analysis is not mentioned. Slow motion would therefore suit checking a clip after the rally, not live tracking.

Asking for a rate is not the same as getting it. The app must measure the frames that arrive and show that figure.

## 4. Known problems with the model runtime

| Problem | Source | What we do |
|---|---|---|
| A small detector crashed Safari on iOS 26.3 after about 500 WebGPU runs. At 60 runs a second that is under 10 seconds | [onnxruntime #27584](https://github.com/microsoft/onnxruntime/issues/27584), open when read | Make this the first iPhone test. Restart the worker between rallies |
| High processor use and growing memory after inference on Safari 26.2, until iOS ends the page. Reported on versions from 1.21 to 1.29; version 1.20 reported as working | [onnxruntime #26827](https://github.com/microsoft/onnxruntime/issues/26827) | Compare 1.20 with the current version on a real iPhone before pinning either |
| WebGPU reported as available, then a model failed to load | [sidevoice #2](https://github.com/sidevoice/sidevoice-web/issues/2) | Check by running the real model, not by asking whether WebGPU exists |
| Page stopped at 2 GB of memory | [transformers.js #1827](https://github.com/huggingface/transformers.js/issues/1827), iPhone 16 Pro Max | Small models only. Save match events before any AI work starts |
| WebGPU runtime files of 27.4 and 28.2 MiB exceed one host's 25 MiB limit | Measured from onnxruntime-web 1.31.1 | See [ARCHITECTURE.md](ARCHITECTURE.md) §8 |

WebAssembly is the fallback, but it is slow for ball tracking: about 7 frames per second for WASB on a 4-core cloud machine ([MODEL_EVALUATION.md](MODEL_EVALUATION.md) §2). On a phone, treat it as suitable only for checking a short clip after the rally. Using several threads also needs special hosting headers, described in ARCHITECTURE §8.

## 5. Proposed support levels

The app chooses a level by running a short test on the phone, not from a list of models.

| Level | Needs (proposed) | What the player gets |
|---|---|---|
| Manual | Any phone with a current browser | Scoring, voice, history, offline use |
| Camera | Camera delivers 720p at 30 fps, measured | Recording and replay, no calls |
| AI-assisted | 1080p at a measured 50 fps or more, WebGPU passes a real model run, no slowdown over the test | Suggested calls for lines that have passed validation |
| Automatic | AI-assisted, plus that rule validated for that camera position and frame rate | Spoken calls on clear balls; close ones go to review |

If the frame rate, speed or tracking falls during a match, the app drops a level and says so. The score is never affected.

Starting minimums to test: iOS 26 and Android 12 with Chrome for AI features. Manual scoring should reach older versions; the exact floor comes from testing.

## 6. When to move to a native app

Use Capacitor with a native camera or model plugin only if tests on at least two iPhones and two Android phones show one of these, after the cheaper fixes have been tried:

- The browser cannot hold 50 fps at 1080p.
- The model runtime cannot survive a 30-minute match on iPhone.
- Blur from the automatic shutter is the main cause of missed balls on iPhone.
- Results take longer than 3 seconds after a rally.

A native app would add app-store accounts, fees and review, so it is a real cost to a free project.

## 7. Phone tests to run

Each on at least one recent iPhone, one older iPhone on iOS 26, one recent Samsung or Pixel, and one budget Android phone, in the browser and installed to the home screen.

1. Ask for 1080p at 30, 60 and 120 fps. Record the size and rate that arrive, dropped frames and gaps between frames.
2. Run the WASB network 20,000 times on WebGPU, then on WebAssembly. Record speed, memory and any crash.
3. Run camera and model together for 30 minutes outdoors. Record slowdown, heat warnings and battery use.
4. Take a call, lock the phone and switch apps mid-rally. Confirm the score survives and the camera recovers.
5. Note how often the camera permission is asked again. [One developer reports](https://developer.apple.com/forums/thread/788518) repeated prompts on iOS.
6. Compare the main and ultra-wide lenses, and whether a web page can choose between them.
7. Listen to spoken calls outdoors at court distance.

The match screen shows the size and frame rate that arrive while live video is on. That gives a first answer to test 1 without extra tools.

| Phone | OS and browser | Measured camera | Model speed | 30-minute run | Date |
|---|---|---|---|---|---|
| iPhone 15 Pro | Not recorded | 1920×1080 at 30 fps, asked for 60 | | | 2026-12-25 |
