import Link from "next/link";
export default function Repairs() {
  return (
    <>
      <div className="page-head">
        <div>
          <div className="eyebrow">Review before release</div>
          <h1>Source repairs</h1>
          <p>A proposed change needs evidence of its own.</p>
        </div>
      </div>
      <div className="empty">
        <span className="status">Not available yet</span>
        <h2 style={{ marginTop: 24 }}>
          Verified source repairs are in development.
        </h2>
        <p>
          Repository authorization, commit-bound patches, isolated builds, and
          replay must be connected before publishing repairs from this
          workspace.
        </p>
        <Link className="button primary" href="/dashboard/issues">
          Inspect findings →
        </Link>
      </div>
    </>
  );
}
