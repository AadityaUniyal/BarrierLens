import type { BarrierFinding } from '../types';

/**
 * Compare two runs of the same journey. A finding's identity is its kind plus the element it
 * concerns, so the same barrier on the same element matches across runs even though finding
 * ids, titles, scores and timestamps differ.
 */

export interface FindingChange {
  fingerprint: string;
  kind: string;
  location: string;
  /** The finding in the newer run (persisting, new) or the older run (resolved). */
  finding: BarrierFinding;
}

export interface RunDiff {
  introduced: FindingChange[];
  resolved: FindingChange[];
  persisting: FindingChange[];
}

const LOCATION_KEYS = ['selector', 'targetSelector', 'entryNodeId'] as const;

function asList(value: unknown): string[] {
  if (typeof value === 'string' && value.trim()) return [value.trim()];
  if (Array.isArray(value)) return value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0).map((item) => item.trim());
  return [];
}

/** The element(s) a finding is about, normalized so cosmetic selector differences do not split identities. */
export function findingLocation(finding: BarrierFinding): string {
  const evidence = (finding.evidence ?? {}) as Record<string, unknown>;
  const certificate = (finding.certificate ?? {}) as unknown as Record<string, unknown>;

  // A trap is identified by the set of elements it cycles through, in any order.
  const component = asList(certificate.componentNodeIds).length ? asList(certificate.componentNodeIds) : asList(evidence.trappedComponent);
  if (component.length) return [...new Set(component)].sort().join(' | ');

  for (const key of LOCATION_KEYS) {
    const value = asList(key === 'selector' ? finding.selector ?? evidence.selector : evidence[key])[0];
    if (value) return value.replace(/\s+/g, ' ');
  }
  // No element recorded (page-level findings): fall back to the rule set.
  return `page:${[...(finding.wcagRules ?? [])].sort().join(',')}`;
}

export function findingFingerprint(finding: BarrierFinding): string {
  return `${finding.kind}::${findingLocation(finding)}`;
}

function index(findings: BarrierFinding[]): Map<string, FindingChange> {
  const map = new Map<string, FindingChange>();
  for (const finding of findings) {
    const fingerprint = findingFingerprint(finding);
    if (!map.has(fingerprint)) map.set(fingerprint, { fingerprint, kind: finding.kind, location: findingLocation(finding), finding });
  }
  return map;
}

/** Diff `current` against `baseline` (the earlier run). */
export function diffRuns(baseline: BarrierFinding[], current: BarrierFinding[]): RunDiff {
  const before = index(baseline);
  const after = index(current);
  const byKind = (a: FindingChange, b: FindingChange) => a.kind.localeCompare(b.kind) || a.location.localeCompare(b.location);
  return {
    introduced: [...after.values()].filter((change) => !before.has(change.fingerprint)).sort(byKind),
    resolved: [...before.values()].filter((change) => !after.has(change.fingerprint)).sort(byKind),
    persisting: [...after.values()].filter((change) => before.has(change.fingerprint)).sort(byKind),
  };
}
