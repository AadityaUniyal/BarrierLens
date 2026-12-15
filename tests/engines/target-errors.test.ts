import assert from 'node:assert/strict';
import test from 'node:test';
import { detectBlockedTarget, TargetUnavailableError } from '../../lib/barrierlens/agent/target-errors';

test('challenge pages and refusals are recognised', () => {
  // What W3C's Cloudflare front served the audit browser during testing.
  assert.match(detectBlockedTarget(403, 'Just a moment...')!, /automated-traffic check.*Nothing on the page was audited/);
  assert.match(detectBlockedTarget(429, 'Too Many Requests')!, /rate-limited the audit browser/);
  assert.match(detectBlockedTarget(403, 'Forbidden')!, /refused the audit browser/);
  assert.match(detectBlockedTarget(503, 'Attention Required! | Cloudflare')!, /automated-traffic check/);
  assert.match(detectBlockedTarget(200, 'Verify you are human')!, /automated-traffic check/);
});

test('ordinary pages are not mistaken for challenges', () => {
  assert.equal(detectBlockedTarget(200, 'Welcome to CityLights! [Inaccessible Home Page]'), null);
  assert.equal(detectBlockedTarget(200, 'Cloudflare Workers documentation'), null, 'mentioning a CDN is not a challenge');
  assert.equal(detectBlockedTarget(404, 'Not found'), null);
  assert.equal(detectBlockedTarget(null, 'Example Domain'), null);
});

test('the error is permanent and carries a user-facing message', () => {
  const error = new TargetUnavailableError('The site refused the audit browser (HTTP 403). Nothing on the page was audited.');
  assert.equal(error.permanent, true);
  assert.equal(error.name, 'TargetUnavailableError');
  assert.ok(error instanceof Error);
  assert.match(error.publicMessage, /Nothing on the page was audited/);
});
