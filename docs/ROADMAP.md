# BarrierLens roadmap: from current state to a v1.0 release

Written 2026-12-17 after reading the whole codebase. Every statement about the current state can be checked against the code; the commands used are listed in the appendix.

"Release-ready" here means a **free, open-source v1.0** that a stranger can install in five minutes and trust: published Action, documentation, measured accuracy, live demo. It is a portfolio and learning project, not a commercial product.

---

## 1. Current state

### What works and is measured

| Area | Evidence |
|---|---|
| Keyboard sweep: focus graph, trap detection with Tarjan's strongly connected components, document-exit edges, partial-coverage handling | 19-page labelled corpus: trap and unreachable P = R = 1.00, stable across 3 repeats; W3C Before/After page checked by hand |
| Unreachable controls (click listeners read through CDP, never reached by Tab) | Same corpus; the 14 links on the W3C page were verified by hand |
| Silent state changes (MutationObserver plus focus) | Corpus P = R = 1.00 |
| Empty accessible names (browser-computed name) | P = 1.00, **R = 0.67** (weakest detector) |
| Platform: Postgres job queue (`FOR UPDATE SKIP LOCKED`, heartbeat, stale-lock recovery, retries), SSE progress, Better Auth with passkeys, scoped API keys, HMAC-signed webhooks with DNS pinning, triage, compare, replay, HTML/JSON export | 20-step authenticated journey passes; 22 unit and 18 security tests |
| CI gate: severity and trust thresholds, baseline diff, JUnit, PR comment, composite GitHub Action | Self-test workflow on GitHub passes |

### What is decorative and cannot be claimed

| Finding | Detail |
|---|---|
| **7 of 21 engines in `AuditorCore` are created and never called** | `TemporalModelChecker`, `SymbolicModelChecker`, `LabelQualityClassifier`, `CognitiveEntropyModel`, `FlakinessFilter`, `GenomeStore`, `BarrierGenomeEncoder` |
| **The "trained" action ranker is not trained on real data** | `backend/ml/action_ranker.py` generates 2,500 random rows, labels them with a hand-written formula (`0.50·semantic + 0.28·role + …`), and fits LightGBM to that formula. The model can only reproduce the formula. |
| **The "conformal" impact score is fixed constants** | `ml/conformal-impact.ts` hard-codes a base score per finding kind and a fixed ±0.5/±0.9 "interval". Nothing is calibrated, yet the source is labelled `calibrated_quantile`. |
| 10 library files are not reachable from the app, worker, CI or benchmark | `bot/github-pr-engine`, `crawler/*`, `engines/static-wcag-checks`, `repair/*`, `trace/*`, `ml/visual-text-recovery`, `cdp/cdp-ax-extractor.mjs` |
| The whole Python `backend/` (ml, genome, arena, remedy, vault, inspector) is optional | It runs only under the docker-compose `ml` profile; every call falls back to TypeScript rules. |
| 13 of 31 database tables are never read or written | e.g. `poa_ledger_blocks`, `causal_certificates`, `drift_alerts`, `llm_calls`, `benchmark_*`, `states`, `edges`, `configuration` |
| The goal-driven LLM agent is not measured | Runs vary; all measured numbers use the deterministic `rules` policy. |

About 34,000 lines of source are tracked. Roughly 7,000 of them do not affect any result the product shows: the Python backend, the unreachable files and the never-called engines. For a reviewer, this is the main reason the project reads as confusing. For an interviewer, any of these items can be found and questioned.

---

## 2. The category and where BarrierLens fits

| Tool | What it does for keyboard access | Gap |
|---|---|---|
| axe-core, Lighthouse, Pa11y | Rule checks on the DOM | They do not press keys; Lighthouse lists focus traps as a manual check |
| Accessibility Insights for Web, Tab stops | Highlights and numbers focus as **you** press Tab; partial automatic detection that must be reviewed | Needs a person; not a CI gate |
| Deque axe DevTools, Keyboard IGT | Guided keyboard test that detects traps and tries to escape | Guided, commercial |
| Evinced Flow Analyzer | Multi-step journeys, keyboard and screen-reader issues | Commercial browser extension |
| KeyLens (open source, Telerik blog) | Real browser tabs through a page; checks focus visibility, skip links, roving tabindex | Closest open-source peer |

**Takeaway.** "It presses Tab in a real browser" is not unique. KeyLens does it as open source. BarrierLens needs differentiators that a reviewer can verify:

1. **Proof, not a list.** Every finding comes with the *shortest* key sequence that reproduces it, and as an exported Playwright test that fails until the barrier is fixed.
2. **Cause, not just a symptom.** The finding names the listener or attribute responsible.
3. **States, not one page.** Menus, dialogs and tabs are opened and swept as separate UI states.
4. **Regression gating.** Only barriers that are *new* against a baseline fail the pull request.
5. **Learned judgement where rules fail, measured on held-out websites.**

**Positioning line:** *Keyboard regression tests for every pull request, with a failing test as proof.*

---

## 3. v1.0 scope: five features

Each feature has one job, its own logic, backend depth, and a metric that decides whether it is done. Machine learning is used only where a rule demonstrably falls short. Using ML on a problem a graph algorithm solves exactly would weaken the claims.

### F1. Trap Prover
- **Job:** find keyboard traps and prove them.
- **Logic (algorithmic):** the focus graph and Tarjan SCCs already exist. Add **key-sequence minimisation** (delta debugging, ddmin): shrink the recorded presses to the minimal sequence that still reproduces the trap.
- **Backend depth:** reproduction is re-run in a fresh browser context before a finding is marked `proven`. If it does not reproduce, the finding is downgraded.
- **Done when:** every trap in the corpus has a minimal reproduction that replays successfully on 3 of 3 runs.

### F2. Reachability and Cause
- **Job:** find controls that work with a mouse but not with a keyboard, and explain why.
- **Logic (trained):** an **"is this element interactive?" classifier** (gradient-boosted trees). Features come from the DOM, CSS and CDP: listener types, `cursor`, role, `tabindex`, size, text, ancestry. The current rule (has a click listener) misses delegated listeners and flags wrapper elements; a model trained on labelled real pages can do better, and the comparison is measurable.
- **Cause attribution (rules):** `tabindex="-1"`, `onfocus="blur()"`, `pointer-events` overlays, `inert`, `display` toggles. These come from CDP `DOMDebugger.getEventListeners` and computed style.
- **Done when:** the classifier beats the click-listener rule on **held-out domains** (F1 score, 95% bootstrap interval reported), and every unreachable finding carries a cause class.

### F3. State Explorer
- **Job:** sweep the page in each state, not only as it loads: open menus, dialogs, tabs, accordions.
- **Logic (algorithmic):** bounded breadth-first search over UI states. Activate disclosure controls with Enter or Space, fingerprint the resulting state (the existing `state-fingerprint` engine: DOM and accessibility-tree hash), deduplicate, and sweep each new state. Run the dialog containment probe and the Escape-returns-focus check for each dialog state.
- **Backend depth:** persist the state graph in new, purpose-built tables (the earlier unused `states` and `edges` tables were dropped in Phase 6) and replay any state from its path.
- **Done when:** a new set of corpus cases whose barrier only appears after an interaction (menu, tab panel, accordion) is detected at a measured recall, with state-explosion limits documented. Today only dialogs reached by the agent loop are probed.

### F4. Name and Announcement Checks
- **Job:** controls a screen reader cannot describe, and changes it is never told about.
- **Logic (trained):** a **name-quality classifier**. Given a control's role and computed name, decide whether the name is meaningful. `"Search"` is meaningful; `"button"`, `"icon-24"`, `"click here"` and `"btn_submit_v2"` are not. Start with logistic regression on character n-grams plus role features, and only move to a larger model if it fails. This replaces the keyword heuristic and targets the R = 0.67 weakness.
- **Silent changes (rules):** keep the MutationObserver plus live-region logic.
- **Done when:** name recall is ≥ 0.85 at precision ≥ 0.95 on held-out domains, or the shortfall is reported honestly.

### F5. CI Gate and Regression Tests
- **Job:** fail a pull request only for new barriers, and hand the developer a test.
- **Logic (algorithmic):** **stable finding fingerprints.** Today a fingerprint is kind plus selector, which breaks when class names change. Match findings across runs with a selector-independent signature (role, name, landmark path, text) and fuzzy matching.
- **Output:** one PR comment with a focus-path image, the minimal reproduction, the cause and a fix hint. A generated `*.spec.ts` per finding.
- **Done when:** on 10 recorded before-and-after commits, a refactor that keeps the same barrier produces no new findings, and a newly introduced barrier is always flagged.

