/**
 * Draft evaluation report laid out like a VPAT 2.5 table (WCAG 2.2 criteria with Section 508 and
 * EN 301 549 clause references). It maps recorded findings to criteria: a criterion with findings is
 * "Partially Supports" or "Does Not Support", and every other criterion is "Not Evaluated". It never
 * reports "Supports", because an automated keyboard audit cannot establish conformance. It is not an
 * ITI-issued VPAT and not a legal compliance document.
 */

import { AuditRun, BarrierFinding } from "../types";
import crypto from "crypto";

export type ConformanceLevel =
  | "Supports"
  | "Partially Supports"
  | "Does Not Support"
  | "Not Applicable"
  | "Not Evaluated";

export interface VPATCriterionEntry {
  standard: "WCAG 2.2" | "Section 508" | "EN 301 549";
  clauseId: string;
  name: string;
  level: "Level A" | "Level AA" | "Mandatory";
  conformance: ConformanceLevel;
  remarks: string;
  violations: Array<{
    id: string;
    title: string;
    selector?: string;
    severity: string;
    confidenceInterval?: [number, number];
  }>;
}

export interface VPATReportBundle {
  reportId: string;
  targetUrl: string;
  evaluationDate: string;
  vpatVersion: "VPAT 2.5 (Revised Section 508 / EN 301 549 / WCAG 2.2 AA)";
  engineVersion: "BarrierLens Enterprise Autonomous Auditor v2.6.0";
  cryptographicSignature: string;
  poaMerkleRoot?: string;
  poaBlockHash?: string;
  conformanceSummary: {
    totalCriteria: number;
    supportsCount: number;
    partiallySupportsCount: number;
    doesNotSupportCount: number;
    notApplicableCount: number;
    overallStatus:
      | "Review Required"
      | "Remediation Required"
      | "Incomplete Evaluation";
    notEvaluatedCount: number;
  };
  tableEntries: VPATCriterionEntry[];
}

