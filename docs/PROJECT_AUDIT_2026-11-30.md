# BarrierLens: product and engineering audit

Date: 30 November 2026. Scope: repository-wide inventory, targeted source review of the main user journeys, security boundaries, audit execution, persistence, reporting, repair, tests, and deployment; local production build and browser checks. This is not a line-by-line certification of every module or a penetration test of the deployed service.

## Decision

BarrierLens is an ambitious accessibility research prototype with a presentation layer that currently implies a working production service. It is not ready for customer use. The strongest next investment is a trustworthy end-to-end audit workflow, not more algorithms, agents, visual effects, or cloud services.

Keep the useful engine code and fixtures. Rebuild the contracts between UI, authenticated application services, durable jobs, browser workers, evidence, and reports. Treat experimental features as research until their incremental benefit is measured.

Recommended product promise: **Find and reproduce keyboard accessibility barriers in important user journeys, with evidence developers can act on.** Automated repair is a later, separately verified capability. Conformance reporting must communicate coverage and uncertainty.

## Evidence and verification

| Check | Observed result |
| --- | --- |
| `npx tsc --noEmit` | Passed |
| `npm run lint` | Passed; script covers `app` and `lib`, not `components`, scripts, or Python |
| `npm run build` | Passed; Next.js 15.5.28 |
| Targeted existing UI test, `node --import tsx --test --test-name-pattern='F1.1' tests/e2e/tier1-feature-coverage/ui-navigation-shell.test.ts` | Failed: `Hero headline missing`; test expects a previous UI |
| Landing CTA to studio, local production server | Navigation succeeds; zero `/api/` requests during the journey |
| Anonymous dashboard/settings navigation | HTTP 200; static product UI visible |
| `/scorecard/not-a-real-run` | HTTP 200 and fixed 94% certificate |
| `/benchmark` | HTTP 404 |
| Production URL-policy function, `ALLOW_PRIVATE_TARGETS=false` | `http://127.0.0.1` rejected; `//127.0.0.1` accepted as `https://127.0.0.1/` |
| Report function with failed run and empty findings | 12/12 criteria marked Supports; overall Compliant |
| axe: dashboard | Serious contrast issues on 17 nodes; one landmark issue |
| axe: studio | Serious contrast issues on 15 nodes; heading-order and landmark issues |
| axe: settings | Serious contrast issues on 8 nodes; one critical unlabeled input; heading-order and landmark issues |
| axe: invented scorecard | Serious contrast issues on 9 nodes |
| Mobile dashboard, 390px | No document-level horizontal overflow; navigation is horizontally clipped/scrollable and key actions require substantial vertical scrolling |

Browser captures and the temporary runtime checker are in `test-results/project-audit/` (gitignored). No hosted migrations, live PR creation, third-party target audits, or paid model calls were performed. The complete E2E and Python suites, cloud permissions, live database state, OAuth providers, and Docker build were not validated. Security findings below distinguish source-established paths from locally reproduced behavior.

## Current architecture

The inventory contains 36 API route files and 73 files under `lib/barrierlens`, plus a Python service and numerous verification scripts.

```mermaid
flowchart TD
  UI[Landing and dashboard: mostly local sample state]
  API[Next.js API routes]
  Core[AuditorCore: navigation, detection, persistence, notifications]
  Queue[Postgres jobs]
  Tick[Worker tick HTTP route]
  Daemon[Worker daemon: HTTP polling]
  Browser[Playwright browser]
  DB[Postgres and artifact stores]
  Python[Optional FastAPI ML and audit service]
  UI -. missing main workflow wiring .-> API
  API --> Core
  API --> Queue
  Daemon --> Tick
  Tick --> Queue
  Tick --> Core
  Core --> Browser
  Core --> DB
  Core --> Python
```

The worker container is a polling client; browser execution still happens inside the web service's tick handler. Adding this worker therefore does not isolate browser resource consumption from web requests. TypeScript and Python also overlap in auditing, verification, genome, and webhook responsibilities. Multiple execution paths have diverging validation and authorization behavior.

## Prioritized findings

P0 means resolve before public use. P1 means required for a credible private beta. P2 means polish or later differentiation. File references below are repository-relative.

