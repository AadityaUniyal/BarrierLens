"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Download, ExternalLink, RotateCcw, GitCompare } from "lucide-react";
import type { AuditRun, BarrierFinding } from "@/lib/barrierlens/types";
import { TriageControl } from "@/components/product/TriageControl";
import { Alert, Badge, ButtonLink, Card, EmptyState, Kbd, Skeleton, buttonClasses, cn } from "@/components/ui";
import { Tabs } from "@/components/ui/tabs";
import { Replay } from "@/components/workspace/replay";
import { PageHeader, Stat } from "@/components/workspace/page-header";
import {
  absoluteTime,
  hostOf,
  humanize,
  runStatus,
  severityBucket,
  severityMeta,
  stepLabel,
  trustTierLabel,
} from "@/components/workspace/format";

function Timeline({
  run,
  findings,
  selectedId,
  onSelect,
  activeStepIdx,
}: {
  run: AuditRun;
  findings: BarrierFinding[];
  selectedId?: string;
  onSelect: (id: string) => void;
  activeStepIdx?: number;
}) {
  return (
    <ol aria-label="Journey steps" className="journey-steps relative m-0 grid list-none gap-0 p-0">
      {run.steps.map((step, index) => {
        const related = findings.filter((f) => f.stepIdx === step.idx);
        const last = index === run.steps.length - 1;
        return (
          <li
            key={step.idx}
            aria-current={step.idx === activeStepIdx ? "step" : undefined}
            className={cn("relative grid grid-cols-[2rem_1fr] gap-3 rounded-md pb-5", step.idx === activeStepIdx && "bg-accent-soft/60 outline outline-2 outline-offset-4 outline-accent")}
          >
            {/* The focus path: a line between steps, a node per step, red where a barrier was observed. */}
            {!last && <span aria-hidden="true" className="absolute left-4 top-8 bottom-0 w-0.5 -translate-x-1/2 bg-accent/60" />}
            <span
              aria-hidden="true"
              className={cn(
                "relative z-10 mt-0.5 inline-flex size-8 items-center justify-center rounded-full border-2 font-mono text-xs font-semibold",
                related.length
                  ? "border-danger-text bg-danger-soft text-danger-text"
                  : "border-accent bg-surface text-fg",
              )}
            >
              {String(step.idx).padStart(2, "0")}
            </span>
            <div className="min-w-0">
              <p className="m-0 text-sm font-semibold text-fg">
                <span className="sr-only">Step {step.idx}: </span>
                {stepLabel(step)}
              </p>
              <p className="m-0 mt-0.5 break-all font-mono text-xs text-fg-muted">
                {step.activeElementAfter || step.targetSelector || "Element not recorded"}
              </p>
              {step.observationInterrupted && (
                <p className="m-0 mt-1 text-xs text-warning">Page navigated during observation; announcement checks for this step are incomplete.</p>
              )}
              {related.length > 0 && (
                <ul className="m-0 mt-2 flex list-none flex-wrap gap-1.5 p-0">
                  {related.map((finding) => (
                    <li key={finding.id}>
                      <button
                        type="button"
                        onClick={() => onSelect(finding.id)}
                        aria-pressed={finding.id === selectedId}
                        className={cn(
                          "inline-flex min-h-8 items-center rounded-full border px-3 text-xs font-semibold transition-colors",
                          finding.id === selectedId
                            ? "border-danger-text bg-danger-soft text-danger-text"
                            : "border-danger-border bg-surface text-danger-text hover:bg-danger-soft",
                        )}
                      >
                        {finding.title}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function sweepLabel(state?: "complete" | "partial" | "failed") {
  if (state === "complete") return "Complete";
  if (state === "partial") return "Partial";
  if (state === "failed") return "Failed";
  return "Not recorded";
}

function FindingDetail({ finding }: { finding: BarrierFinding }) {
  const severity = severityMeta[severityBucket(finding.severity)];
  const [copied, setCopied] = useState(false);

  const tabs = [
    { id: "review", label: "Review", content: <TriageControl key={finding.id} findingId={finding.id} /> },
    {
      id: "evidence",
      label: "Detector data",
      content: (
        <pre className="m-0 max-h-96 overflow-auto rounded-md border border-border bg-surface-sunken p-4 text-xs leading-relaxed">
          {JSON.stringify(finding.evidence, null, 2)}
        </pre>
      ),
    },
    ...(finding.certificate
      ? [
          {
            id: "certificate",
            label: "Certificate",
            content: (
              <pre className="m-0 max-h-96 overflow-auto rounded-md border border-border bg-surface-sunken p-4 text-xs leading-relaxed">
                {JSON.stringify(finding.certificate, null, 2)}
              </pre>
            ),
          },
        ]
      : []),
  ];

  return (
    <Card aria-labelledby="finding-title" id="finding-detail">
      <div className="border-b border-border p-5">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={severity.tone} dot>
            {severity.label}
          </Badge>
          <Badge>{humanize(finding.kind)}</Badge>
          <span className="text-xs text-fg-muted">Step {finding.stepIdx || "—"}</span>
        </div>
        <h2 id="finding-title" className="m-0 mt-3 text-xl font-semibold tracking-tight">
          {finding.title}
        </h2>
        <p className="m-0 mt-2 text-sm text-fg">{finding.summary}</p>
      </div>
      <dl className="m-0 grid gap-x-6 gap-y-3 border-b border-border p-5 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-fg-muted">Evidence</dt>
          <dd className="m-0 font-medium">{trustTierLabel[finding.trustTier] ?? finding.trustTier}</dd>
        </div>
        <div>
          <dt className="text-fg-muted">WCAG criteria</dt>
          <dd className="m-0 font-medium">{finding.wcagRules?.length ? finding.wcagRules.join(", ") : "Needs review"}</dd>
        </div>
        {typeof finding.confidence === "number" && (
          <div>
            <dt className="text-fg-muted">Detector confidence</dt>
            <dd className="m-0 font-mono font-medium">{Math.round(finding.confidence * 100)}%</dd>
          </div>
        )}
        {finding.selector && (
          <div className="sm:col-span-2">
            <dt className="text-fg-muted">Affected element</dt>
            <dd className="m-0 mt-1 flex items-start gap-2">
              <code className="min-w-0 flex-1 break-all rounded-md border border-border bg-surface-sunken px-3 py-2 text-xs">{finding.selector}</code>
              <button
                type="button"
                className={buttonClasses({ size: "sm" })}
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(finding.selector ?? "");
                    setCopied(true);
                    setTimeout(() => setCopied(false), 2000);
                  } catch {
                    setCopied(false);
                  }
                }}
              >
                {copied ? "Copied" : "Copy"}
                <span className="sr-only"> selector</span>
              </button>
            </dd>
          </div>
        )}
      </dl>
      <div className="p-5">
        <Tabs key={finding.id} label="Finding details" items={tabs} />
      </div>
    </Card>
  );
}

function RunView() {
  const { id } = useParams<{ id: string }>();
  const params = useSearchParams();
  const router = useRouter();
  const findingParam = params.get("finding");
  const [run, setRun] = useState<AuditRun | null>(null);
  const [error, setError] = useState("");
  const [replayIndex, setReplayIndex] = useState(0);

  useEffect(() => {
    let live = true;
    fetch(`/api/audit/${encodeURIComponent(id)}`, { cache: "no-store" })
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) throw new Error(data.error || "Unable to load run");
        if (live) setRun(data.run);
      })
      .catch((e) => live && setError(e instanceof Error ? e.message : "Unable to load run"));
    return () => {
      live = false;
    };
  }, [id]);

  const findings = useMemo(() => (Array.isArray(run?.findings) ? run.findings : []), [run]);
  const selectedIndex = Math.max(0, findings.findIndex((f) => f.id === findingParam));
  const selected = findings[selectedIndex];

  const select = useCallback(
    (findingId: string) => {
      router.replace(`/dashboard/runs/${encodeURIComponent(id)}?finding=${encodeURIComponent(findingId)}`, { scroll: false });
      requestAnimationFrame(() => {
        const detail = document.getElementById("finding-detail");
        if (detail && detail.getBoundingClientRect().top > window.innerHeight) {
          detail.scrollIntoView({
            behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
            block: "start",
          });
        }
      });
    },
    [id, router],
  );

  // j / k (and ↓ / ↑) step through findings when focus is not in a form control.
  useEffect(() => {
    if (findings.length === 0) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target && (target.closest("input, textarea, select, [contenteditable=true], [role=tablist]"))) return;
      const next =
        event.key === "j" || event.key === "ArrowDown" ? selectedIndex + 1 : event.key === "k" || event.key === "ArrowUp" ? selectedIndex - 1 : null;
      if (next === null || next < 0 || next >= findings.length) return;
      event.preventDefault();
      select(findings[next].id);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [findings, selectedIndex, select]);

  if (error) {
    return (
      <>
        <BackLink />
        <Alert tone="danger" title="This run could not be opened">
          {error}
        </Alert>
      </>
    );
  }

  if (!run) {
    return (
      <div role="status" className="grid gap-4">
        <span className="sr-only">Loading saved evidence</span>
        <Skeleton className="h-8 w-2/3" />
        <Skeleton className="h-4 w-1/2" />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
        <Skeleton className="h-96" />
      </div>
    );
  }

  const status = runStatus(run.status);
  const interrupted = run.steps.filter((s) => s.observationInterrupted).length;
  const rerunHref = `/dashboard/audits/new?${new URLSearchParams({
    url: run.targetUrl,
    ...(run.websiteId ? { site: run.websiteId } : {}),
  }).toString()}`;

  return (
    <>
      <BackLink />
      <PageHeader
        meta={
          <>
            <Badge tone={status.tone} dot>
              {status.label}
            </Badge>
            <Badge>{humanize(run.persona)} persona</Badge>
            <span className="text-sm text-fg-muted">{absoluteTime(run.startedAt)}</span>
          </>
        }
        title={run.goal}
        description={
          <a href={run.targetUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-mono text-sm text-fg-muted underline-offset-4 hover:text-fg hover:underline">
            {hostOf(run.targetUrl)}
            <ExternalLink className="size-3.5" aria-hidden="true" />
            <span className="sr-only">(opens target site in a new tab)</span>
          </a>
        }
        actions={
          <>
            <a className={buttonClasses()} href={`/api/audit/${encodeURIComponent(run.id)}/export`} target="_blank" rel="noopener noreferrer">
              <ExternalLink aria-hidden="true" />
              Report
              <span className="sr-only">(opens in a new tab)</span>
            </a>
            <a className={buttonClasses()} href={`/api/audit/${encodeURIComponent(run.id)}/export?format=json`} download={`barrierlens-${run.id}.json`}>
              <Download aria-hidden="true" />
              JSON
            </a>
            <a className={buttonClasses()} href={`/api/audit/${encodeURIComponent(run.id)}/export?format=playwright`} download={`barrierlens-${run.id}.spec.ts`}>
              <Download aria-hidden="true" />
              Playwright tests
            </a>
            <ButtonLink href={`/dashboard/runs/${encodeURIComponent(run.id)}/compare`}>
              <GitCompare aria-hidden="true" />
              Compare
            </ButtonLink>
            <ButtonLink href={rerunHref} variant="primary">
              <RotateCcw aria-hidden="true" />
              Audit again
            </ButtonLink>
          </>
        }
      />

      <dl className="m-0 mb-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Steps recorded" value={run.steps.length} />
        <Stat label="Findings" value={findings.length} />
        <Stat label="Interrupted observations" value={interrupted} hint={interrupted ? "Checks skipped on those steps" : "None"} />
        <Stat label="Keyboard sweep" value={sweepLabel(run.coverage?.keyboardSweep)} hint={run.coverage?.forwardPresses ? `${run.coverage.forwardPresses} Tab presses` : "Not recorded"} />
      </dl>

      {run.coverage?.keyboardSweep === "partial" && (
        <Alert tone="warning" title="Keyboard sweep incomplete" className="mb-8">
          The page needed more than {run.coverage.pressLimit} Tab presses, so the sweep stopped before covering it. Keyboard traps
          and unreachable controls were not checked on this page; their absence here is not evidence.
        </Alert>
      )}
      {run.coverage?.keyboardSweep === "failed" && (
        <Alert tone="warning" title="Keyboard sweep did not run" className="mb-8">
          Keyboard traps and unreachable controls were not checked on this page. Other findings are unaffected.
        </Alert>
      )}

      {run.steps.length > 0 && (
        <Replay run={run} findings={findings} index={Math.min(replayIndex, run.steps.length - 1)} onIndexChange={setReplayIndex} onSelectFinding={select} />
      )}

      <div className="grid gap-8 lg:grid-cols-[minmax(16rem,22rem)_1fr]">
        <section aria-labelledby="timeline-heading" className="min-w-0">
          <h2 id="timeline-heading" className="m-0 text-lg font-semibold tracking-tight">
            Journey timeline
          </h2>
          <p className="m-0 mb-5 mt-1 text-sm text-fg-muted">Focus movements in the order they were recorded.</p>
          {run.steps.length ? (
            <Timeline run={run} findings={findings} selectedId={selected?.id} onSelect={select} activeStepIdx={run.steps[replayIndex]?.idx} />
          ) : (
            <p className="m-0 text-sm text-fg-muted">No steps were recorded.</p>
          )}
        </section>

        <section aria-labelledby="findings-heading" className="min-w-0">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 id="findings-heading" className="m-0 text-lg font-semibold tracking-tight">
                Findings
              </h2>
              {findings.length > 1 && (
                <p className="m-0 mt-1 text-sm text-fg-muted">
                  <Kbd>j</Kbd> / <Kbd>k</Kbd> to move between findings
                </p>
              )}
            </div>
          </div>
          {findings.length ? (
            <div className="grid gap-4">
              <ul aria-label="Findings in this run" className="m-0 flex list-none gap-2 overflow-x-auto p-0 pb-1">
                {findings.map((finding, index) => {
                  const severity = severityMeta[severityBucket(finding.severity)];
                  const active = index === selectedIndex;
                  return (
                    <li key={finding.id} className="shrink-0">
                      <button
                        type="button"
                        aria-pressed={active}
                        onClick={() => select(finding.id)}
                        className={cn(
                          "grid min-h-11 max-w-64 gap-0.5 rounded-md border px-3 py-2 text-left transition-colors",
                          active ? "border-accent bg-accent-soft" : "border-border bg-surface hover:bg-surface-hover",
                        )}
                      >
                        <span className="truncate text-sm font-semibold text-fg">{finding.title}</span>
                        <span className="text-xs text-fg-muted">
                          {severity.label} · step {finding.stepIdx || "—"}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              {selected && <FindingDetail finding={selected} />}
            </div>
          ) : (
            <EmptyState
              title="No findings recorded"
              description="This run observed no barriers on the steps it exercised. That does not establish conformance; review the steps and complete manual checks."
            />
          )}
        </section>
      </div>

      <p className="m-0 mt-10 border-t border-border pt-4 text-xs text-fg-muted">
        A run describes the checks performed on this journey only. Reports are draft evaluations, not legal certifications, and
        untested criteria remain unevaluated.
      </p>
    </>
  );
}

function BackLink() {
  return (
    <Link href="/dashboard/runs" className="mb-4 inline-flex min-h-9 items-center gap-1.5 text-sm font-medium text-fg-muted hover:text-fg">
      <ArrowLeft className="size-4" aria-hidden="true" />
      All runs
    </Link>
  );
}

export default function RunPage() {
  return (
    <Suspense fallback={<p role="status">Loading saved evidence…</p>}>
      <RunView />
    </Suspense>
  );
}
