import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {AuditorCore} from '../lib/barrierlens/agent/auditor-core';
import {sql} from '../lib/supabase/db';

async function main() {
  const runId = randomUUID();
  try {
    const run = await new AuditorCore().runAudit(
      'https://example.com',
      'Reach the example domain heading using keyboard',
      'keyboard',
      2,
      undefined,
      {runId, persist: false},
    );
    assert.equal(run.id, runId);
    const [counts] = await sql`
      SELECT
        (SELECT COUNT(*)::int FROM runs WHERE id=${runId}) AS runs,
        (SELECT COUNT(*)::int FROM audit_trajectories WHERE run_id=${runId}) AS trajectories
    `;
    assert.equal(counts.runs, 0);
    assert.equal(counts.trajectories, 0);
    console.log('PASS local audit returned evidence without ownerless run or trajectory rows');
  } finally {
    await sql`DELETE FROM runs WHERE id=${runId}`.catch(() => {});
    await sql.end({timeout: 1});
  }
}

main().catch(error => {console.error(error); process.exitCode = 1;});