| ID | Priority | Evidence | Impact and required correction |
| --- | --- | --- | --- |
| SEC-01 | P0 | `lib/barrierlens/security/target-policy.ts`, relative-input early return; locally reproduced | Protocol-relative input bypasses private-address checks. Normalize first, restrict internal fixtures to an explicit allowlist, validate resolved destination, and enforce outbound network restrictions for redirects/subresources as well as initial navigation. |
| SEC-02 | P0 | `app/api/integrations/github/pr/route.ts`, POST accepts caller-selected repo/patch and falls back to server GitHub token without caller authentication | If that token is configured, unauthenticated callers can attempt writes within its permissions. Require authenticated repository installation authorization, immutable verified patch identity, and explicit user dispatch. Remove general server-token fallback. No live exploit attempted. |
| SEC-03 | P0 | `auditor-core.ts` run INSERT omits `user_id`; `runs/list` shares null-owner runs; `runs/[id]` and audit status read by ID without owner check | Private ownership is not carried through execution. Persist owner/workspace at run creation and require it in every read/write. Public sharing must be explicit and revocable, never inferred from NULL ownership. |
| SEC-04 | P0 | `auditor-core.ts` calls `dispatchEvent` without user; `webhook-dispatcher.ts` selects all matching subscribers when user omitted | Audit event metadata can cross tenant boundaries when subscriptions exist. Make tenant identity mandatory and deliver via a transactional outbox. |
| SEC-05 | P0 | `worker/tick` accepts any authenticated context; `setup-schema` accepts any session without admin-role check | Normal users/API keys can reach privileged operations. Require a separate worker identity; remove schema initialization from the web API and run migrations through deployment tooling. |
| SEC-06 | P0 | `backend/app.py` only authenticates if WORKER_SECRET exists; Compose exposes port 8000 and does not pass that secret | Supplied deployment wiring leaves backend authorization disabled. Fail closed at startup and expose the service only on the internal network. |
| TRUST-01 | P0 | All six dashboard pages; `LiveAuditBar.tsx`; `scorecard/[id]/page.tsx` | Most main product screens are demos without demo labels. CTA only navigates, fake PR #84 appears after state update, exports alert, API key roll is local Math.random, arbitrary scorecards render fixed certification. Connect actual services or present clearly labeled examples with unavailable actions disabled. |
| TRUST-02 | P0 | `vpat-generator.ts`; locally reproduced failed-run result | Missing findings become Supports; run failure/coverage does not prevent Compliant. Model tested, failed, inconclusive, and untested evidence separately. Reports are draft evaluation evidence until human review, not automatic legal certification. |
| TRUST-03 | P1 | `auditor-core.ts` around error catch and result construction | Execution errors are logged and followed by a completed result; zero steps become a synthetic wait step. Preserve failure/partial status and stage error. Never manufacture evidence. |
| DATA-01 | P1 | `auditor-core.ts` sequential persistence and catch/log; `runs/list` error returns HTTP 200 with empty data | A run can appear completed despite failed or partial persistence. Use transactional completion and explicit availability errors. Empty state must differ from failed load. |
| JOB-01 | P1 | enqueue creates runId, AuditorCore creates another; worker executes inside 60-second HTTP handler | Polling cannot follow the promised run while execution progresses. Allocate a single durable run before enqueue and pass it throughout. Execute in a long-running worker with heartbeats, cancellation, retry classification, and idempotency. |
| JOB-02 | P1 | tick stale-lock recovery only requeues attempts <3; unknown types return ignored without finalizing | Crashed final attempts and unknown jobs can remain running. Define terminal failure transitions and a dead-letter process. |
| LIMIT-01 | P1 | enqueue calls assertAuditQuota but never beginAudit; limiter only records usage in beginAudit; buckets are process-local | Queue submissions do not consume that quota; horizontal instances do not share limits. Atomically reserve quota during enqueue with a shared store and bound outstanding work per tenant. |
| AUTH-01 | P1 | `AuthModal.tsx`; dashboard client layout; `lib/auth.ts` | GitHub button only routes, API-key entry accepts any nonempty string into localStorage, passkey failures allow entry in development. No server dashboard guard. Establish real sign-up/sign-in/session/logout and enforce server authorization. Reject missing production auth configuration. |
| AUTH-02 | P1 | `lib/auth.ts` custom pg-like adapter wraps postgres.js with connect returning query on the shared pool | Transaction statements are not visibly bound to a reserved connection. Replace with a supported adapter or verify connection affinity and rollback under concurrency. This is a source-level risk, not a reproduced live transaction failure. |
| METRIC-01 | P1 | `auditor-core.ts` baseline steps derived from constrained steps divided by 3.8; token usage uses fixed multipliers | Effort and usage are estimates presented with undue precision. Record measured baselines and actual provider usage, or explicitly mark unavailable/estimated values. |
| REPAIR-01 | P1 | `sandbox-verifier.ts` uses outerHTML replacement; SSIM is calculated from bounding-box delta; `git-patch-generator.ts` synthesizes context without source | DOM experimentation is not a built-source regression test. SSIM is not actually measured. Bind repairs to a repository commit, apply the real source change, build it, replay the same journey, and store real verification evidence. |
| REPAIR-02 | P1 | GitHub PR body has unconditional SUCCESS and zero-regression prose | Even caller-supplied unverified patches receive verification claims. Generate claims exclusively from persisted verification records. |
| CACHE-01 | P1 | `public-audit.ts` benchmark recognition is substring-based; cache key excludes identity/session | Arbitrary URLs containing benchmark or /fixtures/ can enter shared cache, even with authenticated target sessions. Allowlist owned fixtures; never cache private sessions across callers. |
| DEPLOY-01 | P1 | Dockerfile COPY of public directory, which is absent; no .dockerignore; COPY . . | Container recipe has a missing source and sends local env files/key material into build context. Add exclusions and an explicit tested artifact layout. The local PEM is ignored by Git; no claim of Git exposure is made. |
| DEPLOY-02 | P1 | Compose worker lacks APP_URL and WORKER_SECRET; worker defaults to localhost:3000 | Worker polls its own container instead of web and cannot authenticate. Correct environment contract, readiness checks, and runtime separation. |
| TEST-01 | P1 | Tier 4 journeys use page.setContent of invented apps; harness retains old `/?tab=` URLs; sampled Tier 1 failure | These tests cannot establish that the actual product works. Retain fixtures as isolated engine tests; add browser journeys against the real built application and isolated test database. |
| DOC-01 | P2 | README references missing migrations paths/public logo; architecture names Neon and nonexistent engine paths; PR workflow waits for missing /benchmark | Onboarding and CI assumptions drifted. Generate/verify route contracts, document one deployment path, and keep architecture claims consistent with implementation. |

