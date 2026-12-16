# Detector benchmark

`npm run bench` runs the real audit pipeline (`AuditorCore`, the same code the worker runs)
against the labelled pages in `benchmark/cases/` and scores every finding against ground truth.

```
npm run bench -- --repeats=3                 # all cases
npm run bench -- --split=holdout             # only the held-out cases
npm run bench -- --repeats=1 --fail-under=0.8   # CI gate
```

## Method

- **Ground truth is an element, not a count.** Each expected barrier is the element marked
  `data-bench="<id>"`. A finding is a true positive only if one of the selectors it reports
  (evidence selector, trap component, mutation target) resolves inside that element in a fresh
  copy of the page. Findings that resolve elsewhere, or not at all, are false positives.
- **Negative controls.** Accessible versions of each pattern (a dialog that closes on Escape,
  roving-tabindex tabs, radio groups, `role="alert"`/`role="status"` messages, labelled icon
  buttons, a native `<dialog>`, a disclosure with `aria-expanded`). Any scored finding on these is
  a false positive.
- **Scored categories:** keyboard traps (WCAG 2.1.2), unreachable controls (2.1.1), accessible
  names (4.1.2), silent state changes (4.1.3). axe-core findings are reported but not scored here.
- **Stability.** Each case runs `--repeats` times; a case is stable when every repeat produces
  the same scored outcome.
- **Determinism.** The pipeline makes no model calls, so results are reproducible and the corpus is
  never sent to a third party.
- **Splits.** `dev` cases were used while fixing detectors. `holdout` cases were written after
  those fixes and scored once before any further change.

## Results (rules policy, 3 repeats)

Baseline, before Phase 4 (11 dev cases):

| Category | TP | FP | FN | Precision | Recall | F1 |
|---|---|---|---|---|---|---|
| Trap | 3 | 6 | 3 | 0.33 | 0.50 | 0.40 |
| Unreachable | 0 | 0 | 6 | n/a | 0.00 | n/a |
| Name | 6 | 0 | 0 | 1.00 | 1.00 | 1.00 |
| Silent change | 3 | 6 | 3 | 0.33 | 0.50 | 0.40 |

Held-out cases, first scoring (7 cases, before the fixes they prompted):

| Category | TP | FP | FN | Precision | Recall | F1 |
|---|---|---|---|---|---|---|
| Trap | 0 | 0 | 3 | n/a | 0.00 | n/a |
| Unreachable | 6 | 3 | 0 | 0.67 | 1.00 | 0.80 |
| Name | 0 | 0 | 3 | n/a | 0.00 | n/a |
| Silent change | 3 | 0 | 0 | 1.00 | 1.00 | 1.00 |

After Phase 4 (all 18 cases; 18/18 stable):

| Category | TP | FP | FN | Precision | Recall | F1 |
|---|---|---|---|---|---|---|
| Trap | 9 | 0 | 0 | 1.00 | 1.00 | 1.00 |
| Unreachable | 12 | 0 | 0 | 1.00 | 1.00 | 1.00 |
| Name | 6 | 0 | 3 | 1.00 | 0.67 | 0.80 |
| Silent change | 9 | 0 | 0 | 1.00 | 1.00 | 1.00 |

After the Phase 5 external-check fixes (all 19 cases, including the new long-page control; 19/19
stable; `benchmark/results/rules-phase5.json`):

| Category | TP | FP | FN | Precision | Recall | F1 |
|---|---|---|---|---|---|---|
| Trap | 9 | 0 | 0 | 1.00 | 1.00 | 1.00 |
| Unreachable | 12 | 0 | 0 | 1.00 | 1.00 | 1.00 |
| Name | 6 | 0 | 3 | 1.00 | 0.67 | 0.80 |
| Silent change | 9 | 0 | 0 | 1.00 | 1.00 | 1.00 |

An intermediate version of the coverage rule counted pages with one or two tab stops as partially
walked. It withheld both held-out unreachable findings (recall 0.50) until the rule was corrected to
"settled into a cycle, or passed the end of the document twice". The corpus caught it before it
shipped.

After Phase 6 removed the model-backed parts (the LLM router, the action ranker, the "conformal"
severity score) and made the observation walk a fixed key policy, the scored results are unchanged:
19/19 cases stable over 3 repeats, the same counts as the Phase 5 table above, 809 s
(`benchmark/results/rules-phase6.json`). The old rules mode still used a hand-weighted ranker that
sometimes chose Enter or typed text; replacing it changed no scored outcome on this corpus.

Phase 7 changed four parts of the pipeline:

- the sweep waits for queued timers and the next frame after each key press;
- every trap is replayed and minimised in a fresh browser, and downgraded unless it reproduces 3 of 3 times;
- the walk activates each button once, before the Escape check;
- the focus-order heuristic now uses the observed Tab order.

