import {NextResponse} from 'next/server';
import {sql} from '@/lib/supabase/db';
import {getAuthenticatedContext, unauthorizedResponse} from '@/lib/barrierlens/security/auth-guard';

export const dynamic = 'force-dynamic';

export async function GET(req: Request, {params}: {params: Promise<{id: string}>}) {
  const caller = await getAuthenticatedContext(req);
  if (caller instanceof Response) return caller;
  if (!caller || caller.method === 'worker') return unauthorizedResponse();
  const {id} = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id || ''))
    return NextResponse.json({error: 'Valid job ID required'}, {status: 400});
  const rawCursor = new URL(req.url).searchParams.get('after') || '0';
  if (!/^\d{1,18}$/.test(rawCursor))
    return NextResponse.json({error: 'Invalid event cursor'}, {status: 400});

  try {
    const jobs = await sql`SELECT id FROM jobs
      WHERE id=${id} AND type='audit_run' AND payload->>'userId'=${caller.userId} LIMIT 1`;
    if (!jobs.length) return NextResponse.json({error: 'Job not found'}, {status: 404});
    const rows = await sql`SELECT seq,run_id,attempt,event_type,data,created_at
      FROM audit_run_events WHERE job_id=${id} AND user_id=${caller.userId} AND seq>${rawCursor}::bigint
      ORDER BY seq ASC LIMIT 101`;
    const events = rows.slice(0, 100).map((row: any) => ({
      seq: String(row.seq),
      runId: row.run_id,
      attempt: row.attempt,
      type: row.event_type,
      data: row.data,
      createdAt: row.created_at,
    }));
    return NextResponse.json({
      events,
      nextCursor: events.at(-1)?.seq || rawCursor,
      hasMore: rows.length > 100,
    }, {headers: {'Cache-Control': 'private, no-store'}});
  } catch {
    return NextResponse.json({error: 'Audit events unavailable'}, {status: 503});
  }
}
