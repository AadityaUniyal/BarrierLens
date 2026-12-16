# BarrierLens as a GitHub Action

The repository root is a composite action. It audits one or more pages in headless Chromium and fails the
check when a barrier at or above a severity threshold is found with enough evidence. It needs no
database, account or API key, and it makes no model calls: every audit uses the same deterministic
pipeline that is measured in [BENCHMARK.md](BENCHMARK.md).

## Example: audit a preview server inside the job

```yaml
name: Keyboard accessibility
on: pull_request

permissions:
  contents: read
  pull-requests: write   # only needed for comment: true

jobs:
  barrierlens:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npm ci && npm run build
      - run: npx next start -p 3000 &
      - run: npx --yes wait-on@8 http://localhost:3000
      - uses: AadityaUniyal/BarrierLens@<commit-sha-or-tag>
        with:
          urls: |
            http://localhost:3000/
            http://localhost:3000/checkout
          comment: true
```

Pin the action to a commit SHA or a release tag. A branch name means the code you run can change
under you.

## What it checks

For each page:

- **Keyboard sweep.** Every reachable control is found by walking Tab, Shift+Tab and arrow keys. Focus
  cycles that never return to the document are reported as traps. Each trap is replayed from page load
  in a fresh browser, its key sequence is shortened by delta debugging, and it stays *proven* only if
  the shortest sequence reproduces it 3 times out of 3. Operable controls the walk never reaches are reported as unreachable (*observed*).
- **Dialog containment probe.** Open dialogs are checked for Tab containment and for whether Escape or a
  close control releases focus.
- **Names and announcements.** Controls with an empty computed name, and DOM changes that neither a live
  region nor a focus move announces.

A short observation walk then presses keys by a fixed rule for up to `max-steps` steps (Enter once on
each focused button, Escape after three Tabs, otherwise Tab), and the same detectors observe what
changes.

## Inputs

| Input | Default | Meaning |
|---|---|---|
| `urls` | required | Pages, one per line or comma separated |
| `fail-on` | `high` | Lowest severity that fails: `critical`, `high`, `medium`, `low`, `none` |
| `min-trust` | `observed` | Weakest evidence that can fail: `proven`, `observed`, `suspected` |
| `baseline` | | An earlier `report.json`. When it exists, only findings missing from it can fail |
| `goal` | | A note saved with each page's result |
| `max-steps` | `6` | Observation-walk steps per page (1–12) |
| `comment` | `false` | Create one PR comment and update it on later pushes |
| `allow-private-targets` | `true` | Allow `localhost` and private addresses (the runner is yours) |
| `report-dir` | `barrierlens-report` | Where `report.json`, `junit.xml`, `summary.md` and `regression-tests/` go |

The outputs are `passed`, `findings`, `blocking` and `report` (the path to `report.json`). For each
page, the job summary and pull request comment show:

- a table of findings;
- for each trap, the keys from page load, how many fresh-browser replays reproduced it, and a
  focus-path diagram (Mermaid, which GitHub renders);
- the exported Playwright regression tests.

`regression-tests/page-N.spec.ts` holds one test per trap, unreachable control and empty name. Each
fails while the barrier exists and passes once it is fixed, so you can add the file to your own suite.
`examples/demo-site/` is a page with three barriers, its fixed version and a workflow to try this on.

## Evidence tiers and what can fail a check

- *proven*: comes with a key sequence that reproduces the barrier from page load.
- *observed*: measured in the browser (for example, a control with a click listener that focus never
  reached).
- *suspected*: a heuristic judgement. This covers the focus-order heuristic (DOM order compared
  with layout position) and the icon-keyword name check. These findings are reported but do not fail
  the check unless you set `min-trust: suspected`. The focus-order heuristic compares the observed Tab
  order with a top-to-bottom, left-to-right reading of the boxes. It reported nothing on the seven
  accessible control pages, but multi-column layouts can read differently from that rule, so it stays
  advisory.

## Only failing on regressions

To adopt BarrierLens on a page that already has known barriers, save the `report.json` from your main
branch, for example as an artifact or committed under `.barrierlens/`, and pass it as `baseline`. A
finding matches the baseline when its kind and its element are the same; the element is the selector,
or the set of elements in a trap. Known findings appear as *Known*, and only new ones can fail.

## How it is tested

`.github/workflows/action-selftest.yml` runs the action from this repository (`uses: ./`) against
pages from the labelled corpus. The trap, unreachable-control and silent-error pages must fail. Three
accessible control pages must pass. The same barrier pages must pass when their own report is the
baseline. The gate policy has unit tests in `tests/engines/ci-gate.test.ts`.

## Limits

- It tests the pages you list, in one viewport, without signing in. Flows behind authentication need
  a page that is reachable in the job.
- Benchmark numbers come from 19 small labelled pages. They show the detectors behave as intended on
  those patterns; they are not an estimate of accuracy on arbitrary sites.
- It does not replace testing with screen readers and other assistive technology.
