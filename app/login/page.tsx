"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Brand } from "@/components/product/Brand";
import { authClient } from "@/lib/auth-client";

export default function LoginPage() {
  const router = useRouter();
  const [signup, setSignup] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  return (
    <main id="main" className="auth-page">
      <Brand />
      <div className="eyebrow">Your accessibility workspace</div>
      <h1>{signup ? "Start with a fresh perspective." : "Welcome back."}</h1>
      <p>
        {signup
          ? "Create an account to save audits and inspect your evidence."
          : "Sign in to your projects and recorded journeys."}
      </p>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setError("");
          setBusy(true);
          const data = new FormData(e.currentTarget);
          try {
            const credentials = {
              email: String(data.get("email")),
              password: String(data.get("password")),
            };
            const result = signup
              ? await authClient.signUp.email({
                  ...credentials,
                  name: String(data.get("name")),
                })
              : await authClient.signIn.email(credentials);
            if (result.error)
              throw new Error(result.error.message || "Authentication failed");
            router.replace("/dashboard");
            router.refresh();
          } catch (err) {
            setError(err instanceof Error ? err.message : "Unable to sign in");
          } finally {
            setBusy(false);
          }
        }}
      >
        {signup && (
          <div className="field">
            <label htmlFor="name">Name</label>
            <input
              id="name"
              name="name"
              autoComplete="name"
              required
              disabled={busy}
            />
          </div>
        )}
        <div className="field">
          <label htmlFor="email">Email address</label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            required
            disabled={busy}
          />
        </div>
        <div className="field">
          <label htmlFor="password">Password</label>
          <div className="password-wrap">
            <input
              id="password"
              name="password"
              type={showPassword ? "text" : "password"}
              minLength={8}
              autoComplete={signup ? "new-password" : "current-password"}
              aria-describedby="password-hint"
              required
              disabled={busy}
            />
            <button
              type="button"
              className="button"
              aria-label={showPassword ? "Hide password" : "Show password"}
              aria-pressed={showPassword}
              onClick={() => setShowPassword((prev) => !prev)}
            >
              {showPassword ? (
                <EyeOff size={16} aria-hidden="true" />
              ) : (
                <Eye size={16} aria-hidden="true" />
              )}
            </button>
          </div>
          <small id="password-hint">
            Must be at least 8 characters.
          </small>
        </div>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button
          type="submit"
          className="button primary"
          disabled={busy}
          aria-busy={busy}
        >
          {busy ? "Please wait…" : signup ? "Create account" : "Sign in"} →
        </button>
      </form>
      <p style={{ marginTop: 24 }}>
        <button
          type="button"
          className="text-link"
          onClick={() => {
            setSignup(!signup);
            setError("");
          }}
        >
          {signup
            ? "Already have an account? Sign in"
            : "New here? Create an account"}
        </button>
      </p>
      <Link className="text-link" href="/#demo">
        Explore the example without an account
      </Link>
    </main>
  );
}
