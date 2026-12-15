"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useHydrated } from "./useHydrated";

type Target = {
  id: string;
  name: string;
  origin: string;
  environment: string;
  verified_at: string | null;
};

export function SavedTargets() {
  const hydrated = useHydrated();
  const [targets, setTargets] = useState<Target[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editEnvironment, setEditEnvironment] = useState("staging");
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const cancelConfirmRef = useRef<HTMLButtonElement>(null);
  const removeButtonRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/websites", { cache: "no-store" });
      const body = await response.json();
      if (!response.ok)
        throw new Error(body.error || "Unable to load saved targets");
      setTargets(body.targets);
      setError("");
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to load saved targets",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/websites", { cache: "no-store" })
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok)
          throw new Error(body.error || "Unable to load saved targets");
        if (active) setTargets(body.targets);
      })
      .catch((cause) => {
        if (active)
          setError(
            cause instanceof Error
              ? cause.message
              : "Unable to load saved targets",
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (confirmRemoveId) {
      cancelConfirmRef.current?.focus();
    }
  }, [confirmRemoveId]);

  async function removeTarget(targetId: string) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/websites/${encodeURIComponent(targetId)}`, {
        method: "DELETE",
      });
      const body = await response.json();
      if (!response.ok)
        throw new Error(body.error || "Target could not be removed");
      setConfirmRemoveId(null);
      await load();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Target could not be removed",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="page-head">
        <div>
          <div className="eyebrow">Your testing scope</div>
          <h1>Saved targets</h1>
          <p>
            Keep the origins you audit often, with their intended environment.
            Saving an origin does not verify domain ownership.
          </p>
        </div>
      </div>

      <form
        className="panel"
        method="post"
        onSubmit={async (event) => {
          event.preventDefault();
          const form = event.currentTarget;
          const values = new FormData(form);
          setBusy(true);
          setError("");
          try {
            const response = await fetch("/api/websites", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                name: values.get("name"),
                origin: values.get("origin"),
                environment: values.get("environment"),
              }),
            });
            const body = await response.json();
            if (!response.ok)
              throw new Error(body.error || "Target could not be saved");
            form.reset();
            await load();
          } catch (cause) {
            setError(
              cause instanceof Error
                ? cause.message
                : "Target could not be saved",
            );
          } finally {
            setBusy(false);
          }
        }}
      >
        <h2>Save a target</h2>
        <div className="field">
          <label htmlFor="target-name">Name</label>
          <input
            id="target-name"
            name="name"
            required
            maxLength={80}
            placeholder="Checkout staging"
            disabled={busy}
          />
        </div>
        <div className="field">
          <label htmlFor="target-origin">Website origin</label>
          <input
            id="target-origin"
            name="origin"
            type="url"
            required
            placeholder="https://staging.example.com"
            disabled={busy}
          />
        </div>
        <div className="field">
          <label htmlFor="target-environment">Environment</label>
          <select
            id="target-environment"
            name="environment"
            defaultValue="staging"
            disabled={busy}
          >
            <option value="development">Development</option>
            <option value="staging">Staging</option>
            <option value="production">Production</option>
          </select>
        </div>
        <button
          type="submit"
          className="button primary"
          disabled={!hydrated || busy}
          aria-busy={busy}
        >
          {busy ? "Saving…" : "Save target"}
        </button>
      </form>

      {error && (
        <div className="error" role="alert">
          <span>{error}</span>{" "}
          <button
            type="button"
            className="text-link"
            onClick={() => void load()}
          >
            Retry
          </button>
        </div>
      )}

      {loading ? (
        <p role="status">Loading saved targets…</p>
      ) : targets.length ? (
        <div className="run-list" aria-label="Saved targets">
          {targets.map((target) => (
            <div className="run-row" key={target.id}>
              <div>
                <h3>{target.name}</h3>
                <p>
                  {target.origin} · {target.environment} ·{" "}
                  {target.verified_at
                    ? "Domain verified"
                    : "Ownership unverified"}
                </p>
                {editing === target.id && (
                  <form
                    method="post"
                    style={{ marginTop: 16 }}
                    onSubmit={async (event) => {
                      event.preventDefault();
                      setBusy(true);
                      setError("");
                      try {
                        const response = await fetch(
                          `/api/websites/${encodeURIComponent(target.id)}`,
                          {
                            method: "PATCH",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                              name: editName,
                              environment: editEnvironment,
                            }),
                          },
                        );
                        const body = await response.json();
                        if (!response.ok)
                          throw new Error(
                            body.error || "Target could not be updated",
                          );
                        setEditing(null);
                        await load();
                      } catch (cause) {
                        setError(
                          cause instanceof Error
                            ? cause.message
                            : "Target could not be updated",
                        );
                      } finally {
                        setBusy(false);
                      }
                    }}
                  >
                    <div className="field">
                      <label htmlFor={`edit-name-${target.id}`}>
                        Target name
                      </label>
                      <input
                        id={`edit-name-${target.id}`}
                        value={editName}
                        onChange={(event) => setEditName(event.target.value)}
                        required
                        maxLength={80}
                        disabled={busy}
                      />
                    </div>
                    <div className="field">
                      <label htmlFor={`edit-environment-${target.id}`}>
                        Environment
                      </label>
                      <select
                        id={`edit-environment-${target.id}`}
                        value={editEnvironment}
                        onChange={(event) =>
                          setEditEnvironment(event.target.value)
                        }
                        disabled={busy}
                      >
                        <option value="development">Development</option>
                        <option value="staging">Staging</option>
                        <option value="production">Production</option>
                      </select>
                    </div>
                    <div className="actions">
                      <button
                        type="submit"
                        className="button primary"
                        disabled={!hydrated || busy}
                        aria-busy={busy}
                      >
                        Save changes
                      </button>
                      <button
                        type="button"
                        className="button"
                        onClick={() => setEditing(null)}
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                )}

                {confirmRemoveId === target.id && (
                  <div
                    className="confirm-inline"
                    role="region"
                    aria-label={`Confirm removing ${target.name}`}
                  >
                    <p>
                      Remove <strong>{target.name}</strong> from saved targets?
                    </p>
                    <div className="actions">
                      <button
                        type="button"
                        className="button danger small"
                        disabled={busy}
                        aria-busy={busy}
                        onClick={() => void removeTarget(target.id)}
                      >
                        {busy ? "Removing…" : "Confirm remove"}
                      </button>
                      <button
                        ref={cancelConfirmRef}
                        type="button"
                        className="button small"
                        disabled={busy}
                        onClick={() => {
                          setConfirmRemoveId(null);
                          removeButtonRefs.current[target.id]?.focus();
                        }}
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div className="actions">
                <Link
                  className="button"
                  href={`/dashboard/studio?url=${encodeURIComponent(target.origin)}&site=${encodeURIComponent(target.id)}`}
                >
                  Audit ↗
                </Link>
                <button
                  type="button"
                  className="button"
                  disabled={!hydrated || busy}
                  onClick={() => {
                    setConfirmRemoveId(null);
                    setEditing(target.id);
                    setEditName(target.name);
                    setEditEnvironment(target.environment);
                  }}
                >
                  Edit
                </button>
                <button
                  ref={(el) => {
                    removeButtonRefs.current[target.id] = el;
                  }}
                  type="button"
                  className="button"
                  disabled={busy}
                  aria-expanded={confirmRemoveId === target.id}
                  onClick={() => {
                    setEditing(null);
                    setConfirmRemoveId(target.id);
                  }}
                >
                  Remove
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        !error && (
          <div className="empty">
            <h2>No saved targets yet.</h2>
            <p>
              Add a staging or production origin above. You can still audit an
              authorized URL directly.
            </p>
          </div>
        )
      )}
    </>
  );
}
