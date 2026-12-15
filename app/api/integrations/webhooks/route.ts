import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { getAuthenticatedContext, unauthorizedResponse } from '@/lib/barrierlens/security/auth-guard';
import { validateWebhookDestination } from '@/lib/barrierlens/integrations/webhook-transport';
import { sql } from '@/lib/supabase/db';

export const dynamic = 'force-dynamic';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const noStore = { 'Cache-Control': 'private, no-store' };

async function sessionOwner(req: Request) {
  const caller = await getAuthenticatedContext(req);
  if (caller instanceof Response) return caller;
  if (!caller || caller.method !== 'session') return unauthorizedResponse('Sign in to manage webhooks');
  return caller.userId;
}

export async function GET(req: Request) {
  const owner = await sessionOwner(req);
  if (owner instanceof Response) return owner;
  try {
    const webhooks = await sql`SELECT id,url,events,active,last_status,last_dispatched_at,created_at
      FROM webhooks WHERE user_id=${owner} ORDER BY created_at DESC`;
    return NextResponse.json({ webhooks }, { headers: noStore });
  } catch {
    return NextResponse.json({ error: 'Webhook subscriptions unavailable' }, { status: 503 });
  }
}

export async function POST(req: Request) {
  const owner = await sessionOwner(req);
  if (owner instanceof Response) return owner;
  const body = await req.json().catch(() => ({}));
  if (typeof body.url !== 'string' || body.url.length > 2048 ||
      (body.events !== undefined && (!Array.isArray(body.events) || body.events.length !== 1 || body.events[0] !== 'audit.completed')))
    return NextResponse.json({ error: 'A public HTTPS URL and audit.completed event are required' }, { status: 400 });
  let url: string;
  try { url = (await validateWebhookDestination(body.url)).url.toString(); }
  catch { return NextResponse.json({ error: 'Webhook destination must resolve to a public HTTPS address' }, { status: 400 }); }
  try {
    const result = await sql.begin(async (tx: any) => {
      await tx`SELECT pg_advisory_xact_lock(hashtextextended(${`webhooks:${owner}`},0))`;
      const [state] = await tx`SELECT count(*)::int AS total,
        count(*) FILTER (WHERE url=${url})::int AS duplicates FROM webhooks WHERE user_id=${owner}`;
      if (state.duplicates) return { conflict: true };
      if (state.total >= 10) return { full: true };
      const secret = crypto.randomBytes(32).toString('hex');
      const [created] = await tx`INSERT INTO webhooks(user_id,url,secret,events,active)
        VALUES(${owner},${url},${secret},${['audit.completed']},true)
        RETURNING id,url,events,active,created_at`;
      return { created, secret };
    });
    if (result.conflict) return NextResponse.json({ error: 'This endpoint is already subscribed' }, { status: 409 });
    if (result.full) return NextResponse.json({ error: 'Limit of 10 webhook endpoints reached' }, { status: 429 });
    return NextResponse.json({ webhook: result.created, secret: result.secret }, { status: 201, headers: noStore });
  } catch {
    return NextResponse.json({ error: 'Webhook could not be created' }, { status: 503 });
  }
}

export async function PATCH(req: Request) {
  const owner = await sessionOwner(req);
  if (owner instanceof Response) return owner;
  const body = await req.json().catch(() => ({}));
  if (typeof body.id !== 'string' || !uuid.test(body.id) || typeof body.active !== 'boolean')
    return NextResponse.json({ error: 'Valid webhook ID and active state required' }, { status: 400 });
  try {
    const rows = await sql`UPDATE webhooks SET active=${body.active}
      WHERE id=${body.id} AND user_id=${owner}
      RETURNING id,url,events,active,last_status,last_dispatched_at,created_at`;
    if (!rows.length) return NextResponse.json({ error: 'Webhook not found' }, { status: 404 });
    return NextResponse.json({ webhook: rows[0] }, { headers: noStore });
  } catch {
    return NextResponse.json({ error: 'Webhook could not be updated' }, { status: 503 });
  }
}

export async function DELETE(req: Request) {
  const owner = await sessionOwner(req);
  if (owner instanceof Response) return owner;
  const id = new URL(req.url).searchParams.get('id');
  if (!id || !uuid.test(id)) return NextResponse.json({ error: 'Valid webhook ID required' }, { status: 400 });
  try {
    const rows = await sql`DELETE FROM webhooks WHERE id=${id} AND user_id=${owner} RETURNING id`;
    if (!rows.length) return NextResponse.json({ error: 'Webhook not found' }, { status: 404 });
    return NextResponse.json({ status: 'deleted' }, { headers: noStore });
  } catch {
    return NextResponse.json({ error: 'Webhook could not be deleted' }, { status: 503 });
  }
}
