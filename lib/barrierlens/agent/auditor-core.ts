import { chromium, Browser, BrowserContext, Page } from 'playwright';
import { BrowserProvider } from './browser-provider';
import { FocusGraphEngine } from '../engines/focus-graph';
import { AnnouncementGapDetector } from '../engines/announcement-gap';
import { AccNameProvenanceEngine } from '../engines/accname-provenance';
import { TemporalModelChecker } from '../engines/temporal-model-checker';
import { SymbolicModelChecker } from '../engines/symbolic-model-checker';
import { crossModalDivergenceEngine } from '../engines/cross-modal-divergence';
import { ConformalImpactModel } from '../ml/conformal-impact';
import { LabelQualityClassifier } from '../ml/label-quality';
import { CognitiveEntropyModel } from '../ml/cognitive-entropy';
import { VisualAffordanceEngine } from '../ml/visual-affordance';
import { ActionRanker } from '../ml/action-ranker';
import { FlakinessFilter } from '../ml/flakiness-filter';
import { LLMRouter } from './llm-router';
import { ExplorationStateGraph } from '../engines/exploration-graph';
import { ProductionStateFingerprintEngine, CompositeFingerprint } from '../engines/state-fingerprint';
import { ReflexionEngine } from './reflexion-engine';
import { SetOfMarksEngine } from '../cdp/set-of-marks';
import { GenomeStore } from '../genome/genome-store';
import { BarrierGenomeEncoder } from '../genome/barrier-encoder';
import { INJECTED_OBSERVER_SCRIPT } from '../cdp/observer-script';
import { EXTRACT_AX_NODES_SCRIPT, serializeAXTree, SerializedAXNode } from '../cdp/ax-serializer';
import { extractCDPAXTree } from '../cdp/cdp-ax-extractor';
import { AxeBaselineRunner } from '../engines/axe-baseline-runner';
import { runKeyboardSweep, probeContainment } from '../engines/keyboard-sweep';
import { detectBlockedTarget, TargetUnavailableError } from './target-errors';
import { AutonomousReconEngine } from './recon-engine';
import { ContextAwareInputFuzzer } from './input-fuzzer';
import { AuditRun, BarrierFinding, ActionStep, PersonaType, FocusNode } from '../types';
import { sql } from '../../supabase/db';
import { trajectoryLogger } from './trajectory-logger';
import crypto from 'node:crypto';
import { resolvePublicTargetUrl } from '../security/target-policy';

const ROLE_PRIORITIES: Record<string, number> = {
  input: 0.9, button: 0.85, textarea: 0.85, select: 0.8, a: 0.7
};

function computeGoalOverlap(goal: string, name: string): number {
  const goalWords = goal.toLowerCase().split(/\s+/).filter(w => w.length > 2);
  const nameWords = name.toLowerCase().split(/\s+/);
  if (goalWords.length === 0) return 0;
  const matches = goalWords.filter(w => nameWords.some(n => n.includes(w)));
  return matches.length / goalWords.length;
}

async function evaluateAfterNavigation<T>(page: Page, evaluate: () => Promise<T>): Promise<{ value: T; navigated: boolean }> {
  let navigated = false;
  for (let attempt = 0; attempt < 3; attempt++) {
    try { return { value: await evaluate(), navigated }; }
    catch (error) {
      const message = error instanceof Error ? error.message : '';
      if (!/execution context was destroyed|most likely because of a navigation|cannot find context/i.test(message) || attempt === 2) throw error;
      navigated = true;
      await page.waitForLoadState('domcontentloaded', { timeout: 10000 });
      await page.waitForTimeout(150);
    }
  }
  throw new Error('Page evaluation did not settle');
}

// Runs in the page; a string so TypeScript loader helpers never reach the browser.
const OPEN_DIALOG_OF_ACTIVE = `(() => {
  const el = document.activeElement;
  const box = el && el.closest('dialog[open], [role="dialog"], [role="alertdialog"]');
  if (!box) return null;
  if (box.id) return '#' + CSS.escape(box.id);
  const parts = [];
  for (let node = box; node && node !== document.body; node = node.parentElement) {
    if (node.id) { parts.unshift('#' + CSS.escape(node.id)); break; }
    const same = node.parentElement ? Array.from(node.parentElement.children).filter((c) => c.tagName === node.tagName) : [];
    parts.unshift(node.tagName.toLowerCase() + (same.length > 1 ? ':nth-of-type(' + (same.indexOf(node) + 1) + ')' : ''));
  }
  return parts.join(' > ');
})()`;

/** True when focus now sits inside content that just changed: screen readers announce it on focus. */
const focusInsideChanged = (selectors: string[]) => `(() => {
  const active = document.activeElement;
  if (!active || active === document.body) return false;
  return ${JSON.stringify(selectors)}.some((selector) => {
    try {
      const changed = document.querySelector(selector);
      return !!changed && changed !== document.body && changed.contains(active);
    } catch (e) { return false; }
  });
})()`;

export interface AuditSessionOptions {
  userId?: string;
  jobLease?: { id: string; attempt: number };
  checkCancellation?: () => Promise<void>;
  /** Internal verification hook; a rejection rolls back the evidence transaction. */
  afterRunInsert?: () => Promise<void>;
  runId?: string;
  flowId?: string;
  websiteId?: string;
  extraHeaders?: Record<string, string>;
  cookies?: Array<{ name: string; value: string; domain?: string; path?: string }>;
  storageState?: any;
  bypassConsent?: boolean;
  /** CI and local inspection can return evidence without creating an ownerless run. */
  persist?: boolean;
}

const userAgentCache = new WeakMap<object, string>();
/** The connected browser's real user agent, read once per browser instance. */
async function browserUserAgent(browser: { newContext: () => Promise<any> }): Promise<string> {
  const cached = userAgentCache.get(browser);
  if (cached) return cached;
  const probe = await browser.newContext();
  try {
    const page = await probe.newPage();
    const ua = String(await page.evaluate('navigator.userAgent'));
    userAgentCache.set(browser, ua);
    return ua;
  } finally {
    await probe.close();
  }
}

export class AuditorCore {
  private router = new LLMRouter();
  private focusGraph = new FocusGraphEngine();
  private gapDetector = new AnnouncementGapDetector();
  private accNameEngine = new AccNameProvenanceEngine();
  private temporalChecker = new TemporalModelChecker();
  private samcChecker = new SymbolicModelChecker();
  private impactModel = new ConformalImpactModel();
  private labelClassifier = new LabelQualityClassifier();
  private cognitiveModel = new CognitiveEntropyModel();
  private affordanceEngine = new VisualAffordanceEngine();
  private actionRanker = new ActionRanker();
  private flakinessFilter = new FlakinessFilter();
  private explorationGraph = new ExplorationStateGraph();
  private stateFingerprinter = new ProductionStateFingerprintEngine();
  private reflexionEngine = new ReflexionEngine();
  private setOfMarks = new SetOfMarksEngine();
  private genomeStore = new GenomeStore();
  private genomeEncoder = new BarrierGenomeEncoder();
  private axeRunner = new AxeBaselineRunner();
  private reconEngine = new AutonomousReconEngine();
  private inputFuzzer = new ContextAwareInputFuzzer();

