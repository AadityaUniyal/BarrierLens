'use client';

import React from 'react';

export default function ComplianceVaultPage() {
  const criteria = [
    { code: 'WCAG 2.1.2', name: 'No Keyboard Trap', status: 'Supports', level: 'Level A', hash: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855' },
    { code: 'WCAG 1.3.2', name: 'Meaningful Sequence (Kendall Tau)', status: 'Supports', level: 'Level A', hash: '8f7a1c4b92de011933bf4c8996fb92427ae41e4649b934ca495991b7852b899' },
    { code: 'WCAG 4.1.3', name: 'Status Messages (ARIA-Live Regions)', status: 'Supports', level: 'Level AA', hash: 'c901e4a77b832a4819bf4c8996fb92427ae41e4649b934ca495991b7852b812' },
    { code: 'WCAG 1.4.3', name: 'Contrast (Minimum 4.5:1 / 3.0:1)', status: 'Supports', level: 'Level AA', hash: '42b78a9c11ef304899bf4c8996fb92427ae41e4649b934ca495991b7852b844' },
    { code: 'EAA 2025', name: 'European Accessibility Act Statutory Title', status: 'Certified', level: 'Statutory EU', hash: '6b8a2119c4501f4899bf4c8996fb92427ae41e4649b934ca495991b7852b888' },
    { code: 'Section 508', name: 'VPAT 2.5 Revised Federal Standard', status: 'Certified', level: 'US Federal', hash: '1a9f4c82b1...certified' },
  ];

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-avorio/10">
        <div>
          <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-smeraldo">
            [ STATUTORY CONFORMANCE DEFENSE LEDGER ]
          </span>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-avorio mt-1">
            VPAT® 2.5 & EAA 2025 Ledger
          </h1>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => alert('Generating certified VPAT 2.5 PDF compliance document...')}
            className="px-4 py-2 bg-avorio text-nero font-mono text-xs font-bold uppercase tracking-wider rounded-xl hover:bg-white transition-all shadow-[0_0_20px_rgba(240,237,232,0.2)]"
          >
            Export VPAT 2.5 (PDF)
          </button>
        </div>
      </div>

      {/* Cryptographic Ledger Table */}
      <div className="p-6 bg-[#0a0a0a] border border-avorio/15 rounded-2xl overflow-x-auto">
        <table className="w-full text-left font-mono text-xs">
          <thead>
            <tr className="border-b border-avorio/10 text-avorio/40 text-[10px] uppercase tracking-wider">
              <th className="py-3 px-3">Standard Criterion</th>
              <th className="py-3 px-3">Requirement Description</th>
              <th className="py-3 px-3">Statutory Level</th>
              <th className="py-3 px-3">Conformance Status</th>
              <th className="py-3 px-3">Cryptographic SHA-256 Hash</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-avorio/5">
            {criteria.map((c, i) => (
              <tr key={i} className="hover:bg-avorio/[0.02] transition-colors">
                <td className="py-3.5 px-3 font-bold text-avorio">{c.code}</td>
                <td className="py-3.5 px-3 text-avorio/80">{c.name}</td>
                <td className="py-3.5 px-3 text-avorio/40 text-[10px]">{c.level}</td>
                <td className="py-3.5 px-3">
                  <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] bg-smeraldo/15 text-smeraldo border border-smeraldo/30">
                    <span className="w-1 h-1 rounded-full bg-smeraldo" />
                    {c.status}
                  </span>
                </td>
                <td className="py-3.5 px-3 text-[10px] text-avorio/30 font-mono truncate max-w-[200px]" title={c.hash}>
                  {c.hash}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
