export type AuditProgressEvent = {
  type: 'step' | 'finding';
  attempt: number;
  idx?: number;
  action?: string;
  kind?: string;
};

export function currentAttemptProgress(payload: Record<string, unknown>, attempt: number): AuditProgressEvent[] {
  if (!Array.isArray(payload.progress)) return [];
  return payload.progress.filter((event): event is AuditProgressEvent =>
    !!event && typeof event === 'object' &&
    (event.type === 'step' || event.type === 'finding') &&
    (event.attempt === attempt || (attempt === 1 && event.attempt === undefined))
  );
}
