'use client';

import React from 'react';
import Link from 'next/link';

export default function DashboardOverviewPage() {
  const journeys = [
    { name: 'Multi-Step Checkout Funnel', url: '/checkout', status: 'FAILED', trap: 'Cyclical Focus Sink (Modal)', severity: 'CRITICAL', time: '2m ago' },
    { name: 'User Authentication / Passkey Dialog', url: '/login', status: 'PASSED', trap: 'Zero Traps Detected', severity: 'COMPLIANT', time: '14m ago' },
    { name: 'Billing Plan & Tier Selection', url: '/settings/billing', status: 'WARNING', trap: 'Spatial Inversion (τ = 0.41)', severity: 'MAJOR', time: '1h ago' },
    { name: 'Global Search Palette (Cmd+K)', url: '/search', status: 'PASSED', trap: 'Escape Handler Verified', severity: 'COMPLIANT', time: '3h ago' },
  ];

  return (
    <div className="space-y-8 animate-fadeIn">
      {/* Page Title & Batch Action */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-avorio/10">
        <div>
          <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-smeraldo">
            [ EXECUTIVE COMPLIANCE POSTURE ]
          </span>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-avorio mt-1">
            Production Audit Overview
          </h1>
        </div>
        <div className="flex items-center gap-3">
          <Link
            href="/dashboard/fixes"
            className="px-5 py-2.5 bg-avorio text-nero font-mono text-xs font-bold uppercase tracking-wider rounded-xl hover:bg-white transition-all shadow-[0_0_25px_rgba(240,237,232,0.2)] flex items-center gap-2"
          >
            <span>Dispatch All Patches (8 PRs)</span>
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M14 5l7 7m0 0l-7 7m7-7H3" />
            </svg>
          </Link>
        </div>
      </div>

      {/* Bento Grid: Executive Health Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Card 1: Statutory Compliance Grade */}
        <div className="relative p-6 bg-[#0a0a0a] border border-avorio/15 rounded-2xl flex flex-col justify-between overflow-hidden">
          <div className="absolute top-2.5 right-2.5 text-[9px] font-mono text-avorio/30">
            [STATUTORY]
          </div>
          <span className="text-[10px] font-mono uppercase tracking-widest text-avorio/50">
            WCAG 2.2 AA / AAA Score
          </span>
          <div className="my-4">
            <span className="text-5xl font-black text-avorio tracking-tight font-display">
              94%
            </span>
            <span className="ml-2 text-xs font-mono text-smeraldo font-bold">
              GRADE A
            </span>
          </div>
          <div className="text-[11px] font-mono text-avorio/60 flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-smeraldo" />
            <span>Statutory EAA 2025: Defense-Ready</span>
          </div>
        </div>

        {/* Card 2: Traps & Directed Cycles */}
        <div className="relative p-6 bg-[#0a0a0a] border border-avorio/15 rounded-2xl flex flex-col justify-between overflow-hidden">
          <div className="absolute top-2.5 right-2.5 text-[9px] font-mono text-caldo">
            [BLOCKERS]
          </div>
          <span className="text-[10px] font-mono uppercase tracking-widest text-avorio/50">
            Certified Focus Traps
          </span>
          <div className="my-4">
            <span className="text-5xl font-black text-caldo tracking-tight font-display">
              1
            </span>
            <span className="ml-2 text-xs font-mono text-avorio/40">
              Sink SCC Loop
            </span>
          </div>
          <div className="text-[11px] font-mono text-avorio/60 flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-caldo" />
            <span>Checkout Modal (#btn-submit trap)</span>
          </div>
        </div>

        {/* Card 3: Ready AST Code Patches */}
        <div className="relative p-6 bg-[#0a0a0a] border border-avorio/15 rounded-2xl flex flex-col justify-between overflow-hidden">
          <div className="absolute top-2.5 right-2.5 text-[9px] font-mono text-smeraldo">
            [READY]
          </div>
          <span className="text-[10px] font-mono uppercase tracking-widest text-avorio/50">
            Verified AST Code Patches
          </span>
          <div className="my-4">
            <span className="text-5xl font-black text-smeraldo tracking-tight font-display">
              8
            </span>
            <span className="ml-2 text-xs font-mono text-avorio/40">
              PRs Pre-Verified
            </span>
          </div>
          <div className="text-[11px] font-mono text-avorio/60 flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-smeraldo" />
            <span>Zero Replay Regressions Tested</span>
          </div>
        </div>
      </div>

      {/* Recent Interactive Traversal Journeys */}
      <div className="p-6 bg-[#0a0a0a] border border-avorio/15 rounded-2xl">
        <div className="flex items-center justify-between pb-4 mb-4 border-b border-avorio/10">
          <div>
            <span className="text-[10px] font-mono uppercase tracking-widest text-avorio/50">
              AUTONOMOUS VERIFICATION STREAMS
            </span>
            <h2 className="text-lg font-bold text-avorio mt-0.5">
              Target Interactive Journeys
            </h2>
          </div>
          <Link
            href="/dashboard/studio"
            className="text-xs font-mono text-elettrico hover:underline uppercase tracking-wider"
          >
            Launch Traversal Studio ➔
          </Link>
        </div>

        <div className="divide-y divide-avorio/5 font-mono text-xs">
          {journeys.map((j, i) => (
            <div key={i} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-avorio/[0.02] transition-colors rounded-lg px-2">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-avorio text-sm">{j.name}</span>
                  <span className="text-[10px] text-avorio/40">{j.url}</span>
                </div>
                <div className="text-[11px] text-avorio/60 flex items-center gap-2">
                  <span className="text-caldo">{j.trap}</span>
                  <span>·</span>
                  <span className="text-avorio/40">{j.time}</span>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <span
                  className={`text-[10px] px-2 py-0.5 rounded border uppercase ${
                    j.status === 'FAILED'
                      ? 'border-red-500/40 text-red-400 bg-red-950/20'
                      : j.status === 'WARNING'
                      ? 'border-caldo/40 text-caldo bg-caldo/10'
                      : 'border-smeraldo/40 text-smeraldo bg-smeraldo/10'
                  }`}
                >
                  {j.status}
                </span>

                <Link
                  href="/dashboard/issues"
                  className="px-3 py-1 bg-avorio/10 hover:bg-avorio/20 rounded text-[11px] text-avorio transition-colors"
                >
                  Inspect ➔
                </Link>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
