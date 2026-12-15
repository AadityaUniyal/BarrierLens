import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {AuditorCore} from '../lib/barrierlens/agent/auditor-core';
import {sql} from '../lib/supabase/db';

async function main() {
  const runId = randomUUID();
  const owner = `rollback-${runId}`;
  let jobId: string | undefined;

  try {
    const [job] = await sql`
      INSERT INTO jobs(type, payload, status, attempts, run_after)
      VALUES('audit_run', ${sql.json({userId: owner, runId})}, 'running', 1, NOW())
      RETURNING id
    `;
    jobId = job.id;
    const leaseId: string = job.id;
    let reachedTransaction = false;

    await assert.rejects(
      new AuditorCore().runAudit(
        'https://example.com',
        'Reach the example domain heading using keyboard',
        'keyboard',
        2,
        undefined,
        {
          runId,
          userId: owner,
          jobLease: {id: leaseId, attempt: 1},
          afterRunInsert: async () => {
            reachedTransaction = true;
            throw new Error('Intentional evidence transaction failure');
          },
        },
      ),
      /Audit evidence could not be saved/,
    );

    assert.equal(reachedTransaction, true, 'audit never reached the transaction checkpoint');
    const [counts] = await sql`
      SELECT
        (SELECT COUNT(*)::int FROM runs WHERE id = ${runId}) AS runs,
        (SELECT COUNT(*)::int FROM findings WHERE run_id = ${runId}) AS findings,
        (SELECT COUNT(*)::int FROM steps WHERE run_id = ${runId}) AS steps,
        (SELECT COUNT(*)::int FROM jobs WHERE type = 'dispatch_webhooks' AND payload->'eventData'->>'runId' = ${runId}) AS events
    `;
    assert.deepEqual({...counts}, {runs: 0, findings: 0, steps: 0, events: 0});
    const [lease] = await sql`SELECT status, payload FROM jobs WHERE id = ${jobId}`;
    assert.equal(lease.status, 'running');
    assert.equal(lease.payload.result_id, undefined);
    console.log('PASS audit evidence, completion event, and job update roll back together');
  } finally {
    await sql`DELETE FROM runs WHERE id = ${runId}`.catch(() => {});
    if (jobId) await sql`DELETE FROM jobs WHERE id = ${jobId}`.catch(() => {});
    await sql.end({timeout: 1});
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
