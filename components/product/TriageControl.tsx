"use client";

import { useEffect, useState } from "react";
import { Check, CircleHelp, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { absoluteTime } from "@/components/workspace/format";

type TriageLabel = "accepted" | "rejected" | "needs_review";

const OPTIONS: ReadonlyArray<{ label: TriageLabel; title: string; Icon: typeof Check }> = [
  { label: "accepted", title: "Confirm finding", Icon: Check },
  { label: "rejected", title: "Mark false positive", Icon: X },
  { label: "needs_review", title: "Needs review", Icon: CircleHelp },
];

/** Records a reviewer's judgement next to, never instead of, the detector's evidence. */
export function TriageControl({ findingId }: { findingId: string }) {
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [reviews, setReviews] = useState<Array<{ label: string; created_at: string }>>([]);

  useEffect(() => {
    let active = true;
    fetch(`/api/findings/triage?findingId=${encodeURIComponent(findingId)}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((data) => {
        if (active && Array.isArray(data.reviews)) setReviews(data.reviews);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [findingId]);

  const latest = reviews[0]?.label ?? null;

  async function save(label: TriageLabel, title: string) {
    setBusy(true);
    setMessage("");
    setFailed(false);
    try {
      const response = await fetch("/api/findings/triage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ findingId, label }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Review could not be saved");
      setMessage(`Saved: ${title}`);
      setReviews((current) => [{ label, created_at: new Date().toISOString() }, ...current]);
    } catch (error) {
      setFailed(true);
      setMessage(error instanceof Error ? error.message : "Unable to save review");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-3">
      <p className="m-0 text-sm text-fg-muted">Your assessment is stored separately and does not change the detector&apos;s evidence.</p>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Review this finding">
        {OPTIONS.map(({ label, title, Icon }) => (
          <Button
            key={label}
            size="sm"
            variant={latest === label ? "primary" : "secondary"}
            aria-pressed={latest === label}
            disabled={busy}
            onClick={() => void save(label, title)}
          >
            <Icon aria-hidden="true" />
            {title}
          </Button>
        ))}
      </div>
      <p role="status" className={`m-0 min-h-5 text-sm ${failed ? "text-danger-text" : "text-fg-muted"}`}>
        {message}
      </p>
      {reviews.length > 0 && (
        <details className="text-sm">
          <summary className="cursor-pointer font-semibold text-fg">Review history ({reviews.length})</summary>
          <ol className="m-0 mt-2 grid gap-1 pl-5 text-fg-muted">
            {reviews.map((review, index) => (
              <li key={`${review.created_at}-${index}`}>
                {review.label.replaceAll("_", " ")} · {absoluteTime(review.created_at)}
              </li>
            ))}
          </ol>
        </details>
      )}
    </div>
  );
}
