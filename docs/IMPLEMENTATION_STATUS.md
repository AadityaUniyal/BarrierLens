# Implementation status — 11 December 2026

This is a partial implementation of the audit, not a market-readiness declaration.

## Implemented in code

- New responsive landing story, clearly labeled interactive example, and a desktop/mobile journey timeline with contextual finding inspection; readable shared visual tokens, native cursor, focus-visible styles, reduced-motion CSS, and skip link.
- Server-protected workspace and email account forms; API-backed history, findings, reports, and API key creation/revocation.
- Queued studio execution with a durable job URL, pending and running job cancellation, recent-job discovery, and owner-scoped result retrieval.
- Dedicated worker process, heartbeats, terminal stale-job handling, and recovery when an audit was saved before a job completion update.
- Stable queue-provided run identity and owner propagation; atomic run/finding/step persistence, verified with a real target.
- Protocol-relative/backslash target rejection, IPv6 private-address checks, and browser subrequest validation.
- Ownerless webhook broadcasts fail closed; experimental cross-site transfer removed from private run persistence.
- Remote schema mutation disabled; worker HTTP execution disabled; unverified experimental API endpoints return 410.
- Draft report semantics: untested criteria remain Not Evaluated; failed runs remain incomplete; HTML values are escaped.
- Public scorecards disabled until explicit sharing is implemented. Fabricated dashboard scores, keys, PRs, and report actions removed.
- Docker build-context secret exclusions; internal-only Python service with required worker secret; worker runtime command updated.

## Verification obtained

- Final production build, including the dedicated worker and queued studio changes, passed. TypeScript and lint passed without errors.
- Three regression tests passed: target validation bypasses, empty-findings conformance, failed report and HTML escaping.
- Public browser checks passed: interactive example, 390px reflow, reduced motion, dashboard login redirect, private endpoint rejection, nonexistent scorecard 404.
- Final browser checks against the production build passed. Axe reported zero violations on the landing and login pages after the heading-order correction.
- Required auth-table presence and a real disposable account registration passed against the configured database. Better Auth's Kysely adapter does not provide automatic schema validation. A concurrent database quota test admitted exactly two jobs and cleaned up its records.
- A real browser journey passed from account creation through queue submission, worker execution, database persistence, and desktop/mobile result rendering. The saved step and finding counts matched the UI. A separate smoke audit verified relational and JSON payload consistency.
- The accessible-name detector produced a false positive on a visibly named link; this was corrected and the same target now yields zero findings. Full detector precision and container builds remain unverified. Two-user API isolation and stale-lease recovery passed with disposable data; a real process crash during execution remains untested.

