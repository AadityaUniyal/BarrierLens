import assert from 'node:assert/strict';
import test from 'node:test';
import { nextWalkAction } from '../../lib/barrierlens/agent/keyboard-walk';

test('a focused button is activated once, then the walk moves on', () => {
  assert.equal(nextWalkAction(['Tab'], 'button#save').key, 'Enter');
  assert.equal(nextWalkAction(['Tab', 'Enter'], 'button#save', new Set(['button#save'])).key, 'Tab');
});

test('activation comes before the Escape check', () => {
  assert.equal(nextWalkAction(['Tab', 'Tab', 'Tab'], 'button#open').key, 'Enter');
  assert.equal(nextWalkAction(['Tab', 'Tab', 'Tab'], 'a#home').key, 'Escape');
});

test('links are not activated', () => {
  assert.equal(nextWalkAction([], 'a#home').key, 'Tab');
});