  /**
   * Execute an autonomous task-conditioned accessibility audit run
   */
  async runAudit(
    targetUrl: string,
    goal: string,
    persona: PersonaType = 'keyboard',
    maxSteps: number = 15,
    onProgress?: (event: { type: 'step' | 'finding' | 'complete' | 'status'; data: any }) => void | Promise<unknown>,
    sessionOptions?: AuditSessionOptions
  ): Promise<AuditRun> {
    const runId = sessionOptions?.runId || crypto.randomUUID();
    const startedAt = new Date().toISOString();

    let browser: Browser | null = null;
    let context: BrowserContext | null = null;
    let page: Page | null = null;

    const steps: ActionStep[] = [];
    const findings: BarrierFinding[] = [];
    const keyHistory: string[] = [];

    const tierMix = {
      tier0Rules: 0,
      tier1Ranker: 0,
      tier2Groq: 0,
      tier3Gemini: 0
    };

    let taskSuccess = false;
    let kendallTauResult = undefined;
    let coverage: NonNullable<AuditRun['coverage']> = { keyboardSweep: 'failed' };
    let activeGoal = (goal || '').trim();

    try {
      browser = await BrowserProvider.getBrowser({ headless: true });
      context = await browser.newContext({
        serviceWorkers: 'block',
        viewport: persona === 'low_vision' ? { width: 320, height: 568 } : { width: 1280, height: 800 },
        // Identify honestly: the browser's own user agent plus a product token. A hard-coded desktop
        // Chrome string that disagrees with the real browser is what bot checks flag (W3C served a
        // challenge to it, and the real page to this).
        userAgent: `${await browserUserAgent(browser)} BarrierLens-Auditor/1.0`,
        locale: 'en-US',
        extraHTTPHeaders: sessionOptions?.extraHeaders || undefined
      });

      const targetOrigin = new URL(targetUrl).origin;
      const validatedHostCache = new Map<string, Promise<boolean>>();
      const MAX_VALIDATED_HOSTS = 500;

      // Validate every browser request, including redirects and subresources.
      // Per-audit host memoization avoids redundant DNS lookups across subresources,
      // while still checking scheme, credentials, and private/blocked targets.
      // Deployment-level egress rules are still required against DNS rebinding.
      await context.route('**/*', async route => {
        try {
          const reqUrl = route.request().url();
          if (!reqUrl || reqUrl.startsWith('//') || reqUrl.includes('\\') || /[\u0000-\u001f\u007f]/.test(reqUrl)) {
            await route.abort('blockedbyclient');
            return;
          }

          let parsed: URL;
          try {
            parsed = new URL(reqUrl);
          } catch {
            await route.abort('blockedbyclient');
            return;
          }

          if ((parsed.protocol !== 'http:' && parsed.protocol !== 'https:') || parsed.username || parsed.password) {
            await route.abort('blockedbyclient');
            return;
          }

          const hostname = parsed.hostname.replace(/^\[|\]$/g, '').replace(/\.+$/, '').toLowerCase();
          if (!hostname) {
            await route.abort('blockedbyclient');
            return;
          }

          let hostAllowedPromise = validatedHostCache.get(hostname);
          if (!hostAllowedPromise) {
            if (validatedHostCache.size >= MAX_VALIDATED_HOSTS) {
              const oldestHost = validatedHostCache.keys().next().value;
              if (oldestHost !== undefined) {
                validatedHostCache.delete(oldestHost);
              }
            }
            hostAllowedPromise = resolvePublicTargetUrl(parsed.origin, targetOrigin).then(
              () => true,
              () => false
            );
            validatedHostCache.set(hostname, hostAllowedPromise);
          }

          if (await hostAllowedPromise) {
            await route.continue();
          } else {
            await route.abort('blockedbyclient');
          }
        } catch {
          await route.abort('blockedbyclient');
        }
      });

      if (sessionOptions?.cookies && sessionOptions.cookies.length > 0) {
        try {
          await context.addCookies(sessionOptions.cookies);
        } catch (cookieErr: any) {
          console.warn('[AuditorCore] Cookie injection note:', cookieErr.message);
        }
      }

      page = await context.newPage();
      const auditPage = page;

      this.reflexionEngine.clear();
      this.focusGraph = new FocusGraphEngine();
      this.explorationGraph = new ExplorationStateGraph();

      // tsx/esbuild wrap named inner functions in __name(); functions passed to page.evaluate then
      // fail in the browser unless the helper exists there too.
      await page.addInitScript({ content: 'window.__name = window.__name || function (fn) { return fn; };' });

      // Register observer script before navigation so it attaches at document creation
      await page.addInitScript({ content: INJECTED_OBSERVER_SCRIPT });

      // Navigate to target with bot-wall resilience
      let navResponse: any = null;
      try {
        navResponse = await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });
      } catch (navErr: any) {
        throw new Error(`Failed to navigate to target URL: ${navErr.message}`);
      }
      await page.evaluate(INJECTED_OBSERVER_SCRIPT).catch(() => {});
      await page.waitForTimeout(1000);

      // Stop before any detector runs if the site served a challenge instead of the page: every finding
      // would describe the challenge, and an empty result would wrongly read as "no barriers".
      const blocked = detectBlockedTarget(navResponse?.status?.() ?? null, await page.title().catch(() => ''));
      if (blocked) {
        onProgress?.({ type: 'status', data: { stage: 'navigation', error: blocked } });
        throw new TargetUnavailableError(blocked);
      }

      // 🛡️ Auto-bypass cookie consent banners & promotional overlays
      if (sessionOptions?.bypassConsent !== false) {
        await this.autoBypassConsentBanners(page, onProgress);
      }

      // Flush initial page load & hydration mutations so they are not falsely attributed to Step 1
      await page.evaluate(() => {
        const obs = (window as any).__barrierLensObserver;
        if (obs && typeof obs.clear === 'function') obs.clear();
      }).catch(() => {});

