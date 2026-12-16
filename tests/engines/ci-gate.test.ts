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
    tierMix: { rules: 1 },
    ...over,
  };
}

const defaults: GateOptions = { failOn: 'high', minTrust: 'observed' };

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

test('a failed audit always fails the check', () => {
  const failed = evaluateGate([{ url: 'http://localhost/a', error: 'navigation timeout' }], defaults);
  assert.equal(failed.passed, false);
  assert.match(failed.reasons[0], /did not run/);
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
  assert.match(md, /Playwright regression test/, 'includes the exported regression tests');
  assert.match(md, /toBeAttached/);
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

test('a proven trap shows its replay result, a focus-path diagram and an exported test', () => {
  const trap = finding({
    id: 't1',
    kind: 'keyboard_trap',
    trustTier: 'proven',
    severity: 'critical',
    title: 'Keyboard trap',
    certificate: {
      detected: true,
      trapType: 'sink_scc',
      componentNodeIds: ['#editor', '#bold'],
      entryNodeId: '#editor',
      reproducingKeySequence: ['Tab', 'Tab'],
      keySequence: ['Tab', 'Tab'],
      cycleNodes: ['#editor', '#bold'],
      cycleTransitions: [{ from: '#editor', key: 'Tab', to: '#bold' }, { from: '#bold', key: 'Tab', to: '#editor' }],
      testedEscape: false,
      proofExplanation: '',
      timestamp: '2026-12-17T00:00:00.000Z',
    },
    evidence: { reproduction: { originalKeys: ['Tab', 'Tab', 'Tab', 'Tab'], minimalKeys: ['Tab', 'Tab'], verification: { attempts: 3, reproduced: 3 } } },
  });
  const results = [{ url: 'http://localhost/', run: run([trap]) }];
  const md = renderMarkdown(evaluateGate(results, defaults), results, defaults);
  assert.match(md, /reproduced 3 of 3 times \(reduced from 4 keys by delta debugging\)/);
  assert.match(md, /```mermaid\nflowchart LR/);
  assert.match(md, /start\(\["Page load"\]\) -->\|"Tab ×2"\| n0/);
  assert.match(md, /1 Playwright regression test /);
});
