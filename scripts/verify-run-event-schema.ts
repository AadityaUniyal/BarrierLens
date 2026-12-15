import assert from 'node:assert/strict';
import {sql} from '../lib/supabase/db';

async function main() {
  try {
    const [table] = await sql`SELECT c.relrowsecurity,
      has_table_privilege('anon','public.audit_run_events','SELECT') AS anon_select,
      has_table_privilege('authenticated','public.audit_run_events','SELECT') AS authenticated_select
      FROM pg_class c WHERE c.oid='public.audit_run_events'::regclass`;
    assert.equal(table.relrowsecurity, true);
    assert.equal(table.anon_select, false);
    assert.equal(table.authenticated_select, false);
    const indexes = await sql`SELECT indexname FROM pg_indexes
      WHERE schemaname='public' AND tablename='audit_run_events'`;
    const names = new Set(indexes.map((row: {indexname: string}) => row.indexname));
    assert.ok(names.has('audit_run_events_job_seq_idx'));
    assert.ok(names.has('audit_run_events_run_seq_idx'));
    console.log('PASS event table RLS, direct-role denial, and replay indexes');
  } finally {
    await sql.end({timeout: 1});
  }
}

main().catch(error => {console.error(error); process.exitCode = 1;});
