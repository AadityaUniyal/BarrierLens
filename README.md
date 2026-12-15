# BarrierLens

BarrierLens investigates keyboard accessibility barriers in recorded user journeys. The application is a development preview, not a conformance certification service.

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

The optional Python service requires `WORKER_SECRET` and must stay on a private network. In Docker Compose it is an opt-in profile (`--profile ml`); the web and worker services run without it. Deployment, the image and the environment contract: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Verification

```sh
npm run typecheck
npm run lint
npm run test:security   # target policy, auth guard, report integrity, webhook transport
npm run test:engines    # focus-trap, accessible-name, announcement-gap and state-graph fixture suites
npm run test:tokens     # WCAG 2.2 AA contrast of every design-token pairing, light and dark
npm run test:unit       # run diff, focus-cycle rule, reproduction scripts, CI gate policy
npm run bench           # detector precision/recall on the labelled corpus (see docs/BENCHMARK.md)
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
It writes a job summary, JUnit XML, a JSON report and, optionally, one pull request comment that is
updated in place. With a `baseline` report, only new findings can fail.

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
ALLOW_PRIVATE_TARGETS=true BARRIERLENS_AGENT_POLICY=rules npm run barrierlens:ci -- --url=http://127.0.0.1:8765/trap-editor-tab.html
```

## Detector accuracy

The audit pipeline is measured, not asserted. `npm run bench` runs it on 18 labelled pages
(barriers plus accessible negative controls) and scores each finding against the exact element.
In the reproducible rules policy, with 3 repeats, every case gave identical results. Precision is
1.00 in all four categories. Recall is 1.00 for traps, unreachable controls and silent changes,
and 0.67 for accessible names (an icon-font glyph is still treated as a name). Before this work,
trap and silent-change precision was 0.33 and unreachable controls were never reported. CI fails
if any category's F1 drops below 0.8. Method, held-out results and limits:
[docs/BENCHMARK.md](docs/BENCHMARK.md).

## Repository layout

| Path | Purpose |
| --- | --- |
| `app/` | Next.js App Router pages and the owner-scoped API (audit enqueue/status/events/cancel, runs, findings, targets, API keys, webhooks, auth, health) |
| `lib/barrierlens/agent/` | `AuditorCore`: drives Playwright through a keyboard journey and records each step |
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
| `backend/` | Optional internal Python service used by experimental ranking modules |

Experimental modules that never reached the product (genome transfer, swarm/multi-agent arenas, Merkle ledger, causal certificates, AWS mesh) were removed in the December 2026 pruning; they remain in Git history.

## Current limits

- Source-repair publishing and public sharing are not available in the workspace.
- Reports describe observed evidence and remaining evaluation; empty findings do not establish WCAG conformance.
- Registration, concurrent quota reservation, a real worker audit, and two-user route isolation passed against the configured database; isolated failure and deployment tests remain.
- Request-level destination checks are not a replacement for deployment-level egress controls against DNS rebinding and private network access.
- Live webhook delivery verification, organization-wide project workflows, benchmark accuracy studies, and production operations remain implementation work. Audit events now have an owner-scoped cursor endpoint, but retention and migration-pipeline validation are still needed.

See `docs/PROJECT_AUDIT_2026-11-30.md` for the product brief and `docs/IMPLEMENTATION_STATUS.md` for the current delivery state.
