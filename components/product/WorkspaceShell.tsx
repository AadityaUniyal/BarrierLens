"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import {
  Activity,
  AlertCircle,
  Compass,
  FileText,
  Globe,
  LogOut,
  Menu,
  Settings,
  X,
} from "lucide-react";
import { Brand } from "./Brand";
import { authClient } from "@/lib/auth-client";

const links = [
  { href: "/dashboard", label: "Overview", Icon: Activity },
  { href: "/dashboard/studio", label: "New audit", Icon: Compass },
  { href: "/dashboard/targets", label: "Saved targets", Icon: Globe },
  { href: "/dashboard/issues", label: "Findings", Icon: AlertCircle },
  { href: "/dashboard/compliance", label: "Reports", Icon: FileText },
  { href: "/dashboard/settings", label: "Settings", Icon: Settings },
];

export function WorkspaceShell({
  children,
  user,
}: {
  children: React.ReactNode;
  user?: { name?: string | null; email?: string | null };
}) {
  const path = usePathname();
  const router = useRouter();
  const [openForPath, setOpenForPath] = useState<string | null>(null);
  const drawerOpen = openForPath === path;
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState("");
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const firstDrawerLinkRef = useRef<HTMLAnchorElement>(null);
  const wasOpenRef = useRef(false);

  // Escape dismissal and focus management for mobile drawer
  useEffect(() => {
    if (drawerOpen) {
      wasOpenRef.current = true;
      firstDrawerLinkRef.current?.focus();
      const onKeyDown = (event: KeyboardEvent) => {
        if (event.key === "Escape") {
          setOpenForPath(null);
        }
      };
      window.addEventListener("keydown", onKeyDown);
      return () => window.removeEventListener("keydown", onKeyDown);
    } else if (wasOpenRef.current) {
      wasOpenRef.current = false;
      menuButtonRef.current?.focus();
    }
  }, [drawerOpen]);

  async function handleSignOut() {
    setSigningOut(true);
    setSignOutError("");
    try {
      const result = await authClient.signOut();
      if (result?.error) {
        throw new Error(result.error.message || "Unable to sign out");
      }
      router.replace("/login");
      router.refresh();
    } catch (err) {
      setSignOutError(
        err instanceof Error ? err.message : "Could not sign out. Try again.",
      );
      setSigningOut(false);
    }
  }

  const displayName = user?.name?.trim() || user?.email?.trim() || "Workspace";
  const displayEmail =
    user?.name?.trim() && user?.email?.trim() ? user.email.trim() : null;

  return (
    <div className="workspace">
      <aside className="sidebar">
        <div className="sidebar-head">
          <Brand />
          <button
            ref={menuButtonRef}
            type="button"
            className="button small mobile-nav-toggle"
            aria-expanded={drawerOpen}
            aria-controls="workspace-mobile-drawer"
            aria-label={drawerOpen ? "Close navigation menu" : "Open navigation menu"}
            onClick={() => setOpenForPath(drawerOpen ? null : path)}
          >
            {drawerOpen ? (
              <X size={18} aria-hidden="true" />
            ) : (
              <Menu size={18} aria-hidden="true" />
            )}
            <span>{drawerOpen ? "Close" : "Menu"}</span>
          </button>
        </div>

        <nav className="sidebar-desktop-nav" aria-label="Workspace navigation">
          {links.map(({ href, label, Icon }) => (
            <Link
              key={href}
              href={href}
              aria-current={path === href ? "page" : undefined}
            >
              <Icon size={16} aria-hidden="true" />
              <span>{label}</span>
            </Link>
          ))}
        </nav>

        {drawerOpen && (
          <div
            id="workspace-mobile-drawer"
            className="mobile-drawer"
            role="region"
            aria-label="Mobile workspace navigation"
          >
            <nav aria-label="Workspace navigation">
              {links.map(({ href, label, Icon }, index) => (
                <Link
                  key={href}
                  ref={index === 0 ? firstDrawerLinkRef : undefined}
                  href={href}
                  aria-current={path === href ? "page" : undefined}
                  onClick={() => setOpenForPath(null)}
                >
                  <Icon size={16} aria-hidden="true" />
                  <span>{label}</span>
                </Link>
              ))}
            </nav>
            <div className="mobile-drawer-foot">
              <span className="muted">Evidence before conclusions.</span>
              <Link
                className="text-link"
                href="/#demo"
                onClick={() => setOpenForPath(null)}
              >
                Explore the example
              </Link>
            </div>
          </div>
        )}

        <div className="foot">
          <p>
            Development preview
            <br />
            Evidence before conclusions.
          </p>
          <Link className="text-link" href="/#demo">
            Explore the example
          </Link>
        </div>
      </aside>
      <div className="workspace-body">
        <header className="workspace-top">
          <div className="workspace-user">
            <strong>{displayName}</strong>
            {displayEmail && <span className="muted">{displayEmail}</span>}
          </div>
          <button
            type="button"
            className="text-link"
            disabled={signingOut}
            aria-busy={signingOut}
            onClick={() => void handleSignOut()}
          >
            <LogOut size={14} aria-hidden="true" />
            <span>{signingOut ? "Signing out…" : "Sign out"}</span>
          </button>
        </header>
        {signOutError && (
          <div className="workspace-content" style={{ paddingBottom: 0 }}>
            <div className="error" role="alert">
              {signOutError}
            </div>
          </div>
        )}
        <main id="main" className="workspace-content animate-in">
          {children}
        </main>
      </div>
    </div>
  );
}
