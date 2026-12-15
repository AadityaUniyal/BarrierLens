"use client";
import { useEffect, useState, useCallback, useRef } from "react";
import { Check, Copy } from "lucide-react";
import { WebhookSettings } from "@/components/product/WebhookSettings";

interface Key {
  id: string;
  name: string;
  key_prefix: string;
  scopes: string[];
  rate_limit_per_min: number;
  created_at: string;
}

type ScopeValue = "audits:read" | "audits:write";

export default function Settings() {
  const [keys, setKeys] = useState<Key[]>([]);
  const [error, setError] = useState("");
  const [secret, setSecret] = useState("");
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [readScope, setReadScope] = useState(true);
  const [writeScope, setWriteScope] = useState(true);
  const [confirmRevokeId, setConfirmRevokeId] = useState<string | null>(null);
  const cancelRevokeRef = useRef<HTMLButtonElement>(null);
  const revokeButtonRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/integrations/api-keys", { cache: "no-store" });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Unable to load keys");
      setKeys(Array.isArray(d.keys) ? d.keys : []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load keys");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/integrations/api-keys", { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Unable to load keys");
        if (active) setKeys(Array.isArray(data.keys) ? data.keys : []);
      })
      .catch((e) => {
        if (active) setError(e instanceof Error ? e.message : "Unable to load keys");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (confirmRevokeId) {
      cancelRevokeRef.current?.focus();
    }
  }, [confirmRevokeId]);

  async function copyKey() {
    if (!secret) return;
    try {
      await navigator.clipboard.writeText(secret);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setError("Clipboard access denied. Copy the key manually from the box above.");
    }
  }

  async function revokeKey(keyId: string) {
    setBusy(true);
    setError("");
    try {
      const r = await fetch(
        `/api/integrations/api-keys?id=${encodeURIComponent(keyId)}`,
        { method: "DELETE" },
      );
      if (!r.ok) {
        const d = await r.json().catch(() => ({}));
        throw new Error(d.error || "Could not revoke key");
      }
      setConfirmRevokeId(null);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not revoke key");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="page-head">
        <div>
          <div className="eyebrow">Access you control</div>
          <h1>API keys</h1>
          <p>
            Create credentials for your integrations. Secret values are shown
            once.
          </p>
        </div>
      </div>

      <form
        className="panel"
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const name = String(new FormData(form).get("name") || "").trim();
          const selectedScopes: ScopeValue[] = [];
          if (readScope) selectedScopes.push("audits:read");
          if (writeScope) selectedScopes.push("audits:write");
          if (selectedScopes.length === 0) {
            setError("Select at least one permission scope.");
            return;
          }
          setBusy(true);
          setError("");
          setSecret("");
          setCopied(false);
          try {
            const r = await fetch("/api/integrations/api-keys", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                name,
                scopes: selectedScopes,
              }),
            });
            const d = await r.json();
            if (!r.ok) throw new Error(d.error || "Unable to create key");
            setSecret(d.key.secretKey);
            form.reset();
            setReadScope(true);
            setWriteScope(true);
            await load();
          } catch (e) {
            setError(e instanceof Error ? e.message : "Unable to create key");
          } finally {
            setBusy(false);
          }
        }}
      >
        <div className="field">
          <label htmlFor="key-name">Key name</label>
          <input
            id="key-name"
            name="name"
            placeholder="Staging CI"
            required
            maxLength={80}
            disabled={busy}
          />
        </div>

        <fieldset className="scope-group">
          <legend>Permissions</legend>
          <div className="scope-options">
            <label className="scope-option">
              <input
                type="checkbox"
                checked={readScope}
                onChange={(e) => setReadScope(e.target.checked)}
                disabled={busy}
              />
              <span>
                <span className="mono">audits:read</span> — List runs and read
                evidence
              </span>
            </label>
            <label className="scope-option">
              <input
                type="checkbox"
                checked={writeScope}
                onChange={(e) => setWriteScope(e.target.checked)}
                disabled={busy}
              />
              <span>
                <span className="mono">audits:write</span> — Queue and cancel
                audits
              </span>
            </label>
          </div>
        </fieldset>

        <button
          type="submit"
          className="button primary"
          disabled={busy}
          aria-busy={busy}
        >
          {busy ? "Creating…" : "Create API key"}
        </button>
      </form>

      {error && (
        <div className="error" role="alert">
          {error}
        </div>
      )}

      {secret && (
        <div className="panel" role="region" aria-label="New API key secret">
          <h2>Save your key securely.</h2>
          <p>This value will not be shown again after you leave this page.</p>
          <pre>{secret}</pre>
          <div className="copy-row">
            <button type="button" className="button primary" onClick={() => void copyKey()}>
              {copied ? (
                <Check size={15} aria-hidden="true" />
              ) : (
                <Copy size={15} aria-hidden="true" />
              )}
              <span>{copied ? "Copied" : "Copy key"}</span>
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
              {copied ? "API key copied to clipboard." : ""}
            </span>
          </div>
        </div>
      )}

      {loading ? (
        <p role="status">Loading keys…</p>
      ) : keys.length ? (
        <div className="run-list">
          {keys.map((k) => (
            <div className="run-row" key={k.id}>
              <div>
                <h3>{k.name}</h3>
                <p>
                  {k.key_prefix}… ·{" "}
                  {new Date(k.created_at).toLocaleDateString()}
                </p>
                <p>
                  {k.scopes.join(", ")} · {k.rate_limit_per_min} requests per
                  minute
                </p>
                {confirmRevokeId === k.id && (
                  <div
                    className="confirm-inline"
                    role="region"
                    aria-label={`Confirm revoking ${k.name}`}
                  >
                    <p>
                      Revoke <strong>{k.name}</strong>? Integrations using it
                      will stop working immediately.
                    </p>
                    <div className="actions">
                      <button
                        type="button"
                        className="button danger small"
                        disabled={busy}
                        aria-busy={busy}
                        onClick={() => void revokeKey(k.id)}
                      >
                        {busy ? "Revoking…" : "Confirm revoke"}
                      </button>
                      <button
                        ref={cancelRevokeRef}
                        type="button"
                        className="button small"
                        disabled={busy}
                        onClick={() => {
                          setConfirmRevokeId(null);
                          revokeButtonRefs.current[k.id]?.focus();
                        }}
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>
              <button
                ref={(el) => {
                  revokeButtonRefs.current[k.id] = el;
                }}
                type="button"
                className="button"
                disabled={busy}
                aria-expanded={confirmRevokeId === k.id}
                onClick={() => setConfirmRevokeId(k.id)}
              >
                Revoke
              </button>
            </div>
          ))}
        </div>
      ) : (
        !error && <p>No active API keys.</p>
      )}

      <WebhookSettings />
    </>
  );
}