      // Deterministic keyboard sweep. Trap and reachability evidence must not depend on which keys
      // the exploration agent (or a model) happened to choose, so every page gets the same walk.
      try {
        const sweep = await runKeyboardSweep(page);
        coverage = { keyboardSweep: sweep.complete ? 'complete' : 'partial', forwardPresses: sweep.forwardPresses, pressLimit: sweep.pressLimit };
        onProgress?.({ type: 'status', data: { stage: 'keyboard_sweep', reached: sweep.reachedCount, candidates: sweep.candidateCount, complete: sweep.complete } });
        if (!sweep.complete) {
          onProgress?.({ type: 'status', data: { stage: 'keyboard_sweep', warning: `The page needed more than ${sweep.pressLimit} Tab presses to walk, so trap and unreachable-control checks were not concluded for it.` } });
        }
        if (sweep.trap) {
          const impact = this.impactModel.scoreFinding('keyboard_trap', persona, true, 0);
          const sweepTrap: BarrierFinding = {
            id: crypto.randomUUID(),
            runId,
            stepIdx: 0,
            kind: 'keyboard_trap',
            trustTier: 'proven',
            wcagRules: ['WCAG 2.1.2 No Keyboard Trap (Level A)'],
            severity: impact.severity,
            severityScore: impact.score,
            severityInterval: impact.interval,
            title: 'Keyboard trap',
            summary: sweep.trap.proofExplanation,
            certificate: sweep.trap,
            evidence: {
              source: 'keyboard_sweep',
              trappedComponent: sweep.trap.componentNodeIds,
              reproducingKeySequence: sweep.trap.reproducingKeySequence,
              escapeResult: sweep.trap.escapeResult ?? null
            }
          };
          findings.push(sweepTrap);
          onProgress?.({ type: 'finding', data: sweepTrap });
        }
        for (const control of sweep.unreachable.slice(0, 25)) {
          const impact = this.impactModel.scoreFinding('unreachable_control', persona, false, 0);
          const reason = control.reason === 'click_listener_without_focus'
            ? 'It responds to pointer clicks but is not focusable, so a keyboard user cannot operate it.'
            : control.reason === 'negative_tabindex'
              ? 'tabindex="-1" removes it from the Tab order, and no composite widget provides another way in.'
              : 'Tab never reached it during the full sweep of the page.';
          const unreachable: BarrierFinding = {
            id: crypto.randomUUID(),
            runId,
            stepIdx: 0,
            kind: 'unreachable_control',
            trustTier: 'observed',
            wcagRules: ['WCAG 2.1.1 Keyboard (Level A)'],
            severity: impact.severity,
            severityScore: impact.score,
            severityInterval: impact.interval,
            title: `Control not reachable by keyboard: ${control.name || `<${control.tag}>`}`,
            summary: reason,
            selector: control.selector,
            evidence: { source: 'keyboard_sweep', selector: control.selector, role: control.role, name: control.name, reason: control.reason }
          };
          findings.push(unreachable);
          onProgress?.({ type: 'finding', data: unreachable });
        }
        // Start the journey from the page a user would see, not the state the sweep left behind.
        await page.reload({ waitUntil: 'domcontentloaded', timeout: 30000 });
        await page.evaluate(INJECTED_OBSERVER_SCRIPT).catch(() => {});
        await page.waitForTimeout(300);
        await page.evaluate(() => {
          const obs = (window as any).__barrierLensObserver;
          if (obs && typeof obs.clear === 'function') obs.clear();
        }).catch(() => {});
      } catch (sweepErr: any) {
        console.warn('[AuditorCore] Keyboard sweep warning:', sweepErr?.message || sweepErr);
        onProgress?.({ type: 'status', data: { stage: 'keyboard_sweep', warning: 'Keyboard sweep did not complete; trap and reachability checks are partial.' } });
      }

      // Autonomous Reconnaissance: If goal is empty or default generic, deduce mission dynamically from DOM landmarks
      activeGoal = (goal || '').trim();
      if (!activeGoal || activeGoal.toLowerCase().includes('primary task') || activeGoal.toLowerCase().includes('primary interaction flow')) {
        try {
          const mission = await this.reconEngine.deduceMission(page);
          activeGoal = mission.primaryGoal;
          onProgress?.({
            type: 'status',
            data: { message: `Autonomous Reconnaissance: Inferred mission goal: "${activeGoal}" (${mission.landmarks.pageGenre})` }
          });
        } catch (reconErr: any) {
          console.warn('[AuditorCore] Autonomous recon failed:', reconErr?.message || reconErr);
          onProgress?.({
            type: 'status',
            data: { stage: 'recon', warning: 'Autonomous goal deduction failed; using default keyboard traversal goal.' }
          });
          activeGoal = goal || 'Navigate sequential interactive controls and verify keyboard focus accessibility';
        }
      }

      // Register root state in MCTS exploration graph
      const initialFp = await this.stateFingerprinter.captureFromPage(page);
      this.explorationGraph.registerState(initialFp, 0, 0.5);
      let lastFpHash = initialFp.hash;

