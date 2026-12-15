import { randomBytes } from 'node:crypto';
import { NextResponse } from 'next/server';
import { getAuthenticatedContext, unauthorizedResponse } from '@/lib/barrierlens/security/auth-guard';
import { requestOriginFrom, resolvePublicTargetUrl } from '@/lib/barrierlens/security/target-policy';
import { sql } from '@/lib/supabase/db';

export const dynamic = 'force-dynamic';
const environments = new Set(['development', 'staging', 'production']);

export async function GET(req: Request) {
  const caller = await getAuthenticatedContext(req);
  if (caller instanceof Response) return caller;
  if (!caller || caller.method === 'worker') return unauthorizedResponse();
  try {
    const targets = await sql`SELECT id,name,origin,environment,verified_at,created_at
      FROM websites WHERE user_id=${caller.userId} ORDER BY created_at DESC LIMIT 100`;
    return NextResponse.json({ targets });
  } catch {
    return NextResponse.json({ error: 'Saved targets are unavailable' }, { status: 503 });
  }
}

export async function POST(req: Request) {
  const caller = await getAuthenticatedContext(req);
  if (caller instanceof Response) return caller;
  if (!caller || caller.method === 'worker') return unauthorizedResponse();
  const body = await req.json().catch(() => ({}));
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const environment = body.environment;
  if (!name || name.length > 80 || !environments.has(environment))
    return NextResponse.json({ error: 'Name and environment are required' }, { status: 400 });
  let origin: string;
  try { origin = new URL(await resolvePublicTargetUrl(body.origin, requestOriginFrom(req))).origin; }
  catch { return NextResponse.json({ error: 'Enter a valid public website origin' }, { status: 400 }); }
  try {
    const result = await sql.begin(async (tx: any) => {
      await tx`SELECT pg_advisory_xact_lock(hashtextextended(${`target:${caller.userId}:${origin}:${environment}`},0))`;
      const existing = await tx`SELECT id FROM websites WHERE user_id=${caller.userId} AND origin=${origin}
        AND environment=${environment} LIMIT 1`;
      if (existing.length) return null;
      const [created] = await tx`INSERT INTO websites(user_id,name,origin,environment,verification_token)
        VALUES(${caller.userId},${name},${origin},${environment},${randomBytes(24).toString('hex')})
        RETURNING id,name,origin,environment,verified_at,created_at`;
      return created;
    });
    if (!result) return NextResponse.json({ error: 'This target and environment are already saved' }, { status: 409 });
    return NextResponse.json({ target: result }, { status: 201 });
  } catch {
    return NextResponse.json({ error: 'Target could not be saved' }, { status: 503 });
  }
}
