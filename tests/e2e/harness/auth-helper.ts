/**
 * BarrierLens E2E Test Suite - SSR Authentication Helper
 *
 * Authenticates real Better Auth SSR sessions via /api/auth/sign-up/email
 * when Postgres is reachable, and exposes DB health checks so DB-dependent
 * tests cleanly gate/skip when Postgres is offline.
 */

import crypto from 'node:crypto';
import type { BrowserContext, Page } from 'playwright';
import { BASE_URL, ROUTES } from './config';

export interface AuthenticatedTestUser {
  userId: string;
  email: string;
  password: string;
  name: string;
  cookieHeader: string;
}

export async function isDatabaseReady(baseUrl = BASE_URL): Promise<boolean> {
  const url = `${baseUrl.replace(/\/$/, '')}${ROUTES.api.health}`;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(15_000),
      });
      if (res.ok) {
        const body = (await res.json().catch(() => null)) as { status?: string } | null;
        if (body?.status === 'ok') return true;
      }
    } catch {
      // retry once on transient cold DB startup
    }
    if (attempt === 0) {
      await new Promise((r) => setTimeout(r, 500));
    }
  }
  return false;
}

type PlaywrightCookies = Awaited<ReturnType<BrowserContext['cookies']>>;
let cachedSession: {
  baseUrl: string;
  user: AuthenticatedTestUser;
  cookies: PlaywrightCookies;
} | null = null;
let signUpAttemptCounter = 0;

export async function authenticateContextSession(
  context: BrowserContext,
  baseUrl = BASE_URL,
  options?: { fresh?: boolean }
): Promise<AuthenticatedTestUser> {
  const normalizedBaseUrl = baseUrl.replace(/\/$/, '');
  if (!options?.fresh && cachedSession && cachedSession.baseUrl === normalizedBaseUrl) {
    await context.addCookies(cachedSession.cookies);
    return cachedSession.user;
  }

  const unique = crypto.randomUUID().slice(0, 12);
  const email = `e2e-${unique}@barrierlens.test`;
  const password = `E2E_Pass_${unique}!`;
  const name = `E2E Auditor ${unique.slice(0, 6)}`;

  let res: Awaited<ReturnType<BrowserContext['request']['post']>> | null = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    signUpAttemptCounter += 1;
    const octets = (signUpAttemptCounter % 200) + 10;
    res = await context.request.post(`${normalizedBaseUrl}${ROUTES.api.authSignUpEmail}`, {
      headers: {
        'Content-Type': 'application/json',
        Origin: normalizedBaseUrl,
        'X-Forwarded-For': `198.51.100.${octets}`,
      },
      data: { name, email, password },
    });
    if (res.status() !== 429) break;
    await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
  }

  if (!res || !res.ok()) {
    const status = res ? res.status() : 'no-response';
    const text = res ? await res.text().catch(() => '') : '';
    throw new Error(`Better Auth sign-up failed (${status}): ${text}`);
  }

  const payload = (await res.json().catch(() => ({}))) as { user?: { id?: string } };
  const cookies = await context.cookies(normalizedBaseUrl);
  const cookieHeader = cookies.map((c) => `${c.name}=${c.value}`).join('; ');

  const user: AuthenticatedTestUser = {
    userId: String(payload?.user?.id || ''),
    email,
    password,
    name,
    cookieHeader,
  };

  if (!options?.fresh) {
    cachedSession = { baseUrl: normalizedBaseUrl, user, cookies };
  }

  return user;
}

export async function authenticatePageViaSignUp(
  page: Page,
  baseUrl = BASE_URL,
  options?: { fresh?: boolean }
): Promise<AuthenticatedTestUser> {
  return authenticateContextSession(page.context(), baseUrl, options);
}

export async function cleanupTestUsersByEmail(emails: string[]): Promise<void> {
  const validEmails = emails.filter((e) => e.endsWith('@barrierlens.test'));
  if (validEmails.length === 0) return;

  try {
    const { sql } = await import('../../../lib/supabase/db');
    for (const email of validEmails) {
      await sql`DELETE FROM "user" WHERE email = ${email}`.catch(() => {});
    }
    await sql.end({ timeout: 2 }).catch(() => {});
  } catch {
    // Ignore cleanup errors if DB is offline or already closed
  }
}
