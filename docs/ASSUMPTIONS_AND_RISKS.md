# Assumptions, costs, dependencies and risks

Status: draft for review, 2026-12-25.

## 1. Decisions for JM

| # | Decision | Recommendation | Needed by |
|---|---|---|---|
| 1 | Keep the repository public | Public is fine for this plan and gives free automated checks. Switch it to private if the work should stay unseen until launch | Before Phase 1 |
| 2 | Project licence | Settle before choosing a model, because some models carry AGPL terms. Until a licence is added, others can read the code but have no permission to reuse it | Phase 0 |
| 3 | Start Phase 1 alongside Phase 0 | Yes; manual scoring does not depend on any model | Now |
| 4 | Who can film two matches | See the list in [ROADMAP.md](ROADMAP.md) | Phase 0 |
| 5 | Accuracy needed for automatic calls | 98% lower bound on precision | Before Phase 4 |
| 6 | App name | JM chose The Dink IQ on 2026-12-28, with the line "One phone. Every call." JM is registering thedinkiq.com. Moving the app there leaves behind matches saved at the old address, and Google sign-in must be told the new one, so plan the move first. The Google sign-in window may still say Pickleball AI until JM renames it in Google Cloud. No trademark check has been done | Before public launch |

## 2. Assumptions

| Assumption | If wrong |
|---|---|
| Players will tap once per rally | Manual mode loses its value; try volume-button or voice input |
| One phone, one court, one match at a time | Data model holds; the interface would need work |
| Users accept adding the app to the home screen | More risk of lost history on iPhone; export matters more |
| English first | Shared wording is in `apps/web/src/lib/text.ts`, but labels are still in the screens. Another language needs those moved first |
| Consent can be obtained for test footage | Phase 0 cannot finish |
| The 2027 rulebook stays in force through 2027 | Rules are versioned; each match records its rulebook |

## 3. Costs

**For players:** none.

**For the project:**

| Item | Cost | Notes |
|---|---|---|
| Hosting | $0 | Free tier of a static host |
| Google Sheets API | $0 | Google does not charge for it |
| GitHub and Actions | $0 | Free for public repositories; a private one has a monthly limit on free minutes |
| Libraries | $0 | Open source |
| Domain name | Small yearly fee | Optional |
| Model training | $0 to start | Only if existing models fall short; GPU time could then cost money |
| Test phones | $0 if borrowed | One iPhone and one Android minimum |
| Apple and Google developer accounts | Paid | Only if a native app proves necessary |

The largest real cost is people's time spent filming and labelling matches.

## 4. Dependencies

Versions pinned in Phase 1, with the licences declared on npm. Two are deliberately not the latest: TypeScript is 6.0.3 because typescript-eslint 8.77.0 does not support 7, and Playwright is 1.63.0 and pnpm 10.28.0 to match the development machine.

| Package | Version | Licence | Phase |
|---|---|---|---|
| react | 19.3.1 | MIT | 1 |
| typescript | 6.0.3 | Apache-2.0 | 1 |
| vite | 8.4.6 | MIT | 1 |
| tailwindcss | 4.3.5 | MIT | 1 |
| zustand | 5.1.1 | MIT | 1 |
| dexie | 4.4.7 | Apache-2.0 | 1 |
| zod (runtime validation) | 4.6.7 | MIT | 1 |
| vite-plugin-pwa (service worker) | 2.0.0 | MIT | 1 |
| vitest | 5.1.2 | MIT | 1 |
| fast-check | 5.0.1 | MIT | 1 |
| @playwright/test | 1.63.0 | Apache-2.0 | 1 |
| pnpm | 10.28.0 | MIT | 1 |
| eslint, typescript-eslint, eslint-plugin-react-hooks | 10.17.0, 8.77.0, 7.1.1 | MIT | 1 |
| @axe-core/playwright | 4.14.1 | MPL-2.0 | 1, tests only |
| fake-indexeddb | 6.2.9 | Apache-2.0 | 1, tests only |
| @fontsource/barlow-condensed | 6.0.0 | OFL-1.1 | 1 |
| onnxruntime-web | Open; 1.31.1 is the latest | MIT | 3 |
| @mediapipe/tasks-vision | 1.5.0 | Apache-2.0 | 5 |

zod, vite-plugin-pwa and fast-check are additions to the brief. The Phase 1 versions work together: the build and tests pass. Model licences are in [MODEL_EVALUATION.md](MODEL_EVALUATION.md).

External services: a static host, Google (optional), GitHub.

## 5. Unresolved technical risks

| # | Risk | Likelihood | Effect | What we do |
|---|---|---|---|---|
| 1 | One phone cannot judge the far baseline | High, by calculation | Review-only there | Test mount height and position in Phase 0; show per-line support |
| 2 | Ball too small or blurred to track reliably | High | Few or no automatic calls | Decide on real footage before building |
| 3 | Bounce falls between frames | High | More uncertainty | Estimate from the path on both sides; review when frames are missing |
| 4 | Phone browsers do not deliver a steady 60 fps, or slow down with heat | Medium | Fewer supported phones | 30-minute device tests; native fallback has a written trigger |
| 4a | The model runtime crashes or uses runaway memory on iOS 26 Safari, as open bug reports describe | Medium | No camera calls on affected iPhones | First iPhone test in Phase 0; compare 1.20 with the current version; restart the worker between rallies |
| 5 | A tripod cannot stand far enough back on shared courts | High | Ultra-wide lens, smaller ball | Test fence mounts; include placement in the device check |
| 6 | WebGPU runtime files exceed the host's file limit | Certain on Cloudflare Pages with standard files | Slower model or another host | Decide in Phase 0 |
| 7 | iPhone deletes match history | Medium in the browser, low when installed | Lost history | Install prompt, export, persistent storage |
| 8 | Google sign-in fails in the installed iPhone app | Unknown | No sync in the installed app. Safari cannot stand in, because it does not share the saved matches | Test on JM's iPhone; sign in by redirect if it fails |
| 9 | No suitably licensed ball tracker trained on pickleball | See model evaluation | Training and labelling needed | Replaceable providers; start with the best general tracker and measure it |
| 10 | Too little footage to validate a rule | High | Rules stay at observe or assist | Say so in the app; collect with consent |
| 11 | Players trust a wrong call | Medium | Disputes, lost trust | Gates, easy overturn, plain wording on limits |
| 12 | Rulebook copyright | Certain if text is copied | Legal exposure | Cite rule numbers and paraphrase; the 2027 rulebook forbids copying without written consent |
| 13 | The app is taken for an official product | Medium | Trademark complaint | No USA Pickleball name or logo in branding; add a disclaimer |

Likelihoods are engineering judgment, except where a calculation or source is named.

**Overall view:** manual scoring is low risk. Sideline and near-baseline calls are plausible and unproven. Reliable close calls at the far baseline from one low phone are unlikely.