The scored results are unchanged: 19/19 cases stable over 3 repeats, the same counts, 719 s
(`benchmark/results/rules-phase7.json`). All three corpus traps were proven 3/3 in the replays.

The focus-order heuristic is *suspected* and not scored, so it was checked separately with the
CI script:

- On the seven accessible control pages it reported nothing. Before, it fired on two of three,
  because it compared accessibility-tree extraction order with layout.
- On a test page whose `tabindex` values reverse five buttons, it reported τ = −1.

`npm run test:exports` audits the eight barrier pages and the fixed copy of each (`benchmark/fixed/`),
then runs the exported Playwright tests on both. All 9 exported tests failed on the barrier pages and
all 9 passed on the fixed copies.

## What changed, and why

| Error | Root cause | Fix |
|---|---|---|
| Traps reported on ordinary pages and on an accessible dialog | Trap evidence came from the agent's own walk, whose mixed keys (Tab, Escape, Shift+Tab) form cycles on any page | A deterministic sweep (`engines/keyboard-sweep.ts`) walks every page with the same keys; open dialogs get a containment probe (Tab, Shift+Tab, Escape, reachable Close/Cancel) |
| Editor that swallows Tab missed | The agent never happened to press Tab inside it | Covered by the sweep |
| Unreachable controls never reported | The pipeline had no reachability check; the engine's version only saw nodes the accessibility tree marks interactive, so a `<div>` with a click listener was invisible | Sweep compares focused elements with every operable control, including click listeners found through CDP `DOMDebugger.getEventListeners`, and excludes roving-tabindex members and radio groups |
| Field that refocuses itself on blur missed (held-out) | The trap rule needed more than one known node; this trap hides every other node from the walk | A closed Tab cycle counts as a trap when the forward walk never left the document and some controls were never reached (the guard matters: Tab plus Shift+Tab makes any page one strongly connected component) |
| Opening a dialog reported as a silent change | A divergence score could raise a finding by itself and ignored focus; focus moving into new content is announced | The score enriches evidence only; a change is not silent when focus moves inside it |
| Form error text missed | The in-page observer ignored added text nodes, the usual result of `el.textContent = "…"` | Text-node insertions are recorded, and announced when inside a live region |
| Held-out icon-font case | Case was mislabelled: an emoji in CSS `content` is part of the accessible name | Case corrected to a Private Use Area glyph. Still missed: the name check flags only empty names. Known gap |
| Trap reported on the last footer links of W3C's accessible demo page (found by the external check below) | Moving focus out of the document was not recorded as an edge, and the 10-press Shift+Tab probe only reached the page's tail. On pages longer than the probe, the last few controls looked like a closed cycle | Leaving the document counts as an exit from a component. Regression case `control-long-footer.html` (dev): a false trap without the fix, clean with it |
| Long pages could yield a "trap" and many "unreachable" controls from a walk that ran out of presses | A truncated walk ends at an arbitrary frontier | A walk that hits the press limit without settling makes no trap or reachability claim; the run records `coverage.keyboardSweep: "partial"` and the run page and CI report say so |
| Every finding on a site behind a bot check described the challenge page, and the audit was reported as complete | The auditor sent a fixed desktop-Chrome user agent that disagreed with the real browser, and filed the challenge as an ordinary finding | It now sends the browser's real user agent plus `BarrierLens-Auditor/1.0`, which W3C serves normally. A challenge or refusal stops the audit with "nothing was audited", fails the CI check, and is not retried |

## External check: W3C Before-and-After Demonstration

W3C publishes an inaccessible demo site and a repaired version of it for evaluating tools. Both home
pages were audited with the rules policy (`benchmark/results/external-w3c-bad.json` has the command
and every result):

| Page | Keyboard sweep | Traps | Unreachable controls | axe-core |
|---|---|---|---|---|
| [Before](https://www.w3.org/WAI/demos/bad/before/home.html) (inaccessible) | complete | 0 | 14 | 46 |
| [After](https://www.w3.org/WAI/demos/bad/after/home.html) (repaired) | complete | 0 | 0 | 2 (target size) |

All 14 unreachable controls were checked by hand. Each is a link with `onfocus="blur();"`, which
throws keyboard focus off the link as soon as it arrives. 150 independent Tab presses in a separate
browser never focused any of them. This is not a precision or recall measurement: W3C's issue list
for the page was not used as ground truth, so missed barriers are not counted. It shows the detectors
behave sensibly on a real page that was not written for this project. The check found three bugs,
listed in the table above.

## Limits

- 19 small, hand-written pages by one author. Perfect dev scores show the fixes work on these
  patterns, not that the detectors generalise; the held-out first pass is the better estimate.
  The next step is a larger corpus with independently written cases and real-site samples.
- The sweep covers the page as loaded. Traps that appear later in a journey are found only when
  they are inside an open dialog.
- Silent-change detection still depends on the journey exercising the change.
