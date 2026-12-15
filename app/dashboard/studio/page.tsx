"use client";
import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { TriageControl } from "@/components/product/TriageControl";
import { useHydrated } from "@/components/product/useHydrated";
import type { AuditRun, BarrierFinding } from "@/lib/barrierlens/types";

type JobStatus =
  | "idle"
  | "pending"
  | "running"
  | "completed"
  | "failed"
  | "cancelled";

type ProgressEventItem = {
  type: "step" | "finding";
  attempt?: number;
  idx?: number;
  action?: string;
  kind?: string;
};

function StudioInner({
  paramUrl,
  paramSite,
  runId,
  jobId,
  findingParam,
}: {
  paramUrl: string;
  paramSite: string;
  runId: string | null;
  jobId: string | null;
  findingParam: string | null;
}) {
  const hydrated = useHydrated();
  const router = useRouter();

  const [url, setUrl] = useState(paramUrl);
  const [siteId, setSiteId] = useState(paramSite);
  const [goal, setGoal] = useState("");
  const [busy, setBusy] = useState(Boolean(jobId));
  const [cancelBusy, setCancelBusy] = useState(false);
  const [jobStatus, setJobStatus] = useState<JobStatus>(
    runId ? "completed" : jobId ? "pending" : "idle",
  );
  const [progressFeed, setProgressFeed] = useState<ProgressEventItem[]>([]);
  const [error, setError] = useState("");
  const [status, setStatus] = useState(
    runId
      ? "Loading saved evidence…"
      : jobId
        ? "Queued — waiting for a worker"
        : "Ready when you are",
  );
  const [run, setRun] = useState<AuditRun | null>(null);
  const [findings, setFindings] = useState<BarrierFinding[]>([]);
  const [manualSelection, setManualSelection] = useState<{
    findingParam: string | null;
    index: number;
  } | null>(null);

  const selected = useMemo(() => {
    if (findings.length === 0) return 0;
    if (manualSelection && manualSelection.findingParam === findingParam) {
      return Math.min(findings.length - 1, Math.max(0, manualSelection.index));
    }
    if (findingParam) {
      const idx = findings.findIndex((f) => f.id === findingParam);
      if (idx >= 0) return idx;
    }
    return 0;
  }, [findings, findingParam, manualSelection]);

  // Load persisted run when ?run= is present
  useEffect(() => {
    if (!runId) return;
    let live = true;
    fetch(`/api/audit/${encodeURIComponent(runId)}`, { cache: "no-store" })
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || "Unable to load run");
        if (live) {
          const loadedRun: AuditRun = d.run;
          const loadedFindings: BarrierFinding[] = Array.isArray(
            loadedRun.findings,
          )
            ? loadedRun.findings
            : [];
          setRun(loadedRun);
          setFindings(loadedFindings);
          setUrl(loadedRun.targetUrl || "");
          setSiteId(loadedRun.websiteId || "");
          setGoal(loadedRun.goal || "");
          setStatus("Saved evidence");
          setJobStatus("completed");
          setError("");
          setBusy(false);
        }
      })
      .catch((e) => {
        if (live) {
          setError(e instanceof Error ? e.message : "Unable to load run");
          setStatus("Evidence unavailable");
        }
      });
    return () => {
      live = false;
    };
  }, [runId]);

  // Poll job status when ?job= is present (single polling loop)
  useEffect(() => {
    if (!jobId) return;
    let live = true;
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try {
        const response = await fetch(
          `/api/audit/status/${encodeURIComponent(jobId)}`,
          { cache: "no-store" },
        );
        const data = await response.json();
        if (!response.ok) {
          const failure = new Error(
            data.error || "Unable to read job status",
          ) as Error & { permanent?: boolean };
          failure.permanent =
            response.status === 401 ||
            response.status === 403 ||
            response.status === 404;
          throw failure;
        }
        if (!live) return;
        setError("");
        if (typeof data.targetUrl === "string") setUrl(data.targetUrl);
        if (typeof data.goal === "string") setGoal(data.goal);
        if (typeof data.websiteId === "string") setSiteId(data.websiteId);

        const progress: ProgressEventItem[] = Array.isArray(data.progress)
          ? data.progress
          : [];
        setProgressFeed(progress);

        const nextStatus: JobStatus =
          data.status === "pending" ||
          data.status === "running" ||
          data.status === "completed" ||
          data.status === "failed" ||
          data.status === "cancelled"
            ? data.status
            : "idle";
        setJobStatus(nextStatus);

        const stepsDone = Number.isInteger(data.progressCounts?.steps)
          ? data.progressCounts.steps
          : progress.filter((item) => item.type === "step").length;
        const findingsSeen = Number.isInteger(data.progressCounts?.findings)
          ? data.progressCounts.findings
          : progress.filter((item) => item.type === "finding").length;

        setStatus(
          nextStatus === "pending"
            ? "Queued — waiting for a worker"
            : nextStatus === "running"
              ? stepsDone > 0 || findingsSeen > 0
                ? `Evaluating the journey · ${stepsDone} steps · ${findingsSeen} potential barriers`
                : "Worker is evaluating the journey"
              : nextStatus === "cancelled"
                ? "Audit cancelled"
                : nextStatus === "failed"
                  ? "Audit failed"
                  : String(data.status || "Updated"),
        );

        const isActive = nextStatus === "pending" || nextStatus === "running";
        setBusy(isActive);

        if (nextStatus === "completed" && data.runId) {
          router.replace(
            `/dashboard/studio?run=${encodeURIComponent(data.runId)}`,
            { scroll: false },
          );
          return;
        }
        if (nextStatus === "cancelled") {
          setCancelBusy(false);
          return;
        }
        if (nextStatus === "failed") {
          setCancelBusy(false);
          setError(
            typeof data.errorMessage === "string" && data.errorMessage.trim()
              ? data.errorMessage
              : "The worker could not complete this audit. Review the target and try again.",
          );
          return;
        }
        timer = setTimeout(poll, 2500);
      } catch (e) {
        if (live) {
          const permanent =
            e instanceof Error && "permanent" in e && e.permanent;
          setError(
            permanent
              ? e instanceof Error
                ? e.message
                : "Status unavailable"
              : "Connection interrupted. Retrying status…",
          );
          if (permanent) {
            setBusy(false);
            setJobStatus("idle");
          } else {
            timer = setTimeout(poll, 5000);
          }
        }
      }
    };
    void poll();
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [jobId, router]);

  // Keyboard navigation across findings (j/k and ArrowDown/ArrowUp)
  useEffect(() => {
    if (findings.length === 0) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (event.key === "j" || event.key === "ArrowDown") {
        event.preventDefault();
        setManualSelection({
          findingParam,
          index: Math.min(findings.length - 1, selected + 1),
        });
      } else if (event.key === "k" || event.key === "ArrowUp") {
        event.preventDefault();
        setManualSelection({
          findingParam,
          index: Math.max(0, selected - 1),
        });
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [findings.length, findingParam, selected]);

  async function start(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setCancelBusy(false);
    setError("");
    setRun(null);
    setFindings([]);
    setManualSelection(null);
    setProgressFeed([]);
    setJobStatus("pending");
    setStatus("Submitting audit…");
    try {
      const response = await fetch("/api/audit/enqueue", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetUrl: url,
          websiteId: siteId || undefined,
          goal,
          persona: "keyboard",
          maxSteps: 8,
        }),
      });
      const data = await response.json();
      if (!response.ok)
        throw new Error(data.error || "Unable to queue audit");
      setStatus("Queued — you can leave and return to this URL.");
      router.replace(
        `/dashboard/studio?job=${encodeURIComponent(data.jobId)}`,
        { scroll: false },
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Audit could not be queued",
      );
      setStatus("Audit was not queued");
      setBusy(false);
      setJobStatus("idle");
    }
  }

  async function cancelActiveAudit() {
    if (!jobId) return;
    setCancelBusy(true);
    setError("");
    try {
      const response = await fetch("/api/audit/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jobId }),
      });
      const data = await response.json();
      if (!response.ok)
        throw new Error(data.error || "Cancellation unavailable");
      setJobStatus("cancelled");
      setStatus("Audit cancelled");
      setBusy(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Cancellation unavailable");
    } finally {
      setCancelBusy(false);
    }
  }

  function rerunTarget() {
    if (!run) return;
    const nextParams = new URLSearchParams();
    if (run.targetUrl) nextParams.set("url", run.targetUrl);
    if (run.websiteId) nextParams.set("site", run.websiteId);
    router.push(`/dashboard/studio?${nextParams.toString()}`);
  }

  const active = findings[selected];
  const canCancel =
    Boolean(jobId) && (jobStatus === "pending" || jobStatus === "running");

  return (
    <>
      <div className="page-head">
        <div>
          <div className="eyebrow">Observe / inspect / understand</div>
          <h1>{run ? "Journey evidence" : "Start with a real task."}</h1>
          <p>
            {run
              ? "Review what happened, within the scope of this run."
              : "Audit a site you are authorized to test. Start with a staging environment."}
          </p>
        </div>
        {run && (
          <div className="actions">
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
              Download JSON ↓
            </a>
            <button type="button" className="button" onClick={rerunTarget}>
              Re-run target
            </button>
            <Link className="button primary" href="/dashboard/studio">
              New audit
            </Link>
          </div>
        )}
      </div>

      {!run && (
        <form className="panel" method="post" onSubmit={start}>
          <div className="field">
            <label htmlFor="target">Website URL</label>
            <input
              id="target"
              type="url"
              value={url}
              onChange={(e) => {
                setUrl(e.target.value);
                setSiteId("");
              }}
              placeholder="https://your-staging-site.com"
              required
              disabled={busy}
            />
          </div>
          {siteId && (
            <p className="muted">
              This audit will be linked to the saved target. Editing the URL
              starts a standalone audit.
            </p>
          )}
          <div className="field">
            <label htmlFor="goal">What should a user be able to do?</label>
            <textarea
              id="goal"
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              placeholder="Find a product and reach its details using the keyboard"
              maxLength={500}
              required
              disabled={busy}
            />
          </div>
          <label className="check">
            <input type="checkbox" required disabled={busy} />
            <span>
              I am authorized to test this site and understand that the auditor
              may interact with its controls.
            </span>
          </label>
          <div className="actions">
            <button
              type="submit"
              className="button primary"
              disabled={!hydrated || busy}
              aria-busy={busy}
            >
              {busy ? "Audit in progress…" : "Run keyboard audit →"}
            </button>
            <span className="muted" style={{ fontSize: 13 }}>
              Up to 8 exploration steps · Scope-limited evaluation
            </span>
          </div>
        </form>
      )}

      {error && (
        <div className="error" role="alert">
          {error}
        </div>
      )}

      {canCancel && (
        <div className="actions" style={{ marginBottom: 16 }}>
          <button
            type="button"
            className="button danger"
            disabled={cancelBusy}
            aria-busy={cancelBusy}
            onClick={() => void cancelActiveAudit()}
          >
            {cancelBusy ? "Cancelling…" : "Cancel audit"}
          </button>
        </div>
      )}

      <p role="status" aria-live="polite" className="muted">
        {status}
      </p>

      {(jobStatus === "pending" || jobStatus === "running") &&
        progressFeed.length > 0 && (
          <section className="progress-feed" aria-label="Live audit progress">
            <h2>Recorded progress</h2>
            <ol>
              {progressFeed.map((item, index) => {
                const key = `${item.attempt ?? 1}-${item.type}-${item.idx ?? index}-${item.action ?? item.kind ?? index}`;
                if (item.type === "finding") {
                  return (
                    <li key={key}>
                      <strong>
                        Potential barrier observed
                        {item.kind
                          ? `: ${item.kind.replaceAll("_", " ")}`
                          : ""}
                      </strong>
                      {typeof item.idx === "number"
                        ? ` (step ${item.idx})`
                        : ""}
                    </li>
                  );
                }
                return (
                  <li key={key}>
                    <strong>
                      Step {typeof item.idx === "number" ? item.idx : index + 1}
                    </strong>
                    {item.action
                      ? ` · ${item.action.replaceAll("_", " ")}`
                      : ""}
                  </li>
                );
              })}
            </ol>
          </section>
        )}

      {run && (
        <div className="stats">
          <div>
            <strong>{run.steps.length}</strong>
            <span>Recorded steps</span>
          </div>
          <div>
            <strong>{findings.length}</strong>
            <span>Findings in this run</span>
          </div>
          <div>
            <strong>
              {run.taskSuccess ? "Agent marked reached" : "Not established"}
            </strong>
            <span>Task goal · requires review</span>
          </div>
        </div>
      )}

      {run && (
        <section className="journey-review" aria-label="Recorded journey">
          <div className="journey-review-head">
            <div>
              <div className="eyebrow">Recorded path / {run.persona}</div>
              <h2>{run.goal}</h2>
              <p>{run.targetUrl}</p>
            </div>
            <span className="status">
              {run.steps.length} steps · {findings.length} findings
            </span>
          </div>
          <div className="journey-layout">
            <div className="journey-rail">
              <h3>Journey timeline</h3>
              <p className="muted">Actions in the order they were recorded.</p>
              <ol className="journey-steps">
                {run.steps.map((step) => {
                  const related = findings.filter(
                    (finding) => finding.stepIdx === step.idx,
                  );
                  return (
                    <li
                      key={step.idx}
                      className={related.length ? "has-finding" : ""}
                    >
                      <span className="step-index">
                        {String(step.idx).padStart(2, "0")}
                      </span>
                      <div>
                        <strong>
                          {step.actionType === "press_key"
                            ? `Press ${step.key || "key"}`
                            : step.actionType === "type_text"
                              ? "Enter text"
                              : step.actionType === "wait"
                                ? "Observe page"
                                : "Activate control"}
                        </strong>
                        <span>
                          {step.activeElementAfter ||
                            step.targetSelector ||
                            "Element not recorded"}
                        </span>
                        {step.observationInterrupted && (
                          <span>
                            Page navigated during observation; announcement
                            checks for this step are incomplete.
                          </span>
                        )}
                        {related.map((finding) => (
                          <button
                            key={finding.id}
                            type="button"
                            className="step-finding"
                            onClick={() => {
                              const idx = findings.findIndex(
                                (item) => item.id === finding.id,
                              );
                              setManualSelection({
                                findingParam,
                                index: idx >= 0 ? idx : 0,
                              });
                              document
                                .getElementById("finding-detail")
                                ?.scrollIntoView({
                                  behavior: window.matchMedia(
                                    "(prefers-reduced-motion: reduce)",
                                  ).matches
                                    ? "instant"
                                    : "smooth",
                                  block: "nearest",
                                });
                            }}
                          >
                            {finding.title} ↗
                          </button>
                        ))}
                      </div>
                    </li>
                  );
                })}
              </ol>
            </div>
            <div className="review-main">
              <div className="review-heading">
                <div>
                  <div className="eyebrow">Inspect / decide</div>
                  <h3>Findings in context</h3>
                </div>
                <span className="muted">{findings.length} observed</span>
              </div>
              {findings.length > 0 ? (
                <>
                  <div className="inspector">
                    <div className="finding-list" aria-label="Findings">
                      {findings.map((finding, index) => (
                        <button
                          key={finding.id}
                          type="button"
                          className="finding"
                          aria-pressed={index === selected}
                          onClick={() =>
                            setManualSelection({ findingParam, index })
                          }
                        >
                          <span className="finding-meta">
                            <span className="status warning">
                              {finding.severity}
                            </span>
                            <span>Step {finding.stepIdx || "—"}</span>
                          </span>
                          <strong>{finding.title}</strong>
                          <small>
                            {finding.trustTier} ·{" "}
                            {finding.wcagRules?.join(", ")}
                          </small>
                        </button>
                      ))}
                    </div>
                    {active && (
                      <section
                        id="finding-detail"
                        className="panel finding-detail"
                        aria-live="polite"
                      >
                        <div className="eyebrow">
                          Observation / step {active.stepIdx || "—"}
                        </div>
                        <h2>{active.title}</h2>
                        <p className="finding-summary">{active.summary}</p>
                        <dl className="finding-facts">
                          <div>
                            <dt>Severity</dt>
                            <dd>{active.severity}</dd>
                          </div>
                          <div>
                            <dt>Evidence tier</dt>
                            <dd>{active.trustTier}</dd>
                          </div>
                          <div>
                            <dt>Criteria</dt>
                            <dd>
                              {active.wcagRules?.join(", ") || "Needs review"}
                            </dd>
                          </div>
                        </dl>
                        {active.selector && (
                          <div className="finding-target">
                            <span>Affected element</span>
                            <code>{active.selector}</code>
                          </div>
                        )}
                        <TriageControl key={active.id} findingId={active.id} />
                        <details className="evidence-details">
                          <summary>Recorded detector data</summary>
                          <pre>{JSON.stringify(active.evidence, null, 2)}</pre>
                        </details>
                        {active.certificate && (
                          <details className="evidence-details">
                            <summary>Detection certificate</summary>
                            <pre>
                              {JSON.stringify(active.certificate, null, 2)}
                            </pre>
                          </details>
                        )}
                      </section>
                    )}
                  </div>
                  <div
                    className="hotkeys-hud"
                    aria-label="Finding keyboard shortcuts"
                  >
                    <span>
                      <kbd>j</kbd> / <kbd>↓</kbd> Next finding
                    </span>
                    <span>
                      <kbd>k</kbd> / <kbd>↑</kbd> Previous finding
                    </span>
                  </div>
                </>
              ) : (
                <div className="empty">
                  <h3>No findings recorded.</h3>
                  <p>
                    This journey does not establish conformance. Review the
                    recorded steps and complete manual checks.
                  </p>
                </div>
              )}
            </div>
          </div>
        </section>
      )}
    </>
  );
}

function Studio() {
  const params = useSearchParams();
  const paramUrl = params.get("url") || "";
  const paramSite = params.get("site") || "";
  const runId = params.get("run");
  const jobId = params.get("job");
  const findingParam = params.get("finding");

  const studioKey = runId
    ? `run:${runId}`
    : jobId
      ? `job:${jobId}`
      : `new:${paramUrl}:${paramSite}`;

  return (
    <StudioInner
      key={studioKey}
      paramUrl={paramUrl}
      paramSite={paramSite}
      runId={runId}
      jobId={jobId}
      findingParam={findingParam}
    />
  );
}

export default function StudioPage() {
  return (
    <Suspense fallback={<p role="status">Loading audit workspace…</p>}>
      <Studio />
    </Suspense>
  );
}
