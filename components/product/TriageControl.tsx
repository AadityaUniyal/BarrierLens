"use client";
import { useEffect, useState } from "react";

type TriageLabel = "accepted" | "rejected" | "needs_review";

const TRIAGE_OPTIONS: ReadonlyArray<{ label: TriageLabel; title: string }> = [
  { label: "accepted", title: "Confirm finding" },
  { label: "rejected", title: "Mark false positive" },
  { label: "needs_review", title: "Needs review" },
];

export function TriageControl({ findingId }: { findingId: string }) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [reviews, setReviews] = useState<
    Array<{ label: string; created_at: string }>
  >([]);

  useEffect(() => {
    let active = true;
    fetch(`/api/findings/triage?findingId=${encodeURIComponent(findingId)}`, {
      cache: "no-store",
    })
      .then((r) => r.json())
      .then((data) => {
        if (active && Array.isArray(data.reviews)) setReviews(data.reviews);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [findingId]);

  const latestLabel = reviews[0]?.label ?? null;

  return (
    <section aria-label="Review finding">
      <h3>Your review</h3>
      <p>
        Record your assessment. This does not change the original detector
        evidence.
      </p>
      <div className="actions">
        {TRIAGE_OPTIONS.map(({ label, title }) => {
          const pressed = latestLabel === label;
          return (
            <button
              key={label}
              type="button"
              className="button"
              aria-pressed={pressed}
              aria-busy={busy}
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                setMessage("");
                try {
                  const response = await fetch("/api/findings/triage", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ findingId, label }),
                  });
                  const data = await response.json();
                  if (!response.ok)
                    throw new Error(data.error || "Review could not be saved");
                  setMessage(`Saved: ${title}`);
                  setReviews((current) => [
                    { label, created_at: new Date().toISOString() },
                    ...current,
                  ]);
                } catch (error) {
                  setMessage(
                    error instanceof Error
                      ? error.message
                      : "Unable to save review",
                  );
                } finally {
                  setBusy(false);
                }
              }}
            >
              {title}
            </button>
          );
        })}
      </div>
      <p role="status" aria-live="polite" style={{ marginTop: 12 }}>
        {message}
      </p>
      {reviews.length > 0 && (
        <details className="evidence-details">
          <summary>Review history ({reviews.length})</summary>
          <ol>
            {reviews.map((review, index) => (
              <li key={`${review.created_at}-${index}`}>
                {review.label.replaceAll("_", " ")} ·{" "}
                {new Date(review.created_at).toLocaleString()}
              </li>
            ))}
          </ol>
        </details>
      )}
    </section>
  );
}
