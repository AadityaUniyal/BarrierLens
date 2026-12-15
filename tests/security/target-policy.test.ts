import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolvePublicTargetUrl } from '../../lib/barrierlens/security/target-policy';

test('public targets cannot bypass private-network policy through relative URL parsing', async () => {
  const previous = process.env.ALLOW_PRIVATE_TARGETS;
  process.env.ALLOW_PRIVATE_TARGETS = 'false';
  try {
    for (const input of ['//127.0.0.1', '/\\127.0.0.1', 'http://127.0.0.1', 'http://localhost', '/benchmark', 'http://[::1]', 'http://[::ffff:127.0.0.1]', 'http://[fe90::1]', 'http://198.18.0.1', 'http://192.0.2.1', 'http://198.51.100.1', 'http://203.0.113.1', 'http://224.0.0.1', 'http://240.0.0.1', 'http://[2001:db8::1]', 'http://[2002::1]', 'http://[3fff::1]']) {
      await assert.rejects(resolvePublicTargetUrl(input, 'http://127.0.0.1:3000'), undefined, input);
    }
    await assert.rejects(resolvePublicTargetUrl('https://user:password@example.com', 'https://example.com'));
    assert.equal(await resolvePublicTargetUrl('https://8.8.8.8', 'https://example.com'), 'https://8.8.8.8/');
    assert.equal(await resolvePublicTargetUrl('https://[2606:4700:4700::1111]', 'https://example.com'), 'https://[2606:4700:4700::1111]/');
  } finally {
    if (previous === undefined) delete process.env.ALLOW_PRIVATE_TARGETS;
    else process.env.ALLOW_PRIVATE_TARGETS = previous;
  }
});

test('private targets require explicit opt-in', async () => {
  const previous = process.env.ALLOW_PRIVATE_TARGETS;
  delete process.env.ALLOW_PRIVATE_TARGETS;
  try {
    await assert.rejects(resolvePublicTargetUrl('http://127.0.0.1', 'http://localhost:3000'));
  } finally {
    if (previous !== undefined) process.env.ALLOW_PRIVATE_TARGETS = previous;
  }
});
