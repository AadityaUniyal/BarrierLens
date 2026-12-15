import '../lib/supabase/db';
import assert from 'node:assert/strict';

(async () => {
  const { createPostgresPool } = await import('../lib/auth');
  const url = process.env.DIRECT_URL || process.env.DATABASE_URL;
  assert.ok(url, 'A database URL is required');
  const pool = createPostgresPool(url);
  const first = await pool.connect();
  const second = await pool.connect();
  let inTransaction = false;
  try {
    const firstPid = (await first.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
    const secondPid = (await second.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
    assert.notEqual(firstPid, secondPid, 'reserved connections must be distinct');
    await first.query('CREATE TEMP TABLE auth_tx_probe (value text) ON COMMIT PRESERVE ROWS');
    await first.query('BEGIN');
    inTransaction = true;
    await first.query('INSERT INTO auth_tx_probe(value) VALUES ($1)', ['rollback-me']);
    assert.equal((await first.query('SELECT count(*)::int AS count FROM auth_tx_probe')).rows[0].count, 1);
    await assert.rejects(second.query('SELECT count(*) FROM auth_tx_probe'));
    await first.query('ROLLBACK');
    inTransaction = false;
    assert.equal((await first.query('SELECT count(*)::int AS count FROM auth_tx_probe')).rows[0].count, 0);
    assert.equal((await first.query('SELECT pg_backend_pid() AS pid')).rows[0].pid, firstPid);
    console.log('PASS auth adapter connection affinity, isolation, and rollback');
  } finally {
    if (inTransaction) await first.query('ROLLBACK').catch(() => {});
    await first.query('DROP TABLE IF EXISTS auth_tx_probe').catch(() => {});
    first.release();
    second.release();
    await pool.end();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
