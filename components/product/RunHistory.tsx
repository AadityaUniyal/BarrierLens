"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { Activity, AlertCircle, Clock, Globe } from "lucide-react";
import { useRuns, type FindingSummary } from "./useRuns";

function severityBucket(severity: number | string): "critical" | "serious" | "moderate" | "low" {
  if (typeof severity === "string") {
    const s = severity.toLowerCase();
    if (s === "critical") return "critical";
    if (s === "serious" || s === "high") return "serious";
    if (s === "moderate" || s === "medium") return "moderate";
    if (s === "low") return "low";
  }
  const num = Number(severity);
  if (Number.isFinite(num)) {
    if (num >= 8.5) return "critical";
    if (num >= 6.5) return "serious";
    if (num >= 3.5) return "moderate";
  }
  return "low";
}

function severityBadgeClass(bucket: ReturnType<typeof severityBucket>): string {
  if (bucket === "critical" || bucket === "serious") return "status danger";
  if (bucket === "moderate") return "status warning";
  return "status";
}

function formatSeverityLabel(severity: number | string): string {
  const bucket = severityBucket(severity);
  const label = bucket.charAt(0).toUpperCase() + bucket.slice(1);
  if (typeof severity === "number" && Number.isFinite(severity)) {
    return `${label} (${severity.toFixed(1)})`;
  }
  return label;
}

function formatTriageLabel(status?: string | null): { text: string; className: string } {
  if (status === "accepted") return { text: "Confirmed", className: "status success" };
  if (status === "rejected") return { text: "False positive", className: "status" };
  if (status === "needs_review") return { text: "Needs review", className: "status warning" };
  return { text: "Unreviewed", className: "status" };
}

function jobStatusClass(status: string): string {
  if (status === "failed") return "status danger";
  if (status === "pending" || status === "running") return "status warning";
  if (status === "completed") return "status success";
  return "status";
}

function runStatusMeta(status: string): { label: string; className: string } {
  if (status === "completed") return { label: "Completed", className: "status success" };
  if (status === "failed") return { label: "Incomplete Evaluation", className: "status danger" };
  if (status === "running") return { label: "Running", className: "status warning" };
  return { label: status || "Recorded", className: "status" };
}

function extractSelector(f: FindingSummary): string | null {
  const sel = f.evidence?.selector ?? f.evidence?.targetSelector;
  return typeof sel === "string" && sel.trim() ? sel.trim() : null;
}

