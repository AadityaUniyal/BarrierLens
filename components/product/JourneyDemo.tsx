"use client";
import { useState } from "react";

const steps = ["Email address", "Payment details", "Continue", "Email address"];

export function JourneyDemo() {
  const [step, setStep] = useState(0);
  const [fixed, setFixed] = useState(false);
  const labels = fixed
    ? ["Email address", "Payment details", "Continue", "Order summary"]
    : steps;

  return (
    <div className="story-panel" id="demo">
      <div className="panel-top">
        <span>INTERACTIVE EXAMPLE</span>
        <span>Keyboard journey / 01</span>
      </div>
      <div className="demo-window">
        <h2 style={{ fontSize: 20 }}>A simple checkout.</h2>
        <p style={{ fontSize: 14 }}>One more step should be all it takes.</p>
        {[
          "Email address",
          "Payment details",
          "Continue",
          ...(fixed ? ["Order summary"] : []),
        ].map((label, i) => {
          const isActive = labels[step] === label;
          return (
            <div
              key={label}
              className={`demo-node ${isActive ? "active" : ""}`}
            >
              <span className="mono">0{i + 1}</span> &nbsp; {label}
              {isActive ? " · focus" : ""}
            </div>
          );
        })}
      </div>
      <div className="demo-path" aria-hidden="true">
        {[0, 1, 2, 3].map((i) => (
          <span className={i <= step ? "on" : ""} key={i} />
        ))}
        {step + 1}/4
      </div>
      <p className="demo-caption" aria-live="polite">
        {step === 3
          ? fixed
            ? "The corrected example reaches the order summary. The path continues."
            : "Focus returned to Email. In this example, the user cannot reach the next step."
          : "Follow the focus through this illustrative checkout. Your keyboard remains free to leave the demo."}
      </p>
      <div className="actions">
        <button
          type="button"
          className="button primary"
          onClick={() => setStep((step + 1) % 4)}
        >
          {step === 3 ? "Replay" : "Next step"} →
        </button>
        <button
          type="button"
          className="button"
          aria-pressed={fixed}
          onClick={() => {
            setFixed(!fixed);
            setStep(0);
          }}
        >
          {fixed ? "Show barrier" : "Show correction"}
        </button>
        <a className="text-link" href="#evidence">
          Exit demo
        </a>
      </div>
    </div>
  );
}
