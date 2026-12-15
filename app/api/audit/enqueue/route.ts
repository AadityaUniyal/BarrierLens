import { getAuthenticatedContext, unauthorizedResponse } from '@/lib/barrierlens/security/auth-guard';
import { NextResponse } from 'next/server';
import { enqueueAudit } from '@/lib/barrierlens/worker/enqueue';
import { sql } from '@/lib/supabase/db';
import {
  assertGoal,
  clampPublicMaxSteps,
  requestOriginFrom,
  resolvePublicTargetUrl,
} from '@/lib/barrierlens/security/target-policy';
import { publicErrorResponse } from '@/lib/barrierlens/security/public-audit';
import { PersonaType } from '@/lib/barrierlens/types';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const authCtx = await getAuthenticatedContext(req);
  if (authCtx instanceof Response) return authCtx;
  if (!authCtx || authCtx.method === 'worker') return unauthorizedResponse();
  try {

    const body = await req.json().catch(() => ({}));
    const origin = requestOriginFrom(req);
    const targetUrl = await resolvePublicTargetUrl(body.targetUrl, origin);
    const goal = assertGoal(body.goal);
    let websiteId: string | undefined;
    if (body.websiteId !== undefined) {
      if (typeof body.websiteId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(body.websiteId))
        return NextResponse.json({ error: 'Valid saved target ID required' }, { status: 400 });
      const sites = await sql`SELECT origin FROM websites WHERE id=${body.websiteId} AND user_id=${authCtx.userId} LIMIT 1`;
      if (!sites.length) return NextResponse.json({ error: 'Saved target not found' }, { status: 404 });
      if (new URL(targetUrl).origin !== sites[0].origin)
        return NextResponse.json({ error: 'Audit URL must use the selected target origin' }, { status: 400 });
      websiteId = body.websiteId;
    }
    const persona: PersonaType = body.persona || 'keyboard';
    const maxSteps = clampPublicMaxSteps(body.maxSteps);

    const runId = crypto.randomUUID();

    if (persona !== 'keyboard') return NextResponse.json({ error: 'Only keyboard audits are currently supported' }, { status: 400 });
    if (body.sessionHeaders || body.sessionCookies) return NextResponse.json({ error: 'Authenticated target sessions are not supported yet' }, { status: 400 });
    const job = await enqueueAudit(authCtx.userId, { targetUrl, goal, persona, maxSteps, runId, websiteId });

    return NextResponse.json({
      jobId: job.id,
      runId,
      status: 'pending',
      targetUrl,
      goal,
      persona,
      maxSteps,
      websiteId: websiteId || null,
      pollUrl: `/api/audit/status/${job.id}`,
    });
  } catch (err: any) {
    const mapped = publicErrorResponse(err);
    return NextResponse.json(mapped.body, {
      status: mapped.status,
      headers: mapped.status === 429 ? { 'Retry-After': String((mapped.body.retryAfterSec as number) || 60) } : undefined,
    });
  }
}