Additional security review required: URL canonicalization for IPv6 and DNS rebinding, malicious target-page instructions reaching agent decisions, session-secret storage/retention, export HTML escaping, API key scope enforcement on every endpoint, artifact signed URL authorization, and allowed actions on production target sites. Do not treat these as verified exploits without specific tests.

## UI and product assessment

The dark palette and consistent framing are a usable starting point. Desktop screenshots show a coherent visual language, but tiny uppercase monospace metadata, low contrast, glowing actions, and algorithm-heavy labels make everyday tasks harder to scan. Automated contrast failures confirm this is more than aesthetic preference. The global cursor and smooth-scrolling layers add complexity to an accessibility product without helping the primary workflow.

Reorganize the application around user tasks:

1. **Projects:** connected site, ownership, environments, last run, actionable setup state.
2. **Runs:** create, monitor, cancel, retry, inspect coverage; restore state on refresh.
3. **Findings:** filter by severity/status, deduplicate across runs, inspect evidence, assign/triage.
4. **Repairs:** proposal, source diff, verification coverage, reviewer approval, real PR URL.
5. **Reports:** scoped results, limitations, manual checks, downloadable evidence.
6. **Settings:** members, integrations, real API keys, quotas, retention.

Primary flow: create project → choose journey → start audit → view real progress → inspect reproducible finding → verify repair → review PR. Each step must share the same project/run/finding identities. Issue links should select the relevant finding, not open a generic sample page.

Design requirements: readable body text (roughly 14–16px), measured contrast, visible keyboard focus, semantic buttons instead of clickable divs, labeled inputs, dialog focus containment/restoration, reduced-motion support, responsive navigation, useful loading/error/empty/permission states, and accessible status announcements. Keep algorithm diagrams inside an evidence detail panel. Prefer clear labels such as “Run audit,” “Reproduce issue,” and “Review fix.”

Show example fixtures in a dedicated demo workspace with an unmistakable sample-data label. A first-time signed-in user should see setup guidance, not a 94% score. Display coverage and findings, not a universal compliance percentage.

## Immersive product design specification

This section expands the UI direction into an implementation brief. The intended experience is creative, immersive, and carefully art-directed: a memorable introduction to the problem, followed by a calm, precise workspace that helps people solve it. Immersion comes from continuity of story, interaction, and evidence. Every visual treatment must strengthen comprehension or establish a distinctive identity.

These are proposed design requirements, not a description of functionality already implemented. Sample screenshots, animated scenarios, replay recordings, and live results must remain visibly distinguishable. The trust and security gates elsewhere in this audit apply to every screen.

### Apple HIG principles, translated to a web application

Apple's guidance emphasizes hierarchy, familiar patterns, adaptability, accessibility, and user control. Apply those principles to web-native navigation, semantic HTML, browser history, and keyboard interaction. BarrierLens should have its own visual identity; adopting HIG principles does not mean copying an Apple product or claiming Apple certification. See [Apple Design Principles](https://developer.apple.com/design/human-interface-guidelines/design-principles), [Layout](https://developer.apple.com/design/human-interface-guidelines/layout), [Motion](https://developer.apple.com/design/human-interface-guidelines/motion), and [Accessibility](https://developer.apple.com/design/human-interface-guidelines/accessibility).

| Principle | BarrierLens application | Review question |
| --- | --- | --- |
| Clear hierarchy | Put the user's task, current result, and next action ahead of engine detail. | Can someone identify the page purpose and primary action within a few seconds? |
| Content takes priority | Use restrained chrome and reserve the largest area for evidence, findings, or the current task. | Is decoration competing with the information people came to inspect? |
| Familiar interaction | Real links for navigation, buttons for actions, conventional forms and dialogs, predictable Back behavior. | Does the interface behave as its appearance suggests? |
| Continuity and feedback | Preserve selected project/run/finding across related views and visibly acknowledge actions. | Can the user tell what changed and why? |
| User control | Allow cancel, retry, pause playback, leave, and return without losing context. | Can the user interrupt an experience without being trapped in a presentation? |
| Adaptability | Reflow for narrow windows, zoom, longer labels, different input methods, and increased text size. | Does the hierarchy survive when space or input changes? |
| Accessible participation | Support keyboard, assistive technology, readable contrast, and reduced motion from the first design. | Can the same task be completed without the decorative layer? |

