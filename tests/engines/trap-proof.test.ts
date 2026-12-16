import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ddmin } from '../../lib/barrierlens/replay/trap-proof';

// A stand-in oracle: the "trap" is entered by two Tabs followed later by Enter.
const opensDialog = async (keys: string[]) => {
  const enter = keys.indexOf('Enter');
  return enter >= 2 && keys.slice(0, enter).filter((k) => k === 'Tab').length >= 2;
};

test('ddmin removes presses that do not matter', async () => {
  const noisy = ['Tab', 'Escape', 'Tab', 'Shift+Tab', 'Tab', 'Tab', 'ArrowDown', 'Enter', 'Tab', 'Tab'];
  const { result } = await ddmin(noisy, opensDialog);
  assert.ok(await opensDialog(result), 'the result still reproduces');
  assert.deepEqual(result, ['Tab', 'Tab', 'Enter']);
});

test('ddmin result is 1-minimal: removing any single press breaks it', async () => {
  const keys = Array.from({ length: 12 }, (_, i) => (i === 9 ? 'Enter' : i % 3 === 0 ? 'Escape' : 'Tab'));
  const { result } = await ddmin(keys, opensDialog);
  for (let i = 0; i < result.length; i++) {
    assert.equal(await opensDialog(result.filter((_, j) => j !== i)), false, `dropping index ${i} should break it`);
  }
});

test('ddmin returns the empty sequence when the trap holds on load', async () => {
  const { result, calls } = await ddmin(['Tab', 'Tab', 'Tab'], async () => true);
  assert.deepEqual(result, []);
  assert.equal(calls, 1);
});

test('ddmin respects its budget and still returns a reproducing sequence', async () => {
  const keys = Array.from({ length: 40 }, (_, i) => (i === 39 ? 'Enter' : 'Tab'));
  const { result, calls, budgetExhausted } = await ddmin(keys, opensDialog, 5);
  assert.ok(calls <= 5);
  assert.ok(budgetExhausted);
  assert.ok(await opensDialog(result));
});
