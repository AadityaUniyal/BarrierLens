"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Info } from "lucide-react";
import { useHydrated } from "@/components/product/useHydrated";
import { Alert, Button, Card, Field, Input, Select, Textarea } from "@/components/ui";
import { PageHeader } from "@/components/workspace/page-header";

type Target = { id: string; name: string; origin: string; environment: string };

const GOAL_LIMIT = 500;
const examples = [
  "Add a product to the cart and reach the checkout summary",
  "Open the sign-up dialog, complete it and close it again",
  "Use the main menu to reach the pricing page",
];

function NewAuditForm() {
  const params = useSearchParams();
  const router = useRouter();
  const hydrated = useHydrated();
  const [url, setUrl] = useState(params.get("url") || "");
  const [siteId, setSiteId] = useState(params.get("site") || "");
  const [goal, setGoal] = useState("");
  const [targets, setTargets] = useState<Target[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let live = true;
    fetch("/api/websites", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { targets: [] }))
      .then((body) => live && setTargets(Array.isArray(body.targets) ? body.targets : []))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/audit/enqueue", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetUrl: url, websiteId: siteId || undefined, goal, persona: "keyboard", maxSteps: 8 }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to queue audit");
      router.push(`/dashboard/jobs/${encodeURIComponent(data.jobId)}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Audit could not be queued");
      setBusy(false);
    }
  }

  const linkedTarget = targets.find((t) => t.id === siteId);

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_18rem]">
      {/* method=post keeps field values out of the URL if submitted before hydration. */}
      <form method="post" onSubmit={submit} className="grid content-start gap-6">
        {error && (
          <Alert tone="danger" title="The audit was not queued">
            {error}
          </Alert>
        )}
        <Card className="grid gap-6 p-6">
          {targets.length > 0 && (
            <Field label="Saved target" hint="Optional. Linking a target groups its runs together.">
              <Select
                value={siteId}
                disabled={busy}
                onChange={(e) => {
                  const target = targets.find((t) => t.id === e.target.value);
                  setSiteId(e.target.value);
                  if (target) setUrl(target.origin);
                }}
              >
                <option value="">None (standalone audit)</option>
                {targets.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} · {t.environment}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          <Field
            label="Website URL"
            hint={linkedTarget ? `Linked to “${linkedTarget.name}”. Editing the URL makes this a standalone audit.` : "The page where the journey starts."}
            required
          >
            <Input
              id="target"
              type="url"
              value={url}
              onChange={(e) => {
                setUrl(e.target.value);
                setSiteId("");
              }}
              placeholder="https://staging.example.com"
              disabled={busy}
            />
          </Field>
          <Field
            label="What should a user be able to do?"
            hint={`One task, in plain words. ${goal.length}/${GOAL_LIMIT} characters.`}
            required
          >
            <Textarea
              id="goal"
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              placeholder={examples[0]}
              maxLength={GOAL_LIMIT}
              rows={3}
              disabled={busy}
            />
          </Field>
          <div className="flex flex-wrap gap-2" aria-label="Example goals" role="group">
            {examples.map((example) => (
              <button
                key={example}
                type="button"
                disabled={busy}
                onClick={() => setGoal(example)}
                className="min-h-9 rounded-full border border-border bg-surface-raised px-3 text-left text-xs text-fg-muted hover:border-border-strong hover:text-fg"
              >
                <span className="sr-only">Use example: </span>
                {example}
              </button>
            ))}
          </div>
          <label className="flex items-start gap-3 rounded-md border border-border bg-surface-raised p-4 text-sm">
            <input type="checkbox" required disabled={busy} className="mt-0.5 size-5 shrink-0 accent-[var(--accent)]" />
            <span>I am authorized to test this site, and I understand the auditor will press keys and activate controls on it.</span>
          </label>
        </Card>
        <div className="flex flex-wrap items-center gap-4">
          <Button type="submit" variant="primary" size="lg" loading={busy} disabled={!hydrated}>
            {busy ? "Queuing audit…" : "Run keyboard audit"}
          </Button>
          <p className="m-0 text-sm text-fg-muted">Up to 8 steps · usually under a minute</p>
        </div>
      </form>

      <aside aria-labelledby="scope-heading" className="grid content-start gap-4 text-sm">
        <div className="rounded-lg border border-border bg-surface-raised p-5">
          <h2 id="scope-heading" className="m-0 flex items-center gap-2 text-sm font-semibold">
            <Info className="size-4 text-info" aria-hidden="true" />
            What this audit checks
          </h2>
          <ul className="m-0 mt-3 grid gap-2 pl-5 text-fg-muted">
            <li>Keyboard traps and focus that loops back</li>
            <li>Controls that cannot be reached with Tab</li>
            <li>Missing or misleading accessible names</li>
            <li>Page changes that are never announced</li>
          </ul>
        </div>
        <p className="m-0 px-1 text-fg-muted">
          Results cover only the steps the worker exercised. Private network addresses are rejected. Use staging where you can.
        </p>
      </aside>
    </div>
  );
}

export default function NewAuditPage() {
  return (
    <>
      <PageHeader title="New audit" description="Describe one journey. The worker explores it with the keyboard and records every step." />
      <Suspense fallback={<p role="status">Loading form…</p>}>
        <NewAuditForm />
      </Suspense>
    </>
  );
}