- Experimental API routes now return 410, and the unfinished repairs entry is absent from primary navigation. A real run verified its completion event was queued in the same database transaction as evidence.
- The production build, TypeScript, lint, and current authenticated browser journey passed after these changes. A further backend pass removed disabled worker job types, validated API key scopes, stopped direct duplicate webhook dispatch, and made webhook lookup/delivery errors retryable. TypeScript, lint, and a real audit smoke test passed after that pass. Webhook retries now carry a stable delivery ID; subscribers must deduplicate by that ID for exactly-once processing. The container now starts the standalone server with its static assets. Container execution remains unverified.
- CI workflows now run the maintained TypeScript, lint, build, security/report, and local accessibility fixture checks. The old PR workflow targeted a missing benchmark page and advertised unsupported certainty; that gate was removed. CI has not yet been observed on GitHub.
- On 2 December, the local production build, TypeScript check, lint, three security/report regressions, and Week 2–5 accessibility fixture suites all passed after the CI changes.
- Webhook transport now requires HTTPS on port 443, rejects private/reserved DNS results, pins the validated address for the connection, and does not follow redirects. The HMAC now signs the exact JSON body sent, including the Slack/Discord compatibility messages. Local transport rejection tests passed. Live subscriber delivery and crash-window deduplication remain unverified.
- A disposable live-database finding review test now checks API-key access through the route: the owner can save/read a review, another owner gets 404 for both operations, and a read-only key cannot write. The test deletes its run and keys. It passed on 2 December.
- The active API-key path now uses a shared Postgres fixed-window request counter and returns 429 with `Retry-After` when exhausted. Settings shows each key's enforced limit and scopes. The queued audit path also retains its database-backed active-job quota.
- The latest disposable browser journey passed: sign-up, queued audit, worker execution, transactionally queued completion event, eight saved steps matching eight dashboard timeline entries, 390px reflow, and a second account denied run/status/export access. Better Auth's automatic schema check is skipped during Next build generation; the Kysely adapter reports that runtime automatic schema validation is unavailable. A follow-up production build passed without the database warning, and explicit account registration, JSON round-trip, concurrent quota, and owner-filter checks passed against the configured database.
- The readiness endpoint now returns 503 when any required auth or audit table is absent, rather than accepting a database that merely responds to `SELECT 1`. The live foundation check confirmed readiness 200 and all eight required auth tables; TypeScript and lint passed.
- Run/status responses now use the saved status and evidence: failed runs are no longer labeled completed, and incomplete legacy rows return 409 instead of fabricated task success, effort ratio, or tier metrics. A disposable database route test passed for failed status, incomplete evidence, complete evidence, and cross-owner denial. Audit evidence, its completion outbox event, and the originating job's completed state now commit in one transaction. Stale final-attempt jobs preserve a run that was already committed; the sequential recovery and running-cancellation tests passed.
- A browser journey exposed an intermittent navigation race during page evaluation. The auditor now retries context-destroyed observations after the new document reaches DOM readiness, records interrupted observations, and suppresses announcement-gap claims for those steps. A real-target smoke audit, the full updated UI journey, TypeScript, lint, and the final production build passed afterward, including the atomic job result ID, dashboard/DB step match, and two-user isolation. Detector stability across many sites and repeated runs remains unmeasured.
- Saved targets now use the existing `websites` table with owner-scoped create/list/read/update/delete, validated origins, environment values, duplicate checks, and deletion protection for linked journeys. The workspace screen can save and edit a target, then open its origin in the audit form. A disposable database lifecycle test and a full browser journey passed, including save → edit → linked audit → worker → persisted evidence → rendered result → second-account isolation. The targets are explicitly unverified; they are not yet projects with membership.
- The browser journey exposed a pre-hydration form submit that placed target fields in the URL. Saved-target and audit submit buttons now remain disabled until their client handlers attach, and their HTML fallback uses POST. The updated browser journey passed without this leak.
- Audits started from saved targets now carry an owner-validated target ID through the queue and worker, reuse or create a goal flow, and persist `runs.flow_id`. History joins the linked target's name and environment. Two full browser journeys passed with database and API assertions for the link, history label, and second-account rejection; the latest production build passed. Editing the URL in studio clears the link. Direct audits remain unlinked.
- A real audit of an external page exposed an announcement-gap false positive when navigation interrupted observation. Navigation now marks that observation incomplete and suppresses the claim. The same journey passed afterward. Detector precision across a representative site set remains unmeasured.
- Webhook retries now persist a success marker per subscriber in the durable job payload before advancing, and resume without resending to subscribers already marked successful. Delivery IDs stay stable per event and subscriber. A disposable two-subscriber test exercised the actual queued worker: partial failure left the job pending and saved the successful subscriber, then the retry completed without resending to it. A process crash after the remote endpoint accepts delivery but before the marker commits can still resend; receivers must deduplicate the stable delivery ID.
- Public target validation now rejects additional IANA special-use IPv4/IPv6 ranges and defaults private targets to blocked in every environment. Trusted local fixtures require `ALLOW_PRIVATE_TARGETS=true` outside production; production ignores that opt-in. Target-policy regression cases, TypeScript, and targeted lint passed. Browser request validation still cannot guarantee protection against DNS rebinding after validation; deployment egress controls remain required.
- Audit jobs now persist a bounded progress trail of step and finding summaries in their durable payload. The owner-scoped status API returns it, and studio shows restored counts while a job runs. Progress writes are flushed before the completion transaction. A full authenticated browser journey verified the saved trail against eight persisted steps and the status response, plus the prior two-user isolation checks. Live mid-run rendering and crash recovery of each individual progress write remain to be exercised separately.
- Progress events now carry the worker attempt number, so a retried audit displays its current attempt rather than mixing earlier observations into the count. A recovery test and pure progress filter test passed. Reopening a queued job URL restores the owner-scoped target, goal, and saved-target link; transient status read failures retry. The full authenticated browser journey passed after a reload before worker execution, followed by the audit and two-user isolation checks.
- Production authentication now rejects a missing or short secret instead of using the development fallback, and unconfigured database requests fail explicitly instead of returning empty mock results. A live adapter test verified distinct reserved connections, cross-connection isolation, and rollback; a production import with no secret failed as expected. Better Auth still reports that automatic Kysely schema validation is unavailable, so the explicit readiness table checks remain necessary.
- API key scope checks now take precedence over an ambient session cookie when a bearer key is explicitly supplied. A browser journey created a read-only key, submitted a write with both key and cookie, and received 401. A new additive migration adds shared per-key window counters and a key-hash index; its SQL was applied directly to the configured database for verification. Four concurrent disposable requests admitted exactly two, rejected two with 429, and reset after the window. A route-level 429, finding review regression, full authenticated browser journey, and readiness check passed. The migration has not been validated on an isolated database or applied through a hosted migration pipeline.
- The unused public-audit helper now consumes the same authenticated key identity; its duplicate process-local key bucket and verifier were removed. The shared counter, scope, and 429 route checks passed again, and the key-hash index and RLS state were asserted against the configured database.
- The supported `audit.completed` webhook subscription API and Settings screen now work: owner-scoped list/create/pause/resume/remove, public HTTPS destination checks, duplicate and ten-endpoint limits, and a signing secret displayed only at creation. A full browser/database journey verified those actions, secret exclusion from list responses, private destination rejection, duplicate rejection, second-account denial, and removal, then completed the normal audit. The browser run exposed and corrected a pre-hydration form race and a malformed UUID validator in PATCH/DELETE. Transport checks now also reject additional special-use IPv6 destinations. A live external subscriber has not been used to verify delivery or signature consumption.
- A disposable audit now deliberately throws after the `runs` insert inside the production evidence transaction. The database check confirmed no run, finding, step, or completion event survived, and the originating job remained running without a result ID. This proves rollback at a real audit persistence checkpoint; process termination during commit remains a separate recovery case.
- Stale-worker recovery now writes `result_id` when it recognizes an already committed run, including an exhausted attempt. The disposable recovery check also proves an exhausted job with no run fails and a stale job with no run is reclaimed, retried, and saves a fresh audit. This simulates the persisted states left by a crash; an actual OS-level process kill during commit has not been exercised.
- The script-level domain crawler now validates its entry URL and every redirect hop, refuses private and cross-origin destinations, limits redirect depth, and reports an unreachable synthetic home route with status 0. A mocked redirect test confirmed no request reached private or external redirect targets. The public crawler API remains disabled; DNS rebinding between validation and connection still needs deployment egress controls.
- The auditor no longer invents a mouse baseline by dividing recorded keyboard steps by 3.8. It stores `effortRatio: null` until a comparable baseline is actually measured. CI and draft PR text show the metric as unavailable; a requested effort budget cannot pass without a measurement. A live audit verified the null value in both the returned result and saved payload, and TypeScript and script syntax checks passed. Actual baseline collection and detector calibration remain required.
- The legacy CI summary no longer calls synthesized patch text a verified one-click fix. The PR helper now refuses publication even with a token until source-linked verification and repository authorization exist, returns no simulated PR URL/number, labels its text as an unverified draft, and emits no invented source-line annotations. A no-network publication regression passed; TypeScript, lint, and script syntax checks passed. The complete source-repair and draft-PR workflow is still unimplemented.
- Standalone CI audits now require an explicit validated target and can run in non-persistent mode. This avoids an ownerless database run and training-trajectory writes for CLI checks; a real-page audit returned evidence while database queries confirmed neither row type was created. Local fixtures require the explicit private-target opt-in outside production. CI scripts also reject malformed effort budgets and report missing target configuration clearly.
- Audit jobs now write ordered `queued`, `started`, `step`, `finding`, `completed`, `retry`, `failed`, and `cancelled` events to an indexed Postgres table. Progress and its bounded job preview commit together under the worker lease; completion commits with evidence and the outbox event. The owner-scoped cursor endpoint replays events, and Studio counts steps/findings from the durable rows. A real queued audit matched event counts to saved evidence, a browser journey verified cursor replay, cancellation, and second-account denial, and stale recovery tests verified retry/failure/completion events. The additive migration was applied directly to the configured database for verification; hosted migration history and an isolated migration run remain unverified.
- Readiness now requires the audit event table and all columns used by enqueue, worker, and replay. The configured database passed live readiness, account registration, JSON round-trip, concurrent quota, and owner-filter checks. A regression test confirms the schema predicate fails when the event table or required column is missing; TypeScript and lint passed after moving that helper out of the Next.js route module.

