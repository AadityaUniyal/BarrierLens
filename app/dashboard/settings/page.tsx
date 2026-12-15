"use client";

import { useCallback, useEffect, useState } from "react";
import { KeyRound } from "lucide-react";
import { WebhookSettings } from "@/components/product/WebhookSettings";
import { Alert, Badge, Button, Card, CardHeader, Field, Input } from "@/components/ui";
import { Dialog } from "@/components/ui/dialog";
import { PageHeader } from "@/components/workspace/page-header";
import { SecretReveal } from "@/components/workspace/secret-reveal";
import { absoluteTime } from "@/components/workspace/format";

interface Key {
  id: string;
  name: string;
  key_prefix: string;
  scopes: string[];
  rate_limit_per_min: number;
  created_at: string;
}

const scopes = [
  { value: "audits:read", label: "Read audits", description: "List runs and read evidence" },
  { value: "audits:write", label: "Run audits", description: "Queue and cancel audits" },
] as const;

function ApiKeys() {
  const [keys, setKeys] = useState<Key[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [secret, setSecret] = useState("");
  const [selected, setSelected] = useState<string[]>(scopes.map((s) => s.value));
  const [toRevoke, setToRevoke] = useState<Key | null>(null);
  const [revoking, setRevoking] = useState(false);

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/integrations/api-keys", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to load keys");
      setKeys(Array.isArray(data.keys) ? data.keys : []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load keys");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function revoke() {
    if (!toRevoke) return;
    setRevoking(true);
    try {
      const response = await fetch(`/api/integrations/api-keys?id=${encodeURIComponent(toRevoke.id)}`, { method: "DELETE" });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || "Could not revoke key");
      }
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not revoke key");
    } finally {
      setRevoking(false);
      setToRevoke(null);
    }
  }

  return (
    <section aria-labelledby="keys-heading" className="grid gap-4">
      <div>
        <h2 id="keys-heading" className="m-0 text-xl font-semibold tracking-tight">
          API keys
        </h2>
        <p className="m-0 mt-1 text-sm text-fg-muted">For CI and scripts. A secret is shown once, when you create it.</p>
      </div>
      <div className="grid gap-6 lg:grid-cols-[22rem_1fr]">
        <Card className="h-fit">
          <CardHeader title="Create a key" headingLevel="h3" />
          <form
            className="grid gap-4 p-5"
            onSubmit={async (event) => {
              event.preventDefault();
              const form = event.currentTarget;
              const name = String(new FormData(form).get("name") || "").trim();
              if (!selected.length) {
                setError("Select at least one permission.");
                return;
              }
              setBusy(true);
              setError("");
              setSecret("");
              try {
                const response = await fetch("/api/integrations/api-keys", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ name, scopes: selected }),
                });
                const data = await response.json();
                if (!response.ok) throw new Error(data.error || "Unable to create key");
                setSecret(data.key.secretKey);
                form.reset();
                setSelected(scopes.map((s) => s.value));
                await load();
              } catch (e) {
                setError(e instanceof Error ? e.message : "Unable to create key");
              } finally {
                setBusy(false);
              }
            }}
          >
            <Field label="Key name">
              <Input name="name" placeholder="Staging CI" required maxLength={80} disabled={busy} />
            </Field>
            <fieldset className="m-0 grid gap-2 border-0 p-0">
              <legend className="mb-1.5 text-sm font-semibold">Permissions</legend>
              {scopes.map((scope) => (
                <label key={scope.value} className="flex items-start gap-3 rounded-md border border-border p-3 text-sm hover:bg-surface-hover">
                  <input
                    type="checkbox"
                    className="mt-0.5 size-4 shrink-0 accent-[var(--accent)]"
                    checked={selected.includes(scope.value)}
                    disabled={busy}
                    onChange={(e) =>
                      setSelected((current) => (e.target.checked ? [...current, scope.value] : current.filter((v) => v !== scope.value)))
                    }
                  />
                  <span>
                    <span className="font-semibold">{scope.label}</span> <code className="text-xs text-fg-muted">{scope.value}</code>
                    <span className="block text-fg-muted">{scope.description}</span>
                  </span>
                </label>
              ))}
            </fieldset>
            <Button type="submit" variant="primary" loading={busy}>
              Create API key
            </Button>
          </form>
        </Card>

        <div className="grid content-start gap-4">
          {error && <Alert tone="danger">{error}</Alert>}
          {secret && (
            <SecretReveal
              heading="Save your key securely."
              note="This value will not be shown again after you leave this page."
              secret={secret}
              copyLabel="Copy key"
              onDismiss={() => setSecret("")}
            />
          )}
          {loading ? (
            <p role="status" className="m-0 text-sm text-fg-muted">
              Loading keys…
            </p>
          ) : keys.length ? (
            <ul aria-label="Active API keys" className="m-0 grid list-none gap-3 p-0">
              {keys.map((key) => (
                <li key={key.id}>
                  <Card className="flex flex-wrap items-center justify-between gap-4 p-4">
                    <div className="min-w-0">
                      <h3 className="m-0 flex items-center gap-2 text-sm font-semibold">
                        <KeyRound className="size-4 text-fg-muted" aria-hidden="true" />
                        {key.name}
                      </h3>
                      <p className="m-0 mt-1 font-mono text-xs text-fg-muted">
                        {key.key_prefix}… · created {absoluteTime(key.created_at)}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {key.scopes.map((scope) => (
                          <Badge key={scope}>{scope}</Badge>
                        ))}
                        <Badge tone="info">{key.rate_limit_per_min} requests/min</Badge>
                      </div>
                    </div>
                    <Button size="sm" variant="ghost" onClick={() => setToRevoke(key)}>
                      Revoke
                      <span className="sr-only"> {key.name}</span>
                    </Button>
                  </Card>
                </li>
              ))}
            </ul>
          ) : (
            !error && <p className="m-0 rounded-lg border border-dashed border-border-strong px-4 py-6 text-sm text-fg-muted">No active API keys.</p>
          )}
        </div>
      </div>

      <Dialog
        open={toRevoke !== null}
        onClose={() => setToRevoke(null)}
        title={`Revoke ${toRevoke?.name ?? "key"}?`}
        description="Integrations using this key stop working immediately. This cannot be undone."
        footer={
          <>
            <Button variant="ghost" onClick={() => setToRevoke(null)}>
              Keep key
            </Button>
            <Button variant="danger" loading={revoking} onClick={() => void revoke()}>
              Revoke key
            </Button>
          </>
        }
      />
    </section>
  );
}

export default function SettingsPage() {
  return (
    <>
      <PageHeader title="Settings" description="Credentials and event delivery for your integrations." />
      <div className="grid gap-14">
        <ApiKeys />
        <WebhookSettings />
      </div>
    </>
  );
}
