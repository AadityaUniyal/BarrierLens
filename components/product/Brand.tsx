import Link from "next/link";

export function Brand() {
  return (
    <Link className="brand" href="/" aria-label="BarrierLens home">
      <svg
        width="32"
        height="32"
        viewBox="0 0 32 32"
        fill="none"
        aria-hidden="true"
      >
        <rect x="4" y="4" width="24" height="24" rx="8" stroke="currentColor" />
        <rect
          x="9"
          y="9"
          width="14"
          height="14"
          rx="5"
          stroke="currentColor"
          transform="rotate(45 16 16)"
        />
        <circle cx="16" cy="16" r="3" fill="#99caff" />
      </svg>
      <span>
        Barrier<span style={{ color: "var(--accent)" }}>Lens</span>
      </span>
    </Link>
  );
}
