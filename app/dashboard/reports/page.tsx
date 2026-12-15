"use client";

import Link from "next/link";
import { Download, ExternalLink, FileText } from "lucide-react";
import { useRuns } from "@/components/product/useRuns";
import { Alert, Badge, Button, ButtonLink, Card, EmptyState, buttonClasses } from "@/components/ui";
import { PageHeader } from "@/components/workspace/page-header";
import { ListSkeleton, findingCountFor } from "@/components/workspace/rows";
import { absoluteTime, hostOf, runStatus } from "@/components/workspace/format";

export default function ReportsPage() {
  const { runs, findings, loading, error, reload } = useRuns();

  return (
    <>
      <PageHeader
        title="Reports"
        description="Draft VPAT 2.5 evaluations generated from completed runs. Each one states its tested scope; untested criteria stay marked as not evaluated."
      />
      <Alert tone="info" className="mb-6" title="Draft evaluations, not certifications">
        A report describes the checks performed on one recorded journey. Use it as evidence for a human reviewer, not as a claim of
        conformance.
      </Alert>

      {error ? (
        <Alert tone="danger" title="Reports could not be loaded">
          <p className="m-0">{error}</p>
          <Button size="sm" className="mt-3" onClick={() => void reload()}>
            Try again
          </Button>
        </Alert>
      ) : loading ? (
        <ListSkeleton rows={4} />
      ) : runs.length === 0 ? (
        <EmptyState
          icon={<FileText />}
          title="No reports yet"
          description="A report becomes available when an audit run completes."
          action={<ButtonLink href="/dashboard/audits/new" variant="primary">Start an audit</ButtonLink>}
        />
      ) : (
        <ul aria-label="Reports by run" className="m-0 grid list-none gap-3 p-0">
          {runs.map((run) => {
            const status = runStatus(run.status);
            const count = findingCountFor(run, findings);
            const complete = run.status === "completed";
            const when = run.started_at || run.created_at;
            return (
              <li key={run.id}>
                <Card className="flex flex-wrap items-center justify-between gap-4 p-5">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="m-0 text-base font-semibold">
                        <Link href={`/dashboard/runs/${encodeURIComponent(run.id)}`} className="underline-offset-4 hover:underline">
                          {run.target_name || hostOf(run.target_url) || "Recorded audit"}
                        </Link>
                      </h2>
                      <Badge tone={status.tone} dot>
                        {status.label}
                      </Badge>
                    </div>
                    <p className="m-0 mt-1 text-sm text-fg-muted">{run.goal_text}</p>
                    <p className="m-0 mt-1 text-xs text-fg-muted">
                      {absoluteTime(when)} · {count} {count === 1 ? "finding" : "findings"}
                    </p>
                  </div>
                  {complete ? (
                    <div className="flex flex-wrap gap-2">
                      <a className={buttonClasses({ size: "sm" })} href={`/api/audit/${encodeURIComponent(run.id)}/export`} target="_blank" rel="noopener noreferrer">
                        <ExternalLink aria-hidden="true" />
                        HTML report
                        <span className="sr-only">(opens in a new tab)</span>
                      </a>
                      <a className={buttonClasses({ size: "sm" })} href={`/api/audit/${encodeURIComponent(run.id)}/export?format=json`} download={`barrierlens-vpat-${run.id}.json`}>
                        <Download aria-hidden="true" />
                        VPAT JSON
                      </a>
                    </div>
                  ) : (
                    <p className="m-0 text-sm text-fg-muted">No report: the run is incomplete.</p>
                  )}
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
