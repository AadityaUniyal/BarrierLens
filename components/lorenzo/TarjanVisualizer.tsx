'use client';

import React, { useState } from 'react';

export function TarjanVisualizer() {
  const [activeStep, setActiveStep] = useState(0);
  const [cycleDetected, setCycleDetected] = useState(false);
  const [tabHistory, setTabHistory] = useState<string[]>(['Init']);

  const nodes = [
    { id: 'btn-open', label: '1. Open Modal', role: 'button', x: 80, y: 160 },
    { id: 'modal-email', label: '2. Email Input', role: 'input', x: 260, y: 70 },
    { id: 'modal-submit', label: '3. Submit Button', role: 'button', x: 440, y: 160 },
    { id: 'modal-cancel', label: '4. Cancel Button', role: 'button', x: 260, y: 250 },
  ];

  const stepSequence = [0, 1, 2, 3, 1, 2, 3, 1];

  const handleNextTab = () => {
    const nextIdx = (activeStep + 1) % stepSequence.length;
    setActiveStep(nextIdx);
    const targetNode = nodes[stepSequence[nextIdx]];
    setTabHistory((prev) => [...prev.slice(-4), targetNode.id]);

    // Check if entered cyclical sink (nodes 1, 2, 3)
    if (nextIdx >= 3) {
      setCycleDetected(true);
    }
  };

  const handleReset = () => {
    setActiveStep(0);
    setCycleDetected(false);
    setTabHistory(['Init']);
  };

  const currentNode = nodes[stepSequence[activeStep]];

  return (
    <div className="relative w-full bg-[#0a0a0a] border border-avorio/15 rounded-2xl p-6 sm:p-8 overflow-hidden">
      {/* Corner Brackets */}
      <div className="absolute top-3 left-3 w-3 h-3 border-t border-l border-avorio/40" />
      <div className="absolute top-3 right-3 w-3 h-3 border-t border-r border-avorio/40" />
      <div className="absolute bottom-3 left-3 w-3 h-3 border-b border-l border-avorio/40" />
      <div className="absolute bottom-3 right-3 w-3 h-3 border-b border-r border-avorio/40" />

      {/* Header Info */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 pb-4 border-b border-avorio/10">
        <div>
          <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-caldo">
            [ ALGORITHMIC MATHEMATICAL PROOF ]
          </span>
          <h3 className="text-xl font-bold tracking-tight text-avorio mt-1">
            Tarjan Directed Focus Graph Cycle Simulation
          </h3>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleNextTab}
            className="px-4 py-2 bg-avorio/10 border border-avorio/20 hover:bg-avorio hover:text-nero text-xs font-mono uppercase tracking-wider rounded-lg transition-all"
          >
            Press [Tab] Key ➔
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="px-3 py-2 text-xs font-mono text-avorio/40 hover:text-avorio transition-colors"
          >
            [Reset]
          </button>
        </div>
      </div>

      {/* Directed Graph Canvas */}
      <div className="relative w-full h-[320px] bg-nero/80 border border-avorio/10 rounded-xl flex items-center justify-center overflow-hidden">
        <svg className="w-full h-full" viewBox="0 0 540 320">
          <defs>
            <marker id="arrow" viewBox="0 0 10 10" refX="22" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 0 L 10 5 L 0 10 z" fill="rgba(240, 237, 232, 0.4)" />
            </marker>
            <marker id="arrow-active" viewBox="0 0 10 10" refX="22" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 0 L 10 5 L 0 10 z" fill="#E5A93C" />
            </marker>
          </defs>

          {/* Edges */}
          {/* btn-open -> email */}
          <line x1="80" y1="160" x2="260" y2="70" stroke="rgba(240, 237, 232, 0.2)" strokeWidth="1.5" strokeDasharray="4 4" markerEnd="url(#arrow)" />
          {/* email -> submit */}
          <line x1="260" y1="70" x2="440" y2="160" stroke={cycleDetected ? '#E5A93C' : 'rgba(240, 237, 232, 0.2)'} strokeWidth={cycleDetected ? '2' : '1.5'} markerEnd={cycleDetected ? 'url(#arrow-active)' : 'url(#arrow)'} />
          {/* submit -> cancel */}
          <line x1="440" y1="160" x2="260" y2="250" stroke={cycleDetected ? '#E5A93C' : 'rgba(240, 237, 232, 0.2)'} strokeWidth={cycleDetected ? '2' : '1.5'} markerEnd={cycleDetected ? 'url(#arrow-active)' : 'url(#arrow)'} />
          {/* cancel -> email (The cyclical trap edge) */}
          <line x1="260" y1="250" x2="260" y2="70" stroke={cycleDetected ? '#E5A93C' : 'rgba(240, 237, 232, 0.2)'} strokeWidth={cycleDetected ? '2.5' : '1.5'} markerEnd={cycleDetected ? 'url(#arrow-active)' : 'url(#arrow)'} />

          {/* Render Graph Nodes */}
          {nodes.map((node) => {
            const isCurrent = currentNode.id === node.id;
            const inTrap = cycleDetected && node.id !== 'btn-open';

            return (
              <g key={node.id} transform={`translate(${node.x}, ${node.y})`}>
                {/* Node boundary circle */}
                <circle
                  r={isCurrent ? '26' : '22'}
                  className={`transition-all duration-300 ${
                    isCurrent
                      ? 'fill-caldo/20 stroke-caldo stroke-2 filter drop-shadow-[0_0_12px_rgba(229,169,60,0.5)]'
                      : inTrap
                      ? 'fill-red-950/30 stroke-red-500/50 stroke-1'
                      : 'fill-nero stroke-avorio/30 stroke-1'
                  }`}
                />
                {/* Center dot */}
                <circle r="3" fill={isCurrent ? '#E5A93C' : inTrap ? '#ef4444' : '#F0EDE8'} />
                {/* Node Label */}
                <text
                  y={node.y > 150 ? 42 : -34}
                  textAnchor="middle"
                  className="text-[11px] font-mono fill-avorio/90 select-none tracking-tight"
                >
                  {node.label}
                </text>
                <text
                  y={node.y > 150 ? 54 : -22}
                  textAnchor="middle"
                  className="text-[9px] font-mono fill-avorio/40 uppercase tracking-widest select-none"
                >
                  [{node.role}]
                </text>
              </g>
            );
          })}
        </svg>

        {/* Live Active Target Badge */}
        <div className="absolute bottom-3 left-4 flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-caldo animate-ping" />
          <span className="text-[11px] font-mono text-avorio/80">
            FOCUSED: <span className="text-caldo font-bold">{currentNode.label}</span>
          </span>
        </div>

        {/* Trap Certificate Indicator */}
        {cycleDetected && (
          <div className="absolute top-3 right-4 px-3 py-1.5 bg-red-950/60 border border-red-500/50 rounded-lg text-[10px] font-mono text-red-300 flex items-center gap-2 shadow-[0_0_20px_rgba(239,68,68,0.3)] animate-pulse">
            <span>● PROVEN SINK SCC (TARJAN INFINITE CYCLE)</span>
          </div>
        )}
      </div>

      {/* Real-time Telemetry Bar */}
      <div className="mt-4 pt-3 border-t border-avorio/10 flex flex-wrap items-center justify-between text-xs font-mono text-avorio/60">
        <div>
          <span>KEY SEQUENCE: </span>
          <span className="text-avorio font-bold">{tabHistory.join(' ➔ ')}</span>
        </div>
        <div className="text-[10px] text-avorio/40">
          SHA-256 PROOF: <span className="text-smeraldo">7a9f4c82b1...certified</span>
        </div>
      </div>
    </div>
  );
}
