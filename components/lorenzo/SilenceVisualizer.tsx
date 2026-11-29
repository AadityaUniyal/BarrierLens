'use client';

import React, { useState } from 'react';
import { useAudioSimulator } from './AudioSimulatorContext';

export function SilenceVisualizer() {
  const [toastTriggered, setToastTriggered] = useState(false);
  const { speak } = useAudioSimulator();

  const handleTriggerError = () => {
    setToastTriggered(true);
    // Notice: NO speech announcement is emitted here to illustrate the bug!
    setTimeout(() => setToastTriggered(false), 4000);
  };

  const handleTriggerCompliant = () => {
    setToastTriggered(true);
    // Emits compliant ARIA live speech announcement
    speak('Alert: Invalid credit card expiration date. Focus placed in date field.');
    setTimeout(() => setToastTriggered(false), 4000);
  };

  return (
    <div className="relative w-full bg-[#0a0a0a] border border-avorio/15 rounded-2xl p-6 sm:p-8 overflow-hidden">
      {/* Corner Brackets */}
      <div className="absolute top-3 left-3 w-3 h-3 border-t border-l border-avorio/40" />
      <div className="absolute top-3 right-3 w-3 h-3 border-t border-r border-avorio/40" />
      <div className="absolute bottom-3 left-3 w-3 h-3 border-b border-l border-avorio/40" />
      <div className="absolute bottom-3 right-3 w-3 h-3 border-b border-r border-avorio/40" />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 pb-4 border-b border-avorio/10">
        <div>
          <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-red-400">
            [ SENSORY ANNOUNCEMENT GAP ]
          </span>
          <h3 className="text-xl font-bold tracking-tight text-avorio mt-1">
            The Sound of Silence: ARIA Mutation Gap
          </h3>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleTriggerError}
            className="px-3.5 py-2 bg-red-950/40 border border-red-500/40 hover:bg-red-900/40 text-red-300 text-xs font-mono uppercase tracking-wider rounded-lg transition-all"
          >
            Trigger Silent Error
          </button>
          <button
            type="button"
            onClick={handleTriggerCompliant}
            className="px-3.5 py-2 bg-smeraldo/15 border border-smeraldo/40 hover:bg-smeraldo/25 text-smeraldo text-xs font-mono uppercase tracking-wider rounded-lg transition-all"
          >
            Trigger Compliant Live Region
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Visual Experience */}
        <div className="p-5 bg-nero border border-avorio/10 rounded-xl space-y-4 relative min-h-[220px] flex flex-col justify-between">
          <div className="text-[10px] font-mono uppercase tracking-widest text-avorio/40 pb-2 border-b border-avorio/10">
            Sighted Visual Interface (Screen View)
          </div>

          <div className="space-y-3">
            <div className="h-8 bg-avorio/5 rounded-lg border border-avorio/10 flex items-center px-3 text-xs font-mono text-avorio/40">
              [ Input: Card Number •••• 4242 ]
            </div>
            <div className="h-8 bg-avorio/5 rounded-lg border border-avorio/10 flex items-center px-3 text-xs font-mono text-avorio/40">
              [ Input: Expiry 12/29 ]
            </div>
          </div>

          {/* Dynamic Popup Toast */}
          <div
            className={`p-3 rounded-lg border text-xs font-mono flex items-center gap-2 transition-all duration-300 ${
              toastTriggered
                ? 'bg-red-950/60 border-red-500/60 text-red-200 opacity-100 scale-100 shadow-[0_0_20px_rgba(239,68,68,0.3)]'
                : 'opacity-20 scale-95 border-avorio/10 text-avorio/40'
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-red-500" />
            <span>Visual Toast: &quot;Payment processing failed. Card expired.&quot;</span>
          </div>
        </div>

        {/* Screen Reader Voice Simulator */}
        <div className="p-5 bg-nero border border-avorio/10 rounded-xl space-y-4 flex flex-col justify-between">
          <div className="text-[10px] font-mono uppercase tracking-widest text-caldo pb-2 border-b border-avorio/10 flex items-center justify-between">
            <span>Assistive Audio Stream (Ear View)</span>
            <span>[SYNTHESIZER]</span>
          </div>

          {/* Flat Audio Waveform */}
          <div className="h-24 flex items-center justify-center gap-1.5 px-4 bg-black/40 rounded-lg border border-avorio/5">
            {Array.from({ length: 28 }).map((_, i) => (
              <div
                key={i}
                className="w-1 bg-avorio/20 rounded-full transition-all duration-150"
                style={{
                  height: toastTriggered ? '3px' : '3px',
                }}
              />
            ))}
          </div>

          <div className="p-3 bg-avorio/5 border border-avorio/10 rounded-lg text-xs font-mono">
            <span className="text-avorio/40">ANNOUNCEMENT TRANSCRIPT: </span>
            <span className={toastTriggered ? 'text-red-400 font-bold' : 'text-avorio/60'}>
              {toastTriggered ? '‹MUTED SILENCE — NO ARIA-LIVE REGION›' : '‹IDLE›'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