## Still required before a private beta

1. Provision an isolated test database; validate migrations, OS-level process-crash recovery during commit, and key scopes. Auth adapter connection affinity and rollback, audit evidence rollback, and recovery from simulated stale worker states passed against the configured database, but this is not an isolated migration test.
2. Verify delivery with an authorized live webhook subscriber. Subscription CRUD, completion outbox events, per-subscriber retry progress, and durable owner-scoped audit event replay work; a crash between remote acceptance and the local marker still requires receiver deduplication. The current Studio status UI polls durable event counts.
3. Complete organization membership controls and the broader project model. Saved personal targets, environment labels, and linked goal flows/runs now work; review history is tested with a real finding and owner isolation.
4. Validate all target-access paths, redirects, provider prompts, and artifact permissions. Enforce egress restrictions outside the browser; restore experimental endpoints only after authorization and integration tests.
5. Implement exact-commit source repairs, isolated builds/replay, authorized repository installation, and explicit publication approval.
6. Replace stale E2E suites with current authenticated application journeys; evaluate detector precision/recall and negative controls; perform manual assistive-technology testing.
7. Validate deployment, graceful shutdown, backups/restore, retention/deletion, monitoring, budgets, and support procedures.

The original audit remains the source of the intended final scope. This status file must not be used to mark untested code or unfinished features as complete.

