import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { sql } from '../lib/supabase/db';
import { GET, POST } from '../app/api/findings/triage/route';
import { GET as auditGET } from '../app/api/audit/[id]/route';
import { GET as statusGET } from '../app/api/audit/status/[id]/route';

async function main() {
  const runId = randomUUID();
  const findingId = randomUUID();
  const owner = `review-owner-${randomUUID()}`;
  const outsider = `review-outsider-${randomUUID()}`;
  const keys = [randomUUID(), randomUUID(), randomUUID()];
  const tokens = [`bl_live_${randomUUID()}`, `bl_live_${randomUUID()}`, `bl_live_${randomUUID()}`];
  try {
    await sql`INSERT INTO runs(id,user_id,target_url,goal_text,persona,status,payload)
      VALUES(${runId},${owner},'https://example.com','Disposable review test','keyboard','completed','{}'::jsonb)`;
    await sql`INSERT INTO findings(id,run_id,kind,trust_tier,severity,evidence)
      VALUES(${findingId},${runId},'missing_accessible_name','verified',0.7,'{}'::jsonb)`;
    for (let i = 0; i < 3; i++) {
      const digest = createHash('sha256').update(tokens[i]).digest('hex');
      await sql`INSERT INTO api_keys(id,user_id,name,key_hash,prefix,scopes)
        VALUES(${keys[i]},${i === 1 ? outsider : owner},'Disposable review test',${digest},${tokens[i].slice(0, 12)},${i === 2 ? ['audits:read'] : ['audits:read','audits:write']})`;
    }
    const post = (token: string, label: string) => POST(new Request('http://localhost/api/findings/triage', {
      method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ findingId, label }),
    }));
    const get = (token: string) => GET(new Request(`http://localhost/api/findings/triage?findingId=${findingId}`, {
      headers: { authorization: `Bearer ${token}` },
    }));
    const deniedWrite = await post(tokens[1], 'rejected');
    assert.equal(deniedWrite.status, 404);
    const deniedRead = await get(tokens[1]);
    assert.equal(deniedRead.status, 404);
    const readOnlyWrite = await post(tokens[2], 'accepted');
    assert.equal(readOnlyWrite.status, 401);
    const created = await post(tokens[0], 'needs_review');
    assert.equal(created.status, 200, await created.text());
    const listed = await get(tokens[0]);
    assert.equal(listed.status, 200);
    assert.equal((await get(tokens[2])).status, 200);
    const body = await listed.json();
    assert.deepEqual(body.reviews.map((row: {label:string}) => row.label), ['needs_review']);
    const rows = await sql`SELECT reviewer_id,label FROM reviews WHERE finding_id=${findingId}`;
    assert.equal(rows.length, 1);
    assert.equal(rows[0].reviewer_id, owner);
    const auditRequest = (token: string) => new Request(`http://localhost/api/audit/${runId}`, {
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal((await auditGET(auditRequest(tokens[0]), {params:Promise.resolve({id:runId})})).status, 409);
    assert.equal((await auditGET(auditRequest(tokens[1]), {params:Promise.resolve({id:runId})})).status, 404);
    await sql`UPDATE runs SET status='failed' WHERE id=${runId} AND user_id=${owner}`;
    const failed = await statusGET(auditRequest(tokens[0]), {params:Promise.resolve({id:runId})});
    assert.equal((await failed.json()).status, 'failed');
    await sql`UPDATE runs SET status='completed',payload=${sql.json({id:runId,steps:[],findings:[]})} WHERE id=${runId} AND user_id=${owner}`;
    const complete = await auditGET(auditRequest(tokens[0]), {params:Promise.resolve({id:runId})});
    assert.equal(complete.status, 200);
    assert.equal((await complete.json()).run.id, runId);
    console.log('PASS: owned review persists; another owner is isolated; read-only key cannot write');
    console.log('PASS: incomplete evidence is not fabricated; failed run status persists; complete payload reloads');
  } finally {
    await sql`DELETE FROM api_keys WHERE id IN (${keys[0]},${keys[1]},${keys[2]})`.catch(() => {});
    await sql`DELETE FROM runs WHERE id=${runId} AND user_id=${owner}`.catch(() => {});
    await sql.end({ timeout: 1 });
  }
}

main().catch((error) => { console.error(error instanceof Error ? error.message : 'Review verification failed'); process.exitCode = 1; });
