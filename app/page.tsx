import React from 'react';
import { Navbar } from '@/components/lorenzo/Navbar';
import { LiveAuditBar } from '@/components/lorenzo/LiveAuditBar';
import { TarjanVisualizer } from '@/components/lorenzo/TarjanVisualizer';
import { KendallTauVisualizer } from '@/components/lorenzo/KendallTauVisualizer';
import { SilenceVisualizer } from '@/components/lorenzo/SilenceVisualizer';
import { AstDiffVisualizer } from '@/components/lorenzo/AstDiffVisualizer';
import { VpatLedgerVisualizer } from '@/components/lorenzo/VpatLedgerVisualizer';
import { BenchmarkFixtures } from '@/components/lorenzo/BenchmarkFixtures';

export default function HomePage() {
  return (
    <main className="relative min-h-screen bg-nero text-avorio selection:bg-avorio selection:text-nero">
      <Navbar />

      {/* =========================================================================
          SCENE 00: THE EDITORIAL HERO (Lorenzo Lottici Typography & Optics Beam)
          ========================================================================= */}
      <section className="relative min-h-[92vh] flex flex-col items-center justify-center pt-28 pb-16 px-6 overflow-hidden">
        {/* Subtle Atmospheric Beam */}
        <div
          aria-hidden="true"
          className="absolute top-0 left-1/2 -translate-x-1/2 w-[800px] h-[400px] bg-gradient-to-b from-elettrico/[0.08] via-transparent to-transparent blur-3xl pointer-events-none"
        />

        {/* Status Eyebrow */}
        <div className="flex items-center gap-2 mb-6 px-3.5 py-1.5 bg-[#0d0d0d] border border-avorio/15 rounded-full shadow-[0_0_20px_rgba(0,0,0,0.8)]">
          <span className="w-1.5 h-1.5 rounded-full bg-smeraldo animate-pulse" />
          <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-avorio/75">
            AUTONOMOUS BEHAVIORAL ACCESSIBILITY ENGINE
          </span>
        </div>

        {/* Massive Editorial Headline */}
        <div className="text-center max-w-5xl mx-auto mb-8">
          <h1 className="text-5xl sm:text-7xl md:text-8xl lg:text-[7.5rem] font-black tracking-[-0.04em] uppercase text-avorio leading-[0.88] select-none">
            Order in <br />
            <span className="text-avorio/40">the DOM.</span>
          </h1>
          <p className="mt-6 text-sm sm:text-base md:text-lg text-avorio/70 max-w-2xl mx-auto font-sans leading-relaxed">
            Linters scan dead HTML strings. BarrierLens deploys autonomous agents into live interactive workflows—proving focus traps mathematically, certifying reading order, and synthesizing surgical code diffs.
          </p>
        </div>

        {/* Live Audit Bar Capsule */}
        <LiveAuditBar />

        {/* Telemetry Ticker */}
        <div className="mt-12 flex flex-wrap items-center justify-center gap-8 text-[11px] font-mono text-avorio/40 uppercase tracking-widest border-t border-avorio/10 pt-6">
          <span>[ TARJAN SCC GRAPH: VERIFIED ]</span>
          <span>[ KENDALL TAU: RANKED ]</span>
          <span>[ EAA 2025: DEFENDED ]</span>
          <span>[ AST REMEDIATION: ZERO REGRESSIONS ]</span>
        </div>
      </section>

      {/* =========================================================================
          THE STACKING CARD SCENES (card-scena)
          ========================================================================= */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-24 pb-32">
        {/* CARD 01: TARJAN SCC GRAPH */}
        <section id="tarjan" className="sticky top-20 z-10 transition-transform">
          <div className="mb-3 flex items-center justify-between text-[11px] font-mono uppercase tracking-widest text-avorio/40">
            <span>[ 01 // SINK SCC DETECTION ]</span>
            <span>WCAG 2.1.2 LEVEL A</span>
          </div>
          <TarjanVisualizer />
        </section>

        {/* CARD 02: KENDALL'S TAU SPATIAL ORDER */}
        <section id="reading-order" className="sticky top-24 z-20 transition-transform">
          <div className="mb-3 flex items-center justify-between text-[11px] font-mono uppercase tracking-widest text-avorio/40">
            <span>[ 02 // SPATIAL SEQUENCE INVERSION ]</span>
            <span>WCAG 1.3.2 LEVEL A</span>
          </div>
          <KendallTauVisualizer />
        </section>

        {/* CARD 03: THE SOUND OF SILENCE */}
        <section id="silence" className="sticky top-28 z-30 transition-transform">
          <div className="mb-3 flex items-center justify-between text-[11px] font-mono uppercase tracking-widest text-avorio/40">
            <span>[ 03 // ASSISTIVE MUTATION GAP ]</span>
            <span>WCAG 4.1.3 LEVEL AA</span>
          </div>
          <SilenceVisualizer />
        </section>

        {/* CARD 04: SURGICAL AST CODE REPAIR */}
        <section id="ast-repair" className="sticky top-32 z-40 transition-transform">
          <div className="mb-3 flex items-center justify-between text-[11px] font-mono uppercase tracking-widest text-avorio/40">
            <span>[ 04 // AST SURGICAL REMEDIATION ]</span>
            <span>AUTOMATED 1-CLICK PR</span>
          </div>
          <AstDiffVisualizer />
        </section>

        {/* CARD 05: STATUTORY VPAT 2.5 LEDGER */}
        <section id="vpat" className="sticky top-36 z-50 transition-transform">
          <div className="mb-3 flex items-center justify-between text-[11px] font-mono uppercase tracking-widest text-avorio/40">
            <span>[ 05 // STATUTORY DEFENSE LEDGER ]</span>
            <span>VPAT 2.5 & EAA 2025</span>
          </div>
          <VpatLedgerVisualizer />
        </section>

        {/* BENCHMARK TESTBED SUITE */}
        <section id="benchmarks" className="pt-16">
          <BenchmarkFixtures />
        </section>
      </div>

      {/* =========================================================================
          EDITORIAL FOOTER (Lorenzo Monospace Index & Legal Certifications)
          ========================================================================= */}
      <footer className="border-t border-avorio/10 bg-[#050505] py-16 px-6">
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row items-start justify-between gap-12 font-mono text-xs text-avorio/60">
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-avorio" />
              <span className="font-bold text-avorio uppercase tracking-widest">
                BarrierLens Engine
              </span>
            </div>
            <p className="text-[11px] text-avorio/40 max-w-sm leading-relaxed">
              Autonomous digital accessibility verification & AST automated code remediation. Built for high-velocity software engineering teams facing EAA 2025 and ADA Title III statutory mandates.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-8 text-[11px]">
            <div className="space-y-2">
              <span className="text-avorio uppercase tracking-widest font-bold">Algorithms</span>
              <ul className="space-y-1 text-avorio/40">
                <li>Tarjan SCC Cycles</li>
                <li>Kendall Tau Ranking</li>
                <li>Conformal Prediction</li>
                <li>AST Babel Synthesis</li>
              </ul>
            </div>

            <div className="space-y-2">
              <span className="text-avorio uppercase tracking-widest font-bold">Statutory</span>
              <ul className="space-y-1 text-avorio/40">
                <li>WCAG 2.2 AA / AAA</li>
                <li>VPAT® 2.5 Rev. 508</li>
                <li>EN 301 549 (EU)</li>
                <li>ADA Title III</li>
              </ul>
            </div>

            <div className="space-y-2">
              <span className="text-avorio uppercase tracking-widest font-bold">Security</span>
              <ul className="space-y-1 text-avorio/40">
                <li>WebAuthn Passkeys</li>
                <li>HMAC Webhooks</li>
                <li>SHA-256 Certificates</li>
                <li>Supabase RLS</li>
              </ul>
            </div>
          </div>
        </div>

        <div className="max-w-6xl mx-auto mt-12 pt-6 border-t border-avorio/5 flex flex-col sm:flex-row items-center justify-between text-[10px] font-mono text-avorio/30">
          <span>© 2026 BARRIERLENS. ALL RIGHTS RESERVED.</span>
          <span>INSPIRED BY ITALIAN EDITORIAL CRAFTSMANSHIP.</span>
        </div>
      </footer>
    </main>
  );
}
