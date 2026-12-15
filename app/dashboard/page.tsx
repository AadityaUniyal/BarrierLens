"use client";

import Link from "next/link";
import { useMemo } from "react";
import { ArrowRight, Globe, Plus, ScanSearch, ShieldCheck } from "lucide-react";
import { useRuns } from "@/components/product/useRuns";
import { Alert, Badge, Button, ButtonLink, Card, FocusPath } from "@/components/ui";
import { PageHeader, SectionHeading, Stat } from "@/components/workspace/page-header";
import { FindingRow, JobRow, ListSkeleton, RowList, RunRow, findingCountFor } from "@/components/workspace/rows";
import { severityBucket } from "@/components/workspace/format";

const severityRank = { critical: 0, serious: 1, moderate: 2, low: 3 } as const;

function GettingStarted() {
  const steps = [
    { Icon: Globe, title: "Save a target", body: "Add a staging or production origin you are authorized to test.", href: "/dashboard/targets", cta: "Add a target" },
    { Icon: ScanSearch, title: "Audit a journey", body: "Describe one task, such as checkout. The worker explores it with the keyboard.", href: "/dashboard/audits/new", cta: "Start an audit" },
    { Icon: ShieldCheck, title: "Review the evidence", body: "Each finding links to the step that produced it, so you can reproduce it.", href: "/#demo", cta: "See the example" },
  ];
  return (
    <Card className="overflow-hidden">
      <div className="grid gap-0 lg:grid-cols-[1fr_22rem]">
        <div className="p-6 sm:p-8">
          <Badge tone="accent">Getting started</Badge>
          <h2 className="m-0 mt-4 text-xl font-semibold tracking-tight">Your first audit takes about a minute.</h2>
          <p className="m-0 mt-2 max-w-prose text-sm text-fg-muted">
            Nothing has been recorded yet. Results appear here only after a real audit saves its evidence, so there are no sample
            scores in your workspace.
          </p>
          <ol className="m-0 mt-6 grid list-none gap-4 p-0">
            {steps.map(({ Icon, title, body, href, cta }, index) => (
              <li key={title} className="flex gap-4">
                <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-full border border-border-strong bg-surface-raised font-mono text-sm font-semibold">
                  {index + 1}
                </span>
                <div>
                  <h3 className="m-0 flex items-center gap-2 text-sm font-semibold">
                    <Icon className="size-4 text-fg-muted" aria-hidden="true" />
                    {title}
                  </h3>
                  <p className="m-0 mt-1 text-sm text-fg-muted">{body}</p>
                  <Link href={href} className="mt-1 inline-flex min-h-8 items-center gap-1 text-sm font-semibold text-accent-text underline-offset-4 hover:underline">
                    {cta}
                    <ArrowRight className="size-3.5" aria-hidden="true" />
                  </Link>
                </div>
              </li>
            ))}
          </ol>
        </div>
        <div className="hidden items-center border-l border-border bg-surface-raised p-6 lg:flex">
          <FocusPath state="restored" />
        </div>
      </div>
    </Card>
  );
}

export default function OverviewPage() {
  const { runs, jobs, findings, loading, error, reload } = useRuns();

  const activeJobs = useMemo(() => jobs.filter((j) => j.status === "pending" || j.status === "running"), [jobs]);
  const completed = runs.filter((r) => r.status === "completed").length;
  const totalFindings = runs.reduce((sum, run) => sum + findingCountFor(run, findings), 0);
  const toReview = useMemo(
    () =>
      findings
        .filter((f) => !f.status || f.status === "needs_review")
        .sort((a, b) => severityRank[severityBucket(a.severity)] - severityRank[severityBucket(b.severity)])
        .slice(0, 5),
    [findings],
  );
  const unreviewedCount = findings.filter((f) => !f.status || f.status === "needs_review").length;
  const empty = !loading && !error && runs.length === 0 && jobs.length === 0;

  return (
    <>
      <PageHeader
        title="Overview"
        description="What is running, what was found, and what needs your review."
        actions={
          <ButtonLink href="/dashboard/audits/new" variant="primary">
            <Plus aria-hidden="true" />
            New audit
          </ButtonLink>
        }
      />

      {error ? (
        <Alert tone="danger" title="Your workspace could not be loaded">
          <p className="m-0">{error}</p>
          <Button size="sm" className="mt-3" onClick={() => void reload()}>
            Try again
          </Button>
        </Alert>
      ) : loading ? (
        <ListSkeleton rows={4} />
      ) : empty ? (
        <GettingStarted />
      ) : (
        <div className="grid gap-10">
          <dl className="m-0 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Recorded runs" value={runs.length} hint={`${completed} completed`} />
            <Stat label="Findings" value={totalFindings} hint="Across recent runs" />
            <Stat label="Awaiting review" value={unreviewedCount} hint="Unreviewed or flagged" />
            <Stat label="Active jobs" value={activeJobs.length} hint={activeJobs.length ? "Running or queued" : "Nothing in progress"} />
          </dl>

          {activeJobs.length > 0 && (
            <section aria-labelledby="active-heading">
              <SectionHeading id="active-heading" title="In progress" description="Open a job to follow its steps as the worker records them." />
              <RowList label="Active audit jobs">
                {activeJobs.map((job) => (
                  <JobRow key={job.id} job={job} />
                ))}
              </RowList>
            </section>
          )}

          <div className="grid gap-10 xl:grid-cols-2">
            <section aria-labelledby="recent-heading">
              <SectionHeading
                id="recent-heading"
                title="Recent runs"
                actions={
                  <Link href="/dashboard/runs" className="inline-flex min-h-9 items-center text-sm font-semibold text-accent-text underline-offset-4 hover:underline">
                    All runs
                  </Link>
                }
              />
              {runs.length ? (
                <RowList label="Recent runs">
                  {runs.slice(0, 5).map((run) => (
                    <RunRow key={run.id} run={run} findings={findings} />
                  ))}
                </RowList>
              ) : (
                <p className="m-0 text-sm text-fg-muted">No completed runs yet. Active jobs appear above.</p>
              )}
            </section>

            <section aria-labelledby="review-heading">
              <SectionHeading
                id="review-heading"
                title="Needs review"
                description="Highest severity first."
                actions={
                  <Link href="/dashboard/findings" className="inline-flex min-h-9 items-center text-sm font-semibold text-accent-text underline-offset-4 hover:underline">
                    All findings
                  </Link>
                }
              />
              {toReview.length ? (
                <RowList label="Findings awaiting review">
                  {toReview.map((finding) => (
                    <FindingRow key={finding.id} finding={finding} />
                  ))}
                </RowList>
              ) : (
                <p className="m-0 rounded-lg border border-dashed border-border-strong px-4 py-6 text-sm text-fg-muted">
                  Every recorded finding has a review. A run with no findings covers only the steps it exercised.
                </p>
              )}
            </section>
          </div>
        </div>
      )}
    </>
  );
}
