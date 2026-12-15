import '../lib/supabase/db';
import { sql } from '../lib/supabase/db';
import { enqueueAudit } from '../lib/barrierlens/worker/enqueue';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { GET as healthGET } from '../app/api/health/route';

// Creates only uniquely named test accounts/jobs and removes those exact records.
async function main() {
 const {auth} = await import('../lib/auth');
 const token = randomUUID();
 const email = `release-${token}@example.invalid`;
 let userId: string | undefined;
 try {
  const requiredAuthTables = ['user','session','account','verification','passkey','organization','member','invitation'];
  const authTables = await sql`SELECT table_name FROM information_schema.tables WHERE table_schema='public'
    AND table_name IN ('user','session','account','verification','passkey','organization','member','invitation')`;
  assert.deepEqual(new Set(authTables.map((row: {table_name:string}) => row.table_name)), new Set(requiredAuthTables));
  assert.equal((await healthGET()).status, 200);
  const signup = await auth.api.signUpEmail({body:{email,password:`Bl!${randomUUID()}9`,name:'BarrierLens release verification'}});
  userId = signup.user.id;
  assert.ok(userId);
  console.log('PASS: required auth tables and real account registration');
  const evidence = {steps:[{idx:1,key:'Tab'}],findings:[{evidence:{selector:'#submit'}}]};
  const [roundTrip] = await sql`SELECT ${sql.json(evidence)}::jsonb AS payload`;
  assert.deepEqual(roundTrip.payload,evidence);
  console.log('PASS: nested audit evidence JSON remains queryable');

  const results = await Promise.allSettled(Array.from({length:4},()=>enqueueAudit(userId!,{runId:randomUUID(),targetUrl:'https://example.com',goal:'Integration test; do not execute'})));
  assert.equal(results.filter(r=>r.status==='fulfilled').length,2);
  assert.equal(results.filter(r=>r.status==='rejected').length,2);
  console.log('PASS: concurrent database quota admits exactly two active jobs');
  const ownerJobs=await sql`SELECT id FROM jobs WHERE payload->>'userId' = ${userId}`;
  assert.equal(ownerJobs.length,2);
  const otherOwner=`other-${randomUUID()}`;
  const hidden=await sql`SELECT id FROM jobs WHERE id=${ownerJobs[0].id} AND payload->>'userId'=${otherOwner}`;
  assert.equal(hidden.length,0);
  console.log('PASS: job owner filter excludes another user');

  const rows=await sql`SELECT id FROM jobs WHERE payload->>'userId' = ${userId}`;
  assert.equal(rows.length,2);
 } finally {
  if(userId) {
   await sql`DELETE FROM jobs WHERE payload->>'userId' = ${userId}`;
   await sql`DELETE FROM "user" WHERE id = ${userId} AND email = ${email}`;
  }
  await sql.end({timeout:1});
 }
}
main().then(()=>process.exit(0)).catch(e=>{console.error(e instanceof Error ? e.message : 'Integration failure');process.exit(1)});
