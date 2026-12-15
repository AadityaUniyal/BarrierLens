import { test } from 'node:test';
import assert from 'node:assert/strict';
import { VPATGenerator } from '../../lib/barrierlens/compliance/vpat-generator';
import type { AuditRun } from '../../lib/barrierlens/types';
const run: AuditRun = { id: 'test-run', targetUrl: 'https://example.com', goal: 'Inspect navigation', persona: 'keyboard', status: 'completed', startedAt: '2026-11-30T00:00:00Z', finishedAt: '2026-11-30T00:01:00Z', taskSuccess: true, effortRatio: 1, steps: [], findings: [], tierMix: {tier0Rules:0,tier1Ranker:0,tier2Groq:0,tier3Gemini:0} };
test('empty findings never establish conformance', () => {
  const report = new VPATGenerator().generateVPATBundle(run, []);
  assert.equal(report.conformanceSummary.overallStatus, 'Review Required');
  assert.equal(report.conformanceSummary.supportsCount, 0);
  assert.equal(report.conformanceSummary.notEvaluatedCount, report.tableEntries.length);
});
test('failed run produces incomplete evaluation and HTML escapes target input', () => {
  const failed = {...run, status:'failed' as const, targetUrl:'<script>alert(1)</script>'};
  const generator = new VPATGenerator();
  const report = generator.generateVPATBundle(failed, []);
  assert.equal(report.conformanceSummary.overallStatus, 'Incomplete Evaluation');
  const html = generator.generatePrintableHTML(report, failed);
  assert.ok(!html.includes('<script>'));
  assert.ok(html.includes('&lt;script&gt;'));
});
