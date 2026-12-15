import {sql} from '../lib/supabase/db';
import {processNextJob,recoverStaleJobs} from '../lib/barrierlens/worker/job-runner';
import {randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';
(async()=>{const owner=`recovery-${randomUUID()}`, runId=randomUUID(), retryRunId=randomUUID(); let jobId='',finalJobId='',retryJobId='',failedJobId='';
try {
 const [job]=await sql`INSERT INTO jobs(type,payload,status,run_after,locked_at,attempts)
 VALUES('audit_run',${sql.json({userId:owner,runId,targetUrl:'https://example.com',goal:'Recovery test'})},'running',NOW(),NOW()-INTERVAL '6 minutes',1) RETURNING id`;jobId=job.id;
 await sql`INSERT INTO runs(id,user_id,persona,status,budget,tier_mix,target_url,goal_text,payload)
 VALUES(${runId},${owner},'keyboard','completed','{}'::jsonb,'{}'::jsonb,'https://example.com','Recovery test',${sql.json({id:runId,steps:[],findings:[]})}) RETURNING id`;
 await recoverStaleJobs();
 const [saved]=await sql`SELECT status,attempts,payload FROM jobs WHERE id=${jobId}`;assert.equal(saved.status,'completed');assert.equal(saved.attempts,1);assert.equal(saved.payload.result_id,runId);
 const recoveredEvents=await sql`SELECT event_type FROM audit_run_events WHERE job_id=${jobId}`;
 assert.deepEqual(recoveredEvents.map((event:{event_type:string})=>event.event_type),['completed']);
 console.log('PASS stale worker lease recognizes committed run without duplicate execution');
 const [finalJob]=await sql`INSERT INTO jobs(type,payload,status,run_after,locked_at,attempts)
 VALUES('audit_run',${sql.json({userId:owner,runId,targetUrl:'https://example.com'})},'running',NOW(),NOW()-INTERVAL '6 minutes',3) RETURNING id`;
 finalJobId=finalJob.id;
 await recoverStaleJobs();
 const [finalState]=await sql`SELECT status,payload FROM jobs WHERE id=${finalJobId}`;
 assert.equal(finalState.status,'completed');assert.equal(finalState.payload.result_id,runId);
 const [finalEvent]=await sql`SELECT event_type FROM audit_run_events WHERE job_id=${finalJobId}`;
 assert.equal(finalEvent.event_type,'completed');
 console.log('PASS exhausted stale lease preserves already committed evidence');
 const [failedJob]=await sql`INSERT INTO jobs(type,payload,status,run_after,locked_at,attempts)
 VALUES('audit_run',${sql.json({userId:owner,runId:randomUUID(),targetUrl:'https://example.com'})},'running',NOW(),NOW()-INTERVAL '6 minutes',3) RETURNING id`;failedJobId=failedJob.id;
 await recoverStaleJobs();
 const [failed]=await sql`SELECT status FROM jobs WHERE id=${failedJobId}`;
 assert.equal(failed.status,'failed');
 const [failedEvent]=await sql`SELECT event_type FROM audit_run_events WHERE job_id=${failedJobId}`;
 assert.equal(failedEvent.event_type,'failed');
 console.log('PASS exhausted stale lease without evidence fails');
 const [retryJob]=await sql`INSERT INTO jobs(type,payload,status,run_after,locked_at,attempts)
 VALUES('audit_run',${sql.json({userId:owner,runId:retryRunId,targetUrl:'https://example.com',goal:'Reach the example domain heading using keyboard',maxSteps:2})},'running',NOW(),NOW()-INTERVAL '6 minutes',1) RETURNING id`;retryJobId=retryJob.id;
 const retryOutcome=await processNextJob(retryJobId);
 assert.equal(retryOutcome.status,'completed');assert.equal(retryOutcome.runId,retryRunId);
 const [retried]=await sql`SELECT status,attempts,payload FROM jobs WHERE id=${retryJobId}`;
 const [retriedRun]=await sql`SELECT id FROM runs WHERE id=${retryRunId} AND user_id=${owner}`;
 assert.equal(retried.status,'completed');assert.equal(retried.attempts,2);assert.equal(retried.payload.result_id,retryRunId);assert.equal(retriedRun.id,retryRunId);
 const retryEvents=await sql`SELECT event_type FROM audit_run_events WHERE job_id=${retryJobId} ORDER BY seq`;
 assert.equal(retryEvents[0].event_type,'retry');
 assert.equal(retryEvents[1].event_type,'started');
 assert.equal(retryEvents.at(-1).event_type,'completed');
 console.log('PASS stale lease without committed evidence retries and saves a fresh audit');
}finally{await sql`DELETE FROM runs WHERE id IN (${runId},${retryRunId})`.catch(()=>{});if(jobId)await sql`DELETE FROM jobs WHERE id=${jobId}`.catch(()=>{});if(finalJobId)await sql`DELETE FROM jobs WHERE id=${finalJobId}`.catch(()=>{});if(retryJobId)await sql`DELETE FROM jobs WHERE id=${retryJobId}`.catch(()=>{});if(failedJobId)await sql`DELETE FROM jobs WHERE id=${failedJobId}`.catch(()=>{});await sql`DELETE FROM jobs WHERE type='dispatch_webhooks' AND payload->'eventData'->>'runId'=${retryRunId}`.catch(()=>{});await sql.end({timeout:1});}})().catch(e=>{console.error(e);process.exitCode=1});
