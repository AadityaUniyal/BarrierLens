import { getAuthenticatedContext, unauthorizedResponse } from '@/lib/barrierlens/security/auth-guard';
import { NextResponse } from 'next/server';
import { sql } from '@/lib/supabase/db';
import { currentAttemptProgress } from '@/lib/barrierlens/worker/progress';

export const dynamic = 'force-dynamic';

const DEFAULT_JOB_ERROR = 'The worker could not complete this audit. Review the target and try again.';

function sanitizeJobError(raw: unknown): string {
  if (typeof raw !== 'string' || !raw.trim()) {
    return DEFAULT_JOB_ERROR;
  }

  // Strip stack traces, connection strings, URLs, and OS file paths before classification
  const stripped = raw
    .split(/\r?\n/)[0]
    .replace(/\bat\s+[^\n]+/gi, '')
    .replace(/postgres(?:ql)?:\/\/\S+/gi, '[redacted-dsn]')
    .replace(/(?:https?|wss?|file):\/\/\S+/gi, '[redacted-url]')
    .replace(/(?:[a-zA-Z]:\\|\/(?:home|opt|var|usr|tmp|app|etc|Users|srv)\/)[^\s:;,)'"]+/g, '[redacted-path]')
    .trim();

  if (!stripped) return DEFAULT_JOB_ERROR;

  if (/cancel|cancelled|canceled|lease expired/i.test(stripped)) {
    return 'This audit was cancelled before completion.';
  }
  // Raised before any detector runs (lib/barrierlens/agent/target-errors.ts): nothing was audited.
  if (/automated-traffic check/i.test(stripped)) {
    return 'The site served an automated-traffic check (for example a Cloudflare challenge) instead of the page, so nothing was audited. Audit a page you control, or ask the site owner to allow the audit browser.';
  }
  if (/rate-limited the audit browser/i.test(stripped)) {
    return 'The site rate-limited the audit browser (HTTP 429), so nothing was audited. Try again later.';
  }
  if (/refused the audit browser/i.test(stripped)) {
    return 'The site refused the audit browser (HTTP 403), so nothing was audited.';
  }
  if (/timed?\s*out|timeout|ETIMEDOUT|time limit/i.test(stripped)) {
    return 'The target page took too long to respond. Try again or test a faster entry page.';
  }
  if (/postgres|database|sql|pgbouncer|supabase|persist|relation\s+.+\s+does not exist/i.test(stripped)) {
    return 'The audit ran into a temporary storage issue while saving results. Please try again.';
  }
  if (/target_policy|private|loopback|public url|redirect|ERR_NAME_NOT_RESOLVED|ENOTFOUND|ECONNREFUSED|ECONNRESET|ERR_CONNECTION|net::ERR|navigation|page\.goto|goto|unreachable|http\s*(?:error|status)?\s*[45]\d\d/i.test(stripped)) {
    return 'The target URL could not be reached safely or failed to load.';
  }
  if (/playwright|chromium|browser|target closed|page crashed/i.test(stripped)) {
    return 'The headless browser encountered an unexpected interruption while inspecting the page.';
  }

  return DEFAULT_JOB_ERROR;
}

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const authCtx = await getAuthenticatedContext(_req);
  if (authCtx instanceof Response) return authCtx;
  if (!authCtx || authCtx.method === 'worker') return unauthorizedResponse();
  const { id } = await params;
  if (!id) {
    return NextResponse.json({ error: 'Job ID required' }, { status: 400 });
  }

  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);

  try {
    // 1. Check Job Status if valid UUID
    const jobs = isUuid ? await sql`
      SELECT id, type, payload, status, locked_at, attempts
      FROM jobs
      WHERE id = ${id} AND payload->>'userId' = ${authCtx.userId}
      LIMIT 1;
    ` : [];

    if (jobs.length === 0) {
      // Check if `id` was a run ID instead
      const runs = isUuid ? await sql`
        SELECT id, persona, status, task_success, effort_ratio, started_at, finished_at, tier_mix, payload
        FROM runs
        WHERE id = ${id} AND user_id = ${authCtx.userId}
        LIMIT 1;
      ` : [];
      if (runs.length > 0) {
        return NextResponse.json({
          status: runs[0].status,
          run: runs[0],
        });
      }
      return NextResponse.json({ error: 'Job not found' }, { status: 404 });
    }

    const job = jobs[0];
    const payload = job.payload && typeof job.payload === 'object' ? job.payload : {};
    const runId = payload.result_id || payload.runId;
    const [eventCounts] = job.type === 'audit_run' ? await sql`
      SELECT COUNT(*) FILTER (WHERE event_type='step')::int AS steps,
             COUNT(*) FILTER (WHERE event_type='finding')::int AS findings
      FROM audit_run_events WHERE job_id=${job.id} AND user_id=${authCtx.userId}
        AND attempt=${job.attempts}` : [{steps: 0, findings: 0}];

    // 2. If running or completed, fetch latest steps & findings
    let steps: any[] = [];
    let findings: any[] = [];
    let runDetails: any = null;

    if (typeof runId === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(runId)) {
      const runs = await sql`
        SELECT id, persona, status, task_success, effort_ratio, started_at, finished_at, tier_mix, payload
        FROM runs
        WHERE id = ${runId} AND user_id = ${authCtx.userId}
        LIMIT 1;
      `;
      if (runs.length > 0) {
        runDetails = runs[0];
      }

      if (runDetails) {
        steps = await sql`
          SELECT idx, action, tier, latency_ms, ok
          FROM steps
          WHERE run_id = ${runId}
          ORDER BY idx ASC;
        `;

        findings = await sql`
          SELECT id, kind, trust_tier, wcag, severity, evidence, certificate
          FROM findings
          WHERE run_id = ${runId}
          ORDER BY created_at ASC;
        `;
      }
    }

    return NextResponse.json({
      jobId: job.id,
      status: job.status,
      attempts: job.attempts,
      errorMessage: job.status === 'failed' ? sanitizeJobError(payload.error) : undefined,
      progress: currentAttemptProgress(payload, job.attempts),
      progressCounts: {steps: eventCounts.steps, findings: eventCounts.findings},
      targetUrl: job.type === 'audit_run' ? payload.targetUrl : undefined,
      goal: job.type === 'audit_run' ? payload.goal : undefined,
      websiteId: job.type === 'audit_run' ? payload.websiteId : undefined,
      runId,
      run: runDetails,
      stepsCount: steps.length,
      steps,
      findingsCount: findings.length,
      findings,
    });
  } catch {
    return NextResponse.json({ error: 'Status query unavailable' }, { status: 503 });
  }
}
