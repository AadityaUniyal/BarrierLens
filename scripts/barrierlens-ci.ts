#!/usr/bin/env node
/**
 * BarrierLens as a CI check: audit one or more pages, apply the gate policy in lib/barrierlens/ci/gate.ts,
 * and write a job summary, JUnit XML, a JSON report and (optionally) one pull request comment that is
 * updated on every push instead of piling up.
 *
 *   npx tsx scripts/barrierlens-ci.ts --url=http://localhost:3000/ --url=http://localhost:3000/checkout
 *
 * Every flag has an environment variable form (in brackets) so the GitHub Action can pass inputs through.
 *   --url              [BARRIERLENS_URLS, newline/comma separated]  pages to audit (required)
 *   --goal             [BARRIERLENS_GOAL]        note saved with each result
 *   --max-steps        [BARRIERLENS_MAX_STEPS]   observation-walk steps per page, 1-12 (default 6)
 *   --fail-on          [BARRIERLENS_FAIL_ON]     critical | high | medium | low | none (default high)
 *   --min-trust        [BARRIERLENS_MIN_TRUST]   proven | observed | suspected (default observed)
 *   --baseline         [BARRIERLENS_BASELINE]    earlier JSON report; only new findings can fail
 *   --json-out         [BARRIERLENS_JSON_OUT]    default barrierlens-report/report.json
 *   --junit-out        [BARRIERLENS_JUNIT_OUT]   default barrierlens-report/junit.xml
 *   --comment          [BARRIERLENS_COMMENT=true]  create or update the pull request comment
 */
import fs from 'node:fs';
import path from 'node:path';
import { AuditorCore } from '../lib/barrierlens/agent/auditor-core';
import { regressionSpec } from '../lib/barrierlens/replay/regression-tests';
import { resolvePublicTargetUrl } from '../lib/barrierlens/security/target-policy';
import {
  evaluateGate,
  parseThreshold,
  parseTrust,
  renderJunit,
  renderMarkdown,
  REPORT_MARKER,
  type GateOptions,
  type PageResult,
} from '../lib/barrierlens/ci/gate';
import type { BarrierFinding } from '../lib/barrierlens/types';

interface Report {
  version: 1;
  generatedAt: string;
  passed: boolean;
  reasons: string[];
  options: Omit<GateOptions, 'baseline'> & { goal: string; maxSteps: number; baseline: string | null };
  results: PageResult[];
}

function flagValues(argv: string[], name: string): string[] {
  const prefix = `--${name}=`;
  return argv.filter((a) => a.startsWith(prefix)).map((a) => a.slice(prefix.length));
}
function flag(argv: string[], name: string): string | undefined {
  return flagValues(argv, name).at(-1);
}
function bool(argv: string[], name: string, env: string | undefined): boolean {
  if (argv.includes(`--${name}`)) return true;
  const v = flag(argv, name) ?? env;
  return v !== undefined && /^(1|true|yes)$/i.test(v.trim());
}
function splitList(value: string | undefined): string[] {
  return (value ?? '').split(/[\n,]/).map((s) => s.trim()).filter(Boolean);
}
function writeFile(file: string, content: string) {
  fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
  fs.writeFileSync(file, content, 'utf8');
}

function loadBaseline(file: string): Record<string, BarrierFinding[]> {
  const report = JSON.parse(fs.readFileSync(file, 'utf8')) as Partial<Report>;
  if (report.version !== 1 || !Array.isArray(report.results)) throw new Error(`${file} is not a BarrierLens report (expected version 1 with results).`);
  return Object.fromEntries(report.results.filter((r) => r.run).map((r) => [r.url, r.run!.findings ?? []]));
}

