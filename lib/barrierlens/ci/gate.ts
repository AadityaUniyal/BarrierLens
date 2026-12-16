import { diffRuns, findingFingerprint, findingLocation } from '../diff/run-diff';
import { regressionSpec } from '../replay/regression-tests';
import { focusPathMermaid } from './focus-path';
import type { AuditRun, BarrierFinding, TrustTier } from '../types';

/**
 * Pass/fail policy for running BarrierLens as a CI check. Kept free of I/O so the GitHub Action,
 * the CLI and the unit tests all judge a run the same way.
 */

export type SeverityThreshold = 'critical' | 'high' | 'medium' | 'low' | 'none';

export interface GateOptions {
  /** Lowest severity that fails the check. `none` reports without failing. */
  failOn: SeverityThreshold;
  /** Weakest evidence that may fail the check. `observed` keeps model-suspected findings advisory. */
  minTrust: TrustTier;
  /** Also fail when the agent reports the stated goal as not completed. Off by default: that verdict is a judgement, not a detector result. */
  /** Findings from an earlier run per URL. When given, only findings absent from it can fail the check. */
  baseline?: Record<string, BarrierFinding[]>;
}

export interface PageResult {
  url: string;
  run?: AuditRun;
  /** Set when the audit itself could not run; always fails the check. */
  error?: string;
}

export interface PageVerdict {
  url: string;
  error?: string;
  goalMet: boolean | null;
  findings: BarrierFinding[];
  /** Findings that fail the check under the options. */
  blocking: BarrierFinding[];
  /** Fingerprints present in the baseline (only when a baseline was supplied for this URL). */
  known: Set<string> | null;
  resolvedCount: number;
}

export interface GateResult {
  passed: boolean;
  reasons: string[];
  pages: PageVerdict[];
}

const SEVERITY_RANK: Record<BarrierFinding['severity'], number> = {
  low: 1,
  medium: 2,
  moderate: 2,
  high: 3,
  serious: 3,
  critical: 4,
};
const THRESHOLD_RANK: Record<SeverityThreshold, number> = { low: 1, medium: 2, high: 3, critical: 4, none: Number.POSITIVE_INFINITY };
const TRUST_RANK: Record<TrustTier, number> = { suspected: 0, observed: 1, proven: 2 };

export function parseThreshold(value: string | undefined, fallback: SeverityThreshold = 'high'): SeverityThreshold {
  const v = (value ?? '').trim().toLowerCase();
  if (!v) return fallback;
  if (v in THRESHOLD_RANK) return v as SeverityThreshold;
  throw new Error(`fail-on must be one of critical, high, medium, low, none (got "${value}").`);
}

export function parseTrust(value: string | undefined, fallback: TrustTier = 'observed'): TrustTier {
  const v = (value ?? '').trim().toLowerCase();
  if (!v) return fallback;
  if (v in TRUST_RANK) return v as TrustTier;
  throw new Error(`min-trust must be one of proven, observed, suspected (got "${value}").`);
}

export function isBlocking(finding: BarrierFinding, options: Pick<GateOptions, 'failOn' | 'minTrust'>): boolean {
  const severity = SEVERITY_RANK[finding.severity] ?? 0;
  const trust = TRUST_RANK[finding.trustTier] ?? 0;
  return severity >= THRESHOLD_RANK[options.failOn] && trust >= TRUST_RANK[options.minTrust];
}