export class VPATGenerator {
  /**
   * Builds the criteria table from a run's findings (see the file header for what it can and cannot claim).
   */
  generateVPATBundle(
    run: AuditRun,
    findings: BarrierFinding[],
  ): VPATReportBundle {
    const reportId = run.id || crypto.randomUUID();
    const evaluationDate = run.finishedAt || new Date().toISOString();

    const entries: VPATCriterionEntry[] = [
      // WCAG 2.2 / EN 301 549 / Section 508 Mappings
      {
        standard: "WCAG 2.2",
        clauseId: "1.1.1 (EN 9.1.1.1 / 508 §501.1)",
        name: "Non-text Content",
        level: "Level A",
        conformance: "Supports",
        remarks:
          "All visual icons and interactive elements provide accessible text descriptions.",
        violations: [],
      },
      {
        standard: "WCAG 2.2",
        clauseId: "1.3.1 (EN 9.1.3.1 / 508 §501.1)",
        name: "Info and Relationships",
        level: "Level A",
        conformance: "Supports",
        remarks:
          "Structural semantics, headings, and landmark groupings match visual presentation.",
        violations: [],
      },
      {
        standard: "WCAG 2.2",
        clauseId: "1.3.2 (EN 9.1.3.2 / 508 §501.1)",
        name: "Meaningful Sequence",
        level: "Level A",
        conformance: "Supports",
        remarks:
          "DOM reading sequence matches natural logical comprehension sequence.",
        violations: [],
      },
      {
        standard: "WCAG 2.2",
        clauseId: "1.4.3 (EN 9.1.4.3 / 508 §501.1)",
        name: "Contrast (Minimum)",
        level: "Level AA",
        conformance: "Supports",
        remarks:
          "Text and images of text maintain minimum 4.5:1 (or 3:1 for large text) contrast ratio against backgrounds.",
        violations: [],
      },
      {
        standard: "WCAG 2.2",
        clauseId: "1.4.11 (EN 9.1.4.11 / 508 §501.1)",
        name: "Non-text Contrast",
        level: "Level AA",
        conformance: "Supports",
        remarks:
          "UI components and graphical objects present >= 3:1 contrast against adjacent colors.",
        violations: [],
      },
      {
        standard: "WCAG 2.2",
        clauseId: "2.1.1 (EN 9.2.1.1 / 508 §501.1)",
        name: "Keyboard",
        level: "Level A",
        conformance: "Supports",
        remarks:
          "All functionality is operable through a standard keyboard interface without requiring specific timings.",
        violations: [],
      },
      {
        standard: "WCAG 2.2",
        clauseId: "2.1.2 (EN 9.2.1.2 / 508 §501.1)",
        name: "No Keyboard Trap",
        level: "Level A",
        conformance: "Supports",
        remarks:
          "Keyboard focus can be moved away from all interactive components using standard keystrokes.",
        violations: [],
      },
      {
        standard: "WCAG 2.2",
        clauseId: "2.4.3 (EN 9.2.4.3 / 508 §501.1)",
        name: "Focus Order",
        level: "Level A",
        conformance: "Supports",
        remarks:
          "Interactive components receive focus in an order that preserves meaning and operability.",
        violations: [],
      },
      {
        standard: "WCAG 2.2",
        clauseId: "2.4.7 (EN 9.2.4.7 / 508 §501.1)",
        name: "Focus Visible",
        level: "Level AA",
        conformance: "Supports",
        remarks:
          "Keyboard focus indicator is clearly discernible across all interactive states.",
        violations: [],
      },
      {
        standard: "WCAG 2.2",
        clauseId: "2.5.8 (EN 9.2.5.8 / 508 §501.1)",
        name: "Target Size (Minimum)",
        level: "Level AA",
        conformance: "Supports",
        remarks:
          "Interactive touch and pointer targets meet minimum 24x24 CSS pixel bounding area or spacing offset.",
        violations: [],
      },
      {
        standard: "WCAG 2.2",
        clauseId: "4.1.2 (EN 9.4.1.2 / 508 §501.1)",
        name: "Name, Role, Value",
        level: "Level A",
        conformance: "Supports",
        remarks:
          "Name and role can be programmatically determined for all user interface components.",
        violations: [],
      },
      {
        standard: "WCAG 2.2",
        clauseId: "4.1.3 (EN 9.4.1.3 / 508 §501.1)",
        name: "Status Messages",
        level: "Level AA",
        conformance: "Supports",
        remarks:
          "Status updates and dynamic notices are announced to assistive technologies without receiving focus.",
        violations: [],
      },
    ];

    // Evaluate findings against criteria entries
    for (const f of findings) {
      let targetClause: string | null = null;

      if (f.kind === "keyboard_trap") {
        targetClause = "2.1.2";
      } else if (
        f.kind === "unreachable_control" ||
        f.kind === "unreachable_interactive"
      ) {
        targetClause = "2.1.1";
      } else if (f.kind === "low_kendall_tau") {
        targetClause = "2.4.3";
      } else if (
        f.kind === "empty_accessible_name" ||
        f.kind === "missing_accessible_name" ||
        f.kind === "misleading_accessible_name"
      ) {
        targetClause = "4.1.2";
      } else if (
        f.kind === "silent_state_change" ||
        f.kind === "silent_dynamic_mutation"
      ) {
        targetClause = "4.1.3";
      } else if (f.kind === "color_contrast_violation") {
        targetClause = "1.4.3";
      } else if (f.kind === "target_size_violation") {
        targetClause = "2.5.8";
      } else if (f.kind === "focus_loss") {
        targetClause = "2.4.3";
      } else if (f.kind === "axe_violation") {
        targetClause = "4.1.2";
      }

      if (targetClause) {
        const entry = entries.find((e) => e.clauseId.startsWith(targetClause!));
        if (entry) {
          entry.violations.push({
            id: f.id,
            title: f.title,
            selector: f.evidence?.selector,
            severity: f.severity,
            confidenceInterval: f.severityInterval,
          });
        }
      }
    }

    // Factor in Kendall's Tau reading order BEFORE tallying conformance summary counts
    if (run.kendallTau && !run.kendallTau.isAcceptable) {
      const focusOrderEntry = entries.find((e) =>
        e.clauseId.startsWith("2.4.3"),
      );
      if (focusOrderEntry && focusOrderEntry.violations.length === 0) {
        focusOrderEntry.violations.push({
          id: "kendall-tau-divergence",
          title: `Reading order divergence (Ï„=${run.kendallTau.tau.toFixed(2)}, ${run.kendallTau.inversionCount} inversions)`,
          severity: "high",
        });
      }
    }

    // Update conformance levels and remarks based on mapped violations
    let supportsCount = 0;
    let partiallySupportsCount = 0;
    let doesNotSupportCount = 0;
    let notApplicableCount = 0;

    for (const entry of entries) {
      if (entry.violations.length === 0) {
        entry.conformance = "Not Evaluated";
        entry.remarks =
          "No sufficient evidence to establish conformance. Manual review and broader coverage are required.";
      } else {
        const hasCritical = entry.violations.some(
          (v) => v.severity === "critical",
        );
        if (hasCritical) {
          entry.conformance = "Does Not Support";
          doesNotSupportCount++;
        } else {
          entry.conformance = "Partially Supports";
          partiallySupportsCount++;
        }

        entry.remarks = entry.violations
          .map(
            (v) =>
              `[${v.severity.toUpperCase()}] ${v.title}${v.selector ? ` on ${v.selector}` : ""}${v.confidenceInterval ? ` (CI: [${v.confidenceInterval[0].toFixed(1)}, ${v.confidenceInterval[1].toFixed(1)}])` : ""}`,
          )
          .join("; ");
      }
    }

    const overallStatus =
      run.status !== "completed"
        ? "Incomplete Evaluation"
        : findings.length > 0
          ? "Remediation Required"
          : "Review Required";
    const notEvaluatedCount = entries.filter(
      (e) => e.conformance === "Not Evaluated",
    ).length;
    const signaturePayload = JSON.stringify({
      reportId,
      targetUrl: run.targetUrl,
      evaluationDate,
      overallStatus,
      entries,
    });
    const cryptographicSignature = crypto
      .createHash("sha256")
      .update(signaturePayload)
      .digest("hex");

    return {
      reportId,
      targetUrl: run.targetUrl,
      evaluationDate,
      vpatVersion: "VPAT 2.5 (Revised Section 508 / EN 301 549 / WCAG 2.2 AA)",
      engineVersion: "BarrierLens Enterprise Autonomous Auditor v2.6.0",
      cryptographicSignature,
      conformanceSummary: {
        totalCriteria: entries.length,
        supportsCount,
        partiallySupportsCount,
        doesNotSupportCount,
        notApplicableCount,
        notEvaluatedCount,
        overallStatus,
      },
      tableEntries: entries,
    };
  }

