import { sql } from '@/lib/supabase/db';
import { RateLimitError } from '@/lib/barrierlens/security/rate-limit';
/** Reservation and insertion share one transaction across web instances. */
export async function enqueueAudit(userId: string, payload: Record<string, unknown>) {
  return sql.begin(async (tx: any) => {
    await tx`SELECT pg_advisory_xact_lock(hashtextextended(${`audit-quota:${userId}`}, 0))`;
    const [usage] = await tx`SELECT
      count(*) FILTER (WHERE created_at > NOW() - INTERVAL '1 hour')::int AS hourly,
      count(*) FILTER (WHERE status IN ('pending', 'running'))::int AS active
      FROM jobs WHERE type = 'audit_run' AND payload->>'userId' = ${userId}`;
    const hourly = Number(process.env.AUDITS_PER_USER_PER_HOUR || 20);
    const active = Number(process.env.AUDITS_PER_USER_ACTIVE || 2);
    if (!Number.isInteger(hourly) || hourly < 1 || !Number.isInteger(active) || active < 1)
      throw new Error('Invalid audit quota configuration');
    if (Number(usage.hourly) >= hourly || Number(usage.active) >= active)
      throw new RateLimitError('Your audit limit has been reached. Wait for an active audit to finish or try again later.', 60);
    let flowId: string | undefined;
    if (typeof payload.websiteId === 'string') {
      const site = await tx`SELECT id,origin FROM websites WHERE id=${payload.websiteId} AND user_id=${userId} LIMIT 1`;
      if (!site.length || new URL(String(payload.targetUrl)).origin !== site[0].origin)
        throw new Error('Selected saved target is unavailable or does not match the audit URL');
      const goal = String(payload.goal);
      await tx`SELECT pg_advisory_xact_lock(hashtextextended(${`flow:${userId}:${payload.websiteId}:${goal}`},0))`;
      const existing = await tx`SELECT f.id FROM flows f JOIN websites w ON w.id=f.site_id
        WHERE f.site_id=${payload.websiteId} AND f.goal_text=${goal} AND w.user_id=${userId} LIMIT 1`;
      if (existing.length) flowId = existing[0].id;
      else {
        const [created] = await tx`INSERT INTO flows(site_id,goal_text,persona_set)
          VALUES(${payload.websiteId},${goal},${['keyboard']}) RETURNING id`;
        flowId = created.id;
      }
    }
    const [job] = await tx`INSERT INTO jobs (type, payload, status, run_after)
      VALUES ('audit_run', ${sql.json({...payload, userId, flowId})}, 'pending', NOW())
      RETURNING id, status, created_at`;
    await tx`INSERT INTO audit_run_events(job_id,run_id,user_id,attempt,event_type,data)
      VALUES(${job.id},${String(payload.runId)},${userId},0,'queued',
        ${sql.json({targetUrl: payload.targetUrl, goal: payload.goal})}::jsonb)`;
    return job;
  });
}
