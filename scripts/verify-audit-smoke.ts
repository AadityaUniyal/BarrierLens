import { AuditorCore } from '../lib/barrierlens/agent/auditor-core';
import { sql } from '../lib/supabase/db';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
(async()=>{
 const id=randomUUID(); const owner=`smoke-${id}`;
 try {
  const run=await new AuditorCore().runAudit('https://example.com','Reach the example domain heading using keyboard','keyboard',2,undefined,{runId:id,userId:owner});
  const [saved]=await sql`SELECT user_id,payload FROM runs WHERE id=${id}`;
  const steps=await sql`SELECT idx,action FROM steps WHERE run_id=${id}`;
  const findings=await sql`SELECT id,evidence FROM findings WHERE run_id=${id}`;
  assert.equal(saved.user_id,owner); assert.equal(saved.payload.id,run.id);
  assert.equal(run.effortRatio,null); assert.equal(saved.payload.effortRatio,null);
  assert.equal(saved.payload.steps.length,steps.length); assert.equal(saved.payload.findings.length,findings.length);
  console.log(JSON.stringify({status:'PASS',runId:id,steps:steps.length,findings:findings.length,firstFinding:run.findings[0]?.title,firstEvidence:findings[0]?.evidence}));
 }catch(e){console.error('AUDIT_SMOKE_ERROR',e instanceof Error?e.message:e);process.exitCode=1;}
 finally{await sql`DELETE FROM runs WHERE id=${id}`.catch(()=>{});await sql.end({timeout:1});}
})();
