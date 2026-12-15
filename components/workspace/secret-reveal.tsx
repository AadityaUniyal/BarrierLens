"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Shows a one-time secret with copy support. The heading is announced when it appears. */
export function SecretReveal({
  heading,
  note,
  secret,
  copyLabel,
  onDismiss,
}: {
  heading: string;
  note: string;
  secret: string;
  copyLabel: string;
  onDismiss: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState("");
  return (
    <div role="region" aria-label={heading} className="rounded-lg border border-warning-border bg-warning-soft p-5">
      <h3 className="m-0 text-base font-semibold text-fg">{heading}</h3>
      <p className="m-0 mt-1 text-sm text-fg">{note}</p>
      <pre className="m-0 mt-3 overflow-x-auto rounded-md border border-border bg-surface p-3 text-sm">{secret}</pre>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button
          variant="primary"
          size="sm"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(secret);
              setCopied(true);
              setCopyError("");
              setTimeout(() => setCopied(false), 2500);
            } catch {
              setCopyError("Clipboard access was denied. Select the value above and copy it manually.");
            }
          }}
        >
          {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
          {copied ? "Copied" : copyLabel}
        </Button>
        <Button size="sm" onClick={onDismiss}>
          I have saved it
        </Button>
        <span role="status" className="text-sm text-fg">
          {copied ? "Copied to clipboard." : copyError}
        </span>
      </div>
    </div>
  );
}
