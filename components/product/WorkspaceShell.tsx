"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  FileText,
  Gauge,
  Globe,
  History,
  LogOut,
  Menu,
  Plus,
  Settings,
  ShieldAlert,
  X,
} from "lucide-react";
import { Brand } from "./Brand";
import { authClient } from "@/lib/auth-client";
import { ButtonLink } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { ThemeToggle } from "@/components/ui/theme-toggle";

const links = [
  { href: "/dashboard", label: "Overview", Icon: Gauge, exact: true },
  { href: "/dashboard/runs", label: "Runs", Icon: History, also: ["/dashboard/jobs"] },
  { href: "/dashboard/findings", label: "Findings", Icon: ShieldAlert },
  { href: "/dashboard/targets", label: "Targets", Icon: Globe },
  { href: "/dashboard/reports", label: "Reports", Icon: FileText },
  { href: "/dashboard/settings", label: "Settings", Icon: Settings },
];

function isCurrent(path: string, link: (typeof links)[number]) {
  if (link.exact) return path === link.href;
  return [link.href, ...(link.also ?? [])].some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
}

function NavLinks({ path, onNavigate }: { path: string; onNavigate?: () => void }) {
  return (
    <ul className="m-0 grid list-none gap-0.5 p-0">
      {links.map((link) => {
        const current = isCurrent(path, link);
        return (
          <li key={link.href}>
            <Link
              href={link.href}
              onClick={onNavigate}
              aria-current={current ? "page" : undefined}
              className={cn(
                "flex min-h-10 items-center gap-3 rounded-md px-3 text-sm font-medium transition-colors",
                current
                  ? "bg-surface-hover text-fg shadow-[inset_3px_0_0_var(--accent)]"
                  : "text-fg-muted hover:bg-surface-hover hover:text-fg",
              )}
            >
              <link.Icon className="size-4 shrink-0" aria-hidden="true" />
              {link.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export function WorkspaceShell({
  children,
  user,
}: {
  children: React.ReactNode;
  user?: { name?: string | null; email?: string | null };
}) {
  const path = usePathname();
  const router = useRouter();
  const drawerRef = useRef<HTMLDialogElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState("");

  // Close the mobile drawer whenever the route changes.
  useEffect(() => {
    drawerRef.current?.close();
  }, [path]);

  async function handleSignOut() {
    setSigningOut(true);
    setSignOutError("");
    try {
      const result = await authClient.signOut();
      if (result?.error) throw new Error(result.error.message || "Unable to sign out");
      router.replace("/login");
      router.refresh();
    } catch (err) {
      setSignOutError(err instanceof Error ? err.message : "Could not sign out. Try again.");
      setSigningOut(false);
    }
  }

  const displayName = user?.name?.trim() || user?.email?.trim() || "Workspace";
  const displayEmail = user?.name?.trim() && user?.email?.trim() ? user.email.trim() : null;
  const initial = displayName.charAt(0).toUpperCase();

  const account = (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3 border-t border-border pt-4">
      <ThemeToggle className="w-full justify-between" />
      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-accent-soft text-sm font-semibold text-accent-text"
        >
          {initial}
        </span>
        <div className="min-w-0 flex-1">
          <p className="m-0 truncate text-sm font-semibold text-fg">{displayName}</p>
          {displayEmail && <p className="m-0 truncate text-xs text-fg-muted">{displayEmail}</p>}
        </div>
        <button
          type="button"
          onClick={() => void handleSignOut()}
          disabled={signingOut}
          aria-busy={signingOut || undefined}
          className="inline-flex size-10 shrink-0 items-center justify-center rounded-md text-fg-muted hover:bg-surface-hover hover:text-fg disabled:opacity-55"
        >
          <LogOut className="size-4" aria-hidden="true" />
          <span className="sr-only">{signingOut ? "Signing out" : "Sign out"}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-bg text-fg lg:grid lg:grid-cols-[16rem_1fr]">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-screen flex-col gap-6 border-r border-border bg-surface-raised px-4 py-5 lg:flex">
        <div className="px-2">
          <Brand />
        </div>
        <ButtonLink href="/dashboard/audits/new" variant="primary" className="w-full">
          <Plus aria-hidden="true" />
          New audit
        </ButtonLink>
        <nav aria-label="Workspace" className="flex-1 overflow-y-auto">
          <NavLinks path={path} />
        </nav>
        {account}
      </aside>

      {/* Mobile top bar */}
      <header className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-border bg-[color-mix(in_srgb,var(--bg)_92%,transparent)] px-4 py-2 backdrop-blur lg:hidden">
        <Brand />
        <div className="flex items-center gap-2">
          <ButtonLink href="/dashboard/audits/new" variant="primary" size="sm">
            <Plus aria-hidden="true" />
            <span className="max-[380px]:sr-only">New audit</span>
          </ButtonLink>
          <button
            ref={menuButtonRef}
            type="button"
            aria-haspopup="dialog"
            onClick={() => drawerRef.current?.showModal()}
            className="inline-flex size-11 items-center justify-center rounded-md border border-border-strong text-fg hover:bg-surface-hover"
          >
            <Menu className="size-5" aria-hidden="true" />
            <span className="sr-only">Open navigation</span>
          </button>
        </div>
      </header>

      <dialog
        ref={drawerRef}
        aria-label="Workspace navigation"
        onClose={() => menuButtonRef.current?.focus()}
        onClick={(event) => {
          if (event.target === drawerRef.current) drawerRef.current?.close();
        }}
        className="m-0 mr-auto h-dvh max-h-none w-[min(20rem,85vw)] border-0 border-r border-border bg-surface-raised p-0 text-fg backdrop:bg-black/50 lg:hidden"
      >
        <div className="flex h-full flex-col gap-6 px-4 py-4">
          <div className="flex items-center justify-between">
            <Brand />
            <button
              type="button"
              onClick={() => drawerRef.current?.close()}
              className="inline-flex size-11 items-center justify-center rounded-md text-fg-muted hover:bg-surface-hover hover:text-fg"
            >
              <X className="size-5" aria-hidden="true" />
              <span className="sr-only">Close navigation</span>
            </button>
          </div>
          <nav aria-label="Workspace" className="flex-1 overflow-y-auto">
            <NavLinks path={path} onNavigate={() => drawerRef.current?.close()} />
          </nav>
          {account}
        </div>
      </dialog>

      <div className="min-w-0">
        {signOutError && (
          <div role="alert" className="border-b border-danger-border bg-danger-soft px-6 py-3 text-sm text-danger-text">
            {signOutError}
          </div>
        )}
        <main id="main" tabIndex={-1} className="mx-auto w-full max-w-6xl px-4 py-8 focus:outline-none sm:px-6 lg:px-10 lg:py-10">
          {children}
        </main>
      </div>
    </div>
  );
}
