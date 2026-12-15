import crypto from 'node:crypto';
import { headers } from 'next/headers';
import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { sql } from '@/lib/supabase/db';

export type AuthenticatedContext =
  | { userId: string; method: 'session' | 'worker' }
  | { userId: string; method: 'api_key'; keyId: string };

/**
 * Resolves an authenticated caller from BetterAuth session cookies,
 * a scoped `bl_live_` API key, or `WORKER_SECRET`.
 * Returns null if unauthenticated — never falls back to a shared sample user.
 */
export async function getAuthenticatedContext(req?: Request): Promise<AuthenticatedContext | NextResponse | null> {
  if (process.env.NODE_ENV === 'production' && !(process.env.BETTER_AUTH_SECRET || process.env.AUTH_SECRET)) return null;
  // An explicit bearer identity takes precedence over ambient browser cookies.
  const authHeader = req?.headers.get('authorization') || '';
  if (authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    const workerSecret = process.env.WORKER_SECRET;
    if (workerSecret && token === workerSecret) {
      return { userId: 'worker_system', method: 'worker' };
    }

    if (token.startsWith('bl_live_')) {
      const keyHash = crypto.createHash('sha256').update(token).digest('hex');
      try {
        const requiredScope = req?.method === 'GET' ? 'audits:read' : 'audits:write';
        const admitted = await sql`
          UPDATE api_keys SET
            rate_window_count = CASE
              WHEN rate_window_started_at IS NULL OR rate_window_started_at <= NOW() - INTERVAL '1 minute' THEN 1
              ELSE rate_window_count + 1 END,
            rate_window_started_at = CASE
              WHEN rate_window_started_at IS NULL OR rate_window_started_at <= NOW() - INTERVAL '1 minute' THEN NOW()
              ELSE rate_window_started_at END,
            last_used_at = NOW()
          WHERE key_hash = ${keyHash} AND revoked_at IS NULL AND ${requiredScope} = ANY(scopes)
            AND (rate_window_started_at IS NULL OR rate_window_started_at <= NOW() - INTERVAL '1 minute'
              OR rate_window_count < GREATEST(1, LEAST(COALESCE(rate_limit_per_min, 120), 600)))
          RETURNING id, user_id`;
        if (admitted[0]?.user_id) return { userId: String(admitted[0].user_id), method: 'api_key', keyId: String(admitted[0].id) };
        const limited = await sql`SELECT GREATEST(1, CEIL(EXTRACT(EPOCH FROM
          (rate_window_started_at + INTERVAL '1 minute' - NOW())))::int) AS retry_after
          FROM api_keys WHERE key_hash=${keyHash} AND revoked_at IS NULL AND ${requiredScope}=ANY(scopes)
          LIMIT 1`;
        if (limited.length) {
          const retryAfter = Number(limited[0].retry_after) || 1;
          return NextResponse.json({ error: 'API key rate limit exceeded', retryAfter },
            { status: 429, headers: { 'Retry-After': String(retryAfter) } });
        }
      } catch {
        // DB unavailable
      }
      return null;
    }
    return null;
  }

  // Browser session, only when no bearer identity was supplied.
  try {
    const session = await auth.api.getSession({
      headers: req ? req.headers : await headers(),
    }).catch(() => null);
    if (session?.user?.id) return { userId: session.user.id, method: 'session' };
  } catch {
    // ignore header/session lookup errors
  }

  return null;
}

export function unauthorizedResponse(message = 'Authentication required') {
  return NextResponse.json({ success: false, error: message }, { status: 401 });
}
