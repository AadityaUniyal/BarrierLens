import type { BarrierFinding, FindingKind } from '../types';

/**
 * Severity is a fixed, documented rule per finding kind, not a model output.
 *
 * - critical: the keyboard user cannot continue at all (focus is trapped).
 * - high: a control, message or meaning is unavailable to a keyboard or screen-reader user.
 * - medium: the page is still usable but harder to use or understand.
 *
 * axe-core findings keep axe's own impact rating (see axe-baseline-runner).
 */
const SEVERITY_BY_KIND: Partial<Record<FindingKind, BarrierFinding['severity']>> = {
  keyboard_trap: 'critical',
  unreachable_control: 'high',
  silent_state_change: 'high',
  misleading_accessible_name: 'high',
  empty_accessible_name: 'medium',
  low_kendall_tau: 'medium',
  focus_loss: 'medium',
};

export function severityFor(kind: FindingKind): BarrierFinding['severity'] {
  return SEVERITY_BY_KIND[kind] ?? 'medium';
}
