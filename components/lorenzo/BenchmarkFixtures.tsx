'use client';

import React from 'react';
import { useRouter } from 'next/navigation';

export function BenchmarkFixtures() {
  const router = useRouter();

  const fixtures = [
    {
      id: 'keyboard-trap',
      title: 'Cyclical Modal Focus Sink',
      wcag: 'WCAG 2.1.2 (Level A)',
      severity: 'CRITICAL',
      description: 'Modal dialog without focus escape traps keyboard navigation in an infinite Tab loop.',
      url: 'http://localhost:3000/fixtures/keyboard-trap',
    },
    {
      id: 'disordered-unreachable',
      title: 'Flexbox Reading Order Inversion',
      wcag: 'WCAG 1.3.2 (Level A)',
      severity: 'MAJOR',
      description: 'Visual grid layout inverted with CSS order: -1, disorienting screen reader sequences.',
      url: 'http://localhost:3000/fixtures/disordered-unreachable',
    },
    {
      id: 'focus-loss',
      title: 'DOM Mutation Focus Loss',
      wcag: 'WCAG 2.4.3 (Level A)',
      severity: 'CRITICAL',
      description: 'Deleting an active list item throws focus to document.body, forcing keyboard users to start over.',
      url: 'http://localhost:3000/fixtures/focus-loss',
    },
    {
      id: 'accname-wcag',
      title: 'Empty Accessible Name on Icon Button',
      wcag: 'WCAG 4.1.2 (Level A)',
      severity: 'MAJOR',
      description: 'Crucial checkout CTA button lacks text or aria-label, announced as "unlabeled button".',
      url: 'http://localhost:3000/fixtures/accname-wcag',
    },
  ];

  const handleRunFixture = (fixture: typeof fixtures[0]) => {
    if (typeof window !== 'undefined') {
      sessionStorage.setItem('barrierlens_target_url', fixture.url);
      sessionStorage.setItem('barrierlens_target_persona', 'keyboard');
    }
    router.push(`/dashboard/studio?url=${encodeURIComponent(fixture.url)}&fixture=${fixture.id}`);
  };

  return (
    <div className="w-full">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-8">
        <div>
          <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-caldo">
            [ STANDARDIZED TESTBED FIXTURES ]
          </span>
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-avorio mt-1">
            Deterministic Accessibility Benchmark Suite
          </h2>
        </div>
        <span className="text-xs font-mono text-avorio/40">
          Click any card to launch autonomous verification
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {fixtures.map((fixture) => (
          <div
            key={fixture.id}
            onClick={() => handleRunFixture(fixture)}
            data-cursor="inspect"
            className="group relative p-6 bg-[#0a0a0a] border border-avorio/10 hover:border-avorio/30 rounded-2xl cursor-pointer transition-all duration-300 hover:bg-avorio/[0.02] flex flex-col justify-between"
          >
            {/* Corner Bracket */}
            <div className="absolute top-2.5 right-2.5 text-[9px] font-mono text-avorio/30 group-hover:text-avorio transition-colors">
              [RUN ➔]
            </div>

            <div>
              <div className="flex items-center gap-2 mb-3">
                <span
                  className={`text-[9px] font-mono px-2 py-0.5 rounded border ${
                    fixture.severity === 'CRITICAL'
                      ? 'border-red-500/40 text-red-400 bg-red-950/30'
                      : 'border-caldo/40 text-caldo bg-caldo/10'
                  }`}
                >
                  {fixture.severity}
                </span>
                <span className="text-[10px] font-mono text-avorio/40">{fixture.wcag}</span>
              </div>

              <h3 className="text-base font-bold text-avorio group-hover:text-white transition-colors mb-2">
                {fixture.title}
              </h3>

              <p className="text-xs text-avorio/60 leading-relaxed mb-4">
                {fixture.description}
              </p>
            </div>

            <div className="pt-3 border-t border-avorio/10 flex items-center justify-between text-[10px] font-mono text-avorio/40">
              <span>PATH: {fixture.id}</span>
              <span className="text-elettrico group-hover:translate-x-1 transition-transform">
                Deploy Agent ➔
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
