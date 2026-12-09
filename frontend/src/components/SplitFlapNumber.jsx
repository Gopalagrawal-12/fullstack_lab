import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from '../hooks/useReducedMotion.js';

/**
 * SplitFlapNumber — Rolls digits in once via CSS transform on first mount; static afterward.
 * Instant when reduced motion or calm mode is enabled.
 */
export function SplitFlapNumber({ value, unit = '', className = '' }) {
  const reduced = useReducedMotion();
  const hasAnimated = useRef(false);
  const [settled, setSettled] = useState(reduced);

  useEffect(() => {
    if (reduced || hasAnimated.current) {
      setSettled(true);
      return;
    }
    hasAnimated.current = true;
    const raf = requestAnimationFrame(() => setSettled(true));
    return () => cancelAnimationFrame(raf);
  }, [reduced]);

  const chars = String(value ?? '0').split('');

  return (
    <span className={`font-tabular inline-flex items-baseline ${className}`}>
      {chars.map((ch, idx) => (
        <span key={idx} className="inline-block overflow-hidden align-bottom">
          <span
            className="inline-block transition-transform duration-300 ease-out"
            style={{
              transform: settled ? 'translateY(0%)' : `translateY(${((idx % 3) + 1) * 35}%)`,
            }}
          >
            {ch}
          </span>
        </span>
      ))}
      {unit && <span className="ml-1 font-mono text-xs uppercase text-pending">{unit}</span>}
    </span>
  );
}
