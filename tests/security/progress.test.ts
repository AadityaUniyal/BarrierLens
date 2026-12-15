import { test } from 'node:test';
import assert from 'node:assert/strict';
import { currentAttemptProgress } from '../../lib/barrierlens/worker/progress';

test('job progress exposes only the current audit attempt', () => {
  const payload = { progress: [
    { type: 'step', attempt: 1, idx: 0 },
    { type: 'finding', attempt: 1, kind: 'older' },
    { type: 'step', attempt: 2, idx: 0 },
    { type: 'finding', attempt: 2, kind: 'current' },
    { type: 'other', attempt: 2 },
  ] };
  assert.deepEqual(currentAttemptProgress(payload, 2).map(event => event.type), ['step', 'finding']);
  assert.equal(currentAttemptProgress(payload, 3).length, 0);
  assert.equal(currentAttemptProgress({ progress: [{ type: 'step', idx: 0 }] }, 1).length, 1);
  assert.equal(currentAttemptProgress({ progress: null }, 1).length, 0);
});
