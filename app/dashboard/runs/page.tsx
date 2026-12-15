"use client";

import { useMemo, useState } from "react";
import { History, Plus } from "lucide-react";
import { useRuns } from "@/components/product/useRuns";
import { Alert, Button, ButtonLink, EmptyState, Field, Select } from "@/components/ui";
import { PageHeader, SectionHeading } from "@/components/workspace/page-header";
import { JobRow, ListSkeleton, RowList, RunRow } from "@/components/workspace/rows";

export default function RunsPage() {
  const { runs, jobs, findings, loading, error, reload } = useRuns();
  const [status, setStatus] = useState("all");
  const visible = useMemo(() => (status === "all" ? runs : runs.filter((r) => r.status === status)), [runs, status]);
  const unfinishedJobs = jobs.filter((job) => job.status !== "completed");

  return (
    <>
      <PageHeader
        title="Runs"
        description="Every audit you have recorded. Open a run to replay its steps and inspect findings."
        actions={
          <ButtonLink href="/dashboard/audits/new" variant="primary">
            <Plus aria-hidden="true" />
            New audit
          </ButtonLink>
        }
      />

      {error ? (
        <Alert tone="danger" title="Runs could not be loaded">
          <p className="m-0">{error}</p>
          <Button size="sm" className="mt-3" onClick={() => void reload()}>
            Try again
          </Button>
        </Alert>
      ) : loading ? (
        <ListSkeleton rows={5} />
      ) : runs.length === 0 && unfinishedJobs.length === 0 ? (
        <EmptyState
          icon={<History />}
          title="No runs recorded"
          description="Runs appear here once the worker has saved their evidence."
          action={<ButtonLink href="/dashboard/audits/new" variant="primary">Start an audit</ButtonLink>}
        />
      ) : (
        <div className="grid gap-10">
          {unfinishedJobs.length > 0 && (
            <section aria-labelledby="jobs-heading">
              <SectionHeading id="jobs-heading" title="Jobs" description="Queued, running, cancelled or failed audits that have no saved run." />
              <RowList label="Audit jobs">
                {unfinishedJobs.map((job) => (
                  <JobRow key={job.id} job={job} />
                ))}
              </RowList>
            </section>
          )}
          <section aria-labelledby="runs-heading">
            <SectionHeading
              id="runs-heading"
              title={`Recorded runs (${visible.length})`}
              actions={
                <Field label="Status" className="w-44">
                  <Select value={status} onChange={(e) => setStatus(e.target.value)}>
                    <option value="all">All statuses</option>
                    <option value="completed">Completed</option>
                    <option value="failed">Incomplete</option>
                  </Select>
                </Field>
              }
            />
            {visible.length ? (
              <RowList label="Recorded runs">
                {visible.map((run) => (
                  <RunRow key={run.id} run={run} findings={findings} />
                ))}
              </RowList>
            ) : (
              <p className="m-0 text-sm text-fg-muted">No runs match this status.</p>
            )}
          </section>
        </div>
      )}
    </>
  );
}
