import { NextResponse } from 'next/server';
import { sql } from '@/lib/supabase/db';
import { getAuthenticatedContext, unauthorizedResponse } from '@/lib/barrierlens/security/auth-guard';
import { VPATGenerator } from '@/lib/barrierlens/compliance/vpat-generator';
import { regressionSpec } from '@/lib/barrierlens/replay/regression-tests';
export const dynamic = 'force-dynamic';
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const caller = await getAuthenticatedContext(req);
  if (caller instanceof Response) return caller;
  if (!caller || caller.method === 'worker') return unauthorizedResponse();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: 'Run not found' }, { status: 404 });
  try {
    const rows = await sql`SELECT payload FROM runs WHERE id = ${id} AND user_id = ${caller.userId} LIMIT 1`;
    const run = rows[0]?.payload;
    if (!run?.id || !Array.isArray(run.findings)) return NextResponse.json({ error: 'Saved evidence not available' }, { status: 404 });
    const format = new URL(req.url).searchParams.get('format');
    if (format === 'playwright') {
      return new Response(regressionSpec(run).spec, {
        headers: {
          'Content-Type': 'text/plain; charset=utf-8',
          'Content-Disposition': `attachment; filename="barrierlens-${id}.spec.ts"`,
          'Cache-Control': 'private, no-store',
          'X-Content-Type-Options': 'nosniff',
        },
      });
    }
    const generator = new VPATGenerator();
    const report = generator.generateVPATBundle(run, run.findings);
    if (format === 'json') return NextResponse.json(report, { headers: { 'Cache-Control': 'private, no-store' } });
    return new Response(generator.generatePrintableHTML(report, run), { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'private, no-store', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'" } });
  } catch { return NextResponse.json({ error: 'Report service unavailable' }, { status: 503 }); }
}
