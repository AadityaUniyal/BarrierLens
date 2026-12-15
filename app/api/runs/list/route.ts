import { NextResponse } from 'next/server';
import { sql } from '@/lib/supabase/db';
import { getAuthenticatedContext, unauthorizedResponse } from '@/lib/barrierlens/security/auth-guard';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const authCtx = await getAuthenticatedContext(req);
    if (authCtx instanceof Response) return authCtx;
    if (!authCtx || authCtx.method === 'worker') {
      return unauthorizedResponse('Sign in to view audit history');
    }

    // Support pagination
    const url = new URL(req.url);
    const limit = Math.min(50, Math.max(1, Number(url.searchParams.get('limit')) || 20));
    const offset = Math.max(0, Number(url.searchParams.get('offset')) || 0);

    const userId = authCtx.userId;

    // Scoped query for authenticated user's runs
    const runs = await sql`
      SELECT 
        r.id,
        r.persona,
        r.status,
        r.task_success,
        r.effort_ratio,
        r.started_at,
        r.finished_at,
        r.tier_mix,
        r.target_url,
        r.goal_text,
        r.created_at,
        w.name AS target_name,
        w.environment AS target_environment,
        (SELECT count(*)::int FROM findings f WHERE f.run_id = r.id) AS findings_count
      FROM runs r
      LEFT JOIN flows f ON f.id=r.flow_id
      LEFT JOIN websites w ON w.id=f.site_id AND w.user_id=r.user_id
      WHERE r.user_id = ${userId}
      ORDER BY COALESCE(r.started_at, r.created_at) DESC
      LIMIT ${limit} OFFSET ${offset};
    `;

    const runIds = runs.map((r: any) => r.id);
    const findings = runIds.length > 0 ? await sql`
      SELECT 
        f.id, 
        f.run_id, 
        f.kind, 
        f.trust_tier, 
        f.severity, 
        f.severity_lo,
        f.severity_hi,
        f.wcag, 
        f.evidence, 
        f.certificate,
        f.created_at,
        r_rev.label as status
      FROM findings f
      LEFT JOIN LATERAL (
        SELECT label FROM reviews WHERE finding_id = f.id ORDER BY created_at DESC LIMIT 1
      ) r_rev ON true
      WHERE f.run_id = ANY(${runIds}::uuid[])
      ORDER BY f.created_at DESC
      LIMIT 50;
    ` : [];

    const jobs = await sql`SELECT id, status, created_at, payload->>'targetUrl' AS target_url,
      payload->>'goal' AS goal_text FROM jobs
      WHERE type = 'audit_run' AND payload->>'userId' = ${userId}
      AND status IN ('pending', 'running', 'failed', 'cancelled')
      ORDER BY created_at DESC LIMIT 20`;
    return NextResponse.json({
      jobs,
      authenticated: true,
      runs,
      findings,
      pagination: { limit, offset, count: runs.length }
    });
  } catch {
    return NextResponse.json({
      authenticated: false,
      runs: [],
      findings: [],
      error: 'Audit history is unavailable. Please try again.'
    }, { status: 503 });
  }
}