### Kept as platform, not features
Queue and worker, auth, API keys, webhooks, triage, compare, replay. They are already deep. Mention them as engineering, not as headline features.

### Removed from v1
The goal-driven LLM agent, genome, Python ML backend, symbolic and temporal model checkers, impact "intervals", compliance-report emphasis, and unused tables. Severity becomes a transparent rule: blocks the page, blocks a control, or degrades. The rule is documented, and the agent can return later as a measured "journey mode".

---

## 4. Data plan for the trained models (F2, F4)

Models are only as credible as their data. Reviewers will ask these questions first.

1. **Corpus:** 40–60 public pages from at least 25 different domains, chosen to cover common UI kits. Respect `robots.txt`, crawl slowly, and store page snapshots for reproducibility.
2. **Labelling:** add a small labelling view to the dashboard: element highlight plus a yes/no/unsure answer. Store labels with the labeller and a timestamp. With one labeller, report it as a limitation; if a classmate can label a 10% overlap, report Cohen's κ.
3. **Leakage control:** **split by domain**, not by element. Pages from one site share templates, so a random split would inflate scores. Keep a final holdout of domains that is not used during development.
4. **Baselines first:** each model must beat the existing rule on the same split, or it does not ship.
5. **Report:** precision, recall, F1 and bootstrap 95% intervals; an ablation of the top features; calibration (reliability curve); 10 failure cases with screenshots; and a one-page model card for each model.
6. **Serving:** export to ONNX or plain JSON trees and run inside the Node worker, so there is no Python service at runtime. Version the model and record the version in every run.

---

## 5. Phases

| Phase | Weeks | Work | Exit criterion |
|---|---|---|---|
| **6. Cut and tell the truth** (done) | 1 | Delete unused engines, ML stubs, `backend/`, unreachable files; migration to drop unused tables; one linear pipeline in `AuditorCore`; transparent severity rule | No unreachable modules; every README claim links to a test or benchmark row |
| **7. Proof (F1 + F5 output)** (done; demo repository not yet published) | 2 | ddmin minimisation, verified reproduction, exported Playwright tests, PR comment with focus-path image, public demo repository with a failing PR | The exported test fails before the fix and passes after it, for every corpus trap |
| **8. Data** | 2 | Real-site corpus, labelling view, domain-split dataset, rule baselines measured | Labelled dataset committed (snapshots plus labels), baseline table in `BENCHMARK.md` |
| **9. Trained models (F2 + F4)** | 2–3 | Interactivity classifier, name-quality classifier, cause attribution, model cards | Each model beats its rule baseline on held-out domains, or the result is reported as negative |
| **10. State Explorer (F3)** | 2 | Bounded state BFS, persisted state graph, dialog checks per state | Recall on new interaction-gated corpus cases is measured and reported |
| **11. Stable gating (F5 matching)** | 1 | Selector-independent fingerprints, before-and-after commit tests | Zero false "new" findings on refactor-only commits |
| **12. Launch** | 1–2 | Landing page, docs, Action v1.0 tag, free hosted **report viewer** (static), 90-second video | A stranger installs the Action from the README in under 5 minutes |

The total is about 12 weeks part-time. Phases 6 and 7 alone already make a strong portfolio piece. Stop after any phase if the return drops.

### Free hosting without a paid worker
The paid Render worker is not needed. Audits run **inside the user's GitHub Actions runner**: the Action already does this. Publish the dashboard as a **static report viewer**: it loads a run's JSON report from a URL or file upload and shows the timeline, findings, focus path and replay. It can be hosted for free on Vercel or GitHub Pages and needs no database. The full multi-user app stays runnable locally and through Docker.

---

## 6. Resume claims to earn, filled only with measured numbers

- Built a keyboard-accessibility regression tester that models focus traversal as a graph, proves traps with Tarjan SCC plus delta-debugged minimal key sequences, and exports each barrier as a failing Playwright test.
- Trained an interactive-element classifier and a name-quality classifier on **[N] labelled elements from [D] domains** (domain-split holdout). They reached **[F1 ± CI]** against **[baseline F1]** for the rule-based approach.
- Designed a Postgres-backed job queue (`SKIP LOCKED` leasing, heartbeats, stale-lock recovery) with SSE progress, HMAC-signed webhooks and scoped API keys.
- Shipped a GitHub Action that blocks only new barriers through selector-independent finding fingerprints, with **[false-new rate]** on refactor-only commits.

