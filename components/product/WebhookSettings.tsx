"use client";
import { useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";
import { useHydrated } from "./useHydrated";

type Hook = {
  id: string;
  url: string;
  events: string[];
  active: boolean;
  last_status: number | null;
  last_dispatched_at: string | null;
};

export function WebhookSettings() {
  const hydrated = useHydrated();
  const [hooks, setHooks] = useState<Hook[]>([]);
  const [url, setUrl] = useState("");
  const [secret, setSecret] = useState("");
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const cancelRemoveRef = useRef<HTMLButtonElement>(null);
  const removeButtonRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  async function refresh() {
    const response = await fetch("/api/integrations/webhooks", {
      cache: "no-store",
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Could not load webhooks");
    setHooks(Array.isArray(data.webhooks) ? data.webhooks : []);
  }

  useEffect(() => {
    let active = true;
    fetch("/api/integrations/webhooks", { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok)
          throw new Error(data.error || "Could not load webhooks");
        if (active) setHooks(Array.isArray(data.webhooks) ? data.webhooks : []);
      })
      .catch((cause) => {
        if (active)
          setError(
            cause instanceof Error ? cause.message : "Could not load webhooks",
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
      cancelRemoveRef.current?.focus();
    }
  }, [confirmRemoveId]);

  async function create(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setSecret("");
    setCopied(false);
    try {
      const response = await fetch("/api/integrations/webhooks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url, events: ["audit.completed"] }),
      });
      const data = await response.json();
      if (!response.ok)
        throw new Error(data.error || "Could not create webhook");
      setSecret(data.secret);
      setUrl("");
      await refresh();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Could not create webhook",
      );
    } finally {
      setBusy(false);
    }
  }

  async function update(hook: Hook, remove = false) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(
        remove
          ? `/api/integrations/webhooks?id=${encodeURIComponent(hook.id)}`
          : "/api/integrations/webhooks",
        {
          method: remove ? "DELETE" : "PATCH",
          headers: { "Content-Type": "application/json" },
          ...(remove
            ? {}
            : { body: JSON.stringify({ id: hook.id, active: !hook.active }) }),
        },
      );
      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || "Could not update webhook");
      }
      if (remove) setConfirmRemoveId(null);
      await refresh();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Could not update webhook",
      );
    } finally {
      setBusy(false);
    }
  }

  async function copySecret() {
    if (!secret) return;
    try {
      await navigator.clipboard.writeText(secret);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setError(
        "Clipboard access denied. Copy the signing secret manually from the box above.",
      );
    }
  }

  return (
    <section aria-labelledby="webhooks-title" style={{ marginTop: 48 }}>
      <div className="page-head">
        <div>
          <div className="eyebrow">Event delivery</div>
          <h2 id="webhooks-title">Audit webhooks</h2>
          <p>
            Receive a signed event when an audit completes. Save the signing
            secret to verify each delivery.
          </p>
        </div>
      </div>

      <form className="panel" method="post" onSubmit={create}>
        <div className="field">
          <label htmlFor="webhook-url">Endpoint URL</label>
          <input
            id="webhook-url"
            type="url"
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            placeholder="https://example.com/barrierlens-events"
            required
            maxLength={2048}
            disabled={!hydrated || busy}
          />
          <small>Public HTTPS on port 443 · event: audit.completed</small>
        </div>
        <button
          type="submit"
          className="button primary"
          disabled={!hydrated || busy}
          aria-busy={busy}
        >
          {busy ? "Adding…" : "Add webhook"}
        </button>
      </form>

      {error && (
        <div className="error" role="alert">
          {error}
        </div>
      )}

      {secret && (
        <div className="panel" role="region" aria-label="Webhook signing secret">
          <h3>Save the signing secret.</h3>
          <p>It will not be shown again.</p>
          <pre>{secret}</pre>
          <div className="copy-row">
            <button
              type="button"
              className="button primary"
              onClick={() => void copySecret()}
            >
              {copied ? (
                <Check size={15} aria-hidden="true" />
              ) : (
                <Copy size={15} aria-hidden="true" />
              )}
              <span>{copied ? "Copied" : "Copy secret"}</span>
            </button>
            <button
              type="button"
              className="button"
              onClick={() => {
                setSecret("");
                setCopied(false);
              }}
            >
              I have saved it
            </button>
            <span role="status" className="muted" style={{ fontSize: 13 }}>
              {copied ? "Signing secret copied to clipboard." : ""}
            </span>
          </div>
        </div>
      )}

      {loading ? (
        <p role="status">Loading webhooks…</p>
      ) : hooks.length ? (
        <div className="run-list">
          {hooks.map((hook) => (
            <div className="run-row" key={hook.id}>
              <div>
                <h3>{hook.url}</h3>
                <p>
                  {hook.active ? "Active" : "Paused"} · {hook.events.join(", ")}
                </p>
                {hook.last_dispatched_at && (
                  <p>
                    Last delivery:{" "}
                    {new Date(hook.last_dispatched_at).toLocaleString()} · HTTP{" "}
                    {hook.last_status ?? "unknown"}
                  </p>
                )}
                {confirmRemoveId === hook.id && (
                  <div
                    className="confirm-inline"
                    role="region"
                    aria-label={`Confirm removing webhook for ${hook.url}`}
                  >
                    <p>
                      Remove webhook for <strong>{hook.url}</strong>?
                    </p>
                    <div className="actions">
                      <button
                        type="button"
                        className="button danger small"
                        disabled={busy}
                        aria-busy={busy}
                        onClick={() => void update(hook, true)}
                      >
                        {busy ? "Removing…" : "Confirm remove"}
                      </button>
                      <button
                        ref={cancelRemoveRef}
                        type="button"
                        className="button small"
                        disabled={busy}
                        onClick={() => {
                          setConfirmRemoveId(null);
                          removeButtonRefs.current[hook.id]?.focus();
                        }}
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>
              <div className="button-row">
                <button
                  type="button"
                  className="button"
                  disabled={busy}
                  aria-busy={busy}
                  onClick={() => void update(hook)}
                >
                  {hook.active ? "Pause" : "Resume"}
                </button>
                <button
                  ref={(el) => {
                    removeButtonRefs.current[hook.id] = el;
                  }}
                  type="button"
                  className="button"
                  disabled={busy}
                  aria-expanded={confirmRemoveId === hook.id}
                  onClick={() => setConfirmRemoveId(hook.id)}
                >
                  Remove
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        !error && <p>No webhooks configured.</p>
      )}
    </section>
  );
}
