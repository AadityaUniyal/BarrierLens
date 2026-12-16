"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Alert, Badge, Card, EmptyState, Select, Skeleton } from "@/components/ui";
import { PageHeader } from "@/components/workspace/page-header";
import { absoluteTime, hostOf, humanize } from "@/components/workspace/format";
import { useRuns } from "@/components/product/useRuns";
import { diffRuns, type FindingChange } from "@/lib/barrierlens/diff/run-diff";
import type { AuditRun } from "@/lib/barrierlens/types";

async function loadRun(id: string): Promise<AuditRun> {
  const response = await fetch(`/api/audit/${encodeURIComponent(id)}`, { cache: "no-store" });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Unable to load run");
  return data.run as AuditRun;
}

function ChangeList({ title, description, changes, runId, tone, empty }: {
  title: string;
  description: string;
  changes: FindingChange[];
  runId: string;
  tone: "danger" | "success" | "neutral";
  empty: string;
}) {
  const headingId = `${title.toLowerCase().replace(/\W+/g, "-")}-heading`;
  return (
    <section aria-labelledby={headingId}>
      <div className="mb-3 flex items-center gap-2">
        <h2 id={headingId} className="m-0 text-lg font-semibold tracking-tight">
          {title}
        </h2>
        <Badge tone={tone}>{changes.length}</Badge>
      </div>
      <p className="m-0 mb-3 text-sm text-fg-muted">{description}</p>
      {changes.length ? (
        <ul className="m-0 grid list-none gap-2 p-0">
          {changes.map((change) => (
            <li key={change.fingerprint}>
              <Link
                href={`/dashboard/runs/${encodeURIComponent(runId)}?finding=${encodeURIComponent(change.finding.id)}`}
                className="block rounded-md border border-border bg-surface px-4 py-3 hover:bg-surface-hover"
              >
                <span className="block text-sm font-semibold text-fg">{humanize(change.kind)}</span>
                <span className="block break-all font-mono text-xs text-fg-muted">{change.location}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="m-0 rounded-md border border-dashed border-border px-4 py-3 text-sm text-fg-muted">{empty}</p>
      )}
    </section>
  );
}

function CompareView() {
  const { id } = useParams<{ id: string }>();
  const params = useSearchParams();
  const router = useRouter();
  const { runs, loading: listLoading, error: listError } = useRuns();
  const [current, setCurrent] = useState<AuditRun | null>(null);
  const [baseline, setBaseline] = useState<AuditRun | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let live = true;
    loadRun(id).then((run) => live && setCurrent(run)).catch((e) => live && setError(e.message));
    return () => {
      live = false;
    };
  }, [id]);

  // Other completed runs of the same target, newest first.
  const candidates = useMemo(() => {
    if (!current) return [];
    return runs
      .filter((run) => run.id !== current.id && run.target_url === current.targetUrl && run.status === "completed")
      .sort((a, b) => (b.started_at || "").localeCompare(a.started_at || ""));
  }, [runs, current]);

  const baselineId = useMemo(() => {
    const requested = params.get("with");
    if (requested && candidates.some((run) => run.id === requested)) return requested;
    const earlier = candidates.find((run) => (run.started_at || "") < (current?.startedAt || ""));
    return earlier?.id ?? candidates[0]?.id ?? null;
  }, [params, candidates, current]);

  useEffect(() => {
    if (!baselineId) return;
    let live = true;
    setBaseline(null);
    loadRun(baselineId).then((run) => live && setBaseline(run)).catch((e) => live && setError(e.message));
    return () => {
      live = false;
    };
  }, [baselineId]);

  const diff = useMemo(() => (current && baseline ? diffRuns(baseline.findings ?? [], current.findings ?? []) : null), [current, baseline]);

  const back = (
    <Link href={`/dashboard/runs/${encodeURIComponent(id)}`} className="mb-4 inline-flex min-h-9 items-center gap-1.5 text-sm font-medium text-fg-muted hover:text-fg">
      <ArrowLeft className="size-4" aria-hidden="true" />
      Back to run
    </Link>
  );

  if (error || listError) {
    return (
      <>
        {back}
        <Alert tone="danger" title="Comparison unavailable">{error || listError}</Alert>
      </>
    );
  }
  if (!current || listLoading) {
    return (
      <>
        {back}
        <Skeleton className="mb-4 h-10 w-2/3" />
        <Skeleton className="h-40 w-full" />
      </>
    );
  }

  return (
    <>
      {back}
      <PageHeader
        title="Compare runs"
        description={
          <>
            What changed on <span className="font-mono">{hostOf(current.targetUrl)}</span> between two audits of the same target.
          </>
        }
      />

      {!candidates.length ? (
        <EmptyState
          title="Nothing to compare yet"
          description="Comparison needs another completed run of this exact URL. Audit it again after a change to see what was fixed and what is new."
        />
      ) : (
        <>
          <Card className="mb-8 p-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="baseline" className="mb-1.5 block text-sm font-semibold">
                  Earlier run
                </label>
                <Select
                  id="baseline"
                  value={baselineId ?? ""}
                  onChange={(event) => router.replace(`/dashboard/runs/${encodeURIComponent(id)}/compare?with=${encodeURIComponent(event.target.value)}`, { scroll: false })}
                >
                  {candidates.map((run) => (
                    <option key={run.id} value={run.id}>
                      {absoluteTime(run.started_at)} · {run.findings_count ?? 0} findings
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <p className="m-0 mb-1.5 text-sm font-semibold">This run</p>
                <p className="m-0 flex min-h-11 items-center text-sm text-fg-muted">
                  {absoluteTime(current.startedAt)} · {current.findings.length} findings
                </p>
              </div>
            </div>
            {baseline && (
              <dl className="m-0 mt-5 grid grid-cols-2 gap-4 border-t border-border pt-4 text-sm sm:grid-cols-3">
                <div>
                  <dt className="text-fg-muted">Steps</dt>
                  <dd className="m-0 font-mono">
                    {baseline.steps.length} → {current.steps.length}
                  </dd>
                </div>
                <div>
                  <dt className="text-fg-muted">Findings</dt>
                  <dd className="m-0 font-mono">
                    {baseline.findings.length} → {current.findings.length}
                  </dd>
                </div>
                <div>
                  <dt className="text-fg-muted">Keyboard sweep</dt>
                  <dd className="m-0">
                    {baseline.coverage?.keyboardSweep ?? "not recorded"} → {current.coverage?.keyboardSweep ?? "not recorded"}
                  </dd>
                </div>
              </dl>
            )}
          </Card>

          {!diff ? (
            <Skeleton className="h-40 w-full" />
          ) : (
            <div className="grid gap-8 lg:grid-cols-3">
              <ChangeList
                title="New"
                description="Found in this run, not in the earlier one."
                changes={diff.introduced}
                runId={current.id}
                tone="danger"
                empty="No new barriers."
              />
              <ChangeList
                title="Resolved"
                description="Found earlier, not found in this run."
                changes={diff.resolved}
                runId={baseline!.id}
                tone="success"
                empty="Nothing resolved."
              />
              <ChangeList
                title="Still present"
                description="Same kind of barrier on the same element in both runs."
                changes={diff.persisting}
                runId={current.id}
                tone="neutral"
                empty="No barriers carried over."
              />
            </div>
          )}
          <p className="m-0 mt-8 text-xs text-fg-muted">
            A barrier counts as the same when its kind and element match. &ldquo;Resolved&rdquo; means the barrier was not observed on this
            run&rsquo;s path; if the journey took different steps, it may not have been exercised.
          </p>
        </>
      )}
    </>
  );
}

export default function ComparePage() {
  return (
    <Suspense fallback={<Skeleton className="h-40 w-full" />}>
      <CompareView />
    </Suspense>
  );
}