The spacing, type sizes, CSS hit targets, and motion durations below are BarrierLens starting values to test, not numbers prescribed by Apple HIG. Platform-native units and browser CSS pixels must not be treated as interchangeable standards.

### Art direction: reveal the invisible barrier

Use the lens/aperture identity to connect the entire experience. A page initially appears ordinary; a focus path reveals a barrier; a precise intervention restores the path. That single visual idea can carry the hero, demo, evidence viewer, and before/after repair story.

- **Signature motif:** a thin focus-path line connecting meaningful UI controls, with a small aperture marker at the selected step. A broken loop represents an observed problem; a continuous exit path represents the demonstrated correction. Pair every state with text.
- **Atmosphere:** dark ink or warm neutral surfaces, subtle depth, a restrained optical highlight, generous negative space, and high-contrast editorial typography. Use faint grids only where they help explain geometry. Provide solid surfaces beneath text and controls.
- **Color meaning:** one primary action accent; neutral structure; explicit success, warning, and error tokens. Emerald means a verified state within its stated scope. Blue identifies interaction/selection. Do not use a green pulsing dot merely to make a page feel alive.
- **Composition:** alternate spacious storytelling scenes with close-up evidence. Use asymmetry when it gives one idea priority. Avoid turning every section into interchangeable feature cards.
- **Materials:** subtle translucency may separate a navigation surface from the content behind it. Findings, forms, code, and reports need stable readable backgrounds. Glass and blur are optional treatments, never the organizing principle.
- **Typography:** use a readable sans-serif family for interface and narrative text; monospace for code, selectors, keys, and aligned numbers. A distinctive display treatment can give the landing headline character without spreading oversized uppercase type across the workspace.
- **Personality:** precise, curious, humane. Explain who is blocked and what they cannot complete. Avoid portraying disabled users as a dramatic prop or equating a simulated persona with a person's lived experience.

A custom cursor, hover spotlight, or decorative sound must not become necessary to understand or operate the product. Keep the native cursor in the workspace. If an optional landing-page optical effect is used, make it noninteractive, lightweight, disabled on touch/reduced-motion paths, and visually subordinate.

### Landing page: story, art, and conversion sequence

The narrative is **a familiar task → an invisible obstacle → observable evidence → a verified improvement → a trustworthy way to try it**. Each section should answer one visitor question. The page remains useful if the visitor skips animations and reads only headings and captions.

| Scene | Visitor question | Content and visual treatment | Action and truth requirement |
| --- | --- | --- | --- |
| 1. Arrival | What is this, and why should I care? | Simple navigation, direct headline, two-line explanation, one large visual of a keyboard journey. Headline direction: “Find the barriers between your users and their next step.” Support it with a concrete description of journey auditing and reproducible evidence. | Primary: “Try the demo.” Secondary: “Audit your site,” only when the real flow is available. Indicate preview/private beta status accurately. |
| 2. Experience the problem | What does a barrier feel like? | A contained checkout or sign-in example shows focus moving between controls and failing to reach an expected next step. Label it “Interactive example.” Include concise captions that describe the blocked task. | “Play example,” “Next step,” “Reset,” and a persistent “Exit demo.” Never trap focus in the actual marketing page to demonstrate a focus trap. |
| 3. Reveal the evidence | How do you know it is broken? | The same example expands into a selected step, affected element, and readable observation: “Focus returned to Email after Cancel.” A small graph supports the explanation. | “Inspect evidence” opens details. Show fixture/replay source and tested actions. Advanced algorithm names sit behind disclosure. |
| 4. Show the correction | What would fixing this change? | Paired before/after panels reuse the same component and task. Synchronize playback or provide explicit step controls. Add the actual source diff only when it belongs to that demonstration. | “Compare the replay.” State exactly which checks passed. If this is recorded or illustrative, label it. |
| 5. Explain the workflow | How does this fit my team? | A concise sequence: choose a journey, run checks, inspect findings, verify a proposed fix. Show real product excerpts, each focused on one task. | Link to workflow documentation or start setup. GitHub/CI integration appears here only when supported. |
| 6. Establish credibility | What can I trust? | Benchmark methodology, measured outcomes, supported checks, limitations, and privacy/target-access explanation. Present numbers with denominator, date, and methodology link. | “View benchmark methodology” and “See supported checks.” No invented customers, testimonials, uptime, savings, or compliance badges. |
| 7. Invite action | What should I do now? | One quiet closing statement and a compact action area. Explain whether the experience is a free example, private beta, or paid service. Add useful footer links. | Repeat the primary CTA; show pricing only when a real offering and limits exist. |

The hero should show a recognizable user task before presenting a graph. Visitors should understand the product without knowing Tarjan's algorithm, CDP, or AST transformation. Preserve the URL/journey they enter if sign-in is needed later. Do not show account-required controls that silently discard their work.

