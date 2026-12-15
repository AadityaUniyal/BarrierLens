"use client";

import { useCallback, useEffect, useState } from "react";
import { Globe, Pencil, ScanSearch, Trash2 } from "lucide-react";
import { useHydrated } from "./useHydrated";
import { Alert, Badge, Button, ButtonLink, Card, CardHeader, EmptyState, Field, Input, Select } from "@/components/ui";
import { Dialog } from "@/components/ui/dialog";
import { PageHeader, SectionHeading } from "@/components/workspace/page-header";
import { ListSkeleton } from "@/components/workspace/rows";

type Target = { id: string; name: string; origin: string; environment: string; verified_at: string | null };

const environments = [
  { value: "development", label: "Development" },
  { value: "staging", label: "Staging" },
  { value: "production", label: "Production" },
];

async function request(url: string, init?: RequestInit) {
  const response = await fetch(url, { cache: "no-store", ...init });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || "The request failed");
  return body;
}

function EditTarget({ target, onDone }: { target: Target; onDone: (changed: boolean) => void }) {
  const hydrated = useHydrated();
  const [name, setName] = useState(target.name);
  const [environment, setEnvironment] = useState(target.environment);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <form
      method="post"
      className="mt-4 grid gap-4 rounded-md border border-border bg-surface-raised p-4"
      onSubmit={async (event) => {
        event.preventDefault();
        setBusy(true);
        setError("");
        try {
          await request(`/api/websites/${encodeURIComponent(target.id)}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name, environment }),
          });
          onDone(true);
        } catch (cause) {
          setError(cause instanceof Error ? cause.message : "Target could not be updated");
          setBusy(false);
        }
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Target name">
          <Input value={name} onChange={(e) => setName(e.target.value)} required maxLength={80} disabled={busy} />
        </Field>
        <Field label="Environment">
          <Select value={environment} onChange={(e) => setEnvironment(e.target.value)} disabled={busy}>
            {environments.map((env) => (
              <option key={env.value} value={env.value}>
                {env.label}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      {error && <Alert tone="danger">{error}</Alert>}
      <div className="flex gap-2">
        <Button type="submit" variant="primary" size="sm" loading={busy} disabled={!hydrated}>
          Save changes
        </Button>
        <Button size="sm" variant="ghost" onClick={() => onDone(false)} disabled={busy}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

export function SavedTargets() {
  const hydrated = useHydrated();
  const [targets, setTargets] = useState<Target[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [toRemove, setToRemove] = useState<Target | null>(null);

  const load = useCallback(async () => {
    try {
      const body = await request("/api/websites");
      setTargets(Array.isArray(body.targets) ? body.targets : []);
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load saved targets");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function remove() {
    if (!toRemove) return;
    setRemoving(true);
    try {
      await request(`/api/websites/${encodeURIComponent(toRemove.id)}`, { method: "DELETE" });
      setToRemove(null);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Target could not be removed");
      setToRemove(null);
    } finally {
      setRemoving(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Targets"
        description="Origins you audit often, with the environment each one represents. Saving an origin does not verify that you own it."
      />

      <div className="grid gap-8 lg:grid-cols-[22rem_1fr]">
        <Card className="h-fit">
          <CardHeader title="Add a target" />
          <form
            method="post"
            className="grid gap-4 p-5"
            onSubmit={async (event) => {
              event.preventDefault();
              const form = event.currentTarget;
              const values = new FormData(form);
              setSaving(true);
              setError("");
              try {
                await request("/api/websites", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ name: values.get("name"), origin: values.get("origin"), environment: values.get("environment") }),
                });
                form.reset();
                await load();
              } catch (cause) {
                setError(cause instanceof Error ? cause.message : "Target could not be saved");
              } finally {
                setSaving(false);
              }
            }}
          >
            <Field label="Name">
              <Input name="name" required maxLength={80} placeholder="Checkout staging" disabled={saving} />
            </Field>
            <Field label="Website origin" hint="Scheme and host, for example https://staging.example.com">
              <Input name="origin" type="url" required placeholder="https://staging.example.com" disabled={saving} />
            </Field>
            <Field label="Environment">
              <Select name="environment" defaultValue="staging" disabled={saving}>
                {environments.map((env) => (
                  <option key={env.value} value={env.value}>
                    {env.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Button type="submit" variant="primary" loading={saving} disabled={!hydrated}>
              Save target
            </Button>
          </form>
        </Card>

        <section aria-labelledby="saved-heading" className="min-w-0">
          <SectionHeading id="saved-heading" title={loading ? "Saved targets" : `Saved targets (${targets.length})`} />
          {error && (
            <Alert tone="danger" className="mb-4" title="Something went wrong">
              <p className="m-0">{error}</p>
              <Button size="sm" className="mt-3" onClick={() => void load()}>
                Retry
              </Button>
            </Alert>
          )}
          {loading ? (
            <ListSkeleton rows={3} />
          ) : targets.length ? (
            <ul aria-label="Saved targets" className="m-0 grid list-none gap-3 p-0">
              {targets.map((target) => (
                <li key={target.id}>
                  <Card className="p-5">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="min-w-0">
                        <h3 className="m-0 text-base font-semibold">{target.name}</h3>
                        <p className="m-0 mt-1 break-all font-mono text-sm text-fg-muted">{target.origin}</p>
                        <div className="mt-2 flex flex-wrap gap-2">
                          <Badge>{target.environment}</Badge>
                          <Badge tone={target.verified_at ? "success" : "neutral"}>
                            {target.verified_at ? "Domain verified" : "Ownership unverified"}
                          </Badge>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <ButtonLink
                          href={`/dashboard/audits/new?url=${encodeURIComponent(target.origin)}&site=${encodeURIComponent(target.id)}`}
                          variant="primary"
                          size="sm"
                        >
                          <ScanSearch aria-hidden="true" />
                          Audit
                          <span className="sr-only"> {target.name}</span>
                        </ButtonLink>
                        <Button
                          size="sm"
                          aria-expanded={editing === target.id}
                          disabled={!hydrated}
                          onClick={() => setEditing(editing === target.id ? null : target.id)}
                        >
                          <Pencil aria-hidden="true" />
                          Edit
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => setToRemove(target)}>
                          <Trash2 aria-hidden="true" />
                          Remove
                        </Button>
                      </div>
                    </div>
                    {editing === target.id && (
                      <EditTarget
                        target={target}
                        onDone={(changed) => {
                          setEditing(null);
                          if (changed) void load();
                        }}
                      />
                    )}
                  </Card>
                </li>
              ))}
            </ul>
          ) : (
            !error && (
              <EmptyState
                icon={<Globe />}
                title="No saved targets"
                description="Add a staging or production origin. You can still audit any authorized URL directly."
              />
            )
          )}
        </section>
      </div>

      <Dialog
        open={toRemove !== null}
        onClose={() => setToRemove(null)}
        title={`Remove ${toRemove?.name ?? "target"}?`}
        description="Existing runs keep their evidence. A target linked to saved journeys cannot be removed."
        footer={
          <>
            <Button variant="ghost" onClick={() => setToRemove(null)}>
              Keep target
            </Button>
            <Button variant="danger" loading={removing} onClick={() => void remove()}>
              Remove target
            </Button>
          </>
        }
      />
    </>
  );
}
