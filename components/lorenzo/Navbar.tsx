'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useAudioSimulator } from './AudioSimulatorContext';
import { AuthModal } from './AuthModal';

export function Navbar() {
  const [authOpen, setAuthOpen] = useState(false);
  const { isVoiceOverActive, toggleVoiceOver } = useAudioSimulator();

  return (
    <>
      <header className="fixed top-0 left-0 right-0 z-[8000] bg-nero/80 backdrop-blur-xl border-b border-avorio/10 px-6 py-3.5 transition-all">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          {/* Left: Dual Aperture Logo Mark */}
          <Link href="/" className="flex items-center gap-3 group">
            <div className="relative w-7 h-7 flex items-center justify-center">
              {/* Outer aperture square */}
              <div className="absolute inset-0 border border-avorio/60 rounded-md rotate-45 group-hover:rotate-90 transition-transform duration-500 ease-out" />
              {/* Inner lens pupil */}
              <div className="w-2.5 h-2.5 bg-avorio rounded-full shadow-[0_0_10px_rgba(240,237,232,0.8)]" />
              <div className="absolute -top-0.5 -right-0.5 w-1.5 h-1.5 bg-smeraldo rounded-full" />
            </div>
            <span className="font-bold tracking-tight text-base text-avorio font-display uppercase">
              Barrier<span className="text-elettrico">Lens</span>
            </span>
          </Link>

          {/* Center: Monospace Section Navigation */}
          <nav className="hidden md:flex items-center gap-6 text-xs font-mono tracking-widest text-avorio/50 uppercase">
            <a href="#tarjan" className="hover:text-avorio transition-colors">
              [ 01 // TARJAN ]
            </a>
            <a href="#reading-order" className="hover:text-avorio transition-colors">
              [ 02 // ORDER ]
            </a>
            <a href="#silence" className="hover:text-avorio transition-colors">
              [ 03 // SILENCE ]
            </a>
            <a href="#ast-repair" className="hover:text-avorio transition-colors">
              [ 04 // AST REPAIR ]
            </a>
            <a href="#vpat" className="hover:text-avorio transition-colors">
              [ 05 // VPAT ]
            </a>
          </nav>

          {/* Right: Audio Toggle & Vault CTA */}
          <div className="flex items-center gap-3">
            {/* Lorenzo-style Audio Toggle */}
            <button
              type="button"
              onClick={toggleVoiceOver}
              aria-label={isVoiceOverActive ? "Disable Screen Reader Simulator" : "Enable Screen Reader Simulator"}
              className={`flex items-center gap-2 px-3 py-1.5 text-xs font-mono tracking-wider rounded-lg border transition-all ${
                isVoiceOverActive
                  ? 'border-caldo/60 bg-caldo/15 text-caldo shadow-[0_0_15px_rgba(229,169,60,0.2)]'
                  : 'border-avorio/15 bg-nero text-avorio/60 hover:text-avorio hover:border-avorio/30'
              }`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${isVoiceOverActive ? 'bg-caldo animate-ping' : 'bg-avorio/40'}`} />
              <span>{isVoiceOverActive ? 'VoiceOver: ON' : 'Audio: SILENT'}</span>
            </button>

            {/* Access Vault Button */}
            <button
              type="button"
              onClick={() => setAuthOpen(true)}
              className="px-4 py-1.5 text-xs font-mono font-medium tracking-wider uppercase bg-avorio text-nero rounded-lg hover:bg-white transition-all shadow-[0_0_20px_rgba(240,237,232,0.2)]"
            >
              Access Vault
            </button>
          </div>
        </div>
      </header>

      <AuthModal isOpen={authOpen} onClose={() => setAuthOpen(false)} />
    </>
  );
}
