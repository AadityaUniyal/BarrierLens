import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseWebhookUrl, postWebhook, validateWebhookDestination } from '../../lib/barrierlens/integrations/webhook-transport';

test('webhooks require an uncredentialed HTTPS URL on the standard port', () => {
  for (const url of ['http://example.com/hook', 'https://user:pass@example.com/hook', 'https://example.com:8443/hook', 'https://example.com\\@localhost/hook'])
    assert.throws(() => parseWebhookUrl(url));
  assert.equal(parseWebhookUrl('https://example.com/hook').hostname, 'example.com');
});

test('webhooks reject local and reserved destinations before connecting', async () => {
  for (const url of ['https://127.0.0.1/hook', 'https://[::1]/hook', 'https://[::ffff:7f00:1]/hook', 'https://localhost/hook', 'https://192.168.1.1/hook'])
    await assert.rejects(postWebhook(url, '{}', {}));
  for (const url of ['https://[2001:db8::1]/hook', 'https://[2002::1]/hook', 'https://[3fff::1]/hook', 'https://[2001:0::1]/hook'])
    await assert.rejects(validateWebhookDestination(url), undefined, url);
});
