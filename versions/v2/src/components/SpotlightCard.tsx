'use client';

import React, { useRef } from 'react';
import clsx from 'clsx';

/** A card with a soft light that follows the pointer. The idea is SpotlightCard from reactbits.dev. */
const SpotlightCard = ({ className, children }: { className?: string; children: React.ReactNode }) => {
  const light = useRef<HTMLSpanElement>(null);
  const move = (e: React.PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    if (light.current) light.current.style.transform = `translate(${e.clientX - box.left - 220}px, ${e.clientY - box.top - 220}px)`;
  };
  return (
    <div className={clsx('isolate overflow-hidden', className)} onPointerMove={move}>
      <span
        ref={light}
        aria-hidden="true"
        className="absolute left-0 top-0 -z-10 h-[440px] w-[440px] rounded-full opacity-0 transition-opacity duration-500 group-hover:opacity-100 pointer-events-none"
        style={{ background: 'radial-gradient(closest-side, rgba(100, 255, 218, 0.13), transparent)' }}
      />
      {children}
    </div>
  );
};

export default SpotlightCard;