Use one signature interactive sequence rather than several competing animated widgets. A short desktop sticky sequence may connect the problem, evidence, and correction; it must have a natural document position, limited scroll length, visible controls, and a static alternative. On mobile, convert it into stacked scenes or explicit step navigation. No scroll hijacking, mandatory cinematic intro, oversized dead scroll regions, or text that only appears after a delayed animation.

Marketing navigation should remain small: Product, Demo, Evidence/Benchmarks, Docs, and Sign in. Include Pricing only when appropriate. A system-status indicator belongs here only if it reflects a real service and helps a visitor decide whether to proceed.

### Information hierarchy and foundational design rules

Every screen has three layers: **orientation**, **decision**, and **supporting detail**. Orientation states the project, page, and current run. Decision content shows the outcome and next useful action. Supporting detail explains evidence, provenance, and advanced controls.

| Foundation | Proposed specification |
| --- | --- |
| Page hierarchy | One H1, a short supporting line where needed, one prominent primary action, then logically grouped sections. Use headings rather than uppercase decorative labels as the actual structure. |
| Typography | Interface body 14–16px, supporting text usually 13–14px, page titles roughly 28–36px; landing titles may scale fluidly around 40–80px. Adjust for real content and zoom. Do not compress essential information into 9–11px text. |
| Reading measure | Keep explanatory prose around 55–75 characters per line; allow wider tables/code when necessary. Provide wrapping or localized scrolling without widening the entire page. |
| Spacing | Start with a 4px base and tokens such as 4, 8, 12, 16, 24, 32, 48, 64, and 96. Related labels and controls stay close; distinct tasks get more separation. |
| Alignment | Align titles, body, controls, and list columns on shared edges. Use proximity and alignment to communicate relationships before adding borders. |
| Layout | Start with a 12-column desktop, 8-column tablet, and 4-column mobile composition system; choose actual breakpoints from content. Keep readable content widths and intentional gutters. |
| Emphasis | Use size, weight, position, and spacing before adding another accent color. Keep destructive actions distinct from the primary task. |
| Affordance | Make interactive objects recognizable, with hover, focus, pressed, disabled, loading, and selected states. A whole card is clickable only when its navigation behavior is unambiguous. |
| Consistency | Shared tokens and components govern radii, spacing, elevation, icon size, focus rings, and motion. Exceptions need a documented purpose. |
| Hit areas | Target comfortable controls around 44×44 CSS px where practical, including invisible padding around small icons. Treat this as a product comfort target and separately validate relevant web accessibility requirements. |
| Density | Support comfortable default tables; introduce a compact mode only when users need it. Increasing information density must not shrink text below readable levels. |

Use semantic color tokens such as `surface.canvas`, `surface.raised`, `text.primary`, `text.secondary`, `border.interactive`, `action.primary`, `status.warning`, and `focus.ring`. Validate their actual foreground/background combinations, including disabled controls, transparent layers, charts, and selected states. Build dark and light themes from these roles if both can be maintained; do not ship an untested automatic color inversion.

### What the user sees on each product screen

| Screen | Show first | Supporting detail | Primary action | Avoid |
| --- | --- | --- | --- | --- |
| First visit/setup | Product purpose, prerequisites, and a short path to the first result | Demo option, target permission explanation, supported journey types | Create project or try example | Fake existing projects, fabricated health scores, mandatory complex configuration |
| Project overview | Project/environment, latest run outcome/time, unresolved blockers, next recommended action | Recent runs, trend with sample size, coverage, integration health | Run audit | Global “94% compliant,” fixed counts, unrelated infrastructure telemetry |
| New audit | Target, environment, journey/task, supported audit mode | Advanced limits, saved session setup, estimated budget when grounded in actual data | Start audit | Exposing provider/model/graph internals as required onboarding choices |
| Running audit | Durable status, current phase, elapsed time, observed progress, cancellation | Expandable event log, captured screenshots, current scope, queue reason | View emerging findings or cancel | Invented percentage progress, simulated live video, motion implying progress after a worker failure |
| Results summary | Completed/partial/failed status, blockers, findings by impact, tested scope | Compared run, newly introduced/resolved findings, untested checks | Inspect highest-priority finding | Treating no findings as global accessibility certification |
| Finding detail | Human impact, affected element, reproduction steps, evidence | Selector, screenshot/trace, WCAG mapping, detector version, confidence, graph | Reproduce or review a proposed fix | Leading with a cryptographic hash or unexplained graph |
| Repair review | Exact source change, original finding, verification outcome and scope | Before/after replay, repository commit, regression checks, limitations | Approve/create draft PR when eligible | “Zero regressions” without scoped tests; publishing on a generic Enter shortcut |
| Reports | Scope, date, evidence provenance, coverage and outstanding manual review | Criteria results, limitations, reviewer details, downloadable artifacts | Export report | “Certified” badges inferred from an empty result set |
| Settings | Account/project context, configured connections, key metadata and permissions | Expiration, last use, audit trail, quotas, retention | Specific action for the chosen section | Displaying full keys repeatedly, example secrets, unexplained technical switches |
| Shared result | Explicitly shared project/run information and evidence snapshot | Evaluation time, scope, limitations, share expiration | Inspect shared evidence | Implying a current result when the link contains an older snapshot |