## Rebuild Phase 1 — pruning (15 December 2026)

- Removed 23 API routes that only returned HTTP 410 (including schema setup and HTTP worker ticks), the always-404 scorecard page, 33 library modules no longer reachable from the app, worker, kept scripts or tests, 32 legacy phase/demo scripts, and the stale tier 1–4 E2E suites.
- Removed 15 unused npm dependencies (Bedrock admin/S3/STS clients, Strands SDK, transformers.js, isomorphic-git, parse5, Supabase SSR/server, shadcn, cva, cn, tw-animate-css, Base UI, wait-on). `eslint-config-next` now matches Next.js 15, and lint covers all of `components/`.
- `AuditorCore` still imports the genome, ML-ranking and LLM-router modules. Removing them changes audit behavior, so it waits for the detector benchmark that can show the change does not regress findings.
- Verified after pruning: TypeScript, lint, production build, 18/18 security tests, and the week 2–5 engine fixture suites.

## Rebuild Phase 2 — design system (15 December 2026)

- Tailwind v3 and the stale "Lorenzo" palette were replaced by Tailwind v4 with semantic tokens (`app/styles/tokens.css`) in warm-light and ink-dark themes. The theme is applied before first paint and follows the system setting by default. Geist Sans and Geist Mono are bundled locally.
- New `components/ui` kit: Button/ButtonLink, Field/Input/Select/Textarea, Badge, Alert, Card, EmptyState, Dialog (native modal with focus return), Tabs (roving tabindex), ThemeToggle, Kbd, Spinner/Skeleton, and the `FocusPath` identity motif. Live reference at `/design`.
- All 70 hard-coded colours in the legacy screen CSS now resolve to tokens, so existing screens follow both themes. The legacy CSS sits in a cascade layer below Tailwind.
- Gates added to CI: token contrast (69 pairings per theme, WCAG 2.2 AA) and an axe run with zero allowed violations on `/`, `/login` and `/design` in both themes, plus dialog/tabs keyboard checks and 360px reflow. All passed locally against the production build, along with the existing public-UI journey check, TypeScript, lint and 18/18 security tests.
- Not verified: authenticated workspace screens in light theme (they need a signed-in account and database). They use the same tokens, but Phase 3 rebuilds them and must add them to the axe gate.

## Rebuild Phase 3 — screens (15 December 2026)

