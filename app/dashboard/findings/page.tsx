"use client";

import { useMemo, useState } from "react";
import { ShieldAlert } from "lucide-react";
import { useRuns } from "@/components/product/useRuns";
import { Alert, Button, ButtonLink, EmptyState, Field, Select } from "@/components/ui";
import { PageHeader } from "@/components/workspace/page-header";
import { FindingRow, ListSkeleton, RowList } from "@/components/workspace/rows";
import { severityBucket } from "@/components/workspace/format";

export default function FindingsPage() {
  const { runs, findings, loading, error, reload } = useRuns();
  const [severity, setSeverity] = useState("all");
  const [triage, setTriage] = useState("all");

  const filtered = useMemo(
    () =>
      findings.filter((f) => {
        if (severity !== "all" && severityBucket(f.severity) !== severity) return false;
        if (triage === "unreviewed") return !f.status;
        if (triage !== "all" && f.status !== triage) return false;
        return true;
      }),
    [findings, severity, triage],
  );
  const filtering = severity !== "all" || triage !== "all";
  const reset = () => {
    setSeverity("all");
    setTriage("all");
  };

  return (
    <>
      <PageHeader
        title="Findings"
        description="Barriers observed across your recent runs. Each one opens at the step that produced it."
      />

      {error ? (
        <Alert tone="danger" title="Findings could not be loaded">
          <p className="m-0">{error}</p>
          <Button size="sm" className="mt-3" onClick={() => void reload()}>
            Try again
          </Button>
        </Alert>
      ) : loading ? (
        <ListSkeleton rows={5} />
      ) : findings.length === 0 ? (
        <EmptyState
          icon={<ShieldAlert />}
          title="No findings recorded"
          description={
            runs.length
              ? "Your recent runs recorded no barriers. That covers only the steps each run exercised, not the whole site."
              : "Run an audit to start collecting evidence."
          }
          action={<ButtonLink href="/dashboard/audits/new" variant="primary">Start an audit</ButtonLink>}
        />
      ) : (
        <>
          <search className="mb-6 flex flex-wrap items-end gap-4 rounded-lg border border-border bg-surface-raised p-4">
            <Field label="Severity" className="w-full sm:w-48">
              <Select value={severity} onChange={(e) => setSeverity(e.target.value)}>
                <option value="all">All severities</option>
                <option value="critical">Critical</option>
                <option value="serious">Serious</option>
                <option value="moderate">Moderate</option>
                <option value="low">Low</option>
              </Select>
            </Field>
            <Field label="Triage status" className="w-full sm:w-48">
              <Select value={triage} onChange={(e) => setTriage(e.target.value)}>
                <option value="all">All statuses</option>
                <option value="unreviewed">Unreviewed</option>
                <option value="accepted">Confirmed</option>
                <option value="needs_review">Needs review</option>
                <option value="rejected">False positive</option>
              </Select>
            </Field>
            {filtering && (
              <Button variant="ghost" onClick={reset}>
                Clear filters
              </Button>
            )}
            <p role="status" className="m-0 ml-auto self-center text-sm text-fg-muted">
              {filtered.length} of {findings.length} findings
            </p>
          </search>
          {filtered.length ? (
            <RowList label="Findings">
              {filtered.map((finding) => (
                <FindingRow key={finding.id} finding={finding} />
              ))}
            </RowList>
          ) : (
            <EmptyState
              title="No findings match these filters"
              description="Clear a filter to see all recorded findings."
              action={<Button onClick={reset}>Clear filters</Button>}
            />
          )}
        </>
      )}
    </>
  );
}
