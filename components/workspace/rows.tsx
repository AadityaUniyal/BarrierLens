"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { Badge } from "@/components/ui/surface";
import type { FindingSummary, RunSummary } from "@/components/product/useRuns";
import {
  absoluteTime,
  hostOf,
  humanize,
  runStatus,
  severityBucket,
  severityMeta,
  timeAgo,
  triageStatus,
} from "./format";

/** A list whose rows are whole-row links: one tab stop per row, chevron as the affordance. */
export function RowList({ label, children }: { label: string; children: ReactNode }) {
  return (
    <ul aria-label={label} className="m-0 list-none divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface p-0 shadow-sm">
      {children}
    </ul>
  );
}

function RowLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <li>
      <Link
        href={href}
        className="group flex items-center gap-4 px-4 py-3.5 transition-colors hover:bg-surface-hover focus-visible:-outline-offset-3 sm:px-5"
      >
        <div className="min-w-0 flex-1">{children}</div>
        <ChevronRight className="size-4 shrink-0 text-fg-subtle transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
      </Link>
    </li>
  );
}

export function findingCountFor(run: RunSummary, findings: FindingSummary[]) {
  return typeof run.findings_count === "number" ? run.findings_count : findings.filter((f) => f.run_id === run.id).length;
}

export function RunRow({ run, findings }: { run: RunSummary; findings: FindingSummary[] }) {
  const status = runStatus(run.status);
  const count = findingCountFor(run, findings);
  const when = run.started_at || run.created_at;
  return (
    <RowLink href={`/dashboard/runs/${encodeURIComponent(run.id)}`}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="truncate font-semibold text-fg">{run.target_name || hostOf(run.target_url) || "Recorded audit"}</span>
        {run.target_environment && <Badge>{run.target_environment}</Badge>}
        <Badge tone={status.tone} dot>
          {status.label}
        </Badge>
      </div>
      <p className="m-0 mt-1 truncate text-sm text-fg-muted">{run.goal_text}</p>
      <p className="m-0 mt-1 text-xs text-fg-muted">
        <time dateTime={when} title={absoluteTime(when)}>
          {timeAgo(when)}
        </time>
        {" · "}
        <span className={count > 0 ? "font-semibold text-fg" : undefined}>
          {count} {count === 1 ? "finding" : "findings"}
        </span>
        {" · "}
        <span className="font-mono">{hostOf(run.target_url)}</span>
      </p>
    </RowLink>
  );
}

export function JobRow({ job }: { job: RunSummary }) {
  const status = runStatus(job.status);
  return (
    <RowLink href={`/dashboard/jobs/${encodeURIComponent(job.id)}`}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="truncate font-semibold text-fg">{hostOf(job.target_url) || "Audit job"}</span>
        <Badge tone={status.tone} dot>
          {status.label}
        </Badge>
      </div>
      <p className="m-0 mt-1 truncate text-sm text-fg-muted">{job.goal_text}</p>
    </RowLink>
  );
}

export function selectorOf(finding: FindingSummary): string | null {
  const selector = finding.evidence?.selector ?? finding.evidence?.targetSelector;
  return typeof selector === "string" && selector.trim() ? selector.trim() : null;
}

export function FindingRow({ finding }: { finding: FindingSummary }) {
  const severity = severityMeta[severityBucket(finding.severity)];
  const triage = triageStatus(finding.status);
  const selector = selectorOf(finding);
  return (
    <RowLink href={`/dashboard/runs/${encodeURIComponent(finding.run_id)}?finding=${encodeURIComponent(finding.id)}`}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="font-semibold text-fg">{humanize(finding.kind)}</span>
        <Badge tone={severity.tone} dot>
          {severity.label}
        </Badge>
        <Badge tone={triage.tone}>{triage.label}</Badge>
      </div>
      {selector && <p className="m-0 mt-1 truncate font-mono text-xs text-fg-muted">{selector}</p>}
      {finding.wcag && finding.wcag.length > 0 && (
        <p className="m-0 mt-1 text-xs text-fg-muted">WCAG {finding.wcag.join(", ")}</p>
      )}
    </RowLink>
  );
}

export function ListSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div role="status" className="grid gap-px overflow-hidden rounded-lg border border-border bg-border">
      <span className="sr-only">Loading</span>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} aria-hidden="true" className="grid gap-2 bg-surface px-5 py-4">
          <span className="block h-4 w-1/3 animate-pulse rounded bg-surface-hover" />
          <span className="block h-3 w-2/3 animate-pulse rounded bg-surface-hover" />
        </div>
      ))}
    </div>
  );
}
