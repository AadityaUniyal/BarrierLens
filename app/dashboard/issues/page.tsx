'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';

export default function IssuesTriagePage() {
  const [selectedIndex, setSelectedIndex] = useState(0);

  const findings = [
    {
      id: 'FINDING-01',
      kind: 'keyboard_trap',
      title: 'Cyclical Focus Sink in Checkout Modal',
      wcag: 'WCAG 2.1.2 Level A',
      severity: 'CRITICAL',
      target: '#checkout-modal',
      file: 'components/CheckoutModal.tsx',
      summary: 'Keyboard Tab navigation enters an infinite cycle without an Escape key boundary or focus exit handler.',
      proof: 'Sink SCC detected with 3 nodes. Key sequence: Tab ➔ Tab ➔ Tab. Out-degree 0.',
      patchAvailable: true,
    },
    {
      id: 'FINDING-02',
      kind: 'low_kendall_tau',
      title: 'Spatial vs DOM Reading Order Inversion',
      wcag: 'WCAG 1.3.2 Level A',
      severity: 'MAJOR',
      target: '.pricing-card-grid',
      file: 'components/PricingGrid.tsx',
      summary: 'CSS flex-direction: row-reverse causes visual layout sequence to disagree with keyboard focus order.',
      proof: 'Kendall Tau correlation τ = 0.38 (3 spatial inversion pairs detected).',
      patchAvailable: true,
    },
    {
      id: 'FINDING-03',
      kind: 'silent_dynamic_mutation',
      title: 'Screen Reader Silence on Dynamic Error Toast',
      wcag: 'WCAG 4.1.3 Level AA',
      severity: 'MAJOR',
      target: '#toast-error-banner',
      file: 'components/ToastNotification.tsx',
      summary: 'Dynamic error toast renders visually into DOM without aria-live="polite" announcement.',
      proof: 'Zero ARIA mutation event dispatched to accessibility tree. Speech duration: 0ms.',
      patchAvailable: true,
    },
    {
      id: 'FINDING-04',
      kind: 'empty_accessible_name',
      title: 'Missing Accessible Name on Icon Button',
      wcag: 'WCAG 4.1.2 Level A',
      severity: 'MODERATE',
      target: 'button.search-trigger',
      file: 'components/Navbar.tsx',
      summary: 'Search button contains only an SVG icon without aria-label or accessible text.',
      proof: 'Computed accessible name is empty string. Announced as "unlabeled button".',
      patchAvailable: true,
    },
  ];

  // Keyboard navigation support: 'j' and 'k'
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (['input', 'textarea'].includes((e.target as HTMLElement).tagName.toLowerCase())) return;
      if (e.key === 'j' || e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((prev) => Math.min(findings.length - 1, prev + 1));
      }
      if (e.key === 'k' || e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((prev) => Math.max(0, prev - 1));
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [findings.length]);

  const active = findings[selectedIndex];

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-avorio/10">
        <div>
          <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-caldo">
            [ ASSISTIVE DEFECT TRIAGE ]
          </span>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-avorio mt-1">
            Detected Accessibility Barriers
          </h1>
        </div>
        <div className="text-xs font-mono text-avorio/50">
          Use <kbd className="px-1.5 py-0.5 bg-avorio/10 text-avorio rounded text-[10px]">j</kbd> and <kbd className="px-1.5 py-0.5 bg-avorio/10 text-avorio rounded text-[10px]">k</kbd> to navigate
        </div>
      </div>

      {/* Master-Detail Layout */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
        {/* Master List (5 Cols) */}
        <div className="md:col-span-5 space-y-3 font-mono">
          {findings.map((f, idx) => {
            const isSelected = selectedIndex === idx;
            return (
              <div
                key={f.id}
                onClick={() => setSelectedIndex(idx)}
                className={`p-4 rounded-xl border cursor-pointer transition-all ${
                  isSelected
                    ? 'bg-avorio/10 border-avorio/40 shadow-[0_0_20px_rgba(240,237,232,0.1)]'
                    : 'bg-[#0a0a0a] border-avorio/10 hover:border-avorio/25'
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <span
                    className={`text-[9px] px-2 py-0.5 rounded border uppercase ${
                      f.severity === 'CRITICAL'
                        ? 'border-red-500/40 text-red-400 bg-red-950/20'
                        : 'border-caldo/40 text-caldo bg-caldo/10'
                    }`}
                  >
                    {f.severity}
                  </span>
                  <span className="text-[10px] text-avorio/40">{f.wcag}</span>
                </div>

                <h3 className="text-xs font-bold text-avorio mb-1">{f.title}</h3>
                <div className="text-[10px] text-avorio/50 truncate">{f.target}</div>
              </div>
            );
          })}
        </div>

        {/* Detail Inspection Pane (7 Cols) */}
        <div className="md:col-span-7 bg-[#0a0a0a] border border-avorio/15 rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="flex items-center justify-between pb-4 border-b border-avorio/10">
            <div>
              <span className="text-[10px] font-mono text-smeraldo uppercase tracking-widest">
                [ DIAGNOSTIC PROOF CHAIN ]
              </span>
              <h2 className="text-xl font-bold text-avorio font-display mt-1">
                {active.title}
              </h2>
            </div>
            <span className="text-xs font-mono text-avorio/40">{active.id}</span>
          </div>

          <div className="space-y-4 font-mono text-xs">
            <div>
              <span className="text-[10px] uppercase text-avorio/40 block mb-1">Impact Summary</span>
              <p className="text-avorio/80 leading-relaxed bg-nero p-3 rounded-lg border border-avorio/10">
                {active.summary}
              </p>
            </div>

            <div>
              <span className="text-[10px] uppercase text-avorio/40 block mb-1">Mathematical Proof</span>
              <p className="text-caldo font-bold bg-caldo/10 p-3 rounded-lg border border-caldo/30">
                {active.proof}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="p-3 bg-nero rounded-lg border border-avorio/10">
                <span className="text-[10px] uppercase text-avorio/40 block mb-1">Source Target</span>
                <span className="text-avorio font-bold">{active.target}</span>
              </div>
              <div className="p-3 bg-nero rounded-lg border border-avorio/10">
                <span className="text-[10px] uppercase text-avorio/40 block mb-1">Component File</span>
                <span className="text-avorio/80 truncate block">{active.file}</span>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-avorio/10 flex items-center justify-between">
            <span className="text-xs font-mono text-smeraldo flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-smeraldo" />
              AST Code Patch Pre-Generated
            </span>
            <Link
              href="/dashboard/fixes"
              className="px-4 py-2 bg-avorio text-nero font-mono text-xs font-bold uppercase tracking-wider rounded-lg hover:bg-white transition-all shadow-[0_0_15px_rgba(240,237,232,0.2)]"
            >
              View AST Fix ➔
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
