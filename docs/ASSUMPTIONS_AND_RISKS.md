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
| 6 | App name | "Pickleball AI" is a working title; check for existing use | Before public launch |

## 2. Assumptions

| Assumption | If wrong |
|---|---|
| Players will tap once per rally | Manual mode loses its value; try volume-button or voice input |
| One phone, one court, one match at a time | Data model holds; the interface would need work |
| Users accept adding the app to the home screen | More risk of lost history on iPhone; export matters more |
| English first | Text and speech are kept in one place so languages can be added |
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

Latest versions on npm on 2026-12-25, with the licences declared there. Versions are pinned when Phase 1 starts.

| Package | Version | Licence | Phase |
|---|---|---|---|
| react | 19.3.1 | MIT | 1 |
| typescript | 7.1.2 | Apache-2.0 | 1 |
| vite | 8.4.6 | MIT | 1 |
| tailwindcss | 4.3.5 | MIT | 1 |
| zustand | 5.1.1 | MIT | 1 |
| dexie | 4.4.7 | Apache-2.0 | 1 |
| zod (runtime validation) | 4.6.7 | MIT | 1 |
| vite-plugin-pwa (service worker) | 2.0.0 | MIT | 1 |
| vitest | 5.1.2 | MIT | 1 |
| fast-check | 5.0.1 | MIT | 1 |
| @playwright/test | 1.66.1 | Apache-2.0 | 1 |
| pnpm | 12.30.1 | MIT | 1 |
| onnxruntime-web | Open; 1.31.1 is the latest | MIT | 3 |
| @mediapipe/tasks-vision | 1.5.0 | Apache-2.0 | 5 |

zod, vite-plugin-pwa and fast-check are additions to the brief. Whether these versions all work together has not been tested. Model licences are in [MODEL_EVALUATION.md](MODEL_EVALUATION.md).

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
| 8 | Google sign-in fails in the installed iPhone app | Unknown | Sync needs the browser | Test first in Phase 2 |
| 9 | No suitably licensed ball tracker trained on pickleball | See model evaluation | Training and labelling needed | Replaceable providers; start with the best general tracker and measure it |
| 10 | Too little footage to validate a rule | High | Rules stay at observe or assist | Say so in the app; collect with consent |
| 11 | Players trust a wrong call | Medium | Disputes, lost trust | Gates, easy overturn, plain wording on limits |
| 12 | Rulebook copyright | Certain if text is copied | Legal exposure | Cite rule numbers and paraphrase; the 2027 rulebook forbids copying without written consent |
| 13 | The app is taken for an official product | Medium | Trademark complaint | No USA Pickleball name or logo in branding; add a disclaimer |

Likelihoods are engineering judgment, except where a calculation or source is named.

**Overall view:** manual scoring is low risk. Sideline and near-baseline calls are plausible and unproven. Reliable close calls at the far baseline from one low phone are unlikely.
