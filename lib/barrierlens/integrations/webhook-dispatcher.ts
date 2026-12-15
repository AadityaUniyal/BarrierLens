import { sql } from '../../supabase/db';
import crypto from 'node:crypto';
import { parseWebhookUrl, postWebhook } from './webhook-transport';

export type WebhookEventType = 
  | 'audit.completed'
  | 'audit.failed'
  | 'trap.detected'
  | 'repair.verified'
  | 'pr.opened';

export interface WebhookDispatchResult {
  webhookId: string;
  url: string;
  success: boolean;
  httpStatus?: number;
  attempts: number;
  error?: string;
  deliveredAt: string;
}

export interface WebhookDispatcherSummary {
  event: WebhookEventType;
  totalSubscribers: number;
  successfulDispatches: number;
  failedDispatches: number;
  results: WebhookDispatchResult[];
}

/**
 * Enterprise Webhook Dispatcher
 * Dispatches HMAC-SHA256 signed event notifications to active subscribers
 * stored in the Supabase Postgres webhooks table, updating delivery metrics.
 */
export class WebhookDispatcher {
  /**
   * Computes an HMAC-SHA256 signature for a payload
   */
  signPayload(payload: any, secret: string): string {
    const str = typeof payload === 'string' ? payload : JSON.stringify(payload);
    return `sha256=${crypto.createHmac('sha256', secret).update(str).digest('hex')}`;
  }

  /**
   * Validates an HMAC-SHA256 signature
   */
  verifyPayloadSignature(payload: any, signature: string, secret: string): boolean {
    if (!signature || !secret) return false;
    const expected = this.signPayload(payload, secret);
    try {
      return crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
    } catch {
      return false;
    }
  }

  /**
   * Dispatches an event payload to all matching active webhooks in Neon DB
   */
  async dispatchEvent(
    eventType: WebhookEventType,
    eventData: Record<string, any>,
    targetUserId?: string,
    deliveryId?: string,
    deliveredWebhookIds: ReadonlySet<string> = new Set(),
    recordSuccess?: (result: WebhookDispatchResult) => Promise<void>,
  ): Promise<WebhookDispatcherSummary> {
    if (!targetUserId) throw new Error("Webhook delivery requires an owner identity");
    const timestamp = Date.now();
    const isoTimestamp = new Date(timestamp).toISOString();

    // 1. Query active webhooks from Neon Postgres
    let matchingHooks: Array<{
      id: string;
      user_id: string;
      url: string;
      secret: string;
      events: string[];
    }> = [];

    try {
      matchingHooks = await sql`
        SELECT id, user_id, url, secret, events FROM webhooks
        WHERE active = TRUE AND user_id = ${targetUserId}
          AND ${eventType} = ANY(events)`;
    } catch (err: any) {
      throw new Error('Webhook subscribers could not be loaded');
    }

    const results: WebhookDispatchResult[] = [];
    const previouslyDelivered = matchingHooks.filter(h => deliveredWebhookIds.has(h.id)).length;

    // 2. Dispatch to each registered webhook endpoint
    for (const hook of matchingHooks) {
      if (deliveredWebhookIds.has(hook.id)) continue;
      const result = await this.deliverWithRetry(hook, eventType, eventData, timestamp, deliveryId ? `${deliveryId}:${hook.id}` : undefined);
      results.push(result);
      if (result.success && recordSuccess) await recordSuccess(result);

      // 3. Update delivery stats in Neon
      try {
        await sql`
          UPDATE webhooks
          SET last_status = ${result.httpStatus || (result.success ? 200 : 500)},
              last_dispatched_at = NOW()
          WHERE id = ${hook.id};
        `;
      } catch {}
    }

    const successfulDispatches = results.filter(r => r.success).length + previouslyDelivered;

    return {
      event: eventType,
      totalSubscribers: matchingHooks.length,
      successfulDispatches,
      failedDispatches: results.filter(r => !r.success).length,
      results
    };
  }

  /**
   * Direct delivery with exponential backoff retry (up to 3 attempts)
   */
  async deliverWithRetry(
    hook: { id: string; url: string; secret: string },
    eventType: WebhookEventType,
    data: Record<string, any>,
    timestamp: number,
    deliveryId?: string
  ): Promise<WebhookDispatchResult> {
    const payload = {
      id: deliveryId || crypto.randomUUID(),
      event: eventType,
      timestamp,
      data
    };

    let payloadString = JSON.stringify(payload);
    try {
      const url = parseWebhookUrl(hook.url);
      if (url.hostname === 'hooks.slack.com') {
        payloadString = JSON.stringify({ text: `BarrierLens ${eventType}: ${String(data.targetUrl || '')}\nFindings: ${String(data.findingsCount ?? 'unknown')}\nDelivery: ${payload.id}` });
      } else if (url.hostname === 'discord.com' && url.pathname.startsWith('/api/webhooks/')) {
        payloadString = JSON.stringify({ content: `BarrierLens ${eventType}: ${String(data.targetUrl || '')}\nFindings: ${String(data.findingsCount ?? 'unknown')}\nDelivery: ${payload.id}` });
      }
    } catch {
      // The transport rejects malformed destinations and returns a failed delivery.
    }
    const signature = `sha256=${crypto.createHmac('sha256', hook.secret).update(payloadString).digest('hex')}`;

    let attempts = 0;
    let lastError: string | undefined;
    let lastStatus: number | undefined;

    while (attempts < 3) {
      attempts++;
      try {
        const res = await postWebhook(hook.url, payloadString, {
            'Content-Type': 'application/json',
            'User-Agent': 'BarrierLens-Webhook-Dispatcher/2.6.0',
            'X-BarrierLens-Event': eventType,
            'X-BarrierLens-Delivery': payload.id,
            'X-BarrierLens-Timestamp': String(timestamp),
            'X-BarrierLens-Signature': signature
        });
        lastStatus = res.status;

        if (res.ok) {
          return {
            webhookId: hook.id,
            url: hook.url,
            success: true,
            httpStatus: res.status,
            attempts,
            deliveredAt: new Date().toISOString()
          };
        } else {
          lastError = `HTTP ${res.status} ${res.statusText}`;
        }
      } catch (err: any) {
        lastError = err.message || 'Fetch failed';
      }

      // Exponential backoff delay
      if (attempts < 3) {
        await new Promise(r => setTimeout(r, 200 * Math.pow(2, attempts - 1)));
      }
    }

    return {
      webhookId: hook.id,
      url: hook.url,
      success: false,
      httpStatus: lastStatus,
      attempts,
      error: lastError,
      deliveredAt: new Date().toISOString()
    };
  }
}