Do not write a number until the benchmark file that produces it is committed.

---

## 7. Landing story

**Headline:** Your tests pass. A keyboard user still can't check out.

**Subhead:** BarrierLens presses Tab through your pages on every pull request, proves each keyboard barrier with the shortest key sequence that reproduces it, and hands you a failing test.

**Narrative (four sections):**
1. **The gap.** Rule checkers read your HTML; they do not press keys. A focus trap in a date picker passes every static check. *Visual: a focus-path line looping inside a widget.*
2. **The proof.** One finding card: what, who it affects, the minimal key sequence, the cause (`keydown → preventDefault()`), the fix, and a test file to download.
3. **The workflow.** Three steps: add the Action → open a pull request → the new barrier fails the check with a comment. Existing barriers are a baseline, not a blocker.
4. **The honesty.** A measured accuracy table with its corpus and holdout, and a "What it does not check" list. This section builds more trust than any adjective.

**Call to action:** `uses: <owner>/barrierlens@v1`, with the five-line YAML snippet and a link to the demo pull request.

**Do not use:** "AI-powered", "100% compliance", scores out of 100, testimonials, or user counts. The page claims nothing that is not measured.

---

## 8. Design system: "instrument" palette

The category is a developer tool that people must trust on accessibility. It should feel calm, precise and evidence-first, like a measuring instrument. The signature element stays the **focus path**: a numbered line across the page.

**One change from the current tokens:** the brand accent today is amber (`--accent-text #8a4d00`), almost identical to the warning colour (`--warning-text #8a5300`). In a tool whose output *is* warnings, the brand colour must not look like a status. Move the brand to a focus violet and keep amber only for warnings.

| Token | Light | Dark | Use |
|---|---|---|---|
| `--bg` | `#F7F7F9` | `#0B0C10` | Page |
| `--surface` | `#FFFFFF` | `#14161C` | Cards |
| `--fg` | `#14151A` | `#ECEDF2` | Body text |
| `--fg-muted` | `#4E5260` | `#A3A7B5` | Secondary text |
| `--border-strong` | `#80848F` | `#6B707D` | Inputs and controls |
| `--accent` (focus violet) | `#5235E8` | `#A594FF` | Focus path, primary action, focus ring |
| `--danger` | `#C42B1C` | `#FF8A80` | Proven barriers (traps) |
| `--warning` | `#8A5300` | `#F2C56B` | Observed barriers |
| `--success` | `#1E6B45` | `#6FD3A0` | Fixed or passing |
| `--info` | `#0B6396` | `#7CC4F5` | Suspected or heuristic |

Contrast was checked with the WCAG relative-luminance formula. Text pairs measure 5.66 to 17.04, so all are at least 4.5:1 (AA). Control borders measure 3.50 in light and 3.95 in dark, so both are at least 3:1.

**Visual grammar of findings:**
- Focus-path line in accent violet, numbered nodes.
- A trap is a closed loop in danger red.
- An unreachable control is a dashed outline in muted grey, an "island".
- Fixed findings fade to success green in compare view.

**Type:** Geist Sans for UI and Geist Mono for selectors, key sequences and code (already installed).

**Motion:** used only to replay key presses: the path draws node by node. Respect `prefers-reduced-motion`.

---

## Appendix: how the current-state findings were measured

- Unused engines: count of `this.<engine>.` calls in `lib/barrierlens/agent/auditor-core.ts`.
- Unreachable files: an import graph built from `app/**`, `scripts/worker.mjs`, `scripts/barrierlens-ci.ts` and `scripts/benchmark.ts`.
- Unused tables: a search for `FROM|INTO|UPDATE|JOIN <table>` across `app/` and `lib/`.
- Competitor statements: vendor documentation and blog posts, retrieved 2026-12-17 and not independently tested.
  - [Accessibility Insights for Web](https://accessibilityinsights.io/docs/web/overview/)
  - [Deque Keyboard IGT](https://docs.deque.com/devtools-for-web/4/en/devtools-igt-keyboard)
  - [Evinced Flow Analyzer](https://www.evinced.com/products/flow-analyzer-web)
  - [KeyLens on the Telerik blog](https://www.telerik.com/blogs/beyond-static-checks-testing-keyboard-navigation-keylens)
  - [Lighthouse focus-traps audit](https://developer.chrome.com/docs/lighthouse/accessibility/focus-traps.md.txt)
