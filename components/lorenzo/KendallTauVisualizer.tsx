'use client';

import React, { useState } from 'react';

export function KendallTauVisualizer() {
  const [sliderPos, setSliderPos] = useState(50); // 0 = Visual Order, 100 = DOM Order

  const items = [
    { id: '1', title: 'Product Title', visualRank: 1, domRank: 3, inverted: true },
    { id: '2', title: 'Customer Rating Stars', visualRank: 2, domRank: 1, inverted: true },
    { id: '3', title: 'Buy Now Button', visualRank: 3, domRank: 4, inverted: false },
    { id: '4', title: 'Price $499', visualRank: 4, domRank: 2, inverted: true },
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
          <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-elettrico">
            [ SPATIAL MATRIX CORRELATION ]
          </span>
          <h3 className="text-xl font-bold tracking-tight text-avorio mt-1">
            Visual vs. Accessibility Reading Order (Kendall&apos;s Tau)
          </h3>
        </div>
        <div className="px-3 py-1.5 bg-avorio/10 border border-avorio/20 rounded-lg text-xs font-mono">
          <span>KENDALL TAU: </span>
          <span className="text-caldo font-bold">τ = 0.33 (3 Inversions)</span>
        </div>
      </div>

      <p className="text-xs text-avorio/60 mb-6 leading-relaxed">
        CSS Flexbox <code className="text-avorio font-mono">order: -1</code> or <code className="text-avorio font-mono">float: right</code> causes visual reading order to diverge from keyboard tabbing sequence, severely confusing assistive navigators.
      </p>

      {/* Scrubbing Slider */}
      <div className="mb-6 space-y-2">
        <div className="flex justify-between text-[11px] font-mono text-avorio/60 uppercase">
          <span>[ Sighted Visual Order ]</span>
          <span>[ Assistive DOM Sequence ]</span>
        </div>
        <input
          type="range"
          min="0"
          max="100"
          value={sliderPos}
          onChange={(e) => setSliderPos(Number(e.target.value))}
          className="w-full h-1 bg-avorio/20 rounded-lg appearance-none cursor-pointer accent-avorio"
        />
      </div>

      {/* Grid Comparison */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {/* Visual View */}
        <div className="p-4 bg-nero border border-avorio/10 rounded-xl space-y-3">
          <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-widest text-avorio/40 pb-2 border-b border-avorio/10">
            <span>Visual Spatial Layout</span>
            <span>(What Sighted Users See)</span>
          </div>
          {items.map((item) => (
            <div
              key={item.id}
              className="p-3 bg-avorio/5 border border-avorio/10 rounded-lg flex items-center justify-between text-xs font-mono"
            >
              <div className="flex items-center gap-2">
                <span className="w-5 h-5 flex items-center justify-center rounded bg-avorio/10 text-avorio text-[10px] font-bold">
                  {item.visualRank}
                </span>
                <span className="text-avorio/90">{item.title}</span>
              </div>
              <span className="text-[10px] text-avorio/40">[Position {item.visualRank}]</span>
            </div>
          ))}
        </div>

        {/* DOM Tabbing View */}
        <div className="p-4 bg-nero border border-avorio/10 rounded-xl space-y-3">
          <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-widest text-caldo pb-2 border-b border-avorio/10">
            <span>Accessibility Tab Order</span>
            <span>(What Assistive Tech Experiences)</span>
          </div>
          {items
            .slice()
            .sort((a, b) => a.domRank - b.domRank)
            .map((item) => (
              <div
                key={item.id}
                className={`p-3 rounded-lg flex items-center justify-between text-xs font-mono border ${
                  item.inverted
                    ? 'bg-caldo/10 border-caldo/40 text-caldo'
                    : 'bg-avorio/5 border-avorio/10 text-avorio/90'
                }`}
              >
                <div className="flex items-center gap-2">
                  <span className="w-5 h-5 flex items-center justify-center rounded bg-caldo/20 text-caldo text-[10px] font-bold">
                    {item.domRank}
                  </span>
                  <span>{item.title}</span>
                </div>
                {item.inverted && (
                  <span className="text-[9px] uppercase tracking-wider text-caldo bg-caldo/20 px-1.5 py-0.5 rounded">
                    Inversion
                  </span>
                )}
              </div>
            ))}
        </div>
      </div>
    </div>
  );
}
