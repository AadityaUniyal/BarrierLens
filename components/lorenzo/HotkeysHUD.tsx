'use client';

import React from 'react';

interface HotkeysHUDProps {
  shortcuts?: { key: string; label: string }[];
}

export function HotkeysHUD({ shortcuts }: HotkeysHUDProps) {
  const defaultShortcuts = shortcuts || [
    { key: 'j/k', label: 'Navigate' },
    { key: 'space', label: 'Split Diff' },
    { key: 'enter', label: 'Fix PR' },
    { key: 'cmd+k', label: 'Palette' },
  ];

  return (
    <div
      aria-label="Keyboard Shortcuts HUD"
      className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[9000] hidden md:flex items-center gap-3 px-4 py-2 bg-[#0a0a0a]/90 backdrop-blur-md border border-avorio/15 rounded-full shadow-[0_4px_24px_rgba(0,0,0,0.8)]"
    >
      <div className="w-1.5 h-1.5 rounded-full bg-smeraldo animate-pulse" />
      <span className="text-[10px] font-mono uppercase tracking-widest text-avorio/40 border-r border-avorio/15 pr-3">
        HOTKEYS
      </span>
      <div className="flex items-center gap-3">
        {defaultShortcuts.map((item, idx) => (
          <div key={idx} className="flex items-center gap-1.5">
            <kbd className="px-1.5 py-0.5 text-[9px] font-mono uppercase bg-avorio/10 text-avorio/90 border border-avorio/20 rounded">
              {item.key}
            </kbd>
            <span className="text-[10px] font-mono text-avorio/60">{item.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
