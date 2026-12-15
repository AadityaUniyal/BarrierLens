import type { ComponentProps, ReactNode } from "react";
import { cn } from "./cn";

export type Tone = "neutral" | "accent" | "info" | "success" | "warning" | "danger";

const badgeTones: Record<Tone, string> = {
  neutral: "border-border bg-surface-sunken text-fg-muted",
  accent: "border-accent bg-accent-soft text-accent-text",
  info: "border-info-border bg-info-soft text-info",
  success: "border-success-border bg-success-soft text-success",
  warning: "border-warning-border bg-warning-soft text-warning",
  danger: "border-danger-border bg-danger-soft text-danger-text",
};

/** Short status label. Meaning is carried by the text; colour only reinforces it. */
export function Badge({
  tone = "neutral",
  dot = false,
  className,
  children,
  ...props
}: ComponentProps<"span"> & { tone?: Tone; dot?: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold",
        badgeTones[tone],
        className,
      )}
      {...props}
    >
      {dot && <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}

export function Card({ className, ...props }: ComponentProps<"section">) {
  return (
    <section
      className={cn("rounded-lg border border-border bg-surface text-fg shadow-sm", className)}
      {...props}
    />
  );
}

export function CardHeader({
  title,
  description,
  actions,
  headingLevel: Heading = "h2",
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  headingLevel?: "h2" | "h3" | "h4";
  className?: string;
}) {
  return (
    <header className={cn("flex flex-wrap items-start justify-between gap-3 border-b border-border px-5 py-4", className)}>
      <div className="min-w-0">
        <Heading className="m-0 text-base font-semibold tracking-tight text-fg">{title}</Heading>
        {description && <p className="m-0 mt-1 text-sm text-fg-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  );
}

export function CardBody({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("px-5 py-4", className)} {...props} />;
}

const alertTones: Record<Exclude<Tone, "neutral" | "accent">, string> = {
  info: "border-info-border bg-info-soft",
  success: "border-success-border bg-success-soft",
  warning: "border-warning-border bg-warning-soft",
  danger: "border-danger-border bg-danger-soft",
};
const alertTitle: Record<keyof typeof alertTones, string> = {
  info: "text-info",
  success: "text-success",
  warning: "text-warning",
  danger: "text-danger-text",
};

/**
 * Inline message. Danger alerts use role="alert" (interrupting); the others use
 * role="status" (polite). Render the container before inserting text for reliable announcement.
 */
export function Alert({
  tone = "info",
  title,
  children,
  className,
}: {
  tone?: keyof typeof alertTones;
  title?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div
      role={tone === "danger" ? "alert" : "status"}
      className={cn("rounded-md border px-4 py-3 text-sm text-fg", alertTones[tone], className)}
    >
      {title && <p className={cn("m-0 font-semibold", alertTitle[tone])}>{title}</p>}
      {children && <div className={cn("text-fg", title && "mt-1")}>{children}</div>}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
  icon,
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  icon?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center gap-3 rounded-lg border border-dashed border-border-strong bg-surface-raised px-6 py-12 text-center",
        className,
      )}
    >
      {icon && <div className="text-fg-muted [&_svg]:size-6" aria-hidden="true">{icon}</div>}
      <h2 className="m-0 text-lg font-semibold tracking-tight text-fg">{title}</h2>
      {description && <p className="m-0 max-w-prose text-sm text-fg-muted">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function Kbd({ className, ...props }: ComponentProps<"kbd">) {
  return (
    <kbd
      className={cn(
        "inline-flex min-w-6 items-center justify-center rounded-sm border border-border-strong border-b-2 bg-surface-raised px-1.5 font-mono text-xs text-fg",
        className,
      )}
      {...props}
    />
  );
}
