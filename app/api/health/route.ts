import { NextResponse } from 'next/server';
import { sql } from '@/lib/supabase/db';
import { containsRequiredNames } from '@/lib/barrierlens/health/readiness-schema';
export const dynamic = 'force-dynamic';
/** Read-only readiness probe; never runs service tests or exposes configuration. */
export async function GET() {
  try {
    const required = ['user','session','account','verification','passkey','organization','member','invitation',
      'runs','steps','findings','jobs','reviews','api_keys','audit_run_events'];
    const rows = await sql`SELECT table_name FROM information_schema.tables
      WHERE table_schema='public' AND table_name IN
      ('user','session','account','verification','passkey','organization','member','invitation',
       'runs','steps','findings','jobs','reviews','api_keys','audit_run_events')`;
    if (!containsRequiredNames(rows, 'table_name', required))
      return NextResponse.json({status:'unavailable'}, {status:503,headers:{'Cache-Control':'no-store'}});
    const keyColumns = await sql`SELECT column_name FROM information_schema.columns
      WHERE table_schema='public' AND table_name='api_keys'
        AND column_name IN ('key_hash','rate_limit_per_min','rate_window_started_at','rate_window_count')`;
    if (!containsRequiredNames(keyColumns, 'column_name',
        ['key_hash','rate_limit_per_min','rate_window_started_at','rate_window_count']))
      return NextResponse.json({status:'unavailable'}, {status:503,headers:{'Cache-Control':'no-store'}});
    const eventColumns = await sql`SELECT column_name FROM information_schema.columns
      WHERE table_schema='public' AND table_name='audit_run_events'
        AND column_name IN ('seq','job_id','run_id','user_id','attempt','event_type','data')`;
    if (!containsRequiredNames(eventColumns, 'column_name',
        ['seq','job_id','run_id','user_id','attempt','event_type','data']))
      return NextResponse.json({status:'unavailable'}, {status:503,headers:{'Cache-Control':'no-store'}});
    return NextResponse.json({status:'ok'}, {headers:{'Cache-Control':'no-store'}});
  } catch {
    return NextResponse.json({status:'unavailable'}, {status:503,headers:{'Cache-Control':'no-store'}});
  }
}
