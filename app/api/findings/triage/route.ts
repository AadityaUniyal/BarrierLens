import { NextResponse } from 'next/server';
import { sql } from '@/lib/supabase/db';
import { getAuthenticatedContext, unauthorizedResponse } from '@/lib/barrierlens/security/auth-guard';
export const dynamic = 'force-dynamic';
export async function POST(req: Request) {
  const caller = await getAuthenticatedContext(req);
  if (caller instanceof Response) return caller;
  if (!caller || caller.method === 'worker') return unauthorizedResponse();
  const { findingId, label } = await req.json().catch(() => ({}));
  if (typeof findingId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(findingId) ||
      !['accepted', 'rejected', 'needs_review'].includes(label))
    return NextResponse.json({error:'Valid findingId and triage label required'}, {status:400});
  try {
    const rows = await sql`INSERT INTO reviews (finding_id, reviewer_id, label)
      SELECT f.id, ${caller.userId}, ${label} FROM findings f
      JOIN runs r ON r.id = f.run_id
      WHERE f.id = ${findingId}::uuid AND r.user_id = ${caller.userId}
      RETURNING id, finding_id, label, created_at`;
    if (!rows.length) return NextResponse.json({error:'Finding not found'}, {status:404});
    return NextResponse.json({review:rows[0]});
  } catch {
    return NextResponse.json({error:'Unable to save review'}, {status:503});
  }
}

export async function GET(req: Request) {
  const caller = await getAuthenticatedContext(req);
  if (caller instanceof Response) return caller;
  if (!caller || caller.method === 'worker') return unauthorizedResponse();
  const findingId = new URL(req.url).searchParams.get('findingId');
  if (!findingId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(findingId))
    return NextResponse.json({error:'Valid finding ID required'}, {status:400});
  try {
    const owned = await sql`SELECT f.id FROM findings f JOIN runs r ON r.id=f.run_id
      WHERE f.id=${findingId}::uuid AND r.user_id=${caller.userId} LIMIT 1`;
    if (!owned.length) return NextResponse.json({error:'Finding not found'}, {status:404});
    const reviews = await sql`SELECT label, created_at FROM reviews
      WHERE finding_id=${findingId}::uuid ORDER BY created_at DESC LIMIT 50`;
    return NextResponse.json({reviews});
  } catch { return NextResponse.json({error:'Reviews unavailable'}, {status:503}); }
}
