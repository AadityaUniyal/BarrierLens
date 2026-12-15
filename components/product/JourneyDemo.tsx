"use client";

import { useState } from "react";
import { ArrowRight, RotateCcw } from "lucide-react";
import { Badge, Button, cn } from "@/components/ui";

const BROKEN = ["Email address", "Payment details", "Continue", "Email address"];
const FIXED = ["Email address", "Payment details", "Continue", "Order summary"];

/**
 * Illustrative, self-contained example. It never traps the visitor's real keyboard focus:
 * the "focus" here is a highlight driven by explicit buttons.
 */
export function JourneyDemo() {
  const [step, setStep] = useState(0);
  const [fixed, setFixed] = useState(false);
  const path = fixed ? FIXED : BROKEN;
  const controls = fixed ? FIXED : BROKEN.slice(0, 3);
  const finished = step === 3;
  const trapped = finished && !fixed;

  return (
    <section id="demo" aria-labelledby="demo-title" className="scroll-mt-24 rounded-xl border border-border bg-surface p-5 shadow-lg sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <h2 id="demo-title" className="m-0 text-sm font-semibold">
          Interactive example
        </h2>
        <Badge tone="accent">Illustrative</Badge>
      </div>

      <div className="mt-4 rounded-lg border border-border bg-surface-raised p-5" aria-hidden="true">
        <p className="m-0 text-lg font-semibold tracking-tight">Checkout</p>
        <p className="m-0 text-sm text-fg-muted">One more step should be all it takes.</p>
        <div className="mt-4 grid gap-2.5">
          {controls.map((label, index) => {
            const active = path[step] === label && (label !== "Email address" || step === 0 || trapped);
            const isButton = label === "Continue";
            return (
              <div
                key={label}
                className={cn(
                  "flex min-h-11 items-center gap-3 rounded-md border px-3 text-sm transition-all duration-200",
                  isButton ? "justify-center font-semibold" : "",
                  active
                    ? trapped
                      ? "border-danger-text bg-danger-soft text-fg outline-3 outline-offset-2 outline-danger-text"
                      : "border-focus bg-accent-soft text-fg outline-3 outline-offset-2 outline-focus"
                    : "border-border-strong bg-surface text-fg-muted",
                )}
              >
                {!isButton && <span className="font-mono text-xs">0{index + 1}</span>}
                {label}
              </div>
            );
          })}
        </div>
      </div>

      <div className="mt-4 flex items-center gap-1.5" aria-hidden="true">
        {[0, 1, 2, 3].map((i) => (
          <span
            key={i}
            className={cn(
              "h-1.5 flex-1 rounded-full transition-colors",
              i <= step ? (trapped && i === 3 ? "bg-danger-text" : "bg-accent") : "bg-border",
            )}
          />
        ))}
        <span className="ml-2 font-mono text-xs text-fg-muted">{step + 1}/4</span>
      </div>

      <p id="demo-caption" aria-live="polite" className={cn("m-0 mt-4 min-h-12 text-sm", trapped ? "font-semibold text-danger-text" : "text-fg")}>
        {finished
          ? fixed
            ? "The corrected example reaches the order summary. The path continues."
            : "Focus returned to Email. In this example, the user cannot reach the next step."
          : `Step ${step + 1}: focus is on “${path[step]}”. Your own keyboard stays free to leave the demo.`}
      </p>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Button variant="primary" onClick={() => setStep((step + 1) % 4)}>
          {finished ? <RotateCcw aria-hidden="true" /> : <ArrowRight aria-hidden="true" />}
          {finished ? "Replay" : "Next step"}
        </Button>
        <Button
          aria-pressed={fixed}
          onClick={() => {
            setFixed(!fixed);
            setStep(0);
          }}
        >
          {fixed ? "Show barrier" : "Show correction"}
        </Button>
        <a href="#evidence" className="ml-auto inline-flex min-h-11 items-center px-2 text-sm font-medium text-fg-muted underline-offset-4 hover:text-fg hover:underline">
          Exit demo
        </a>
      </div>
    </section>
  );
}
