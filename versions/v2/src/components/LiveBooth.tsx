'use client';

import React, { useEffect, useRef, useState } from 'react';

/**
 * The live FER camera, loaded from /fer/ on this site once it is nearly in view.
 * Shows `children` until then, and keeps showing them if the booth cannot load.
 */
const LiveBooth = ({ src, children }: { src: string; children: React.ReactNode }) => {
  const box = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let gone = false;
    const near = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        near.disconnect();
        import(/* webpackIgnore: true */ /* turbopackIgnore: true */ src).then(
          () => !gone && setReady(true),
          () => {}, // the picture stays
        );
      },
      { rootMargin: '400px' },
    );
    if (box.current) near.observe(box.current);
    return () => {
      gone = true;
      near.disconnect();
    };
  }, [src]);

  return <div ref={box}>{ready ? React.createElement('fer-camera') : children}</div>;
};

export default LiveBooth;
