import {NextResponse} from 'next/server';
import {sql} from '@/lib/supabase/db';
import {getAuthenticatedContext, unauthorizedResponse} from '@/lib/barrierlens/security/auth-guard';

export const dynamic = 'force-dynamic';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TERMINAL = new Set(['completed', 'failed', 'cancelled']);
const POLL_MS = 750;
const HEARTBEAT_MS = 15_000;
/** Close well before typical proxy/function limits; EventSource reconnects with Last-Event-ID. */
const MAX_LIFETIME_MS = 4 * 60_000;

/**
 * Server-Sent Events view of a job's durable event log (audit_run_events).
 * Each event's id is its sequence number, so a reconnecting client resumes exactly
 * where it stopped and never misses or repeats an event.
 */
export async function GET(req: Request, {params}: {params: Promise<{id: string}>}) {
  const caller = await getAuthenticatedContext(req);
  if (caller instanceof Response) return caller;
  if (!caller || caller.method === 'worker') return unauthorizedResponse();
  const {id} = await params;
  if (!UUID.test(id || '')) return NextResponse.json({error: 'Valid job ID required'}, {status: 400});

  const resumeFrom = req.headers.get('last-event-id') || new URL(req.url).searchParams.get('after') || '0';
  if (!/^\d{1,18}$/.test(resumeFrom)) return NextResponse.json({error: 'Invalid event cursor'}, {status: 400});

  try {
    const jobs = await sql`SELECT id FROM jobs
      WHERE id=${id} AND type='audit_run' AND payload->>'userId'=${caller.userId} LIMIT 1`;
    if (!jobs.length) return NextResponse.json({error: 'Job not found'}, {status: 404});
  } catch {
    return NextResponse.json({error: 'Audit events unavailable'}, {status: 503});
  }

  const userId = caller.userId;
  const encoder = new TextEncoder();
  let cursor = resumeFrom;
  let closed = false;

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (chunk: string) => {
        if (!closed) controller.enqueue(encoder.encode(chunk));
      };
      const close = () => {
        if (closed) return;
        closed = true;
        controller.close();
      };
      req.signal.addEventListener('abort', close);

      send('retry: 2000\n\n');
      const startedAt = Date.now();
      let lastWrite = Date.now();

      while (!closed) {
        let rows: any[];
        try {
          rows = await sql`SELECT seq,run_id,attempt,event_type,data,created_at
            FROM audit_run_events WHERE job_id=${id} AND user_id=${userId} AND seq>${cursor}::bigint
            ORDER BY seq ASC LIMIT 100`;
        } catch {
          send(`event: unavailable\ndata: {}\n\n`);
          close();
          return;
        }

        let terminal = false;
        for (const row of rows) {
          cursor = String(row.seq);
          const payload = {seq: cursor, runId: row.run_id, attempt: row.attempt, data: row.data, createdAt: row.created_at};
          send(`id: ${cursor}\nevent: ${row.event_type}\ndata: ${JSON.stringify(payload)}\n\n`);
          lastWrite = Date.now();
          if (TERMINAL.has(row.event_type)) terminal = true;
        }
        if (terminal) {
          close();
          return;
        }
        if (Date.now() - startedAt > MAX_LIFETIME_MS) {
          close();
          return;
        }
        if (Date.now() - lastWrite > HEARTBEAT_MS) {
          send(': keep-alive\n\n');
          lastWrite = Date.now();
        }
        if (rows.length < 100) await new Promise((resolve) => setTimeout(resolve, POLL_MS));
      }
    },
    cancel() {
      closed = true;
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'private, no-store, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
