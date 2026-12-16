# BarrierLens

[![CI](https://github.com/AadityaUniyal/BarrierLens/actions/workflows/ci.yml/badge.svg?branch=rebuild)](https://github.com/AadityaUniyal/BarrierLens/actions/workflows/ci.yml)
[![Accessibility and detector benchmark](https://github.com/AadityaUniyal/BarrierLens/actions/workflows/accessibility.yml/badge.svg?branch=rebuild)](https://github.com/AadityaUniyal/BarrierLens/actions/workflows/accessibility.yml)
[![Action self-test](https://github.com/AadityaUniyal/BarrierLens/actions/workflows/action-selftest.yml/badge.svg?branch=rebuild)](https://github.com/AadityaUniyal/BarrierLens/actions/workflows/action-selftest.yml)

BarrierLens tests whether a web page can be used with the keyboard alone. It drives real Chromium,
records every key press and where focus went, and reports four kinds of barrier, each with the
evidence behind it:

- **Keyboard traps.** Found from the focus graph (strongly connected components of Tab and Shift+Tab
  moves). Each trap is replayed from page load in a fresh browser, its key sequence is shortened by
  delta debugging (ddmin), and it is reported as *proven* only if the short sequence reproduces it
  3 times out of 3.
- **Unreachable controls.** Elements that respond to clicks, found through the Chrome DevTools
  Protocol, but that keyboard focus never reaches.
- **Missing accessible names.** Controls whose computed name is empty.
- **Silent changes.** Content updates that neither a live region nor a focus move announces.

Every detector is scored on a labelled corpus that includes accessible negative controls (see
[Detector accuracy](#detector-accuracy)). The same engine runs as a multi-user web workspace (a queue,
a worker, live progress, replay and run comparison) and as a GitHub Action that can fail a pull request
only on new barriers. Findings export as Playwright tests that fail while the barrier exists and pass
once it is fixed.

It is a development project, not a conformance certification service, and it is not hosted publicly.
Run it locally, with Docker Compose, or in CI through the Action.

## Run locally

Use Node.js 22, a configured Postgres database, and Chromium for Playwright. Copy `.env.example` to `.env.local` and configure Better Auth and database credentials. Apply the ordered migrations in `supabase/migrations/` to an isolated development database before using account or audit features.

```sh
npm ci
npx playwright install chromium
npm run dev
```

Start the dedicated queue worker in a separate terminal:

```sh
npm run worker
```

The workspace requires a real account. Create one at `/login`. The landing-page example is explicitly illustrative and works without an account. The workspace is organised around the audit lifecycle, and every record belongs to the authenticated user:

| Route | Purpose |
| --- | --- |
| `/dashboard` | Overview: audits in progress, recent runs, findings that need review |
| `/dashboard/audits/new` | Start an audit: target URL, the task a user must complete, authorization confirmation |
| `/dashboard/jobs/[id]` | Live progress of a queued audit; can be reopened or cancelled while the worker runs |
| `/dashboard/runs`, `/dashboard/runs/[id]` | Run history and the run detail: journey timeline, findings, evidence, review |
| `/dashboard/findings` | All findings, filterable by severity and review status |
| `/dashboard/targets`, `/dashboard/reports`, `/dashboard/settings` | Saved targets, HTML/VPAT exports, API keys and webhooks |

Old `/dashboard/studio`, `/issues`, `/compliance` and `/fixes` links redirect to their replacements.

Deployment, the image and the environment contract: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Verification

```sh
npm run typecheck
npm run lint
npm run test:security   # target policy, auth guard, report integrity, webhook transport
npm run test:engines    # focus-trap, accessible-name, announcement-gap and state-graph fixture suites
npm run test:tokens     # WCAG 2.2 AA contrast of every design-token pairing, light and dark
npm run test:unit       # run diff, focus-cycle rule, ddmin, regression-test export, focus-path diagram, walk policy, CI gate
npm run bench           # detector precision/recall on the labelled corpus (see docs/BENCHMARK.md)
npm run test:exports    # exported Playwright tests fail on each barrier page and pass on its fixed copy
npm run build
```

With the built application running on port 3100:

```sh
node scripts/verify-product-foundation.cjs
BASE_URL=http://localhost:3100 npm run test:a11y   # axe: zero violations, both themes; dialog/tabs keyboard checks; 360px reflow
```

The browser check covers the public pages, interactive example, mobile reflow, reduced motion, anonymous access rejection, and nonexistent scorecards. It does not validate authenticated database workflows.

## Use it in CI (GitHub Action)

The repository is also a GitHub Action. It audits the pages you list in headless Chromium, with no
database or API keys, and fails the check on barriers at or above a severity and evidence threshold.
It writes a job summary, JUnit XML, a JSON report, one Playwright regression-test file per page and,
optionally, one pull request comment that is updated in place. Traps in the summary come with their
replay result and a focus-path diagram. With a `baseline` report, only new findings can fail.
[examples/demo-site](examples/demo-site) is a page with three barriers and a workflow to try it on.

```yaml
- uses: AadityaUniyal/BarrierLens@<commit-sha-or-tag>
  with:
    urls: |
      http://localhost:3000/
      http://localhost:3000/checkout
```

A self-test workflow runs the action against the labelled pages on every push: barrier pages must fail,
accessible controls must pass, and a baseline must suppress known findings. Inputs, evidence tiers and
limits are in [docs/GITHUB_ACTION.md](docs/GITHUB_ACTION.md). The same gate runs locally:

```sh
ALLOW_PRIVATE_TARGETS=true npm run barrierlens:ci -- --url=http://127.0.0.1:8765/trap-editor-tab.html
```

## Detector accuracy

The audit pipeline is measured, not asserted. `npm run bench` runs it on 19 labelled pages
(barriers plus accessible negative controls) and scores each finding against the exact element.
With 3 repeats, every case gave identical results. Precision is
1.00 in all four categories. Recall is 1.00 for traps, unreachable controls and silent changes,
and 0.67 for accessible names (an icon-font glyph is still treated as a name). Before this work,
trap and silent-change precision was 0.33 and unreachable controls were never reported. On W3C's deliberately inaccessible demo page, which was not
written for this project, it reports the 14 links that throw focus away (each checked by hand) and nothing
but two axe target-size notes on the repaired version. CI fails
if any category's F1 drops below 0.8. Method, held-out results and limits:
[docs/BENCHMARK.md](docs/BENCHMARK.md).

## Repository layout

| Path | Purpose |
| --- | --- |
| `app/` | Next.js App Router pages and the owner-scoped API (audit enqueue/status/events/cancel, runs, findings, targets, API keys, webhooks, auth, health) |
| `lib/barrierlens/agent/` | `AuditorCore`: runs the pipeline in Playwright (sweep, checks, a fixed observation walk) and records each step |
| `benchmark/` | Labelled corpus (`cases/`, `manifest.json`) and recorded results |
| `action.yml`, `lib/barrierlens/ci/`, `scripts/barrierlens-ci.ts` | GitHub Action, gate policy and reports (summary, JUnit, JSON, PR comment) |
| `Dockerfile`, `docker-compose.yml` | One image for the web and worker processes; see `docs/DEPLOYMENT.md` |
| `lib/barrierlens/engines/` | Deterministic keyboard sweep and detectors: focus graph (keyboard traps), accessible-name provenance, announcement gaps, state graph, static WCAG checks |
| `lib/barrierlens/worker/` | Postgres job queue: enqueue, lease/heartbeat worker, progress events |
| `lib/barrierlens/security/` | Target URL policy, auth guard, API key rate limits |
| `components/workspace/` | Workspace page header, list rows and formatting helpers |
| `components/ui/` | Accessible UI primitives on semantic tokens; live reference at `/design`, decisions in `docs/DESIGN_SYSTEM.md` |
| `fixtures/` | HTML fixtures with known barriers used by the engine suites |
| `supabase/migrations/` | Ordered schema migrations |

Modules that never affected a result were removed in two passes (December 2026): genome transfer, multi-agent arenas, a ledger, causal certificates, the LLM router, an action ranker trained on synthetic data, a hard-coded "conformal" severity score, and the optional Python service. They remain in Git history; [docs/ROADMAP.md](docs/ROADMAP.md) explains why.

## Current limits

- Not hosted publicly. The web process, the worker and the Docker image are tested in CI; no live deployment exists.
- Audits cover public pages only. Sessions for sites that need sign-in are rejected.
- Detector accuracy comes from 19 small labelled pages. It shows the detectors behave as intended on those patterns; it is not an estimate of accuracy on arbitrary sites.
- No step completes a user task: the observation walk is a fixed key policy, so BarrierLens does not claim that a goal was reached.
- No findings does not mean WCAG conformance, and none of this replaces testing with screen readers.
- Checking target URLs does not replace network-level egress controls against DNS rebinding for the audit browser. Webhook delivery is pinned to the checked address.

Architecture: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). API: [docs/API_REFERENCE.md](docs/API_REFERENCE.md). Delivery log: [docs/IMPLEMENTATION_STATUS.md](docs/IMPLEMENTATION_STATUS.md). The pre-rebuild audit that started this work: [docs/PROJECT_AUDIT_2026-11-30.md](docs/PROJECT_AUDIT_2026-11-30.md).
