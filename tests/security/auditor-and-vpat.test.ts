import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { VisualAffordanceEngine } from '../../lib/barrierlens/ml/visual-affordance';
import { VPATGenerator } from '../../lib/barrierlens/compliance/vpat-generator';
import type { AuditRun, BarrierFinding, FindingKind } from '../../lib/barrierlens/types';

test('VisualAffordanceEngine evaluates named controls using real SVG/class HTML snippets', () => {
  const engine = new VisualAffordanceEngine('http://127.0.0.1:59992');

  const trashMismatch = engine.evaluateIconAffordance(
    '#save-btn',
    'Save changes',
    'icon-btn <svg class="lucide lucide-trash-2" data-icon="trash"><path d="M3 6h18"/></svg>'
  );
  assert.equal(trashMismatch.detectedIconType, 'trash');
  assert.equal(trashMismatch.hasSemanticContradiction, true);

  const closeMismatch = engine.evaluateIconAffordance(
    '#confirm-btn',
    'Confirm purchase',
    'btn <svg class="icon-close"></svg>'
  );
  assert.equal(closeMismatch.detectedIconType, 'close');
  assert.equal(closeMismatch.hasSemanticContradiction, true);

  const alignedIcon = engine.evaluateIconAffordance(
    '#delete-btn',
    'Delete item',
    'btn danger <svg class="lucide-trash"></svg>'
  );
  assert.equal(alignedIcon.detectedIconType, 'trash');
  assert.equal(alignedIcon.hasSemanticContradiction, false);
});

test('AuditorCore invokes evaluateIconAffordance for named elements and caches validated public origins', () => {
  const auditorSource = fs.readFileSync(
    path.resolve(process.cwd(), 'lib/barrierlens/agent/auditor-core.ts'),
    'utf8'
  );

  // Guard must branch on !verifiedName.trim() vs named elements (not `if (verifiedName.trim()) continue`)
  assert.equal(
    /if\s*\(\s*verifiedName\.trim\(\)\s*\)\s*continue/.test(auditorSource),
    false,
    'AuditorCore must not skip evaluateIconAffordance when verifiedName is non-empty'
  );
  assert.ok(
    auditorSource.includes('this.affordanceEngine.evaluateIconAffordance(node.selector, verifiedName, htmlSnippet)'),
    'AuditorCore must pass verifiedName and real htmlSnippet to evaluateIconAffordance'
  );
  assert.ok(
    auditorSource.includes('validatedHosts') || auditorSource.includes('validatedHost'),
    'AuditorCore subresource route handler should memoize validated public hostnames per audit run'
  );
});

test('VPATGenerator maps all FindingKind variants including newer canonical kinds', () => {
  const run: AuditRun = {
    id: '11111111-1111-4111-8111-111111111111',
    targetUrl: 'https://example.com',
    goal: 'Complete checkout via keyboard',
    persona: 'keyboard',
    status: 'completed',
    startedAt: '2026-12-12T00:00:00Z',
    finishedAt: '2026-12-12T00:01:00Z',
    taskSuccess: false,
    effortRatio: 2.0,
    steps: [],
    findings: [],
    tierMix: { tier0Rules: 3, tier1Ranker: 0, tier2Groq: 0, tier3Gemini: 0 },
  };

  const makeFinding = (id: string, kind: FindingKind): BarrierFinding => ({
    id,
    runId: run.id,
    stepIdx: 1,
    kind,
    trustTier: 'proven',
    wcagRules: ['WCAG 2.2'],
    severity: 'critical',
    severityScore: 9.2,
    title: `Test ${kind}`,
    summary: `Summary for ${kind}`,
    evidence: { selector: `#${kind}` },
  });

  const generator = new VPATGenerator();
  const bundle = generator.generateVPATBundle(run, [
    makeFinding('f-unreachable', 'unreachable_interactive'),
    makeFinding('f-silent', 'silent_dynamic_mutation'),
    makeFinding('f-accname', 'missing_accessible_name'),
  ]);

  const entry211 = bundle.tableEntries.find((e) => e.clauseId.startsWith('2.1.1'));
  const entry413 = bundle.tableEntries.find((e) => e.clauseId.startsWith('4.1.3'));
  const entry412 = bundle.tableEntries.find((e) => e.clauseId.startsWith('4.1.2'));

  assert.equal(entry211?.conformance, 'Does Not Support');
  assert.ok(entry211?.violations.some((v) => v.id === 'f-unreachable'));

  assert.equal(entry413?.conformance, 'Does Not Support');
  assert.ok(entry413?.violations.some((v) => v.id === 'f-silent'));

  assert.equal(entry412?.conformance, 'Does Not Support');
  assert.ok(entry412?.violations.some((v) => v.id === 'f-accname'));
});
