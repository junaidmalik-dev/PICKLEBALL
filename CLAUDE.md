# The Dink IQ, a pickleball referee app

Free, offline-first web app that scores pickleball matches and, where validated, makes camera-based calls.

## Never

- Let a model or observation change a score. Only match events do, through the reducer.
- Present unfinished or unvalidated detection as working. No fake results, placeholder detections or "coming soon" AI controls.
- Issue a fault on missing or ambiguous evidence. Use REVIEW_REQUIRED.
- Give an airborne ball a court position. Only a bounce estimate has one.
- Call a raw model score a probability or an accuracy.
- Upload video, add analytics, or require an account, server or paid service.
- Put keys, client secrets or service account files in the code. The OAuth client ID is public and is allowed.
- Commit match footage or files containing real people's details.
- Paste text from the USA Pickleball rulebook. Cite the rule number and paraphrase.
- Update or delete a stored match event. Append a void or a correction.

## Always

- Keep manual scoring working when the camera, model, network or Google fails.
- Save an event before showing its result.
- Use the 2027 USA Pickleball rulebook as the authority: https://usapickleball.org/rules/. Rule logic starts from `docs/RULES_MATRIX.md`; change the matrix first, then the code.
- Write tests in the same change as the code. Scoring changes need an example test and must keep the invariants in `docs/TEST_PLAN.md`.
- Build the smallest working version. Create a package only when it has working code.
- Meet WCAG 2.2 AA. Every sound has an on-screen equivalent.
- Update the relevant document when a decision changes.

## Structure

- pnpm workspace: `apps/web`, `packages/*`, `ml/` (Python, evaluation only).
- `types`, `scoring-engine`, `match-state` and `rule-engine` are pure TypeScript with no browser, React or model imports.
- Vision models sit behind the provider interfaces in `docs/ARCHITECTURE.md` §7. Nothing else names a specific model.
- Each rule has a flag: `off`, `observe`, `assist` or `auto`. New rules start at `off`. Promotion needs a report that meets `docs/TEST_PLAN.md` §6. A new model version returns the rule to `observe`.
- Only the sync page may load Google's scripts.

## Commands

Node 22 and pnpm 10. Run from the repository root.

- `pnpm install`
- `pnpm dev`: development server. No service worker and no content security policy there; use build and preview for those.
- `pnpm typecheck`, `pnpm lint`, `pnpm test` (unit, property and storage tests)
- `pnpm build`, then `pnpm preview`: the real app on port 4173
- `pnpm test:e2e --project "chromium-*"`: browser tests. `webkit-*` needs `playwright install webkit` and also runs in GitHub Actions. An app already running on port 4173 is reused, so stop an old one first.

## End of a phase

Run all tests, report real results including failures and skips, list unresolved issues, write the next steps in `docs/reports/`, and update `docs/ROADMAP.md`.

## Documents

| File | Contents |
|---|---|
| `docs/PRODUCT_REQUIREMENTS.md` | Requirements and targets |
| `docs/ARCHITECTURE.md` | Design, repository structure, simplifications |
| `docs/DATA_MODEL.md` | Events, database, Sheets layout |
| `docs/RULES_MATRIX.md` | Rules and how each is handled |
| `docs/MODEL_EVALUATION.md` | Model candidates, licences, results |
| `docs/DEVICE_COMPATIBILITY.md` | Phone and browser support |
| `docs/TEST_PLAN.md` | Tests and validation gates |
| `docs/ROADMAP.md` | Phases and exit conditions |
| `docs/PRIVACY.md` | Data handling |
| `docs/ASSUMPTIONS_AND_RISKS.md` | Open decisions, costs, dependencies, risks |
