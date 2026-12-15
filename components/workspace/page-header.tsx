import type { ReactNode } from "react";
import { cn } from "@/components/ui/cn";

/** One H1 per page, a short purpose line, and the page's actions. */
export function PageHeader({
  title,
  description,
  actions,
  meta,
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  meta?: ReactNode;
  className?: string;
}) {
  return (
    <header className={cn("mb-8 flex flex-wrap items-end justify-between gap-x-6 gap-y-4", className)}>
      <div className="min-w-0 max-w-3xl">
        {meta && <div className="mb-3 flex flex-wrap items-center gap-2">{meta}</div>}
        <h1 className="m-0 text-2xl font-semibold tracking-tight text-fg text-balance sm:text-3xl">{title}</h1>
        {description && <p className="m-0 mt-2 text-base text-fg-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

export function SectionHeading({
  id,
  title,
  description,
  actions,
}: {
  id?: string;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 id={id} className="m-0 text-lg font-semibold tracking-tight text-fg">
          {title}
        </h2>
        {description && <p className="m-0 mt-1 text-sm text-fg-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Stat({ label, value, hint }: { label: ReactNode; value: ReactNode; hint?: ReactNode }) {
  return (
    <div className="rounded-lg border border-border bg-surface p-4 shadow-sm">
      <dt className="text-sm text-fg-muted">{label}</dt>
      <dd
        className={cn(
          "m-0 mt-1 font-semibold tracking-tight text-fg",
          typeof value === "number" ? "font-mono text-2xl tabular-nums" : "text-xl",
        )}
      >
        {value}
      </dd>
      {hint && <dd className="m-0 mt-1 text-xs text-fg-muted">{hint}</dd>}
    </div>
  );
}

export function TimeAgo({ iso, label }: { iso?: string | null; label: string }) {
  if (!iso) return <span>Time unavailable</span>;
  return (
    <time dateTime={iso} title={new Date(iso).toLocaleString()}>
      {label}
    </time>
  );
}