Show advanced information progressively, but keep decisions explainable. A finding can initially say “A keyboard user cannot leave the payment dialog using the tested controls.” Its evidence panel can then show the tested keys and focus sequence. The graph and detector implementation belong one level deeper. A hash may support integrity checks; it should not be the main reassurance shown to a customer.

Workspace navigation should have stable destinations and a visible project/environment context. A desktop sidebar may suit the growing information architecture better than six dense header tabs. Reserve tabs for peer views of the same object, such as Summary, Findings, Trace, and Activity within one run. On mobile, use an accessible navigation drawer and a clear current-page title. Maintain deep links, selected filters, and browser Back behavior.

### Motion and smooth transitions

Motion should communicate cause, continuity, or state. A user should never wait for decoration before typing, inspecting evidence, or changing their mind. Apple's [Motion guidance](https://developer.apple.com/design/human-interface-guidelines/motion) informs this principle; the following timings and easing are proposed product tokens.

| Interaction | Proposed treatment | Timing target | Reduced-motion behavior |
| --- | --- | --- | --- |
| Button press/hover | Immediate color/border feedback; very small press displacement only where useful | 100–160ms | Color/border change without scale |
| Segmented control | One selection indicator moves between equal-level options; label state updates immediately | 240–280ms | Immediate selected position |
| Menu/popover | Short fade and slight movement from its triggering control | 140–200ms | Immediate or short fade |
| Detail drawer | Reveal from the relevant edge while preserving list context and selection | 200–280ms | Immediate panel appearance |
| Dialog | Gentle fade with minimal scale; move focus at the appropriate opening lifecycle | 160–220ms | Fade or immediate appearance |
| Page/view change | Preserve shared shell; short content transition only when it helps orientation | 160–240ms | Immediate content update |
| Landing scene | Small, limited reveal of an illustration or evidence layer; readable content available immediately | 300–500ms | Fully composed static scene |
| Trace playback | Advance through recorded events at user-controlled speed, with pause and step controls | Based on replay data | Step-by-step static evidence available |
| Async completion | Update status and announce result; modest confirmation at the affected control | 120–200ms | Immediate text/icon change |

Use a shared ease-out curve such as `cubic-bezier(0.16, 1, 0.3, 1)` for standard transitions, or a restrained non-bouncy spring when direct manipulation benefits from it. This is a team convention, not an official Apple curve. Limit animation to explicit properties; avoid blanket `transition: all`. Prefer transform/opacity where appropriate and profile paint-heavy blur, shadow, and filter effects.

Transitions must be interruptible and handle rapid clicks. Loading indicators reflect actual pending operations. Do not animate counters from zero in ways that suggest live measurement. Avoid repeating pulses across many cards, unsolicited sound, forced parallax, and whole-page entrance cascades. Stop offscreen animation and release timers/listeners on unmount.

Implement `prefers-reduced-motion` in both CSS and JavaScript animation paths, including scroll libraries, canvas, and replay controls. An optional in-app motion preference can further reduce effects, but must not override an operating-system request to reduce motion. Keep all content and functionality available without animation.

### Interaction state and accessibility contract

Every reusable component and feature screen needs a reviewed state set: default, hover, focus-visible, active/selected, disabled, loading, empty, error, success, stale/offline, and permission-denied where applicable.

- **Loading:** reserve space to prevent layout shifts. Use skeletons for known structure and clear phase text for a real long-running audit. Keep cancellation available when supported.
- **Empty:** explain why no records exist and give one useful action: “No audits yet. Run your first journey.” Never fill an empty account with production-looking examples.
- **Error:** explain what failed, what remains saved, and the recovery action. Preserve entered URLs and selected journeys. A toast alone is insufficient for an error that blocks completion.
- **Success:** confirm only the operation completed: “Run queued,” “Report downloaded,” or “Draft PR created.” Link to the real result. Do not conflate queued, generated, verified, and published.
- **Stale/disconnected:** display the last received update and reconnect state. Show persisted results without pretending the worker is still actively reporting.
- **Destructive actions:** identify the affected resource and consequence; offer undo when feasible. Separate cancel-audit, delete-evidence, revoke-key, and publish-PR interactions.
- **Keyboard:** use native links/buttons and established component keyboard patterns. Optional single-letter shortcuts must be disableable/remappable or scoped to a focused widget; ignore text input. Enter activates the focused control, not a hidden global publish command.
- **Dialogs:** set an accessible name, move focus sensibly, contain focus while modal, support appropriate Escape dismissal, and restore focus to the trigger. Do not stack dialogs casually.
- **Live updates:** announce meaningful phase/result changes using appropriate live regions. Do not send every trace event to a screen reader or repeatedly interrupt reading.
- **Charts and traces:** include a text summary or table and explicit legends. Selected steps, severity, and pass/fail need labels and shapes/icons in addition to color.
- **Reflow:** validate 200% zoom, narrow layouts down to 320 CSS px, increased text size, and focus visibility beneath sticky headers. Allow localized horizontal scrolling for inherently two-dimensional code/data views with clear access.

