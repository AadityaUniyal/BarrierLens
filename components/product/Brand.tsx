import Link from "next/link";

/** Wordmark with the aperture mark: a focus ring around the point the path passes through. */
export function Brand() {
  return (
    <Link className="brand inline-flex min-h-11 items-center gap-2.5 rounded-md text-xl font-semibold tracking-[-0.04em] text-fg no-underline" href="/" aria-label="BarrierLens home">
      <svg width="30" height="30" viewBox="0 0 32 32" fill="none" aria-hidden="true">
        <circle cx="16" cy="16" r="12.5" stroke="currentColor" strokeWidth="1.5" />
        <path d="M3.5 19 C 9 19, 11 13, 16 13 S 23 19, 28.5 19" stroke="var(--accent)" strokeWidth="2" strokeLinecap="round" />
        <circle cx="16" cy="13" r="3" fill="var(--accent)" />
      </svg>
      <span>
        Barrier<span className="text-accent-text">Lens</span>
      </span>
    </Link>
  );
}