export function evaluateGate(results: PageResult[], options: GateOptions): GateResult {
  const reasons: string[] = [];
  const pages: PageVerdict[] = results.map((result) => {
    if (!result.run) {
      reasons.push(`${result.url}: audit did not run (${result.error ?? 'unknown error'}).`);
      return { url: result.url, error: result.error ?? 'unknown error', goalMet: null, findings: [], blocking: [], known: null, resolvedCount: 0 };
    }
    const findings = result.run.findings ?? [];
    const baseline = options.baseline?.[result.url];
    let candidates = findings;
    let known: Set<string> | null = null;
    let resolvedCount = 0;
    if (baseline) {
      const diff = diffRuns(baseline, findings);
      known = new Set(diff.persisting.map((change) => change.fingerprint));
      resolvedCount = diff.resolved.length;
      candidates = findings.filter((finding) => !known!.has(findingFingerprint(finding)));
    }
    const blocking = candidates.filter((finding) => isBlocking(finding, options));
    if (blocking.length) {
      const kinds = [...new Set(blocking.map((f) => f.kind))].join(', ');
      reasons.push(`${result.url}: ${blocking.length} ${known ? 'new ' : ''}blocking finding${blocking.length === 1 ? '' : 's'} (${kinds}).`);
    }
    return { url: result.url, goalMet: result.run.taskSuccess, findings, blocking, known, resolvedCount };
  });
  return { passed: reasons.length === 0, reasons, pages };
}

function escapeXml(value: string): string {
  return value.replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[c]!);
}

function escapeCell(value: string): string {
  return value.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
}

