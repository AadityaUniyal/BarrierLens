'use client';

import React, { useState, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';

function StudioContent() {
  const searchParams = useSearchParams();
  const initialUrl = searchParams.get('url') || 'https://app.example.com/checkout';

  const [activeStep, setActiveStep] = useState(3);
  const [targetUrl, setTargetUrl] = useState(initialUrl);

  const steps = [
    { idx: 1, key: 'Tab', target: '#nav-cart', role: 'link', latency: '42ms', status: 'OK' },
    { idx: 2, key: 'Enter', target: '#open-checkout-modal', role: 'button', latency: '65ms', status: 'OK' },
    { idx: 3, key: 'Tab', target: '#email-input', role: 'input', latency: '38ms', status: 'OK' },
    { idx: 4, key: 'Tab', target: '#submit-btn', role: 'button', latency: '40ms', status: 'TRAP_NODE' },
    { idx: 5, key: 'Tab', target: '#cancel-btn', role: 'button', latency: '41ms', status: 'TRAP_NODE' },
    { idx: 6, key: 'Tab', target: '#email-input', role: 'input', latency: '39ms', status: 'CYCLE_CLOSED' },
  ];

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Studio Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-avorio/10">
        <div>
          <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-elettrico">
            [ CDP BEHAVIORAL LABORATORY ]
          </span>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-avorio mt-1">
            Autonomous Traversal Studio
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-smeraldo animate-pulse" />
          <span className="text-xs font-mono text-avorio/60">
            HEADLESS CHROMIUM ATTACHED
          </span>
        </div>
      </div>

      {/* Target URL Capsule */}
      <div className="p-3 bg-[#0a0a0a] border border-avorio/15 rounded-xl flex items-center justify-between gap-4 font-mono text-xs">
        <div className="flex items-center gap-3 overflow-hidden">
          <span className="text-[10px] uppercase text-avorio/40 shrink-0">ACTIVE TARGET:</span>
          <span className="text-avorio font-bold truncate">{targetUrl}</span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-[10px] text-caldo bg-caldo/10 px-2 py-0.5 rounded border border-caldo/20">
            MOTOR / KEYBOARD PERSONA
          </span>
        </div>
      </div>

      {/* Main Studio Workbench Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Live Viewport Stream Simulator (2 Cols) */}
        <div className="lg:col-span-2 space-y-4">
          <div className="relative aspect-video w-full bg-[#050505] border border-avorio/15 rounded-2xl flex flex-col overflow-hidden shadow-2xl">
            {/* Viewport Chrome Bar */}
            <div className="px-4 py-2 bg-[#0e0e0e] border-b border-avorio/10 flex items-center justify-between text-[11px] font-mono text-avorio/50">
              <div className="flex items-center gap-2">
                <div className="w-2.5 h-2.5 rounded-full bg-red-500/80" />
                <div className="w-2.5 h-2.5 rounded-full bg-yellow-500/80" />
                <div className="w-2.5 h-2.5 rounded-full bg-green-500/80" />
                <span className="ml-2 text-avorio/40">{targetUrl}</span>
              </div>
              <span className="text-[10px] text-smeraldo">1920 × 1080 · 60 FPS</span>
            </div>

            {/* Viewport Canvas Simulation */}
            <div className="flex-1 relative flex items-center justify-center p-8 bg-gradient-to-b from-[#080808] to-nero">
              {/* Mock App Modal */}
              <div className="relative w-full max-w-md bg-[#121212] border border-avorio/20 rounded-xl p-6 shadow-[0_20px_50px_rgba(0,0,0,0.9)]">
                <div className="flex items-center justify-between pb-3 mb-4 border-b border-avorio/10">
                  <h4 className="text-sm font-bold text-avorio font-mono">Checkout Payment</h4>
                  <button className="text-xs text-avorio/40">[✕]</button>
                </div>

                <div className="space-y-3 font-mono text-xs">
                  <div>
                    <label className="block text-[10px] uppercase text-avorio/50 mb-1">Email Address</label>
                    <div className="px-3 py-2 bg-nero border border-caldo rounded text-avorio flex items-center justify-between shadow-[0_0_15px_rgba(229,169,60,0.3)]">
                      <span>alex@example.com</span>
                      <span className="text-[9px] text-caldo animate-pulse font-bold">[FOCUSED]</span>
                    </div>
                  </div>
                  <div>
                    <label className="block text-[10px] uppercase text-avorio/50 mb-1">Credit Card</label>
                    <div className="px-3 py-2 bg-nero border border-avorio/10 rounded text-avorio/30">
                      •••• •••• •••• 4242
                    </div>
                  </div>

                  <div className="pt-2 flex items-center justify-end gap-2">
                    <button className="px-3 py-1.5 bg-avorio/10 border border-avorio/20 rounded text-[11px] text-avorio">
                      Cancel
                    </button>
                    <button className="px-3 py-1.5 bg-avorio text-nero font-bold rounded text-[11px]">
                      Complete Order
                    </button>
                  </div>
                </div>

                {/* Focus Indicator Ring Overlay */}
                <div className="absolute -inset-1 border-2 border-dashed border-caldo/50 rounded-2xl pointer-events-none animate-pulseSubtle" />
              </div>
            </div>

            {/* Bottom Viewport Telemetry */}
            <div className="px-4 py-2 bg-[#0e0e0e] border-t border-avorio/10 flex items-center justify-between text-[10px] font-mono text-avorio/50">
              <span>ACTIVE FOCUS NODE: input#email-input</span>
              <span className="text-caldo font-bold">● SINK SCC CYCLE ACTIVE</span>
            </div>
          </div>

          {/* AXNode Accessibility Tree Inspector */}
          <div className="p-4 bg-[#0a0a0a] border border-avorio/15 rounded-xl font-mono text-xs space-y-2">
            <span className="text-[10px] uppercase tracking-widest text-avorio/40 block pb-1 border-b border-avorio/10">
              CDP Computed Accessibility Tree (AXNode)
            </span>
            <div className="text-avorio/70 space-y-1 text-[11px]">
              <div>› role: <span className="text-smeraldo">&quot;dialog&quot;</span> | aria-modal: <span className="text-red-400">&quot;false&quot; (DEFECT: MUST BE TRUE)</span></div>
              <div>&nbsp;&nbsp;› role: <span className="text-smeraldo">&quot;textbox&quot;</span> | name: <span className="text-avorio">&quot;Email Address&quot;</span> | focused: <span className="text-caldo">true</span></div>
              <div>&nbsp;&nbsp;› role: <span className="text-smeraldo">&quot;button&quot;</span> | name: <span className="text-avorio">&quot;Cancel&quot;</span></div>
              <div>&nbsp;&nbsp;› role: <span className="text-smeraldo">&quot;button&quot;</span> | name: <span className="text-avorio">&quot;Complete Order&quot;</span></div>
            </div>
          </div>
        </div>

        {/* Right Column: Keyboard Step Latency Timeline */}
        <div className="p-5 bg-[#0a0a0a] border border-avorio/15 rounded-2xl flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 mb-4 border-b border-avorio/10">
              <span className="text-[10px] font-mono uppercase tracking-widest text-avorio/50">
                KEYBOARD TRAVERSAL STEP RECORDER
              </span>
              <span className="text-[10px] font-mono text-smeraldo">6 STEPS</span>
            </div>

            <div className="space-y-2 font-mono text-xs">
              {steps.map((s) => (
                <div
                  key={s.idx}
                  onClick={() => setActiveStep(s.idx)}
                  className={`p-3 rounded-xl border cursor-pointer transition-all ${
                    s.status === 'CYCLE_CLOSED'
                      ? 'bg-red-950/30 border-red-500/50 text-red-300'
                      : s.status === 'TRAP_NODE'
                      ? 'bg-caldo/10 border-caldo/40 text-caldo'
                      : 'bg-nero border-avorio/10 text-avorio/80 hover:border-avorio/30'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-bold flex items-center gap-1.5">
                      <kbd className="px-1.5 py-0.5 bg-avorio/10 text-avorio rounded text-[10px]">
                        {s.key}
                      </kbd>
                      <span>{s.target}</span>
                    </span>
                    <span className="text-[10px] text-avorio/40">{s.latency}</span>
                  </div>
                  <div className="text-[10px] text-avorio/50 flex items-center justify-between">
                    <span>Role: [{s.role}]</span>
                    <span className="font-bold uppercase tracking-wider">
                      {s.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-avorio/10 text-center">
            <button
              type="button"
              onClick={() => alert('Exporting full Chromium CDP trace bundle...')}
              className="w-full py-2.5 bg-avorio/10 border border-avorio/20 text-xs font-mono uppercase tracking-wider text-avorio rounded-xl hover:bg-avorio hover:text-nero transition-all"
            >
              Export CDP JSON Trace
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function TraversalStudioPage() {
  return (
    <Suspense
      fallback={
        <div className="p-12 text-center font-mono text-xs text-avorio/40">
          [ INITIALIZING CDP TRAVERSAL STUDIO... ]
        </div>
      }
    >
      <StudioContent />
    </Suspense>
  );
}
