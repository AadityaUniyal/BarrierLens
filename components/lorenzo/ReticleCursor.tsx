'use client';

import React, { useEffect, useState, useRef, useSyncExternalStore } from 'react';

// Safe hydration helper for client mounting
const emptySubscribe = () => () => {};
function useIsClient() {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
}

export function ReticleCursor() {
  const isClient = useIsClient();
  const [visible, setVisible] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [hoverLabel, setHoverLabel] = useState<string | null>(null);

  const dotRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);

  const mouse = useRef({ x: -100, y: -100 });
  const ringPos = useRef({ x: -100, y: -100 });
  const rafId = useRef<number | null>(null);

  useEffect(() => {
    if (!isClient) return;

    const isFinePointer = window.matchMedia('(pointer: fine)').matches;
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (!isFinePointer || prefersReducedMotion) return;

    document.body.classList.add('has-custom-cursor');

    const handleMouseMove = (e: MouseEvent) => {
      mouse.current.x = e.clientX;
      mouse.current.y = e.clientY;
      setVisible(true);

      const target = e.target as HTMLElement | null;
      if (target) {
        const interactive = target.closest('a, button, [role="button"], input, [data-cursor]');
        if (interactive) {
          setIsHovered(true);
          const custom = interactive.getAttribute('data-cursor');
          setHoverLabel(custom || null);
        } else {
          setIsHovered(false);
          setHoverLabel(null);
        }
      }
    };

    const handleMouseLeave = () => setVisible(false);
    const handleMouseEnter = () => setVisible(true);

    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    document.addEventListener('mouseleave', handleMouseLeave);
    document.addEventListener('mouseenter', handleMouseEnter);

    const render = () => {
      if (dotRef.current && ringRef.current) {
        dotRef.current.style.transform = `translate3d(${mouse.current.x}px, ${mouse.current.y}px, 0)`;

        ringPos.current.x += (mouse.current.x - ringPos.current.x) * 0.18;
        ringPos.current.y += (mouse.current.y - ringPos.current.y) * 0.18;

        ringRef.current.style.transform = `translate3d(${ringPos.current.x}px, ${ringPos.current.y}px, 0)`;
      }
      rafId.current = requestAnimationFrame(render);
    };

    rafId.current = requestAnimationFrame(render);

    return () => {
      document.body.classList.remove('has-custom-cursor');
      window.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseleave', handleMouseLeave);
      document.removeEventListener('mouseenter', handleMouseEnter);
      if (rafId.current) cancelAnimationFrame(rafId.current);
    };
  }, [isClient]);

  if (!isClient) return null;

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none fixed inset-0 z-[9998] transition-opacity duration-300 ${
        visible ? 'opacity-100' : 'opacity-0'
      }`}
    >
      {/* Central Pip */}
      <div
        ref={dotRef}
        className="fixed top-0 left-0 -ml-[2px] -mt-[2px] w-1 h-1 bg-avorio rounded-full shadow-[0_0_8px_rgba(240,237,232,0.8)]"
        style={{ willChange: 'transform' }}
      />

      {/* Reticle Optics Ring */}
      <div
        ref={ringRef}
        className={`fixed top-0 left-0 transition-all duration-200 ease-out flex items-center justify-center ${
          isHovered
            ? '-ml-6 -mt-6 w-12 h-12 border-avorio/50 rotate-45 scale-110'
            : '-ml-4 -mt-4 w-8 h-8 border-avorio/20 rotate-0 scale-100'
        } rounded-full border border-dashed`}
        style={{ willChange: 'transform' }}
      >
        <div className="absolute top-0 left-1/2 -ml-[0.5px] w-[1px] h-1 bg-avorio/60" />
        <div className="absolute bottom-0 left-1/2 -ml-[0.5px] w-[1px] h-1 bg-avorio/60" />
        <div className="absolute left-0 top-1/2 -mt-[0.5px] h-[1px] w-1 bg-avorio/60" />
        <div className="absolute right-0 top-1/2 -mt-[0.5px] h-[1px] w-1 bg-avorio/60" />

        {hoverLabel && (
          <span className="absolute -bottom-5 left-1/2 -translate-x-1/2 text-[9px] uppercase tracking-widest font-mono text-avorio/80 whitespace-nowrap bg-nero/90 px-1 py-0.5 border border-avorio/10 rounded">
            {hoverLabel}
          </span>
        )}
      </div>
    </div>
  );
}
