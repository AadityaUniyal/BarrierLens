import { sql } from "@/lib/supabase/db";
import { AuditorCore } from "@/lib/barrierlens/agent/auditor-core";
import { currentAttemptProgress } from "@/lib/barrierlens/worker/progress";
import {
  WebhookDispatcher,
  WebhookEventType,
} from "@/lib/barrierlens/integrations/webhook-dispatcher";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function jobOutcome(
  body: Record<string, unknown>,
  _options?: { status: number },
) {
  return body;
}

/**
 * Worker Tick Processor
 * Atomically claims and executes one pending job from the Postgres queue.
 * Recovers stale locks (>5m) and retries transient failures up to 3 attempts.
 */
export async function recoverStaleJobs() {
  await sql.begin(async (tx: any) => {
    const record = async (job: any, eventType: 'completed' | 'retry' | 'failed') => {
      const runId = job.payload?.runId;
      const userId = job.payload?.userId;
      if (job.type !== 'audit_run' || typeof runId !== 'string' ||
          !UUID_RE.test(runId) || typeof userId !== 'string' || !userId) return;
      await tx`INSERT INTO audit_run_events(job_id,run_id,user_id,attempt,event_type,data)
        SELECT ${job.id},${runId},${userId},${job.attempts},${eventType},
          ${sql.json({recovered: true})}::jsonb
        WHERE ${eventType} <> 'completed' OR NOT EXISTS (
          SELECT 1 FROM audit_run_events WHERE job_id=${job.id} AND event_type='completed')`;
    };
    const completed = await tx`UPDATE jobs j SET status='completed', locked_at=NULL,
      payload=jsonb_set(j.payload,'{result_id}',to_jsonb(j.payload->>'runId'))
      WHERE j.status='running' AND j.locked_at < NOW()-INTERVAL '5 minutes'
        AND j.type='audit_run' AND EXISTS (
          SELECT 1 FROM runs r WHERE r.id::text=j.payload->>'runId'
            AND r.user_id=j.payload->>'userId' AND r.status='completed')
      RETURNING j.id,j.type,j.payload,j.attempts`;
    for (const job of completed) await record(job, 'completed');
    const retried = await tx`UPDATE jobs SET status='pending', locked_at=NULL, run_after=NOW()
      WHERE status='running' AND locked_at < NOW()-INTERVAL '5 minutes' AND attempts<3
      RETURNING id,type,payload,attempts`;
    for (const job of retried) await record(job, 'retry');
    const failed = await tx`UPDATE jobs SET status='failed', locked_at=NULL
      WHERE status='running' AND locked_at < NOW()-INTERVAL '5 minutes' AND attempts>=3
      RETURNING id,type,payload,attempts`;
    for (const job of failed) await record(job, 'failed');
  });
}

