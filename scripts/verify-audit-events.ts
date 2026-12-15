import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {enqueueAudit} from '../lib/barrierlens/worker/enqueue';
import {processNextJob} from '../lib/barrierlens/worker/job-runner';
import {sql} from '../lib/supabase/db';

async function main() {
  const runId = randomUUID();
  const userId = `events-${runId}`;
  let jobId: string | undefined;
  try {
    const job = await enqueueAudit(userId, {
      runId, targetUrl: 'https://example.com',
      goal: 'Reach the example domain heading using keyboard', persona: 'keyboard', maxSteps: 2,
    });
    jobId = job.id;
    const outcome = await processNextJob(jobId);
    assert.equal(outcome.status, 'completed');
    assert.equal(outcome.jobId, jobId);
    const events = await sql`SELECT seq,attempt,event_type,data FROM audit_run_events
      WHERE job_id=${jobId} ORDER BY seq`;
    const [saved] = await sql`SELECT payload FROM runs WHERE id=${runId} AND user_id=${userId}`;
    const [state] = await sql`SELECT status,payload FROM jobs WHERE id=${jobId}`;
    assert.equal(state.status, 'completed');
    assert.equal(state.payload.result_id, runId);
    assert.equal(events[0].event_type, 'queued');
    assert.equal(events[0].attempt, 0);
    assert.equal(events[1].event_type, 'started');
    assert.equal(events.at(-1).event_type, 'completed');
    assert.equal(events.filter((item: {event_type: string}) => item.event_type === 'step').length, saved.payload.steps.length);
    assert.equal(events.filter((item: {event_type: string}) => item.event_type === 'finding').length, saved.payload.findings.length);
    assert.ok(events.every((item: {seq: string}, index: number) => index === 0 || BigInt(item.seq) > BigInt(events[index - 1].seq)));
    console.log(`PASS durable audit events: ${events.length} ordered events, ${saved.payload.steps.length} steps, ${saved.payload.findings.length} findings`);
  } finally {
    await sql`DELETE FROM runs WHERE id=${runId}`.catch(() => {});
    await sql`DELETE FROM jobs WHERE type='dispatch_webhooks' AND payload->'eventData'->>'runId'=${runId}`.catch(() => {});
    if (jobId) await sql`DELETE FROM jobs WHERE id=${jobId}`.catch(() => {});
    await sql.end({timeout: 1});
  }
}

main().catch(error => {console.error(error); process.exitCode = 1;});
