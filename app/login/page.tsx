"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Brand } from "@/components/product/Brand";
import { authClient } from "@/lib/auth-client";
import { Alert, Badge, Button, Field, FocusPath, Input } from "@/components/ui";
import { ThemeToggle } from "@/components/ui/theme-toggle";

export default function LoginPage() {
  const router = useRouter();
  const [signup, setSignup] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  return (
    <div className="grid min-h-screen bg-bg text-fg lg:grid-cols-[1fr_1.1fr]">
      <main id="main" className="flex flex-col px-6 py-6 sm:px-10">
        <div className="flex items-center justify-between gap-4">
          <Brand />
          <ThemeToggle />
        </div>
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-12">
          <h1 className="m-0 text-3xl font-semibold tracking-tight">{signup ? "Create your workspace" : "Welcome back"}</h1>
          <p className="m-0 mt-2 text-fg-muted">
            {signup ? "Save audits and keep the evidence behind every finding." : "Sign in to your targets and recorded journeys."}
          </p>

          <form
            className="mt-8 grid gap-5"
            onSubmit={async (e) => {
              e.preventDefault();
              setError("");
              setBusy(true);
              const data = new FormData(e.currentTarget);
              try {
                const credentials = { email: String(data.get("email")), password: String(data.get("password")) };
                const result = signup
                  ? await authClient.signUp.email({ ...credentials, name: String(data.get("name")) })
                  : await authClient.signIn.email(credentials);
                if (result.error) throw new Error(result.error.message || "Authentication failed");
                router.replace("/dashboard");
                router.refresh();
              } catch (err) {
                setError(err instanceof Error ? err.message : "Unable to sign in");
                setBusy(false);
              }
            }}
          >
            {signup && (
              <Field label="Name">
                <Input name="name" autoComplete="name" required disabled={busy} />
              </Field>
            )}
            <Field label="Email address">
              <Input name="email" type="email" autoComplete="email" required disabled={busy} />
            </Field>
            <Field label="Password" hint={signup ? "At least 8 characters." : undefined}>
              <PasswordInput visible={showPassword} signup={signup} disabled={busy} />
            </Field>
            <label className="-mt-2 flex min-h-9 items-center gap-2 text-sm text-fg-muted">
              <input
                type="checkbox"
                className="size-4 accent-[var(--accent)]"
                checked={showPassword}
                onChange={(e) => setShowPassword(e.target.checked)}
              />
              {showPassword ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
              Show password
            </label>
            {error && <Alert tone="danger">{error}</Alert>}
            <Button type="submit" variant="primary" size="lg" loading={busy}>
              {busy ? "Please wait…" : signup ? "Create account" : "Sign in"}
            </Button>
          </form>

          <div className="mt-6 grid justify-items-start gap-1 text-sm">
            <button
              type="button"
              className="min-h-9 font-semibold text-accent-text underline-offset-4 hover:underline"
              onClick={() => {
                setSignup(!signup);
                setError("");
              }}
            >
              {signup ? "Already have an account? Sign in" : "New here? Create an account"}
            </button>
            <Link href="/#demo" className="inline-flex min-h-9 items-center text-fg-muted underline-offset-4 hover:text-fg hover:underline">
              Explore the example without an account
            </Link>
          </div>
        </div>
      </main>

      <aside aria-label="About BarrierLens" className="relative hidden overflow-hidden border-l border-border bg-surface-raised lg:flex lg:flex-col lg:justify-center lg:px-16">
        <div className="max-w-lg">
          <Badge tone="accent">Keyboard journey audits</Badge>
          <p className="m-0 mt-6 text-3xl font-semibold leading-tight tracking-tight">
            A page can look finished and still stop someone at the next step.
          </p>
          <div className="mt-10 grid gap-6">
            <div>
              <p className="m-0 mb-2 text-sm font-semibold text-danger-text">Before: focus loops back</p>
              <FocusPath state="broken" />
            </div>
            <div>
              <p className="m-0 mb-2 text-sm font-semibold text-success">After: every control reached</p>
              <FocusPath state="restored" />
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}

/** Receives id / aria-describedby from <Field> through ...props. */
function PasswordInput({
  visible,
  signup,
  disabled,
  ...props
}: { visible: boolean; signup: boolean; disabled: boolean } & React.ComponentProps<"input">) {
  return (
    <Input
      {...props}
      name="password"
      type={visible ? "text" : "password"}
      minLength={8}
      autoComplete={signup ? "new-password" : "current-password"}
      required
      disabled={disabled}
    />
  );
}
