import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { sql } from '../lib/supabase/db';
import { WebhookDispatcher, WebhookDispatchResult } from '../lib/barrierlens/integrations/webhook-dispatcher';
import { processNextJob } from '../lib/barrierlens/worker/job-runner';

const owner = randomUUID();
const event = randomUUID();
const first = randomUUID();
const second = randomUUID();
const job = randomUUID();
const calls: string[] = [];
const delivered = new Set<string>();
const dispatcher = new WebhookDispatcher();
let expectedDeliveryId = event;
let failSecondOnce = true;

const originalDeliver = WebhookDispatcher.prototype.deliverWithRetry;
WebhookDispatcher.prototype.deliverWithRetry = async (hook, _type, _data, _timestamp, id): Promise<WebhookDispatchResult> => {
  calls.push(hook.id);
  assert.equal(id, `${expectedDeliveryId}:${hook.id}`);
  const success = hook.id === first || !failSecondOnce;
  if (hook.id === second) failSecondOnce = false;
  return {
    webhookId: hook.id,
    url: hook.url,
    success,
    attempts: 1,
    deliveredAt: new Date().toISOString(),
  };
};

(async () => { try {
  await sql`INSERT INTO webhooks(id,user_id,url,secret,events,active) VALUES
    (${first},${owner},${'https://example.com/first'},${'test-secret'},${['audit.completed']},true),
    (${second},${owner},${'https://example.com/second'},${'test-secret'},${['audit.completed']},true)`;
  const firstPass = await dispatcher.dispatchEvent('audit.completed', { runId: event }, owner, event, delivered, async result => {
    delivered.add(result.webhookId);
  });
  assert.equal(firstPass.failedDispatches, 1);
  assert.deepEqual([...delivered], [first]);
  const secondPass = await dispatcher.dispatchEvent('audit.completed', { runId: event }, owner, event, delivered, async result => {
    delivered.add(result.webhookId);
  });
  assert.equal(secondPass.failedDispatches, 0);
  assert.equal(secondPass.successfulDispatches, 2);
  assert.equal(calls.filter(id => id === first).length, 1);
  assert.equal(calls.filter(id => id === second).length, 2);
  await sql`INSERT INTO jobs(id,type,status,payload) VALUES (${job},'dispatch_webhooks','running',${sql.json({ userId: owner })}::jsonb)`;
  const persisted = await sql`UPDATE jobs SET payload = jsonb_set(
    jsonb_set(payload, '{webhook_deliveries}', COALESCE(payload->'webhook_deliveries', '{}'::jsonb), true),
    ARRAY['webhook_deliveries', ${first}::text],
    ${sql.json({ status: 200, deliveredAt: new Date().toISOString() })}::jsonb, true)
    WHERE id=${job} RETURNING payload`;
  assert.equal(persisted[0].payload.webhook_deliveries[first].status, 200);
  await sql`DELETE FROM jobs WHERE id=${job}`;
  calls.length = 0;
  failSecondOnce = true;
  expectedDeliveryId = job;
  await sql`INSERT INTO jobs(id,type,status,payload) VALUES (${job},'dispatch_webhooks','pending',${sql.json({ userId: owner, eventType: 'audit.completed', eventData: { runId: event } })}::jsonb)`;
  const failed = await processNextJob();
  assert.equal(failed.jobId, job);
  const [afterFailure] = await sql`SELECT status,payload FROM jobs WHERE id=${job}`;
  assert.equal(afterFailure.status, 'pending');
  assert.ok(afterFailure.payload.webhook_deliveries[first]);
  assert.equal(afterFailure.payload.webhook_deliveries[second], undefined);
  assert.equal(calls.filter(id => id === first).length, 1);
  await sql`UPDATE jobs SET run_after=NOW() WHERE id=${job}`;
  const completed = await processNextJob();
  assert.equal(completed.status, 'completed');
  assert.equal(completed.dispatched, 2);
  const [afterRetry] = await sql`SELECT status,payload FROM jobs WHERE id=${job}`;
  assert.equal(afterRetry.status, 'completed');
  assert.ok(afterRetry.payload.webhook_deliveries[first]);
  assert.ok(afterRetry.payload.webhook_deliveries[second]);
  assert.equal(calls.filter(id => id === first).length, 1);
  assert.equal(calls.filter(id => id === second).length, 2);
  console.log('PASS webhook retry skips delivered subscriber and retains delivery ID');
} finally {
  WebhookDispatcher.prototype.deliverWithRetry = originalDeliver;
  await sql`DELETE FROM jobs WHERE id=${job}`;
  await sql`DELETE FROM webhooks WHERE user_id=${owner} AND id IN (${first},${second})`;
  await sql.end({ timeout: 1 });
} })().catch(error => { console.error(error); process.exitCode = 1; });
