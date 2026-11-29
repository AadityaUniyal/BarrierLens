'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { SlidingTabs, TabItem } from '@/components/lorenzo/SlidingTabs';
import { HotkeysHUD } from '@/components/lorenzo/HotkeysHUD';

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();

  const tabs: TabItem[] = [
    { id: 'overview', label: 'Overview', href: '/dashboard' },
    { id: 'studio', label: 'Studio Lab', href: '/dashboard/studio' },
    { id: 'issues', label: 'Issues', badge: 14, href: '/dashboard/issues' },
    { id: 'fixes', label: 'AST Fixes', badge: 8, href: '/dashboard/fixes' },
    { id: 'compliance', label: 'VPAT 2.5', href: '/dashboard/compliance' },
    { id: 'settings', label: 'Vault Keys', href: '/dashboard/settings' },
  ];

  const getActiveTab = () => {
    if (pathname.includes('/studio')) return 'studio';
    if (pathname.includes('/issues')) return 'issues';
    if (pathname.includes('/fixes')) return 'fixes';
    if (pathname.includes('/compliance')) return 'compliance';
    if (pathname.includes('/settings')) return 'settings';
    return 'overview';
  };

  return (
    <div className="min-h-screen bg-nero text-avorio flex flex-col">
      {/* Top Cockpit Header Bar */}
      <header className="sticky top-0 z-[7000] bg-nero/90 backdrop-blur-xl border-b border-avorio/10 px-6 py-2.5">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
          {/* Left: Brand Mark & Org Switcher */}
          <div className="flex items-center gap-4">
            <Link href="/" className="flex items-center gap-2 group">
              <div className="relative w-6 h-6 flex items-center justify-center">
                <div className="absolute inset-0 border border-avorio/60 rounded-md rotate-45" />
                <div className="w-2 h-2 bg-avorio rounded-full" />
              </div>
              <span className="font-bold text-sm tracking-tight text-avorio uppercase font-display hidden sm:inline">
                Barrier<span className="text-elettrico">Lens</span>
              </span>
            </Link>

            <span className="text-avorio/20 font-mono">/</span>

            <div className="flex items-center gap-1.5 px-2.5 py-1 bg-avorio/5 border border-avorio/10 rounded-lg text-xs font-mono text-avorio/80">
              <span className="w-1.5 h-1.5 rounded-full bg-smeraldo" />
              <span>Production Target</span>
            </div>
          </div>

          {/* Center: Sliding Segmented Tabs */}
          <div className="hidden lg:block">
            <SlidingTabs tabs={tabs} activeId={getActiveTab()} />
          </div>

          {/* Right: Telemetry Status & User Avatar */}
          <div className="flex items-center gap-3">
            <div className="hidden sm:flex items-center gap-2 px-3 py-1 bg-[#0d0d0d] border border-avorio/10 rounded-lg text-[10px] font-mono text-avorio/60">
              <span className="w-1.5 h-1.5 rounded-full bg-smeraldo animate-pulse" />
              <span>GPU ENGINE: READY</span>
            </div>

            <button
              type="button"
              className="w-7 h-7 rounded-full bg-avorio/10 border border-avorio/20 flex items-center justify-center text-xs font-mono text-avorio hover:border-avorio transition-colors"
              title="Auditor Profile"
            >
              AL
            </button>
          </div>
        </div>

        {/* Mobile Navigation Tabs */}
        <div className="lg:hidden mt-2 pt-2 border-t border-avorio/10 overflow-x-auto pb-1">
          <SlidingTabs tabs={tabs} activeId={getActiveTab()} />
        </div>
      </header>

      {/* Main View Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 pb-24">
        {children}
      </main>

      {/* Floating Hotkeys HUD */}
      <HotkeysHUD />
    </div>
  );
}