export async function processNextJob(onlyJobId?: string) {
  let currentJobId: string | null = null;
  let currentJobType: string | null = null;
  let currentAttempt = 0;
  let heartbeat: ReturnType<typeof setInterval> | undefined;
  let progressWrites: Promise<unknown> = Promise.resolve();
  let progressError: Error | null = null;
  try {
    // 0. Recover stale running jobs before claiming the next job.
    await recoverStaleJobs();

    // 1. Claim next pending job atomically
    const claimed = await sql`
      UPDATE jobs
      SET status = 'running', locked_at = NOW(), attempts = attempts + 1
      WHERE id = (
        SELECT id FROM jobs
        WHERE status = 'pending' AND run_after <= NOW() AND type IN ('audit_run','dispatch_webhooks') AND payload ? 'userId'
          AND (${onlyJobId ?? null}::uuid IS NULL OR id=${onlyJobId ?? null}::uuid)
        ORDER BY run_after ASC
        LIMIT 1
        FOR UPDATE SKIP LOCKED
      )
      RETURNING id, type, payload, attempts;
    `;

    if (claimed.length === 0) {
      return jobOutcome({
        status: "idle",
        message: "No pending jobs in queue",
      });
    }

    const job = claimed[0];
    currentJobId = job.id;
    currentJobType = job.type;
    currentAttempt = job.attempts;
    heartbeat = setInterval(() => {
      void sql`UPDATE jobs SET locked_at = NOW() WHERE id = ${job.id} AND status = 'running' AND attempts = ${job.attempts}`.catch(
        (error: Error) =>
          console.error("[Worker] Lease renewal failed:", error.message),
      );
    }, 30_000);
    console.log(`[Worker API] Claimed Job #${job.id} (Type: ${job.type})`);

    if (job.type === "audit_run") {
      const payload =
        job.payload && typeof job.payload === "object" ? job.payload : {};
      const {
        targetUrl,
        goal,
        persona,
        maxSteps,
        sessionHeaders,
        sessionCookies,
        userId,
        runId,
        flowId,
        websiteId,
      } = payload;
      if (!userId) throw new Error("Audit job has no owner");

      // A crash after evidence commit must not execute the target journey again.
      const saved =
        await sql`SELECT id FROM runs WHERE id = ${runId} AND user_id = ${userId} AND status = 'completed' LIMIT 1`;
      if (saved.length) {
        await sql.begin(async (tx: any) => {
          const updated = await tx`UPDATE jobs SET status = 'completed', locked_at = NULL,
            payload = jsonb_set(payload, '{result_id}', to_jsonb(${runId}::text))
            WHERE id = ${job.id} AND status = 'running' AND attempts = ${job.attempts}
            RETURNING id`;
          if (!updated.length) throw new Error('Audit worker lease expired during recovery');
          await tx`INSERT INTO audit_run_events(job_id,run_id,user_id,attempt,event_type,data)
            SELECT ${job.id},${runId},${userId},${job.attempts},'completed',
              ${sql.json({recovered: true})}::jsonb
            WHERE NOT EXISTS (SELECT 1 FROM audit_run_events
              WHERE job_id=${job.id} AND event_type='completed')`;
        });
        return jobOutcome({
          status: "completed",
          jobId: job.id,
          runId,
          recovered: true,
        });
      }

      await sql`INSERT INTO audit_run_events(job_id,run_id,user_id,attempt,event_type,data)
        VALUES(${job.id},${runId},${userId},${job.attempts},'started','{}'::jsonb)`;

      const auditor = new AuditorCore();
      const priorProgress = currentAttemptProgress(payload, job.attempts);
      let recordedSteps = priorProgress.filter((item: { type?: string }) => item.type === 'step').length;
      let recordedFindings = priorProgress.filter((item: { type?: string }) => item.type === 'finding').length;
      const result = await auditor.runAudit(
        targetUrl,
        goal,
        persona || "keyboard",
        maxSteps || 12,
        (event) => {
          if (event.type === 'status' && event.data?.stage === 'persisting')
            return progressWrites.then(() => { if (progressError) throw progressError; });
          if (progressError) return;
          if (event.type !== 'step' && event.type !== 'finding') return;
          const keepPreview = event.type === 'step' ? recordedSteps++ < 20 : recordedFindings++ < 80;
          const item = event.type === 'step'
            ? { type: 'step', attempt: job.attempts, idx: Number(event.data?.idx), action: String(event.data?.actionType || 'action') }
            : { type: 'finding', attempt: job.attempts, kind: String(event.data?.kind || 'barrier') };
          progressWrites = progressWrites.then(() => sql.begin(async (tx: any) => {
            const owned = await tx`SELECT id FROM jobs WHERE id=${job.id}
              AND status='running' AND attempts=${job.attempts} FOR UPDATE`;
            if (!owned.length) throw new Error('Audit worker lease expired before progress event');
            if (keepPreview) await tx`UPDATE jobs SET payload = jsonb_set(payload, '{progress}',
              (COALESCE(payload->'progress', '[]'::jsonb) || ${sql.json([item])}::jsonb), true)
              WHERE id=${job.id}`;
            await tx`INSERT INTO audit_run_events(job_id,run_id,user_id,attempt,event_type,data)
              VALUES(${job.id},${runId},${userId},${job.attempts},${event.type},${sql.json(item)}::jsonb)`;
          }))
            .catch((error: Error) => { progressError = error; });
          return progressWrites;
        },
        {
          userId,
          runId,
          flowId,
          websiteId,
          jobLease: { id: job.id, attempt: job.attempts },
          checkCancellation: async () => {
            const rows = await sql`SELECT status,attempts FROM jobs WHERE id=${job.id}`;
            if (rows[0]?.status !== 'running' || rows[0]?.attempts !== job.attempts)
              throw new Error('Audit cancelled or worker lease expired');
          },
          extraHeaders: sessionHeaders,
          cookies: sessionCookies,
          bypassConsent: true,
        },
      );
      await progressWrites;
      if (progressError) console.error('[Worker] Progress persistence failed:', String(progressError));

      // Update job to completed
      await sql`
        UPDATE jobs
        SET status = 'completed', payload = jsonb_set(
          CASE WHEN jsonb_typeof(payload) = 'object' THEN payload ELSE '{}'::jsonb END,
          '{result_id}',
          to_jsonb(${result.id}::text)
        )
        WHERE id = ${job.id} AND status = 'running' AND attempts = ${job.attempts};
      `;

      return jobOutcome({
        status: "completed",
        jobId: job.id,
        runId: result.id,
        findingsCount: result.findings.length,
        effortRatio: result.effortRatio,
      });
    }

    if (job.type === "dispatch_webhooks") {
      const payload =
        job.payload && typeof job.payload === "object" ? job.payload : {};
      const { eventType, eventData, userId } = payload;

      const dispatcher = new WebhookDispatcher();
      if (!userId || eventType !== 'audit.completed') throw new Error('Invalid webhook job');
      const validEvent: WebhookEventType = eventType;
      const delivered = payload.webhook_deliveries && typeof payload.webhook_deliveries === 'object'
        ? new Set(Object.keys(payload.webhook_deliveries)) : new Set<string>();
      const summary = await dispatcher.dispatchEvent(
        validEvent,
        eventData || {},
        userId,
        job.id,
        delivered,
        async (result) => {
          const updated = await sql`
            UPDATE jobs SET payload = jsonb_set(
              jsonb_set(payload, '{webhook_deliveries}', COALESCE(payload->'webhook_deliveries', '{}'::jsonb), true),
              ARRAY['webhook_deliveries', ${result.webhookId}::text],
              ${sql.json({ status: result.httpStatus, deliveredAt: result.deliveredAt })}::jsonb, true)
            WHERE id = ${job.id} AND status = 'running' AND attempts = ${job.attempts}
            RETURNING id`;
          if (updated.length !== 1) throw new Error('Webhook job lease expired before delivery record');
        },
      );

      if (summary.failedDispatches > 0) throw new Error(`${summary.failedDispatches} webhook deliveries failed`);
      await sql`
        UPDATE jobs
        SET status = 'completed', 
            payload = jsonb_set(payload, '{webhook_summary}', ${sql.json(summary)}::jsonb)
        WHERE id = ${job.id} AND status = 'running' AND attempts = ${job.attempts};
      `;

      return jobOutcome({
        status: "completed",
        jobId: job.id,
        dispatched: summary.successfulDispatches,
        totalSubscribers: summary.totalSubscribers,
      });
    }

    throw new Error(`Unsupported job type: ${job.type}`);
  } catch (err: any) {
    await progressWrites.catch((progressError: Error) =>
      console.error('[Worker] Progress persistence failed:', progressError.message));
    console.error("[Worker API] Job execution failed:", err.message);
    // Errors such as a target serving a bot challenge will not change on retry; fail them at once and
    // show their user-facing message. Everything else keeps the generic reason and up to 3 attempts.
    const permanent = err?.permanent === true;
    const publicReason = permanent && typeof err.publicMessage === 'string' ? err.publicMessage : 'Audit attempt could not complete';
    if (currentJobId) {
      try {
        await sql.begin(async (tx: any) => {
        const updated = await tx`
          UPDATE jobs
          SET
            status = CASE WHEN ${permanent} THEN 'failed' WHEN attempts < 3 THEN 'pending' ELSE 'failed' END,
            locked_at = NULL,
            run_after = CASE WHEN NOT ${permanent} AND attempts < 3 THEN NOW() + INTERVAL '30 seconds' ELSE run_after END,
            payload = jsonb_set(
              CASE WHEN jsonb_typeof(payload) = 'object' THEN payload ELSE '{}'::jsonb END,
              '{error}',
              to_jsonb(${String(err.message)}::text)
            )
          WHERE id = ${currentJobId} AND status = 'running' AND attempts = ${currentAttempt}
          RETURNING payload,status;
        `;
        const row = updated[0];
        const runId = row?.payload?.runId;
        const userId = row?.payload?.userId;
        if (currentJobType === 'audit_run' &&
            typeof runId === 'string' && UUID_RE.test(runId) &&
            typeof userId === 'string' && userId) {
          await tx`INSERT INTO audit_run_events(job_id,run_id,user_id,attempt,event_type,data)
            VALUES(${currentJobId},${runId},${userId},${currentAttempt},
              ${row.status === 'pending' ? 'retry' : 'failed'},
              ${sql.json({reason: publicReason})}::jsonb)`;
        }
        });
      } catch (updateErr) {
        console.error(
          "[Worker API] Failed to update job failure status",
          updateErr,
        );
      }
    }
    return jobOutcome(
      { error: err.message, jobId: currentJobId },
      { status: 500 },
    );
  } finally {
    if (heartbeat) clearInterval(heartbeat);
  }
}
