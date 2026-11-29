'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { PersonaType } from '@/lib/barrierlens/types';

export function LiveAuditBar() {
  const router = useRouter();
  const [url, setUrl] = useState('https://app.example.com/checkout');
  const [persona, setPersona] = useState<PersonaType>('keyboard');
  const [loading, setLoading] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!url.trim()) return;

    setLoading(true);
    // Persist active audit parameters for the studio view
    if (typeof window !== 'undefined') {
      sessionStorage.setItem('barrierlens_target_url', url.trim());
      sessionStorage.setItem('barrierlens_target_persona', persona);
    }
    router.push(`/dashboard/studio?url=${encodeURIComponent(url.trim())}&persona=${persona}`);
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="w-full max-w-3xl mx-auto p-2 bg-[#0d0d0d]/90 border border-avorio/20 rounded-2xl shadow-[0_0_60px_rgba(0,0,0,0.8)] backdrop-blur-xl"
    >
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
        {/* URL Input */}
        <div className="flex-1 flex items-center gap-3 px-4 py-2 bg-nero border border-avorio/10 rounded-xl">
          <span className="text-[10px] font-mono uppercase tracking-widest text-smeraldo flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-smeraldo animate-pulse" />
            TARGET
          </span>
          <input
            type="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://your-production-app.com"
            required
            className="w-full bg-transparent text-xs sm:text-sm font-mono text-avorio placeholder:text-avorio/30 focus:outline-none"
          />
        </div>

        {/* Persona Selector */}
        <div className="flex items-center gap-1 p-1 bg-nero border border-avorio/10 rounded-xl">
          <button
            type="button"
            onClick={() => setPersona('keyboard')}
            className={`px-3 py-1.5 text-[10px] font-mono uppercase tracking-wider rounded-lg transition-colors ${
              persona === 'keyboard'
                ? 'bg-avorio/15 text-avorio font-medium border border-avorio/20'
                : 'text-avorio/40 hover:text-avorio'
            }`}
          >
            Motor/Key
          </button>
          <button
            type="button"
            onClick={() => setPersona('screen_reader')}
            className={`px-3 py-1.5 text-[10px] font-mono uppercase tracking-wider rounded-lg transition-colors ${
              persona === 'screen_reader'
                ? 'bg-avorio/15 text-avorio font-medium border border-avorio/20'
                : 'text-avorio/40 hover:text-avorio'
            }`}
          >
            Blind/Voice
          </button>
        </div>

        {/* Submit CTA */}
        <button
          type="submit"
          disabled={loading}
          className="px-6 py-3 bg-avorio text-nero text-xs font-mono font-bold uppercase tracking-wider rounded-xl hover:bg-white transition-all shadow-[0_0_25px_rgba(240,237,232,0.25)] flex items-center justify-center gap-2 disabled:opacity-50 whitespace-nowrap"
        >
          {loading ? (
            <span>Deploying Agents...</span>
          ) : (
            <>
              <span>Initialize Traversal</span>
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M14 5l7 7m0 0l-7 7m7-7H3" />
              </svg>
            </>
          )}
        </button>
      </div>
    </form>
  );
}
