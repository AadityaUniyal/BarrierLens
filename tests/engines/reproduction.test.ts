import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reproductionScript } from '../../lib/barrierlens/replay/reproduction';

test('replays keys, typed text and waits in order from a fresh load', () => {
  const script = reproductionScript({
    targetUrl: 'https://example.com/signup',
    goal: 'Create an account',
    steps: [
      { idx: 1, persona: 'keyboard', actionType: 'press_key', key: 'Tab', tier: 0, timestamp: 0, activeElementAfter: 'input#mail' },
      { idx: 2, persona: 'keyboard', actionType: 'type_text', text: 'a@b.co', tier: 0, timestamp: 0 },
      { idx: 3, persona: 'keyboard', actionType: 'press_key', key: 'Enter', tier: 0, timestamp: 0, activeElementAfter: 'button#submit' },
      { idx: 4, persona: 'keyboard', actionType: 'wait', tier: 0, timestamp: 0 },
    ] as never,
  });
  const body = script.split('\n');
  assert.ok(body.some((l) => l.includes(`page.goto("https://example.com/signup")`)));
  const actions = body.filter((l) => l.includes('page.keyboard') || l.includes('waitForTimeout'));
  assert.deepEqual(actions.map((l) => l.trim().split(' //')[0]), [
    'await page.keyboard.press("Tab");',
    'await page.keyboard.type("a@b.co");',
    'await page.keyboard.press("Enter");',
    'await page.waitForTimeout(400);',
  ]);
  assert.match(script, /step 1: focus on input#mail/);
});

test('escapes hostile strings instead of breaking out of the script', () => {
  const script = reproductionScript({
    targetUrl: 'https://example.com/"); process.exit(1); ("',
    goal: 'x\n}); evil(); test("',
    steps: [{ idx: 1, persona: 'keyboard', actionType: 'type_text', text: '"); evil(); ("', tier: 0, timestamp: 0, activeElementAfter: 'a\nevil()' }] as never,
  });
  assert.ok(!/^\s*evil\(\)/m.test(script), 'no injected statement on its own line');
  assert.ok(script.includes(JSON.stringify('"); evil(); ("')));
});
