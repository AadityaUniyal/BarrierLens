import { NextRequest, NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { sql } from '@/lib/supabase/db';
import { getAuthenticatedContext, unauthorizedResponse } from '@/lib/barrierlens/security/auth-guard';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_ACTIVE_KEYS = 20;
const NO_STORE_HEADERS = { 'Cache-Control': 'private, no-store' };

export async function GET(req: NextRequest) {
  try {
    const authCtx = await getAuthenticatedContext(req);
    if (authCtx instanceof Response) return authCtx;
    if (!authCtx || authCtx.method !== 'session') return unauthorizedResponse('Sign in to view API keys');
    const userId = authCtx.userId;

    const keys = await sql`
      SELECT id, name, COALESCE(key_prefix, prefix) as key_prefix, scopes,
        GREATEST(1, LEAST(COALESCE(rate_limit_per_min, 120), 600)) AS rate_limit_per_min,
        last_used_at, created_at
      FROM api_keys
      WHERE user_id = ${userId} AND revoked_at IS NULL
      ORDER BY created_at DESC;
    `;

    return NextResponse.json({ success: true, keys }, { headers: NO_STORE_HEADERS });
  } catch {
    return NextResponse.json({ success: false, error: 'Unable to load API keys' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const authCtx = await getAuthenticatedContext(req);
    if (authCtx instanceof Response) return authCtx;
    if (!authCtx || authCtx.method !== 'session') return unauthorizedResponse('Sign in to create API keys');
    const userId = authCtx.userId;
    const body = await req.json().catch(() => ({}));
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const scopes = body.scopes === undefined ? ['audits:read', 'audits:write'] : body.scopes;
    if (
      !name ||
      name.length > 80 ||
      !Array.isArray(scopes) ||
      scopes.length === 0 ||
      scopes.some((scope: unknown) => !['audits:read', 'audits:write'].includes(String(scope))) ||
      new Set(scopes).size !== scopes.length
    ) {
      return NextResponse.json({ success: false, error: 'Valid name and audit scopes required' }, { status: 400 });
    }

    // Generate bl_live_ key
    const rawEntropy = crypto.randomBytes(24).toString('base64url');
    const secretKey = `bl_live_${rawEntropy}`;
    const keyPrefix = secretKey.slice(0, 12);
    const keyHash = crypto.createHash('sha256').update(secretKey).digest('hex');

    const keyId = crypto.randomUUID();
    const createdAt = new Date().toISOString();

    const result = await sql.begin(async (tx: any) => {
      await tx`SELECT pg_advisory_xact_lock(hashtextextended(${`api_keys:${userId}`}, 0))`;
      const [state] = await tx`
        SELECT count(*)::int AS total
        FROM api_keys
        WHERE user_id = ${userId} AND revoked_at IS NULL
      `;
      if (Number(state?.total ?? 0) >= MAX_ACTIVE_KEYS) {
        return { capped: true as const };
      }
      await tx`
        INSERT INTO api_keys (id, user_id, name, prefix, key_prefix, key_hash, scopes, rate_limit_per_min, created_at)
        VALUES (${keyId}, ${userId}, ${name}, ${keyPrefix}, ${keyPrefix}, ${keyHash}, ${scopes}, 120, ${createdAt});
      `;
      return { capped: false as const };
    });

    if (result.capped) {
      return NextResponse.json(
        { success: false, error: `Limit of ${MAX_ACTIVE_KEYS} active API keys reached` },
        { status: 429 }
      );
    }

    // Return the secretKey plaintext ONLY ONCE upon creation
    return NextResponse.json(
      {
        success: true,
        key: {
          id: keyId,
          name,
          keyPrefix,
          secretKey, // Displayed once in UI modal
          scopes,
          createdAt
        }
      },
      { status: 201, headers: NO_STORE_HEADERS }
    );
  } catch {
    return NextResponse.json({ success: false, error: 'Unable to create API key' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const authCtx = await getAuthenticatedContext(req);
    if (authCtx instanceof Response) return authCtx;
    if (!authCtx || authCtx.method !== 'session') return unauthorizedResponse('Sign in to revoke API keys');
    const userId = authCtx.userId;

    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    if (!id || !UUID_RE.test(id)) {
      return NextResponse.json({ success: false, error: 'Valid UUID key id required' }, { status: 400 });
    }

    const revoked = await sql`
      UPDATE api_keys
      SET revoked_at = NOW()
      WHERE id = ${id}::uuid AND user_id = ${userId} AND revoked_at IS NULL
      RETURNING id;
    `;
    if (revoked.length === 0) {
      return NextResponse.json({ success: false, error: 'API key not found' }, { status: 404 });
    }

    return NextResponse.json({ success: true, message: `Key ${id} revoked.` }, { headers: NO_STORE_HEADERS });
  } catch {
    return NextResponse.json({ success: false, error: 'Unable to revoke API key' }, { status: 500 });
  }
}