      // Extract initial interactive nodes via CDP Accessibility domain & compute Kendall's Tau
      let initialNodes: SerializedAXNode[] = [];
      try {
        const cdpResult = await extractCDPAXTree(page, { resolveDOM: true });
        if (cdpResult.interactiveNodes.length > 0) {
          const boxes = await page.evaluate((selectors) => {
            return selectors.map(sel => {
              try {
                const el = document.querySelector(sel);
                if (!el) return { x: 0, y: 0, width: 0, height: 0 };
                const r = el.getBoundingClientRect();
                return { x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height) };
              } catch {
                return { x: 0, y: 0, width: 0, height: 0 };
              }
            });
          }, cdpResult.interactiveNodes.map(n => n.selector || 'body'));

          initialNodes = cdpResult.interactiveNodes.map((n, idx) => ({
            index: idx + 1,
            selector: n.selector || (n.domNode?.localName ?? n.role),
            role: n.role,
            name: n.name || '',
            value: n.value,
            focusable: n.focusable,
            disabled: n.disabled,
            boundingBox: boxes[idx],
            backendDOMNodeId: n.backendDOMNodeId
          }));
        }
      } catch (cdpErr: any) {
        console.warn('[CDP AX] Fallback to evaluator extraction:', cdpErr?.message || cdpErr);
        onProgress?.({
          type: 'status',
          data: { stage: 'ax_extraction', warning: 'CDP accessibility extraction fell back to DOM evaluator.' }
        });
      }

      if (initialNodes.length === 0) {
        initialNodes = (await evaluateAfterNavigation(auditPage, () => auditPage.evaluate(EXTRACT_AX_NODES_SCRIPT))).value as SerializedAXNode[];
      }
      
      const focusNodes: FocusNode[] = initialNodes.map((n, idx) => ({
        id: (n.selector && !['button', 'a', 'input', 'select', 'textarea'].includes(n.selector))
          ? n.selector 
          : `${n.selector || n.role}:nth(${idx + 1})`,
        selector: n.selector,
        tagName: n.role,
        role: n.role,
        accessibleName: n.name,
        tabIndex: 0,
        box: n.boundingBox || { x: 0, y: 0, width: 0, height: 0 },
        isModal: false,
        isInert: false,
        backendDOMNodeId: n.backendDOMNodeId
      }));

      focusNodes.forEach(n => this.focusGraph.addNode(n));
      kendallTauResult = this.focusGraph.calculateKendallTau(focusNodes);

      if (!kendallTauResult.isAcceptable) {
        const impact = this.impactModel.scoreFinding('low_kendall_tau', persona, false, 0);
        const tauFinding: BarrierFinding = {
          id: crypto.randomUUID(),
          runId,
          stepIdx: 0,
          persona,
          kind: 'low_kendall_tau',
          // Heuristic: DOM order against box position, not an observed Tab walk, and not benchmarked.
          trustTier: 'suspected',
          wcagRules: ['WCAG 1.3.2 Meaningful Sequence', 'WCAG 2.4.3 Focus Order'],
          severity: impact.severity,
          severityScore: impact.score,
          severityInterval: impact.interval,
          title: `Disorienting Focus Traversal Order (Kendall τ = ${kendallTauResult.tau})`,
          summary: kendallTauResult.explanation,
          evidence: {
            tau: kendallTauResult.tau,
            inversionCount: kendallTauResult.inversionCount,
            focusOrder: kendallTauResult.focusOrder.slice(0, 8),
            visualOrder: kendallTauResult.visualOrder.slice(0, 8)
          }
        };
        findings.push(tauFinding);
        onProgress?.({ type: 'finding', data: tauFinding });
      }

      // Baseline in-session axe-core execution in live CDP browser context
      try {
        const axeOutput = await this.axeRunner.runEvaluation(page, { runId, stepIdx: 0 });
        for (const af of axeOutput.normalizedFindings) {
          findings.push(af);
          onProgress?.({ type: 'finding', data: af });
        }
      } catch (axeErr: any) {
        console.warn('[AuditorCore] axe-core in-session evaluation non-blocking error:', axeErr?.message || axeErr);
        onProgress?.({
          type: 'status',
          data: { stage: 'axe_baseline', warning: 'In-session axe-core evaluation encountered a non-blocking error.' }
        });
      }

      // Check Accessible Name Quality and Visual-Semantic Affordance on all interactive nodes
      const domNodeMetadata = await page.evaluate((selectors) => {
        return selectors.map((selector) => {
          if (!selector || selector.includes('>>>')) return { domName: '', snippet: '', outerHtml: '' };
          try {
            const element = document.querySelector(selector);
            if (!element) return { domName: '', snippet: '', outerHtml: '' };
            const labelledBy = element.getAttribute('aria-labelledby');
            const referenced = labelledBy
              ?.split(/\s+/)
              .map((id) => document.getElementById(id)?.textContent?.trim() || '')
              .filter(Boolean)
              .join(' ');
            const domName =
              element.getAttribute('aria-label')?.trim() ||
              referenced ||
              element.textContent?.trim() ||
              '';
            const classAttr = element.getAttribute('class') || '';
            const childIconMeta = Array.from(element.querySelectorAll('svg, img, i, span[class], use'))
              .slice(0, 6)
              .map((child) => [
                child.getAttribute('class') || '',
                child.getAttribute('aria-label') || '',
                child.getAttribute('alt') || '',
                child.getAttribute('data-icon') || '',
                child.getAttribute('href') || '',
                child.getAttribute('xlink:href') || ''
              ].filter(Boolean).join(' '))
              .filter(Boolean)
              .join(' ');
            const outerHtml = (element.outerHTML || '').slice(0, 1200);
            const snippet = `${classAttr} ${childIconMeta} ${outerHtml}`.trim();
            return { domName, snippet, outerHtml };
          } catch {
            return { domName: '', snippet: '', outerHtml: '' };
          }
        });
      }, initialNodes.map((n) => n.selector || '')).catch((metaErr: any) => {
        console.warn('[AuditorCore] Interactive node metadata extraction warning:', metaErr?.message || metaErr);
        return initialNodes.map(() => ({ domName: '', snippet: '', outerHtml: '' }));
      });

      for (let i = 0; i < initialNodes.length; i++) {
        const node = initialNodes[i];
        const meta = domNodeMetadata[i] || { domName: '', snippet: '', outerHtml: '' };
        // CDP can omit a link's text even when the rendered DOM supplies its name.
        // Recheck only ambiguous empty names against the current element before reporting.
        const verifiedName = node.name || meta.domName || '';

        if (!verifiedName.trim()) {
          const nameEval = this.accNameEngine.evaluateName(node.selector, node.role, verifiedName, meta.outerHtml);
          if (!nameEval.isAdequate) {
            const impact = this.impactModel.scoreFinding('empty_accessible_name', persona, false, 0);
            const nameFinding: BarrierFinding = {
              id: crypto.randomUUID(),
              runId,
              stepIdx: 0,
              kind: nameEval.reason === 'non_descriptive_placeholder' ? 'misleading_accessible_name' : 'empty_accessible_name',
              trustTier: 'proven',
              wcagRules: ['WCAG 4.1.2 Name, Role, Value', 'WCAG 2.4.4 Link Purpose'],
              severity: impact.severity,
              severityScore: impact.score,
              severityInterval: impact.interval,
              title: `Inadequate Accessible Name on <${node.role}>`,
              summary: nameEval.provenanceExplanation,
              evidence: {
                selector: node.selector,
                role: node.role,
                computedName: nameEval.computedName,
                reason: nameEval.reason
              }
            };
            findings.push(nameFinding);
            onProgress?.({ type: 'finding', data: nameFinding });
          }
        } else {
          // Visual-Semantic Affordance Check (SigLIP / ViT heuristic) on named interactive elements
          const htmlSnippet = meta.snippet || meta.outerHtml || `${node.selector} ${node.role}`;
          const affordance = this.affordanceEngine.evaluateIconAffordance(node.selector, verifiedName, htmlSnippet);
          if (affordance.hasSemanticContradiction) {
            const impact = this.impactModel.scoreFinding('misleading_accessible_name', persona, false, 0);
            const affordanceFinding: BarrierFinding = {
              id: crypto.randomUUID(),
              runId,
              stepIdx: 0,
              kind: 'misleading_accessible_name',
              // Keyword heuristic over the markup; reported for review, not as measured evidence.
              trustTier: 'suspected',
              wcagRules: ['WCAG 4.1.2 Name, Role, Value', 'WCAG 1.1.1 Non-text Content'],
              severity: impact.severity,
              severityScore: impact.score,
              severityInterval: impact.interval,
              title: 'Visual-Semantic Affordance Mismatch',
              summary: affordance.explanation,
              evidence: {
                selector: node.selector,
                detectedIcon: affordance.detectedIconType,
                accessibleName: verifiedName
              }
            };
            findings.push(affordanceFinding);
            onProgress?.({ type: 'finding', data: affordanceFinding });
          }
        }
      }

      // -------------------------------------------------------------
      // Autonomous Exploration Loop under Physical Persona Constraints
      // -------------------------------------------------------------
      let previousActiveSelector = '';
      const probedDialogs = new Set<string>();

      for (let stepIdx = 1; stepIdx <= maxSteps; stepIdx++) {
        await sessionOptions?.checkCancellation?.();
        // 1. Get current interactive state representation via CDP Accessibility domain
        let currentNodes: SerializedAXNode[] = [];
        try {
          const stepCdp = await extractCDPAXTree(page, { resolveDOM: true });
          if (stepCdp.interactiveNodes.length > 0) {
            const boxes = await page.evaluate((selectors) => {
              return selectors.map(sel => {
                try {
                  const el = document.querySelector(sel);
                  if (!el) return { x: 0, y: 0, width: 0, height: 0 };
                  const r = el.getBoundingClientRect();
                  return { x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height) };
                } catch {
                  return { x: 0, y: 0, width: 0, height: 0 };
                }
              });
            }, stepCdp.interactiveNodes.map(n => n.selector || 'body'));

            currentNodes = stepCdp.interactiveNodes.map((n, idx) => ({
              index: idx + 1,
              selector: n.selector || (n.domNode?.localName ?? n.role),
              role: n.role,
              name: n.name || '',
              value: n.value,
              focusable: n.focusable,
              disabled: n.disabled,
              boundingBox: boxes[idx],
              backendDOMNodeId: n.backendDOMNodeId
            }));
          }
        } catch (stepCdpErr: any) {
          console.warn(`[AuditorCore] Step ${stepIdx} CDP AX fallback:`, stepCdpErr?.message || stepCdpErr);
        }

        if (currentNodes.length === 0) {
          currentNodes = (await evaluateAfterNavigation(auditPage, () => auditPage.evaluate(EXTRACT_AX_NODES_SCRIPT))).value as SerializedAXNode[];
        }
        const compactAX = serializeAXTree(currentNodes);

        // Inject Set-of-Marks visual badges for multimodal grounding
        try {
          await this.setOfMarks.injectMarks(page, currentNodes);
        } catch (somErr: any) {
          console.warn(`[AuditorCore] Step ${stepIdx} Set-of-Marks injection warning:`, somErr?.message || somErr);
        }

        // Episodic self-correction memory
        const reflexionContext = this.reflexionEngine.getReflexionPromptContext();

        // 2. Cascade Router: Evaluate Tier 1 Action Ranker before invoking LLMs
        const rankResult = await this.actionRanker.rankNextActionAsync(activeGoal, currentNodes, previousActiveSelector, keyHistory);
        let decision: any;

        if (rankResult.isHighConfidence && !reflexionContext.includes('Δ=0')) {
          decision = {
            thought: rankResult.reasoning,
            action: rankResult.recommendedAction,
            key: rankResult.key,
            isGoalReached: false,
            tierUsed: 1
          };
          tierMix.tier1Ranker++;
        } else {
          // Escalate to Tier 2 (Local GPU SLM / Groq LLaMA 3.3) or Tier 3 (Gemini Flash) with Reflexion Guidance
          decision = await this.router.decideNextAction(activeGoal, persona, compactAX, keyHistory, reflexionContext, previousActiveSelector);
          if (decision.tierUsed === 0) tierMix.tier0Rules++;
          else if (decision.tierUsed === 2) tierMix.tier2Groq++;
          else if (decision.tierUsed === 3) tierMix.tier3Gemini++;
        }

        // Log trajectory entry for LightGBM training data
        const focusedNode = currentNodes.find(n => n.selector === previousActiveSelector) ?? currentNodes[0];
        if (sessionOptions?.persist !== false) await trajectoryLogger.log({
          runId,
          stepIndex: steps.length,
          goal: activeGoal,
          persona,
          currentUrl: page.url(),
          axNodeCount: currentNodes.length,
          focusedRole: focusedNode?.role,
          focusedName: focusedNode?.name,
          historyLength: keyHistory.length,
          goalWordOverlap: computeGoalOverlap(activeGoal, focusedNode?.name ?? ''),
          rolePriority: ROLE_PRIORITIES[focusedNode?.role?.toLowerCase() ?? ''] ?? 0.5,
          chosenAction: `${decision.action}:${decision.key ?? decision.text ?? ''}`,
          chosenSelector: decision.targetSelector,
          tierUsed: decision.tierUsed as 0 | 1 | 2 | 3,
          llmConfidence: decision.tierUsed === 0 ? 1.0 : 0.85,
          resultedInFinding: false,  // updated later when finding is detected
          resultedInTaskSuccess: taskSuccess,
        });

        // 3. Execute Action strictly inside Persona bounds
        const actionUrlBefore = page.url();
        const stepStartTime = performance.now();
        const actionTimestamp = Date.now();
        let actionType: ActionStep['actionType'] = 'press_key';

        if (decision.action === 'finish_task') {
          taskSuccess = true;
          const finishStep: ActionStep = {
            idx: stepIdx,
            persona,
            actionType: 'wait',
            tier: decision.tierUsed,
            timestamp: actionTimestamp,
            latencyMs: Math.round(performance.now() - stepStartTime),
            reasoning: decision.thought
          };
          steps.push(finishStep);
          onProgress?.({ type: 'step', data: finishStep });
          break;
        }

        // Flush observer events immediately prior to action dispatch so mutations correspond strictly to this action
        await page.evaluate(() => {
          const obs = (window as any).__barrierLensObserver;
          if (obs && typeof obs.clear === 'function') obs.clear();
        }).catch(() => {});

        if (decision.action === 'type_text') {
          actionType = 'type_text';
          let textToType = decision.text;
          if (!textToType || textToType === 'test' || textToType === 'hello@example.com') {
            textToType = await this.inputFuzzer.generateInputValue(page, {
              targetSelector: decision.targetSelector,
              activeGoal
            });
          }
          await page.keyboard.type(textToType, { delay: 30 });
          keyHistory.push(`Type: "${textToType}"`);
        } else {
          const keyToPress = decision.key || 'Tab';
          actionType = 'press_key';
          await page.keyboard.press(keyToPress);
          keyHistory.push(keyToPress);
        }

        await sessionOptions?.checkCancellation?.();
        await page.waitForTimeout(400);

        // 4. Capture Observer Events (Focus and Mutations)
        const observed = await evaluateAfterNavigation(auditPage, () => auditPage.evaluate(() => {
          const obs = (window as any).__barrierLensObserver;
          if (!obs) return { events: [], announcements: [] };
          const data = { events: obs.getEvents(), announcements: obs.getAnnouncements() };
          obs.clear();
          return data;
        }));
        const observerData = observed.value;

        // 5. Update Directed Focus Graph
        const activeResult = await evaluateAfterNavigation(auditPage, () => auditPage.evaluate(() => {
          const el = document.activeElement;
          if (!el || el === document.body) return 'body';
          if (el.id) return el.tagName.toLowerCase() + '#' + el.id;
          const ariaLabel = el.getAttribute('aria-label');
          if (ariaLabel) {
            const clean = ariaLabel.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 24);
            return `${el.tagName.toLowerCase()}[aria-label="${clean}"]`;
          }
          const parent = el.parentElement;
          if (parent) {
            const siblings = Array.from(parent.children).filter(c => c.tagName === el.tagName);
            if (siblings.length > 1) {
              const idx = siblings.indexOf(el) + 1;
              const pTag = parent.tagName.toLowerCase() + (parent.id ? '#' + parent.id : '');
              return `${pTag} > ${el.tagName.toLowerCase()}:nth-of-type(${idx})`;
            }
          }
          return el.tagName.toLowerCase();
        }));
        const currentActive = activeResult.value;
        const observationComplete = !observed.navigated && !activeResult.navigated && page.url() === actionUrlBefore;

        if (previousActiveSelector && currentActive && previousActiveSelector !== currentActive) {
          this.focusGraph.addEdge(previousActiveSelector, currentActive, (decision.key as any) || 'Tab');
        }

        // 6. Traps: the page-level sweep covers the initial page; open dialogs are probed below.
        // The agent's own walk is not used as trap evidence: its mixed keys (Tab, Escape, Shift+Tab)
        // form cycles on ordinary pages, which made it report traps that do not exist.

        // 7. Announcement-Gap Detector (Silent State Changes)
        const domMutations = (observerData.events as any[])
          .filter((e: any) => {
            const p = e.payload || e.details || {};
            const tag = (p.tag || p.tagName || e.targetTag || '').toLowerCase();
            const selector = (p.selector || p.parentSelector || e.targetSelector || '').toLowerCase();
            // Discard non-visual metadata tags
            if (['head', 'title', 'meta', 'script', 'style', 'link', 'html'].includes(tag)) return false;
            if (selector.startsWith('head') || selector === 'html') return false;
            if (p.rect && p.rect.width === 0 && p.rect.height === 0) return false;

            if (e.type === 'dom_added') return true;
            if (e.type === 'mutation') {
              const subType = e.details?.subType || e.payload?.subType;
              return subType === 'dom_added' || subType === 'text_change' || subType === 'attr_change';
            }
            return false;
          })
          .map((e: any) => {
            const p = e.payload || e.details || {};
            const subType = p.subType || e.type;
            const textVal = p.text || p.textSnippet || (p.subType === 'attr_change' && p.elementText ? p.elementText : '');
            return {
              type: subType === 'dom_added' ? 'added' : (subType === 'text_change' ? 'text' : (p.becameVisible ? 'visibility' : 'attribute')),
              tag: p.tag || p.tagName || p.parentTag || e.targetTag || '',
              selector: p.selector || p.parentSelector || e.targetSelector || '',
              text: textVal,
              isLive: Boolean(p.isLive || p.isLiveRegion),
              rect: p.rect,
              backendNodeId: p.backendNodeId,
              subType,
              attributeName: p.attributeName,
              oldValue: p.oldValue,
              newValue: p.newValue,
              becameVisible: p.becameVisible
            };
          });

        // Focus movement to a valid non-body interactive target
        const focusMoved = Boolean(
          previousActiveSelector &&
          currentActive &&
          previousActiveSelector !== currentActive &&
          currentActive !== 'body'
        );

        // Check if active element accessible name changed
        const activeNameChanged = (observerData.events as any[]).some((e: any) =>
          e.type === 'name_change' || e.details?.nameChanged || e.payload?.nameChanged
        );

        // Multi-channel announcement evaluation supporting both classic and enhanced detectGap signatures
        const announcedChange = {
          focusMoved,
          previousActiveElement: { selector: previousActiveSelector },
          currentActiveElement: { selector: currentActive },
          announcements: observerData.announcements.map((a: any) => ({
            text: a.text,
            politeness: a.politeness || 'polite',
            timestamp: a.timestamp || Date.now()
          })),
          nameChanged: activeNameChanged
        };

        const silentGap = this.gapDetector.detectGap(
          domMutations as any,
          observerData.announcements,
          focusMoved,
          announcedChange as any
        );

        // Invention 2: Cross-Modal Semantic Divergence (CMSD) Entropy Evaluation
        const primaryMutation = (domMutations && domMutations.length > 0) ? domMutations[0] : null;
        let cmsdCert = null;
        if (primaryMutation) {
          cmsdCert = crossModalDivergenceEngine.evaluateDivergence({
            triggerAction: {
              type: actionType,
              targetSelector: (decision as any).targetSelector || previousActiveSelector || 'unknown',
              key: (decision as any).key
            },
            visualMutation: {
              selector: (primaryMutation as any).selector || 'div',
              tagName: (primaryMutation as any).tag || (primaryMutation as any).tagName || 'div',
              textDelta: (primaryMutation as any).text || '',
              box: (primaryMutation as any).rect || { x: 0, y: 0, width: 320, height: 60 },
              className: (primaryMutation as any).className || '',
              role: (primaryMutation as any).role || null,
              isError: /error|invalid|fail|required|danger/i.test((primaryMutation as any).text || '')
            },
            acousticEmission: {
              spokenText: observerData.announcements.map((a: any) => a.text).join(' '),
              ariaLive: (observerData.announcements.length > 0 ? (observerData.announcements[0].politeness || 'polite') : 'off') as any,
              emissionsCount: observerData.announcements.length
            }
          });
        }

        // Focus moving into the changed content (an opened dialog, a revealed panel) is announced.
        const changedSelectors = domMutations.map((m: any) => m.selector).filter((sel: string) => sel && sel.length < 300).slice(0, 20);
        const focusAnnouncesChange = silentGap.detected && changedSelectors.length > 0 &&
          Boolean((await evaluateAfterNavigation(auditPage, () => auditPage.evaluate(focusInsideChanged(changedSelectors)))).value);

        // The divergence score enriches evidence but is not a trigger on its own: it ignores focus.
        if (observationComplete && silentGap.detected && !focusAnnouncesChange && !findings.some(f => f.kind === 'silent_state_change')) {
          const impact = this.impactModel.scoreFinding('silent_state_change', persona, true, stepIdx);
          const gapCertificate = (silentGap as any).certificate;

          const silentFinding: BarrierFinding = {
            id: crypto.randomUUID(),
            runId,
            stepIdx,
            kind: 'silent_state_change',
            // Measured (mutation without a live-region or focus announcement), not replayed from keys.
            trustTier: 'observed',
            wcagRules: ['WCAG 4.1.3 Status Messages (Level AA)', 'WCAG 3.3.1 Error Identification'],
            severity: impact.severity,
            severityScore: impact.score,
            severityInterval: impact.interval,
            title: cmsdCert?.cognitiveExclusionDetected ? 'Cross-Modal Divergence (CMSD) Exclusion' : 'Silent State Change / Unannounced Error',
            summary: cmsdCert?.cognitiveExclusionDetected
              ? `Mathematical cognitive exclusion verified: Visual Saliency H(V)=${cmsdCert.visualEntropyBits} bits while acoustic emissions flatlined at 0 (D_CMSD=${cmsdCert.normalizedDivergence}).`
              : silentGap.evidence,
            gapCertificate: gapCertificate,
            cmsdCertificate: cmsdCert || undefined,
            evidence: {
              visualDeltaText: silentGap.visualDeltaText,
              announcementsReceivedCount: observerData.announcements.length,
              focusMoved,
              activeNameChanged,
              certificate: gapCertificate || null,
              cmsdDivergence: cmsdCert?.normalizedDivergence ?? 0,
              cmsdProofHash: cmsdCert?.proofHash ?? null
            }
          };
          findings.push(silentFinding);
          onProgress?.({ type: 'finding', data: silentFinding });
        }

        // 8. Dialog containment probe: when focus is inside an open dialog, test the standard ways
        // out (Tab, Shift+Tab, Escape, a Close/Cancel control). Only a dialog with none of them is a trap.
        const openDialog = (await evaluateAfterNavigation(auditPage, () => auditPage.evaluate(OPEN_DIALOG_OF_ACTIVE))).value as string | null;
        if (openDialog && !probedDialogs.has(openDialog) && !findings.some(f => f.kind === 'keyboard_trap')) {
          probedDialogs.add(openDialog);
          const probe = await probeContainment(page, openDialog);
          if (probe.contained) {
            const impact = this.impactModel.scoreFinding('keyboard_trap', persona, true, stepIdx);
            const dialogTrap: BarrierFinding = {
              id: crypto.randomUUID(),
              runId,
              stepIdx,
              kind: 'keyboard_trap',
              trustTier: 'proven',
              wcagRules: ['WCAG 2.1.2 No Keyboard Trap (Level A)'],
              severity: impact.severity,
              severityScore: impact.score,
              severityInterval: impact.interval,
              title: 'Keyboard trap in dialog',
              summary: `Focus stayed inside ${openDialog} through ${probe.keysTried.length} key presses (Tab, Shift+Tab, Escape), and the dialog has no reachable Close or Cancel control.`,
              certificate: {
                detected: true,
                trapType: 'modal_deadlock',
                componentNodeIds: probe.visited,
                entryNodeId: probe.visited[0] ?? openDialog,
                reproducingKeySequence: [...keyHistory.slice(-6), ...probe.keysTried],
                keySequence: probe.keysTried,
                cycleNodes: probe.visited,
                cycleTransitions: [],
                testedEscape: true,
                escapeResult: probe.escapeResult,
                proofExplanation: `Tab and Shift+Tab cycled through [${probe.visited.join(', ')}] without leaving ${openDialog}; Escape was ${probe.escapeResult}.`,
                timestamp: new Date().toISOString()
              },
              evidence: {
                source: 'dialog_probe',
                targetSelector: openDialog,
                trappedComponent: probe.visited,
                keysTried: probe.keysTried,
                escapeResult: probe.escapeResult
              }
            };
            findings.push(dialogTrap);
            onProgress?.({ type: 'finding', data: dialogTrap });
          }
        }

        // Capture step record
        const stepRecord: ActionStep = {
          idx: stepIdx,
          persona,
          actionType,
          key: decision.key,
          text: decision.text,
          tier: decision.tierUsed,
          activeElementBefore: previousActiveSelector,
          activeElementAfter: currentActive,
          timestamp: actionTimestamp,
          latencyMs: Math.round(performance.now() - stepStartTime),
          reasoning: decision.thought,
          observationInterrupted: !observationComplete
        };

        steps.push(stepRecord);
        onProgress?.({ type: 'step', data: stepRecord });

        // Update MCTS exploration graph & evaluate Reflexion transition delta
        try {
          const stepFp = await this.stateFingerprinter.captureFromPage(page);
          const deltaEval = this.reflexionEngine.evaluateTransition(
            stepIdx,
            decision.action,
            decision.key,
            previousActiveSelector,
            currentActive,
            domMutations.length,
            observerData.announcements.length
          );

          this.explorationGraph.registerState(stepFp, stepIdx, deltaEval.isStagnant ? 0.1 : 0.6, {
            fromNodeId: lastFpHash,
            action: stepRecord
          });
          lastFpHash = stepFp.hash;
        } catch (graphErr: any) {
          console.warn(`[AuditorCore] Step ${stepIdx} state graph update warning:`, graphErr?.message || graphErr);
        }

        previousActiveSelector = currentActive;

        if (decision.isGoalReached) {
          taskSuccess = true;
          break;
        }
      }

    } catch (err: any) {
      const stageError = err instanceof Error ? err : new Error(String(err));
      onProgress?.({
        type: 'status',
        data: { stage: 'audit_execution', error: stageError.message }
      });
      throw stageError;
    } finally {
      try {
        if (page) await this.setOfMarks.clearMarks(page);
      } catch {}
      if (context) await context.close();
      if (browser) await browser.close();
    }

    // -------------------------------------------------------------
    // Resilient Exploration Handling
    // -------------------------------------------------------------
    // A comparable mouse baseline has not been measured for this journey.
    const effortRatio = null;

    const finishedAt = new Date().toISOString();

    const auditRunResult: AuditRun = {
      id: runId,
      flowId: sessionOptions?.flowId,
      websiteId: sessionOptions?.websiteId,
      targetUrl,
      goal: activeGoal,
      persona,
      status: 'completed',
      startedAt,
      finishedAt,
      taskSuccess,
      effortRatio,
      steps,
      findings,
      kendallTau: kendallTauResult,
      focusGraph: {
        nodes: this.focusGraph.getNodes(),
        edges: this.focusGraph.getEdges()
      },
      tierMix,
      coverage
    };

    if (sessionOptions?.persist === false) {
      await onProgress?.({ type: 'complete', data: auditRunResult });
      return auditRunResult;
    }

    // -------------------------------------------------------------
    // Persist Run & Findings to Supabase Postgres
    // -------------------------------------------------------------
    try {
      // Flush worker progress writes before the completion transaction closes the job.
      await onProgress?.({ type: 'status', data: { stage: 'persisting' } });
      await sessionOptions?.checkCancellation?.();
      await sql.begin(async (tx: any) => {
        if (sessionOptions?.jobLease) {
          const lease = sessionOptions.jobLease;
          const owned = await tx`SELECT id FROM jobs WHERE id = ${lease.id}
            AND attempts = ${lease.attempt} AND status = 'running' FOR UPDATE`;
          if (!owned.length) throw new Error('Audit worker lease expired before evidence commit');
        }

        await tx`
          INSERT INTO runs (id, flow_id, user_id, persona, status, budget, started_at, finished_at, task_success, effort_ratio, tier_mix, target_url, goal_text, payload)
          VALUES (
            ${runId}, ${sessionOptions?.flowId || null}, ${sessionOptions?.userId || null},
            ${persona}, 
            'completed', 
            ${sql.json({ maxSteps })}::jsonb,
            ${startedAt}, 
            ${finishedAt}, 
            ${taskSuccess}, 
            ${effortRatio}, 
            ${sql.json(tierMix)}::jsonb,
            ${targetUrl},
            ${activeGoal},
            ${sql.json(auditRunResult)}::jsonb
          );
        `;
        await sessionOptions?.afterRunInsert?.();
      // Experimental cross-site transfer is excluded from private audit persistence.
      for (const finding of findings) {
        const validFindingId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(finding.id)
          ? finding.id
          : crypto.randomUUID();
        finding.id = validFindingId;

        await tx`
          INSERT INTO findings (id, run_id, step_id, kind, trust_tier, wcag, severity, severity_lo, severity_hi, evidence, certificate)
          VALUES (
            ${validFindingId},
            ${runId},
            NULL,
            ${finding.kind},
            ${finding.trustTier},
            ${finding.wcagRules},
            ${finding.severityScore},
            ${finding.severityInterval?.[0] ?? finding.severityScore},
            ${finding.severityInterval?.[1] ?? finding.severityScore},
            ${sql.json(finding.evidence)}::jsonb,
            ${(finding.certificate || finding.gapCertificate) ? sql.json(finding.certificate || finding.gapCertificate) : null}
          );
        `;

      }

      // Persist steps to Supabase
      for (const step of steps) {
        await tx`
          INSERT INTO steps (run_id, idx, action, tier, latency_ms, ok)
          VALUES (
            ${runId},
            ${step.idx},
            ${sql.json({ key: step.key, action: step.actionType, activeElement: step.activeElementAfter })}::jsonb,
            ${step.tier},
            ${step.latencyMs ?? 50},
            true
          );
        `;
      }

      // The run, its evidence, and the completion event commit together.
      if (sessionOptions?.userId && sessionOptions.jobLease) {
        await tx`INSERT INTO jobs(type,payload,status,run_after)
          VALUES('dispatch_webhooks',${sql.json({userId:sessionOptions.userId,eventType:'audit.completed',eventData:{runId,targetUrl,goal:activeGoal,persona,findingsCount:findings.length,stepsCount:steps.length}})},'pending',NOW())`;
        await tx`INSERT INTO audit_run_events(job_id,run_id,user_id,attempt,event_type,data)
          VALUES(${sessionOptions.jobLease.id},${runId},${sessionOptions.userId},${sessionOptions.jobLease.attempt},
            'completed',${sql.json({stepsCount:steps.length,findingsCount:findings.length,taskSuccess})}::jsonb)`;
      }
      // Persist the final normalized IDs in the same transaction.
      await tx`UPDATE runs SET payload = ${sql.json(auditRunResult)}::jsonb WHERE id = ${runId}`;
      if (sessionOptions?.jobLease) {
        const lease = sessionOptions.jobLease;
        await tx`UPDATE jobs SET status='completed', locked_at=NULL,
          payload=jsonb_set(payload,'{result_id}',to_jsonb(${runId}::text))
          WHERE id=${lease.id} AND attempts=${lease.attempt} AND status='running'`;
      }
      });

    } catch (dbErr: any) {
      console.error('[AuditorCore] Persistence stage failed:', dbErr?.message || dbErr);
      onProgress?.({
        type: 'status',
        data: { stage: 'persisting', error: 'Audit evidence could not be saved. The run is not complete.' }
      });
      throw new Error('Audit evidence could not be saved. The run is not complete.', { cause: dbErr });
    }

    onProgress?.({ type: 'complete', data: auditRunResult });
    return auditRunResult;
  }

  /**
   * Automatically identifies and dismisses standard cookie consent banners,
   * GDPR overlays (OneTrust, Cookiebot, TrustArc, etc.) and promotional popups
   * so they do not artificially obstruct assistive keyboard and screen reader traversal.
   */
  private async autoBypassConsentBanners(
    page: Page,
    onProgress?: (event: { type: 'step' | 'finding' | 'complete' | 'status'; data: any }) => void
  ): Promise<boolean> {
    const consentSelectors = [
      '#onetrust-accept-btn-handler',
      '#CybotCookiebotDialogBodyLevelButtonLevelOptinAllowAll',
      '#CybotCookiebotDialogBodyButtonAccept',
      '#accept-recommended-btn-handler',
      'button#accept-cookies',
      'button#accept-all',
      'button[data-testid*="cookie-accept"]',
      'button[data-testid*="accept-all"]',
      'button[data-testid*="accept-btn"]',
      'button:has-text("Accept all cookies")',
      'button:has-text("Accept all")',
      'button:has-text("Accept All")',
      'button:has-text("Allow all cookies")',
      'button:has-text("Allow all")',
      'button:has-text("Accept Cookies")',
      'button:has-text("I agree")',
      'button:has-text("Got it")',
      'button:has-text("Consent")',
      '[aria-label*="Accept all cookies"]',
      '[aria-label*="Accept cookies"]',
      '.cc-btn.cc-allow',
      '.cookie-banner button.accept'
    ];

    for (const sel of consentSelectors) {
      try {
        const btn = page.locator(sel).first();
        if (await btn.isVisible({ timeout: 350 })) {
          await btn.click({ timeout: 800, force: true });
          await page.waitForTimeout(400);
          onProgress?.({
            type: 'status',
            data: { message: `🛡️ Auto-dismissed detected consent overlay (${sel}) to allow unobstructed assistive traversal.` }
          });
          return true;
        }
      } catch {}
    }
    return false;
  }
}
