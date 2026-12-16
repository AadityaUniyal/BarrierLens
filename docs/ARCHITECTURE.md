# BarrierLens architecture

BarrierLens tests whether a page can be used with the keyboard alone. It drives a real Chromium
browser, records every key press and where focus went, and reports barriers with the evidence that
supports each one. This document describes the code as it is; [BENCHMARK.md](BENCHMARK.md) describes
how well the detectors work.

## Processes

```
browser ──▶ web (Next.js) ──enqueue──▶ Postgres ◀──claim / write── worker (Node + Playwright)
              ▲                         jobs, runs, steps,            │
              └──── SSE ◀── audit_run_events ◀───────────────────────┘
```

- **Web** (`app/`): pages, sign-in (Better Auth), and an owner-scoped JSON API. It never launches a
  browser.
- **Worker** (`scripts/worker.mjs`, `lib/barrierlens/worker/job-runner.ts`):
  - claims one job at a time with `FOR UPDATE SKIP LOCKED`, so several workers can run safely;
  - sends a heartbeat while it works;
  - lets a job whose lock is older than five minutes be claimed again, up to three attempts, then
    marks it failed.
- **Progress** is written as rows in `audit_run_events`, tagged with the attempt number. The web
  process streams them to the browser over SSE (`/api/audit/stream/{jobId}`), and the browser can
  resume from the last event ID or fall back to polling.

## One audit (`lib/barrierlens/agent/auditor-core.ts`)

1. **Target check.** The URL and every redirect must resolve to public addresses
   (`security/target-policy.ts`).
   The browser identifies itself with its real user agent plus `BarrierLens-Auditor/1.0`. If the site
   answers with a bot challenge or refusal instead of the page, the audit stops with an error that says
   nothing was audited (`agent/target-errors.ts`). It does not report findings about the challenge
   page, and the worker does not retry.
2. **Observer.** A script injected before page scripts run records DOM mutations, live-region
   announcements and focus changes (`cdp/observer-script.ts`).
3. **Deterministic keyboard sweep** (`engines/keyboard-sweep.ts`), before the observation walk:
   - Walk the page with Tab, Shift+Tab and arrow keys to build a focus graph
     (`engines/focus-graph.ts`).
   - **Traps:** find strongly connected components (Tarjan) of the Tab and Shift+Tab edges. A
     component counts as a trap only when focus never left to the document during the walk and the
     walk ended inside a cycle. Without that guard, pressing Tab and Shift+Tab makes any page one
     component. Moving focus out of the document (past the last control) counts as an exit. Traps come
     with the keys that reproduce them.
   - **Partial walks make no claim.** If the page needs more Tab presses than the sweep allows, the walk
     stops at an arbitrary point, and the controls after it would all look trapped or unreachable. The
     run records `coverage.keyboardSweep: "partial"` instead, and the CI report says so.
   - **Unreachable controls:** elements that are operable, because of their role or a click listener
     found through the Chrome DevTools Protocol, but that the walk never focused. Members of a roving
     tabindex group and of radio groups are excluded, because they are reached with arrow keys.
4. **Static checks.** axe-core runs as a baseline, and controls with an empty computed accessible
   name are reported.
5. **Observation walk.** Up to `maxSteps` key presses chosen by a fixed policy
   (`agent/keyboard-walk.ts`): Tab forward, Enter on a focused button, and Escape after three Tabs in a
   row. The same page always gets the same presses, so runs can be reproduced and compared. No model
   is called. The walk exists to trigger state changes; the goal text is stored with the run as a note
   and does not steer the walk.
   - After each step:
     - an open dialog is probed for Tab containment and for whether Escape or a close control
       releases focus;
     - a DOM change that neither a live region nor a focus move announced is reported as a silent
       change.
6. **Persistence.** The run, its steps and findings are saved to Postgres. If saving fails, the job
   reports an error and the run is not marked complete.

## Evidence tiers

| Tier | Meaning | Examples |
|---|---|---|
| proven | Reproducible from page load with a recorded key sequence, or read directly from the browser | keyboard traps (focus cycles and dialogs with no way out); empty computed names |
| observed | Measured in the browser during the run | unreachable controls; silent changes; axe-core violations |
| suspected | Heuristic judgement | focus order compared with layout position (Kendall τ); icon-keyword name check |

Only *observed* and *proven* findings can fail a CI check by default (`lib/barrierlens/ci/gate.ts`).

## Severity

Severity is a fixed rule per finding kind (`engines/severity.ts`), not a model score:

| Severity | Rule | Kinds |
|---|---|---|
| critical | The keyboard user cannot continue | keyboard trap |
| high | A control, message or meaning is unavailable | unreachable control, silent change, misleading name |
| medium | Usable but harder | empty name, focus order heuristic |

axe-core findings keep axe's own impact rating.

## Reports and comparison

- **Run diff** (`diff/run-diff.ts`): a finding's identity is its kind plus its element; for a trap,
  the set of elements in the cycle. Two runs of the same target therefore separate into new,
  resolved and still-present findings.
- **Replay** (`replay/reproduction.ts`): turns the recorded steps into a Playwright test.
- **Export**: a JSON report, and a printable HTML report served with a restrictive
  Content-Security-Policy.

## Interfaces

- **Web workspace**: queue audits, watch progress, replay, compare runs, triage findings, export
  reports, manage saved targets, API keys and webhooks.
- **HTTP API**: [API_REFERENCE.md](API_REFERENCE.md).
- **GitHub Action**: [GITHUB_ACTION.md](GITHUB_ACTION.md).

## What it does not do

- Audit pages behind sign-in on the target site (authenticated target sessions are rejected).
- Test with real screen readers. Announcement checks read live regions and focus, not speech output.
- Prove WCAG conformance. No findings means none of these checks found a barrier on the paths walked.
