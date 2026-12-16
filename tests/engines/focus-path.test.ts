import assert from 'node:assert/strict';
import test from 'node:test';
import { compressKeys, focusPathMermaid } from '../../lib/barrierlens/ci/focus-path';
import type { BarrierFinding } from '../../lib/barrierlens/types';

function trap(componentNodeIds: string[], cycleTransitions: Array<{ from: string; key: string; to: string }>): BarrierFinding {
  return {
    id: 't', runId: 'r', stepIdx: 0, kind: 'keyboard_trap', trustTier: 'proven', wcagRules: [], severity: 'critical', title: '', summary: '',
    certificate: {
      detected: true, trapType: 'modal_deadlock', componentNodeIds, entryNodeId: componentNodeIds[0], reproducingKeySequence: ['Tab', 'Tab', 'Enter'],
      keySequence: [], cycleNodes: componentNodeIds, cycleTransitions, testedEscape: true, proofExplanation: '', timestamp: '',
    },
  } as BarrierFinding;
}

test('compressKeys groups repeated keys', () => {
  assert.equal(compressKeys(['Tab', 'Tab', 'Tab', 'Enter', 'Tab']), 'Tab ×3, Enter, Tab');
  assert.equal(compressKeys([]), '');
});

test('a dialog trap without recorded edges is drawn as a Tab cycle through its members', () => {
  const diagram = focusPathMermaid(trap(['#name', '#save'], []))!;
  assert.match(diagram, /n0 -->\|"Tab"\| n1/);
  assert.match(diagram, /n1 -->\|"Tab"\| n0/);
  assert.match(diagram, /n0\["#name"\]/);
  assert.match(diagram, /-x exit/);
});

test('page-supplied selectors cannot inject Mermaid syntax', () => {
  const diagram = focusPathMermaid(trap(['#a"]; click n0 "javascript:alert(1)'], []))!;
  const label = diagram.split('\n').find((line) => line.startsWith('  n0['))!;
  // The selector stays inside one quoted label: no quote or bracket sequence can end it early.
  assert.equal(label.split('"').length - 1, 2);
  assert.ok(label.endsWith('"]'));
});

test('findings other than traps have no diagram', () => {
  assert.equal(focusPathMermaid({ ...trap(['#a'], []), kind: 'unreachable_control' }), null);
});
