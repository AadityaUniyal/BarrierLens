'use client';

import React, { useState } from 'react';

export default function AstFixesPage() {
  const [activeFix, setActiveFix] = useState(0);
  const [prDispatched, setPrDispatched] = useState<Record<number, boolean>>({});

  const patches = [
    {
      id: 'FIX-01',
      finding: 'Cyclical Focus Sink in Checkout Modal',
      file: 'components/CheckoutModal.tsx',
      branch: 'barrierlens/fix-checkout-modal-trap',
      diff: [
        { type: 'context', text: 'export function CheckoutModal({ isOpen, onClose }) {' },
        { type: 'context', text: '  return (' },
        { type: 'del', text: '-    <div className="modal-overlay" onClick={onClose}>' },
        { type: 'add', text: '+    <div' },
        { type: 'add', text: '+      role="dialog"' },
        { type: 'add', text: '+      aria-modal="true"' },
        { type: 'add', text: '+      aria-labelledby="modal-title"' },
        { type: 'add', text: '+      onKeyDown={(e) => e.key === "Escape" && onClose()}' },
        { type: 'add', text: '+      className="modal-overlay focus:outline-none">' },
        { type: 'context', text: '      <div className="modal-card">' },
      ],
      replayVerification: 'PASSED (0 Regressions across 14 journeys)',
    },
    {
      id: 'FIX-02',
      finding: 'Missing Accessible Name on Icon Button',
      file: 'components/Navbar.tsx',
      branch: 'barrierlens/fix-navbar-search-accname',
      diff: [
        { type: 'context', text: 'export function SearchTrigger() {' },
        { type: 'context', text: '  return (' },
        { type: 'del', text: '-    <button onClick={openSearch} className="icon-btn">' },
        { type: 'add', text: '+    <button' },
        { type: 'add', text: '+      aria-label="Open search command palette"' },
        { type: 'add', text: '+      onClick={openSearch}' },
        { type: 'add', text: '+      className="icon-btn">' },
        { type: 'context', text: '      <SearchIcon className="w-4 h-4" />' },
        { type: 'context', text: '    </button>' },
      ],
      replayVerification: 'PASSED (WCAG 4.1.2 Replay Clean)',
    },
  ];

  const current = patches[activeFix];

  const handleDispatchPR = (idx: number) => {
    setPrDispatched((prev) => ({ ...prev, [idx]: true }));
  };

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-avorio/10">
        <div>
          <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-smeraldo">
            [ SURGICAL AST CODE SYNTHESIZER ]
          </span>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-avorio mt-1">
            Automated Code Remediation
          </h1>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => handleDispatchPR(activeFix)}
            className="px-5 py-2.5 bg-smeraldo text-nero font-mono text-xs font-bold uppercase tracking-wider rounded-xl hover:bg-emerald-400 transition-all shadow-[0_0_20px_rgba(16,185,129,0.3)] flex items-center gap-2"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
            </svg>
            <span>{prDispatched[activeFix] ? 'PR Dispatched' : 'Dispatch GitHub PR'}</span>
          </button>
        </div>
      </div>

      {prDispatched[activeFix] && (
        <div className="p-4 bg-smeraldo/15 border border-smeraldo/40 rounded-xl text-xs font-mono text-smeraldo flex items-center justify-between animate-fadeIn">
          <span>✓ Created branch {current.branch} on origin · PR #84 opened for review</span>
          <span className="text-avorio/60 text-[10px]">VERIFIED HEADLESS REPLAY: 0 REGRESSIONS</span>
        </div>
      )}

      {/* Main Diff Workbench */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
        {/* Left Column: Patch Selector */}
        <div className="md:col-span-4 space-y-3 font-mono">
          {patches.map((p, idx) => (
            <div
              key={p.id}
              onClick={() => setActiveFix(idx)}
              className={`p-4 rounded-xl border cursor-pointer transition-all ${
                activeFix === idx
                  ? 'bg-avorio/10 border-avorio/40'
                  : 'bg-[#0a0a0a] border-avorio/10 hover:border-avorio/20'
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] text-smeraldo font-bold">{p.id}</span>
                <span className="text-[10px] text-avorio/40 font-mono">AST DIFF</span>
              </div>
              <h4 className="text-xs font-bold text-avorio mb-1">{p.finding}</h4>
              <span className="text-[10px] text-avorio/50 block truncate">{p.file}</span>
            </div>
          ))}
        </div>

        {/* Right Column: Unified Syntax Diff Viewer */}
        <div className="md:col-span-8 bg-[#0a0a0a] border border-avorio/15 rounded-2xl p-6 sm:p-8 space-y-4 font-mono text-xs">
          <div className="flex items-center justify-between pb-3 border-b border-avorio/10 text-[11px] text-avorio/60">
            <span>FILE: <span className="text-avorio font-bold">{current.file}</span></span>
            <span className="text-smeraldo">{current.replayVerification}</span>
          </div>

          <div className="bg-nero border border-avorio/10 rounded-xl p-4 space-y-1 overflow-x-auto leading-relaxed">
            {current.diff.map((line, i) => (
              <div
                key={i}
                className={`px-2 py-0.5 rounded -mx-2 flex items-center gap-3 ${
                  line.type === 'add'
                    ? 'bg-smeraldo/15 text-smeraldo'
                    : line.type === 'del'
                    ? 'bg-red-950/40 text-red-300'
                    : 'text-avorio/60'
                }`}
              >
                <span className="text-avorio/30 w-4 select-none">
                  {line.type === 'add' ? '+' : line.type === 'del' ? '-' : ' '}
                </span>
                <span className="whitespace-pre">{line.text}</span>
              </div>
            ))}
          </div>

          <div className="pt-3 border-t border-avorio/10 flex items-center justify-between text-[11px] text-avorio/40">
            <span>BRANCH: {current.branch}</span>
            <span>TARGET: origin/main</span>
          </div>
        </div>
      </div>
    </div>
  );
}
