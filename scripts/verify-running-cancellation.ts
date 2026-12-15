import {sql} from '../lib/supabase/db';
import {processNextJob} from '../lib/barrierlens/worker/job-runner';
import {randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';
(async()=>{const owner=`cancel-${randomUUID()}`,runId=randomUUID();let jobId='';try{
 const [job]=await sql`INSERT INTO jobs(type,payload,status,run_after) VALUES('audit_run',${sql.json({userId:owner,runId,targetUrl:'https://example.com',goal:'Cancel verification',maxSteps:8})},'pending',NOW()) RETURNING id`;jobId=job.id;
 const work=processNextJob(jobId);
 for(let i=0;i<80;i++){const [row]=await sql`SELECT status FROM jobs WHERE id=${jobId}`;if(row.status==='running')break;await new Promise(r=>setTimeout(r,100));}
 const [cancelled]=await sql`UPDATE jobs SET status='cancelled' WHERE id=${jobId} AND status='running' RETURNING id`;
 assert.ok(cancelled,'worker never claimed test job');
 await work;
 const [status]=await sql`SELECT status FROM jobs WHERE id=${jobId}`;
 const saved=await sql`SELECT id FROM runs WHERE id=${runId}`;
 assert.equal(status.status,'cancelled');assert.equal(saved.length,0);
 console.log('PASS running audit cancellation leaves no saved run');
}finally{await sql`DELETE FROM runs WHERE id=${runId}`.catch(()=>{});if(jobId)await sql`DELETE FROM jobs WHERE id=${jobId}`.catch(()=>{});await sql.end({timeout:1});}})().catch(e=>{console.error(e);process.exitCode=1});
