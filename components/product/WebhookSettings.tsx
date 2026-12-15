"use client";

import { useCallback, useEffect, useState } from "react";
import { Webhook } from "lucide-react";
import { useHydrated } from "./useHydrated";
import { Alert, Badge, Button, Card, CardHeader, Field, Input } from "@/components/ui";
import { Dialog } from "@/components/ui/dialog";
import { SecretReveal } from "@/components/workspace/secret-reveal";
import { absoluteTime } from "@/components/workspace/format";

type Hook = {
  id: string;
  url: string;
  events: string[];
  active: boolean;
  last_status: number | null;
  last_dispatched_at: string | null;
};

export function WebhookSettings() {
  const hydrated = useHydrated();
  const [hooks, setHooks] = useState<Hook[]>([]);
  const [url, setUrl] = useState("");
  const [secret, setSecret] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [toRemove, setToRemove] = useState<Hook | null>(null);

  const refresh = useCallback(async () => {
    try {
      const response = await fetch("/api/integrations/webhooks", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not load webhooks");
      setHooks(Array.isArray(data.webhooks) ? data.webhooks : []);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load webhooks");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function create(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setSecret("");
    try {
      const response = await fetch("/api/integrations/webhooks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url, events: ["audit.completed"] }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not create webhook");
      setSecret(data.secret);
      setUrl("");
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not create webhook");
    } finally {
      setBusy(false);
    }
  }

  async function update(hook: Hook, remove = false) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(
        remove ? `/api/integrations/webhooks?id=${encodeURIComponent(hook.id)}` : "/api/integrations/webhooks",
        {
          method: remove ? "DELETE" : "PATCH",
          headers: { "Content-Type": "application/json" },
          ...(remove ? {} : { body: JSON.stringify({ id: hook.id, active: !hook.active }) }),
        },
      );
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || "Could not update webhook");
      }
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update webhook");
    } finally {
      setBusy(false);
      if (remove) setToRemove(null);
    }
  }

  return (
    <section aria-labelledby="webhooks-title" className="grid gap-4">
      <div>
        <h2 id="webhooks-title" className="m-0 text-xl font-semibold tracking-tight">
          Audit webhooks
        </h2>
        <p className="m-0 mt-1 text-sm text-fg-muted">
          Receive a signed <code>audit.completed</code> event. Verify each delivery with the signing secret and deduplicate by delivery ID.
        </p>
      </div>
      <div className="grid gap-6 lg:grid-cols-[22rem_1fr]">
        <Card className="h-fit">
          <CardHeader title="Add an endpoint" headingLevel="h3" />
          <form method="post" onSubmit={create} className="grid gap-4 p-5">
            <Field label="Endpoint URL" hint="Public HTTPS on port 443.">
              <Input
                type="url"
                value={url}
                onChange={(event) => setUrl(event.target.value)}
                placeholder="https://example.com/barrierlens-events"
                required
                maxLength={2048}
                disabled={!hydrated || busy}
              />
            </Field>
            <Button type="submit" variant="primary" loading={busy} disabled={!hydrated}>
              Add webhook
            </Button>
          </form>
        </Card>

        <div className="grid content-start gap-4">
          {error && <Alert tone="danger">{error}</Alert>}
          {secret && (
            <SecretReveal
              heading="Save the signing secret."
              note="It will not be shown again."
              secret={secret}
              copyLabel="Copy secret"
              onDismiss={() => setSecret("")}
            />
          )}
          {loading ? (
            <p role="status" className="m-0 text-sm text-fg-muted">
              Loading webhooks…
            </p>
          ) : hooks.length ? (
            <ul aria-label="Webhook endpoints" className="m-0 grid list-none gap-3 p-0">
              {hooks.map((hook) => (
                <li key={hook.id}>
                  <Card className="flex flex-wrap items-center justify-between gap-4 p-4">
                    <div className="min-w-0">
                      <h3 className="m-0 flex items-center gap-2 break-all font-mono text-sm font-semibold">
                        <Webhook className="size-4 shrink-0 text-fg-muted" aria-hidden="true" />
                        {hook.url}
                      </h3>
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        <Badge tone={hook.active ? "success" : "neutral"} dot>
                          {hook.active ? "Active" : "Paused"}
                        </Badge>
                        {hook.events.map((event) => (
                          <Badge key={event}>{event}</Badge>
                        ))}
                      </div>
                      {hook.last_dispatched_at && (
                        <p className="m-0 mt-2 text-xs text-fg-muted">
                          Last delivery {absoluteTime(hook.last_dispatched_at)} · HTTP {hook.last_status ?? "unknown"}
                        </p>
                      )}
                    </div>
                    <div className="flex gap-2">
                      <Button size="sm" disabled={busy} onClick={() => void update(hook)}>
                        {hook.active ? "Pause" : "Resume"}
                      </Button>
                      <Button size="sm" variant="ghost" disabled={busy} onClick={() => setToRemove(hook)}>
                        Remove
                      </Button>
                    </div>
                  </Card>
                </li>
              ))}
            </ul>
          ) : (
            !error && <p className="m-0 rounded-lg border border-dashed border-border-strong px-4 py-6 text-sm text-fg-muted">No webhooks configured.</p>
          )}
        </div>
      </div>

      <Dialog
        open={toRemove !== null}
        onClose={() => setToRemove(null)}
        title="Remove this webhook?"
        description={toRemove ? `Deliveries to ${toRemove.url} stop immediately.` : undefined}
        footer={
          <>
            <Button variant="ghost" onClick={() => setToRemove(null)}>
              Keep webhook
            </Button>
            <Button variant="danger" loading={busy} onClick={() => toRemove && void update(toRemove, true)}>
              Remove webhook
            </Button>
          </>
        }
      />
    </section>
  );
}
