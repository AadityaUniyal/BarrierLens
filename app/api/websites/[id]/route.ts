import { NextResponse } from 'next/server';
import { getAuthenticatedContext, unauthorizedResponse } from '@/lib/barrierlens/security/auth-guard';
import { sql } from '@/lib/supabase/db';

export const dynamic = 'force-dynamic';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const environments = new Set(['development', 'staging', 'production']);

async function identity(req: Request, params: Promise<{id:string}>) {
  const caller = await getAuthenticatedContext(req);
  const { id } = await params;
  return { caller, id };
}

export async function GET(req: Request, {params}: {params:Promise<{id:string}>}) {
  const {caller,id} = await identity(req,params);
  if (caller instanceof Response) return caller;
  if (!caller || caller.method === 'worker') return unauthorizedResponse();
  if (!uuid.test(id)) return NextResponse.json({error:'Valid target ID required'},{status:400});
  try {
    const rows = await sql`SELECT id,name,origin,environment,verified_at,created_at FROM websites
      WHERE id=${id} AND user_id=${caller.userId} LIMIT 1`;
    if (!rows.length) return NextResponse.json({error:'Target not found'},{status:404});
    return NextResponse.json({target:rows[0]});
  } catch {return NextResponse.json({error:'Target unavailable'},{status:503});}
}

export async function PATCH(req: Request, {params}: {params:Promise<{id:string}>}) {
  const {caller,id} = await identity(req,params);
  if (caller instanceof Response) return caller;
  if (!caller || caller.method === 'worker') return unauthorizedResponse();
  if (!uuid.test(id)) return NextResponse.json({error:'Valid target ID required'},{status:400});
  const body = await req.json().catch(()=>({}));
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (!name || name.length > 80 || !environments.has(body.environment))
    return NextResponse.json({error:'Name and environment are required'},{status:400});
  try {
    const result = await sql.begin(async (tx: any) => {
      const owned = await tx`SELECT id,origin FROM websites WHERE id=${id} AND user_id=${caller.userId}`;
      if (!owned.length) return 'missing';
      await tx`SELECT pg_advisory_xact_lock(hashtextextended(${`target:${caller.userId}:${owned[0].origin}:${body.environment}`},0))`;
      const locked = await tx`SELECT id FROM websites WHERE id=${id} AND user_id=${caller.userId} FOR UPDATE`;
      if (!locked.length) return 'missing';
      const duplicate = await tx`SELECT id FROM websites WHERE user_id=${caller.userId} AND origin=${owned[0].origin}
        AND environment=${body.environment} AND id<>${id} LIMIT 1`;
      if (duplicate.length) return 'duplicate';
      const [updated] = await tx`UPDATE websites SET name=${name},environment=${body.environment},updated_at=NOW()
        WHERE id=${id} AND user_id=${caller.userId}
        RETURNING id,name,origin,environment,verified_at,created_at`;
      return updated;
    });
    if (result === 'missing') return NextResponse.json({error:'Target not found'},{status:404});
    if (result === 'duplicate') return NextResponse.json({error:'This origin is already saved for that environment'},{status:409});
    return NextResponse.json({target:result});
  } catch {return NextResponse.json({error:'Target could not be updated'},{status:503});}
}

export async function DELETE(req: Request, {params}: {params:Promise<{id:string}>}) {
  const {caller,id} = await identity(req,params);
  if (caller instanceof Response) return caller;
  if (!caller || caller.method === 'worker') return unauthorizedResponse();
  if (!uuid.test(id)) return NextResponse.json({error:'Valid target ID required'},{status:400});
  try {
    const result = await sql.begin(async (tx: any) => {
      const owned = await tx`SELECT id FROM websites WHERE id=${id} AND user_id=${caller.userId} FOR UPDATE`;
      if (!owned.length) return 'missing';
      const related = await tx`SELECT EXISTS(SELECT 1 FROM flows WHERE site_id=${id}) OR
        EXISTS(SELECT 1 FROM journeys WHERE website_id=${id}) AS used`;
      if (related[0].used) return 'in_use';
      await tx`DELETE FROM websites WHERE id=${id} AND user_id=${caller.userId}`;
      return 'deleted';
    });
    if (result === 'missing') return NextResponse.json({error:'Target not found'},{status:404});
    if (result === 'in_use') return NextResponse.json({error:'This target has saved journeys and cannot be removed'},{status:409});
    return NextResponse.json({status:'deleted'});
  } catch {return NextResponse.json({error:'Target could not be removed'},{status:503});}
}
