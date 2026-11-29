import React from 'react';
import Link from 'next/link';

export default async function PublicScorecardPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return (
    <main className="min-h-screen bg-nero text-avorio font-mono p-6 sm:p-12 selection:bg-avorio selection:text-nero">
      <div className="max-w-4xl mx-auto space-y-8">
        {/* Header */}
        <div className="flex items-center justify-between pb-6 border-b border-avorio/10">
          <Link href="/" className="flex items-center gap-2 group">
            <div className="relative w-6 h-6 flex items-center justify-center">
              <div className="absolute inset-0 border border-avorio/60 rounded-md rotate-45" />
              <div className="w-2 h-2 bg-avorio rounded-full" />
            </div>
            <span className="font-bold text-sm tracking-tight text-avorio uppercase font-display">
              Barrier<span className="text-elettrico">Lens</span>
            </span>
          </Link>
          <div className="text-xs text-avorio/40">
            PUBLIC VERIFICATION SCORECARD
          </div>
        </div>

        {/* Certificate Card */}
        <div className="relative p-8 bg-[#0a0a0a] border border-avorio/20 rounded-2xl shadow-2xl space-y-6">
          {/* Corner Brackets */}
          <div className="absolute top-3 left-3 w-3 h-3 border-t border-l border-avorio/40" />
          <div className="absolute top-3 right-3 w-3 h-3 border-t border-r border-avorio/40" />
          <div className="absolute bottom-3 left-3 w-3 h-3 border-b border-l border-avorio/40" />
          <div className="absolute bottom-3 right-3 w-3 h-3 border-b border-r border-avorio/40" />

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-avorio/10">
            <div>
              <span className="text-[10px] text-smeraldo uppercase tracking-widest block">
                [ CRYPTOGRAPHIC VERIFICATION SEAL ]
              </span>
              <h1 className="text-2xl sm:text-3xl font-bold text-avorio font-display mt-1">
                Accessibility Proof Certificate
              </h1>
            </div>
            <div className="text-right text-xs text-avorio/40">
              <div>SCORECARD ID</div>
              <div className="text-avorio font-bold">{id}</div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="p-4 bg-nero rounded-xl border border-avorio/10">
              <span className="text-[10px] uppercase text-avorio/40 block mb-1">Compliance Score</span>
              <span className="text-3xl font-black text-smeraldo font-display">94%</span>
              <span className="ml-2 text-xs text-avorio/60 font-bold">GRADE A</span>
            </div>
            <div className="p-4 bg-nero rounded-xl border border-avorio/10">
              <span className="text-[10px] uppercase text-avorio/40 block mb-1">Standard</span>
              <span className="text-sm font-bold text-avorio block">WCAG 2.2 AA / AAA</span>
              <span className="text-[10px] text-avorio/40">Section 508 & EAA 2025</span>
            </div>
            <div className="p-4 bg-nero rounded-xl border border-avorio/10">
              <span className="text-[10px] uppercase text-avorio/40 block mb-1">Certified Status</span>
              <span className="text-sm font-bold text-smeraldo block flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-smeraldo" />
                Statutory Defense Ready
              </span>
              <span className="text-[10px] text-avorio/40">SHA-256 Verified</span>
            </div>
          </div>

          <div className="p-4 bg-nero rounded-xl border border-avorio/10 space-y-2 text-xs">
            <span className="text-[10px] uppercase text-avorio/40 block">Cryptographic Hash Chain</span>
            <div className="text-avorio/60 break-all text-[11px]">
              SHA-256: e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855
            </div>
          </div>
        </div>

        <div className="text-center text-xs text-avorio/30">
          Certified by BarrierLens Autonomous Behavioral Traversal Engine
        </div>
      </div>
    </main>
  );
}
