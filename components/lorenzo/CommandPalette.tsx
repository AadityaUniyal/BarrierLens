'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';

export function CommandPalette() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setOpen((prev) => !prev);
      }
      if (e.key === 'Escape' && open) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open]);

  if (!open) return null;

  const actions = [
    { label: 'Executive Compliance Overview', category: 'Navigation', href: '/dashboard' },
    { label: 'Autonomous Traversal Studio', category: 'Navigation', href: '/dashboard/studio' },
    { label: 'Findings & Directed Graph Cycles', category: 'Inspection', href: '/dashboard/issues' },
    { label: 'Automated AST Fixes & Pull Requests', category: 'Remediation', href: '/dashboard/fixes' },
    { label: 'Statutory VPAT 2.5 Conformance Ledger', category: 'Compliance', href: '/dashboard/compliance' },
    { label: 'Team Governance & API Keys', category: 'Security', href: '/dashboard/settings' },
    { label: 'Return to Editorial Landing Page', category: 'General', href: '/' },
  ];

  const filtered = actions.filter((a) =>
    a.label.toLowerCase().includes(query.toLowerCase()) ||
    a.category.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Command Palette"
      className="fixed inset-0 z-[9995] flex items-start justify-center pt-24 p-4 bg-nero/80 backdrop-blur-xl animate-fadeIn"
    >
      <div className="absolute inset-0" onClick={() => setOpen(false)} aria-hidden="true" />

      <div className="relative z-10 w-full max-w-xl bg-[#0a0a0a] border border-avorio/20 rounded-2xl shadow-[0_0_90px_rgba(0,0,0,0.95)] overflow-hidden">
        {/* Hairline Brackets */}
        <div className="absolute top-2 left-2 w-2 h-2 border-t border-l border-avorio/30" />
        <div className="absolute top-2 right-2 w-2 h-2 border-t border-r border-avorio/30" />

        <div className="p-4 border-b border-avorio/10 flex items-center gap-3">
          <svg className="w-4 h-4 text-avorio/40" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <input
            autoFocus
            type="text"
            placeholder="Type a command, WCAG criterion, or destination..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="w-full bg-transparent text-sm font-mono text-avorio placeholder:text-avorio/30 focus:outline-none"
          />
          <kbd className="text-[10px] font-mono px-1.5 py-0.5 border border-avorio/20 rounded text-avorio/40">
            ESC
          </kbd>
        </div>

        <div className="max-h-72 overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <div className="p-6 text-center text-xs font-mono text-avorio/40">
              No matching commands or routes found.
            </div>
          ) : (
            filtered.map((action, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  setOpen(false);
                  router.push(action.href);
                }}
                className="w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-left text-xs font-mono text-avorio/80 hover:text-avorio hover:bg-avorio/10 transition-colors"
              >
                <span>{action.label}</span>
                <span className="text-[10px] text-avorio/40 uppercase tracking-widest">
                  [{action.category}]
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