async function upsertPullRequestComment(body: string) {
  const token = process.env.GITHUB_TOKEN;
  const repo = process.env.GITHUB_REPOSITORY;
  const api = process.env.GITHUB_API_URL || 'https://api.github.com';
  let prNumber = process.env.BARRIERLENS_PR_NUMBER;
  if (!prNumber && process.env.GITHUB_EVENT_PATH && fs.existsSync(process.env.GITHUB_EVENT_PATH)) {
    const event = JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8'));
    prNumber = event.pull_request?.number ? String(event.pull_request.number) : undefined;
  }
  if (!token || !repo || !prNumber) {
    console.log('[barrierlens] No pull request context or token; skipping the comment.');
    return;
  }
  const headers = { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json', 'X-GitHub-Api-Version': '2022-11-28' };
  try {
    let existing: { id: number } | undefined;
    for (let page = 1; page <= 10 && !existing; page++) {
      const res = await fetch(`${api}/repos/${repo}/issues/${prNumber}/comments?per_page=100&page=${page}`, { headers });
      if (!res.ok) throw new Error(`listing comments returned ${res.status}`);
      const comments = (await res.json()) as Array<{ id: number; body?: string }>;
      existing = comments.find((c) => c.body?.includes(REPORT_MARKER));
      if (comments.length < 100) break;
    }
    const res = existing
      ? await fetch(`${api}/repos/${repo}/issues/comments/${existing.id}`, { method: 'PATCH', headers, body: JSON.stringify({ body }) })
      : await fetch(`${api}/repos/${repo}/issues/${prNumber}/comments`, { method: 'POST', headers, body: JSON.stringify({ body }) });
    if (!res.ok) throw new Error(`${existing ? 'updating' : 'creating'} the comment returned ${res.status}`);
    console.log(`[barrierlens] ${existing ? 'Updated' : 'Created'} the pull request comment.`);
  } catch (error) {
    // A missing `pull-requests: write` permission should not hide the audit result.
    console.warn(`[barrierlens] Could not write the pull request comment: ${(error as Error).message}`);
  }
}

async function main() {
  const argv = process.argv.slice(2);
  const env = process.env;
  const urls = [...flagValues(argv, 'url').flatMap((v) => splitList(v)), ...(flagValues(argv, 'url').length ? [] : splitList(env.BARRIERLENS_URLS ?? env.TARGET_URL))];
  if (!urls.length) throw new Error('Give at least one page with --url or BARRIERLENS_URLS.');
  const goal = flag(argv, 'goal') ?? env.BARRIERLENS_GOAL ?? 'Reach and operate every control on the page with the keyboard alone';
  const maxSteps = Number.parseInt(flag(argv, 'max-steps') ?? env.BARRIERLENS_MAX_STEPS ?? '6', 10);
  if (!Number.isInteger(maxSteps) || maxSteps < 1 || maxSteps > 12) throw new Error('max-steps must be an integer from 1 to 12.');
  const baselineFile = flag(argv, 'baseline') ?? (env.BARRIERLENS_BASELINE || undefined);
  const options: GateOptions = {
    failOn: parseThreshold(flag(argv, 'fail-on') ?? env.BARRIERLENS_FAIL_ON),
    minTrust: parseTrust(flag(argv, 'min-trust') ?? env.BARRIERLENS_MIN_TRUST),
    baseline: baselineFile && fs.existsSync(baselineFile) ? loadBaseline(baselineFile) : undefined,
  };
  if (baselineFile && !options.baseline) console.warn(`[barrierlens] Baseline ${baselineFile} not found; every finding counts as new.`);
  const jsonOut = flag(argv, 'json-out') ?? env.BARRIERLENS_JSON_OUT ?? 'barrierlens-report/report.json';
  const junitOut = flag(argv, 'junit-out') ?? env.BARRIERLENS_JUNIT_OUT ?? 'barrierlens-report/junit.xml';

  console.log(`[barrierlens] ${urls.length} page(s), fail on ${options.failOn} with ${options.minTrust}+ evidence`);
  const auditor = new AuditorCore();
  const results: PageResult[] = [];
  for (const raw of urls) {
    let url = raw;
    try {
      url = await resolvePublicTargetUrl(raw, 'http://localhost');
      console.log(`[barrierlens] Auditing ${url}`);
      const run = await auditor.runAudit(url, goal, 'keyboard', maxSteps, undefined, { persist: false });
      if (run.status === 'failed') throw new Error('the audit ended in a failed state');
      results.push({ url, run });
      console.log(`[barrierlens]   ${run.findings.length} finding(s), ${run.steps.length} step(s)`);
    } catch (error) {
      results.push({ url, error: (error as Error).message });
      console.error(`[barrierlens]   could not audit ${url}: ${(error as Error).message}`);
    }
  }

  const gate = evaluateGate(results, options);
  const markdown = renderMarkdown(gate, results, options);
  const report: Report = {
    version: 1,
    generatedAt: new Date().toISOString(),
    passed: gate.passed,
    reasons: gate.reasons,
    options: { failOn: options.failOn, minTrust: options.minTrust, goal, maxSteps, baseline: options.baseline ? baselineFile! : null },
    results,
  };
  writeFile(jsonOut, JSON.stringify(report, null, 2));
  writeFile(junitOut, renderJunit(gate, results));
  writeFile(path.join(path.dirname(jsonOut), 'summary.md'), markdown);
  // One Playwright file per audited page: each fails while its barriers remain and passes once fixed.
  const testDir = path.join(path.dirname(jsonOut), 'regression-tests');
  let exportedTests = 0;
  results.forEach((r, i) => {
    if (!r.run) return;
    const { spec, exported } = regressionSpec(r.run);
    exportedTests += exported;
    writeFile(path.join(testDir, `page-${i + 1}.spec.ts`), spec);
  });
  if (exportedTests) console.log(`[barrierlens] ${exportedTests} regression test(s) written to ${testDir}`);
  if (env.GITHUB_STEP_SUMMARY) fs.appendFileSync(env.GITHUB_STEP_SUMMARY, markdown);
  if (env.GITHUB_OUTPUT) {
    const findings = gate.pages.reduce((n, p) => n + p.findings.length, 0);
    const blocking = gate.pages.reduce((n, p) => n + p.blocking.length, 0);
    fs.appendFileSync(env.GITHUB_OUTPUT, `passed=${gate.passed}\nfindings=${findings}\nblocking=${blocking}\nreport=${path.resolve(jsonOut)}\n`);
  }
  if (bool(argv, 'comment', env.BARRIERLENS_COMMENT)) await upsertPullRequestComment(markdown);

  for (const reason of gate.reasons) console.error(`[barrierlens] FAIL ${reason}`);
  console.log(`[barrierlens] ${gate.passed ? 'Passed' : 'Failed'}. Report: ${jsonOut}`);
  return gate.passed ? 0 : 1;
}

main().then(
  (code) => process.exit(code),
  (error) => {
    console.error(`[barrierlens] ${(error as Error).message}`);
    process.exit(2);
  },
);
