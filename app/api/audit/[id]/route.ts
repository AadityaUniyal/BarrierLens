import { getAuthenticatedContext, unauthorizedResponse } from '@/lib/barrierlens/security/auth-guard';
import { NextResponse } from 'next/server';
import { sql } from '@/lib/supabase/db';

export const dynamic = 'force-dynamic';

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const caller = await getAuthenticatedContext(req);
  if (caller instanceof Response) return caller;
  if (!caller || caller.method === 'worker') return unauthorizedResponse();
  const { id } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id || ''))
    return NextResponse.json({ error: 'Valid audit ID required' }, { status: 400 });

  try {
    const runs = await sql`SELECT id,status,payload FROM runs WHERE id=${id} AND user_id=${caller.userId} LIMIT 1`;
    if (runs.length) {
      const payload = runs[0].payload;
      if (payload && typeof payload === 'object' && payload.id === id &&
          Array.isArray(payload.steps) && Array.isArray(payload.findings))
        return NextResponse.json({ run: { ...payload, status: runs[0].status }, source: 'persisted_audit' });
      return NextResponse.json({ error: 'This run has no complete saved evidence.' }, { status: 409 });
    }

    const jobs = await sql`SELECT id,status,attempts,payload FROM jobs
      WHERE id=${id} AND type='audit_run' AND payload->>'userId'=${caller.userId} LIMIT 1`;
    if (jobs.length) {
      const job = jobs[0];
      return NextResponse.json({ job: {
        id: job.id,
        status: job.status,
        attempts: job.attempts,
        runId: job.payload?.result_id || job.payload?.runId || null,
      } });
    }
    return NextResponse.json({ error: 'Audit not found' }, { status: 404 });
  } catch {
    return NextResponse.json({ error: 'Audit is temporarily unavailable' }, { status: 503 });
  }
}
