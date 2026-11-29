'use client';

import React from 'react';

export function VpatLedgerVisualizer() {
  const criteria = [
    { code: 'WCAG 2.1.2', name: 'No Keyboard Trap', status: 'Supports', level: 'Level A', hash: 'e3b0c44298fc1c...' },
    { code: 'WCAG 1.3.2', name: 'Meaningful Sequence (Kendall Tau)', status: 'Supports', level: 'Level A', hash: '8f7a1c4b92de01...' },
    { code: 'WCAG 4.1.3', name: 'Status Messages (ARIA-Live)', status: 'Supports', level: 'Level AA', hash: 'c901e4a77b832a...' },
    { code: 'WCAG 1.4.3', name: 'Contrast (Minimum 4.5:1)', status: 'Supports', level: 'Level AA', hash: '42b78a9c11ef30...' },
    { code: 'EAA 2025', name: 'European Accessibility Act Statutory Title', status: 'Certified', level: 'Statutory EU', hash: '6b8a2119c4501f...' },
  ];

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
            [ STATUTORY DEFENSE LEDGER ]
          </span>
          <h3 className="text-xl font-bold tracking-tight text-avorio mt-1">
            VPAT® 2.5 & European Accessibility Act Conformance
          </h3>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => alert('Generating certified VPAT 2.5 PDF compliance document...')}
            className="px-3.5 py-2 bg-avorio/10 border border-avorio/20 hover:bg-avorio hover:text-nero text-xs font-mono uppercase tracking-wider rounded-lg transition-all"
          >
            Export VPAT 2.5 (PDF)
          </button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left font-mono text-xs">
          <thead>
            <tr className="border-b border-avorio/10 text-avorio/40 text-[10px] uppercase tracking-wider">
              <th className="py-2.5 px-3">Criterion</th>
              <th className="py-2.5 px-3">Standard / Requirement</th>
              <th className="py-2.5 px-3">Level</th>
              <th className="py-2.5 px-3">Certified Status</th>
              <th className="py-2.5 px-3">Cryptographic SHA-256</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-avorio/5">
            {criteria.map((c, i) => (
              <tr key={i} className="hover:bg-avorio/[0.02] transition-colors">
                <td className="py-3 px-3 font-bold text-avorio">{c.code}</td>
                <td className="py-3 px-3 text-avorio/80">{c.name}</td>
                <td className="py-3 px-3 text-avorio/40 text-[10px]">{c.level}</td>
                <td className="py-3 px-3">
                  <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] bg-smeraldo/15 text-smeraldo border border-smeraldo/30">
                    <span className="w-1 h-1 rounded-full bg-smeraldo" />
                    {c.status}
                  </span>
                </td>
                <td className="py-3 px-3 text-[10px] text-avorio/30">{c.hash}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