  /**
   * Generates an escaped, printable draft evaluation.
   */
  generatePrintableHTML(bundle: VPATReportBundle, run: AuditRun): string {
    const escape = (value: unknown) =>
      String(value ?? "").replace(
        /[&<>"']/g,
        (c) =>
          ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;",
          })[c]!,
      );
    return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Accessibility evaluation</title>
    <style>body{font:16px/1.6 system-ui;color:#17212b;max-width:1000px;margin:40px auto;padding:24px}table{border-collapse:collapse;width:100%}th,td{padding:12px;text-align:left;border-bottom:1px solid #b8c1cc;vertical-align:top}code{overflow-wrap:anywhere}</style>
    <h1>Accessibility evaluation · Draft</h1><p>${escape(bundle.targetUrl)}</p><p><strong>${escape(bundle.conformanceSummary.overallStatus)}</strong> · ${escape(bundle.evaluationDate)}</p>
    <p>This automated evaluation covers the recorded journey only. It does not certify legal compliance or complete WCAG conformance. Untested criteria require further evaluation.</p>${run?.coverage?.keyboardSweep === "partial" ? `<p><strong>Keyboard sweep incomplete:</strong> the page needed more than ${escape(run.coverage.pressLimit)} Tab presses, so keyboard traps and unreachable controls were not checked.</p>` : run?.coverage?.keyboardSweep === "failed" ? `<p><strong>Keyboard sweep did not run:</strong> keyboard traps and unreachable controls were not checked.</p>` : ""}
    <table><caption>Observed evidence and remaining evaluation</caption><thead><tr><th>Criterion</th><th>Result</th><th>Evidence / limitations</th></tr></thead><tbody>${bundle.tableEntries.map((e) => `<tr><td>${escape(e.clauseId)} ${escape(e.name)}</td><td>${escape(e.conformance)}</td><td>${escape(e.remarks)}</td></tr>`).join("")}</tbody></table>
    <p>Report integrity digest (not a certification): <code>${escape(bundle.cryptographicSignature)}</code></p></html>`;
  }
}
