import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

import { getAuthenticatedContext, unauthorizedResponse } from '../../lib/barrierlens/security/auth-guard';
import { sql } from '../../lib/supabase/db';

async function withEnv(vars: Record<string, string | undefined>, fn: () => Promise<void>) {
  const prev: Record<string, string | undefined> = {};
  for (const [k, v] of Object.entries(vars)) {
    prev[k] = process.env[k];
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  try {
    await fn();
  } finally {
    for (const [k, v] of Object.entries(prev)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
}

test('getAuthenticatedContext resolves WORKER_SECRET and fails closed in production without auth secret', async () => {
  await withEnv(
    {
      NODE_ENV: 'test',
      WORKER_SECRET: 'worker-guard-test-secret',
      BETTER_AUTH_SECRET: 'local-test-secret-minimum-32-characters-long',
    },
    async () => {
      const workerReq = new Request('http://127.0.0.1:3000/api/audit/run', {
        headers: {
          Authorization: 'Bearer worker-guard-test-secret',
          Cookie: 'better-auth.session_token=should_be_ignored_when_bearer_present',
        },
      });
      const ctx = await getAuthenticatedContext(workerReq);
      assert.deepEqual(ctx, { userId: 'worker_system', method: 'worker' });

      // Invalid bearer token must return null rather than falling back to session cookies
      const badBearerReq = new Request('http://127.0.0.1:3000/api/runs/list', {
        headers: {
          Authorization: 'Bearer invalid-bearer-token',
          Cookie: 'better-auth.session_token=ambiguous',
        },
      });
      const badCtx = await getAuthenticatedContext(badBearerReq);
      assert.equal(badCtx, null);
    }
  );

  // Production fail-closed when BETTER_AUTH_SECRET and AUTH_SECRET are both missing
  await withEnv(
    {
      NODE_ENV: 'production',
      WORKER_SECRET: 'worker-guard-test-secret',
      BETTER_AUTH_SECRET: undefined,
      AUTH_SECRET: undefined,
    },
    async () => {
      const prodReq = new Request('http://127.0.0.1:3000/api/runs/list', {
        headers: { Authorization: 'Bearer worker-guard-test-secret' },
      });
      const ctx = await getAuthenticatedContext(prodReq);
      assert.equal(ctx, null, 'Production without auth secret must fail closed');
    }
  );
});

test('unauthorizedResponse emits 401 JSON with success:false contract', async () => {
  const res = unauthorizedResponse('Sign in to view audit history');
  assert.equal(res.status, 401);
  const body = await res.json();
  assert.deepEqual(body, { success: false, error: 'Sign in to view audit history' });
});

test('active user routes reject worker tokens and enforce bl_live_ scope precedence', async () => {
  const runsListSource = fs.readFileSync(path.resolve(process.cwd(), 'app/api/runs/list/route.ts'), 'utf8');
  assert.ok(runsListSource.includes('getAuthenticatedContext(req)'), '/api/runs/list must use getAuthenticatedContext');
  assert.ok(runsListSource.includes("authCtx.method === 'worker'"), '/api/runs/list must reject worker tokens');
  assert.ok(runsListSource.includes('authenticated: true'), '/api/runs/list must set authenticated: true for API key holders too');

  const apiKeysSource = fs.readFileSync(path.resolve(process.cwd(), 'app/api/integrations/api-keys/route.ts'), 'utf8');
  assert.ok(apiKeysSource.includes('SET revoked_at = NOW()'), 'DELETE /api/integrations/api-keys must soft-revoke');

  // If Postgres is reachable, test live bl_live_ scope precedence (GET audits:read vs POST audits:write)
  let dbOnline = false;
  try {
    await sql`SELECT 1`;
    dbOnline = true;
  } catch {
    dbOnline = false;
  }
  if (!dbOnline) return;

  const userId = `test-auth-guard-${crypto.randomUUID()}`;
  const keyId = crypto.randomUUID();
  const rawToken = `bl_live_${crypto.randomBytes(16).toString('hex')}`;
  const keyHash = crypto.createHash('sha256').update(rawToken).digest('hex');

  try {
    await sql`INSERT INTO "user" (id, name, email, "emailVerified", "createdAt", "updatedAt")
      VALUES (${userId}, 'Guard Test', ${`${userId}@example.test`}, true, NOW(), NOW())`;
    await sql`INSERT INTO api_keys (id, user_id, name, prefix, key_prefix, key_hash, scopes, rate_limit_per_min)
      VALUES (${keyId}::uuid, ${userId}, 'Read Only Key', ${rawToken.slice(0, 12)}, ${rawToken.slice(0, 12)}, ${keyHash}, ${['audits:read']}, 120)`;

    // GET request with audits:read key succeeds
    const getCtx = await getAuthenticatedContext(
      new Request('http://127.0.0.1:3000/api/runs/list', {
        method: 'GET',
        headers: { Authorization: `Bearer ${rawToken}` },
      })
    );
    assert.deepEqual(getCtx, { userId, method: 'api_key', keyId });

    // POST request with read-only key is rejected (requires audits:write)
    const postCtx = await getAuthenticatedContext(
      new Request('http://127.0.0.1:3000/api/audit/enqueue', {
        method: 'POST',
        headers: { Authorization: `Bearer ${rawToken}` },
      })
    );
    assert.equal(postCtx, null, 'Read-only API key must not authenticate mutating POST requests');
  } finally {
    await sql`DELETE FROM api_keys WHERE id = ${keyId}::uuid`.catch(() => {});
    await sql`DELETE FROM "user" WHERE id = ${userId}`.catch(() => {});
    await sql.end({ timeout: 2 }).catch(() => {});
  }
});
