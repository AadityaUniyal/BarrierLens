"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Check, Circle, CircleDot } from "lucide-react";
import { Alert, Badge, Button, ButtonLink, Card, Spinner, cn } from "@/components/ui";
import { Dialog } from "@/components/ui/dialog";
import { PageHeader } from "@/components/workspace/page-header";
import { hostOf, humanize, runStatus } from "@/components/workspace/format";

type JobStatus = "pending" | "running" | "completed" | "failed" | "cancelled" | "unknown";
type ProgressItem = { type: "step" | "finding"; attempt?: number; idx?: number; action?: string; kind?: string };

const phases: { key: JobStatus; label: string }[] = [
  { key: "pending", label: "Queued" },
  { key: "running", label: "Exploring the journey" },
  { key: "completed", label: "Evidence saved" },
];

function phaseState(status: JobStatus, phase: JobStatus) {
  const order = ["pending", "running", "completed"];
  const current = order.indexOf(status);
  const index = order.indexOf(phase);
  if (current === -1) return index === 0 ? "done" : "todo";
  return index < current ? "done" : index === current ? "current" : "todo";
}

export default function JobPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [status, setStatus] = useState<JobStatus>("pending");
  const [targetUrl, setTargetUrl] = useState("");
  const [goal, setGoal] = useState("");
  const [siteId, setSiteId] = useState("");
  const [progress, setProgress] = useState<ProgressItem[]>([]);
  const [counts, setCounts] = useState({ steps: 0, findings: 0 });
  const [error, setError] = useState("");
  const [connection, setConnection] = useState("");
  const [transport, setTransport] = useState<"stream" | "polling">("polling");
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const startedAt = useRef(Date.now());
  const [elapsed, setElapsed] = useState(0);

  const active = status === "pending" || status === "running";

  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => setElapsed(Math.round((Date.now() - startedAt.current) / 1000)), 1000);
    return () => clearInterval(timer);
  }, [active]);

  useEffect(() => {
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let source: EventSource | null = null;
    let streaming = false;
    // Stream events keyed by sequence number: replays and reconnects can never duplicate an item.
    const streamed = new Map<string, ProgressItem>();

    const showStreamed = () => {
      const items = [...streamed.values()];
      const attempt = Math.max(0, ...items.map((item) => item.attempt ?? 0));
      const current = items.filter((item) => (item.attempt ?? 0) === attempt);
      setProgress(current);
      setCounts({ steps: current.filter((i) => i.type === "step").length, findings: current.filter((i) => i.type === "finding").length });
    };

    const poll = async (schedule: boolean) => {
      clearTimeout(timer);
      try {
        const response = await fetch(`/api/audit/status/${encodeURIComponent(id)}`, { cache: "no-store" });
        const data = await response.json();
        if (!response.ok) {
          const failure = new Error(data.error || "Unable to read job status") as Error & { permanent?: boolean };
          failure.permanent = [401, 403, 404].includes(response.status);
          throw failure;
        }
        if (!live) return;
        setConnection("");
        if (typeof data.targetUrl === "string") setTargetUrl(data.targetUrl);
        if (typeof data.goal === "string") setGoal(data.goal);
        if (typeof data.websiteId === "string") setSiteId(data.websiteId);
        if (!streaming) {
          const items: ProgressItem[] = Array.isArray(data.progress) ? data.progress : [];
          setProgress(items);
          setCounts({
            steps: Number.isInteger(data.progressCounts?.steps) ? data.progressCounts.steps : items.filter((i) => i.type === "step").length,
            findings: Number.isInteger(data.progressCounts?.findings) ? data.progressCounts.findings : items.filter((i) => i.type === "finding").length,
          });
        }
        const next: JobStatus = ["pending", "running", "completed", "failed", "cancelled"].includes(data.status) ? data.status : "unknown";
        setStatus(next);
        if (next === "completed" && data.runId) {
          router.replace(`/dashboard/runs/${encodeURIComponent(data.runId)}`);
          return;
        }
        if (next === "failed") {
          setError(
            typeof data.errorMessage === "string" && data.errorMessage.trim()
              ? data.errorMessage
              : "The worker could not complete this audit. Check that the target is reachable and try again.",
          );
          return;
        }
        if (next === "cancelled" || next === "unknown") return;
        if (!source && typeof EventSource !== "undefined") openStream();
        else if (schedule && !streaming) timer = setTimeout(() => void poll(true), 2500);
      } catch (e) {
        if (!live) return;
        const permanent = e instanceof Error && "permanent" in e && e.permanent;
        if (permanent) {
          setStatus("unknown");
          setError(e instanceof Error ? e.message : "Status unavailable");
        } else {
          setConnection("Connection interrupted. Retrying…");
          timer = setTimeout(() => void poll(true), 5000);
        }
      }
    };

    // Live updates over Server-Sent Events; polling remains the fallback.
    const openStream = () => {
      source = new EventSource(`/api/audit/stream/${encodeURIComponent(id)}`);
      const stop = () => {
        source?.close();
        streaming = false;
      };
      source.addEventListener("open", () => {
        streaming = true;
        clearTimeout(timer);
        setConnection("");
        setTransport("stream");
      });
      const onItem = (event: MessageEvent) => {
        const payload = JSON.parse(event.data) as { seq: string; data: ProgressItem };
        streamed.set(payload.seq, payload.data);
        setStatus("running");
        showStreamed();
      };
      source.addEventListener("step", onItem);
      source.addEventListener("finding", onItem);
      source.addEventListener("started", () => setStatus("running"));
      source.addEventListener("retry", () => void poll(false));
      source.addEventListener("completed", (event) => {
        stop();
        const payload = JSON.parse((event as MessageEvent).data) as { runId?: string };
        if (payload.runId) {
          setStatus("completed");
          router.replace(`/dashboard/runs/${encodeURIComponent(payload.runId)}`);
        } else void poll(false);
      });
      for (const type of ["failed", "cancelled", "unavailable"]) {
        source.addEventListener(type, () => {
          stop();
          setTransport("polling");
          void poll(true);
        });
      }
      source.onerror = () => {
        if (!live) return;
        if (source?.readyState === EventSource.CLOSED) {
          // The server refused the stream (for example a lost session): fall back to polling.
          streaming = false;
          setTransport("polling");
          timer = setTimeout(() => void poll(true), 2500);
        } else {
          setConnection("Connection interrupted. Reconnecting…");
        }
      };
    };

    void poll(true);
    return () => {
      live = false;
      clearTimeout(timer);
      source?.close();
    };
  }, [id, router]);

  async function cancel() {
    setCancelling(true);
    try {
      const response = await fetch("/api/audit/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jobId: id }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Cancellation unavailable");
      setStatus("cancelled");
      setConfirmCancel(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Cancellation unavailable");
      setConfirmCancel(false);
    } finally {
      setCancelling(false);
    }
  }

  const badge = runStatus(status === "unknown" ? "" : status);
  const retryHref = `/dashboard/audits/new?${new URLSearchParams({ url: targetUrl, ...(siteId ? { site: siteId } : {}) }).toString()}`;
  const liveMessage =
    status === "pending"
      ? "Queued. Waiting for a worker."
      : status === "running"
        ? `Exploring the journey. ${counts.steps} steps, ${counts.findings} potential barriers so far.`
        : status === "cancelled"
          ? "Audit cancelled."
          : status === "failed"
            ? "Audit failed."
            : status === "completed"
              ? "Evidence saved. Opening the run."
              : "";

  return (
    <>
      <Link href="/dashboard/runs" className="mb-4 inline-flex min-h-9 items-center gap-1.5 text-sm font-medium text-fg-muted hover:text-fg">
        <ArrowLeft className="size-4" aria-hidden="true" />
        All runs
      </Link>
      <PageHeader
        meta={
          <Badge tone={badge.tone} dot>
            {status === "unknown" ? "Unavailable" : badge.label}
          </Badge>
        }
        title={goal || "Audit job"}
        description={targetUrl ? <span className="font-mono text-sm">{hostOf(targetUrl)}</span> : undefined}
        actions={
          active ? (
            <Button variant="danger" onClick={() => setConfirmCancel(true)}>
              Cancel audit
            </Button>
          ) : status === "failed" || status === "cancelled" ? (
            <ButtonLink href={retryHref} variant="primary">
              Try again
            </ButtonLink>
          ) : undefined
        }
      />

      <p role="status" className="sr-only">
        {liveMessage}
      </p>

      <div className="grid gap-6">
        {error && (
          <Alert tone="danger" title={status === "failed" ? "The audit failed" : "Something went wrong"}>
            {error}
          </Alert>
        )}
        {connection && <Alert tone="warning">{connection}</Alert>}

        <Card className="p-6">
          <ol aria-label="Audit progress" className="m-0 grid list-none gap-4 p-0 sm:grid-cols-3">
            {phases.map((phase) => {
              const state = status === "cancelled" || status === "failed" ? (phase.key === "pending" ? "done" : "todo") : phaseState(status, phase.key);
              return (
                <li key={phase.key} className="flex items-center gap-3" aria-current={state === "current" ? "step" : undefined}>
                  <span
                    className={cn(
                      "inline-flex size-8 shrink-0 items-center justify-center rounded-full border-2",
                      state === "done" && "border-success-border bg-success-soft text-success",
                      state === "current" && "border-accent bg-accent-soft text-accent-text",
                      state === "todo" && "border-border text-fg-subtle",
                    )}
                  >
                    {state === "done" ? (
                      <Check className="size-4" aria-hidden="true" />
                    ) : state === "current" ? (
                      <CircleDot className="size-4 motion-safe:animate-pulse" aria-hidden="true" />
                    ) : (
                      <Circle className="size-3" aria-hidden="true" />
                    )}
                  </span>
                  <span className={cn("text-sm", state === "todo" ? "text-fg-muted" : "font-semibold text-fg")}>
                    {phase.label}
                    <span className="sr-only"> ({state === "done" ? "done" : state === "current" ? "in progress" : "not started"})</span>
                  </span>
                </li>
              );
            })}
          </ol>
          <dl className="m-0 mt-6 grid grid-cols-3 gap-4 border-t border-border pt-5 text-sm">
            <div>
              <dt className="text-fg-muted">Steps</dt>
              <dd className="m-0 font-mono text-xl font-semibold tabular-nums">{counts.steps}</dd>
            </div>
            <div>
              <dt className="text-fg-muted">Potential barriers</dt>
              <dd className="m-0 font-mono text-xl font-semibold tabular-nums">{counts.findings}</dd>
            </div>
            <div>
              <dt className="text-fg-muted">On this page</dt>
              <dd className="m-0 font-mono text-xl font-semibold tabular-nums">
                {Math.floor(elapsed / 60)}:{String(elapsed % 60).padStart(2, "0")}
              </dd>
            </div>
          </dl>
          {active && (
            <p className="m-0 mt-4 flex items-center gap-2 text-xs text-fg-muted" data-transport={transport}>
              <span aria-hidden="true" className={cn("size-2 rounded-full", transport === "stream" ? "bg-success" : "bg-fg-subtle")} />
              {transport === "stream" ? "Live: events stream as the worker records them." : "Checking for updates every few seconds."}
            </p>
          )}
        </Card>

        <section aria-labelledby="feed-heading">
          <h2 id="feed-heading" className="m-0 mb-3 text-lg font-semibold tracking-tight">
            Recorded so far
          </h2>
          {progress.length ? (
            <ol className="progress-feed m-0 grid list-none gap-0 overflow-hidden rounded-lg border border-border bg-surface p-0">
              {progress.map((item, index) => (
                <li
                  key={`${item.attempt ?? 1}-${item.type}-${item.idx ?? index}-${item.action ?? item.kind ?? index}`}
                  className="flex items-center gap-3 border-b border-border px-4 py-2.5 text-sm last:border-b-0"
                >
                  <span className="w-14 shrink-0 font-mono text-xs text-fg-muted">
                    {typeof item.idx === "number" ? `#${String(item.idx).padStart(2, "0")}` : "—"}
                  </span>
                  {item.type === "finding" ? (
                    <span className="font-semibold text-danger-text">Potential barrier{item.kind ? `: ${humanize(item.kind)}` : ""}</span>
                  ) : (
                    <span className="text-fg">{item.action ? humanize(item.action) : "Step recorded"}</span>
                  )}
                </li>
              ))}
            </ol>
          ) : active ? (
            <p className="m-0 flex items-center gap-2 text-sm text-fg-muted">
              <Spinner label={null} /> Steps appear here as the worker records them. You can leave this page and come back.
            </p>
          ) : (
            <p className="m-0 text-sm text-fg-muted">Nothing was recorded for this job.</p>
          )}
        </section>
      </div>

      <Dialog
        open={confirmCancel}
        onClose={() => setConfirmCancel(false)}
        title="Cancel this audit?"
        description="The worker stops at its next checkpoint. Steps it has not saved are discarded."
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmCancel(false)}>
              Keep running
            </Button>
            <Button variant="danger" loading={cancelling} onClick={() => void cancel()}>
              Cancel audit
            </Button>
          </>
        }
      />
    </>
  );
}
