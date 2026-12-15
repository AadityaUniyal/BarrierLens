"use client";
import { useEffect, useState, useCallback } from "react";

export interface RunSummary {
  id: string;
  target_url: string;
  target_name?: string | null;
  target_environment?: string | null;
  goal_text: string;
  status: string;
  started_at: string;
  created_at?: string;
  findings_count?: number;
}

export interface FindingSummary {
  id: string;
  run_id: string;
  kind: string;
  severity: number | string;
  trust_tier?: string;
  wcag?: string[];
  status?: string | null;
  created_at?: string;
  evidence: Record<string, unknown>;
}

export function useRuns() {
  const [data, setData] = useState<{
    jobs: RunSummary[];
    runs: RunSummary[];
    findings: FindingSummary[];
  }>({ jobs: [], runs: [], findings: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const reload = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/runs/list", { cache: "no-store" });
      const body = await res.json();
      if (!res.ok)
        throw new Error(body.error || "Unable to load audit history");
      setData({
        jobs: Array.isArray(body.jobs) ? body.jobs : [],
        runs: Array.isArray(body.runs) ? body.runs : [],
        findings: Array.isArray(body.findings) ? body.findings : [],
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load history");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/runs/list", { cache: "no-store" })
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || "History unavailable");
        if (active) {
          setData({
            jobs: Array.isArray(body.jobs) ? body.jobs : [],
            runs: Array.isArray(body.runs) ? body.runs : [],
            findings: Array.isArray(body.findings) ? body.findings : [],
          });
        }
      })
      .catch((e) => {
        if (active)
          setError(e instanceof Error ? e.message : "History unavailable");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return { ...data, loading, error, reload };
}
