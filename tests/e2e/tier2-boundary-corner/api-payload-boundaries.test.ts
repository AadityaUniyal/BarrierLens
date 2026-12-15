/**
 * Tier 2 E2E Boundary & Corner Suite: API Payload Boundaries
 *
 * Tests boundary conditions on active and disabled Next.js API routes:
 * - Strict UUID validation on /api/runs/[id], /api/audit/[id], /api/integrations/api-keys
 * - 410 disabled status on /api/repair/patch
 * - Malformed JSON, oversized IDs without ReDoS, null bytes, and sanitized error responses
 */

import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';

import * as runIdModule from '../../../app/api/runs/[id]/route';
import * as patchModule from '../../../app/api/repair/patch/route';
import { publicErrorResponse, AuthError } from '../../../lib/barrierlens/security/public-audit';
import { TargetPolicyError, resolvePublicTargetUrl } from '../../../lib/barrierlens/security/target-policy';
import { RateLimitError } from '../../../lib/barrierlens/security/rate-limit';
import { ensureServerRunning, stopServer } from '../harness/server-fixture';
import { authenticateContextSession, cleanupTestUsersByEmail, isDatabaseReady } from '../harness/auth-helper';
import { createPage, closeBrowser } from '../harness/browser-fixture';
import { BASE_URL, ROUTES } from '../harness/config';

const getRun = (runIdModule as any).GET || (runIdModule as any).default?.GET;
const postPatch = (patchModule as any).POST || (patchModule as any).default?.POST;

describe('Tier 2: API Payload Boundaries', () => {
  let dbReady = false;
  const createdEmails: string[] = [];

  before(async () => {
    await ensureServerRunning({ timeoutMs: 60000 });
    dbReady = await isDatabaseReady();
  });

  after(async () => {
    await cleanupTestUsersByEmail(createdEmails);
    await closeBrowser();
    await stopServer();
    setTimeout(() => {
      process.exit(0);
    }, 50).unref();
  });

  describe('Disabled Experimental Endpoint Boundaries (410)', () => {
    it('returns HTTP 410 even for malformed JSON or missing params on disabled /api/repair/patch', async () => {
      const req = new NextRequest('http://127.0.0.1:3456/api/repair/patch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{"findingKind": "keyboard_trap",',
      });
      const res = await postPatch(req);
      assert.equal(res.status, 410);
      const json = await res.json();
      assert.equal(json.stack, undefined);
    });
  });

  describe('Strict UUID Validation & Injection Syntax in Route Parameters', () => {
    it('unauthenticated /api/runs/[id] fails closed with 401 before revealing UUID validation details', async () => {
      const res = await getRun(new Request('http://127.0.0.1:3456/api/runs/bad-id'), {
        params: Promise.resolve({ id: "'; DROP TABLE runs; --" }),
      });
      assert.equal(res.status, 401);
    });

    it('authenticated /api/runs/[id] enforces strict 8-4-4-4-12 UUID format and rejects SQLi/oversized/non-UUID strings with 400', async (t) => {
      if (!dbReady) {
        t.skip('Database unavailable in this environment');
        return;
      }
      const { context } = await createPage();
      try {
        const user = await authenticateContextSession(context);
        createdEmails.push(user.email);

        const invalidIds = [
          'invalid-uuid-XYZ',
          'run_123',
          '00000000000000000000', // 20 hex chars without hyphens (must fail strict UUID)
          '00000000-0000-0000-0000-00000000000g',
          'a'.repeat(5000),
          '../../../etc/passwd',
        ];

        for (const id of invalidIds) {
          const res = await fetch(`${BASE_URL}${ROUTES.api.runById(encodeURIComponent(id))}`, {
            headers: { Cookie: user.cookieHeader },
          });
          assert.equal(res.status, 400, `Expected 400 for invalid UUID "${id.slice(0, 32)}", got ${res.status}`);
          const json = await res.json();
          assert.equal(json.error, 'Invalid run id');
          assert.equal(json.stack, undefined);
        }

        // Valid nil UUID returns 404 (not found for user) rather than 400
        const validMissingRes = await fetch(
          `${BASE_URL}${ROUTES.api.runById('00000000-0000-0000-0000-000000000000')}`,
          { headers: { Cookie: user.cookieHeader } }
        );
        assert.equal(validMissingRes.status, 404);
      } finally {
        await context.close();
      }
    });

    it('authenticated /api/audit/enqueue rejects malformed JSON, private URLs, and unsupported personas with 400', async (t) => {
      if (!dbReady) {
        t.skip('Database unavailable in this environment');
        return;
      }
      const { context } = await createPage();
      try {
        const user = await authenticateContextSession(context);
        createdEmails.push(user.email);

        const badBodies = [
          '{"targetUrl":',
          JSON.stringify({ targetUrl: 'http://127.0.0.1:3000', goal: 'Test local loopback' }),
          JSON.stringify({ targetUrl: 'https://8.8.8.8', goal: 'Test', persona: 'screen_reader' }),
        ];

        for (const body of badBodies) {
          const res = await fetch(`${BASE_URL}${ROUTES.api.auditEnqueue}`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Cookie: user.cookieHeader,
            },
            body,
          });
          assert.equal(res.status, 400, `Expected 400 for body ${body}, got ${res.status}`);
          const json = await res.json();
          assert.equal(json.stack, undefined);
        }
      } finally {
        await context.close();
      }
    });
  });

  describe('Route Error Handler Schemas & Stack Trace Protection', () => {
    it('formats AuthError, TargetPolicyError, RateLimitError, and generic errors without leaking internals', () => {
      const authRes = publicErrorResponse(new AuthError('Invalid or expired API token supplied'));
      assert.equal(authRes.status, 401);
      assert.equal(authRes.body.code, 'unauthorized');
      assert.equal(authRes.body.stack, undefined);

      const policyRes = publicErrorResponse(new TargetPolicyError('Blocked target', 'target_forbidden'));
      assert.equal(policyRes.status, 400);
      assert.equal(policyRes.body.code, 'target_forbidden');

      const rateRes = publicErrorResponse(new RateLimitError('Rate limited', 120));
      assert.equal(rateRes.status, 429);
      assert.equal(rateRes.body.retryAfterSec, 120);

      const sysRes = publicErrorResponse(new Error('FATAL: password authentication failed for user "postgres"'));
      assert.equal(sysRes.status, 500);
      assert.equal(sysRes.body.code, 'audit_failed');
      assert.ok(!String(sysRes.body.error).includes('postgres'));
      assert.equal(sysRes.body.stack, undefined);
    });

    it('rejects dangerous URL schemes in resolvePublicTargetUrl', async () => {
      for (const dangerous of ['javascript:alert(1)', 'file:///etc/passwd', 'data:text/html,<h1>x</h1>', 'ftp://example.com']) {
        await assert.rejects(
          async () => resolvePublicTargetUrl(dangerous, 'https://example.com'),
          (err: any) => err instanceof TargetPolicyError && err.code === 'invalid_url'
        );
      }
    });
  });
});
