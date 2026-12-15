import { NextResponse } from 'next/server';
import { sql } from '@/lib/supabase/db';
import { getAuthenticatedContext, unauthorizedResponse } from '@/lib/barrierlens/security/auth-guard';
export async function POST(req:Request) {
  const caller = await getAuthenticatedContext(req);
  if (caller instanceof Response) return caller;
  if (!caller || caller.method === 'worker') return unauthorizedResponse();
  const {jobId} = await req.json().catch(()=>({}));
  if(typeof jobId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(jobId))
    return NextResponse.json({error:'Valid job ID required'}, {status:400});
  try {
    const rows = await sql.begin(async (tx: any) => {
      const updated = await tx`UPDATE jobs SET status = 'cancelled', updated_at = NOW()
        WHERE id = ${jobId}::uuid AND type='audit_run' AND payload->>'userId' = ${caller.userId}
          AND status IN ('pending','running')
        RETURNING id,payload,attempts`;
      const row = updated[0];
      if (row && typeof row.payload?.runId === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(row.payload.runId))
        await tx`INSERT INTO audit_run_events(job_id,run_id,user_id,attempt,event_type,data)
          VALUES(${jobId},${row.payload.runId},${caller.userId},${row.attempts},'cancelled','{}'::jsonb)`;
      return updated;
    });
    if(!rows.length) return NextResponse.json({error:'This job is complete or unavailable.'}, {status:409});
    return NextResponse.json({status:'cancelled'});
  } catch {return NextResponse.json({error:'Cancellation unavailable'}, {status:503});}
}
