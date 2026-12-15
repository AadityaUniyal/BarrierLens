import { test } from 'node:test';
import assert from 'node:assert/strict';
import { diffRuns, findingFingerprint } from '../../lib/barrierlens/diff/run-diff';
import type { BarrierFinding } from '../../lib/barrierlens/types';

function finding(partial: Partial<BarrierFinding>): BarrierFinding {
  return {
    id: crypto.randomUUID(),
    runId: 'run',
    stepIdx: 0,
    kind: 'empty_accessible_name',
    trustTier: 'proven',
    wcagRules: ['4.1.2'],
    severity: 'serious',
    severityScore: 6,
    title: 'Untitled',
    summary: '',
    evidence: {},
    ...partial,
  } as BarrierFinding;
}

test('same barrier on the same element matches across runs despite different ids and titles', () => {
  const a = finding({ evidence: { selector: '#play' }, title: 'Inadequate name' });
  const b = finding({ evidence: { selector: '#play' }, title: 'Inadequate Accessible Name on <button>' });
  assert.equal(findingFingerprint(a), findingFingerprint(b));
  const diff = diffRuns([a], [b]);
  assert.equal(diff.persisting.length, 1);
  assert.equal(diff.introduced.length, 0);
  assert.equal(diff.resolved.length, 0);
});

test('trap identity ignores the order of the cycle', () => {
  const a = finding({ kind: 'keyboard_trap', certificate: { componentNodeIds: ['#email', '#send'] } as never });
  const b = finding({ kind: 'keyboard_trap', certificate: { componentNodeIds: ['#send', '#email'] } as never });
  assert.equal(findingFingerprint(a), findingFingerprint(b));
});

test('classifies introduced, resolved and persisting findings', () => {
  const kept = finding({ evidence: { selector: '#share' } });
  const fixed = finding({ kind: 'keyboard_trap', certificate: { componentNodeIds: ['#editor'] } as never });
  const added = finding({ kind: 'unreachable_control', selector: '#checkout' });
  const diff = diffRuns([kept, fixed], [{ ...kept, id: 'other' }, added]);
  assert.deepEqual(diff.introduced.map((c) => c.location), ['#checkout']);
  assert.deepEqual(diff.resolved.map((c) => c.location), ['#editor']);
  assert.deepEqual(diff.persisting.map((c) => c.location), ['#share']);
});

test('same element, different kind, is a different barrier', () => {
  const name = finding({ evidence: { selector: '#x' } });
  const reach = finding({ kind: 'unreachable_control', evidence: { selector: '#x' } });
  const diff = diffRuns([name], [reach]);
  assert.equal(diff.introduced.length, 1);
  assert.equal(diff.resolved.length, 1);
});

test('duplicate findings for one barrier count once', () => {
  const one = finding({ evidence: { selector: '#x' } });
  const diff = diffRuns([], [one, { ...one, id: 'dup' }]);
  assert.equal(diff.introduced.length, 1);
});
