import { test } from 'node:test';
import assert from 'node:assert/strict';
import { regressionSpec } from '../../lib/barrierlens/replay/regression-tests';
import type { BarrierFinding } from '../../lib/barrierlens/types';

const base = { id: 'f', runId: 'r', stepIdx: 0, wcagRules: [], severity: 'high' as const, summary: '', evidence: {} };
const trap: BarrierFinding = {
  ...base, kind: 'keyboard_trap', trustTier: 'proven', title: 'Keyboard trap',
  certificate: { detected: true, trapType: 'sink_scc', componentNodeIds: ['#editor'], entryNodeId: '#editor', reproducingKeySequence: ['Tab', 'Tab'], keySequence: ['Tab', 'Tab'], cycleNodes: ['#editor'], cycleTransitions: [], testedEscape: false, proofExplanation: '', timestamp: '' },
};
const unreachable: BarrierFinding = { ...base, kind: 'unreachable_control', trustTier: 'observed', title: 'Unreachable', selector: '#checkout' };
const unnamed: BarrierFinding = { ...base, kind: 'empty_accessible_name', trustTier: 'proven', title: 'No name', evidence: { selector: 'button#play' } };
const heuristic: BarrierFinding = { ...base, kind: 'low_kendall_tau', trustTier: 'suspected', title: 'Order' };
const silent: BarrierFinding = { ...base, kind: 'silent_state_change', trustTier: 'observed', title: 'Silent' };

test('exports traps, unreachable controls and empty names as tests; lists the rest', () => {
  const { spec, exported, skipped } = regressionSpec({ targetUrl: 'https://example.com/', findings: [trap, unreachable, unnamed, heuristic, silent] });
  assert.equal(exported, 3);
  assert.equal(skipped, 2);
  assert.match(spec, /test\("focus can leave #editor by keyboard"/);
  assert.match(spec, /for \(const key of \["Tab","Tab"\]\) await page\.keyboard\.press\(key\);/);
  assert.match(spec, /test\("Tab reaches #checkout"/);
  assert.match(spec, /toHaveAccessibleName\(\/\\S\/\)/);
  assert.match(spec, /\/\/   low_kendall_tau: Order/);
});

test('a page cannot inject code through selectors, titles or the URL', () => {
  const hostile = '"); require("child_process").exec("x"); ("';
  const { spec } = regressionSpec({
    targetUrl: `https://example.com/${hostile}\n*/ evil();`,
    findings: [{ ...unreachable, selector: hostile }, { ...silent, title: `x\nevil();` }],
  });
  assert.ok(!/^\s*evil\(\);/m.test(spec), 'no injected statement on its own line');
  assert.ok(!spec.split('\n').some((line) => line.trim().startsWith('require(')), 'no injected require');
  assert.ok(spec.includes(JSON.stringify(hostile)));
});

test('duplicate titles get a suffix so Playwright accepts the file', () => {
  const { spec } = regressionSpec({ targetUrl: 'https://example.com/', findings: [unreachable, { ...unreachable, id: 'g' }] });
  assert.match(spec, /"Tab reaches #checkout"/);
  assert.match(spec, /"Tab reaches #checkout \(2\)"/);
});
