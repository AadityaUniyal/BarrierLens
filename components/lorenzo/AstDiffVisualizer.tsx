'use client';

import React, { useState } from 'react';

export function AstDiffVisualizer() {
  const [prCreated, setPrCreated] = useState(false);

  return (
    <div className="relative w-full bg-[#0a0a0a] border border-avorio/15 rounded-2xl p-6 sm:p-8 overflow-hidden">
      {/* Corner Brackets */}
      <div className="absolute top-3 left-3 w-3 h-3 border-t border-l border-avorio/40" />
      <div className="absolute top-3 right-3 w-3 h-3 border-t border-r border-avorio/40" />
      <div className="absolute bottom-3 left-3 w-3 h-3 border-b border-l border-avorio/40" />
      <div className="absolute bottom-3 right-3 w-3 h-3 border-b border-r border-avorio/40" />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 pb-4 border-b border-avorio/10">
        <div>
          <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-smeraldo">
            [ SURGICAL AST REMEDIATION ]
          </span>
          <h3 className="text-xl font-bold tracking-tight text-avorio mt-1">
            Automated Code Patches (Zero Regressions)
          </h3>
        </div>
        <button
          type="button"
          onClick={() => setPrCreated(true)}
          className="px-4 py-2 bg-smeraldo text-nero font-mono text-xs font-bold uppercase tracking-wider rounded-lg hover:bg-emerald-400 transition-all shadow-[0_0_20px_rgba(16,185,129,0.3)] flex items-center gap-2"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
          </svg>
          <span>{prCreated ? 'PR #42 Dispatched' : '1-Click GitHub PR'}</span>
        </button>
      </div>

      {prCreated && (
        <div className="mb-4 p-3 bg-smeraldo/15 border border-smeraldo/40 rounded-lg text-xs font-mono text-smeraldo flex items-center justify-between animate-fadeIn">
          <span>✓ Created branch barrierlens/fix-keyboard-trap · PR opened on origin/main</span>
          <span className="text-[10px] text-avorio/60">SHA: 83f7a2d</span>
        </div>
      )}

      {/* Syntax Diff Viewer */}
      <div className="bg-nero border border-avorio/10 rounded-xl overflow-hidden font-mono text-xs">
        <div className="px-4 py-2.5 bg-black/60 border-b border-avorio/10 flex items-center justify-between text-[11px] text-avorio/40">
          <span>components/CheckoutModal.tsx</span>
          <span className="text-smeraldo">Unified Git Diff (+8 / -3)</span>
        </div>

        <div className="p-4 space-y-1 overflow-x-auto leading-relaxed">
          <div className="text-avorio/40">@@ -14,6 +14,11 @@ export function CheckoutModal(&#123; isOpen, onClose &#125;) &#123;</div>
          <div className="text-avorio/60">&nbsp;&nbsp;return (</div>
          {/* Red line */}
          <div className="bg-red-950/40 text-red-300 px-2 py-0.5 rounded -mx-2 flex items-center gap-2">
            <span>-</span>
            <span>&nbsp;&nbsp;&nbsp;&nbsp;&lt;div className=&quot;modal-overlay&quot; onClick=&#123;onClose&#125;&gt;</span>
          </div>
          {/* Green lines */}
          <div className="bg-smeraldo/15 text-smeraldo px-2 py-0.5 rounded -mx-2 flex items-center gap-2">
            <span>+</span>
            <span>&nbsp;&nbsp;&nbsp;&nbsp;&lt;div</span>
          </div>
          <div className="bg-smeraldo/15 text-smeraldo px-2 py-0.5 rounded -mx-2 flex items-center gap-2">
            <span>+</span>
            <span>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;role=&quot;dialog&quot;</span>
          </div>
          <div className="bg-smeraldo/15 text-smeraldo px-2 py-0.5 rounded -mx-2 flex items-center gap-2">
            <span>+</span>
            <span>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;aria-modal=&quot;true&quot;</span>
          </div>
          <div className="bg-smeraldo/15 text-smeraldo px-2 py-0.5 rounded -mx-2 flex items-center gap-2">
            <span>+</span>
            <span>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;aria-labelledby=&quot;modal-title&quot;</span>
          </div>
          <div className="bg-smeraldo/15 text-smeraldo px-2 py-0.5 rounded -mx-2 flex items-center gap-2">
            <span>+</span>
            <span>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;onKeyDown=&#123;(e) =&gt; e.key === &apos;Escape&apos; &amp;&amp; onClose()&#125;</span>
          </div>
          <div className="bg-smeraldo/15 text-smeraldo px-2 py-0.5 rounded -mx-2 flex items-center gap-2">
            <span>+</span>
            <span>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;className=&quot;modal-overlay focus:outline-none&quot;&gt;</span>
          </div>
          <div className="text-avorio/60">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&lt;div className=&quot;modal-card&quot;&gt;</div>
        </div>
      </div>
    </div>
  );
}