- The workspace was rebuilt around the audit lifecycle on `components/ui`: a sidebar shell (mobile drawer as a native modal), Overview, New audit, live Job progress (polling, cancel dialog, redirect to the run when finished), Runs, Run detail (focus-path timeline, findings with Review / Detector data / Certificate tabs, `j`/`k` navigation, selection kept in the URL), Findings, Targets, Reports and Settings. The single "Studio" page was split into these routes; old links redirect.
- Destructive actions (cancel audit, remove target, revoke key, remove webhook) use the shared Dialog instead of inline confirms or `window.confirm`. One-time secrets use a shared reveal panel.
- Landing and sign-in pages were rebuilt; the interactive example labels itself as illustrative and the landing page states its limits rather than quoting scores.
- `legacy.css` (1,461 lines) was deleted. All screens now style only through tokens and utilities.
- Verified locally against the production build: TypeScript, lint, token contrast, the axe gate (0 violations on `/`, `/login`, `/design`, light and dark), dialog/tabs keyboard checks, 360px reflow, the public-UI foundation check, and 18/18 security tests.
- Authenticated journey (`scripts/verify-visual-journey.ts`) passed against the configured database with disposable accounts, which it removed afterwards: signup, queued-audit cancellation, webhook CRUD, saved target → new audit → worker → run detail, two-user isolation, and zero axe violations on eight workspace pages in light and dark. It found and fixed a sidebar overflow (fieldset min-content width) and three stale test expectations.
- Observed: two runs of the same goal on https://example.com recorded 8 and 2 steps with different task outcomes. Run-to-run variance in the agent is real and is a target for the Phase 4 benchmark.

## Rebuild Phase 4 — engine depth (15 December 2026)

- Detector benchmark (`npm run bench`, `docs/BENCHMARK.md`): 18 labelled pages including accessible negative controls and 7 held-out cases, scored per element against the real `AuditorCore` pipeline. Baseline vs now (rules policy, 3 repeats, all cases stable): trap precision 0.33 → 1.00, recall 0.50 → 1.00; unreachable recall 0 → 1.00; silent-change precision 0.33 → 1.00, recall 0.50 → 1.00; names 1.00 precision, 0.67 recall (icon-font glyph missed). CI job `detector-benchmark` fails below F1 0.8.
- Reproducible agent policy (`BARRIERLENS_AGENT_POLICY=rules`): no model calls. The earlier run-to-run variance came from model-chosen keys deciding what was tested.
- Deterministic keyboard sweep before each journey: Tarjan analysis of the full Tab/arrow/Shift+Tab focus graph, closed-cycle trap rule guarded by document exits, and reachability of every operable control including CDP-detected click listeners. Open dialogs get a containment probe. Removed: trap evidence from the agent's own walk and the symbolic modal check keyed to a fixture selector.
- Observer now records added text nodes (the common `textContent = …` error pattern); a change is not silent when focus moves inside it.
- Live job progress over Server-Sent Events (`/api/audit/stream/[id]`): tails the durable event log, `Last-Event-ID` resume, heartbeat, lifetime cap, owner check; the job page falls back to polling.
- Run diff (`/dashboard/runs/[id]/compare`): findings matched by kind and element (trap cycles order-independent) into new / resolved / still present; unit-tested.
- Replay on the run page: step-through player synced to the timeline, plus "Copy as Playwright script" that reproduces the recorded keys from a fresh load (string-escaped; unit-tested).
- Fixed a latent worker bug: tsx-compiled functions passed to `page.evaluate` referenced `__name`, which does not exist in the page; audited pages now get a no-op helper.
- Verified: TypeScript, lint, build, 13/13 unit tests, week 2–5 engine suites, 18/18 security tests, token contrast, axe gate. The authenticated journey, extended to cover these pages, passed against the production build: the job page reached the SSE transport, replay stepping moved `aria-current` along the timeline, the compare page showed its single-run empty state, and axe found zero violations on the workspace pages (compare included) in light and dark. Its disposable accounts and targets were removed afterwards (0 left).


## Phase 5: GitHub Action and deployment (December 2026)

