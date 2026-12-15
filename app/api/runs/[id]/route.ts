import { getAuthenticatedContext, unauthorizedResponse } from '@/lib/barrierlens/security/auth-guard';
import { NextResponse } from 'next/server';
import { sql } from '@/lib/supabase/db';

export const dynamic = 'force-dynamic';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const authCtx = await getAuthenticatedContext(_req);
  if (authCtx instanceof Response) return authCtx;
  if (!authCtx || authCtx.method === 'worker') return unauthorizedResponse();
  const { id } = await params;
  if (!id || !UUID_RE.test(id)) {
    return NextResponse.json({ error: 'Invalid run id' }, { status: 400 });
  }

  try {
    const rows = await sql`
      SELECT id, persona, status, task_success, effort_ratio, started_at, finished_at,
             tier_mix, target_url, goal_text, payload
      FROM runs
      WHERE id = ${id} AND user_id = ${authCtx.userId}
      LIMIT 1;
    `;
    const row = rows[0];
    if (!row) {
      return NextResponse.json({ error: 'Run not found' }, { status: 404 });
    }

    const payload = row.payload && typeof row.payload === 'object' ? row.payload : null;
    return NextResponse.json({
      id: row.id,
      persona: row.persona,
      status: row.status,
      taskSuccess: row.task_success,
      effortRatio: row.effort_ratio,
      startedAt: row.started_at,
      finishedAt: row.finished_at,
      targetUrl: row.target_url,
      goal: row.goal_text,
      audit: payload,
    });
  } catch {
    return NextResponse.json({ error: 'Run lookup unavailable' }, { status: 503 });
  }
}
