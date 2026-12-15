import assert from 'node:assert/strict';
import test from 'node:test';
import { evaluateGate, isBlocking, parseThreshold, parseTrust, renderJunit, renderMarkdown, REPORT_MARKER, type GateOptions } from '../../lib/barrierlens/ci/gate';
import type { AuditRun, BarrierFinding } from '../../lib/barrierlens/types';

function finding(over: Partial<BarrierFinding>): BarrierFinding {
  return {
    id: over.id ?? 'f1',
    runId: 'r',
    stepIdx: 0,
    kind: 'unreachable_control',
    trustTier: 'observed',
    wcagRules: ['2.1.1'],
    severity: 'high',
    severityScore: 7,
    severityInterval: [6, 8],
    title: 'Control cannot be reached',
    summary: '',
    evidence: { selector: '#buy' },
    ...over,
  } as BarrierFinding;
}

function run(findings: BarrierFinding[], over: Partial<AuditRun> = {}): AuditRun {
  return {
    id: 'r',
    targetUrl: 'http://localhost/',
    goal: 'check out',
    persona: 'keyboard',
    status: 'completed',
    startedAt: '2026-12-15T00:00:00.000Z',
    finishedAt: '2026-12-15T00:00:05.000Z',
    taskSuccess: true,
    effortRatio: null,
    steps: [{ idx: 0, actionType: 'press_key', key: 'Tab' } as AuditRun['steps'][number]],
    findings,
    tierMix: { tier0Rules: 1, tier1Ranker: 0, tier2Groq: 0, tier3Gemini: 0 },
    ...over,
  };
}

const defaults: GateOptions = { failOn: 'high', minTrust: 'observed', requireGoal: false };

test('severity and evidence thresholds decide what blocks', () => {
  assert.equal(isBlocking(finding({ severity: 'high' }), defaults), true);
  assert.equal(isBlocking(finding({ severity: 'serious' }), defaults), true, 'serious ranks with high');
  assert.equal(isBlocking(finding({ severity: 'medium' }), defaults), false);
  assert.equal(isBlocking(finding({ severity: 'critical', trustTier: 'suspected' }), defaults), false, 'model suspicion stays advisory');
  assert.equal(isBlocking(finding({ severity: 'critical', trustTier: 'suspected' }), { failOn: 'high', minTrust: 'suspected' }), true);
  assert.equal(isBlocking(finding({ severity: 'critical', trustTier: 'proven' }), { failOn: 'none', minTrust: 'suspected' }), false);
});

test('option parsing rejects unknown values', () => {
  assert.equal(parseThreshold(undefined), 'high');
  assert.equal(parseThreshold(' Critical '), 'critical');
  assert.throws(() => parseThreshold('severe'));
  assert.equal(parseTrust(''), 'observed');
  assert.throws(() => parseTrust('certain'));
});

test('a failed audit always fails the check; goal completion only when required', () => {
  const failed = evaluateGate([{ url: 'http://localhost/a', error: 'navigation timeout' }], defaults);
  assert.equal(failed.passed, false);
  assert.match(failed.reasons[0], /did not run/);

  const missedGoal = [{ url: 'http://localhost/', run: run([], { taskSuccess: false }) }];
  assert.equal(evaluateGate(missedGoal, defaults).passed, true);
  assert.equal(evaluateGate(missedGoal, { ...defaults, requireGoal: true }).passed, false);
});

test('with a baseline only new findings can fail, and resolved ones are counted', () => {
  const known = finding({ id: 'old', evidence: { selector: '#buy' } });
  const fresh = finding({ id: 'new', evidence: { selector: '#pay' } });
  const gone = finding({ id: 'gone', kind: 'keyboard_trap', evidence: { selector: '#editor' } });
  const url = 'http://localhost/';
  const results = [{ url, run: run([known, fresh]) }];

  const noBaseline = evaluateGate(results, defaults);
  assert.equal(noBaseline.pages[0].blocking.length, 2);

  const gate = evaluateGate(results, { ...defaults, baseline: { [url]: [finding({ id: 'b1', evidence: { selector: '#buy' } }), gone] } });
  assert.deepEqual(gate.pages[0].blocking.map((f) => f.id), ['new']);
  assert.equal(gate.pages[0].resolvedCount, 1);
  assert.match(gate.reasons[0], /1 new blocking finding/);

  const md = renderMarkdown(gate, results, { ...defaults, baseline: {} });
  assert.ok(md.startsWith(REPORT_MARKER), 'marker lets the comment be updated in place');
  assert.match(md, /1 new, 1 still present, 1 resolved/);
  assert.match(md, /\| Known \|/);
  assert.match(md, /page\.keyboard\.press\("Tab"\)/, 'includes the reproduction script');
});

test('JUnit escapes markup and marks below-threshold findings as skipped', () => {
  const results = [{ url: 'http://localhost/?q=<x>&y', run: run([finding({ id: 'a', title: 'Bad "name" <b>' }), finding({ id: 'b', severity: 'low', evidence: { selector: '#x' } })]) }];
  const xml = renderJunit(evaluateGate(results, defaults), results);
  assert.match(xml, /testsuite name="http:\/\/localhost\/\?q=&lt;x&gt;&amp;y"/);
  assert.match(xml, /<failure message="Bad &quot;name&quot; &lt;b&gt;">/);
  assert.match(xml, /<skipped message="Reported, below the gate/);
  assert.doesNotMatch(xml, /<b>/);
});

test('a partial keyboard sweep is called out so missing findings are not read as a pass', () => {
  const results = [{ url: 'http://localhost/long', run: run([], { coverage: { keyboardSweep: 'partial', forwardPresses: 200, pressLimit: 200 } }) }];
  const md = renderMarkdown(evaluateGate(results, defaults), results, defaults);
  assert.match(md, /Keyboard sweep incomplete: the page needed more than 200 Tab presses/);
  const complete = [{ url: 'http://localhost/', run: run([], { coverage: { keyboardSweep: 'complete' } }) }];
  assert.doesNotMatch(renderMarkdown(evaluateGate(complete, defaults), complete, defaults), /Keyboard sweep/);
});