- The repository root is now a composite GitHub Action (`action.yml`). It audits listed pages in headless Chromium with the deterministic rules policy, so it needs no database or keys. It fails on findings at or above a severity and evidence threshold, writes a job summary, JUnit, JSON and step outputs, and can keep one pull request comment updated in place. With a `baseline` report, only new findings can fail. The gate policy lives in `lib/barrierlens/ci/gate.ts` (5 unit tests). `scripts/barrierlens-ci.ts` replaces `barrierlens-ci.mjs`, whose report overstated its version and failed checks on the agent's goal judgement.
- Evidence tiers corrected: the focus-order heuristic (DOM order against layout position) and the icon-keyword name check were labelled *proven*. They are now *suspected*, so they are reported without failing checks by default. On the labelled control pages, the focus-order heuristic fired on two of three accessible pages. Benchmark results are unchanged: precision 1.00 in all categories; recall 1.00 except names (0.67); identical across repeats.
- `action-selftest.yml` runs `uses: ./` on labelled pages: three barrier pages must fail, three accessible controls must pass, and the barrier pages must pass against their own baseline. The same three outcomes were verified locally, including from a foreign working directory.
- Deployment: one image for web and worker (`Dockerfile`), running as an unprivileged user with Chromium pinned to the installed Playwright version, and with no secrets in the image. Compose runs web and worker. The Python ML backend is an opt-in profile. The new CI job `container-image` builds the image, launches Chromium inside it, loads the worker module and checks that the web server starts and fails closed without a database. Docker is not available on the development machine, so these container checks run only in CI. Environment contract and topology: `docs/DEPLOYMENT.md`.
- CI now also runs on pushes to `rebuild`. The duplicate `barrierlens-pr.yml` was removed.
- Verified locally: TypeScript, lint, build, 18/18 unit tests, 18/18 security tests, benchmark (1 repeat). No hosted deployment was made in this phase.

## Claims and correctness pass (December 2026)

The user chose not to deploy to a paid host. This pass checked every claim in the repository against code, tests and live behaviour.

- **Docs rewritten from code.** `ARCHITECTURE.md` and `API_REFERENCE.md` described a swarm, do-calculus repair, a 768-dimension genome, Neon, unlisted endpoints and a hosted URL. They now describe the 16 actual routes and the actual pipeline. The README states that nothing is hosted publicly; the old Vercel URL serves a pre-rebuild build, and the documented EC2 address does not respond. The AWS deployment doc, `amplify.yml` (which copied secrets into build output) and the EC2 user-data script were removed. The user-data script contained the Supabase project ID and publishable key, but no password; they remain in Git history. `render.yaml` stays, documented as not deployed.
- **External check on W3C's Before-and-After demo** found three bugs:
  - a false keyboard trap on long pages, because leaving the document was not an exit;
  - partial walks could have produced trap and unreachable claims;
  - a spoofed user agent drew a Cloudflare challenge, which was then filed as an ordinary finding while the run passed.

  Fixes: document exits count as exits; partial sweeps are recorded (`coverage`) and shown on the run page, CI report and HTML export; the browser identifies honestly; challenges stop the audit with "nothing was audited", fail CI and are not retried. After the fixes, the inaccessible page reports 14 unreachable links, each verified by hand as `onfocus="blur()"`, and the repaired page reports none.
- **Evidence tiers made consistent:** silent changes are *observed* (measured, not replayed). The focus-order and icon-keyword heuristics are *suspected*. The VPAT-style report never states "Supports", and its code header no longer claims to be official.
- **Benchmark:** 19 cases, including the new `control-long-footer.html` regression control; 19/19 stable over 3 repeats. Precision is 1.00 in all categories; recall is 1.00 except names (0.67). An intermediate coverage rule that cut unreachable recall to 0.50 was caught by the held-out cases and fixed.
- **GitHub CI:** all three workflows pass on `18bd85a`. The engine job had never installed Chromium.
- The authenticated journey now also covers triage of a real finding, HTML/JSON export content, comparison of two runs with findings, and the findings list, using the W3C demo page. It passed on 2026-12-15 against a production build (`next start`, rules policy): all 20 steps passed, including 14 unreachable links on the W3C page, triage, export, two-run compare, the findings list and two-user isolation. Cleanup left no test accounts in the database.

## Phase 6: cut and tell the truth (December 2026)

The roadmap (`docs/ROADMAP.md`) found that a large part of the code affected no result, and that two "trained" components were not trained on real data. This phase removed them.