/** One test suite per page, one test case per finding (plus one per page so clean pages show as passing). */
export function renderJunit(gate: GateResult, results: PageResult[]): string {
  const suites = gate.pages.map((page) => {
    const run = results.find((r) => r.url === page.url)?.run;
    const seconds = run?.finishedAt ? Math.max(0, (Date.parse(run.finishedAt) - Date.parse(run.startedAt)) / 1000) : 0;
    const cases: string[] = [];
    if (page.error) {
      cases.push(`    <testcase classname="barrierlens" name="audit"><error message="${escapeXml(page.error)}"/></testcase>`);
    } else {
      const blockingIds = new Set(page.blocking.map((f) => f.id));
      cases.push(`    <testcase classname="barrierlens" name="audit completed" time="${seconds.toFixed(2)}"/>`);
      for (const finding of page.findings) {
        const name = `${finding.kind} at ${findingLocation(finding)}`;
        const body = `${finding.title} [${finding.severity}, ${finding.trustTier}] ${finding.wcagRules.join(', ')}`;
        const outcome = blockingIds.has(finding.id)
          ? `<failure message="${escapeXml(finding.title)}">${escapeXml(body)}</failure>`
          : `<skipped message="${escapeXml(`Reported, below the gate: ${body}`)}"/>`;
        cases.push(`    <testcase classname="barrierlens.${escapeXml(finding.kind)}" name="${escapeXml(name)}">${outcome}</testcase>`);
      }
    }
    const failures = page.blocking.length;
    return `  <testsuite name="${escapeXml(page.url)}" tests="${cases.length}" failures="${failures}" errors="${page.error ? 1 : 0}" time="${seconds.toFixed(2)}">\n${cases.join('\n')}\n  </testsuite>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<testsuites name="BarrierLens">\n${suites.join('\n')}\n</testsuites>\n`;
}

/** A code fence longer than any backtick run in the content, so page text cannot close it early. */
function fenceOf(content: string): string {
  const longest = Math.max(0, ...(content.match(/`+/g) ?? []).map((run) => run.length));
  return '`'.repeat(Math.max(3, longest + 1));
}

export const REPORT_MARKER = '<!-- barrierlens-report -->';

/** Markdown for the job summary and the (single, updated-in-place) pull request comment. */
export function renderMarkdown(gate: GateResult, results: PageResult[], options: GateOptions): string {
  const blockingTotal = gate.pages.reduce((n, p) => n + p.blocking.length, 0);
  const findingTotal = gate.pages.reduce((n, p) => n + p.findings.length, 0);
  const lines: string[] = [REPORT_MARKER, `## BarrierLens keyboard audit: ${gate.passed ? 'passed' : 'failed'}`, ''];
  lines.push(
    `${gate.pages.length} page${gate.pages.length === 1 ? '' : 's'}, ${findingTotal} finding${findingTotal === 1 ? '' : 's'}, ${blockingTotal} blocking. ` +
      `Fails on severity ${options.failOn === 'none' ? '(never)' : `≥ ${options.failOn}`} with ${options.minTrust} or stronger evidence` +
      `${options.baseline ? ', new findings only (baseline supplied)' : ''}.`,
    '',
  );
  if (gate.reasons.length) {
    lines.push('**Why it failed**', '', ...gate.reasons.map((r) => `- ${r}`), '');
  }
  for (const page of gate.pages) {
    lines.push(`### ${page.url}`, '');
    if (page.error) {
      lines.push(`The audit could not run: ${page.error}`, '');
      continue;
    }
    const coverage = results.find((r) => r.url === page.url)?.run?.coverage;
    if (coverage?.keyboardSweep === 'partial') {
      lines.push(`> Keyboard sweep incomplete: the page needed more than ${coverage.pressLimit} Tab presses, so traps and unreachable controls were not checked here. Absence of those findings is not evidence.`, '');
    } else if (coverage?.keyboardSweep === 'failed') {
      lines.push('> Keyboard sweep did not run on this page, so traps and unreachable controls were not checked here.', '');
    }
    if (page.known) lines.push(`Compared with the baseline: ${page.findings.length - page.known.size} new, ${page.known.size} still present, ${page.resolvedCount} resolved.`, '');
    if (!page.findings.length) {
      lines.push('No findings from the keyboard sweep, dialog probe, name or announcement checks on this page.', '');
      continue;
    }
    const blockingIds = new Set(page.blocking.map((f) => f.id));
    lines.push('| Result | Kind | Severity | Evidence | WCAG | Element | Finding |', '|---|---|---|---|---|---|---|');
    for (const f of page.findings) {
      const status = blockingIds.has(f.id) ? 'Blocking' : page.known?.has(findingFingerprint(f)) ? 'Known' : 'Reported';
      lines.push(`| ${status} | \`${f.kind}\` | ${f.severity} | ${f.trustTier} | ${escapeCell(f.wcagRules.join(', ') || '-')} | \`${escapeCell(findingLocation(f))}\` | ${escapeCell(f.title)} |`);
    }
    lines.push('');
    for (const f of page.findings) {
      if (f.kind !== 'keyboard_trap') continue;
      const sequence: unknown = f.certificate?.reproducingKeySequence ?? f.evidence?.reproducingKeySequence;
      const proof = f.evidence?.reproduction as { minimalKeys?: string[]; originalKeys?: string[]; verification?: { attempts: number; reproduced: number } } | undefined;
      lines.push(`**Keyboard trap at \`${escapeCell(findingLocation(f))}\`**`, '');
      if (Array.isArray(sequence) && sequence.length) lines.push(`Keys from page load: ${sequence.join(' → ')}`, '');
      if (proof?.verification) {
        const shrunk = proof.originalKeys && proof.minimalKeys && proof.minimalKeys.length < proof.originalKeys.length
          ? ` (reduced from ${proof.originalKeys.length} keys by delta debugging)`
          : '';
        lines.push(`Replayed in a fresh browser: reproduced ${proof.verification.reproduced} of ${proof.verification.attempts} times${shrunk}.`, '');
      }
      const diagram = focusPathMermaid(f);
      if (diagram) lines.push('```mermaid', diagram, '```', '');
    }
    const run = results.find((r) => r.url === page.url)?.run;
    if (run) {
      const { spec, exported } = regressionSpec(run);
      if (exported) {
        lines.push(`<details><summary>${exported} Playwright regression test${exported === 1 ? '' : 's'} (fail until the barrier is fixed)</summary>`, '', fenceOf(spec) + 'ts', spec.trimEnd(), fenceOf(spec), '', '</details>', '');
      }
    }
  }
  lines.push('Evidence tiers: *proven* comes with a reproducing key sequence, *observed* was measured in the browser, *suspected* is a rule-based guess and does not fail the check by default.');
  return lines.join('\n') + '\n';
}
