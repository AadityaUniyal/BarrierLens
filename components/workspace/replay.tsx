"use client";

import { useEffect, useId, useState } from "react";
import { ChevronLeft, ChevronRight, ClipboardCopy, Pause, Play } from "lucide-react";
import { Button, Card } from "@/components/ui";
import { humanize, stepLabel } from "@/components/workspace/format";
import { reproductionScript } from "@/lib/barrierlens/replay/reproduction";
import type { AuditRun, BarrierFinding } from "@/lib/barrierlens/types";

/**
 * Step-through player for the recorded focus path. The current step is shared with the timeline
 * so both show the same position. Playback only starts when the user presses Play.
 */
export function Replay({
  run,
  findings,
  index,
  onIndexChange,
  onSelectFinding,
}: {
  run: AuditRun;
  findings: BarrierFinding[];
  index: number;
  onIndexChange: (index: number) => void;
  onSelectFinding: (id: string) => void;
}) {
  const sliderId = useId();
  const [playing, setPlaying] = useState(false);
  const [copyStatus, setCopyStatus] = useState("");
  const steps = run.steps;
  const step = steps[index];
  const last = steps.length - 1;

  useEffect(() => {
    if (!playing) return;
    if (index >= last) {
      setPlaying(false);
      return;
    }
    const timer = setTimeout(() => onIndexChange(index + 1), 1200);
    return () => clearTimeout(timer);
  }, [playing, index, last, onIndexChange]);

  if (!step) return null;
  const stepFindings = findings.filter((f) => f.stepIdx === step.idx);

  async function copyScript() {
    try {
      await navigator.clipboard.writeText(reproductionScript(run));
      setCopyStatus("Playwright script copied.");
    } catch {
      setCopyStatus("Copy failed. Use the JSON export instead.");
    }
  }

  return (
    <Card className="mb-6 p-5" aria-labelledby={`${sliderId}-title`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id={`${sliderId}-title`} className="m-0 text-lg font-semibold tracking-tight">
          Replay
        </h2>
        <Button size="sm" variant="ghost" onClick={() => void copyScript()}>
          <ClipboardCopy aria-hidden="true" />
          Copy as Playwright script
        </Button>
      </div>
      <p role="status" className="m-0 min-h-5 text-xs text-fg-muted">
        {copyStatus}
      </p>

      <div className="mt-2 flex items-center gap-2">
        <Button size="sm" variant="secondary" onClick={() => onIndexChange(Math.max(0, index - 1))} disabled={index === 0} aria-label="Previous step">
          <ChevronLeft aria-hidden="true" />
        </Button>
        <Button
          size="sm"
          variant="secondary"
          onClick={() => {
            if (index >= last) onIndexChange(0);
            setPlaying((value) => !value);
          }}
          aria-pressed={playing}
        >
          {playing ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
          {playing ? "Pause" : "Play"}
        </Button>
        <Button size="sm" variant="secondary" onClick={() => onIndexChange(Math.min(last, index + 1))} disabled={index === last} aria-label="Next step">
          <ChevronRight aria-hidden="true" />
        </Button>
        <label htmlFor={sliderId} className="sr-only">
          Step
        </label>
        <input
          id={sliderId}
          type="range"
          min={0}
          max={last}
          value={index}
          onChange={(event) => {
            setPlaying(false);
            onIndexChange(Number(event.target.value));
          }}
          aria-valuetext={`Step ${index + 1} of ${steps.length}: ${stepLabel(step)}`}
          className="h-11 min-w-0 flex-1 accent-[var(--accent)]"
        />
        <span className="w-16 shrink-0 text-right font-mono text-xs text-fg-muted">
          {index + 1}/{steps.length}
        </span>
      </div>

      <div aria-live="polite" className="mt-3 rounded-md bg-surface-sunken px-4 py-3 text-sm">
        <p className="m-0 font-semibold text-fg">
          Step {step.idx}: {stepLabel(step)}
          {step.actionType === "type_text" && step.text ? <span className="font-normal text-fg-muted"> “{step.text}”</span> : null}
        </p>
        <p className="m-0 mt-1 break-all font-mono text-xs text-fg-muted">
          {step.activeElementBefore || "page"} → {step.activeElementAfter || "not recorded"}
        </p>
        {stepFindings.length > 0 && (
          <ul className="m-0 mt-2 flex list-none flex-wrap gap-1.5 p-0">
            {stepFindings.map((finding) => (
              <li key={finding.id}>
                <button
                  type="button"
                  onClick={() => onSelectFinding(finding.id)}
                  className="inline-flex min-h-8 items-center rounded-full border border-danger-border bg-danger-soft px-3 text-xs font-semibold text-danger-text"
                >
                  {humanize(finding.kind)}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}