- **Removed from the audit pipeline:** the LLM router (local model, Bedrock, Groq, Gemini), the action ranker (a LightGBM model fitted to 2,500 rows generated from a hand-written formula), the "conformal" impact model (fixed constants labelled as calibrated), goal deduction, Reflexion memory, set-of-marks badges, trajectory logging, the input fuzzer, the cross-modal divergence score, the exploration graph and state fingerprints, and seven engines that were created but never called.
- **Deleted:** the optional Python service (`backend/`), 30 library files with no path to a result, their tests and verify scripts, one unused fixture, and the `@aws-sdk/client-bedrock-runtime` dependency. About 13,100 lines; tracked source went from 29,655 to 18,864 lines.
- **Replaced with rules:**
  - The observation walk is a fixed key policy (`agent/keyboard-walk.ts`).
  - Severity is a documented rule per finding kind (`engines/severity.ts`); runs no longer carry a 0–10 score or an interval.
  - The icon-name check is a rule module (`engines/icon-name-check.ts`) and stays *suspected*.
- **Removed options that could not be honest:**
  - `require-goal` and `policy` are gone from the Action and the CI script. No step completes a task, so task success is never claimed.
  - The run page and compare view show keyboard-sweep coverage instead of "Task goal".
- **Database:** migration `20261217000001_drop_unused_tables.sql` drops 13 tables no code reads or writes. Five of them held old rows from the removed features (`audit_trajectories` 224, `barrier_genomes` 18, `configuration` 9, `llm_calls` 7, `fixes` 1). With the owner's approval it was applied on 2026-12-17 in one transaction. Afterwards none of the 13 tables exist; the 15 tables the health probe requires are present; `verify-nonpersistent-audit` and `verify-database-foundation` pass. Dropping `states` also removed the unused `steps.state_id` foreign key.
- **Verified:**
  - TypeScript, lint and the production build pass.
  - Tests: 22/22 unit, 14/14 security. Four security tests went with the deleted Python service and PR bot.
  - Engine suites: 75/75 checks.
  - Benchmark: 19/19 stable over 3 repeats, with the same counts as before the change.
- **Not run in this phase:** the authenticated journey, because it writes to the database.

## Phase 7: proof (December 2026)

- **Trap proofs** (`replay/trap-proof.ts`):
  - Each keyboard trap is replayed from page load in a new browser context.
  - An oracle checks that focus stays in the trap through Tab and Shift+Tab, and Escape for dialogs.
  - Zeller's ddmin (at most 24 oracle calls) shortens the key sequence.
  - The shortest sequence is replayed 3 times. The trap stays *proven* only if all 3 reproduce; otherwise it becomes *observed* and the summary says why.
  - The 3 corpus traps were already minimal (2, 3 and 1 keys) and proved 3/3.
  - On the demo page's dialog trap, ddmin cut the walk's 6 keys to 5.
- **Timing fix:** the sweep, the oracle and the exported tests wait for queued timers and the next frame after each key press. Before this, the refocus trap was missed in 1 of 3 runs, because focus was read before the page's `setTimeout(0)` handler ran. Afterwards it was found in 6 of 6 runs.
- **Regression-test export** (`replay/regression-tests.ts`):
  - One Playwright test per trap, unreachable control and empty name. Each test asserts the accessible behaviour.
  - Available from the API (`/api/audit/<id>/export?format=playwright`), as a run-page button, and from CI (`regression-tests/page-N.spec.ts`).
  - `npm run test:exports`: 9/9 exported tests fail on the 8 barrier pages and 9/9 pass on fixed copies.
- **CI report:** for each trap, the keys from page load, the replay result and a Mermaid focus-path diagram (`ci/focus-path.ts`). The exported tests replace the journey replay script in the summary.
- **Fixes found with the demo page** (`examples/demo-site/`):
  - The walk pressed Enter repeatedly on the first button and never opened the newsletter dialog. It now activates each button once, before the Escape check.
  - The focus-order heuristic compared accessibility-tree extraction order with layout, which produced a false "τ = 0" on a correctly ordered page. It now uses the Tab order the sweep observed, with document-relative boxes, only for complete sweeps and at least 4 controls.
  - After both fixes, the broken demo page fails with 3 blocking findings (unreachable control, unnamed button, dialog trap). The fixed page passes with 0 findings. Its 3 exported tests fail on the broken page and pass on the fixed one.
- **Verified:**
  - TypeScript, lint and build pass.
  - Tests: 37/37 unit, 14/14 security. The engine suites pass.
  - Benchmark: 19/19 stable over 3 repeats with unchanged counts (`rules-phase7.json`).
- **Not done:**
  - The demo repository is prepared in `examples/demo-site/` but not published; that needs the owner's GitHub account.
  - The authenticated journey was not run, because it writes to the database.

