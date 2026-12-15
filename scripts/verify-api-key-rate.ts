import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { sql } from '../lib/supabase/db';
import { getAuthenticatedContext } from '../lib/barrierlens/security/auth-guard';
import { GET as reviewGET } from '../app/api/findings/triage/route';

(async () => {
  const owner = `rate-owner-${randomUUID()}`;
  const keyId = randomUUID();
  const token = `bl_live_${randomUUID()}`;
  try {
    const [schema] = await sql`SELECT c.relrowsecurity AS rls_enabled,
      EXISTS(SELECT 1 FROM pg_indexes WHERE schemaname='public' AND tablename='api_keys'
        AND indexname='idx_api_keys_key_hash') AS hash_index
      FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE n.nspname='public' AND c.relname='api_keys'`;
    assert.equal(schema.rls_enabled, true);
    assert.equal(schema.hash_index, true);
    await sql`INSERT INTO api_keys(id,user_id,name,key_hash,prefix,scopes,rate_limit_per_min)
      VALUES(${keyId},${owner},'Disposable rate test',${createHash('sha256').update(token).digest('hex')},${token.slice(0,12)},${['audits:read']},2)`;
    const request = (method = 'GET') => new Request('http://localhost/api/audit/status/test', {
      method, headers: { authorization: `Bearer ${token}` },
    });
    const results = await Promise.all(Array.from({ length: 4 }, () => getAuthenticatedContext(request())));
    const admitted = results.filter(result => result && !(result instanceof Response));
    const limited = results.filter(result => result instanceof Response && result.status === 429) as Response[];
    assert.equal(admitted.length, 2);
    assert.equal(limited.length, 2);
    for (const response of limited) assert.ok(Number(response.headers.get('Retry-After')) >= 1);
    const [stored] = await sql`SELECT rate_window_count FROM api_keys WHERE id=${keyId}`;
    assert.equal(stored.rate_window_count, 2);
    assert.equal(await getAuthenticatedContext(request('POST')), null, 'read-only scope must remain denied');
    await sql`UPDATE api_keys SET rate_window_started_at=NOW()-INTERVAL '61 seconds' WHERE id=${keyId}`;
    const renewed = await getAuthenticatedContext(request());
    assert.ok(renewed && !(renewed instanceof Response));
    const [reset] = await sql`SELECT rate_window_count FROM api_keys WHERE id=${keyId}`;
    assert.equal(reset.rate_window_count, 1);
    const reviewRequest = () => new Request(`http://localhost/api/findings/triage?findingId=${randomUUID()}`, {
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal((await reviewGET(reviewRequest())).status, 404);
    const routeLimit = await reviewGET(reviewRequest());
    assert.equal(routeLimit.status, 429);
    assert.ok(Number(routeLimit.headers.get('Retry-After')) >= 1);
    console.log('PASS concurrent API key limit admits two, returns 429, and resets after window');
  } finally {
    await sql`DELETE FROM api_keys WHERE id=${keyId}`;
    await sql.end({ timeout: 1 });
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
