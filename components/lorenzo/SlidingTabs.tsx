'use client';

import React, { useRef, useEffect, useState } from 'react';
import Link from 'next/link';

export interface TabItem {
  id: string;
  label: string;
  badge?: string | number;
  href?: string;
}

interface SlidingTabsProps {
  tabs: TabItem[];
  activeId: string;
  onChange?: (id: string) => void;
  className?: string;
}

export function SlidingTabs({ tabs, activeId, onChange, className = '' }: SlidingTabsProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [indicatorStyle, setIndicatorStyle] = useState({ left: 0, width: 0, opacity: 0 });

  useEffect(() => {
    if (!containerRef.current) return;
    const activeEl = containerRef.current.querySelector(`[data-tab-id="${activeId}"]`) as HTMLElement;
    if (activeEl) {
      setIndicatorStyle({
        left: activeEl.offsetLeft,
        width: activeEl.offsetWidth,
        opacity: 1,
      });
    }
  }, [activeId, tabs]);

  return (
    <div
      ref={containerRef}
      role="tablist"
      aria-label="Navigation Tabs"
      className={`relative inline-flex items-center p-1 bg-nero border border-avorio/10 rounded-xl ${className}`}
    >
      {/* Physical Hardware Sliding Pill Indicator */}
      <div
        aria-hidden="true"
        className="absolute top-1 bottom-1 bg-avorio/[0.08] border border-avorio/20 rounded-lg transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] pointer-events-none"
        style={{
          transform: `translateX(${indicatorStyle.left}px)`,
          width: `${indicatorStyle.width}px`,
          opacity: indicatorStyle.opacity,
        }}
      />

      {tabs.map((tab) => {
        const isActive = tab.id === activeId;
        const content = (
          <span className="relative z-10 flex items-center gap-2">
            <span>{tab.label}</span>
            {tab.badge !== undefined && (
              <span
                className={`text-[10px] font-mono px-1.5 py-0.2 rounded-full border ${
                  isActive
                    ? 'border-caldo/50 text-caldo bg-caldo/10'
                    : 'border-avorio/20 text-avorio/50'
                }`}
              >
                {tab.badge}
              </span>
            )}
          </span>
        );

        if (tab.href) {
          return (
            <Link
              key={tab.id}
              href={tab.href}
              data-tab-id={tab.id}
              role="tab"
              aria-selected={isActive}
              className={`relative px-4 py-2 text-xs font-mono tracking-wider uppercase transition-colors duration-150 ${
                isActive ? 'text-avorio font-medium' : 'text-avorio/40 hover:text-avorio/75'
              }`}
            >
              {content}
            </Link>
          );
        }

        return (
          <button
            key={tab.id}
            type="button"
            data-tab-id={tab.id}
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange?.(tab.id)}
            className={`relative px-4 py-2 text-xs font-mono tracking-wider uppercase transition-colors duration-150 focus:outline-none ${
              isActive ? 'text-avorio font-medium' : 'text-avorio/40 hover:text-avorio/75'
            }`}
          >
            {content}
          </button>
        );
      })}
    </div>
  );
}