export function RunHistory({
  reports = false,
  findingsOnly = false,
}: {
  reports?: boolean;
  findingsOnly?: boolean;
}) {
  const { runs, jobs, findings, loading, error, reload } = useRuns();
  const [severityFilter, setSeverityFilter] = useState<string>("all");
  const [triageFilter, setTriageFilter] = useState<string>("all");

  const activeJobsCount = useMemo(
    () => jobs.filter((j) => j.status === "pending" || j.status === "running").length,
    [jobs],
  );

  const completedRunsCount = useMemo(
    () => runs.filter((r) => r.status === "completed").length,
    [runs],
  );

  const totalFindingsCount = useMemo(() => {
    const hasRunCounts = runs.some((r) => typeof r.findings_count === "number");
    if (hasRunCounts) {
      return runs.reduce((acc, r) => acc + (r.findings_count ?? 0), 0);
    }
    return findings.length;
  }, [runs, findings]);

  const filteredFindings = useMemo(() => {
    return findings.filter((f) => {
      if (severityFilter !== "all" && severityBucket(f.severity) !== severityFilter) {
        return false;
      }
      if (triageFilter !== "all") {
        if (triageFilter === "unreviewed" && f.status) return false;
        if (triageFilter !== "unreviewed" && f.status !== triageFilter) return false;
      }
      return true;
    });
  }, [findings, severityFilter, triageFilter]);

  return (
    <>
      <div className="page-head">
        <div>
          <div className="eyebrow">An evidence-first workspace</div>
          <h1>
            {reports
              ? "Evaluation reports"
              : findingsOnly
                ? "Findings"
                : "Your audit journeys"}
          </h1>
          <p>
            {reports
              ? "Export VPAT 2.5 draft reports for completed runs. Incomplete evaluations remain inspectable."
              : findingsOnly
                ? "Filter and inspect observed barriers across your recorded audits."
                : "Recorded results from your audits. Open a run to inspect its evidence."}
          </p>
        </div>
        <div className="actions">
          {!reports && !findingsOnly && (
            <Link className="button" href="/dashboard/targets">
              <Globe size={15} aria-hidden="true" />
              <span>Saved targets</span>
            </Link>
          )}
          <Link className="button primary" href="/dashboard/studio">
            New audit ↗
          </Link>
        </div>
      </div>

      {!reports && !findingsOnly && !loading && !error && (
        <section className="kpi-grid" aria-label="Workspace summary">
          <div className="kpi-card">
            <span className="kpi-label">
              Recorded Runs
              <Activity size={15} aria-hidden="true" />
            </span>
            <strong>{runs.length}</strong>
            <small>{completedRunsCount} completed in recent history</small>
          </div>
          <div className="kpi-card">
            <span className="kpi-label">
              Active / Queued Jobs
              <Clock size={15} aria-hidden="true" />
            </span>
            <strong>{activeJobsCount}</strong>
            <small>{jobs.length} recent job records</small>
          </div>
          <div className="kpi-card">
            <span className="kpi-label">
              Recorded Findings
              <AlertCircle size={15} aria-hidden="true" />
            </span>
            <strong>{totalFindingsCount}</strong>
            <small>Observed across recorded journeys</small>
          </div>
        </section>
      )}

      {!reports && !findingsOnly && jobs?.length > 0 && (
        <section className="panel" aria-label="Recent audit jobs">
          <h2>Recent audit jobs</h2>
          <div className="run-list">
            {jobs.map((job) => (
              <Link
                className="run-row"
                key={job.id}
                href={`/dashboard/studio?job=${encodeURIComponent(job.id)}`}
              >
                <div>
                  <h3>{job.target_url}</h3>
                  <p>{job.goal_text}</p>
                </div>
                <span className={jobStatusClass(job.status)}>{job.status}</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {loading ? (
        <p className="loading" role="status">
          Loading your evidence…
        </p>
      ) : error ? (
        <div className="error" role="alert">
          <p style={{ marginBottom: 12, color: "inherit" }}>{error}</p>
          <button type="button" className="button" onClick={() => void reload()}>
            Try again
          </button>
        </div>
      ) : runs.length === 0 ? (
        <div className="empty">
          <h2>Your first observation starts here.</h2>
          <p>
            Choose a site and describe an important user task. Recorded runs
            appear here after their evidence is saved.
          </p>
          <div className="actions" style={{ justifyContent: "center" }}>
            <Link className="button primary" href="/dashboard/studio">
              Run your first audit →
            </Link>
            <Link className="button" href="/dashboard/targets">
              Manage saved targets
            </Link>
          </div>
        </div>
      ) : findingsOnly ? (
        <>
          <div className="filter-bar" role="region" aria-label="Filter findings">
            <div className="filter-group">
              <label htmlFor="filter-severity">Severity</label>
              <select
                id="filter-severity"
                value={severityFilter}
                onChange={(e) => setSeverityFilter(e.target.value)}
              >
                <option value="all">All severities</option>
                <option value="critical">Critical</option>
                <option value="serious">Serious</option>
                <option value="moderate">Moderate</option>
                <option value="low">Low</option>
              </select>
            </div>
            <div className="filter-group">
              <label htmlFor="filter-triage">Triage status</label>
              <select
                id="filter-triage"
                value={triageFilter}
                onChange={(e) => setTriageFilter(e.target.value)}
              >
                <option value="all">All statuses</option>
                <option value="unreviewed">Unreviewed</option>
                <option value="accepted">Confirmed</option>
                <option value="needs_review">Needs review</option>
                <option value="rejected">False positive</option>
              </select>
            </div>
            {(severityFilter !== "all" || triageFilter !== "all") && (
              <button
                type="button"
                className="button small"
                onClick={() => {
                  setSeverityFilter("all");
                  setTriageFilter("all");
                }}
              >
                Clear filters
              </button>
            )}
          </div>

          {findings.length === 0 ? (
            <div className="empty">
              <h2>No findings recorded in recent runs.</h2>
              <p>
                No barrier observations were recorded in your recent audits.
                Remember that automated runs only cover exercised steps.
              </p>
            </div>
          ) : filteredFindings.length === 0 ? (
            <div className="empty">
              <h2>No findings match these filters.</h2>
              <p>Reset the severity or triage filter to see all recorded findings.</p>
              <button
                type="button"
                className="button"
                onClick={() => {
                  setSeverityFilter("all");
                  setTriageFilter("all");
                }}
              >
                Reset filters
              </button>
            </div>
          ) : (
            <div className="run-list">
              {filteredFindings.map((f) => {
                const bucket = severityBucket(f.severity);
                const triage = formatTriageLabel(f.status);
                const selector = extractSelector(f);
                return (
                  <Link
                    className="run-row"
                    key={f.id}
                    href={`/dashboard/studio?run=${encodeURIComponent(f.run_id)}&finding=${encodeURIComponent(f.id)}`}
                  >
                    <div>
                      <h3>{f.kind.replaceAll("_", " ")}</h3>
                      {f.wcag && f.wcag.length > 0 && (
                        <p>WCAG: {f.wcag.join(", ")}</p>
                      )}
                      {selector && (
                        <p className="mono" style={{ fontSize: 12 }}>
                          {selector}
                        </p>
                      )}
                      <div className="badge-row">
                        <span className={severityBadgeClass(bucket)}>
                          {formatSeverityLabel(f.severity)}
                        </span>
                        <span className={triage.className}>{triage.text}</span>
                        {f.trust_tier && (
                          <span className="status">{f.trust_tier}</span>
                        )}
                      </div>
                    </div>
                    <span className="status">Inspect →</span>
                  </Link>
                );
              })}
            </div>
          )}
        </>
      ) : reports ? (
        <div className="run-list">
          {runs.map((run) => {
            const statusMeta = runStatusMeta(run.status);
            const count =
              typeof run.findings_count === "number"
                ? run.findings_count
                : findings.filter((f) => f.run_id === run.id).length;
            const isComplete = run.status === "completed";
            return (
              <div className="run-row" key={run.id}>
                <div>
                  <h3>
                    {run.target_name || run.target_url || "Recorded audit"}
                  </h3>
                  {run.target_name && (
                    <p>
                      {run.target_environment} · {run.target_url}
                    </p>
                  )}
                  <p>{run.goal_text}</p>
                  <p>
                    {run.started_at
                      ? new Date(run.started_at).toLocaleString()
                      : run.created_at
                        ? new Date(run.created_at).toLocaleString()
                        : "Time unavailable"}{" "}
                    · {count} {count === 1 ? "finding" : "findings"}
                  </p>
                  <div className="badge-row">
                    <span className={statusMeta.className}>
                      {statusMeta.label}
                    </span>
                  </div>
                </div>
                <div className="actions">
                  {isComplete ? (
                    <>
                      <a
                        className="button"
                        href={`/api/audit/${encodeURIComponent(run.id)}/export`}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        View HTML report ↗
                      </a>
                      <a
                        className="button"
                        href={`/api/audit/${encodeURIComponent(run.id)}/export?format=json`}
                        download={`barrierlens-vpat-${run.id}.json`}
                      >
                        Download VPAT JSON ↓
                      </a>
                    </>
                  ) : (
                    <Link
                      className="button"
                      href={`/dashboard/studio?run=${encodeURIComponent(run.id)}`}
                    >
                      Inspect run →
                    </Link>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="run-list">
          {runs.map((run) => {
            const statusMeta = runStatusMeta(run.status);
            const count =
              typeof run.findings_count === "number"
                ? run.findings_count
                : findings.filter((f) => f.run_id === run.id).length;
            return (
              <Link
                className="run-row"
                key={run.id}
                href={`/dashboard/studio?run=${encodeURIComponent(run.id)}`}
              >
                <div>
                  <h3>
                    {run.target_name || run.target_url || "Recorded audit"}
                  </h3>
                  {run.target_name && (
                    <p>
                      {run.target_environment} · {run.target_url}
                    </p>
                  )}
                  <p>{run.goal_text}</p>
                  <p>
                    {run.started_at
                      ? new Date(run.started_at).toLocaleString()
                      : run.created_at
                        ? new Date(run.created_at).toLocaleString()
                        : "Time unavailable"}{" "}
                    · {count} {count === 1 ? "finding" : "findings"}
                  </p>
                </div>
                <span className={statusMeta.className}>
                  {statusMeta.label}
                </span>
              </Link>
            );
          })}
        </div>
      )}

      <div className="notice">
        A completed run describes the checks performed on that journey. Reports
        are draft evaluations, not legal certifications. Untested criteria
        remain unevaluated.
      </div>
    </>
  );
}
