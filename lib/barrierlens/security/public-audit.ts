import { getAuthenticatedContext } from './auth-guard';
import { AuditorCore } from '../agent/auditor-core';
import { PersonaType } from '../types';
import {
  assertAuditQuota,
  beginAudit,
  clientIp,
  RateLimitError,
} from './rate-limit';
import {
  TargetPolicyError,
  assertGoal,
  clampPublicMaxSteps,
  requestOriginFrom,
  resolvePublicTargetUrl,
} from './target-policy';

export class AuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AuthError';
  }
}

export type PublicAuditBody = {
  targetUrl?: string;
  goal?: string;
  persona?: PersonaType;
  maxSteps?: number;
  sessionHeaders?: Record<string, string>;
  sessionCookies?: Array<{ name: string; value: string; domain?: string; path?: string }>;
  bypassConsent?: boolean;
};

export async function runGuardedAudit(
  req: Request,
  body: PublicAuditBody,
  onProgress?: (event: { type: 'step' | 'finding' | 'complete' | 'status'; data: any }) => void
) {
  const authCtx = await getAuthenticatedContext(req);
  if (authCtx instanceof Response) throw new RateLimitError('API key rate limit exceeded.', Number(authCtx.headers.get('Retry-After')) || 60);
  if (!authCtx || authCtx.method === 'worker') throw new AuthError('Sign in to run an audit.');
  const ip = clientIp(req);

  // If no valid API key, apply standard free public IP quota
  if (authCtx.method !== 'api_key') {
    assertAuditQuota(ip);
  }

  const origin = requestOriginFrom(req);
  const targetUrl = await resolvePublicTargetUrl(body.targetUrl, origin);
  const goal = assertGoal(body.goal);
  const persona: PersonaType = body.persona || 'keyboard';
  const maxSteps = clampPublicMaxSteps(body.maxSteps);

  const release = beginAudit(authCtx.method === 'api_key' ? `key_${authCtx.keyId}` : ip);
  try {
    const auditor = new AuditorCore();
    const result = await auditor.runAudit(
      targetUrl,
      goal,
      persona,
      maxSteps,
      onProgress,
      {
        userId: authCtx.userId,
        extraHeaders: body.sessionHeaders,
        cookies: body.sessionCookies,
        bypassConsent: body.bypassConsent ?? true,
      }
    );
    return result;
  } catch (auditErr: any) {
    console.error('[Auditor Core] Audit execution failed:', auditErr.message);
    onProgress?.({ 
      type: 'status', 
      data: { error: auditErr.message || 'Audit execution halted', status: 'failed' } 
    });
    throw auditErr;
  } finally {
    release();
  }
}

export function publicErrorResponse(err: unknown): { status: number; body: Record<string, unknown> } {
  if (err instanceof AuthError) {
    return { status: 401, body: { error: err.message, code: 'unauthorized' } };
  }
  if (err instanceof TargetPolicyError) {
    return { status: 400, body: { error: err.message, code: err.code } };
  }
  if (err instanceof RateLimitError) {
    return {
      status: 429,
      body: { error: err.message, code: 'rate_limited', retryAfterSec: err.retryAfterSec },
    };
  }
  const message = err instanceof Error ? err.message : 'Audit failed';
  return { status: 500, body: { error: message, code: 'audit_failed' } };
}