### Responsive composition and performance

Desktop can show a findings list and evidence panel together. Tablet may collapse auxiliary metadata. Mobile should present a readable list, then a dedicated detail view with a clear Back action; do not squeeze three desktop columns into tiny cards. Put the primary task within easy reach while respecting safe-area insets. Ensure persistent bars do not cover content, form fields, or the on-screen keyboard.

The landing story must retain its narrative order on mobile. Replace layered sticky scenes with vertically readable panels; remove hover-only explanations; crop illustrations thoughtfully rather than shrinking text embedded inside them. Important content must be actual HTML, not text baked into an image.

Progressively enhance motion after readable content renders. Reserve media dimensions, lazy-load lower-page demos, optimize fonts/assets, and load expensive trace viewers only when needed. Establish separate bundle/performance budgets for the marketing page and authenticated workspace. Validate on an agreed mid-range mobile device and throttled network; record LCP, INP, CLS, interaction responsiveness, and animation jank before setting release thresholds. An attractive high-end desktop recording is not sufficient performance evidence.

### Design deliverables and acceptance gates

Before a large visual rewrite, produce a compact design system and a reviewable prototype tied to the real workflow:

1. A one-page visual brief: identity, audience, narrative, tone, color roles, typography, and three signature visual treatments.
2. A content map showing what appears first, what is disclosed, and what each screen's primary action does.
3. A landing storyboard for the seven scenes, including desktop, mobile, keyboard-only, and reduced-motion variants.
4. Wireframes for first-run setup, queued/running audit, results, finding detail, repair review, and failure recovery.
5. Token definitions and a component/state catalogue: navigation, buttons, fields, tables, tabs, dialogs, status, notifications, evidence panels, and charts.
6. An interaction prototype covering run creation through finding inspection, including cancellation, reload, and one dependency failure.
7. A motion specification mapping each animation to a user benefit and reduced-motion fallback.
8. Real implementation screenshots and browser checks at agreed widths, with contrast measurements and manual keyboard/assistive-technology review.

Release gates: no fabricated data in a real workspace; no inaccessible demo trap; every visible primary action completes a real flow or explains availability; no serious/critical automated accessibility findings on supported screens; keyboard task completion and manual assistive-technology checks pass; mobile and reduced-motion paths preserve all tasks; users can explain the product after the landing story and locate the next useful action without instruction.

Run task-based usability sessions with developers and accessibility practitioners, including disabled participants. Measure first-task completion, confusion points, recovery success, and time to useful evidence. Iterate visual hierarchy based on observed behavior. Design quality is demonstrated by memorable storytelling **and** effortless, trustworthy task completion.

## Proposed target architecture

Use a modular application plus a separate browser worker. There is no demonstrated need to split every algorithm into a microservice.

```mermaid
flowchart LR
  UI[Next.js application] --> API[Authenticated typed API]
  API --> DB[(Postgres: projects, runs, jobs, evidence metadata)]
  DB --> Worker[Dedicated browser worker]
  Worker --> Sandbox[Isolated browser with restricted egress]
  Worker --> Engine[Deterministic accessibility checks]
  Engine --> AI[Optional bounded AI planner]
  Worker --> Store[Private artifact storage]
  Worker --> DB
  DB --> Events[Durable run events and outbox]
  Events --> UI
  Events --> Integrations[Scoped GitHub and webhook delivery]
```

- API authenticates, authorizes, validates, reserves quota, and atomically creates run + job. It does not host long browser sessions.
- Worker claims jobs with leases, emits durable ordered events, renews heartbeat, and records failures with retry semantics. It can restart without inventing a new run or losing ownership.
- Engine accepts explicit inputs and returns observations. Persistence, notifications, and report generation are separate services.
- Observations carry run, step, target, detector version, coverage, artifact IDs, and confidence. Deterministic evidence and AI interpretation remain distinguishable.
- API serves persisted state. SSE is a delivery mechanism for durable events with resume cursors, not the owner of the audit process.
- Keep Better Auth only after establishing the supported DB adapter and a single identity model. Supabase storage/SQL can remain; unused Supabase Auth scaffolding should not imply a second session system.
- RLS protects the Data API where configured, but must not be assumed to scope privileged direct SQL connections. Every application repository method needs explicit ownership. Verify database roles and policies in integration tests.
- Optional Python ML becomes an internal inference adapter. Keep it out of the critical path until benchmarked against the simpler TypeScript baseline.
- Centralize configuration validation, request schemas, error envelopes, correlation IDs, quotas, timeouts, and secret redaction.

Proposed data boundaries: Workspace → Membership → Project → Environment/Journey → Run → Step/Observation/Finding → RepairProposal → VerificationRun → PullRequest. Jobs reference a run and tenant. Share links, webhook deliveries, and artifacts have explicit access/retention rules. This is a design proposal, not an applied schema migration.

