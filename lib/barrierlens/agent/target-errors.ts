/**
 * A target that cannot be audited as served (for example, an automated-traffic challenge instead of the
 * page). Retrying will not help, and reporting it as a finding would turn "nothing was tested" into a
 * clean-looking result, so the audit stops with this error instead.
 */
export class TargetUnavailableError extends Error {
  /** The worker fails the job at once instead of retrying. */
  readonly permanent = true;
  /** Safe to show to the user who queued the audit. */
  readonly publicMessage: string;

  constructor(publicMessage: string) {
    super(publicMessage);
    this.name = 'TargetUnavailableError';
    this.publicMessage = publicMessage;
  }
}

const CHALLENGE_TITLES = ['just a moment', 'attention required', 'verify you are human', 'access denied'];

/**
 * Recognise an automated-traffic check served in place of the page. Uses only the response status and
 * the document title, so a page that merely mentions a CDN is not mistaken for a challenge.
 */
export function detectBlockedTarget(status: number | null | undefined, title: string | null | undefined): string | null {
  const t = (title ?? '').trim().toLowerCase();
  const challengeTitle = CHALLENGE_TITLES.some((needle) => t.includes(needle));
  if (status === 403 || status === 429 || (challengeTitle && (status === 503 || status === 200 || !status))) {
    const reason = status === 429 ? 'rate-limited the audit browser' : challengeTitle ? 'served an automated-traffic check instead of the page' : 'refused the audit browser';
    return `The site ${reason} (HTTP ${status ?? 'unknown'}${title ? `, "${title.trim().slice(0, 80)}"` : ''}). Nothing on the page was audited.`;
  }
  return null;
}
