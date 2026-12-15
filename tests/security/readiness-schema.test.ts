import {test} from 'node:test';
import assert from 'node:assert/strict';
import {containsRequiredNames} from '../../lib/barrierlens/health/readiness-schema';

test('readiness rejects a missing event table or event column', () => {
  const tables = [{table_name: 'jobs'}, {table_name: 'audit_run_events'}];
  assert.equal(containsRequiredNames(tables, 'table_name', ['jobs', 'audit_run_events']), true);
  assert.equal(containsRequiredNames(tables.slice(0, 1), 'table_name', ['jobs', 'audit_run_events']), false);
  const columns = [{column_name: 'seq'}, {column_name: 'job_id'}];
  assert.equal(containsRequiredNames(columns, 'column_name', ['seq', 'job_id']), true);
  assert.equal(containsRequiredNames(columns, 'column_name', ['seq', 'job_id', 'event_type']), false);
});