State contract: queued → running → completed | partial | failed | cancelled. Repair state: proposed → verifying → verified | rejected → approved → published. “No findings,” “not tested,” and “execution failed” are separate outcomes.

## Delivery sequence and acceptance gates

### 1. Establish trust and close release blockers

Fix SEC-01 through SEC-06 and TRUST-01/02. Remove fabricated success states; stop labeling unknown outcomes as compliant. Add regression tests for protocol-relative URLs, owner isolation, privileged endpoints, private webhooks, failed reports, and nonexistent scorecards.

Gate: unauthenticated or cross-tenant requests cannot read private evidence, run privileged operations, or publish with server credentials. An unavailable dependency never creates a successful audit/report.

### 2. Deliver one real vertical slice

Start with keyboard audits on an owned deterministic fixture. Implement session → project → durable run → real worker → persisted evidence → reloadable result. Correct worker wiring, use one run ID, and make failure/timeout states visible. Render dashboard counts from actual records.

Gate: a new user can complete this workflow from the real UI; refresh or reconnect preserves progress; another user cannot access the run; duplicate submissions/retries do not duplicate results.

### 3. Make detection evidence defensible

Separate observation from inference. Add safe dialogs with valid escape paths as negative controls, alongside broken dialogs. Test nested modals, SPA updates, shadow DOM, iframes, loading states, and unreachable targets. Preserve real replay steps and actual measured metrics.

Gate: publish a versioned benchmark with per-class precision/recall, false positives, repeated-run stability, coverage, runtime, and cost. State exactly what “proven” means over the observed traversal; a graph cycle alone does not prove all escape actions were tested.

### 4. Rebuild the workspace experience

Implement the task-based navigation above, finding master/detail view, trace viewer, project selector, meaningful empty states, and accessible dialogs/forms. Remove global decorative behaviors that interfere with work. Wire real key creation/revocation and integration health.

Gate: real browser tests cover keyboard operation, narrow screens, refresh, failed requests, revoked sessions, and destructive-action safeguards. No serious/critical automated accessibility findings on supported screens; manual keyboard and assistive-technology checks also completed.

### 5. Add verified source remediation

Use authorized repository access and exact commit/file identity. Generate a patch against actual source, build in isolation, replay the original failing flow, and run a defined regression set. Present failures and unsupported frameworks honestly. Publish a draft PR only after explicit action.

Gate: patch applies to the selected commit; target behavior improves; measured regression checks pass; PR contains links to matching before/after artifacts and verified facts only. Token-less mode is a preview, never a published success.

### 6. Operate a private beta

Test clean-container setup and migrations against an isolated database. Add backups and restore exercise, retention/deletion, run and tenant quotas, queue-age alarms, provider failure handling, worker crash recovery, trace correlation, and a support workflow. Run moderated sessions with developers and accessibility practitioners, including disabled users.

Gate: release candidate meets documented success-rate and latency/cost budgets under the expected workload; no unresolved P0 issues; critical workflows survive worker restart and service outages. Set numerical SLOs after collecting a baseline, not by inventing measurements.

## What makes this an exceptional portfolio project

The defensible differentiator is **reproducible behavioral accessibility evidence**, especially failures missed by a static-state check. Preserve focus-graph analysis, real CDP observations, and action-linked announcement checks as candidate strengths. Prove their value before extending the research surface.

Defer genome transfer, adversarial multiagent arenas, GPU/SLM infrastructure, legal-defense ledgers, and broad autonomous self-healing from the primary user journey. These may be useful experiments, but their presence does not compensate for a disconnected run button.

Build a public engineering case study with:

- A reproducible benchmark repository containing correct and broken controls, ground-truth labels, dataset splits, and per-detector results.
- Comparisons against an axe baseline on the same states, plus ablations showing the incremental contribution of traversal and AI planning.
- A short demo of a real failing journey, recorded evidence, actual source patch, replay, and reviewable PR.
- Architecture decision records explaining worker isolation, at-least-once execution/idempotency, tenant boundaries, uncertain outcomes, and privacy decisions.
- Failure-injection results: database outage, browser crash, duplicate delivery, model timeout, expired credentials, and inaccessible target.
- Measured usability feedback and a changelog showing how it changed the product.

Resume bullet template, only after measuring: “Built a tenant-isolated accessibility verification platform using Next.js, Postgres, and Playwright; detected [N] behavioral barriers across [M] labeled journeys at [precision/recall], with durable execution and source-repair replay.” A second bullet should quantify actual runtime/cost/reliability improvement. Do not claim a percentile ranking, certification, or zero regressions without the corresponding evidence and scope.

## External grounding

- [W3C: Selecting Web Accessibility Evaluation Tools](https://www.w3.org/WAI/test-evaluate/tools/selecting/): automated tools have coverage limits and some checks require manual intervention. This supports reporting tested coverage instead of equating no findings with complete conformance.
- [Supabase: Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security): database access policies and privileged access behavior must match the application's actual identity model.
- [Supabase changelog](https://supabase.com/changelog.md), consulted for current platform context. No Supabase platform migration or configuration change was applied during this review.
