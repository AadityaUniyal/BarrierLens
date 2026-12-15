import type { Tone } from "@/components/ui/surface";

export type SeverityBucket = "critical" | "serious" | "moderate" | "low";

/** Normalise the detector's word or 0–10 score into four reviewable buckets. */
export function severityBucket(severity: number | string | null | undefined): SeverityBucket {
  if (typeof severity === "string") {
    const s = severity.toLowerCase();
    if (s === "critical") return "critical";
    if (s === "serious" || s === "high") return "serious";
    if (s === "moderate" || s === "medium") return "moderate";
    if (s === "low") return "low";
  }
  const score = Number(severity);
  if (Number.isFinite(score)) {
    if (score >= 8.5) return "critical";
    if (score >= 6.5) return "serious";
    if (score >= 3.5) return "moderate";
  }
  return "low";
}

export const severityMeta: Record<SeverityBucket, { label: string; tone: Tone }> = {
  critical: { label: "Critical", tone: "danger" },
  serious: { label: "Serious", tone: "danger" },
  moderate: { label: "Moderate", tone: "warning" },
  low: { label: "Low", tone: "neutral" },
};

export function runStatus(status: string | null | undefined): { label: string; tone: Tone } {
  switch (status) {
    case "completed":
      return { label: "Completed", tone: "success" };
    case "failed":
      return { label: "Incomplete", tone: "danger" };
    case "running":
      return { label: "Running", tone: "info" };
    case "queued":
    case "pending":
      return { label: "Queued", tone: "neutral" };
    case "cancelled":
      return { label: "Cancelled", tone: "neutral" };
    default:
      return { label: status || "Recorded", tone: "neutral" };
  }
}

export function triageStatus(status: string | null | undefined): { label: string; tone: Tone } {
  if (status === "accepted") return { label: "Confirmed", tone: "danger" };
  if (status === "rejected") return { label: "False positive", tone: "neutral" };
  if (status === "needs_review") return { label: "Needs review", tone: "warning" };
  return { label: "Unreviewed", tone: "neutral" };
}

export const trustTierLabel: Record<string, string> = {
  proven: "Proven by graph analysis",
  observed: "Observed during the run",
  suspected: "Suspected, needs confirmation",
};

/** "keyboard_trap" → "Keyboard trap" */
export function humanize(value: string | null | undefined) {
  if (!value) return "";
  const text = value.replaceAll("_", " ").trim();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

const relative = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
const units: [Intl.RelativeTimeFormatUnit, number][] = [
  ["year", 31_536_000],
  ["month", 2_592_000],
  ["week", 604_800],
  ["day", 86_400],
  ["hour", 3_600],
  ["minute", 60],
];

/** "3 hours ago". Pair with an absolute timestamp in a <time> title for precision. */
export function timeAgo(iso: string | null | undefined) {
  if (!iso) return "Time unavailable";
  const seconds = (new Date(iso).getTime() - Date.now()) / 1000;
  if (!Number.isFinite(seconds)) return "Time unavailable";
  for (const [unit, size] of units) {
    if (Math.abs(seconds) >= size) return relative.format(Math.round(seconds / size), unit);
  }
  return "just now";
}

export function absoluteTime(iso: string | null | undefined) {
  if (!iso) return "";
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? ""
    : date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

export function hostOf(url: string | null | undefined) {
  if (!url) return "";
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

export function stepLabel(step: { actionType: string; key?: string }) {
  if (step.actionType === "press_key") return `Press ${step.key || "key"}`;
  if (step.actionType === "type_text") return "Enter text";
  if (step.actionType === "wait") return "Observe page";
  return "Activate control";
}
